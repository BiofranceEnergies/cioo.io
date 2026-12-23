// URL DE TON DEPLOIEMENT GOOGLE APPS SCRIPT (/exec)
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzekPiQN6d6N34yReGArPAuqByeUIH1Rtvftw3ikVyIVRSN25f2ZAuaCR4CnkxKWnS8RQ/exec";

let allMandats = [];
let currentFilter = "TOUS";
let currentView = localStorage.getItem("suivi_mandats_view") || "table";
let isTvaSubject = localStorage.getItem("suivi_mandats_tva") === "true";

// Éléments DOM
const containerEl = document.getElementById("mandats-container");
const loaderEl = document.getElementById("loader");
const modalEl = document.getElementById("modal");
const formEl = document.getElementById("mandat-form");
const searchInputEl = document.getElementById("search-input");
const globalTvaCheck = document.getElementById("global-tva-check");
const vendeursListEl = document.getElementById("vendeurs-list");
const acquereursListEl = document.getElementById("acquereurs-list");
const notairesListEl = document.getElementById("notaires-list");

// Champs de calcul financier
const faiInput = document.getElementById("field-prix-fai");
const netInput = document.getElementById("field-net-vendeur");
const honoInput = document.getElementById("field-honoraires");
const caHtInput = document.getElementById("field-ca-ht");
const tauxInput = document.getElementById("field-taux-com");
const comHtInput = document.getElementById("field-com-ht");
const comTtcInput = document.getElementById("field-com-ttc");

// Initialisation
document.addEventListener("DOMContentLoaded", () => {
  globalTvaCheck.checked = isTvaSubject;
  applyViewButtonsState();
  loadMandats();
  setupEvents();
});

function setupEvents() {
  document.getElementById("btn-new").addEventListener("click", () => openModal());
  document.getElementById("btn-refresh").addEventListener("click", loadMandats);
  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-cancel").addEventListener("click", closeModal);
  document.getElementById("btn-delete").addEventListener("click", handleDelete);

  document.getElementById("btn-add-vendeur").addEventListener("click", () => addPersonRow(vendeursListEl));
  document.getElementById("btn-add-acquereur").addEventListener("click", () => addPersonRow(acquereursListEl));
  document.getElementById("btn-add-notaire").addEventListener("click", () => addPersonRow(notairesListEl));

  globalTvaCheck.addEventListener("change", () => {
    isTvaSubject = globalTvaCheck.checked;
    localStorage.setItem("suivi_mandats_tva", isTvaSubject);
    calculateCommission();
    updateKPIs();
    renderMandats();
  });

  document.getElementById("view-table-btn").addEventListener("click", () => switchView("table"));
  document.getElementById("view-cards-btn").addEventListener("click", () => switchView("cards"));

  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.filter;
      renderMandats();
    });
  });

  searchInputEl.addEventListener("input", renderMandats);

  const sameAddrCheck = document.getElementById("check-same-address");
  const addrBienInput = document.getElementById("field-adresse-bien");
  const addrVendeurInput = document.getElementById("field-adresse-vendeur");

  sameAddrCheck.addEventListener("change", () => {
    if (sameAddrCheck.checked) {
      addrVendeurInput.value = addrBienInput.value;
      addrVendeurInput.readOnly = true;
    } else {
      addrVendeurInput.readOnly = false;
    }
  });

  addrBienInput.addEventListener("input", () => {
    if (sameAddrCheck.checked) {
      addrVendeurInput.value = addrBienInput.value;
    }
  });

  [faiInput, netInput].forEach(el => {
    el.addEventListener("input", () => {
      const fai = parseFloat(faiInput.value) || 0;
      const net = parseFloat(netInput.value) || 0;
      if (fai >= net && fai > 0) {
        honoInput.value = (fai - net).toFixed(2);
      }
      calculateCommission();
    });
  });

  [honoInput, tauxInput].forEach(el => {
    el.addEventListener("input", calculateCommission);
  });

  formEl.addEventListener("submit", handleSave);
}

// =========================================================
// GESTION DES PERSONNES (Nom <-> Tél <-> Email)
// Format stocké dans Google Sheets : "Nom: Valeur | Nom: Valeur"
// =========================================================
function parseNamedMap(str) {
  const map = new Map();
  if (!str || !String(str).trim()) return map;
  String(str).split("|").forEach(part => {
    const trimmed = part.trim();
    if (!trimmed) return;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0) {
      const name = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1).trim();
      if (name) map.set(name, val);
    }
  });
  return map;
}

function parsePeople(nomStr, telStr, emailStr) {
  const people = [];
  const telMap = parseNamedMap(telStr);
  const emailMap = parseNamedMap(emailStr);
  const seen = new Set();

  if (telMap.size > 0 || emailMap.size > 0) {
    const allNames = new Set([...telMap.keys(), ...emailMap.keys()]);
    allNames.forEach(nom => {
      people.push({ nom, tel: telMap.get(nom) || "", email: emailMap.get(nom) || "" });
      seen.add(nom);
    });
    if (nomStr && String(nomStr).trim()) {
      String(nomStr).split(",").map(s => s.trim()).filter(Boolean).forEach(n => {
        if (!seen.has(n)) people.push({ nom: n, tel: "", email: "" });
      });
    }
    return people;
  }

  const rawNom = String(nomStr || "").trim();
  const rawTel = String(telStr || "").trim();
  const rawEmail = String(emailStr || "").trim();
  if (rawNom || rawTel || rawEmail) {
    people.push({ nom: rawNom, tel: rawTel, email: rawEmail });
  }
  return people;
}

function serializePeople(listEl) {
  const rows = Array.from(listEl.querySelectorAll(".person-row"));
  const people = rows.map(row => ({
    nom: row.querySelector(".p-nom").value.trim(),
    tel: row.querySelector(".p-tel").value.trim(),
    email: row.querySelector(".p-email").value.trim()
  })).filter(p => p.nom || p.tel || p.email);

  const nomJoined = people.map(p => p.nom).filter(Boolean).join(", ");
  const telJoined = people
    .filter(p => p.tel)
    .map(p => p.nom ? `${p.nom}: ${p.tel}` : p.tel)
    .join(" | ");
  const emailJoined = people
    .filter(p => p.email)
    .map(p => p.nom ? `${p.nom}: ${p.email}` : p.email)
    .join(" | ");

  return { nomJoined, telJoined, emailJoined };
}

function addPersonRow(listEl, person = { nom: "", tel: "", email: "" }) {
  const row = document.createElement("div");
  row.className = "person-row";
  row.innerHTML = `
    <input type="text" class="p-nom" placeholder="Nom & Prénom" value="${escapeHtml(person.nom)}">
    <input type="tel" class="p-tel" placeholder="Téléphone" value="${escapeHtml(person.tel)}">
    <input type="email" class="p-email" placeholder="Email" value="${escapeHtml(person.email)}">
    <button type="button" class="btn-remove-person" title="Retirer cette personne">&times;</button>
  `;
  row.querySelector(".btn-remove-person").addEventListener("click", () => row.remove());
  listEl.appendChild(row);
}

function renderPeopleLines(people, extraClass = "") {
  if (!people || people.length === 0) return "";
  return `
    <div class="person-lines">
      ${people.map(p => {
        const telClean = (p.tel || "").replace(/[^\d+]/g, "");
        return `
          <div class="person-line">
            ${p.nom ? `<strong>${escapeHtml(p.nom)}</strong>` : ""}
            ${p.tel ? `<a class="contact-link ${extraClass}" href="tel:${escapeHtml(telClean)}">📞 ${escapeHtml(p.tel)}</a>` : ""}
            ${p.email ? `<a class="contact-link ${extraClass}" href="mailto:${escapeHtml(p.email)}">✉️ ${escapeHtml(p.email)}</a>` : ""}
          </div>
        `;
      }).join("")}
    </div>
  `;
}

// =========================================================
// VUES, CALCULS & SYNCHRO GOOGLE SHEETS
// =========================================================
function switchView(view) {
  currentView = view;
  localStorage.setItem("suivi_mandats_view", view);
  applyViewButtonsState();
  renderMandats();
}

function applyViewButtonsState() {
  document.getElementById("view-table-btn").classList.toggle("active", currentView === "table");
  document.getElementById("view-cards-btn").classList.toggle("active", currentView === "cards");
}

function computeFinances(honoTTCVal, tauxVal) {
  const caTTC = parseFloat(honoTTCVal) || 0;
  const caHT = caTTC / 1.20;
  const taux = parseFloat(tauxVal) || 0;
  const comHT = caHT * (taux / 100);
  const comTTC = isTvaSubject ? comHT * 1.20 : comHT;
  return { caTTC, caHT, comHT, comTTC };
}

function calculateCommission() {
  const { caHT, comHT, comTTC } = computeFinances(honoInput.value, tauxInput.value);
  caHtInput.value = caHT.toFixed(2);
  comHtInput.value = comHT.toFixed(2);
  comTtcInput.value = comTTC.toFixed(2);
}

function normalizeDateISO(dateStr) {
  if (!dateStr) return "";
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (isNaN(d.getTime())) return str;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

function daysBetween(startStr, endStr) {
  const s = normalizeDateISO(startStr);
  const e = normalizeDateISO(endStr);
  if (!s || !e) return null;
  const d1 = new Date(s + "T00:00:00");
  const d2 = new Date(e + "T00:00:00");
  const diff = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff : null;
}

async function loadMandats() {
  loaderEl.classList.remove("hidden");
  containerEl.innerHTML = "";

  try {
    const response = await fetch(SCRIPT_URL);
    const data = await response.json();
    allMandats = Array.isArray(data) ? data : [];
    allMandats.sort((a, b) => normalizeDateISO(b.Date_Mandat).localeCompare(normalizeDateISO(a.Date_Mandat)));
    updateKPIs();
    renderMandats();
  } catch (err) {
    console.error("Erreur chargement :", err);
    containerEl.innerHTML = `<p style="color:#dc2626; background:#fee2e2; padding:1rem; border-radius:8px;">Erreur de connexion au tableur Google Sheets. Vérifie ton déploiement Apps Script.</p>`;
  } finally {
    loaderEl.classList.add("hidden");
  }
}

function updateKPIs() {
  let actifs = 0, compromis = 0, actes = 0, annules = 0;
  let acteCaHT = 0, acteCaTTC = 0, acteComHT = 0, acteComTTC = 0;
  let compCaHT = 0, compCaTTC = 0, compComHT = 0, compComTTC = 0;
  let pipeCaHT = 0, pipeCaTTC = 0, pipeComHT = 0, pipeComTTC = 0;

  allMandats.forEach(m => {
    const { caTTC, caHT, comHT, comTTC } = computeFinances(m.Honoraires_TTC, m.Taux_Commission);
    const statut = m.Statut || "En commercialisation";

    if (statut !== "Annulé") {
      pipeCaHT += caHT;
      pipeCaTTC += caTTC;
      pipeComHT += comHT;
      pipeComTTC += comTTC;
    }

    if (statut === "En commercialisation") {
      actifs++;
    } else if (statut === "Sous compromis") {
      compromis++;
      compCaHT += caHT;
      compCaTTC += caTTC;
      compComHT += comHT;
      compComTTC += comTTC;
    } else if (statut === "Acté / Facturé") {
      actes++;
      acteCaHT += caHT;
      acteCaTTC += caTTC;
      acteComHT += comHT;
      acteComTTC += comTTC;
    } else if (statut === "Annulé") {
      annules++;
    }
  });

  document.getElementById("kpi-actifs").textContent = `${actifs} actif${actifs > 1 ? "s" : ""}`;
  document.getElementById("kpi-compromis-sub").textContent = `${compromis} sous compromis · ${actes} acté${actes > 1 ? "s" : ""}`;
  document.getElementById("kpi-ca-hono-ht").textContent = formatMoney(acteCaHT);
  document.getElementById("kpi-ca-hono-ttc").textContent = formatMoney(acteCaTTC);
  document.getElementById("kpi-nb-actes").textContent = `${actes} vente${actes > 1 ? "s" : ""} actée${actes > 1 ? "s" : ""}`;
  document.getElementById("kpi-com-acte-ht").textContent = formatMoney(acteComHT);
  document.getElementById("kpi-com-acte-ttc").textContent = formatMoney(acteComTTC);
  document.getElementById("kpi-tva-mention").textContent = isTvaSubject
    ? "TVA 20% incluse sur commission"
    : "Franchise TVA (Art. 293B — HT = TTC)";
  document.getElementById("kpi-comp-ca-ht").textContent = formatMoney(compCaHT);
  document.getElementById("kpi-comp-com-ht").textContent = formatMoney(compComHT);
  document.getElementById("kpi-comp-ttc-sub").textContent = `CA TTC : ${formatMoney(compCaTTC)} · Com. TTC : ${formatMoney(compComTTC)}`;
  document.getElementById("kpi-pipe-ca-ht").textContent = formatMoney(pipeCaHT);
  document.getElementById("kpi-pipe-com-ht").textContent = formatMoney(pipeComHT);
  document.getElementById("kpi-pipe-ttc-sub").textContent = `CA TTC : ${formatMoney(pipeCaTTC)} · Com. TTC : ${formatMoney(pipeComTTC)}`;

  document.getElementById("count-all").textContent = allMandats.length;
  document.getElementById("count-actif").textContent = actifs;
  document.getElementById("count-compromis").textContent = compromis;
  document.getElementById("count-acte").textContent = actes;
  document.getElementById("count-annule").textContent = annules;
}

function renderMandats() {
  const query = searchInputEl.value.toLowerCase().trim();
  containerEl.innerHTML = "";

  const filtered = allMandats.filter(m => {
    const matchFilter = currentFilter === "TOUS" || m.Statut === currentFilter;
    const searchStr = `${m.Num_Mandat} ${m.Nom_Vendeur} ${m.Tel_Vendeur} ${m.Email_Vendeur} ${m.Nom_Acquereur} ${m.Tel_Acquereur} ${m.Email_Acquereur} ${m.Nom_Notaire} ${m.Tel_Notaire} ${m.Email_Notaire} ${m.Adresse_Bien} ${m.Adresse_Vendeur} ${m.Notes}`.toLowerCase();
    const matchSearch = !query || searchStr.includes(query);
    return matchFilter && matchSearch;
  });

  if (filtered.length === 0) {
    containerEl.innerHTML = `<div style="background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:3rem; text-align:center; color:#64748b;">Aucun mandat ne correspond à ce filtre.</div>`;
    return;
  }

  if (currentView === "table") {
    renderTableView(filtered);
  } else {
    renderCardsView(filtered);
  }
}

function renderTableView(mandats) {
  const wrapper = document.createElement("div");
  wrapper.className = "table-wrapper";

  const rowsHtml = mandats.map((m, idx) => {
    const badgeClass = getBadgeClass(m.Statut);
    const factPPDone = isYes(m.Facture_PP_Envoyee);
    const factComDone = isYes(m.Facture_Com_Envoyee);
    const { caTTC, caHT, comHT, comTTC } = computeFinances(m.Honoraires_TTC, m.Taux_Commission);

    const vendeurs = parsePeople(m.Nom_Vendeur, m.Tel_Vendeur, m.Email_Vendeur);
    const acquereurs = parsePeople(m.Nom_Acquereur, m.Tel_Acquereur, m.Email_Acquereur);
    const notaires = parsePeople(m.Nom_Notaire, m.Tel_Notaire, m.Email_Notaire);

    return `
      <tr>
        <td class="col-num">
          N° ${escapeHtml(m.Num_Mandat || "N/C")}
          <span class="col-date-sub">Signé le ${formatDateFR(m.Date_Mandat)}</span>
        </td>
        <td>
          <div class="cell-adresse">${escapeHtml(m.Adresse_Bien || "")}</div>
          ${renderPeopleLines(vendeurs)}
          ${acquereurs.length ? `<div style="margin-top:0.35rem; font-size:0.72rem; font-weight:700; color:#166534; text-transform:uppercase;">Acquéreur(s)</div>${renderPeopleLines(acquereurs, "acq")}` : ""}
          ${notaires.length ? `<div style="margin-top:0.35rem; font-size:0.72rem; font-weight:700; color:#6b21a8; text-transform:uppercase;">Notaire(s)</div>${renderPeopleLines(notaires, "notaire")}` : ""}
        </td>
        <td>
          <span class="badge ${badgeClass}">${escapeHtml(m.Statut || "En cours")}</span>
        </td>
        <td>
          <div class="mini-stepper">
            ${buildMiniStep("Mandat", m.Date_Mandat)}
            ${buildMiniStep("L.I.A.", m.Date_LIA)}
            ${buildMiniStep("Compromis", m.Date_Compromis)}
            ${buildMiniStep("Acte", m.Date_Acte)}
          </div>
        </td>
        <td class="cell-money">
          <strong>${formatMoney(m.Prix_FAI)} FAI</strong>
          <span>Net : ${formatMoney(m.Net_Vendeur)}</span>
        </td>
        <td class="cell-money">
          <strong>${formatMoney(caHT)} HT</strong>
          <span>${formatMoney(caTTC)} TTC</span>
        </td>
        <td class="cell-money cell-com">
          <strong>${formatMoney(comHT)} HT</strong>
          <span>${formatMoney(comTTC)} TTC (${m.Taux_Commission || 0}%)</span>
        </td>
        <td>
          <div class="inv-stack">
            <span class="inv-badge ${factPPDone ? "done" : ""}">
              ${factPPDone ? "✓ Fact. PP " + formatDateShort(m.Date_Facture_PP) : "⏳ Fact. PP"}
            </span>
            <span class="inv-badge ${factComDone ? "done" : ""}">
              ${factComDone ? "✓ Ma fact. " + formatDateShort(m.Date_Facture_Com) : "⏳ Ma fact."}
            </span>
          </div>
        </td>
        <td style="text-align:right;">
          <button class="btn btn-secondary btn-edit" data-idx="${idx}">Gérer</button>
        </td>
      </tr>
    `;
  }).join("");

  wrapper.innerHTML = `
    <table class="mandats-table">
      <thead>
        <tr>
          <th>Mandat</th>
          <th>Bien & Parties</th>
          <th>Statut</th>
          <th>Avancement chronologique</th>
          <th>Prix Bien</th>
          <th>CA (Honoraires)</th>
          <th>Ma Commission</th>
          <th>Facturation</th>
          <th style="text-align:right;">Action</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  wrapper.querySelectorAll(".btn-edit").forEach(btn => {
    btn.addEventListener("click", () => {
      const m = mandats[parseInt(btn.dataset.idx, 10)];
      openModal(m);
    });
  });

  containerEl.appendChild(wrapper);
}

function buildMiniStep(label, dateVal) {
  const done = Boolean(normalizeDateISO(dateVal));
  return `
    <div class="step-dot ${done ? "done" : ""}">
      <div class="step-bar"></div>
      <span class="step-label">${label}</span>
      <span class="step-date">${done ? formatDateShort(dateVal) : "—"}</span>
    </div>
  `;
}

function renderCardsView(mandats) {
  const grid = document.createElement("div");
  grid.className = "dossier-grid";

  mandats.forEach((m, idx) => {
    const badgeClass = getBadgeClass(m.Statut);
    const factPPDone = isYes(m.Facture_PP_Envoyee);
    const factComDone = isYes(m.Facture_Com_Envoyee);
    const { caTTC, caHT, comHT, comTTC } = computeFinances(m.Honoraires_TTC, m.Taux_Commission);

    const delayLia = daysBetween(m.Date_Mandat, m.Date_LIA);
    const delayComp = daysBetween(m.Date_LIA || m.Date_Mandat, m.Date_Compromis);
    const delayActe = daysBetween(m.Date_Compromis, m.Date_Acte);
    const delayTotal = daysBetween(m.Date_Mandat, m.Date_Acte);

    const mapsUrl = m.Adresse_Bien
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.Adresse_Bien)}`
      : "";

    const vendeurs = parsePeople(m.Nom_Vendeur, m.Tel_Vendeur, m.Email_Vendeur);
    const acquereurs = parsePeople(m.Nom_Acquereur, m.Tel_Acquereur, m.Email_Acquereur);
    const notaires = parsePeople(m.Nom_Notaire, m.Tel_Notaire, m.Email_Notaire);

    const sheet = document.createElement("article");
    sheet.className = "dossier-sheet";
    sheet.innerHTML = `
      <div class="ds-header">
        <div class="ds-title-group">
          <span class="ds-mandat-tag">Mandat N° ${escapeHtml(m.Num_Mandat || "N/C")}</span>
          <span class="badge ${badgeClass}">${escapeHtml(m.Statut || "En cours")}</span>
        </div>
        <button class="btn btn-secondary btn-sm btn-edit" data-idx="${idx}">Modifier le dossier</button>
      </div>

      <div class="ds-body">
        <div class="ds-parties-grid">
          <div class="ds-info-box">
            <div class="ds-box-label">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              Bien immobilier
            </div>
            <div class="ds-box-main">${escapeHtml(m.Adresse_Bien || "Adresse non renseignée")}</div>
            ${mapsUrl ? `<a href="${mapsUrl}" target="_blank" rel="noopener" style="font-size:0.76rem; color:#2563eb; text-decoration:none; font-weight:600;">Voir sur Google Maps ↗</a>` : ""}
          </div>

          <div class="ds-info-box">
            <div class="ds-box-label">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Propriétaire(s) / Vendeur(s)
            </div>
            <div class="ds-box-sub">${escapeHtml(m.Adresse_Vendeur || "Adresse identique au bien")}</div>
            ${renderPeopleLines(vendeurs)}
          </div>

          ${acquereurs.length ? `
          <div class="ds-info-box ${notaires.length ? "" : "full-width"}">
            <div class="ds-box-label">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
              Acquéreur(s)
            </div>
            ${renderPeopleLines(acquereurs, "acq")}
          </div>
          ` : ""}

          ${notaires.length ? `
          <div class="ds-info-box ${acquereurs.length ? "" : "full-width"}">
            <div class="ds-box-label">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l9 4.5v2H3v-2L12 3z"/><path d="M5 10v7m4-7v7m6-7v7m4-7v7"/><path d="M3 21h18"/></svg>
              Notaire(s)
            </div>
            ${renderPeopleLines(notaires, "notaire")}
          </div>
          ` : ""}
        </div>

        <div>
          <div class="ds-section-title">
            Chronologie du dossier ${delayTotal !== null ? `· Durée totale : ${delayTotal} jours` : ""}
          </div>
          <div class="ds-stepper">
            <div class="ds-step ${normalizeDateISO(m.Date_Mandat) ? "done" : ""}">
              <div class="ds-step-name">1. Mandat</div>
              <div class="ds-step-date">${formatDateFR(m.Date_Mandat)}</div>
            </div>
            <div class="ds-step ${normalizeDateISO(m.Date_LIA) ? "done" : ""}">
              <div class="ds-step-name">2. L.I.A.</div>
              <div class="ds-step-date">${formatDateFR(m.Date_LIA)}</div>
              ${delayLia !== null ? `<span class="ds-step-delay">+${delayLia} j</span>` : ""}
            </div>
            <div class="ds-step ${normalizeDateISO(m.Date_Compromis) ? "done" : ""}">
              <div class="ds-step-name">3. Compromis</div>
              <div class="ds-step-date">${formatDateFR(m.Date_Compromis)}</div>
              ${delayComp !== null ? `<span class="ds-step-delay">+${delayComp} j</span>` : ""}
            </div>
            <div class="ds-step ${normalizeDateISO(m.Date_Acte) ? "done" : ""}">
              <div class="ds-step-name">4. Acte définitif</div>
              <div class="ds-step-date">${formatDateFR(m.Date_Acte)}</div>
              ${delayActe !== null ? `<span class="ds-step-delay">+${delayActe} j</span>` : ""}
            </div>
          </div>
        </div>

        <div>
          <div class="ds-section-title">Ventilation financière</div>
          <div class="ds-finance-grid">
            <div class="ds-fin-card">
              <div class="ds-fin-title">Prix du bien</div>
              <div class="ds-fin-row"><span>Prix FAI</span><strong>${formatMoney(m.Prix_FAI)}</strong></div>
              <div class="ds-fin-row"><span>Net Vendeur</span><strong>${formatMoney(m.Net_Vendeur)}</strong></div>
            </div>

            <div class="ds-fin-card">
              <div class="ds-fin-title">CA Agence (Honoraires)</div>
              <div class="ds-fin-row"><span>CA HT</span><strong>${formatMoney(caHT)}</strong></div>
              <div class="ds-fin-row"><span>CA TTC</span><strong>${formatMoney(caTTC)}</strong></div>
            </div>

            <div class="ds-fin-card accent">
              <div class="ds-fin-title">Ma Commission (${m.Taux_Commission || 0}%)</div>
              <div class="ds-fin-row"><span>Com. HT</span><strong>${formatMoney(comHT)}</strong></div>
              <div class="ds-fin-row"><span>Com. TTC</span><strong>${formatMoney(comTTC)}</strong></div>
            </div>
          </div>
        </div>
      </div>

      <div class="ds-footer-block">
        <div class="ds-invoices-row">
          <span class="inv-badge ${factPPDone ? "done" : ""}">
            ${factPPDone ? "✓ Facture honoraires PP envoyée le " + formatDateFR(m.Date_Facture_PP) : "⏳ Facture honoraires PP en attente"}
          </span>
          <span class="inv-badge ${factComDone ? "done" : ""}">
            ${factComDone ? "✓ Ma facture commission envoyée le " + formatDateFR(m.Date_Facture_Com) : "⏳ Ma facture commission à envoyer"}
          </span>
        </div>
        ${m.Notes ? `<div class="ds-notes-box"><strong>Suivi & Notes :</strong> ${escapeHtml(m.Notes)}</div>` : ""}
      </div>
    `;

    sheet.querySelector(".btn-edit").addEventListener("click", () => openModal(m));
    grid.appendChild(sheet);
  });

  containerEl.appendChild(grid);
}

function openModal(mandat = null) {
  formEl.reset();
  vendeursListEl.innerHTML = "";
  acquereursListEl.innerHTML = "";
  notairesListEl.innerHTML = "";

  const deleteBtn = document.getElementById("btn-delete");
  const modalTitle = document.getElementById("modal-title");
  const sameAddrCheck = document.getElementById("check-same-address");
  const addrVendeurInput = document.getElementById("field-adresse-vendeur");

  sameAddrCheck.checked = false;
  addrVendeurInput.readOnly = false;

  if (mandat) {
    modalTitle.textContent = `Modifier le mandat ${mandat.Num_Mandat || ""}`;
    deleteBtn.classList.remove("hidden");

    document.getElementById("field-id").value = mandat.ID || "";
    document.getElementById("field-statut").value = mandat.Statut || "En commercialisation";
    document.getElementById("field-num-mandat").value = mandat.Num_Mandat || "";
    document.getElementById("field-date-mandat").value = normalizeDateISO(mandat.Date_Mandat);
    document.getElementById("field-adresse-bien").value = mandat.Adresse_Bien || "";
    document.getElementById("field-adresse-vendeur").value = mandat.Adresse_Vendeur || "";

    if (mandat.Adresse_Bien && mandat.Adresse_Bien === mandat.Adresse_Vendeur) {
      sameAddrCheck.checked = true;
      addrVendeurInput.readOnly = true;
    }

    const vendeurs = parsePeople(mandat.Nom_Vendeur, mandat.Tel_Vendeur, mandat.Email_Vendeur);
    if (vendeurs.length) {
      vendeurs.forEach(p => addPersonRow(vendeursListEl, p));
    } else {
      addPersonRow(vendeursListEl);
    }

    const acquereurs = parsePeople(mandat.Nom_Acquereur, mandat.Tel_Acquereur, mandat.Email_Acquereur);
    acquereurs.forEach(p => addPersonRow(acquereursListEl, p));

    const notaires = parsePeople(mandat.Nom_Notaire, mandat.Tel_Notaire, mandat.Email_Notaire);
    notaires.forEach(p => addPersonRow(notairesListEl, p));

    document.getElementById("field-prix-fai").value = mandat.Prix_FAI || "";
    document.getElementById("field-net-vendeur").value = mandat.Net_Vendeur || "";
    document.getElementById("field-honoraires").value = mandat.Honoraires_TTC || "";
    document.getElementById("field-taux-com").value = mandat.Taux_Commission || 60;
    calculateCommission();

    document.getElementById("field-date-lia").value = normalizeDateISO(mandat.Date_LIA);
    document.getElementById("field-date-compromis").value = normalizeDateISO(mandat.Date_Compromis);
    document.getElementById("field-date-acte").value = normalizeDateISO(mandat.Date_Acte);

    document.getElementById("field-facture-pp").checked = isYes(mandat.Facture_PP_Envoyee);
    document.getElementById("field-date-facture-pp").value = normalizeDateISO(mandat.Date_Facture_PP);

    document.getElementById("field-facture-com").checked = isYes(mandat.Facture_Com_Envoyee);
    document.getElementById("field-date-facture-com").value = normalizeDateISO(mandat.Date_Facture_Com);

    document.getElementById("field-notes").value = mandat.Notes || "";
  } else {
    modalTitle.textContent = "Nouveau mandat";
    deleteBtn.classList.add("hidden");
    document.getElementById("field-id").value = "ID-" + Date.now();
    document.getElementById("field-taux-com").value = 60;
    addPersonRow(vendeursListEl);
    calculateCommission();
  }

  modalEl.classList.remove("hidden");
}

function closeModal() {
  modalEl.classList.add("hidden");
}

async function handleSave(e) {
  e.preventDefault();
  const saveBtn = document.getElementById("btn-save");
  saveBtn.disabled = true;
  saveBtn.textContent = "Enregistrement...";

  const v = serializePeople(vendeursListEl);
  const a = serializePeople(acquereursListEl);
  const n = serializePeople(notairesListEl);

  const record = {
    ID: document.getElementById("field-id").value,
    Statut: document.getElementById("field-statut").value,
    Num_Mandat: document.getElementById("field-num-mandat").value.trim(),
    Date_Mandat: document.getElementById("field-date-mandat").value,
    Nom_Vendeur: v.nomJoined,
    Tel_Vendeur: v.telJoined,
    Email_Vendeur: v.emailJoined,
    Adresse_Vendeur: document.getElementById("field-adresse-vendeur").value.trim(),
    Adresse_Bien: document.getElementById("field-adresse-bien").value.trim(),
    Nom_Acquereur: a.nomJoined,
    Tel_Acquereur: a.telJoined,
    Email_Acquereur: a.emailJoined,
    Nom_Notaire: n.nomJoined,
    Tel_Notaire: n.telJoined,
    Email_Notaire: n.emailJoined,
    Prix_FAI: parseFloat(document.getElementById("field-prix-fai").value) || 0,
    Net_Vendeur: parseFloat(document.getElementById("field-net-vendeur").value) || 0,
    Honoraires_TTC: parseFloat(document.getElementById("field-honoraires").value) || 0,
    Taux_Commission: parseFloat(document.getElementById("field-taux-com").value) || 0,
    Commission_HT: parseFloat(document.getElementById("field-com-ht").value) || 0,
    Date_LIA: document.getElementById("field-date-lia").value,
    Date_Compromis: document.getElementById("field-date-compromis").value,
    Date_Acte: document.getElementById("field-date-acte").value,
    Facture_PP_Envoyee: document.getElementById("field-facture-pp").checked ? "Oui" : "Non",
    Date_Facture_PP: document.getElementById("field-date-facture-pp").value,
    Facture_Com_Envoyee: document.getElementById("field-facture-com").checked ? "Oui" : "Non",
    Date_Facture_Com: document.getElementById("field-date-facture-com").value,
    Notes: document.getElementById("field-notes").value.trim()
  };

  try {
    await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({ action: "save", data: record })
    });
    closeModal();
    await loadMandats();
  } catch (err) {
    console.error("Erreur sauvegarde :", err);
    alert("Erreur lors de l'enregistrement dans Google Sheets.");
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Enregistrer dans le tableur";
  }
}

async function handleDelete() {
  const id = document.getElementById("field-id").value;
  if (!confirm("Supprimer définitivement ce mandat du tableur ?")) return;

  try {
    await fetch(SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({ action: "delete", data: { ID: id } })
    });
    closeModal();
    await loadMandats();
  } catch (err) {
    console.error("Erreur suppression :", err);
    alert("Impossible de supprimer le mandat.");
  }
}

function isYes(val) {
  return val === true || val === "TRUE" || val === "Oui";
}

function getBadgeClass(statut) {
  if (statut === "Sous compromis") return "badge-compromis";
  if (statut === "Acté / Facturé") return "badge-acte";
  if (statut === "Annulé") return "badge-annule";
  return "badge-actif";
}

function formatMoney(val) {
  const num = parseFloat(val) || 0;
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(num);
}

function formatDateFR(dateStr) {
  const iso = normalizeDateISO(dateStr);
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateShort(dateStr) {
  const iso = normalizeDateISO(dateStr);
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0].slice(2)}`;
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
