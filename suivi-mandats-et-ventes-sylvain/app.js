// COLLE ICI L'URL DE TON DEPLOIEMENT GOOGLE APPS SCRIPT (/exec)
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzekPiQN6d6N34yReGArPAuqByeUIH1Rtvftw3ikVyIVRSN25f2ZAuaCR4CnkxKWnS8RQ/exec";


let allMandats = [];
let currentFilter = "TOUS";

// Éléments DOM
const mandatsListEl = document.getElementById("mandats-list");
const loaderEl = document.getElementById("loader");
const modalEl = document.getElementById("modal");
const formEl = document.getElementById("mandat-form");
const searchInputEl = document.getElementById("search-input");

// Champs de calcul financier
const faiInput = document.getElementById("field-prix-fai");
const netInput = document.getElementById("field-net-vendeur");
const honoInput = document.getElementById("field-honoraires");
const tauxInput = document.getElementById("field-taux-com");
const comHtInput = document.getElementById("field-com-ht");

// Initialisation
document.addEventListener("DOMContentLoaded", () => {
  loadMandats();
  setupEvents();
});

function setupEvents() {
  document.getElementById("btn-new").addEventListener("click", () => openModal());
  document.getElementById("btn-refresh").addEventListener("click", loadMandats);
  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-cancel").addEventListener("click", closeModal);
  document.getElementById("btn-delete").addEventListener("click", handleDelete);

  // Filtres onglets
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", (e) => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      e.target.classList.add("active");
      currentFilter = e.target.dataset.filter;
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

  // Calculs automatiques FAI / Net Vendeur / Honoraires / Commission HT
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

function calculateCommission() {
  const honoTTC = parseFloat(honoInput.value) || 0;
  const taux = parseFloat(tauxInput.value) || 0;
  const honoHT = honoTTC / 1.20;
  const comHT = honoHT * (taux / 100);
  comHtInput.value = comHT.toFixed(2);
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
  if (SCRIPT_URL.includes("REMPLACE_PAR")) {
    alert("Pense à coller l'URL de ton script Google Apps Script dans app.js (ligne 2) !");
    return;
  }

  loaderEl.classList.remove("hidden");
  mandatsListEl.innerHTML = "";

  try {
    const response = await fetch(SCRIPT_URL);
    const data = await response.json();
    allMandats = Array.isArray(data) ? data : [];
    allMandats.sort((a, b) => normalizeDateISO(b.Date_Mandat).localeCompare(normalizeDateISO(a.Date_Mandat)));
    updateKPIs();
    renderMandats();
  } catch (err) {
    console.error("Erreur chargement :", err);
    mandatsListEl.innerHTML = `<p style="color:red;">Erreur de connexion au tableur Google Sheets. Vérifie l'URL et les permissions du déploiement.</p>`;
  } finally {
    loaderEl.classList.add("hidden");
  }
}

// Mise à jour des compteurs en haut
function updateKPIs() {
  let actifs = 0;
  let compromis = 0;
  let caCompromis = 0;
  let actes = 0;
  let caActe = 0;
  let caTotal = 0;

  allMandats.forEach(m => {
    const com = parseFloat(m.Commission_HT) || 0;
    const statut = m.Statut || "En commercialisation";

    if (statut !== "Annulé") {
      caTotal += com;
    }
    if (statut === "En commercialisation") {
      actifs++;
    } else if (statut === "Sous compromis") {
      compromis++;
      caCompromis += com;
    } else if (statut === "Acté / Facturé") {
      actes++;
      caActe += com;
    }
  });

  document.getElementById("kpi-actifs").textContent = actifs;
  document.getElementById("kpi-compromis").textContent = compromis;
  document.getElementById("kpi-ca-compromis").textContent = `${formatMoney(caCompromis)} HT de com.`;
  document.getElementById("kpi-ca-acte").textContent = `${formatMoney(caActe)} HT`;
  document.getElementById("kpi-nb-actes").textContent = `${actes} vente(s) actée(s)`;
  document.getElementById("kpi-ca-total").textContent = `${formatMoney(caTotal)} HT`;
}

// Affichage des cartes
function renderMandats() {
  const query = searchInputEl.value.toLowerCase().trim();
  mandatsListEl.innerHTML = "";

  const filtered = allMandats.filter(m => {
    const matchFilter = currentFilter === "TOUS" || m.Statut === currentFilter;
    const searchStr = `${m.Num_Mandat} ${m.Nom_Vendeur} ${m.Adresse_Bien} ${m.Adresse_Vendeur}`.toLowerCase();
    const matchSearch = !query || searchStr.includes(query);
    return matchFilter && matchSearch;
  });

  if (filtered.length === 0) {
    mandatsListEl.innerHTML = `<p style="color:#6b7280; grid-column: 1/-1; text-align:center; padding:2rem;">Aucun mandat trouvé pour ce filtre.</p>`;
    return;
  }

  filtered.forEach(m => {
    const badgeClass = getBadgeClass(m.Statut);
    const factPPDone = m.Facture_PP_Envoyee === true || m.Facture_PP_Envoyee === "TRUE" || m.Facture_PP_Envoyee === "Oui";
    const factComDone = m.Facture_Com_Envoyee === true || m.Facture_Com_Envoyee === "TRUE" || m.Facture_Com_Envoyee === "Oui";

    const card = document.createElement("div");
    card.className = "mandat-card";
    card.innerHTML = `
      <div>
        <div class="card-top">
          <span class="mandat-num">Mandat ${escapeHtml(m.Num_Mandat || "N/C")}</span>
          <span class="badge ${badgeClass}">${escapeHtml(m.Statut || "En cours")}</span>
        </div>
        <div class="card-vendeur">${escapeHtml(m.Nom_Vendeur || "Vendeur inconnu")}</div>
        <div class="card-adresse">📍 ${escapeHtml(m.Adresse_Bien || "")}</div>

        <div class="card-finances">
          <div class="finance-item">
            <span>Prix FAI</span>
            <strong>${formatMoney(m.Prix_FAI)}</strong>
          </div>
          <div class="finance-item">
            <span>Net Vendeur</span>
            <strong>${formatMoney(m.Net_Vendeur)}</strong>
          </div>
          <div class="finance-item">
            <span>Honoraires TTC</span>
            <strong>${formatMoney(m.Honoraires_TTC)}</strong>
          </div>
          <div class="finance-item com-highlight">
            <span>Ma Com. HT (${m.Taux_Commission || 0}%)</span>
            <strong>${formatMoney(m.Commission_HT)}</strong>
          </div>
        </div>

        <div class="card-dates">
          <div>📝 Mandat : <strong>${formatDateFR(m.Date_Mandat)}</strong></div>
          ${m.Date_LIA ? `<div>📩 L.I.A. (Offre) : <strong>${formatDateFR(m.Date_LIA)}</strong></div>` : ""}
          ${m.Date_Compromis ? `<div>🤝 Compromis : <strong>${formatDateFR(m.Date_Compromis)}</strong></div>` : ""}
          ${m.Date_Acte ? `<div>🔑 Acte définitif : <strong>${formatDateFR(m.Date_Acte)}</strong></div>` : ""}
        </div>

        <div class="card-invoices">
          <span class="inv-pill ${factPPDone ? "done" : ""}">
            ${factPPDone ? "✅ Facture PP" + (m.Date_Facture_PP ? ` (${formatDateFR(m.Date_Facture_PP)})` : "") : "⏳ Facture PP"}
          </span>
          <span class="inv-pill ${factComDone ? "done" : ""}">
            ${factComDone ? "✅ Ma facture com." + (m.Date_Facture_Com ? ` (${formatDateFR(m.Date_Facture_Com)})` : "") : "⏳ Ma facture com."}
          </span>
        </div>
      </div>

      <div class="card-footer">
        <button class="btn btn-secondary btn-edit">Modifier / Compléter</button>
      </div>
    `;

    card.querySelector(".btn-edit").addEventListener("click", () => openModal(m));
    mandatsListEl.appendChild(card);
  });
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
    document.getElementById("field-com-ht").value = mandat.Commission_HT || "";

    document.getElementById("field-date-lia").value = normalizeDateISO(mandat.Date_LIA);
    document.getElementById("field-date-compromis").value = normalizeDateISO(mandat.Date_Compromis);
    document.getElementById("field-date-acte").value = normalizeDateISO(mandat.Date_Acte);

    document.getElementById("field-facture-pp").checked = (mandat.Facture_PP_Envoyee === true || mandat.Facture_PP_Envoyee === "TRUE" || mandat.Facture_PP_Envoyee === "Oui");
    document.getElementById("field-date-facture-pp").value = normalizeDateISO(mandat.Date_Facture_PP);

    document.getElementById("field-facture-com").checked = (mandat.Facture_Com_Envoyee === true || mandat.Facture_Com_Envoyee === "TRUE" || mandat.Facture_Com_Envoyee === "Oui");
    document.getElementById("field-date-facture-com").value = normalizeDateISO(mandat.Date_Facture_Com);

    document.getElementById("field-notes").value = mandat.Notes || "";
  } else {
    modalTitle.textContent = "Nouveau mandat";
    deleteBtn.classList.add("hidden");
    document.getElementById("field-id").value = "ID-" + Date.now();
    document.getElementById("field-taux-com").value = 60;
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

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
