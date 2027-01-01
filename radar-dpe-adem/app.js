/**
 * RADAR DPE ADEME (DÉTECTION AVANT-MARCHÉ + PHOTO RUE PANORAMAX / IGN + LIEN ANNONCE ECM + SUIVI VISITÉ)
 * Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const ADEME_API_URL = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines";
const GOOGLE_SHEETS_BASE_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec";
const ECM_SHEET_API_URL = `${GOOGLE_SHEETS_BASE_URL}?mode=dpe_check`;
const PANORAMAX_API_URL = "https://api.panoramax.xyz/api/search";
const GEOCODE_CACHE_KEY = "ecm_geocode_cache_v1";
const PANORAMAX_CACHE_KEY = "ecm_panoramax_cache_v1";

let allDpes = [];
let knownListedProperties = [];
let knownDpeLeads = [];
let geocodeCache = {};
let panoramaxCache = {};
const selectedTourIds = new Set();

const state = {
    quickMode: "OFF_MARKET",
    cp: "ALL",
    commune: "ALL",
    search: "",
    minSurf: 60,
    onlyHouses: true,
    onlyWithStreet: true,
    hideTreated: false
};

document.addEventListener("DOMContentLoaded", () => {
    loadCaches();
    createPhotoModal();
    bindEvents();
    loadAllSources();
});

function loadCaches() {
    try {
        const rawGeo = localStorage.getItem(GEOCODE_CACHE_KEY);
        if (rawGeo) geocodeCache = JSON.parse(rawGeo);
        const rawPano = localStorage.getItem(PANORAMAX_CACHE_KEY);
        if (rawPano) panoramaxCache = JSON.parse(rawPano);
    } catch (e) {
        geocodeCache = {};
        panoramaxCache = {};
    }
}

function saveCaches() {
    try {
        localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(geocodeCache));
        localStorage.setItem(PANORAMAX_CACHE_KEY, JSON.stringify(panoramaxCache));
    } catch (e) {}
}

function createPhotoModal() {
    const modal = document.createElement("div");
    modal.id = "photo-modal";
    modal.className = "photo-modal";
    modal.innerHTML = `<img id="photo-modal-img" src="" alt="Aperçu du bien">`;
    modal.addEventListener("click", () => modal.classList.remove("open"));
    document.body.appendChild(modal);
}

window.openPhotoZoom = function(url) {
    const modal = document.getElementById("photo-modal");
    const img = document.getElementById("photo-modal-img");
    if (modal && img && url) {
        img.src = url;
        modal.classList.add("open");
    }
};

window.saveDpeContact = function(id) {
    const item = allDpes.find(d => d.id === id);
    if (!item) return;

    const contactName = prompt(`Nom du propriétaire trouvé sur PagesBlanches pour :\n${item.address}`, "");
    if (!contactName || !contactName.trim()) return;

    const contactPhone = prompt(`Numéro de téléphone (optionnel) pour ${contactName.trim()} :`, "") || "";

    const params = new URLSearchParams({
        action: "addDpeLead",
        leadStatus: "FOUND",
        ref: item.id,
        cp: item.cp,
        commune: item.commune,
        surface: item.surface || "",
        dpe: item.dpe || "NC",
        ges: item.ges || "NC",
        address: item.address,
        dateDpe: item.dateFr,
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim()
    });

    fetch(`${GOOGLE_SHEETS_BASE_URL}?${params.toString()}`, { mode: "no-cors" }).catch(() => {});

    item.isSavedLead = true;
    item.isPbNotFound = false;
    item.isVisited = false;
    item.leadLabel = `👤 ${contactName.trim()}${contactPhone.trim() ? " — " + contactPhone.trim() : ""}`;

    populateCommuneSelect();
    renderAll();
};

window.markDpeNotFound = function(id) {
    const item = allDpes.find(d => d.id === id);
    if (!item) return;

    const params = new URLSearchParams({
        action: "addDpeLead",
        leadStatus: "NOT_FOUND",
        ref: item.id,
        cp: item.cp,
        commune: item.commune,
        surface: item.surface || "",
        dpe: item.dpe || "NC",
        ges: item.ges || "NC",
        address: item.address,
        dateDpe: item.dateFr,
        contactName: "Introuvable (PagesBlanches)",
        contactPhone: ""
    });

    fetch(`${GOOGLE_SHEETS_BASE_URL}?${params.toString()}`, { mode: "no-cors" }).catch(() => {});

    item.isSavedLead = true;
    item.isPbNotFound = true;
    item.isVisited = false;
    item.leadLabel = "🚫 Introuvable sur PagesBlanches";

    populateCommuneSelect();
    renderAll();
};

window.markDpeVisited = function(id) {
    const item = allDpes.find(d => d.id === id);
    if (!item) return;

    const note = prompt(`Note rapide pour :\n${item.address}\n\n(Optionnel : ex. Flyer BAL, Absent, Rencontré... Laisser vide pour valider direct)`, "");
    if (note === null) return; // Annulé

    const cleanNote = note.trim();
    const todayFr = new Date().toLocaleDateString("fr-FR");

    const params = new URLSearchParams({
        action: "addDpeLead",
        leadStatus: "VISITED",
        ref: item.id,
        cp: item.cp,
        commune: item.commune,
        surface: item.surface || "",
        dpe: item.dpe || "NC",
        ges: item.ges || "NC",
        address: item.address,
        dateDpe: item.dateFr,
        contactName: cleanNote,
        contactPhone: ""
    });

    fetch(`${GOOGLE_SHEETS_BASE_URL}?${params.toString()}`, { mode: "no-cors" }).catch(() => {});

    item.isSavedLead = true;
    item.isPbNotFound = false;
    item.isVisited = true;
    item.leadLabel = cleanNote ? `✅ Traité / Visité le ${todayFr} — ${cleanNote}` : `✅ Traité / Visité le ${todayFr}`;

    populateCommuneSelect();
    renderAll();
};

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

    document.getElementById("hide-treated").addEventListener("change", (e) => {
        state.hideTreated = e.target.checked;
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

function extractListingUrl(prop) {
    const raw = prop.agencyLink || prop.url || prop.link || prop.lien || prop.lienAnnonce || prop.annonce || "";
    const trimmed = String(raw || "").trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : "";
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

function latLonToIgnTileUrl(lat, lon, zoom = 18) {
    const n = Math.pow(2, zoom);
    const x = Math.floor(((lon + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    return `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=${zoom}&TILEROW=${y}&TILECOL=${x}`;
}

async function geocodeAddress(address) {
    const key = address.trim().toLowerCase();
    if (geocodeCache[key]) return geocodeCache[key];
    try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(address)}&limit=1`);
        const json = await res.json();
        if (json && json.features && json.features.length > 0) {
            const [lon, lat] = json.features[0].geometry.coordinates;
            const coords = { lat, lon };
            geocodeCache[key] = coords;
            saveCaches();
            return coords;
        }
    } catch (e) {}
    return null;
}

async function fetchPanoramaxPhoto(lat, lon) {
    const cacheKey = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    if (cacheKey in panoramaxCache) return panoramaxCache[cacheKey];

    try {
        const url = `${PANORAMAX_API_URL}?place_position=${lon},${lat}&place_distance=0-60&limit=1`;
        const res = await fetch(url);
        const json = await res.json();
        if (json && Array.isArray(json.features) && json.features.length > 0) {
            const assets = json.features[0].assets || {};
            const thumb = (assets.sd && assets.sd.href) || (assets.thumb && assets.thumb.href) || (assets.hd && assets.hd.href) || null;
            const hd = (assets.hd && assets.hd.href) || thumb;
            const result = thumb ? { thumb, hd } : null;
            panoramaxCache[cacheKey] = result;
            saveCaches();
            return result;
        }
    } catch (e) {}

    panoramaxCache[cacheKey] = null;
    saveCaches();
    return null;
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

        if (sheetRes && sheetRes.ok) {
            const sheetJson = await sheetRes.json();
            if (sheetJson && Array.isArray(sheetJson.properties)) {
                knownListedProperties = sheetJson.properties
                    .map(p => ({
                        normAddr: normalizeText(p.address),
                        url: extractListingUrl(p)
                    }))
                    .filter(p => p.normAddr.length > 6);
            }
            if (sheetJson && Array.isArray(sheetJson.dpeLeads)) {
                knownDpeLeads = sheetJson.dpeLeads.map(l => ({
                    ref: String(l.ref || "").trim(),
                    normAddr: normalizeText(l.address),
                    contactName: String(l.contactName || "").trim(),
                    contactPhone: String(l.contactPhone || "").trim(),
                    statutAction: String(l.statutAction || "").trim(),
                    dateReleve: String(l.dateReleve || "").trim()
                }));
            }
        }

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

            const matchedEcm = normAddr.length > 6
                ? knownListedProperties.find(known => known.normAddr.includes(normAddr) || normAddr.includes(known.normAddr))
                : null;

            const isListedInEcm = Boolean(matchedEcm);
            const listingUrl = matchedEcm ? matchedEcm.url : "";

            const savedLead = knownDpeLeads.find(l =>
                l.ref === numDpe ||
                (normAddr.length > 6 && l.normAddr.length > 6 && (l.normAddr.includes(normAddr) || normAddr.includes(l.normAddr)))
            );

            const isPbNotFound = Boolean(savedLead && savedLead.contactName.toLowerCase().includes("introuvable"));
            const isVisited = Boolean(savedLead && (
                savedLead.statutAction.toLowerCase().includes("visité") ||
                savedLead.contactName.toLowerCase().includes("traité / visité")
            ));

            let leadLabel = "";
            if (savedLead) {
                if (isVisited) {
                    const notePart = savedLead.contactName.replace(/^Traité\s*\/\s*Visité\s*/i, "").replace(/^\(|\)$/g, "").trim();
                    const datePart = savedLead.dateReleve ? ` le ${savedLead.dateReleve}` : "";
                    leadLabel = notePart
                        ? `✅ Traité / Visité${datePart} — ${notePart}`
                        : `✅ Traité / Visité${datePart}`;
                } else if (isPbNotFound) {
                    leadLabel = "🚫 Introuvable sur PagesBlanches";
                } else if (savedLead.contactName) {
                    leadLabel = `👤 ${savedLead.contactName}${savedLead.contactPhone ? " — " + savedLead.contactPhone : ""}`;
                }
            }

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
                isListedInEcm,
                listingUrl,
                isSavedLead: Boolean(savedLead),
                isPbNotFound,
                isVisited,
                leadLabel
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
        if (state.hideTreated && (item.isSavedLead || item.isPbNotFound || item.isVisited)) return false;
        if (state.minSurf > 0 && item.surface < state.minSurf) return false;
        if (state.cp !== "ALL" && item.cp !== state.cp) return false;

        if (state.quickMode === "OFF_MARKET" && item.isListedInEcm) return false;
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
            const hay = `${item.cp} ${item.commune} ${item.address} ${item.chauffage} ${item.leadLabel}`.toLowerCase();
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
    const offMarket = list.filter(i => !i.isListedInEcm).length;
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

async function renderTable(list) {
    const tbody = document.getElementById("dpe-tbody");
    tbody.innerHTML = "";

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2.5rem; color:var(--text-muted); font-weight:700;">Aucun DPE ne correspond à ces filtres.</td></tr>`;
        return;
    }

    list.forEach((item, index) => {
        const tr = document.createElement("tr");
        const isInTour = selectedTourIds.has(item.id);
        const classes = [];
        if (!item.isListedInEcm) classes.push("row-offmarket");
        if (isInTour) classes.push("row-in-tour");
        tr.className = classes.join(" ");

        const isFresh = item.ageDays !== null && item.ageDays <= 30;
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address)}`;
        const pbUrl = `https://www.pagesjaunes.fr/pagesblanches/recherche?ou=${encodeURIComponent(item.address)}`;
        const thumbCellId = `ign-thumb-${index}`;
        const svBtnId = `sv-btn-${index}`;

        let statusBadge = "";
        if (item.isListedInEcm) {
            if (item.listingUrl) {
                statusBadge = `<a href="${escapeAttr(item.listingUrl)}" target="_blank" rel="noopener noreferrer" class="status-pill status-listed-link" title="Ouvrir l'annonce dans un nouvel onglet">🔗 Déjà en annonce (voir)</a>`;
            } else {
                statusBadge = `<span class="status-pill status-listed">📋 Déjà en annonce (ECM)</span>`;
            }
        } else {
            statusBadge = `<span class="status-pill status-offmarket">🆕 Hors marché (pas d'annonce)</span>`;
        }

        const viewListingBtnHtml = (item.isListedInEcm && item.listingUrl)
            ? `<a href="${escapeAttr(item.listingUrl)}" target="_blank" rel="noopener noreferrer" class="btn-action btn-listing">🔗 Voir l'annonce</a>`
            : "";

        let noteBg = "#eff6ff";
        let noteColor = "#1e3a8a";
        let noteBorder = "#bfdbfe";
        if (item.isVisited) {
            noteBg = "#ecfdf5";
            noteColor = "#065f46";
            noteBorder = "#6ee7b7";
        } else if (item.isPbNotFound) {
            noteBg = "#f1f5f9";
            noteColor = "#475569";
            noteBorder = "#cbd5e1";
        }

        const leadNoteHtml = item.leadLabel
            ? `<div style="margin-top:4px;font-size:0.75rem;font-weight:700;color:${noteColor};background:${noteBg};padding:2px 6px;border-radius:5px;border:1px solid ${noteBorder};">${escapeHtml(item.leadLabel)}</div>`
            : "";

        tr.innerHTML = `
            <td class="col-tour">
                <input type="checkbox" class="tour-check" ${isInTour ? "checked" : ""} onchange="toggleTour('${escapeAttr(item.id)}')" title="Ajouter à la tournée">
            </td>
            <td id="${thumbCellId}" style="width:104px;">
                <div style="width:92px;height:66px;border-radius:8px;background:#e2e8f0;display:flex;align-items:center;justify-content:center;font-size:0.7rem;color:#64748b;font-weight:700;">📷 ...</div>
            </td>
            <td>
                <span class="age-badge ${isFresh ? "fresh" : ""}">${formatAgeLabel(item.ageDays)}</span>
                <span class="date-sub">${escapeHtml(item.dateFr)}</span>
            </td>
            <td>
                <div class="commune-title">${escapeHtml(item.cp)} ${escapeHtml(item.commune)}</div>
                <div class="address-pill">📍 ${escapeHtml(item.address)}</div>
                ${leadNoteHtml}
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
                    ${viewListingBtnHtml}
                    <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action btn-gps">🗺️ GPS</a>
                    <a id="${svBtnId}" href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action" style="background:#0284c7;color:#fff;">👁️ Street View</a>
                    <a href="${pbUrl}" target="_blank" rel="noopener noreferrer" class="btn-action" style="background:#fef3c7;color:#92400e;border-color:#fde68a;" title="Rechercher le nom de l'occupant sur PagesBlanches">📇 Nom / Annuaire</a>
                    <button type="button" class="btn-action" style="background:#dcfce7;color:#15803d;border-color:#86efac;" onclick="saveDpeContact('${escapeAttr(item.id)}')" title="Enregistrer le nom et le téléphone trouvés sur PagesBlanches">➕ Enregistrer Nom/Tél</button>
                    <button type="button" class="btn-action" style="background:#f8fafc;color:#334155;border-color:#cbd5e1;" onclick="markDpeVisited('${escapeAttr(item.id)}')" title="Marquer comme déjà visité ou traité (avec note optionnelle)">📍 Marquer traité / Visité</button>
                    <button type="button" class="btn-action" style="background:#f1f5f9;color:#475569;border-color:#cbd5e1;" onclick="markDpeNotFound('${escapeAttr(item.id)}')" title="Marquer comme déjà vérifié mais introuvable sur PagesBlanches">🚫 Introuvable (PB)</button>
                    <button type="button" class="btn-action btn-copy-mini" onclick="copyAddress(this, '${escapeAttr(item.address)}')">📋 Copier</button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);

        geocodeAddress(item.address).then(async coords => {
            const thumbCell = document.getElementById(thumbCellId);
            const svBtn = document.getElementById(svBtnId);
            if (!coords) {
                if (thumbCell) thumbCell.innerHTML = `<div style="width:92px;height:66px;border-radius:8px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:0.68rem;color:#94a3b8;">NC</div>`;
                return;
            }

            const svUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${coords.lat},${coords.lon}`;
            if (svBtn) svBtn.href = svUrl;

            const pano = await fetchPanoramaxPhoto(coords.lat, coords.lon);
            if (!thumbCell) return;

            if (pano && pano.thumb) {
                thumbCell.innerHTML = `
                    <div class="thumb-wrap" onclick="openPhotoZoom('${escapeAttr(pano.hd)}')" title="Photo de rue Panoramax (cliquer pour agrandir)">
                        <img src="${pano.thumb}" alt="Photo rue Panoramax" loading="lazy">
                        <span class="thumb-tag">📷 Rue</span>
                    </div>
                `;
            } else {
                const ignImgUrl = latLonToIgnTileUrl(coords.lat, coords.lon, 18);
                thumbCell.innerHTML = `
                    <div class="thumb-wrap" onclick="openPhotoZoom('${escapeAttr(ignImgUrl)}')" title="Vue aérienne IGN (cliquer pour agrandir)">
                        <img src="${ignImgUrl}" alt="Vue aérienne IGN" loading="lazy">
                        <span class="thumb-tag">🛰️ IGN</span>
                    </div>
                `;
            }
        });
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
