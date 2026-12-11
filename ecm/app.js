/**
- OBSERVATOIRE IMMOBILIER & DVF (IMMO-MÈTRE + GRILLE + CARTE IGN + SÉLECTION À LA CARTE)
- Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const GOOGLE_SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec";
const GEOCODE_CACHE_KEY = "ecm_geocode_cache_v1";

const DVF_BASSIN_DATA = {
    years: ["2021", "2022", "2023", "2024", "2025", "2026"],
    median_sqm: { "2021": 1278, "2022": 1235, "2023": 1368, "2024": 1323, "2025": 1341, "2026": 1029 },
    volumes: { "2021": 262, "2022": 220, "2023": 183, "2024": 162, "2025": 149, "2026": 67 }
};

let propertiesData = [];
const brokenImageRefs = new Set();
const excludedRefs = new Set(); // Références décochées manuellement ou automatiquement (doublons)
const autoDuplicateRefs = new Set(); // Références détectées comme doublons multi-agences
const userOverriddenRefs = new Set(); // Références dont l'utilisateur a forcé l'inclusion manuellement

let leafletMap = null;
let markersLayer = null;
let geocodeCache = {};

let appState = {
    scopeMode: "direct", // "direct" (±20% budget & ±30% surface autour de la cible) ou "all"
    viewMode: "grid",
    minPrice: null,
    maxPrice: null,
    minSurface: null,
    maxSurface: null,
    minRooms: 0,
    dpeMax: "ALL",
    onlyWithPhoto: true,
    sortBy: "price-asc",
    selectedTargetRef: null,
    simulatedPrice: null
};

document.addEventListener("DOMContentLoaded", () => {
    loadGeocodeCache();
    createPhotoModal();
    initFilters();
    initImmometreControls();
    renderDvfTable();
    loadPropertiesFromSheets();

    const exportBtn = document.getElementById("btn-export-html");
    if (exportBtn) {
        exportBtn.addEventListener("click", exportSnapshotHtml);
    }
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

function normalizeCommune(str) {
    return String(str || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
}

function applyAutoDuplicateExclusions() {
    autoDuplicateRefs.clear();
    const validProps = propertiesData.filter(p => !/\bdoublon\b/i.test(p.desc || ""));

    for (let i = 0; i < validProps.length; i++) {
        const p1 = validProps[i];
        const land1 = Number(p1.land) || 0;
        const surf1 = Number(p1.surface) || 0;
        const comm1 = normalizeCommune(p1.commune);

        if (land1 < 600 || !comm1) continue;

        for (let j = i + 1; j < validProps.length; j++) {
            const p2 = validProps[j];
            const land2 = Number(p2.land) || 0;
            const surf2 = Number(p2.surface) || 0;
            const comm2 = normalizeCommune(p2.commune);

            if (comm1 === comm2 && land1 === land2 && Math.abs(surf1 - surf2) <= 10) {
                let duplicateToExclude = null;

                if (String(p1.ref) === String(appState.selectedTargetRef)) {
                    duplicateToExclude = p2;
                } else if (String(p2.ref) === String(appState.selectedTargetRef)) {
                    duplicateToExclude = p1;
                } else {
                    duplicateToExclude = (p1.price <= p2.price) ? p2 : p1;
                }

                const dupKey = String(duplicateToExclude.ref);
                autoDuplicateRefs.add(dupKey);

                if (!userOverriddenRefs.has(dupKey)) {
                    excludedRefs.add(dupKey);
                }
            }
        }
    }
}

async function loadPropertiesFromSheets() {
    const statusEl = document.getElementById("sync-status");
    if (statusEl) statusEl.textContent = "Synchronisation Google Sheets...";

    try {
        const response = await fetch(GOOGLE_SHEETS_API_URL);
        const data = await response.json();

        if (data && data.properties && data.properties.length > 0) {
            propertiesData = data.properties;
            
            const defaultTarget = propertiesData.find(p => p.ref === "2112309") || propertiesData[0];
            appState.selectedTargetRef = defaultTarget.ref;
            appState.simulatedPrice = defaultTarget.price;

            applyAutoDuplicateExclusions();
            populateTargetDropdown();
            updateScopeUI();
            renderAll();

            if (statusEl) statusEl.textContent = `Base connectée (${propertiesData.length} biens)`;
        } else {
            throw new Error("Format de données invalide");
        }
    } catch (err) {
        console.error("Erreur de connexion Sheets :", err);
        if (statusEl) statusEl.textContent = "Erreur connexion (Vérifier URL)";
    }
}

function initFilters() {
    const minInput = document.getElementById("min-price");
    const maxInput = document.getElementById("max-price");
    const minSurfInput = document.getElementById("min-surface");
    const maxSurfInput = document.getElementById("max-surface");
    const dpeSelect = document.getElementById("dpe-max");
    const roomButtons = document.querySelectorAll("#room-filters .seg-btn");
    const targetSelect = document.getElementById("target-select");
    const onlyPhotoCheckbox = document.getElementById("only-with-photo");
    const sortSelect = document.getElementById("sort-select");

    const btnScopeDirect = document.getElementById("btn-scope-direct");
    const btnScopeAll = document.getElementById("btn-scope-all");
    const btnSelectAll = document.getElementById("btn-select-all");
    const btnDeselectAll = document.getElementById("btn-deselect-all");

    if (btnScopeDirect) btnScopeDirect.addEventListener("click", () => switchScope("direct"));
    if (btnScopeAll) btnScopeAll.addEventListener("click", () => switchScope("all"));

    if (btnSelectAll) {
        btnSelectAll.addEventListener("click", () => {
            excludedRefs.forEach(ref => userOverriddenRefs.add(ref));
            excludedRefs.clear();
            renderAll();
        });
    }

    if (btnDeselectAll) {
        btnDeselectAll.addEventListener("click", () => {
            const visible = getCandidateProperties();
            visible.forEach(p => {
                if (p.ref !== appState.selectedTargetRef) {
                    excludedRefs.add(String(p.ref));
                }
            });
            renderAll();
        });
    }

    document.getElementById("btn-view-grid").addEventListener("click", () => switchView("grid"));
    document.getElementById("btn-view-map").addEventListener("click", () => switchView("map"));

    minInput.addEventListener("input", (e) => {
        appState.minPrice = e.target.value ? parseFloat(e.target.value) : null;
        updateBudgetLabel();
        renderAll();
    });

    maxInput.addEventListener("input", (e) => {
        appState.maxPrice = e.target.value ? parseFloat(e.target.value) : null;
        updateBudgetLabel();
        renderAll();
    });

    if (minSurfInput) {
        minSurfInput.addEventListener("input", (e) => {
            appState.minSurface = e.target.value ? parseFloat(e.target.value) : null;
            updateSurfaceLabel();
            renderAll();
        });
    }

    if (maxSurfInput) {
        maxSurfInput.addEventListener("input", (e) => {
            appState.maxSurface = e.target.value ? parseFloat(e.target.value) : null;
            updateSurfaceLabel();
            renderAll();
        });
    }

    dpeSelect.addEventListener("change", (e) => {
        appState.dpeMax = e.target.value;
        renderAll();
    });

    if (onlyPhotoCheckbox) {
        onlyPhotoCheckbox.addEventListener("change", (e) => {
            appState.onlyWithPhoto = e.target.checked;
            renderAll();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener("change", (e) => {
            appState.sortBy = e.target.value;
            if (appState.viewMode === "grid") renderProperties();
        });
    }

    roomButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            roomButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            appState.minRooms = parseInt(btn.dataset.rooms, 10);
            renderAll();
        });
    });

    targetSelect.addEventListener("change", (e) => {
        selectTargetProperty(e.target.value);
    });
}

window.togglePropertyInclusion = function(ref, event) {
    if (event) event.stopPropagation();
    const key = String(ref);
    if (key === String(appState.selectedTargetRef)) return;

    if (excludedRefs.has(key)) {
        excludedRefs.delete(key);
        userOverriddenRefs.add(key);
    } else {
        excludedRefs.add(key);
        userOverriddenRefs.delete(key);
    }
    renderAll();
};

function switchScope(mode) {
    appState.scopeMode = mode;
    updateScopeUI();
    renderAll();
}

function updateScopeUI() {
    const btnDirect = document.getElementById("btn-scope-direct");
    const btnAll = document.getElementById("btn-scope-all");
    const infoLabel = document.getElementById("scope-info-label");
    const rawTarget = propertiesData.find(p => p.ref === appState.selectedTargetRef);

    if (btnDirect && btnAll) {
        btnDirect.classList.toggle("active", appState.scopeMode === "direct");
        btnAll.classList.toggle("active", appState.scopeMode === "all");
    }

    if (infoLabel) {
        if (appState.scopeMode === "direct" && rawTarget) {
            const pMin = Math.round((rawTarget.price * 0.80) / 1000) * 1000;
            const pMax = Math.round((rawTarget.price * 1.20) / 1000) * 1000;
            const sMin = Math.round(rawTarget.surface * 0.70);
            const sMax = Math.round(rawTarget.surface * 1.30);
            infoLabel.textContent = `Cadrage actif : ${formatCurrency(pMin)} – ${formatCurrency(pMax)} • Surface ${sMin} – ${sMax} m²`;
        } else {
            infoLabel.textContent = "Vue élargie : toutes surfaces et tous budgets selon vos filtres";
        }
    }

    updateBudgetLabel();
    updateSurfaceLabel();
}

function initImmometreControls() {
    const slider = document.getElementById("immo-price-slider");
    const btnMinus = document.getElementById("btn-price-minus");
    const btnPlus = document.getElementById("btn-price-plus");
    const btnReset = document.getElementById("btn-reset-sim-price");

    if (slider) {
        slider.addEventListener("input", (e) => {
            appState.simulatedPrice = parseInt(e.target.value, 10);
            renderTargetBenchmark();
            if (appState.viewMode === "map") {
                renderMap(getCandidateProperties());
            } else {
                renderProperties(getCandidateProperties());
            }
        });
    }

    if (btnMinus) {
        btnMinus.addEventListener("click", () => {
            if (!slider) return;
            const minVal = parseInt(slider.min, 10);
            const current = appState.simulatedPrice || parseInt(slider.value, 10);
            appState.simulatedPrice = Math.max(minVal, current - 2000);
            renderAll();
        });
    }

    if (btnPlus) {
        btnPlus.addEventListener("click", () => {
            if (!slider) return;
            const maxVal = parseInt(slider.max, 10);
            const current = appState.simulatedPrice || parseInt(slider.value, 10);
            appState.simulatedPrice = Math.min(maxVal, current + 2000);
            renderAll();
        });
    }

    if (btnReset) {
        btnReset.addEventListener("click", () => {
            const target = propertiesData.find(p => p.ref === appState.selectedTargetRef);
            if (target) {
                appState.simulatedPrice = target.price;
                renderAll();
            }
        });
    }
}

function selectTargetProperty(ref) {
    appState.selectedTargetRef = ref;
    excludedRefs.delete(String(ref)); // Le bien analysé est toujours inclus
    applyAutoDuplicateExclusions();
    const target = propertiesData.find(p => p.ref === ref);
    appState.simulatedPrice = target ? target.price : null;
    const select = document.getElementById("target-select");
    if (select) select.value = ref;
    updateScopeUI();
    renderAll();
}

function getEffectiveTarget(rawTarget) {
    if (!rawTarget) return null;
    const activePrice = (appState.simulatedPrice !== null && appState.simulatedPrice > 0)
        ? appState.simulatedPrice
        : rawTarget.price;
    const activeSqmPrice = rawTarget.surface > 0
        ? Math.round(activePrice / rawTarget.surface)
        : rawTarget.sqmPrice;

    return {
        ...rawTarget,
        price: activePrice,
        sqmPrice: activeSqmPrice,
        originalPrice: rawTarget.price,
        isSimulated: activePrice !== rawTarget.price
    };
}

function switchView(mode) {
    appState.viewMode = mode;
    const gridContainer = document.getElementById("properties-grid");
    const mapContainer = document.getElementById("map-view-container");
    const btnGrid = document.getElementById("btn-view-grid");
    const btnMap = document.getElementById("btn-view-map");

    if (mode === "map") {
        gridContainer.style.display = "none";
        mapContainer.style.display = "flex";
        btnGrid.classList.remove("active");
        btnMap.classList.add("active");

        initLeafletMap();
        setTimeout(() => {
            if (leafletMap) leafletMap.invalidateSize();
            renderMap(getCandidateProperties());
        }, 80);
    } else {
        mapContainer.style.display = "none";
        gridContainer.style.display = "grid";
        btnMap.classList.remove("active");
        btnGrid.classList.add("active");
        renderProperties(getCandidateProperties());
    }
}

function initLeafletMap() {
    if (leafletMap) return;

    leafletMap = L.map("ecm-map").setView([45.529, 0.662], 11);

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

async function geocodeQuery(queryStr) {
    const key = queryStr.trim().toLowerCase();
    if (!key) return null;
    if (geocodeCache[key]) return geocodeCache[key];

    try {
        const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(queryStr)}&limit=1`);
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

function buildMarkerIcon(colorHex, isTarget = false, isApprox = false) {
    const size = isTarget ? 30 : 24;
    const half = size / 2;
    const opacity = isApprox ? "0.78" : "1";
    const borderStyle = isApprox ? "2px dashed #fff" : "3px solid #fff";
    const zBoost = isTarget ? "z-index: 900;" : "";

    return L.divIcon({
        className: "custom-pin-icon",
        html: `<div style="width:${size}px;height:${size}px;background-color:${colorHex};border:${borderStyle};opacity:${opacity};border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 8px rgba(0,0,0,0.38);${zBoost}"></div>`,
        iconSize: [size, size],
        iconAnchor: [half, size],
        popupAnchor: [0, -size]
    });
}

async function renderMap(candidateList) {
    if (!leafletMap || !markersLayer) return;

    markersLayer.clearLayers();
    const statusEl = document.getElementById("map-geocode-status");
    const rawTarget = propertiesData.find(p => p.ref === appState.selectedTargetRef);
    const target = getEffectiveTarget(rawTarget);

    const pool = (target && !candidateList.some(p => p.ref === target.ref))
        ? [target, ...candidateList.map(p => p.ref === target.ref ? target : p)]
        : candidateList.map(p => (target && p.ref === target.ref) ? target : p);

    if (pool.length === 0) {
        if (statusEl) statusEl.textContent = "Aucun bien à afficher sur cette sélection";
        return;
    }

    if (statusEl) statusEl.textContent = `Localisation de ${pool.length} bien(s)...`;

    const bounds = [];
    const approxCounts = {};
    let plotted = 0;

    for (const p of pool) {
        const hasExactAddress = Boolean(p.address && String(p.address).trim());
        const query = hasExactAddress
            ? String(p.address).trim()
            : `${p.cp || "24300"} ${p.commune || ""}`.trim();

        const baseCoords = await geocodeQuery(query);
        if (!baseCoords) continue;

        let lat = baseCoords.lat;
        let lon = baseCoords.lon;

        if (!hasExactAddress) {
            const cKey = query.toLowerCase();
            const idx = approxCounts[cKey] || 0;
            approxCounts[cKey] = idx + 1;
            if (idx > 0) {
                const angle = idx * 1.15;
                const radius = 0.0014 + (idx * 0.0003);
                lat += Math.cos(angle) * radius;
                lon += Math.sin(angle) * radius;
            }
        }

        plotted++;
        bounds.push([lat, lon]);

        const isTarget = p.ref === appState.selectedTargetRef;
        const isExcluded = !isTarget && excludedRefs.has(String(p.ref));
        let pinColor = "#059669";
        if (!hasExactAddress || isExcluded) {
            pinColor = "#64748b";
        } else if (target && p.sqmPrice <= target.sqmPrice) {
            pinColor = "#d97706";
        }
        if (isTarget) {
            pinColor = "#1d4ed8";
        }

        const marker = L.marker([lat, lon], {
            icon: buildMarkerIcon(pinColor, isTarget, !hasExactAddress || isExcluded),
            zIndexOffset: isTarget ? 1000 : 0
        });

        const imgUrl = p.image ? p.image.split("|")[0].trim() : "";
        const imgTag = imgUrl && !brokenImageRefs.has(p.ref)
            ? `<img src="${imgUrl}" alt="" class="map-popup-img" onclick="openPhotoZoom('${escapeAttr(imgUrl)}')" style="cursor:zoom-in;">`
            : "";

        const locationBadge = hasExactAddress
            ? `<div class="map-popup-addr">📍 ${escapeHtml(p.address)}</div>`
            : `<div class="map-popup-addr approx">📌 ${escapeHtml(p.commune)} (adresse non précisée)</div>`;

        const includeToggleBtn = !isTarget
            ? `<button type="button" class="popup-btn popup-btn-target ${!isExcluded ? "active" : ""}" onclick="togglePropertyInclusion('${escapeAttr(p.ref)}')">
                 ${!isExcluded ? "✅ Retenu" : "⬜ Écarté"}
               </button>`
            : "";

        marker.bindPopup(`
            <div class="map-popup-card">
                ${imgTag}
                <div class="map-popup-body">
                    <div class="map-popup-header">
                        <span class="map-popup-ref">${isTarget ? "🎯 " : ""}Réf. ${escapeHtml(p.ref)}</span>
                        <span class="map-popup-price">${formatCurrency(p.price)}</span>
                    </div>
                    <div class="map-popup-title">${escapeHtml(p.type)} — ${formatNumber(p.sqmPrice)} €/m²</div>
                    ${locationBadge}
                    <div class="map-popup-specs">📐 ${p.surface} m² (${p.rooms} ch.) • 🌳 ${formatNumber(p.land)} m² • DPE ${escapeHtml(p.dpe)}</div>
                    <div class="map-popup-actions">
                        ${includeToggleBtn}
                        <button type="button" class="popup-btn popup-btn-target ${isTarget ? "active" : ""}" onclick="selectTargetFromMap('${escapeAttr(p.ref)}')">
                            ${isTarget ? "🎯 Cible" : "🎯 Analyser"}
                        </button>
                        ${p.agencyLink ? `<a href="${p.agencyLink}" target="_blank" rel="noopener noreferrer" class="popup-btn popup-btn-link">🌐 ↗</a>` : ""}
                    </div>
                </div>
            </div>
        `);

        marker.addTo(markersLayer);
        if (isTarget) marker.openPopup();
    }

    if (bounds.length > 0) {
        leafletMap.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
    }
    if (statusEl) statusEl.textContent = `${plotted} bien(s) affiché(s) sur la carte`;
}

window.selectTargetFromMap = function(ref) {
    selectTargetProperty(ref);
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
    if (appState.onlyWithPhoto && ref !== appState.selectedTargetRef) {
        renderAll();
    } else {
        imgEl.style.display = "none";
        if (imgEl.nextElementSibling) {
            imgEl.nextElementSibling.style.display = "flex";
        }
    }
};

function updateBudgetLabel() {
    const lbl = document.getElementById("budget-val");
    if (!lbl) return;

    if (appState.minPrice === null && appState.maxPrice === null) {
        lbl.textContent = appState.scopeMode === "direct" ? "Auto (± 20 %)" : "0 € – Max";
        return;
    }

    const minStr = appState.minPrice ? formatCurrency(appState.minPrice) : "0 €";
    const maxStr = appState.maxPrice ? formatCurrency(appState.maxPrice) : "Sans max";
    lbl.textContent = `${minStr} – ${maxStr}`;
}

function updateSurfaceLabel() {
    const lbl = document.getElementById("surface-val");
    if (!lbl) return;

    if (appState.minSurface === null && appState.maxSurface === null) {
        lbl.textContent = appState.scopeMode === "direct" ? "Auto (± 30 %)" : "Toutes";
        return;
    }

    const minStr = appState.minSurface ? `${formatNumber(appState.minSurface)} m²` : "0 m²";
    const maxStr = appState.maxSurface ? `${formatNumber(appState.maxSurface)} m²` : "Sans max";
    lbl.textContent = `${minStr} – ${maxStr}`;
}

function populateTargetDropdown() {
    const select = document.getElementById("target-select");
    select.innerHTML = "";

    propertiesData.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.ref;
        opt.textContent = `Réf. ${p.ref} — ${p.type} à ${p.commune} (${formatCurrency(p.price)})`;
        if (p.ref === appState.selectedTargetRef) {
            opt.selected = true;
        }
        select.appendChild(opt);
    });
}

function getTargetDuplicateRefs() {
    const target = propertiesData.find(p => p.ref === appState.selectedTargetRef);
    if (!target || !target.desc) return new Set();

    const refs = new Set();
    const match = target.desc.match(/m[êe]me bien que[^)]*?([A-Z0-9-]{3,})/gi);
    if (match) {
        match.forEach(segment => {
            const tokens = segment.match(/\b[A-Z0-9-]{3,}\b/gi) || [];
            tokens.forEach(tok => {
                if (!/^(m[êe]me|bien|que|r[ée]f|brun|salat|iad|human|efficity|anb|chez)$/i.test(tok)) {
                    refs.add(tok.toLowerCase());
                }
            });
        });
    }
    return refs;
}

function isNonResidential(prop) {
    const t = (prop.type || "").toLowerCase();
    return t.includes("commercial") || t.includes("tertiaire") || t.includes("terrain") || t.includes("immeuble");
}

// Tous les biens passant les filtres (y compris ceux décochés manuellement ou automatiquement, pour affichage grisé)
function getCandidateProperties() {
    const dpeRank = { "A": 1, "B": 2, "C": 3, "D": 4, "E": 5, "F": 6, "G": 7 };
    const duplicateRefsOfTarget = getTargetDuplicateRefs();
    const rawTarget = propertiesData.find(p => p.ref === appState.selectedTargetRef);
    const targetIsResidential = rawTarget ? !isNonResidential(rawTarget) : true;

    const hasManualPrice = appState.minPrice !== null || appState.maxPrice !== null;
    const hasManualSurface = appState.minSurface !== null || appState.maxSurface !== null;

    const filtered = propertiesData.filter(item => {
        const isTarget = item.ref === appState.selectedTargetRef;

        if (!isTarget) {
            if (/\bdoublon\b/i.test(item.desc || "")) return false;
            if (duplicateRefsOfTarget.has(String(item.ref).toLowerCase())) return false;
        }

        if (appState.onlyWithPhoto && !isTarget && !hasValidPhoto(item)) return false;

        // Cadrage automatique "Comparables directs" (uniquement si aucun filtre manuel correspondant n'est saisi)
        if (appState.scopeMode === "direct" && rawTarget && !isTarget) {
            if (targetIsResidential && isNonResidential(item)) return false;

            if (!hasManualPrice) {
                const autoMinPrice = rawTarget.price * 0.80;
                const autoMaxPrice = rawTarget.price * 1.20;
                if (item.price < autoMinPrice || item.price > autoMaxPrice) return false;
            }

            if (!hasManualSurface && rawTarget.surface > 0 && item.surface > 0) {
                const autoMinSurf = rawTarget.surface * 0.70;
                const autoMaxSurf = rawTarget.surface * 1.30;
                if (item.surface < autoMinSurf || item.surface > autoMaxSurf) return false;
            }
        }

        // Filtres manuels (Budget, Surface, Chambres, DPE)
        if (!isTarget) {
            if (appState.minPrice !== null && item.price < appState.minPrice) return false;
            if (appState.maxPrice !== null && item.price > appState.maxPrice) return false;
            if (appState.minSurface !== null && item.surface < appState.minSurface) return false;
            if (appState.maxSurface !== null && item.surface > appState.maxSurface) return false;
            if (item.rooms < appState.minRooms) return false;

            if (appState.dpeMax !== "ALL") {
                const maxRank = dpeRank[appState.dpeMax] || 99;
                const itemRank = dpeRank[(item.dpe || "").charAt(0)] || 99;
                if (itemRank > maxRank) return false;
            }
        }

        return true;
    });

    return filtered.sort((a, b) => {
        // Les biens décochés sont placés en bas de liste
        const exclA = (a.ref !== appState.selectedTargetRef && excludedRefs.has(String(a.ref))) ? 1 : 0;
        const exclB = (b.ref !== appState.selectedTargetRef && excludedRefs.has(String(b.ref))) ? 1 : 0;
        if (exclA !== exclB) return exclA - exclB;

        const priceA = (a.ref === appState.selectedTargetRef && appState.simulatedPrice) ? appState.simulatedPrice : a.price;
        const priceB = (b.ref === appState.selectedTargetRef && appState.simulatedPrice) ? appState.simulatedPrice : b.price;
        const sqmA = (a.ref === appState.selectedTargetRef && appState.simulatedPrice && a.surface) ? Math.round(appState.simulatedPrice / a.surface) : a.sqmPrice;
        const sqmB = (b.ref === appState.selectedTargetRef && appState.simulatedPrice && b.surface) ? Math.round(appState.simulatedPrice / b.surface) : b.sqmPrice;

        switch (appState.sortBy) {
            case "sqm-asc":
                return sqmA - sqmB;
            case "sqm-desc":
                return sqmB - sqmA;
            case "surface-desc":
                return b.surface - a.surface;
            case "price-asc":
            default:
                return priceA - priceB;
        }
    });
}

// Uniquement les biens retenus (cochés) pour les calculs KPI, synthèse et Immo-Mètre
function getActiveRetainedProperties(candidateList = null) {
    const candidates = candidateList || getCandidateProperties();
    return candidates.filter(p => p.ref === appState.selectedTargetRef || !excludedRefs.has(String(p.ref)));
}

function renderAll() {
    const candidates = getCandidateProperties();
    const retained = getActiveRetainedProperties(candidates);

    renderKpis(retained, candidates.length);
    renderTargetBenchmark(retained);
    if (appState.viewMode === "map") {
        renderMap(candidates);
    } else {
        renderProperties(candidates);
    }
}

function renderKpis(retained, totalCandidates) {
    const count = retained.length;
    const avgPrice = count > 0 ? Math.round(retained.reduce((s, p) => s + p.price, 0) / count) : 0;
    const avgSqm = count > 0 ? Math.round(retained.reduce((s, p) => s + p.sqmPrice, 0) / count) : 0;

    document.getElementById("kpi-count").textContent = count;
    document.getElementById("kpi-avg-price").textContent = formatCurrency(avgPrice);
    document.getElementById("kpi-avg-sqm").textContent = `${formatNumber(avgSqm)} €/m²`;

    const counterEl = document.getElementById("list-counter");
    if (counterEl) {
        counterEl.textContent = totalCandidates > count
            ? `${count} retenu(s) / ${totalCandidates} affiché(s)`
            : `${count} bien(s) retenu(s)`;
    }
}

function renderImmometre(target, pool) {
    const slider = document.getElementById("immo-price-slider");
    const minBoundEl = document.getElementById("immo-min-bound");
    const maxBoundEl = document.getElementById("immo-max-bound");
    const baseLabelEl = document.getElementById("immo-base-price-label");
    const resetBtn = document.getElementById("btn-reset-sim-price");
    const needleEl = document.getElementById("immo-needle");
    const rankBadgeEl = document.getElementById("immo-rank-badge");

    const simPriceEl = document.getElementById("immo-sim-price");
    const simSqmEl = document.getElementById("immo-sim-sqm");
    const cheaperCountEl = document.getElementById("immo-cheaper-count");
    const pricierCountEl = document.getElementById("immo-pricier-count");

    const competitors = pool.filter(p => p.ref !== target.ref);

    const compSqms = competitors.map(c => c.sqmPrice).filter(v => v > 0);
    const minCompSqm = compSqms.length > 0 ? Math.min(...compSqms) : Math.round(target.sqmPrice * 0.70);
    const maxCompSqm = compSqms.length > 0 ? Math.max(...compSqms) : Math.round(target.sqmPrice * 1.15);

    const priceForMinSqm = (target.surface > 0 && compSqms.length > 0)
        ? Math.floor((minCompSqm * target.surface - 5000) / 5000) * 5000
        : Math.floor((target.originalPrice * 0.70) / 5000) * 5000;

    const priceForMaxSqm = (target.surface > 0 && compSqms.length > 0)
        ? Math.ceil((Math.max(maxCompSqm * target.surface, target.originalPrice * 1.10) + 5000) / 5000) * 5000
        : Math.ceil((target.originalPrice * 1.15) / 5000) * 5000;

    const sliderMin = Math.max(25000, Math.min(priceForMinSqm, Math.floor((target.originalPrice * 0.85) / 5000) * 5000));
    const sliderMax = Math.max(sliderMin + 20000, priceForMaxSqm);

    const clampedPrice = Math.min(sliderMax, Math.max(sliderMin, target.price));

    if (slider) {
        slider.min = sliderMin;
        slider.max = sliderMax;
        slider.value = clampedPrice;
    }

    if (minBoundEl) minBoundEl.textContent = `Min ${formatCurrency(sliderMin)}`;
    if (maxBoundEl) maxBoundEl.textContent = `Max ${formatCurrency(sliderMax)}`;

    if (baseLabelEl) {
        if (target.isSimulated) {
            const diff = target.price - target.originalPrice;
            const sign = diff > 0 ? "+" : "";
            baseLabelEl.innerHTML = `Prix réel affiché : <strong>${formatCurrency(target.originalPrice)}</strong> (simulation : <strong style="color:#1d4ed8;">${sign}${formatCurrency(diff)}</strong>)`;
        } else {
            baseLabelEl.innerHTML = `Prix réel affiché : <strong>${formatCurrency(target.originalPrice)}</strong> (glissez le curseur pour simuler)`;
        }
    }

    if (resetBtn) {
        resetBtn.style.display = target.isSimulated ? "inline-flex" : "none";
    }

    const cheaperSqmCount = competitors.filter(c => c.sqmPrice < target.sqmPrice).length;
    const pricierSqmCount = competitors.filter(c => c.sqmPrice >= target.sqmPrice).length;

    const sliderRatio = (sliderMax > sliderMin) ? ((clampedPrice - sliderMin) / (sliderMax - sliderMin)) : 0.5;
    const angleDeg = -85 + (sliderRatio * 170);
    if (needleEl) {
        needleEl.setAttribute("transform", `rotate(${angleDeg.toFixed(1)}, 130, 125)`);
    }

    const totalPool = pool.length;
    const rankSqm = cheaperSqmCount + 1;
    if (rankBadgeEl) {
        const sqmRankLabel = rankSqm === 1 ? "1er" : `${rankSqm}e`;
        rankBadgeEl.innerHTML = `Position prix/m² : <strong>${sqmRankLabel} / ${totalPool}</strong> <span style="color:#64748b;font-weight:600;">(${formatNumber(target.sqmPrice)} €/m²)</span>`;
    }

    if (simPriceEl) simPriceEl.textContent = formatNumber(target.price);
    if (simSqmEl) simSqmEl.textContent = `${formatNumber(target.sqmPrice)} €/m²`;
    if (cheaperCountEl) cheaperCountEl.textContent = cheaperSqmCount;
    if (pricierCountEl) pricierCountEl.textContent = pricierSqmCount;
}

function renderTargetBenchmark(retainedList = null) {
    const retained = retainedList || getActiveRetainedProperties();
    const rawTarget = propertiesData.find(p => p.ref === appState.selectedTargetRef);
    const target = getEffectiveTarget(rawTarget);

    if (!target) return;

    const pool = retained.some(p => p.ref === target.ref)
        ? retained.map(p => p.ref === target.ref ? target : p)
        : [target, ...retained];

    document.getElementById("target-commune").textContent = target.commune;
    document.getElementById("target-surface").textContent = `${target.surface} m² (${target.rooms} ch.)`;
    const priceLbl = document.getElementById("target-price-lbl");
    if (priceLbl) priceLbl.textContent = target.isSimulated ? "Prix FAI (Simulé)" : "Prix FAI";
    document.getElementById("target-price").textContent = formatCurrency(target.price);
    document.getElementById("target-sqm").textContent = `${formatNumber(target.sqmPrice)} €/m²`;

    const vsMarketBadge = document.getElementById("target-vs-market");
    if (pool.length > 0) {
        const avgFilteredSqm = pool.reduce((s, p) => s + p.sqmPrice, 0) / pool.length;
        const diffEuro = Math.round(target.sqmPrice - avgFilteredSqm);
        const diffPct = Math.round(((target.sqmPrice - avgFilteredSqm) / avgFilteredSqm) * 100);

        const sign = diffEuro >= 0 ? "+" : "";
        vsMarketBadge.textContent = `${sign}${formatNumber(diffEuro)} €/m² (${sign}${diffPct}%)`;

        if (diffPct > 15) {
            vsMarketBadge.style.backgroundColor = "var(--color-warning-light)";
            vsMarketBadge.style.color = "var(--color-warning)";
        } else if (diffPct < -5) {
            vsMarketBadge.style.backgroundColor = "var(--color-success-light)";
            vsMarketBadge.style.color = "var(--color-success)";
        } else {
            vsMarketBadge.style.backgroundColor = "var(--color-primary-light)";
            vsMarketBadge.style.color = "var(--color-primary)";
        }
    } else {
        vsMarketBadge.textContent = "Aucun comparatif";
        vsMarketBadge.style.backgroundColor = "var(--border-subtle)";
        vsMarketBadge.style.color = "var(--text-muted)";
    }

    updateDvfGaps(target.sqmPrice);
    renderCompetitiveSummary(target, pool);
    renderImmometre(target, pool);
}

function renderCompetitiveSummary(target, pool) {
    const container = document.getElementById("competitive-summary");
    if (!container) return;

    const competitors = pool.filter(p => p.ref !== target.ref);

    if (competitors.length === 0) {
        container.innerHTML = `
            <div class="summary-empty">
                Aucun bien concurrent retenu dans la sélection actuelle. Cochez une ou plusieurs cartes ci-dessous (ou cliquez sur <strong>« ✅ Tout cocher »</strong>) pour lancer la comparaison.
            </div>
        `;
        return;
    }

    const total = pool.length;
    const compCount = competitors.length;

    const priceAsc = [...pool].sort((a, b) => a.price - b.price);
    const rankPrice = priceAsc.findIndex(p => p.ref === target.ref) + 1;

    const sqmAsc = [...pool].sort((a, b) => a.sqmPrice - b.sqmPrice);
    const rankSqm = sqmAsc.findIndex(p => p.ref === target.ref) + 1;

    const surfDesc = [...pool].sort((a, b) => b.surface - a.surface);
    const rankSurface = surfDesc.findIndex(p => p.ref === target.ref) + 1;

    const landDesc = [...pool].sort((a, b) => (b.land || 0) - (a.land || 0));
    const rankLand = landDesc.findIndex(p => p.ref === target.ref) + 1;

    const formatRank = (r) => (r === 1 ? "1er" : `${r}e`);

    const dpeOrder = { "A": 1, "B": 2, "C": 3, "D": 4, "E": 5, "F": 6, "G": 7 };
    const targetDpeScore = dpeOrder[(target.dpe || "G").charAt(0)] || 7;

    const biggerSurface = competitors.filter(c => c.surface > target.surface);
    const maxSurfaceComp = [...competitors].sort((a, b) => b.surface - a.surface)[0];

    const moreRooms = competitors.filter(c => c.rooms > target.rooms);
    const maxRoomsComp = [...competitors].sort((a, b) => b.rooms - a.rooms)[0];

    const biggerLand = competitors.filter(c => (c.land || 0) > (target.land || 0));
    const maxLandComp = [...competitors].sort((a, b) => (b.land || 0) - (a.land || 0))[0];

    const betterDpe = competitors.filter(c => {
        const score = dpeOrder[(c.dpe || "G").charAt(0)] || 7;
        return score < targetDpeScore;
    });

    const featureMatchers = [
        { label: "piscine", regex: /\bpiscine\b/i },
        { label: "dépendance / grange / hangar", regex: /\b(d[ée]pendance|grange|hangar|atelier)\b/i },
        { label: "gîte / studio / 2e logement", regex: /\b(g[îi]te|studio|2\s*maisons|logement|locatif)\b/i },
        { label: "plain-pied", regex: /\bplain[\s-]pied\b/i }
    ];

    const targetDesc = `${target.type || ""} ${target.desc || ""}`;
    const detectedExtras = [];

    featureMatchers.forEach(fm => {
        const targetHasIt = fm.regex.test(targetDesc);
        const matchingComps = competitors.filter(c => fm.regex.test(`${c.type || ""} ${c.desc || ""}`));
        if (matchingComps.length > 0 && !targetHasIt) {
            detectedExtras.push(`<strong>${matchingComps.length}</strong> maison(s) avec <em>${fm.label}</em>`);
        }
    });

    const advantageBullets = [];

    if (biggerSurface.length > 0) {
        advantageBullets.push(
            `<strong>Surface habitable :</strong> <strong>${biggerSurface.length} comparable(s) retenu(s) sur ${compCount}</strong> offrent plus de surface habitable (jusqu'à <strong>${maxSurfaceComp.surface} m²</strong> à ${maxSurfaceComp.commune} pour ${formatCurrency(maxSurfaceComp.price)}).`
        );
    } else {
        advantageBullets.push(
            `<strong>Surface habitable :</strong> Votre bien offre la <strong>plus grande surface habitable</strong> de la sélection retenue (${target.surface} m²).`
        );
    }

    if (moreRooms.length > 0) {
        advantageBullets.push(
            `<strong>Capacité d'accueil :</strong> <strong>${moreRooms.length} comparable(s)</strong> proposent davantage de chambres (jusqu'à <strong>${maxRoomsComp.rooms} ch.</strong> contre ${target.rooms} ch.).`
        );
    }

    if (biggerLand.length > 0) {
        advantageBullets.push(
            `<strong>Terrain extérieur :</strong> <strong>${biggerLand.length} comparable(s)</strong> disposent d'un terrain plus vaste (jusqu'à <strong>${formatNumber(maxLandComp.land)} m²</strong> à ${maxLandComp.commune}).`
        );
    }

    if (betterDpe.length > 0) {
        const bestDpeLetter = betterDpe.map(c => c.dpe.charAt(0)).sort()[0];
        advantageBullets.push(
            `<strong>Performance énergétique :</strong> <strong>${betterDpe.length} comparable(s)</strong> affichent une meilleure étiquette DPE (classe ${bestDpeLetter} ou mieux contre DPE ${target.dpe}).`
        );
    }

    if (detectedExtras.length > 0) {
        advantageBullets.push(
            `<strong>Prestations proposées par les biens comparables :</strong> ${detectedExtras.join(" • ")}.`
        );
    }

    const bulletsHtml = advantageBullets.map(item => `<li>${item}</li>`).join("");

    const residentialCompetitors = competitors.filter(c => !isNonResidential(c));
    const poolForTop3 = residentialCompetitors.length > 0 ? residentialCompetitors : competitors;

    const scoredCompetitors = poolForTop3.map(c => {
        const priceDiff = c.price - target.price;
        const surfDiff = c.surface - target.surface;
        const landDiff = (c.land || 0) - (target.land || 0);
        const valueScore = (target.sqmPrice - c.sqmPrice) + (surfDiff * 6) + (landDiff * 0.015) - (Math.max(0, priceDiff) * 0.01);
        return { prop: c, priceDiff, surfDiff, landDiff, valueScore };
    }).sort((a, b) => b.valueScore - a.valueScore).slice(0, 3);

    const threatsMarkup = scoredCompetitors.map(item => {
        const c = item.prop;
        const priceDeltaStr = item.priceDiff === 0
            ? "même prix"
            : (item.priceDiff > 0 ? `+${formatCurrency(item.priceDiff)}` : `${formatCurrency(item.priceDiff)}`);
        const surfDeltaStr = item.surfDiff > 0 ? `+${item.surfDiff} m² hab.` : `${c.surface} m² hab.`;
        const landDeltaStr = item.landDiff > 500 ? `+${formatNumber(item.landDiff)} m² terrain` : `${formatNumber(c.land || 0)} m² terrain`;

        return `
            <div class="threat-card" onclick="selectPropertyFromSummary('${c.ref}')" title="Cliquer pour analyser ce bien">
                <div class="threat-header">
                    <span class="threat-ref">Réf. ${c.ref} — ${c.commune}</span>
                    <span class="threat-price">${formatCurrency(c.price)} <small>(${priceDeltaStr})</small></span>
                </div>
                <div class="threat-title">${c.type} — ${formatNumber(c.sqmPrice)} €/m² • DPE ${c.dpe}</div>
                <div class="threat-gains">
                    <span class="gain-pill">${surfDeltaStr}</span>
                    <span class="gain-pill">${c.rooms} ch.</span>
                    <span class="gain-pill">${landDeltaStr}</span>
                </div>
            </div>
        `;
    }).join("");

    const compLabel = compCount > 1 ? `${compCount} biens retenus` : `1 bien retenu`;
    let positioningAlert = "";
    if (rankSqm === total && total > 1) {
        positioningAlert = `Face aux <strong>${compLabel}</strong> dans cette sélection, votre bien se classe <strong>${formatRank(rankSqm)} / ${total}</strong> sur le prix au m² (<strong>le plus élevé</strong>).`;
    } else if (rankSqm > Math.ceil(total / 2)) {
        positioningAlert = `Face aux <strong>${compLabel}</strong> dans cette sélection, votre bien se classe <strong>${formatRank(rankSqm)} / ${total}</strong> sur le prix au m² (moitié haute du marché).`;
    } else {
        positioningAlert = `Face aux <strong>${compLabel}</strong> dans cette sélection, votre bien se classe <strong>${formatRank(rankSqm)} / ${total}</strong> sur le prix au m² (positionnement compétitif).`;
    }

    const topColTitle = scoredCompetitors.length > 1
        ? `🎯 Les ${scoredCompetitors.length} biens retenus qui captent vos acquéreurs`
        : `🎯 Le bien retenu qui capte vos acquéreurs`;

    container.innerHTML = `
        <div class="summary-header">
            <span class="summary-badge">Synthèse Concurrence Retenue ${target.isSimulated ? "(Simulation à " + formatCurrency(target.price) + ")" : "(Votre bien inclus dans le classement)"}</span>
            <p class="summary-headline">${positioningAlert}</p>
        </div>

        <div class="rank-pills-row">
            <div class="rank-box">
                <span class="rank-lbl">Classement Prix FAI</span>
                <span class="rank-val">${formatRank(rankPrice)} <small>/ ${total}</small></span>
                <span class="rank-hint">${rankPrice === 1 ? "Ticket d'entrée le plus bas" : "Du moins cher au plus cher"}</span>
            </div>
            <div class="rank-box ${rankSqm >= total - 1 ? "rank-alert" : ""}">
                <span class="rank-lbl">Classement Prix / m²</span>
                <span class="rank-val">${formatRank(rankSqm)} <small>/ ${total}</small></span>
                <span class="rank-hint">${rankSqm === total ? "Le plus cher au m²" : "Du moins cher au plus cher/m²"}</span>
            </div>
            <div class="rank-box">
                <span class="rank-lbl">Classement Surface Hab.</span>
                <span class="rank-val">${formatRank(rankSurface)} <small>/ ${total}</small></span>
                <span class="rank-hint">${rankSurface === total ? "La plus petite surface" : "De la plus grande à la plus petite"}</span>
            </div>
            <div class="rank-box">
                <span class="rank-lbl">Classement Terrain</span>
                <span class="rank-val">${formatRank(rankLand)} <small>/ ${total}</small></span>
                <span class="rank-hint">Du plus grand au plus petit terrain</span>
            </div>
        </div>

        <div class="summary-columns">
            <div class="summary-col">
                <h4>⚖️ Ce que vos concurrents retenus offrent en plus</h4>
                <ul class="advantages-list">
                    ${bulletsHtml}
                </ul>
            </div>
            <div class="summary-col">
                <h4>${topColTitle}</h4>
                <div class="threats-list">
                    ${threatsMarkup}
                </div>
            </div>
        </div>
    `;
}

window.selectPropertyFromSummary = function(ref) {
    selectTargetProperty(ref);
    if (appState.viewMode === "grid") {
        const card = document.getElementById(`card-prop-${ref}`);
        if (card) {
            card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }
};

function renderDvfTable() {
    DVF_BASSIN_DATA.years.forEach(year => {
        const medEl = document.getElementById(`dvf-median-${year}`);
        if (medEl) medEl.textContent = `${formatNumber(DVF_BASSIN_DATA.median_sqm[year])} €`;

        const volEl = document.getElementById(`dvf-vol-${year}`);
        if (volEl) volEl.textContent = formatNumber(DVF_BASSIN_DATA.volumes[year]);
    });

    if (appState.selectedTargetRef) {
        const target = getEffectiveTarget(propertiesData.find(p => p.ref === appState.selectedTargetRef));
        if (target) updateDvfGaps(target.sqmPrice);
    }
}

function updateDvfGaps(targetSqmPrice) {
    DVF_BASSIN_DATA.years.forEach(year => {
        const gapEl = document.getElementById(`dvf-gap-${year}`);
        if (!gapEl) return;

        const medianYear = DVF_BASSIN_DATA.median_sqm[year];
        const gapPct = ((targetSqmPrice - medianYear) / medianYear) * 100;
        const sign = gapPct >= 0 ? "+" : "";

        gapEl.textContent = `${sign}${gapPct.toFixed(1)}%`;
        gapEl.style.color = gapPct > 20 ? "#b91c1c" : (gapPct < -5 ? "#047857" : "#1d4ed8");
    });
}

function renderProperties(candidateList = null) {
    const list = candidateList || getCandidateProperties();
    const grid = document.getElementById("properties-grid");
    grid.innerHTML = "";

    if (list.length === 0) {
        grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: var(--text-muted); font-weight: 600;">
            Aucun bien ne correspond aux critères sélectionnés.
        </div>`;
        return;
    }

    list.forEach(rawProp => {
        const isTarget = rawProp.ref === appState.selectedTargetRef;
        const isExcluded = !isTarget && excludedRefs.has(String(rawProp.ref));
        const isAutoDup = !isTarget && autoDuplicateRefs.has(String(rawProp.ref));
        const prop = isTarget ? getEffectiveTarget(rawProp) : rawProp;

        const card = document.createElement("div");
        card.className = `property-card ${isTarget ? "is-target" : ""} ${isExcluded ? "is-excluded" : ""}`;
        card.id = `card-prop-${prop.ref}`;

        const firstImageUrl = prop.image ? prop.image.split("|")[0].trim() : "";

        const mediaMarkup = firstImageUrl && !brokenImageRefs.has(prop.ref)
            ? `<div class="card-media">
                 <img src="${firstImageUrl}" alt="${prop.type} à ${prop.commune}" loading="lazy"
                      onerror="handleImageError(this, '${prop.ref}')">
                 <div class="card-media-placeholder" style="display: none;">
                     <span>🏠 Aperçu photo indisponible</span>
                 </div>
                 <span class="dpe-badge dpe-${prop.dpe.charAt(0)} card-dpe-overlay">DPE ${prop.dpe}</span>
               </div>`
            : `<div class="card-media">
                 <div class="card-media-placeholder">
                     <span>🏠 Aperçu photo à venir</span>
                 </div>
                 <span class="dpe-badge dpe-${prop.dpe.charAt(0)} card-dpe-overlay">DPE ${prop.dpe}</span>
               </div>`;

        const refMarkup = `<span class="ref-badge">Réf. ${escapeHtml(prop.ref)}</span>`;

        const agencyMarkup = prop.agencyLink 
            ? `<a href="${prop.agencyLink}" target="_blank" rel="noopener noreferrer" class="agency-link-btn" title="Voir l'annonce sur le site de l'agence" onclick="event.stopPropagation()">🌐 Annonce agence ↗</a>`
            : "";

        const dupBadgeMarkup = isAutoDup
            ? `<span class="ref-badge" style="background:#fef3c7;color:#92400e;border:1px solid #f59e0b;" title="Même commune et même surface de terrain qu'une autre annonce moins chère">⚠️ Doublon multi-agence</span>`
            : "";

        const targetBadgeMarkup = isTarget 
            ? `<span class="target-indicator-badge">${prop.isSimulated ? "🎯 Bien analysé (Simulé)" : "🎯 Bien analysé"}</span>` 
            : "";

        const selectCheckboxMarkup = !isTarget
            ? `<label class="card-select-pill ${isExcluded ? "excluded" : ""}" onclick="event.stopPropagation()" title="Cocher pour inclure ce bien dans l'étude comparative">
                 <input type="checkbox" ${!isExcluded ? "checked" : ""} onchange="togglePropertyInclusion('${escapeAttr(prop.ref)}', event)">
                 <span>${!isExcluded ? "Retenu" : "Écarté"}</span>
               </label>`
            : "";

        card.innerHTML = `
            ${targetBadgeMarkup}
            ${selectCheckboxMarkup}
            ${mediaMarkup}
            <div class="card-body">
                <div class="card-top">
                    <div style="display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap;">
                        ${refMarkup}
                        ${agencyMarkup}
                        ${dupBadgeMarkup}
                    </div>
                </div>
                <div>
                    <h3 class="card-title">${prop.type}</h3>
                    <p class="card-location">📍 ${prop.commune}</p>
                </div>
                <p style="font-size: 0.8rem; color: var(--text-secondary); line-height: 1.4;">${prop.desc}</p>
                <div class="card-specs">
                    <span>📐 ${prop.surface} m²</span>
                    <span>🛏️ ${prop.rooms} ch.</span>
                    <span>🌳 ${formatNumber(prop.land)} m² terrain</span>
                </div>
                <div class="card-price-row">
                    <span class="card-price">${formatCurrency(prop.price)}</span>
                    <span class="card-sqm">${formatNumber(prop.sqmPrice)} €/m²</span>
                </div>
            </div>
        `;

        card.addEventListener("click", () => {
            selectTargetProperty(prop.ref);
        });

        grid.appendChild(card);
    });
}

function formatCurrency(val) {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(val);
}

function formatNumber(val) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(val);
}

function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeAttr(str) {
    return String(str || "").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}

/**
- EXPORT AUTONOME EN FICHIER HTML STATIQUE (NE CONSERVE QUE LES BIENS RETENUS)
 */
async function exportSnapshotHtml() {
    if (appState.viewMode !== "grid") {
        switchView("grid");
    }

    const rawTarget = propertiesData.find(p => p.ref === appState.selectedTargetRef);
    const target = getEffectiveTarget(rawTarget);
    const communeSlug = (target ? target.commune : "Secteur-Nontron")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");

    let inlineCss = "";
    try {
        const cssResp = await fetch("style.css");
        if (cssResp.ok) inlineCss = await cssResp.text();
    } catch (e) {
        console.warn("Impossible de charger style.css en ligne :", e);
    }

    const clone = document.documentElement.cloneNode(true);

    const origInputs = document.querySelectorAll("input, select");
    const cloneInputs = clone.querySelectorAll("input, select");
    origInputs.forEach((orig, idx) => {
        const cl = cloneInputs[idx];
        if (!cl) return;
        if (orig.type === "checkbox") {
            orig.checked ? cl.setAttribute("checked", "checked") : cl.removeAttribute("checked");
        } else if (orig.tagName === "SELECT") {
            Array.from(cl.options).forEach((opt, oIdx) => {
                oIdx === orig.selectedIndex ? opt.setAttribute("selected", "selected") : opt.removeAttribute("selected");
            });
        } else {
            cl.setAttribute("value", orig.value);
        }
    });

    if (inlineCss) {
        const linkCss = clone.querySelector('link[href="style.css"]');
        const styleTag = document.createElement("style");
        styleTag.textContent = inlineCss;
        if (linkCss) {
            linkCss.replaceWith(styleTag);
        } else {
            clone.querySelector("head").appendChild(styleTag);
        }
    }

    clone.querySelectorAll(".property-card.is-excluded").forEach(el => el.remove());
    clone.querySelectorAll(".card-select-pill").forEach(el => el.remove());
    clone.querySelectorAll(".bulk-select-group").forEach(el => el.remove());

    clone.querySelectorAll("script").forEach(s => s.remove());
    clone.querySelectorAll('link[href*="leaflet"]').forEach(l => l.remove());
    const mapContainerClone = clone.querySelector("#map-view-container");
    if (mapContainerClone) mapContainerClone.remove();
    const switcherClone = clone.querySelector("#ecm-view-switcher");
    if (switcherClone) switcherClone.remove();
    const photoModalClone = clone.querySelector("#photo-modal");
    if (photoModalClone) photoModalClone.remove();
    const exportBtnClone = clone.querySelector("#btn-export-html");
    if (exportBtnClone) exportBtnClone.remove();
    const sliderRowClone = clone.querySelector(".immometre-slider-row");
    if (sliderRowClone) sliderRowClone.remove();
    const resetBtnClone = clone.querySelector("#btn-reset-sim-price");
    if (resetBtnClone) resetBtnClone.remove();

    const syncStatusClone = clone.querySelector("#sync-status");
    if (syncStatusClone) {
        const today = new Date().toLocaleDateString("fr-FR");
        syncStatusClone.textContent = `Archive étude du ${today}`;
    }

    const htmlContent = "<!DOCTYPE html>\n" + clone.outerHTML;
    const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `Observatoire_DVF_${communeSlug}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
