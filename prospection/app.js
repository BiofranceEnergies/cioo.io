/**
 * CONSOLE PROSPECTION & PIGE TERRAIN
 * Sylvain MATIGNON • Propriétés-Privées • Nontron & Périgord Vert
 */

const GOOGLE_SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec?mode=prospection";

let allProperties = [];
const selectedTourRefs = new Set();

const state = {
    quickMode: "ALL",
    commune: "ALL",
    agence: "ALL",
    search: "",
    maxPrice: null,
    sortBy: "address-first"
};

document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadData();
});

function bindEvents() {
    document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#quick-mode-pills .quick-pill").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.quickMode = btn.dataset.mode;
            renderAll();
        });
    });

    document.getElementById("filter-commune").addEventListener("change", (e) => {
        state.commune = e.target.value;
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

async function loadData() {
    const statusEl = document.getElementById("sync-status");
    try {
        const res = await fetch(GOOGLE_SHEETS_API_URL);
        const data = await res.json();
        if (!data || !Array.isArray(data.properties)) throw new Error("Données invalides");

        // Exclure les doublons explicites
        allProperties = data.properties
            .filter(p => !/\bdoublon\b/i.test(p.desc || "") && !/\bdoublon\b/i.test(p.statut || ""))
            .map(p => ({
                ...p,
                ageDays: computeDaysSince(p.dateReleve),
                isPriceDrop: (p.statut || "").toLowerCase().includes("baisse") || (p.note || "").includes("📉")
            }));

        populateSelects();
        renderAll();
        statusEl.textContent = `Connecté (${allProperties.length} biens actifs)`;
    } catch (err) {
        console.error(err);
        statusEl.textContent = "Erreur de synchronisation";
    }
}

function computeDaysSince(dateStr) {
    if (!dateStr) return 0;
    const parts = String(dateStr).split("/");
    if (parts.length !== 3) return 0;
    const d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    if (isNaN(d.getTime())) return 0;
    const diff = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
}

function populateSelects() {
    const communeCounts = {};
    const agenceCounts = {};

    allProperties.forEach(p => {
        if (p.commune) communeCounts[p.commune] = (communeCounts[p.commune] || 0) + 1;
        if (p.agence) agenceCounts[p.agence] = (agenceCounts[p.agence] || 0) + 1;
    });

    const commSelect = document.getElementById("filter-commune");
    Object.keys(communeCounts).sort((a, b) => a.localeCompare(b, "fr")).forEach(c => {
        const opt = document.createElement("option");
        opt.value = c;
        opt.textContent = `${c} (${communeCounts[c]})`;
        commSelect.appendChild(opt);
    });

    const agSelect = document.getElementById("filter-agence");
    Object.keys(agenceCounts).sort((a, b) => a.localeCompare(b, "fr")).forEach(a => {
        const opt = document.createElement("option");
        opt.value = a;
        opt.textContent = `${a} (${agenceCounts[a]})`;
        agSelect.appendChild(opt);
    });
}

function getFilteredList() {
    const list = allProperties.filter(p => {
        if (state.quickMode === "WITH_ADDRESS" && !p.address) return false;
        if (state.quickMode === "NO_ADDRESS" && p.address) return false;
        if (state.quickMode === "PRICE_DROP" && !p.isPriceDrop) return false;
        if (state.quickMode === "OLD_MANDATE" && p.ageDays < 60) return false;

        if (state.commune !== "ALL" && p.commune !== state.commune) return false;
        if (state.agence !== "ALL" && p.agence !== state.agence) return false;
        if (state.maxPrice !== null && p.price > state.maxPrice) return false;

        if (state.search) {
            const haystack = `${p.ref} ${p.commune} ${p.cp} ${p.address} ${p.agence} ${p.type} ${p.desc} ${p.note} ${p.briefing}`.toLowerCase();
            if (!haystack.includes(state.search)) return false;
        }

        return true;
    });

    return list.sort((a, b) => {
        switch (state.sortBy) {
            case "age-desc":
                return b.ageDays - a.ageDays;
            case "age-asc":
                return a.ageDays - b.ageDays;
            case "commune-asc":
                return (a.commune || "").localeCompare(b.commune || "", "fr");
            case "price-asc":
                return a.price - b.price;
            case "address-first":
            default:
                const aHas = a.address ? 1 : 0;
                const bHas = b.address ? 1 : 0;
                if (bHas !== aHas) return bHas - aHas;
                return b.ageDays - a.ageDays;
        }
    });
}

function renderAll() {
    const filtered = getFilteredList();
    renderKpis(filtered);
    renderCards(filtered);
}

function renderKpis(list) {
    const total = list.length;
    const located = list.filter(p => Boolean(p.address)).length;
    const drops = list.filter(p => p.isPriceDrop).length;
    const validAges = list.filter(p => p.ageDays > 0);
    const avgAge = validAges.length > 0
        ? Math.round(validAges.reduce((s, p) => s + p.ageDays, 0) / validAges.length)
        : 0;

    document.getElementById("kpi-total").textContent = total;
    document.getElementById("kpi-located").textContent = located;
    document.getElementById("kpi-drops").textContent = drops;
    document.getElementById("kpi-avg-age").textContent = `${avgAge} j`;
    document.getElementById("list-counter").textContent = `${total} cible(s)`;
}

function renderCards(list) {
    const grid = document.getElementById("prospection-grid");
    grid.innerHTML = "";

    if (list.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; color:var(--text-muted); font-weight:700;">
            Aucune cible ne correspond à ces filtres.
        </div>`;
        return;
    }

    list.forEach(p => {
        const card = document.createElement("div");
        const isInTour = selectedTourRefs.has(p.ref);
        card.className = `property-card ${isInTour ? "in-tour" : ""}`;

        const imgUrl = p.image ? p.image.split("|")[0].trim() : "";
        const dpeLetter = (p.dpe || "N").charAt(0).toUpperCase();

        const mediaHtml = imgUrl
            ? `<img src="${imgUrl}" alt="${p.type}" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
               <div class="card-media-placeholder" style="display:none;">🏠 Photo indisponible</div>`
            : `<div class="card-media-placeholder">🏠 Pas de photo</div>`;

        const ageLabel = p.ageDays > 0 ? `En ligne : ${p.ageDays} j` : (p.dateReleve ? `Relevé : ${p.dateReleve}` : "Récent");
        const oldClass = p.ageDays >= 60 ? "old-mandate" : "";

        const refHtml = p.driveLink
            ? `<a href="${p.driveLink}" target="_blank" rel="noopener noreferrer" class="ref-badge drive-link">📄 Réf. ${p.ref}</a>`
            : `<span class="ref-badge">Réf. ${p.ref}</span>`;

        const agencyBtnHtml = p.agencyLink
            ? `<a href="${p.agencyLink}" target="_blank" rel="noopener noreferrer" class="agency-link-btn">🌐 Annonce ↗</a>`
            : "";

        const mapsQuery = encodeURIComponent(p.address || `${p.cp} ${p.commune}`);
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

        const addressHtml = p.address
            ? `<div class="address-box">
                 <div class="address-text">📍 ${escapeHtml(p.address)}</div>
                 ${p.dateDpe ? `<div class="address-meta">Diagnostic DPE du ${escapeHtml(p.dateDpe)}</div>` : ""}
                 <div class="address-actions">
                   <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-maps">🗺️ Ouvrir GPS / Maps</a>
                   <button type="button" class="btn-copy" onclick="copyAddress(this, '${escapeAttr(p.address)}')">📋 Copier l'adresse</button>
                 </div>
               </div>`
            : `<div class="address-box missing">
                 <div>🔍 Adresse exacte non identifiée (DPE absent ou antérieur à 2021)</div>
                 <div style="margin-top:0.35rem;">
                   <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn-copy" style="color:#475569; border-color:#cbd5e1;">🗺️ Centrer sur ${escapeHtml(p.commune)}</a>
                 </div>
               </div>`;

        const alertNoteHtml = (p.isPriceDrop || p.note)
            ? `<div class="alert-note-box">⚠️ ${escapeHtml(p.note || p.statut)}</div>`
            : "";

        const briefingHtml = p.briefing
            ? `<div class="briefing-box">💡 <strong>Angle d'attaque IA :</strong> ${escapeHtml(p.briefing)}</div>`
            : "";

        const tourBtnHtml = p.address
            ? `<button type="button" class="tour-checkbox-btn ${isInTour ? "selected" : ""}" onclick="toggleTour('${escapeAttr(p.ref)}')">
                 ${isInTour ? "✅ Dans la tournée" : "+ Tournée"}
               </button>`
            : "";

        card.innerHTML = `
            <div class="card-media">
                ${mediaHtml}
                <div class="top-badges-overlay">
                    <span class="agence-pill">${escapeHtml(p.agence || p.sourceSheet)}</span>
                    <span class="age-pill ${oldClass}">${ageLabel}</span>
                </div>
                <span class="dpe-badge dpe-${dpeLetter} card-dpe-overlay">DPE ${escapeHtml(p.dpe)}</span>
            </div>
            <div class="card-body">
                <div class="card-links-row">
                    <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap;">
                        ${refHtml}
                        ${agencyBtnHtml}
                    </div>
                </div>

                <div>
                    <h3 class="card-title">${escapeHtml(p.type)}</h3>
                    <div class="card-location">🏘️ ${escapeHtml(p.cp)} ${escapeHtml(p.commune)}</div>
                </div>

                ${addressHtml}
                ${alertNoteHtml}
                ${briefingHtml}

                <p class="card-desc">${escapeHtml(p.desc)}</p>

                <div class="card-specs">
                    <span>📐 ${p.surface} m²</span>
                    <span>🛏️ ${p.rooms} ch.</span>
                    <span>🌳 ${formatNumber(p.land)} m² terrain</span>
                </div>

                <div class="card-footer-row">
                    <div>
                        <span class="card-price">${formatCurrency(p.price)}</span>
                        <span class="card-sqm">${formatNumber(p.sqmPrice)} €/m²</span>
                    </div>
                    ${tourBtnHtml}
                </div>
            </div>
        `;

        grid.appendChild(card);
    });
}

window.copyAddress = function(btn, addr) {
    navigator.clipboard.writeText(addr).then(() => {
        const orig = btn.textContent;
        btn.textContent = "✅ Copiée !";
        setTimeout(() => { btn.textContent = orig; }, 1800);
    });
};

window.toggleTour = function(ref) {
    if (selectedTourRefs.has(ref)) {
        selectedTourRefs.delete(ref);
    } else {
        if (selectedTourRefs.size >= 9) {
            alert("Maximum 9 étapes par itinéraire Google Maps.");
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
