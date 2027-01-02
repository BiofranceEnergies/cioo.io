const API_BASE = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines";
const GEO_API = "https://geo.api.gouv.fr/communes";

const form = document.getElementById("search-form");
const cpInput = document.getElementById("code_postal");
const communeInput = document.getElementById("commune");
const communesList = document.getElementById("communes-list");
const dateDpeInput = document.getElementById("date_dpe");
const btnSearch = document.getElementById("btn-search");
const btnReset = document.getElementById("btn-reset");
const statusBar = document.getElementById("status-bar");
const resultsEl = document.getElementById("results");

// Autocomplétion des villes dès que le code postal fait 5 chiffres
cpInput.addEventListener("input", async () => {
  const cp = cpInput.value.replace(/\D/g, "").slice(0, 5);
  cpInput.value = cp;
  if (cp.length === 5) {
    try {
      const resp = await fetch(`${GEO_API}?codePostal=${cp}&fields=nom,codesPostaux&limit=30`);
      if (!resp.ok) return;
      const communes = await resp.json();
      communesList.innerHTML = communes
        .map((c) => `<option value="${escapeHtml(c.nom)}">`)
        .join("");
    } catch (_) {
      // Silencieux si l'API géo est indisponible
    }
  }
});

// Autocomplétion des villes au fil de la frappe (si pas de CP)
let geoTimer;
communeInput.addEventListener("input", () => {
  clearTimeout(geoTimer);
  const q = communeInput.value.trim();
  if (q.length < 3 || cpInput.value.length === 5) return;
  geoTimer = setTimeout(async () => {
    try {
      const resp = await fetch(`${GEO_API}?nom=${encodeURIComponent(q)}&fields=nom,codesPostaux&limit=10`);
      if (!resp.ok) return;
      const communes = await resp.json();
      communesList.innerHTML = communes
        .map((c) => `<option value="${escapeHtml(c.nom)}">`)
        .join("");
    } catch (_) {}
  }, 250);
});

btnReset.addEventListener("click", () => {
  form.reset();
  communesList.innerHTML = "";
  resultsEl.innerHTML = "";
  statusBar.classList.add("hidden");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  await lancerRecherche();
});

function setStatus(msg, isError = false) {
  statusBar.textContent = msg;
  statusBar.className = isError ? "status-bar error" : "status-bar";
}

function parseNum(id) {
  const raw = document.getElementById(id).value.trim().replace(",", ".");
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function normaliserVille(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[-']/g, " ")
    .replace(/\bSAINT\b/g, "ST")
    .replace(/\bSAINTE\b/g, "STE")
    .replace(/\s+/g, " ")
    .trim();
}

function buildRange(val, tolMode) {
  if (tolMode === "0.9") {
    const base = Math.floor(val);
    return { min: base, max: Number((base + 0.99).toFixed(2)) };
  }
  const tol = Number(tolMode);
  return {
    min: Math.max(0, Number((val - tol).toFixed(2))),
    max: Number((val + tol).toFixed(2))
  };
}

function construireRequeteQS() {
  const clauses = [];
  const cp = cpInput.value.trim();
  const conso = parseNum("conso_ep");
  const tolConso = Number(document.getElementById("tol_conso").value);
  const ges = parseNum("ges");
  const tolGesMode = document.getElementById("tol_ges").value;
  const dateDpe = dateDpeInput.value.trim();

  if (cp) {
    clauses.push(`code_postal_brut:${cp}`);
  }
  if (conso !== null) {
    const min = Math.max(0, conso - tolConso);
    const max = conso + tolConso;
    clauses.push(`conso_5_usages_par_m2_ep:[${min} TO ${max}]`);
  }
  if (ges !== null) {
    const { min, max } = buildRange(ges, tolGesMode);
    clauses.push(`emission_ges_5_usages_par_m2:[${min} TO ${max}]`);
  }
  if (dateDpe) {
    clauses.push(`date_etablissement_dpe:"${dateDpe}"`);
  }

  return clauses.join(" AND ");
}

function calculerScore(item) {
  const conso = parseNum("conso_ep");
  const ges = parseNum("ges");
  const dateDpe = dateDpeInput.value.trim();
  let pts = 0;
  let maxPts = 0;

  if (ges !== null && item.emission_ges_5_usages_par_m2 != null) {
    maxPts += 40;
    const diff = Math.abs(Number(item.emission_ges_5_usages_par_m2) - ges);
    pts += diff < 0.05 ? 40 : Math.max(10, 40 - diff * 10);
  }
  if (conso !== null && item.conso_5_usages_par_m2_ep != null) {
    maxPts += 40;
    const diff = Math.abs(Number(item.conso_5_usages_par_m2_ep) - conso);
    pts += diff < 0.5 ? 40 : Math.max(10, 40 - diff * 3);
  }
  if (dateDpe && item.date_etablissement_dpe) {
    maxPts += 20;
    if (item.date_etablissement_dpe.startsWith(dateDpe)) pts += 20;
  }

  if (maxPts === 0) return null;
  return Math.round((pts / maxPts) * 100);
}

async function lancerRecherche() {
  const cp = cpInput.value.trim();
  const commune = communeInput.value.trim();

  if (!cp) {
    setStatus("Renseigne le code postal pour lancer la recherche sans erreur.", true);
    return;
  }

  const qs = construireRequeteQS();
  const params = new URLSearchParams({
    qs,
    size: "100",
    sort: "-date_etablissement_dpe"
  });

  btnSearch.disabled = true;
  resultsEl.innerHTML = "";
  setStatus("Recherche en cours dans la base ADEME...");

  try {
    const resp = await fetch(`${API_BASE}?${params.toString()}`);
    if (!resp.ok) throw new Error(`Erreur API ADEME (${resp.status})`);
    const data = await resp.json();

    const communeFiltre = normaliserVille(commune);
    const rows = (data.results || [])
      .filter((r) => {
        if (!communeFiltre) return true;
        const c1 = normaliserVille(r.nom_commune_brut);
        const c2 = normaliserVille(r.nom_commune_ban);
        return c1.includes(communeFiltre) || c2.includes(communeFiltre);
      })
      .map((r) => ({
        ...r,
        _score: calculerScore(r)
      }));

    rows.sort((a, b) => (b._score ?? -1) - (a._score ?? -1));

    if (rows.length === 0) {
      setStatus("Aucun résultat avec ces critères. Essaie d'élargir la tolérance (ex. GES ±2 ou Conso ±10) ou de vider la date/la ville.");
      return;
    }

    setStatus(`${rows.length} piste(s) trouvée(s).`);
    afficherResultats(rows);
  } catch (err) {
    setStatus(`Impossible d'interroger l'API ADEME : ${err.message}`, true);
  } finally {
    btnSearch.disabled = false;
  }
}

function formatNumFR(n) {
  if (n == null) return "—";
  return Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
}

function afficherResultats(rows) {
  resultsEl.innerHTML = rows.map((r) => {
    const adr = r.adresse_brut || r.adresse_ban || "Adresse non renseignée";
    const cp = r.code_postal_brut || r.code_postal_ban || "";
    const com = r.nom_commune_brut || r.nom_commune_ban || "";
    const fullAdr = `${adr}, ${cp} ${com}`.trim();
    const encodedAdr = encodeURIComponent(fullAdr);
    const dpe = r.etiquette_dpe || "?";
    const gesEtiq = r.etiquette_ges || "?";
    const conso = formatNumFR(r.conso_5_usages_par_m2_ep);
    const gesVal = formatNumFR(r.emission_ges_5_usages_par_m2);
    const surf = r.surface_habitable_logement != null ? `${formatNumFR(r.surface_habitable_logement)} m²` : "—";
    const dateDpe = r.date_etablissement_dpe ? new Date(r.date_etablissement_dpe).toLocaleDateString("fr-FR") : "—";
    const nDpe = r.n_dpe || "—";
    const topClass = r._score !== null && r._score >= 85 ? "top-match" : "";

    return `
      <article class="result-card ${topClass}">
        <div class="result-top">
          <h3 class="adresse">${escapeHtml(fullAdr)}</h3>
          ${r._score !== null ? `<span class="score-badge">Match ${r._score}%</span>` : ""}
        </div>

        <div class="meta-grid">
          <span><span class="pill-dpe dpe-${dpe}">${dpe}</span> <strong>${conso}</strong> kWh/m²</span>
          <span><strong>GES ${gesEtiq}</strong> : <strong>${gesVal}</strong> kg</span>
          <span>📅 ${dateDpe}</span>
          <span>📐 ${surf}</span>
          <span>🆔 ${escapeHtml(nDpe)}</span>
        </div>

        <div class="card-actions">
          <a class="btn-link" href="https://www.google.com/maps/search/?api=1&query=${encodedAdr}" target="_blank" rel="noopener">🗺️ Google Maps</a>
          <a class="btn-link" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodedAdr}" target="_blank" rel="noopener">👀 Street View</a>
          <button type="button" class="btn-link" onclick="copierTexte('${escapeJs(fullAdr)}', this)">📋 Copier l'adresse</button>
          <a class="btn-link" href="https://observatoire-dpe-audit.ademe.fr/afficher-dpe/${encodeURIComponent(nDpe)}" target="_blank" rel="noopener">📄 Voir le DPE ADEME</a>
        </div>
      </article>
    `;
  }).join("");
}

function copierTexte(txt, btn) {
  navigator.clipboard.writeText(txt).then(() => {
    const old = btn.textContent;
    btn.textContent = "✅ Copié !";
    setTimeout(() => (btn.textContent = old), 1500);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function escapeJs(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}
