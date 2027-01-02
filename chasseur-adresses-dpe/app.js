const API_BASE = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines";

const form = document.getElementById("search-form");
const btnSearch = document.getElementById("btn-search");
const btnReset = document.getElementById("btn-reset");
const statusBar = document.getElementById("status-bar");
const resultsEl = document.getElementById("results");

btnReset.addEventListener("click", () => {
  form.reset();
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

function val(id) {
  return document.getElementById(id).value.trim();
}

function numVal(id) {
  const v = val(id);
  return v === "" ? null : Number(v);
}

function construireRequeteQS() {
  const clauses = [];

  const cp = val("code_postal");
  const commune = val("commune");
  const numDpe = val("numero_dpe");
  const typeBat = val("type_batiment");
  const etiqDpe = val("etiquette_dpe");
  const conso = numVal("conso_ep");
  const tolConso = Number(val("tol_conso"));
  const ges = numVal("ges");
  const tolGes = Number(val("tol_ges"));
  const dateExacte = val("date_exacte");
  const dateDebut = val("date_debut");
  const dateFin = val("date_fin");
  const surface = numVal("surface");
  const tolSurface = Number(val("tol_surface"));
  const annee = numVal("annee_const");
  const tolAnnee = Number(val("tol_annee"));
  const chauffage = val("chauffage");
  const motAdresse = val("mot_adresse");

  if (numDpe) {
    clauses.push(`n_dpe:"${numDpe}"`);
  }
  if (cp) {
    clauses.push(`code_postal_ban:${cp}`);
  }
  if (commune) {
    clauses.push(`nom_commune_ban:*${commune}*`);
  }
  if (typeBat) {
    clauses.push(`type_batiment:"${typeBat}"`);
  }
  if (etiqDpe) {
    clauses.push(`etiquette_dpe:${etiqDpe}`);
  }
  if (conso !== null) {
    const min = Math.max(0, conso - tolConso);
    const max = conso + tolConso;
    clauses.push(`conso_5_usages_par_m2_ep:[${min} TO ${max}]`);
  }
  if (ges !== null) {
    const min = Math.max(0, ges - tolGes);
    const max = ges + tolGes;
    clauses.push(`emission_ges_5_usages_par_m2:[${min} TO ${max}]`);
  }
  if (dateExacte) {
    clauses.push(`date_etablissement_dpe:"${dateExacte}"`);
  } else if (dateDebut || dateFin) {
    const d1 = dateDebut || "2021-07-01";
    const d2 = dateFin || "2099-12-31";
    clauses.push(`date_etablissement_dpe:[${d1} TO ${d2}]`);
  }
  if (surface !== null) {
    const min = Math.max(0, surface - tolSurface);
    const max = surface + tolSurface;
    clauses.push(`surface_habitable_logement:[${min} TO ${max}]`);
  }
  if (annee !== null) {
    clauses.push(`annee_construction:[${annee - tolAnnee} TO ${annee + tolAnnee}]`);
  }
  if (chauffage) {
    clauses.push(`type_energie_principale_chauffage:*${chauffage}*`);
  }
  if (motAdresse) {
    clauses.push(`adresse_ban:*${motAdresse}*`);
  }

  return clauses.join(" AND ");
}

function calculerScore(item) {
  let pts = 0;
  let maxPts = 0;

  const conso = numVal("conso_ep");
  if (conso !== null && item.conso_5_usages_par_m2_ep != null) {
    maxPts += 35;
    const diff = Math.abs(Number(item.conso_5_usages_par_m2_ep) - conso);
    pts += diff === 0 ? 35 : Math.max(10, 35 - diff * 3);
  }

  const ges = numVal("ges");
  if (ges !== null && item.emission_ges_5_usages_par_m2 != null) {
    maxPts += 25;
    const diff = Math.abs(Number(item.emission_ges_5_usages_par_m2) - ges);
    pts += diff === 0 ? 25 : Math.max(8, 25 - diff * 2.5);
  }

  const dateExacte = val("date_exacte");
  if (dateExacte && item.date_etablissement_dpe) {
    maxPts += 25;
    if (item.date_etablissement_dpe.startsWith(dateExacte)) pts += 25;
  }

  const surface = numVal("surface");
  if (surface !== null && item.surface_habitable_logement != null) {
    maxPts += 15;
    const diff = Math.abs(Number(item.surface_habitable_logement) - surface);
    pts += diff <= 1 ? 15 : Math.max(5, 15 - diff);
  }

  if (maxPts === 0) return null;
  return Math.round((pts / maxPts) * 100);
}

async function lancerRecherche() {
  const cp = val("code_postal");
  const commune = val("commune");
  const numDpe = val("numero_dpe");

  if (!cp && !commune && !numDpe) {
    setStatus("Merci de renseigner au moins un code postal, une commune ou un N° ADEME.", true);
    return;
  }

  const qs = construireRequeteQS();
  const params = new URLSearchParams({
    qs,
    size: "50",
    sort: "-date_etablissement_dpe"
  });

  btnSearch.disabled = true;
  resultsEl.innerHTML = "";
  setStatus("Recherche en cours dans la base ADEME...");

  try {
    const resp = await fetch(`${API_BASE}?${params.toString()}`);
    if (!resp.ok) throw new Error(`Erreur API ADEME (${resp.status})`);
    const data = await resp.json();
    const rows = (data.results || []).map((r) => ({
      ...r,
      _score: calculerScore(r)
    }));

    // Tri par score décroissant si des critères chiffrés sont saisis
    rows.sort((a, b) => (b._score ?? -1) - (a._score ?? -1));

    const total = data.total ?? rows.length;
    if (rows.length === 0) {
      setStatus("Aucune piste trouvée. Essaie d'élargir la tolérance (±3 ou ±5) ou de retirer un critère.");
      return;
    }

    setStatus(`${total} résultat(s) trouvé(s)${total > rows.length ? ` (affichage des ${rows.length} plus récents)` : ""}.`);
    afficherResultats(rows);
  } catch (err) {
    setStatus(`Impossible d'interroger l'API ADEME : ${err.message}`, true);
  } finally {
    btnSearch.disabled = false;
  }
}

function afficherResultats(rows) {
  resultsEl.innerHTML = rows.map((r) => {
    const adr = r.adresse_ban || r.adresse_brut || "Adresse non renseignée";
    const cp = r.code_postal_ban || r.code_postal_brut || "";
    const com = r.nom_commune_ban || r.nom_commune_brut || "";
    const fullAdr = `${adr}, ${cp} ${com}`.trim();
    const encodedAdr = encodeURIComponent(fullAdr);
    const dpe = r.etiquette_dpe || "?";
    const gesEtiq = r.etiquette_ges || "?";
    const conso = r.conso_5_usages_par_m2_ep != null ? Math.round(r.conso_5_usages_par_m2_ep) : "—";
    const gesVal = r.emission_ges_5_usages_par_m2 != null ? Math.round(r.emission_ges_5_usages_par_m2) : "—";
    const surf = r.surface_habitable_logement != null ? `${Math.round(r.surface_habitable_logement)} m²` : "—";
    const dateDpe = r.date_etablissement_dpe ? new Date(r.date_etablissement_dpe).toLocaleDateString("fr-FR") : "—";
    const annee = r.annee_construction || "—";
    const chauff = r.type_energie_principale_chauffage || "—";
    const nDpe = r.n_dpe || "—";
    const topClass = r._score !== null && r._score >= 85 ? "top-match" : "";

    return `
      <article class="result-card ${topClass}">
        <div class="result-top">
          <h3 class="adresse">${escapeHtml(fullAdr)}</h3>
          ${r._score !== null ? `<span class="score-badge">Match ${r._score}%</span>` : ""}
        </div>

        <div class="meta-grid">
          <span><span class="pill-dpe dpe-${dpe}">${dpe}</span> ${conso} kWh/m²</span>
          <span><strong>GES ${gesEtiq}</strong> (${gesVal} kg)</span>
          <span>📅 <strong>${dateDpe}</strong></span>
          <span>📐 ${surf}</span>
          <span>🏗️ ${annee}</span>
          <span>🔥 ${escapeHtml(chauff)}</span>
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
