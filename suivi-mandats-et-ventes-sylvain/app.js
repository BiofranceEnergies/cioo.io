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

  // Bascule régime TVA (Franchise Art. 293B vs Assujetti 20%)
  globalTvaCheck.addEventListener("change", () => {
    isTvaSubject = globalTvaCheck.checked;
    localStorage.setItem("suivi_mandats_tva", isTvaSubject);
    calculateCommission();
    updateKPIs();
    renderMandats();
  });

  // Bascule vue Tableau / Fiches
  document.getElementById("view-table-btn").addEventListener("click", () => switchView("table"));
  document.getElementById("view-cards-btn").addEventListener("click", () => switchView("cards"));

  // Filtres onglets
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.filter;
      renderMandats();
    });
  });

  // Recherche texte
  searchInputEl.addEventListener("input", renderMandats);

  // Case à cocher "Adresse vendeur identique au bien"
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

  // Calculs automatiques FAI / Net Vendeur / CA HT & TTC / Commission HT & TTC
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

  // Soumission du formulaire
  formEl.addEventListener("submit", handleSave);
}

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

// Normalise n'importe quelle date (ISO UTC ou YYYY-MM-DD) en YYYY-MM-DD heure locale France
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

// Charger les données depuis Google Sheets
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

// Mise à jour des compteurs en haut et dans les onglets
function updateKPIs() {
  let actifs = 0;
  let compromis = 0;
  let actes = 0;
  let annules = 0;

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

  // Carte 1 : Portefeuille
  document.getElementById("kpi-actifs").textContent = `${actifs} actif${actifs > 1 ? "s" : ""}`;
  document.getElementById("kpi-compromis-sub").textContent = `${compromis} sous compromis · ${actes} acté${actes > 1 ? "s" : ""}`;

  // Carte 2 : CA Acté (Honoraires)
  document.getElementById("kpi-ca-hono-ht").textContent = formatMoney(acteCaHT);
  document.getElementById("kpi-ca-hono-ttc").textContent = formatMoney(acteCaTTC);
  document.getElementById("kpi-nb-actes").textContent = `${actes} vente${actes > 1 ? "s" : ""} actée${actes > 1 ? "s" : ""}`;

  // Carte 3 : Ma Commission Actée
  document.getElementById("kpi-com-acte-ht").textContent = formatMoney(acteComHT);
  document.getElementById("kpi-com-acte-ttc").textContent = formatMoney(acteComTTC);
  document.getElementById("kpi-tva-mention").textContent = isTvaSubject
    ? "TVA 20% incluse sur commission"
    : "Franchise TVA (Art. 293B — HT = TTC)";

  // Carte 4 : Sous Compromis
  document.getElementById("kpi-comp-ca-ht").textContent = formatMoney(compCaHT);
  document.getElementById("kpi-comp-com-ht").textContent = formatMoney(compComHT);
  document.getElementById("kpi-comp-ttc-sub").textContent = `CA TTC : ${formatMoney(compCaTTC)} · Com. TTC : ${formatMoney(compComTTC)}`;

  // Carte 5 : Pipe Total
  document.getElementById("kpi-pipe-ca-ht").textContent = formatMoney(pipeCaHT);
  document.getElementById("kpi-pipe-com-ht").textContent = formatMoney(pipeComHT);
  document.getElementById("kpi-pipe-ttc-sub").textContent = `CA TTC : ${formatMoney(pipeCaTTC)} · Com. TTC : ${formatMoney(pipeComTTC)}`;

  // Compteurs dans les onglets
  document.getElementById("count-all").textContent = allMandats.length;
  document.getElementById("count-actif").textContent = actifs;
  document.getElementById("count-compromis").textContent = compromis;
  document.getElementById("count-acte").textContent = actes;
  document.getElementById("count-annule").textContent = annules;
}

// Affichage principal (Tableau ou Fiches)
function renderMandats() {
  const query = searchInputEl.value.toLowerCase().trim();
  containerEl.innerHTML = "";

  const filtered = allMandats.filter(m => {
    const matchFilter = currentFilter === "TOUS" || m.Statut === currentFilter;
    const searchStr = `${m.Num_Mandat} ${m.Nom_Vendeur} ${m.Adresse_Bien} ${m.Adresse_Vendeur} ${m.Notes}`.toLowerCase();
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

// VUE 1 : TABLEAU DE PILOTAGE
function renderTableView(mandats) {
  const wrapper = document.createElement("div");
  wrapper.className = "table-wrapper";

  const rowsHtml = mandats.map((m, idx) => {
    const badgeClass = getBadgeClass(m.Statut);
    const factPPDone = isYes(m.Facture_PP_Envoyee);
    const factComDone = isYes(m.Facture_Com_Envoyee);
    const { caTTC, caHT, comHT, comTTC } = computeFinances(m.Honoraires_TTC, m.Taux_Commission);

    return `
      <tr>
        <td class="col-num">
          N° ${escapeHtml(m.Num_Mandat || "N/C")}
          <span class="col-date-sub">Signé le ${formatDateFR(m.Date_Mandat)}</span>
        </td>
        <td>
          <div class="cell-vendeur">${escapeHtml(m.Nom_Vendeur || "—")}</div>
          <div class="cell-adresse">${escapeHtml(m.Adresse_Bien || "")}</div>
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
          <th>Vendeur & Bien</th>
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

// VUE 2 : FICHES LARGES HORIZONTALES
function renderCardsView(mandats) {
  const stack = document.createElement("div");
  stack.className = "cards-stack";

  mandats.forEach((m, idx) => {
    const badgeClass = getBadgeClass(m.Statut);
    const factPPDone = isYes(m.Facture_PP_Envoyee);
    const factComDone = isYes(m.Facture_Com_Envoyee);
    const { caTTC, caHT, comHT, comTTC } = computeFinances(m.Honoraires_TTC, m.Taux_Commission);

    const card = document.createElement("div");
    card.className = "wide-card";
    card.innerHTML = `
      <div>
        <div class="wc-header">
          <span class="wc-num">Mandat ${escapeHtml(m.Num_Mandat || "N/C")}</span>
          <span class="badge ${badgeClass}">${escapeHtml(m.Statut || "En cours")}</span>
        </div>
        <div class="wc-vendeur">${escapeHtml(m.Nom_Vendeur || "Vendeur inconnu")}</div>
        <div class="wc-adresse">${escapeHtml(m.Adresse_Bien || "")}</div>
        ${m.Notes ? `<div class="wc-notes">${escapeHtml(m.Notes)}</div>` : ""}
      </div>

      <div class="wc-timeline">
        <div class="tl-step ${normalizeDateISO(m.Date_Mandat) ? "done" : ""}">
          <span class="tl-title">Mandat</span>
          <span class="tl-val">${formatDateFR(m.Date_Mandat)}</span>
        </div>
        <div class="tl-step ${normalizeDateISO(m.Date_LIA) ? "done" : ""}">
          <span class="tl-title">L.I.A. (Offre)</span>
          <span class="tl-val">${formatDateFR(m.Date_LIA)}</span>
        </div>
        <div class="tl-step ${normalizeDateISO(m.Date_Compromis) ? "done" : ""}">
          <span class="tl-title">Compromis</span>
          <span class="tl-val">${formatDateFR(m.Date_Compromis)}</span>
        </div>
        <div class="tl-step ${normalizeDateISO(m.Date_Acte) ? "done" : ""}">
          <span class="tl-title">Acte définitif</span>
          <span class="tl-val">${formatDateFR(m.Date_Acte)}</span>
        </div>
      </div>

      <div class="wc-finances">
        <div class="wc-fin-item">
          <span>Prix FAI / Net</span>
          <strong>${formatMoney(m.Prix_FAI)}</strong>
          <span>Net : ${formatMoney(m.Net_Vendeur)}</span>
        </div>
        <div class="wc-fin-item">
          <span>CA HT / TTC</span>
          <strong>${formatMoney(caHT)} HT</strong>
          <span>${formatMoney(caTTC)} TTC</span>
        </div>
        <div class="wc-fin-item com">
          <span>Ma Com. (${m.Taux_Commission || 0}%)</span>
          <strong>${formatMoney(comHT)} HT</strong>
          <span>${formatMoney(comTTC)} TTC</span>
        </div>
      </div>

      <div class="wc-actions">
        <div class="inv-stack">
          <span class="inv-badge ${factPPDone ? "done" : ""}">
            ${factPPDone ? "✓ Facture PP (" + formatDateFR(m.Date_Facture_PP) + ")" : "⏳ Facture PP"}
          </span>
          <span class="inv-badge ${factComDone ? "done" : ""}">
            ${factComDone ? "✓ Ma facture (" + formatDateFR(m.Date_Facture_Com) + ")" : "⏳ Ma facture"}
          </span>
        </div>
        <button class="btn btn-secondary btn-edit" data-idx="${idx}">Modifier / Compléter</button>
      </div>
    `;

    card.querySelector(".btn-edit").addEventListener("click", () => openModal(m));
    stack.appendChild(card);
  });

  containerEl.appendChild(stack);
}

// Ouvrir la modale (Création ou Édition)
function openModal(mandat = null) {
  formEl.reset();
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
    document.getElementById("field-nom-vendeur").value = mandat.Nom_Vendeur || "";
    document.getElementById("field-adresse-bien").value = mandat.Adresse_Bien || "";
    document.getElementById("field-adresse-vendeur").value = mandat.Adresse_Vendeur || "";

    if (mandat.Adresse_Bien && mandat.Adresse_Bien === mandat.Adresse_Vendeur) {
      sameAddrCheck.checked = true;
      addrVendeurInput.readOnly = true;
    }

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
    calculateCommission();
  }

  modalEl.classList.remove("hidden");
}

function closeModal() {
  modalEl.classList.add("hidden");
}

// Sauvegarder dans Google Sheets
async function handleSave(e) {
  e.preventDefault();
  const saveBtn = document.getElementById("btn-save");
  saveBtn.disabled = true;
  saveBtn.textContent = "Enregistrement...";

  const record = {
    ID: document.getElementById("field-id").value,
    Statut: document.getElementById("field-statut").value,
    Num_Mandat: document.getElementById("field-num-mandat").value.trim(),
    Date_Mandat: document.getElementById("field-date-mandat").value,
    Nom_Vendeur: document.getElementById("field-nom-vendeur").value.trim(),
    Adresse_Vendeur: document.getElementById("field-adresse-vendeur").value.trim(),
    Adresse_Bien: document.getElementById("field-adresse-bien").value.trim(),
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

// Supprimer une ligne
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

// Utilitaires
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
