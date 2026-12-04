/**
 * CONSOLE PROSPECTION & PIGE TERRAIN (VUE LISTE)
 * Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const GOOGLE_SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec?mode=prospection";

let allProperties = [];
const selectedTourRefs = new Set();
const brokenImageRefs = new Set();

const state = {
    quickMode: "TERRAIN_READY",
    communeKey: "ALL",
    agence: "ALL",
    search: "",
    maxPrice: null,
    onlyWithPhoto: true,
    hidePi: true,
    sortBy: "dpe-oldest"
};

document.addEventListener("DOMContentLoaded", () => {
    createPhotoModal();
    bindEvents();
    loadData();
});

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

function bindEvents() {
    document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.quickMode = btn.dataset.mode;

            // Si l'utilisateur clique sur "Tout afficher (y compris PI)", on décoche temporairement hidePi
            const hidePiCheckbox = document.getElementById("hide-pi");
            if (state.quickMode === "ALL") {
                state.hidePi = false;
                if (hidePiCheckbox) hidePiCheckbox.checked = false;
            } else if (state.quickMode === "TERRAIN_READY") {
                state.hidePi = true;
                if (hidePiCheckbox) hidePiCheckbox.checked = true;
            }

            populateSelects();
            renderAll();
        });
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

function normalizeCommune(rawCommune) {
    if (!rawCommune) return { key: "", label: "" };

    let clean = String(rawCommune).replace(/\([^)]*\)/g, "").trim();

    let key = clean
        .toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "");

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

    if (aliases[key]) {
        return aliases[key];
    }

    const lowerWords = new Set(["de", "du", "des", "la", "le", "les", "et", "sur", "sous", "en"]);
    const label = clean
        .toLowerCase()
        .replace(/\s+/g, "-")
        .split("-")
        .map((part, idx) => {
            if (!part) return "";
            if (idx > 0 && lowerWords.has(part)) return part;
            return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join("-");

    return { key, label };
}

function computeDpeAgeDays(dateDpeStr) {
    if (!dateDpeStr) return null;
    const parts = String(dateDpeStr).split("/");
    if (parts.length !== 3) return null;
    const d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    if (isNaN(d.getTime())) return null;
    const diff = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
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

        // Détection des mandats multi-agences
        allProperties = rawList.map(item => {
            const peers = rawList.filter(other => {
                if (other.ref === item.ref) return false;
                if (other.communeKey !== item.communeKey) return false;
                if (!item.price || !other.price) return false;
                const priceDiffPct = Math.abs(other.price - item.price) / item.price;
                const surfDiff = Math.abs((other.surface || 0) - (item.surface || 0));
                return priceDiffPct <= 0.03 && surfDiff <= 8;
            });

            const peerAgences = [...new Set(peers.map(p => `${p.agence} (${p.ref})`))];
            const conflictAddresses = [...new Set(
                peers
                    .map(p => p.address)
                    .filter(a => a && a.toLowerCase() !== (item.address || "").toLowerCase())
            )];

            return {
                ...item,
                multiAgences: peerAgences,
                conflictAddresses: conflictAddresses
            };
        });

        populateSelects();
        renderAll();
    } catch (err) {
        console.error(err);
        statusEl.textContent = "Erreur de synchronisation";
    }
}

function getBasePoolForMode() {
    return allProperties.filter(p => {
        if (state.onlyWithPhoto && !hasValidPhoto(p)) return false;
        if (state.hidePi && p.isPi) return false;

        if (state.quickMode === "TERRAIN_READY" && !p.address) return false;
        if (state.quickMode === "NO_ADDRESS" && p.address) return false;
        if (state.quickMode === "PRICE_DROP" && !p.isPriceDrop) return false;
        if (state.quickMode === "OLD_DPE" && (p.dpeAgeDays === null || p.dpeAgeDays < 180)) return false;

        return true;
    });
}

function populateSelects() {
    const communeMap = {};
    const agenceCounts = {};
    const currentComm = state.communeKey;
    const currentAg = state.agence;

    const basePool = getBasePoolForMode();

    basePool.forEach(p => {
        if (p.communeKey) {
            if (!communeMap[p.communeKey]) {
                communeMap[p.communeKey] = { label: p.communeLabel, count: 0 };
            }
            communeMap[p.communeKey].count++;
        }
        if (p.agence) {
            agenceCounts[p.agence] = (agenceCounts[p.agence] || 0) + 1;
        }
    });

    const commSelect = document.getElementById("filter-commune");
    commSelect.innerHTML = `<option value="ALL">Toutes les communes (${basePool.length})</option>`;

    Object.entries(communeMap)
        .sort((a, b) => a[1].label.localeCompare(b[1].label, "fr"))
        .forEach(([key, info]) => {
            const opt = document.createElement("option");
            opt.value = key;
            opt.textContent = `${info.label} (${info.count})`;
            if (key === currentComm) opt.selected = true;
            commSelect.appendChild(opt);
        });

    const agSelect = document.getElementById("filter-agence");
    agSelect.innerHTML = `<option value="ALL">Toutes les agences</option>`;

    Object.keys(agenceCounts)
        .sort((a, b) => a.localeCompare(b, "fr"))
        .forEach(a => {
            const opt = document.createElement("option");
            opt.value = a;
            opt.textContent = `${a} (${agenceCounts[a]})`;
            if (a === currentAg) opt.selected = true;
            agSelect.appendChild(opt);
        });

    const statusEl = document.getElementById("sync-status");
    if (statusEl) {
        statusEl.textContent = `${basePool.length} cible(s) terrain`;
    }
}

function getFilteredList() {
    const basePool = getBasePoolForMode();

    const list = basePool.filter(p => {
        if (state.communeKey !== "ALL" && p.communeKey !== state.communeKey) return false;
        if (state.agence !== "ALL" && p.agence !== state.agence) return false;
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
    renderTable(filtered);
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
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:2.5rem; color:var(--text-muted); font-weight:700;">
            Aucune cible ne correspond à ces filtres.
        </td></tr>`;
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
            ? `<img src="${imgUrl}" alt="" class="thumb-mini" loading="lazy"
                    onclick="openPhotoZoom('${escapeAttr(imgUrl)}')" title="Cliquer pour agrandir la photo"
                    onerror="handleImageError(this, '${escapeAttr(p.ref)}')">
               <div class="thumb-placeholder" style="display:none;">🏠 Annonce retirée</div>`
            : `<div class="thumb-placeholder">🏠 Annonce retirée</div>`;

        const refHtml = p.driveLink
            ? `<a href="${p.driveLink}" target="_blank" rel="noopener noreferrer" class="ref-badge drive-link" title="Ouvrir PDF Drive">📄 ${escapeHtml(p.ref)}</a>`
            : `<span class="ref-badge">${escapeHtml(p.ref)}</span>`;

        const isVeryOldDpe = p.dpeAgeDays !== null && p.dpeAgeDays > 730;
        const addressHtml = p.address
            ? `<div class="address-pill">
                 📍 ${escapeHtml(p.address)}
                 ${isVeryOldDpe ? `<span class="address-dpe-date" style="color:#b45309;">⚠️ DPE &gt; 2 ans (à confirmer)</span>` : ""}
               </div>`
            : `<div class="address-missing">Adresse ADEME non trouvée</div>`;

        const multiAgenceHtml = (p.multiAgences && p.multiAgences.length > 0)
            ? `<div class="briefing-note" style="background:#f3e8ff; color:#6b21a8; border-left:3px solid #7e22ce;">
                 🤝 <strong>Aussi chez :</strong> ${escapeHtml(p.multiAgences.join(", "))}
                 ${p.conflictAddresses.length > 0 ? `<br>📌 Autre adresse détectée : <strong>${escapeHtml(p.conflictAddresses.join(" / "))}</strong>` : ""}
               </div>`
            : "";

        const alertNoteHtml = (p.isPriceDrop || p.note)
            ? `<div class="note-alert">⚠️ ${escapeHtml(p.note || p.statut)}</div>`
            : "";

        const briefingHtml = p.briefing
            ? `<div class="briefing-note">💡 ${escapeHtml(p.briefing)}</div>`
            : "";

        const mapsQuery = encodeURIComponent(p.address || `${p.cp} ${p.communeLabel}`);
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

        const tourCellHtml = p.address
            ? `<input type="checkbox" class="tour-check" ${isInTour ? "checked" : ""} onchange="toggleTour('${escapeAttr(p.ref)}')" title="Ajouter à l'itinéraire de tournée">`
            : `<span style="color:var(--text-muted); font-size:0.75rem;">—</span>`;

        const actionsHtml = p.address
            ? `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action btn-gps">🗺️ GPS</a>
               <button type="button" class="btn-action btn-copy-mini" onclick="copyAddress(this, '${escapeAttr(p.address)}')">📋 Copier</button>`
            : `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-action btn-gps-soft">🗺️ Commune</a>`;

        const annonceBtnHtml = p.agencyLink
            ? `<a href="${p.agencyLink}" target="_blank" rel="noopener noreferrer" class="btn-action btn-annonce">🌐 Annonce ↗</a>`
            : "";

        const dpeAgeLabel = formatDpeAgeLabel(p.dpeAgeDays);
        const isOldDpe = p.dpeAgeDays !== null && p.dpeAgeDays >= 180;

        tr.innerHTML = `
            <td class="col-tour">${tourCellHtml}</td>
            <td>
                <div class="cell-ref-wrap">
                    ${thumbHtml}
                    <div class="ref-meta-line">
                        ${refHtml}
                        <span class="agence-name">${escapeHtml(p.agence || p.sourceSheet)}</span>
                    </div>
                </div>
            </td>
            <td class="cell-location">
                <div class="commune-title">${escapeHtml(p.cp)} ${escapeHtml(p.communeLabel)}</div>
                ${addressHtml}
            </td>
            <td class="cell-desc">
                <div class="bien-type">${escapeHtml(p.type)}</div>
                <div class="bien-desc-text" title="${escapeAttr(p.desc)}">${escapeHtml(p.desc)}</div>
                ${multiAgenceHtml}
                ${alertNoteHtml}
                ${briefingHtml}
            </td>
            <td class="cell-specs">
                <div>📐 ${p.surface} m² (${p.rooms} ch.)</div>
                <div>🌳 ${formatNumber(p.land)} m²</div>
                <span class="dpe-badge dpe-${dpeLetter}">DPE ${escapeHtml(p.dpe)}</span>
            </td>
            <td class="cell-price text-right">
                <span class="price-main">${formatCurrency(p.price)}</span>
                <span class="price-sqm">${formatNumber(p.sqmPrice)} €/m²</span>
            </td>
            <td class="cell-age">
                <span class="age-badge ${isOldDpe ? "old" : ""}">${dpeAgeLabel}</span>
                ${p.dateDpe ? `<span class="date-sub">${escapeHtml(p.dateDpe)}</span>` : `<span class="date-sub">Non renseigné</span>`}
            </td>
            <td class="cell-actions text-right">
                <div class="actions-stack">
                    ${actionsHtml}
                    ${annonceBtnHtml}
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

    const selectedProps = allProperties.filter(p => selectedTourRefs.has(p.ref) && p.address);
    if (selectedProps.length === 0) {
        bar.classList.remove("visible");
        return;
    }

    bar.classList.add("visible");
    label.textContent = `${selectedProps.length} adresse(s) dans votre tournée`;

    const addresses = selectedProps.map(p => encodeURIComponent(p.address));
    const destination = addresses[addresses.length - 1];
    const waypoints = addresses.slice(0, -1).join("|");
    let gmapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
    if (waypoints) {
        gmapsDirUrl += `&waypoints=${waypoints}`;
    }
    link.href = gmapsDirUrl;
}

function formatCurrency(val) {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(val || 0);
}

function formatNumber(val) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(val || 0);
}

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
    return String(str || "").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}
