/**
 * AVIS DE VALEUR VÉNALE (ECM CONNECTÉE)
 * Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const GOOGLE_SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec";

let ecmProperties = [];
let selectedCompRefs = new Set(["3561", "98-5639", "3763", "3449"]);
const customAnalyses = new Map();

// Biens de secours si la base met du temps à répondre ou si une réf. a été archivée
const FALLBACK_COMPARABLES = [
  {
    ref: "3561",
    commune: "St-Pardoux",
    type: "Maison bourg rénovée",
    rooms: 3,
    surface: 93,
    land: 320,
    dpe: "C / A",
    price: 96800,
    desc: "Atelier 50 m² + garage",
    analysis: "PAC, toiture et menuiseries récentes, aucun gros œuvre. Confirme le plafond psychologique autour de 90-105 k€ net pour un bien compact."
  },
  {
    ref: "98-5639",
    commune: "Nontron",
    type: "Maison sur sous-sol complet",
    rooms: 3,
    surface: 136,
    land: 3032,
    dpe: "F / F",
    price: 129000,
    desc: "Sous-sol garage",
    analysis: "Même configuration (sous-sol + fioul + intérieur d'origine) mais 58 m² habitables et 2 000 m² de terrain supplémentaires."
  },
  {
    ref: "3763",
    commune: "Nontron",
    type: "Pavillon plain-pied récent",
    rooms: 3,
    surface: 94,
    land: 2500,
    dpe: "D / B",
    price: 155900,
    desc: "",
    analysis: "Plain-pied sans marche et sans travaux. Montre qu'un bien à rafraîchir (achat + 30 k€ travaux) doit rester nettement sous 145 k€ net."
  },
  {
    ref: "3449",
    commune: "Nontron 10mn",
    type: "Maison pierre rénovée",
    rooms: 2,
    surface: 121,
    land: 300,
    dpe: "D / C",
    price: 172000,
    desc: "Garage/atelier",
    analysis: "Même nombre de chambres (2 ch.) et tout-à-l'égout, mais surface supérieure (+43 m²) et rénovation achevée sans travaux."
  }
];

document.addEventListener("DOMContentLoaded", () => {
  FALLBACK_COMPARABLES.forEach(item => {
    customAnalyses.set(item.ref, item.analysis);
  });

  initControls();
  updatePricingAndHeaders();
  renderComparablesTable();
  loadEcmFromSheets();
});

async function loadEcmFromSheets() {
  const statusEl = document.getElementById("sync-status");
  try {
    const response = await fetch(GOOGLE_SHEETS_API_URL);
    const data = await response.json();

    if (data && Array.isArray(data.properties) && data.properties.length > 0) {
      ecmProperties = data.properties;
      if (statusEl) {
        statusEl.textContent = `Base ECM connectée (${ecmProperties.length} biens)`;
        statusEl.classList.add("ok");
      }
      renderPickerList();
      renderComparablesTable();
    } else {
      throw new Error("Données vides");
    }
  } catch (err) {
    console.error("Erreur connexion Base ECM :", err);
    if (statusEl) {
      statusEl.textContent = "Mode hors-ligne (données locales)";
      statusEl.classList.add("err");
    }
    ecmProperties = [...FALLBACK_COMPARABLES];
    renderPickerList();
  }
}

function initControls() {
  const toggleBtn = document.getElementById("btn-toggle-panel");
  const panel = document.getElementById("ecm-control-panel");

  toggleBtn.addEventListener("click", () => {
    panel.classList.toggle("hidden");
  });

  const inputs = [
    "input-commune",
    "input-surface",
    "input-price-low",
    "input-price-pivot",
    "input-price-high",
    "input-net-factor"
  ];

  inputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("input", () => {
        updatePricingAndHeaders();
        renderComparablesTable();
      });
    }
  });

  const searchInput = document.getElementById("comp-search");
  const onlyPhotoChk = document.getElementById("comp-only-photo");

  if (searchInput) searchInput.addEventListener("input", renderPickerList);
  if (onlyPhotoChk) onlyPhotoChk.addEventListener("change", renderPickerList);
}

function getTargetState() {
  const commune = document.getElementById("input-commune").value.trim() || "24300 Nontron";
  const surface = Math.max(1, parseFloat(document.getElementById("input-surface").value) || 78);
  const priceLow = Math.max(0, parseFloat(document.getElementById("input-price-low").value) || 95000);
  const pricePivot = Math.max(0, parseFloat(document.getElementById("input-price-pivot").value) || 102000);
  const priceHigh = Math.max(0, parseFloat(document.getElementById("input-price-high").value) || 110000);
  const netFactor = Math.min(100, Math.max(70, parseFloat(document.getElementById("input-net-factor").value) || 93)) / 100;

  return { commune, surface, priceLow, pricePivot, priceHigh, netFactor };
}

function updatePricingAndHeaders() {
  const st = getTargetState();

  const sqmLow = Math.round(st.priceLow / st.surface);
  const sqmPivot = Math.round(st.pricePivot / st.surface);
  const sqmHigh = Math.round(st.priceHigh / st.surface);

  document.getElementById("card-val-low").textContent = formatCurrency(st.priceLow);
  document.getElementById("card-sqm-low").textContent = `${formatNumber(sqmLow)} € / m² hab.`;

  document.getElementById("card-val-pivot").textContent = formatCurrency(st.pricePivot);
  document.getElementById("card-sqm-pivot").textContent = `${formatNumber(sqmPivot)} € / m² hab. (Point d'Équilibre Réel)`;

  document.getElementById("card-val-high").textContent = formatCurrency(st.priceHigh);
  document.getElementById("card-sqm-high").textContent = `${formatNumber(sqmHigh)} € / m² hab.`;

  document.getElementById("decomp-total-low").textContent = formatCurrency(st.priceLow);
  document.getElementById("decomp-total-high").textContent = `${formatCurrency(st.priceHigh)} NET`;
  document.getElementById("decomp-surf").textContent = `${st.surface.toFixed(2).replace(".", ",")} m² hab.`;

  const docTitle = `Avis de Valeur Vénale — Maison ${st.surface} m² — ${st.commune}`;
  document.title = docTitle;
  document.querySelectorAll(".doc-footer-title").forEach(el => {
    el.textContent = `${docTitle} — Sylvain MATIGNON | Propriétés-Privées`;
  });
}

function hasValidPhoto(prop) {
  if (!prop.image) return false;
  const firstUrl = prop.image.split("|")[0].trim();
  if (!firstUrl || !firstUrl.startsWith("http")) return false;
  const lower = firstUrl.toLowerCase();
  return !lower.includes("no-photo") && !lower.includes("nophoto") && !lower.includes("placeholder");
}

function renderPickerList() {
  const container = document.getElementById("comp-picker-list");
  if (!container) return;

  const query = (document.getElementById("comp-search").value || "").toLowerCase().trim();
  const onlyPhoto = document.getElementById("comp-only-photo").checked;

  const filtered = ecmProperties.filter(p => {
    if (/\bdoublon\b/i.test(p.desc || "")) return false;
    if (onlyPhoto && !selectedCompRefs.has(String(p.ref)) && !hasValidPhoto(p)) return false;
    if (query) {
      const hay = `${p.ref} ${p.commune} ${p.type} ${p.surface} ${p.price}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="picker-loading">Aucun bien trouvé avec ces filtres.</div>`;
    return;
  }

  container.innerHTML = filtered.map(p => {
    const refStr = String(p.ref);
    const checked = selectedCompRefs.has(refStr);
    return `
      <label class="picker-item ${checked ? "selected" : ""}">
        <input type="checkbox" value="${refStr}" ${checked ? "checked" : ""} onchange="toggleComparable('${refStr}', this.checked)">
        <span>
          <strong>Réf. ${refStr}</strong> • ${p.commune} — ${p.surface} m² (${p.rooms} ch.) • ${formatCurrency(p.price)} FAI • DPE ${p.dpe || "-"}
        </span>
      </label>
    `;
  }).join("");
}

window.toggleComparable = function(ref, isChecked) {
  if (isChecked) {
    selectedCompRefs.add(String(ref));
  } else {
    selectedCompRefs.delete(String(ref));
  }
  renderPickerList();
  renderComparablesTable();
};

function resolveSelectedComparables() {
  const result = [];
  selectedCompRefs.forEach(ref => {
    const fromSheet = ecmProperties.find(p => String(p.ref) === String(ref));
    if (fromSheet) {
      result.push(fromSheet);
    } else {
      const fromFallback = FALLBACK_COMPARABLES.find(p => String(p.ref) === String(ref));
      if (fromFallback) result.push(fromFallback);
    }
  });
  return result;
}

function buildAutoAnalysis(comp, target) {
  if (customAnalyses.has(String(comp.ref))) {
    return customAnalyses.get(String(comp.ref));
  }
  const surfDiff = Math.round(comp.surface - target.surface);
  const surfNote = surfDiff > 10
    ? `Surface supérieure (+${surfDiff} m² hab.)`
    : (surfDiff < -10 ? `Surface plus compacte (${surfDiff} m² hab.)` : `Surface comparable (${comp.surface} m²)`);

  const landNote = (comp.land || 0) > 1500 ? ` avec grand terrain (${formatNumber(comp.land)} m²)` : "";
  return `${surfNote}${landNote}, DPE ${comp.dpe || "NC"}. Référence active du marché nontronnais permettant de caler la valeur nette.`;
}

window.saveCustomAnalysis = function(ref, text) {
  customAnalyses.set(String(ref), text);
};

function renderComparablesTable() {
  const tbody = document.getElementById("comparables-tbody");
  if (!tbody) return;

  const st = getTargetState();
  const targetSqm = Math.round(st.pricePivot / st.surface);
  const comparables = resolveSelectedComparables();

  const targetRowHtml = `
    <tr style="background: #ebf8ff;">
      <td><strong contenteditable="true">Bien Évalué (${st.commune})</strong></td>
      <td contenteditable="true">Bien cible à estimer</td>
      <td><strong>${st.surface} m²</strong></td>
      <td contenteditable="true">Terrain &amp; annexes</td>
      <td contenteditable="true">D / D</td>
      <td><strong>${formatCurrency(st.pricePivot)}</strong></td>
      <td><strong>${formatNumber(targetSqm)} € / m²*</strong></td>
      <td contenteditable="true"><strong>Valeur pivot réaliste.</strong> Calibrée sur les références comparables du secteur et l'état technique du bien.</td>
    </tr>
  `;

  const compRowsHtml = comparables.map((c, idx) => {
    const isLast = idx === comparables.length - 1;
    const netPrice = Math.round((c.price * st.netFactor) / 500) * 500;
    const netSqm = c.surface > 0 ? Math.round(netPrice / c.surface) : 0;
    const analysisText = buildAutoAnalysis(c, st);
    const landTxt = c.land ? `${formatNumber(c.land)} m²` : "NC";

    return `
      <tr ${isLast ? 'style="background: #fffaf0;"' : ""}>
        <td><span class="ref-link">${c.commune} (Réf. ${c.ref})</span></td>
        <td contenteditable="true">${c.type || "Maison"} (${c.rooms || "-"} ch.)</td>
        <td>${c.surface} m²</td>
        <td contenteditable="true">${landTxt}</td>
        <td>${c.dpe || "-"}</td>
        <td>${formatCurrency(netPrice)} net</td>
        <td>${formatNumber(netSqm)} € / m²</td>
        <td contenteditable="true" onblur="saveCustomAnalysis('${c.ref}', this.innerText)">${analysisText}</td>
      </tr>
    `;
  }).join("");

  tbody.innerHTML = targetRowHtml + compRowsHtml;
}

function formatCurrency(val) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(val);
}

function formatNumber(val) {
  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 0
  }).format(val);
}
