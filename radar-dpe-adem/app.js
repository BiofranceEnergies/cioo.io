/**
 * RADAR DPE ADEME (DÉTECTION AVANT-MARCHÉ)
 * Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const ADEME_API_URL = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines";
const ECM_SHEET_API_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec?mode=prospection";

let allDpes = [];
let knownSheetAddresses = [];
const selectedTourIds = new Set();

const state = {
    quickMode: "OFF_MARKET",
    cp: "ALL",
    commune: "ALL",
    search: "",
    minSurf: 60,
    onlyHouses: true,
    onlyWithStreet: true
};

document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadAllSources();
});

function bindEvents() {
    document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.quickMode = btn.dataset.mode;
            populateCommuneSelect();
            renderAll();
        });
    });

    document.getElementById("filter-cp").addEventListener("change", (e) => {
        state.cp = e.target.value;
        state.commune = "ALL";
        populateCommuneSelect();
        renderAll();
    });

    document.getElementById("filter-commune").addEventListener("change", (e) => {
        state.commune = e.target.value;
        renderAll();
    });

    document.getElementById("filter-search").addEventListener("input", (e) => {
        state.search = e.target.value.trim().toLowerCase();
        renderAll();
    });

    document.getElementById("filter-min-surf").addEventListener("input", (e) => {
        state.minSurf = e.target.value ? parseFloat(e.target.value) : 0;
        populateCommuneSelect();
        renderAll();
    });

    document.getElementById("only-houses").addEventListener("change", (e) => {
        state.onlyHouses = e.target.checked;
        populateCommuneSelect();
        renderAll();
    });

    document.getElementById("only-with-street").addEventListener("change", (e) => {
        state.onlyWithStreet = e.target.checked;
        populateCommuneSelect();
        renderAll();
    });

    document.getElementById("btn-clear-tour").addEventListener("click", () => {
        selectedTourIds.clear();
        updateTourBar();
        renderAll();
    });
}

function normalizeText(str) {
    return String(str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");
}

function computeAgeDays(isoDateStr) {
    if (!isoDateStr) return null;
    const d = new Date(isoDateStr);
    if (isNaN(d.getTime())) return null;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

function formatDateFr(isoDateStr) {
    if (!isoDateStr) return "NC";
    const parts = String(isoDateStr).split("T")[0].split("-");
    if (parts.length !== 3) return isoDateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatAgeLabel(days) {
    if (days === null || days === undefined) return "NC";
    if (days === 0) return "Aujourd'hui";
    if (days === 1) return "Hier";
    if (days < 30) return `Il y a ${days} j`;
    const months = Math.floor(days / 30.4375);
    return `Il y a ${months} mois`;
}

async function loadAllSources() {
    const statusEl = document.getElementById("sync-status");

    try {
        const ademeParams = new URLSearchParams({
            qs: "code_postal_ban:(24300 OR 24360 OR 24470)",
            sort: "-date_etablissement_dpe",
            size: "250"
        });

        const [ademeRes, sheetRes] = await Promise.all([
            fetch(`${ADEME_API_URL}?${ademeParams.toString()}`),
            fetch(ECM_SHEET_API_URL).catch(() => null)
        ]);

        const ademeJson = await ademeRes.json();
        const rawResults = Array.isArray(ademeJson.results) ? ademeJson.results : [];

        // Extraction des adresses déjà connues dans le tableur ECM / Veille
        if (sheetRes && sheetRes.ok) {
            const sheetJson = await sheetRes.json();
            if (sheetJson && Array.isArray(sheetJson.properties)) {
                knownSheetAddresses = sheetJson.properties
                    .map(p => normalizeText(p.address))
                    .filter(a => a.length > 6);
            }
        }

        // Déduplication par numéro DPE et enrichissement
        const seenNums = new Set();
        allDpes = [];

        for (const r of rawResults) {
            const numDpe = r.numero_dpe || `${r.adresse_ban}_${r.date_etablissement_dpe}`;
            if (seenNums.has(numDpe)) continue;
            seenNums.add(numDpe);

            const cp = String(r.code_postal_ban || r.code_postal_brut || "").trim();
            const commune = String(r.nom_commune_ban || r.nom_commune_brut || "").trim();
            const fullAddr = String(r.adresse_ban || r.adresse_brut || "").trim();
            const streetPart = String(r.nom_rue_ban || "").trim();
            const typeBat = String(r.type_batiment || "maison").toLowerCase();
            const surface = parseFloat(r.surface_habitable_logement) || 0;
            const dpe = String(r.etiquette_dpe || "N").toUpperCase();
            const ges = String(r.etiquette_ges || "N").toUpperCase();
            const dateIso = r.date_etablissement_dpe || "";
            const ageDays = computeAgeDays(dateIso);
            const annee = r.annee_construction || "";
            const chauffage = r.type_generateur_chauffage_principal || r.energie_principale_chauffage || "";

            const cleanAddress = fullAddr || `${cp} ${commune}`;
            const normAddr = normalizeText(cleanAddress);

            // Vérifie si l'adresse figure déjà dans le tableur ECM
            const alreadyInSheet = normAddr.length > 6 && knownSheetAddresses.some(known =>
                known.includes(normAddr) || normAddr.includes(known)
            );

            allDpes.push({
                id: numDpe,
                cp,
                commune,
                address: cleanAddress,
                hasStreet: Boolean(streetPart) || (fullAddr.length > (cp.length + commune.length + 3)),
                isHouse: typeBat.includes("maison"),
                typeLabel: typeBat.includes("maison") ? "Maison" : (typeBat.includes("appartement") ? "Appartement" : typeBat),
                surface,
                dpe,
                ges,
                dateIso,
                dateFr: formatDateFr(dateIso),
                ageDays,
                annee,
                chauffage,
                alreadyInSheet
            });
        }

        populateCommuneSelect();
        renderAll();
    } catch (err) {
        console.error(err);
        if (statusEl) statusEl.textContent = "Erreur API ADEME";
    }
}

function getBaseFilteredPool() {
    return allDpes.filter(item => {
        if (state.onlyHouses && !item.isHouse) return false;
        if (state.onlyWithStreet && !item.hasStreet) return false;
        if (state.minSurf > 0 && item.surface < state.minSurf) return false;
        if (state.cp !== "ALL" && item.cp !== state.cp) return false;

        if (state.quickMode === "OFF_MARKET" && item.alreadyInSheet) return false;
        if (state.quickMode === "LAST_30" && (item.ageDays === null || item.ageDays > 30)) return false;
        if (state.quickMode === "LAST_90" && (item.ageDays === null || item.ageDays > 90)) return false;

        return true;
    });
}

function populateCommuneSelect() {
    const pool = getBaseFilteredPool();
    const counts = {};
    pool.forEach(item => {
        if (!item.commune) return;
        counts[item.commune] = (counts[item.commune] || 0) + 1;
    });

    const select = document.getElementById("filter-commune");
    const current = state.commune;
    select.innerHTML = `<option value="ALL">Toutes les communes (${pool.length})</option>`;

    Object.keys(counts).sort((a, b) => a.localeCompare(b, "fr")).forEach(comm => {
        const opt = document.createElement("option");
        opt.value = comm;
        opt.textContent = `${comm} (${counts[comm]})`;
        if (comm === current) opt.selected = true;
        select.appendChild(opt);
    });

    const statusEl = document.getElementById("sync-status");
    if (statusEl) statusEl.textContent = `${pool.length} DPE filtrés`;
}

function getFinalList() {
    return getBaseFilteredPool().filter(item => {
        if (state.commune !== "ALL" && item.commune !== state.commune) return false;
        if (state.search) {
            const hay = `${item.cp} ${item.commune} ${item.address} ${item.chauffage}`.toLowerCase();
            if (!hay.includes(state.search)) return false;
        }
        return true;
    });
}

function renderAll() {
    const list = getFinalList();
    renderKpis(list);
    renderTable(list);
}

function renderKpis(list) {
    const total = list.length;
    const offMarket = list.filter(i => !i.alreadyInSheet).length;
    const fresh = list.filter(i => i.ageDays !== null && i.ageDays <= 30).length;
    const validSurfs = list.filter(i => i.surface > 0);
    const avgSurf = validSurfs.length > 0
        ? Math.round(validSurfs.reduce((s, i) => s + i.surface, 0) / validSurfs.length)
        : null;

    document.getElementById("kpi-total").textContent = total;
    document.getElementById("kpi-offmarket").textContent = offMarket;
    document.getElementById("kpi-fresh").textContent = fresh;
    document.getElementById("kpi-avg-surf").textContent = avgSurf !== null ? `${avgSurf} m²` : "-";
    document.getElementById("list-counter").textContent = `${total} DPE`;
}

function renderTable(list) {
    const tbody = document.getElementById("dpe-tbody");
    tbody.innerHTML = "";

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2.5rem; color:var(--text-muted); font-weight:700;">Aucun DPE ne correspond à ces filtres.</td></tr>`;
        return;
    }

    list.forEach(item => {
        const tr = document.createElement("tr");
        const isInTour = selectedTourIds.has(item.id);
        const classes = [];
        if (!item.alreadyInSheet) classes.push("row-offmarket");
        if (isInTour) classes.push("row-in-tour");
        tr.className = classes.join(" ");

        const isFresh = item.ageDays !== null && item.ageDays <= 30;
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address)}`;

        const statusBadge = item.alreadyInSheet
            ? `<span class="status-pill status-listed">📋 Déjà en annonce (ECM)</span>`
            : `<span class="status-pill status-offmarket">🆕 Hors marché (pas d'annonce)</span>`;

        tr.innerHTML = `
            <td class="col-tour">
                <input type="checkbox" class="tour-check" ${isInTour ? "checked" : ""} onchange="toggleTour('${escapeAttr(item.id)}')" title="Ajouter à la tournée">
            </td>
            <td>
                <span class="age-badge ${isFresh ? "fresh" : ""}">${formatAgeLabel(item.ageDays)}</span>
                <span class="date-sub">${escapeHtml(item.dateFr)}</span>
            </td>
            <td>
                <div class="commune-title">${escapeHtml(item.cp)} ${escapeHtml(item.commune)}</div>
                <div class="address-pill">📍 ${escapeHtml(item.address)}</div>
            </td>
            <td>${statusBadge}</td>
            <td>
                <div>🏠 <strong>${escapeHtml(item.typeLabel)}</strong> — <strong>${Math.round(item.surface)} m²</strong></div>
                <div>
                    <span class="dpe-badge dpe-${escapeHtml(item.dpe)}">DPE ${escapeHtml(item.dpe)}</span>
                    <span class="dpe-badge dpe-${escapeHtml(item.ges)}">GES ${escapeHtml(item.ges)}</span>
                </div>
            </td>
            <td>
                <div>${item.annee ? `🏗️ Const. ${escapeHtml(item.annee)}` : "Année NC"}</div>
                <div style="font-size:0.76rem; color:var(--text-secondary);">${escapeHtml(item.chauffage || "Chauffage NC")}</div>
            </td>
            <td class="text-right">
                <div class="actions-stack">
                    <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action btn-gps">🗺️ GPS</a>
                    <button type="button" class="btn-action btn-copy-mini" onclick="copyAddress(this, '${escapeAttr(item.address)}')">📋 Copier</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.copyAddress = function(btn, addr) {
    navigator.clipboard.writeText(addr).then(() => {
        const orig = btn.textContent;
        btn.textContent = "✅ Copiée";
        setTimeout(() => { btn.textContent = orig; }, 1800);
    });
};

window.toggleTour = function(id) {
    if (selectedTourIds.has(id)) {
        selectedTourIds.delete(id);
    } else {
        if (selectedTourIds.size >= 9) {
            alert("Maximum 9 étapes par itinéraire Google Maps.");
            renderAll();
            return;
        }
        selectedTourIds.add(id);
    }
    updateTourBar();
    renderAll();
};

function updateTourBar() {
    const bar = document.getElementById("tour-bar");
    const label = document.getElementById("tour-count-label");
    const link = document.getElementById("btn-open-gmaps-tour");

    const selectedItems = allDpes.filter(i => selectedTourIds.has(i.id));
    if (selectedItems.length === 0) {
        bar.classList.remove("visible");
        return;
    }

    bar.classList.add("visible");
    label.textContent = `${selectedItems.length} adresse(s) dans votre tournée`;

    const addresses = selectedItems.map(i => encodeURIComponent(i.address));
    const destination = addresses[addresses.length - 1];
    const waypoints = addresses.slice(0, -1).join("|");
    let gmapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
    if (waypoints) gmapsDirUrl += `&waypoints=${waypoints}`;
    link.href = gmapsDirUrl;
}

function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeAttr(str) {
    return String(str || "").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}
