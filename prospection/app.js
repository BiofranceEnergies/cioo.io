/**
 * CONSOLE PROSPECTION & PIGE TERRAIN (VUE LISTE + CARTE IGN)
 * Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const GOOGLE_SHEETS_BASE_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec";
const GOOGLE_SHEETS_API_URL = `${GOOGLE_SHEETS_BASE_URL}?mode=prospection`;
const GEOCODE_CACHE_KEY = "ecm_geocode_cache_v1";

let allProperties = [];
const selectedTourRefs = new Set();
const brokenImageRefs = new Set();

let leafletMap = null;
let markersLayer = null;
let geocodeCache = {};

let activeSuiviRef = null;
let selectedSuiviStatut = "";

const state = {
    viewMode: "list",
    quickMode: "TERRAIN_READY",
    cp: "ALL",
    communeKey: "ALL",
    agence: "ALL",
    search: "",
    minPrice: null,
    maxPrice: null,
    onlyWithPhoto: true,
    hidePi: true,
    sortBy: "dpe-oldest"
};

document.addEventListener("DOMContentLoaded", () => {
    loadGeocodeCache();
    createPhotoModal();
    bindSuiviModal();
    bindEvents();
    loadData();
});

function loadGeocodeCache() {
    try {
        const raw = localStorage.getItem(GEOCODE_CACHE_KEY);
        if (raw) geocodeCache = JSON.parse(raw);
    } catch (e) {
        geocodeCache = {};
    }
}

function saveGeocodeCache() {
    try {
        localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(geocodeCache));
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

function bindSuiviModal() {
    const modal = document.getElementById("suivi-modal");
    const btnClose = document.getElementById("btn-close-suivi");
    const btnCancel = document.getElementById("btn-cancel-suivi");
    const btnSave = document.getElementById("btn-save-suivi");

    const closeModal = () => {
        if (modal) modal.classList.remove("open");
        activeSuiviRef = null;
        selectedSuiviStatut = "";
    };

    if (btnClose) btnClose.addEventListener("click", closeModal);
    if (btnCancel) btnCancel.addEventListener("click", closeModal);
    if (modal) {
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });
    }

    document.querySelectorAll("#suivi-status-pills .suivi-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            const wasActive = btn.classList.contains("active");
            document.querySelectorAll("#suivi-status-pills .suivi-pill").forEach(b => b.classList.remove("active"));
            if (!wasActive) {
                btn.classList.add("active");
                selectedSuiviStatut = btn.dataset.statut;
            } else {
                selectedSuiviStatut = "";
            }
        });
    });

    if (btnSave) {
        btnSave.addEventListener("click", () => {
            if (!activeSuiviRef) return;
            const dateInput = document.getElementById("suivi-date").value;
            const noteInput = document.getElementById("suivi-note").value.trim();

            if (!selectedSuiviStatut && !noteInput) {
                alert("Choisis au moins un statut rapide ou écris une note.");
                return;
            }

            let dateFr = "";
            if (dateInput) {
                const parts = dateInput.split("-");
                if (parts.length === 3) dateFr = `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
            if (!dateFr) {
                const now = new Date();
                const dd = String(now.getDate()).padStart(2, "0");
                const mm = String(now.getMonth() + 1).padStart(2, "0");
                const yyyy = now.getFullYear();
                dateFr = `${dd}/${mm}/${yyyy}`;
            }

            const url = `${GOOGLE_SHEETS_BASE_URL}?action=updateSuivi&ref=${encodeURIComponent(activeSuiviRef)}&suiviStatut=${encodeURIComponent(selectedSuiviStatut)}&suiviDate=${encodeURIComponent(dateFr)}&suiviNote=${encodeURIComponent(noteInput)}`;
            fetch(url, { mode: "no-cors" }).catch(() => {});

            let entry = "";
            if (selectedSuiviStatut) entry += `[${selectedSuiviStatut}] `;
            entry += `(${dateFr})`;
            if (noteInput) entry += ` : ${noteInput}`;

            allProperties = allProperties.map(p => {
                if (p.ref === activeSuiviRef) {
                    const updatedNote = p.note ? `${entry} | ${p.note}` : entry;
                    return { ...p, note: updatedNote };
                }
                return p;
            });

            closeModal();
            renderAll();
        });
    }
}

window.openSuiviModal = function(ref) {
    const prop = allProperties.find(p => p.ref === ref);
    if (!prop) return;

    activeSuiviRef = ref;
    selectedSuiviStatut = "";

    document.getElementById("suivi-ref-label").textContent = `Réf. ${prop.ref}`;
    document.getElementById("suivi-address-label").textContent = prop.address || `${prop.cp} ${prop.communeLabel}`;

    // On pré-remplit la note existante pour pouvoir la modifier ou l'effacer
    document.getElementById("suivi-note").value = prop.note || "";

    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    document.getElementById("suivi-date").value = `${yyyy}-${mm}-${dd}`;

    document.querySelectorAll("#suivi-status-pills .suivi-pill").forEach(b => b.classList.remove("active"));
    document.getElementById("suivi-modal").classList.add("open");
};


function hasValidPhoto(prop) {
    if (brokenImageRefs.has(prop.ref)) return false;
    if (!prop.image) return false;
    const firstUrl = prop.image.split("|")[0].trim();
    if (!firstUrl || !firstUrl.startsWith("http")) return false;
    const lower = firstUrl.toLowerCase();
    if (lower.includes("no-photo") || lower.includes("nophoto") || lower.includes("placeholder") || lower.includes("indisponible")) {
        return false;
    }
    return true;
}

window.handleImageError = function(imgEl, ref) {
    brokenImageRefs.add(ref);
    if (state.onlyWithPhoto) {
        populateSelects();
        renderAll();
    } else {
        imgEl.style.display = "none";
        if (imgEl.nextElementSibling) {
            imgEl.nextElementSibling.style.display = "flex";
        }
    }
};

window.markPropertyStatus = function(ref, statusType) {
    const url = `${GOOGLE_SHEETS_BASE_URL}?action=updateStatus&ref=${encodeURIComponent(ref)}&status=${encodeURIComponent(statusType)}`;
    fetch(url, { mode: "no-cors" }).catch(() => {});

    if (statusType === "PI") {
        allProperties = allProperties.map(p => {
            if (p.ref === ref) {
                return { ...p, isPi: true, note: p.note ? `PI | ${p.note}` : "PI" };
            }
            return p;
        });
    } else {
        allProperties = allProperties.filter(p => p.ref !== ref);
        selectedTourRefs.delete(ref);
        updateTourBar();
    }

    populateSelects();
    renderAll();
};

function bindEvents() {
    document.getElementById("btn-view-list").addEventListener("click", () => switchView("list"));
    document.getElementById("btn-view-map").addEventListener("click", () => switchView("map"));

    document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.quickMode = btn.dataset.mode;

            const hidePiCheckbox = document.getElementById("hide-pi");
            const minInput = document.getElementById("filter-min-price");
            const maxInput = document.getElementById("filter-max-price");

            if (state.quickMode === "ALL") {
                state.hidePi = false;
                if (hidePiCheckbox) hidePiCheckbox.checked = false;
            } else if (state.quickMode === "TERRAIN_READY" || state.quickMode === "SWEET_SPOT") {
                state.hidePi = true;
                if (hidePiCheckbox) hidePiCheckbox.checked = true;
            }

            if (state.quickMode === "SWEET_SPOT") {
                state.minPrice = 115000;
                state.maxPrice = 165000;
                if (minInput) minInput.value = 115000;
                if (maxInput) maxInput.value = 165000;
            } else {
                if (minInput && minInput.value === "115000" && maxInput && maxInput.value === "165000") {
                    state.minPrice = null;
                    state.maxPrice = null;
                    minInput.value = "";
                    maxInput.value = "";
                }
            }

            populateSelects();
            renderAll();
        });
    });

    document.getElementById("filter-cp").addEventListener("change", (e) => {
        state.cp = e.target.value;
        state.communeKey = "ALL";
        populateSelects();
        renderAll();
    });

    document.getElementById("filter-commune").addEventListener("change", (e) => {
        state.communeKey = e.target.value;
        renderAll();
    });

    document.getElementById("filter-agence").addEventListener("change", (e) => {
        state.agence = e.target.value;
        renderAll();
    });

    document.getElementById("filter-search").addEventListener("input", (e) => {
        state.search = e.target.value.trim().toLowerCase();
        renderAll();
    });

    document.getElementById("filter-min-price").addEventListener("input", (e) => {
        state.minPrice = e.target.value ? parseFloat(e.target.value) : null;
        renderAll();
    });

    document.getElementById("filter-max-price").addEventListener("input", (e) => {
        state.maxPrice = e.target.value ? parseFloat(e.target.value) : null;
        renderAll();
    });

    document.getElementById("only-with-photo").addEventListener("change", (e) => {
        state.onlyWithPhoto = e.target.checked;
        populateSelects();
        renderAll();
    });

    document.getElementById("hide-pi").addEventListener("change", (e) => {
        state.hidePi = e.target.checked;
        populateSelects();
        renderAll();
    });

    document.getElementById("sort-select").addEventListener("change", (e) => {
        state.sortBy = e.target.value;
        renderAll();
    });

    document.getElementById("btn-clear-tour").addEventListener("click", () => {
        selectedTourRefs.clear();
        updateTourBar();
        renderAll();
    });
}

function switchView(mode) {
    state.viewMode = mode;
    const listContainer = document.getElementById("list-view-container");
    const mapContainer = document.getElementById("map-view-container");
    const btnList = document.getElementById("btn-view-list");
    const btnMap = document.getElementById("btn-view-map");

    if (mode === "map") {
        listContainer.style.display = "none";
        mapContainer.style.display = "flex";
        btnList.classList.remove("active");
        btnMap.classList.add("active");

        initLeafletMap();
        setTimeout(() => {
            if (leafletMap) leafletMap.invalidateSize();
            renderMap(getFilteredList());
        }, 80);
    } else {
        mapContainer.style.display = "none";
        listContainer.style.display = "block";
        btnMap.classList.remove("active");
        btnList.classList.add("active");
        renderTable(getFilteredList());
    }
}

function initLeafletMap() {
    if (leafletMap) return;

    leafletMap = L.map("prospection-map").setView([45.529, 0.662], 11);

    const osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap"
    });

    const ignOrthoLayer = L.tileLayer(
        "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
        {
            maxZoom: 19,
            attribution: "&copy; IGN Géoplateforme"
        }
    );

    const ignCadastreLayer = L.tileLayer(
        "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=CADASTRALPARCELS.PARCELLAIRE_EXPRESS&STYLE=PCI%20vecteur&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
        {
            maxZoom: 19,
            opacity: 0.75,
            attribution: "&copy; Cadastre IGN"
        }
    );

    osmLayer.addTo(leafletMap);

    L.control.layers(
        { "🗺️ Plan routier": osmLayer, "🛰️ Satellite / Photo IGN": ignOrthoLayer },
        { "📐 Parcelles Cadastre IGN": ignCadastreLayer },
        { collapsed: false }
    ).addTo(leafletMap);

    markersLayer = L.layerGroup().addTo(leafletMap);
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
            saveGeocodeCache();
            return coords;
        }
    } catch (e) {}
    return null;
}

function buildMarkerIcon(colorHex) {
    return L.divIcon({
        className: "custom-pin-icon",
        html: `<div style="width:24px;height:24px;background-color:${colorHex};border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 8px rgba(0,0,0,0.35);"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 24],
        popupAnchor: [0, -24]
    });
}

async function renderMap(list) {
    if (!leafletMap || !markersLayer) return;

    markersLayer.clearLayers();
    const statusEl = document.getElementById("map-geocode-status");
    const withAddr = list.filter(p => Boolean(p.address));

    if (withAddr.length === 0) {
        if (statusEl) statusEl.textContent = "Aucun bien avec adresse sur cette sélection";
        return;
    }

    if (statusEl) statusEl.textContent = `Localisation de ${withAddr.length} bien(s)...`;

    const bounds = [];
    let plotted = 0;

    for (const p of withAddr) {
        const coords = await geocodeAddress(p.address);
        if (!coords) continue;

        plotted++;
        bounds.push([coords.lat, coords.lon]);

        const isInTour = selectedTourRefs.has(p.ref);
        let pinColor = "#059669";
        if (p.isPriceDrop) pinColor = "#d97706";
        if (isInTour) pinColor = "#1e3a8a";

        const marker = L.marker([coords.lat, coords.lon], { icon: buildMarkerIcon(pinColor) });
        const imgUrl = p.image ? p.image.split("|")[0].trim() : "";
        const imgTag = imgUrl
            ? `<img src="${imgUrl}" alt="" class="map-popup-img" onclick="openPhotoZoom('${escapeAttr(imgUrl)}')" style="cursor:zoom-in;">`
            : "";

        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address)}`;
        const dpeAge = formatDpeAgeLabel(p.dpeAgeDays);

        marker.bindPopup(`
            <div class="map-popup-card">
                ${imgTag}
                <div class="map-popup-body">
                    <div class="map-popup-header">
                        <span class="map-popup-ref">${escapeHtml(p.agence || p.sourceSheet)} • Réf. ${escapeHtml(p.ref)}</span>
                        <span class="map-popup-price">${formatCurrency(p.price)}</span>
                    </div>
                    <div class="map-popup-title">${escapeHtml(p.type)} — ${p.surface} m² (${p.rooms} ch.)</div>
                    <div class="map-popup-addr">📍 ${escapeHtml(p.address)}</div>
                    <div class="map-popup-specs">🌳 ${formatNumber(p.land)} m² • DPE ${escapeHtml(p.dpe)} (${dpeAge})</div>
                    <div class="map-popup-actions">
                        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="popup-btn popup-btn-gps">🗺️ GPS</a>
                        <button type="button" class="popup-btn popup-btn-tour ${isInTour ? "active" : ""}" onclick="toggleTour('${escapeAttr(p.ref)}')">
                            ${isInTour ? "✅ Tournée" : "+ Tournée"}
                        </button>
                        <button type="button" class="popup-btn popup-btn-suivi" onclick="openSuiviModal('${escapeAttr(p.ref)}')">📝 Suivi</button>
                        ${p.agencyLink ? `<a href="${p.agencyLink}" target="_blank" rel="noopener noreferrer" class="popup-btn popup-btn-link">🌐 Voir</a>` : ""}
                        <button type="button" class="popup-btn" style="background:#fee2e2;color:#b91c1c;" onclick="markPropertyStatus('${escapeAttr(p.ref)}', 'Retiré / Vendu')" title="Annonce 404 ou bien vendu">🗑️ 404</button>
                    </div>
                </div>
            </div>
        `);
        marker.addTo(markersLayer);
    }

    if (bounds.length > 0) {
        leafletMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    }
    if (statusEl) statusEl.textContent = `${plotted} bien(s) affiché(s) sur la carte`;
}

function normalizeCommune(rawCommune) {
    if (!rawCommune) return { key: "", label: "" };
    let clean = String(rawCommune).replace(/\([^)]*\)/g, "").trim();
    let key = clean.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

    const aliases = {
        "javerlhac": { key: "javerlhacetlachapellesaintrobert", label: "Javerlhac-et-la-Chapelle-Saint-Robert" },
        "javerlhacetlachapellesaintrobert": { key: "javerlhacetlachapellesaintrobert", label: "Javerlhac-et-la-Chapelle-Saint-Robert" },
        "champniersetreilhac": { key: "champniersetreilhac", label: "Champniers-et-Reilhac" },
        "saintmartialdevalette": { key: "saintmartialdevalette", label: "Saint-Martial-de-Valette" },
        "saintpardouxlariviere": { key: "saintpardouxlariviere", label: "Saint-Pardoux-la-Rivière" },
        "saintsaudlacoussiere": { key: "saintsaudlacoussiere", label: "Saint-Saud-Lacoussière" },
        "saintbarthelemydebussiere": { key: "saintbarthelemydebussiere", label: "Saint-Barthélemy-de-Bussière" },
        "saintfrontlariviere": { key: "saintfrontlariviere", label: "Saint-Front-la-Rivière" },
        "saintmartindepin": { key: "saintmartinlepin", label: "Saint-Martin-le-Pin" },
        "saintmartinlepin": { key: "saintmartinlepin", label: "Saint-Martin-le-Pin" },
        "piegutpluviers": { key: "piegutpluviers", label: "Piégut-Pluviers" },
        "bussierebadil": { key: "bussierebadil", label: "Bussière-Badil" },
        "abjatsurbandiat": { key: "abjatsurbandiat", label: "Abjat-sur-Bandiat" },
        "saintephe": { key: "saintestephe", label: "Saint-Estèphe" },
        "saintestephe": { key: "saintestephe", label: "Saint-Estèphe" }
    };
    if (aliases[key]) return aliases[key];

    const lowerWords = new Set(["de", "du", "des", "la", "le", "les", "et", "sur", "sous", "en"]);
    const label = clean.toLowerCase().replace(/\s+/g, "-").split("-").map((part, idx) => {
        if (!part) return "";
        if (idx > 0 && lowerWords.has(part)) return part;
        return part.charAt(0).toUpperCase() + part.slice(1);
    }).join("-");

    return { key, label };
}

function computeDpeAgeDays(dateDpeStr) {
    if (!dateDpeStr) return null;
    const parts = String(dateDpeStr).split("/");
    if (parts.length !== 3) return null;
    const d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    if (isNaN(d.getTime())) return null;
    return Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

function formatDpeAgeLabel(days) {
    if (days === null || days === undefined) return "NC";
    if (days < 30) return `${days} j`;
    const months = Math.floor(days / 30.4375);
    if (months < 24) return `${months} mois`;
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    return remMonths > 0 ? `${years} an${years > 1 ? "s" : ""} ${remMonths} m.` : `${years} an${years > 1 ? "s" : ""}`;
}

async function loadData() {
    const statusEl = document.getElementById("sync-status");
    try {
        const res = await fetch(GOOGLE_SHEETS_API_URL);
        const data = await res.json();
        if (!data || !Array.isArray(data.properties)) throw new Error("Données invalides");

        const rawList = data.properties
            .filter(p => !/\bdoublon\b/i.test(p.desc || "") && !/\bdoublon\b/i.test(p.statut || ""))
            .map(p => {
                const normComm = normalizeCommune(p.commune);
                const noteClean = String(p.note || "").trim();
                const isPi = /\bPI\b/i.test(noteClean) || /pas\s+int[ée]ress[ée]/i.test(noteClean);
                return {
                    ...p,
                    communeKey: normComm.key,
                    communeLabel: normComm.label || p.commune,
                    dpeAgeDays: computeDpeAgeDays(p.dateDpe),
                    isPriceDrop: (p.statut || "").toLowerCase().includes("baisse") || noteClean.includes("📉"),
                    isPi: isPi
                };
            });

        allProperties = rawList.map(item => {
            const peers = rawList.filter(other => {
                if (other.ref === item.ref || other.communeKey !== item.communeKey) return false;
                if (!item.price || !other.price) return false;

                const surfDiff = Math.abs((other.surface || 0) - (item.surface || 0));
                const priceDiffPct = Math.abs(other.price - item.price) / item.price;

                const land1 = Number(item.land) || 0;
                const land2 = Number(other.land) || 0;
                if (land1 >= 600 && land1 === land2 && surfDiff <= 10) return true;

                return priceDiffPct <= 0.03 && surfDiff <= 8;
            });

            return {
                ...item,
                multiAgences: [...new Set(peers.map(p => `${p.agence || p.sourceSheet} (Réf. ${p.ref} — ${formatCurrency(p.price)})`))],
                conflictAddresses: [...new Set(peers.map(p => p.address).filter(a => a && a.toLowerCase() !== (item.address || "").toLowerCase()))]
            };
        });

        populateSelects();
        renderAll();
    } catch (err) {
        console.error(err);
        if (statusEl) statusEl.textContent = "Erreur de synchronisation";
    }
}

function getBasePoolForMode() {
    return allProperties.filter(p => {
        if (state.onlyWithPhoto && !hasValidPhoto(p)) return false;
        if (state.hidePi && p.isPi) return false;
        if (state.quickMode === "TERRAIN_READY" && !p.address) return false;
        if (state.quickMode === "SWEET_SPOT" && (!p.address || p.price < 115000 || p.price > 165000)) return false;
        if (state.quickMode === "NO_ADDRESS" && p.address) return false;
        if (state.quickMode === "PRICE_DROP" && !p.isPriceDrop) return false;
        if (state.quickMode === "OLD_DPE" && (p.dpeAgeDays === null || p.dpeAgeDays < 180)) return false;
        return true;
    });
}

function populateSelects() {
    const cpCounts = {};
    const communeMap = {};
    const agenceCounts = {};
    const currentCp = state.cp;
    const currentComm = state.communeKey;
    const currentAg = state.agence;
    const basePool = getBasePoolForMode();

    basePool.forEach(p => {
        const cpStr = String(p.cp || "").trim();
        if (cpStr) cpCounts[cpStr] = (cpCounts[cpStr] || 0) + 1;

        if (currentCp === "ALL" || cpStr === currentCp) {
            if (p.communeKey) {
                if (!communeMap[p.communeKey]) communeMap[p.communeKey] = { label: p.communeLabel, count: 0 };
                communeMap[p.communeKey].count++;
            }
        }
        if (p.agence) agenceCounts[p.agence] = (agenceCounts[p.agence] || 0) + 1;
    });

    const cpSelect = document.getElementById("filter-cp");
    if (cpSelect) {
        cpSelect.innerHTML = `<option value="ALL">Tous (${basePool.length})</option>`;
        Object.keys(cpCounts).sort().forEach(cp => {
            const opt = document.createElement("option");
            opt.value = cp;
            opt.textContent = `${cp} (${cpCounts[cp]})`;
            if (cp === currentCp) opt.selected = true;
            cpSelect.appendChild(opt);
        });
    }

    const commSelect = document.getElementById("filter-commune");
    const commPoolCount = Object.values(communeMap).reduce((sum, item) => sum + item.count, 0);
    commSelect.innerHTML = `<option value="ALL">Toutes les villes (${commPoolCount})</option>`;
    Object.entries(communeMap).sort((a, b) => a[1].label.localeCompare(b[1].label, "fr")).forEach(([key, info]) => {
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = `${info.label} (${info.count})`;
        if (key === currentComm) opt.selected = true;
        commSelect.appendChild(opt);
    });

    const agSelect = document.getElementById("filter-agence");
    agSelect.innerHTML = `<option value="ALL">Toutes les agences</option>`;
    Object.keys(agenceCounts).sort((a, b) => a.localeCompare(b, "fr")).forEach(a => {
        const opt = document.createElement("option");
        opt.value = a;
        opt.textContent = `${a} (${agenceCounts[a]})`;
        if (a === currentAg) opt.selected = true;
        agSelect.appendChild(opt);
    });

    const statusEl = document.getElementById("sync-status");
    if (statusEl) statusEl.textContent = `${basePool.length} cible(s) terrain`;
}

function getFilteredList() {
    const list = getBasePoolForMode().filter(p => {
        if (state.cp !== "ALL" && String(p.cp || "").trim() !== state.cp) return false;
        if (state.communeKey !== "ALL" && p.communeKey !== state.communeKey) return false;
        if (state.agence !== "ALL" && p.agence !== state.agence) return false;
        if (state.minPrice !== null && p.price < state.minPrice) return false;
        if (state.maxPrice !== null && p.price > state.maxPrice) return false;
        if (state.search) {
            const haystack = `${p.ref} ${p.communeLabel} ${p.commune} ${p.cp} ${p.address} ${p.agence} ${p.type} ${p.desc} ${p.note} ${p.briefing}`.toLowerCase();
            if (!haystack.includes(state.search)) return false;
        }
        return true;
    });

    return list.sort((a, b) => {
        const ageA = a.dpeAgeDays !== null ? a.dpeAgeDays : -1;
        const ageB = b.dpeAgeDays !== null ? b.dpeAgeDays : -1;
        switch (state.sortBy) {
            case "dpe-newest":
                if (ageA === -1 && ageB === -1) return 0;
                if (ageA === -1) return 1;
                if (ageB === -1) return -1;
                return ageA - ageB;
            case "commune-asc":
                return (a.communeLabel || "").localeCompare(b.communeLabel || "", "fr");
            case "price-asc":
                return a.price - b.price;
            case "dpe-oldest":
            default:
                const aHas = a.address ? 1 : 0;
                const bHas = b.address ? 1 : 0;
                if (bHas !== aHas) return bHas - aHas;
                return ageB - ageA;
        }
    });
}

function renderAll() {
    const filtered = getFilteredList();
    renderKpis(filtered);
    if (state.viewMode === "map") {
        renderMap(filtered);
    } else {
        renderTable(filtered);
    }
}

function renderKpis(list) {
    const total = list.length;
    const located = list.filter(p => Boolean(p.address)).length;
    const drops = list.filter(p => p.isPriceDrop).length;
    const validDpeAges = list.filter(p => p.dpeAgeDays !== null);
    const avgDpeDays = validDpeAges.length > 0
        ? Math.round(validDpeAges.reduce((s, p) => s + p.dpeAgeDays, 0) / validDpeAges.length)
        : null;

    document.getElementById("kpi-total").textContent = total;
    document.getElementById("kpi-located").textContent = located;
    document.getElementById("kpi-drops").textContent = drops;
    document.getElementById("kpi-avg-age").textContent = avgDpeDays !== null ? formatDpeAgeLabel(avgDpeDays) : "-";
    document.getElementById("list-counter").textContent = `${total} cible(s)`;
}

function renderTable(list) {
    const tbody = document.getElementById("prospection-tbody");
    tbody.innerHTML = "";

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2.5rem; color:var(--text-muted); font-weight:700;">Aucune cible ne correspond à ces filtres.</td></tr>`;
        return;
    }

    list.forEach(p => {
        const tr = document.createElement("tr");
        const isInTour = selectedTourRefs.has(p.ref);
        const rowClasses = [];
        if (p.address) rowClasses.push("row-has-address");
        if (p.isPriceDrop) rowClasses.push("row-price-drop");
        if (isInTour) rowClasses.push("row-in-tour");
        tr.className = rowClasses.join(" ");

        const imgUrl = p.image ? p.image.split("|")[0].trim() : "";
        const dpeLetter = (p.dpe || "N").charAt(0).toUpperCase();

        const thumbHtml = imgUrl && !brokenImageRefs.has(p.ref)
            ? `<img src="${imgUrl}" alt="" class="thumb-mini" loading="lazy" onclick="openPhotoZoom('${escapeAttr(imgUrl)}')" title="Cliquer pour agrandir la photo" onerror="handleImageError(this, '${escapeAttr(p.ref)}')"><div class="thumb-placeholder" style="display:none;">🏠 Annonce retirée</div>`
            : `<div class="thumb-placeholder">🏠 Annonce retirée</div>`;

        const refHtml = `<span class="ref-badge">Réf. ${escapeHtml(p.ref)}</span>`;

        const isVeryOldDpe = p.dpeAgeDays !== null && p.dpeAgeDays > 730;
        const addressHtml = p.address
            ? `<div class="address-pill">📍 ${escapeHtml(p.address)}${isVeryOldDpe ? `<span class="address-dpe-date" style="color:#b45309;">⚠️ DPE &gt; 2 ans (à confirmer)</span>` : ""}</div>`
            : `<div class="address-missing">Adresse ADEME non trouvée</div>`;

        const multiAgenceHtml = (p.multiAgences && p.multiAgences.length > 0)
            ? `<div class="briefing-note" style="background:#f3e8ff; color:#6b21a8; border-left:3px solid #7e22ce;">🤝 <strong>Aussi chez :</strong> ${escapeHtml(p.multiAgences.join(", "))}${p.conflictAddresses.length > 0 ? `<br>📌 Autre adresse détectée : <strong>${escapeHtml(p.conflictAddresses.join(" / "))}</strong>` : ""}</div>`
            : "";

        const alertNoteHtml = (p.isPriceDrop || p.note) ? `<div class="note-alert">📝 ${escapeHtml(p.note || p.statut)}</div>` : "";
        const briefingHtml = p.briefing ? `<div class="briefing-note">💡 ${escapeHtml(p.briefing)}</div>` : "";
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address || `${p.cp} ${p.communeLabel}`)}`;

        const tourCellHtml = p.address
            ? `<input type="checkbox" class="tour-check" ${isInTour ? "checked" : ""} onchange="toggleTour('${escapeAttr(p.ref)}')" title="Ajouter à l'itinéraire de tournée">`
            : `<span style="color:var(--text-muted); font-size:0.75rem;">—</span>`;

        const actionsHtml = p.address
            ? `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action btn-gps">🗺️ GPS</a><button type="button" class="btn-action btn-copy-mini" onclick="copyAddress(this, '${escapeAttr(p.address)}')">📋 Copier</button>`
            : `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action btn-gps-soft">🗺️ Commune</a>`;

        const annonceBtnHtml = p.agencyLink ? `<a href="${p.agencyLink}" target="_blank" rel="noopener noreferrer" class="btn-action btn-annonce">🌐 Annonce ↗</a>` : "";

        const quickStatusBtnsHtml = `
            <div style="display:flex; gap:4px; margin-top:4px; justify-content:flex-end;">
                <button type="button" class="btn-action btn-suivi" onclick="openSuiviModal('${escapeAttr(p.ref)}')" title="Ajouter un compte rendu de passage / contact">📝 Suivi</button>
                <button type="button" class="btn-action" style="background:#fee2e2; color:#b91c1c; border:1px solid #fecaca; padding:3px 6px; font-size:0.7rem;" onclick="markPropertyStatus('${escapeAttr(p.ref)}', 'Retiré / Vendu')" title="Marquer l'annonce comme retirée / 404 / vendue">🗑️ 404</button>
                <button type="button" class="btn-action" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; padding:3px 6px; font-size:0.7rem;" onclick="markPropertyStatus('${escapeAttr(p.ref)}', 'PI')" title="Marquer comme Pas Intéressé (PI)">🚫 PI</button>
            </div>
        `;

        const dpeAgeLabel = formatDpeAgeLabel(p.dpeAgeDays);
        const isOldDpe = p.dpeAgeDays !== null && p.dpeAgeDays >= 180;

        tr.innerHTML = `
            <td class="col-tour">${tourCellHtml}</td>
            <td><div class="cell-ref-wrap">${thumbHtml}<div class="ref-meta-line">${refHtml}<span class="agence-name">${escapeHtml(p.agence || p.sourceSheet)}</span></div></div></td>
            <td class="cell-location"><div class="commune-title">${escapeHtml(p.cp)} ${escapeHtml(p.communeLabel)}</div>${addressHtml}</td>
            <td class="cell-desc"><div class="bien-type">${escapeHtml(p.type)}</div><div class="bien-desc-text" title="${escapeAttr(p.desc)}">${escapeHtml(p.desc)}</div>${multiAgenceHtml}${alertNoteHtml}${briefingHtml}</td>
            <td class="cell-specs"><div>📐 ${p.surface} m² (${p.rooms} ch.)</div><div>🌳 ${formatNumber(p.land)} m²</div><span class="dpe-badge dpe-${dpeLetter}">DPE ${escapeHtml(p.dpe)}</span></td>
            <td class="cell-price text-right"><span class="price-main">${formatCurrency(p.price)}</span><span class="price-sqm">${formatNumber(p.sqmPrice)} €/m²</span></td>
            <td class="cell-age"><span class="age-badge ${isOldDpe ? "old" : ""}">${dpeAgeLabel}</span>${p.dateDpe ? `<span class="date-sub">${escapeHtml(p.dateDpe)}</span>` : `<span class="date-sub">Non renseigné</span>`}</td>
            <td class="cell-actions text-right"><div class="actions-stack">${actionsHtml}${annonceBtnHtml}${quickStatusBtnsHtml}</div></td>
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

window.toggleTour = function(ref) {
    if (selectedTourRefs.has(ref)) {
        selectedTourRefs.delete(ref);
    } else {
        if (selectedTourRefs.size >= 9) {
            alert("Maximum 9 étapes par itinéraire Google Maps.");
            renderAll();
            return;
        }
        selectedTourRefs.add(ref);
    }
    updateTourBar();
    renderAll();
};

function updateTourBar() {
    const bar = document.getElementById("tour-bar");
    const label = document.getElementById("tour-count-label");
    const link = document.getElementById("btn-open-gmaps-tour");
    const calLink = document.getElementById("btn-open-gcal-tour");

    const selectedProps = allProperties.filter(p => selectedTourRefs.has(p.ref) && p.address);
    if (selectedProps.length === 0) {
        bar.classList.remove("visible");
        return;
    }

    bar.classList.add("visible");
    label.textContent = `${selectedProps.length} adresse(s) dans votre tournée`;

    // 1. Lien itinéraire Google Maps multi-étapes
    const addresses = selectedProps.map(p => encodeURIComponent(p.address));
    const destination = addresses[addresses.length - 1];
    const waypoints = addresses.slice(0, -1).join("|");
    let gmapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
    if (waypoints) gmapsDirUrl += `&waypoints=${waypoints}`;
    link.href = gmapsDirUrl;

    // 2. Lien pré-rempli Google Agenda
    if (calLink) {
        const communes = [...new Set(selectedProps.map(p => p.communeLabel || p.commune).filter(Boolean))];
        const titleCommune = communes.length <= 2 ? communes.join(" & ") : `${communes[0]} (+${communes.length - 1})`;
        const eventTitle = `Tournée Prospection — ${titleCommune} (${selectedProps.length} bien${selectedProps.length > 1 ? "s" : ""})`;

        const lines = [
            `🚗 ITINÉRAIRE GPS COMPLET (${selectedProps.length} étapes) :`,
            gmapsDirUrl,
            ``,
            `📋 LISTE DES BIENS À PROSPECTER :`,
            ``
        ];

        selectedProps.forEach((p, idx) => {
            const dpeAge = formatDpeAgeLabel(p.dpeAgeDays);
            const refLabel = p.ref ? `[Réf. ${p.ref}] ` : "";
            lines.push(`${idx + 1}. ${refLabel}${p.address}`);
            lines.push(`   • ${p.type || "Bien"} — ${p.surface || "?"} m² (${p.rooms || "?"} ch.) • Terrain : ${formatNumber(p.land)} m²`);
            lines.push(`   • Prix : ${formatCurrency(p.price)} | DPE ${p.dpe || "NC"} (${dpeAge})`);
            lines.push(`   • Agence : ${p.agence || p.sourceSheet || "NC"}`);
            if (p.agencyLink) lines.push(`   • Annonce : ${p.agencyLink}`);
            lines.push(``);
        });

        const details = lines.join("\n");
        const location = selectedProps[0].address;
        const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(eventTitle)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}`;
        calLink.href = gcalUrl;
    }
}

function formatCurrency(val) {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(val || 0);
}

function formatNumber(val) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(val || 0);
}

function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeAttr(str) {
    return String(str || "").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}
