const BASE_URL = "https://cioo.io";
const GITHUB_API_URL = "https://api.github.com/repos/BiofranceEnergies/cioo.io/contents/";

// Catalogue pré-rempli avec tous les dossiers actuels de BiofranceEnergies/cioo.io
const DEFAULT_PAGES = [
  {
    slug: "Bon-de-visite",
    title: "Bon de Visite",
    category: "immo-terrain",
    icon: "📝",
    description: "Génération de bons de visite numériques avec signature et import JSON."
  },
  {
    slug: "bilan-technique-pp",
    title: "Bilan Technique Maisons",
    category: "immo-terrain",
    icon: "🏠",
    description: "Audit technique complet du bien, diagnostics DDT, cadastre et ARCEP."
  },
  {
    slug: "mesures",
    title: "Relevé de Mesures & Photos",
    category: "immo-terrain",
    icon: "📐",
    description: "Checklist mobile pièce par pièce des surfaces, huisseries et prises de vues."
  },
  {
    slug: "etat-des-lieux-pp",
    title: "État des Lieux Pré-Acte",
    category: "immo-terrain",
    icon: "🔎",
    description: "Relevé des compteurs (eau, Linky) et vérifications avant acte authentique."
  },
  {
    slug: "remise-cles-pp",
    title: "Attestation de Remise des Clés",
    category: "immo-terrain",
    icon: "🔑",
    description: "Attestation officielle de remise des clés le jour de la vente."
  },
  {
    slug: "fiche-acquereurs",
    title: "Fiche Acquéreurs (TRACFIN)",
    category: "immo-admin",
    icon: "🪪",
    description: "Collecte d'identité, financement et obligations réglementaires TRACFIN."
  },
  {
    slug: "suivi-mandats-et-ventes-sylvain",
    title: "Suivi Mandats & Ventes",
    category: "immo-admin",
    icon: "📋",
    description: "Tableau de bord de suivi des mandats en cours, délais et ventes."
  },
  {
    slug: "izimail",
    title: "Générateur Email IziMail",
    category: "immo-admin",
    icon: "✉️",
    description: "Création d'emails HTML aux couleurs Propriétés-Privées pour IziConnect."
  },
  {
    slug: "lecteur-izimail",
    title: "Lecteur / Prévisualisation IziMail",
    category: "immo-admin",
    icon: "📨",
    description: "Visualisation et test du rendu HTML des modèles IziMail."
  },
  {
    slug: "dossier-jb",
    title: "Dossier Jean-Baptiste Berthelot",
    category: "immo-admin",
    icon: "🤝",
    description: "Outils et signature HTML dédiés pour Jean-Baptiste Berthelot."
  },
  {
    slug: "reseau-proprietes-privees-smat",
    title: "Mini-site Propriétés-Privées (Sylvain)",
    category: "immo-admin",
    icon: "🌐",
    description: "Page de présentation, formulaire de contact et accès observatoire."
  },
  {
    slug: "reseau-proprietes-privees-je-visite",
    title: "Page Je Visite — Propriétés-Privées",
    category: "immo-admin",
    icon: "🏡",
    description: "Formulaire et page dédiée aux acquéreurs et demandes de visite."
  },
  {
    slug: "ecm",
    title: "Observatoire Immo & ECM",
    category: "prospection",
    icon: "📈",
    description: "Étude comparative de marché, références vendues et biens concurrents."
  },
  {
    slug: "estimation",
    title: "Estimation Immobilière",
    category: "prospection",
    icon: "💶",
    description: "Outil d'estimation et présentation de valeur vénale."
  },
  {
    slug: "estimation-immo-perigord-vert",
    title: "Estimation Immo Périgord Vert",
    category: "prospection",
    icon: "🌲",
    description: "Page d'acquisition vendeurs ciblée secteur Nontron / Périgord Vert."
  },
  {
    slug: "fiche-pour-estimation",
    title: "Fiche Prise de Notes Estimation",
    category: "prospection",
    icon: "🗒️",
    description: "Formulaire préparatoire lors d'un premier rendez-vous d'estimation."
  },
  {
    slug: "prospection",
    title: "Interface Prospection Terrain",
    category: "prospection",
    icon: "📍",
    description: "Outil mobile de suivi de prospection et repérage sur le terrain."
  },
  {
    slug: "courriers-prospection",
    title: "Courriers de Prospection",
    category: "prospection",
    icon: "📬",
    description: "Modèles de courriers ciblés (boîtage, biens en vente, avis de recherche)."
  },
  {
    slug: "radar-dpe-adem",
    title: "Radar DPE ADEME",
    category: "prospection",
    icon: "📡",
    description: "Repérage et croisement des diagnostics DPE ADEME sur le secteur."
  },
  {
    slug: "audit-immo",
    slug: "audit-immo",
    title: "Audit Immo",
    category: "prospection",
    icon: "🧐",
    description: "Analyse et audit de mise en valeur immobilière."
  },
  {
    slug: "suivi-pv",
    title: "Suivi Production Solaire (PV)",
    category: "perso",
    icon: "☀️",
    description: "Tableau de suivi de l'installation photovoltaïque."
  },
  {
    slug: "biofrance-energies",
    title: "Biofrance Énergies",
    category: "perso",
    icon: "⚡",
    description: "Page vitrine historique Biofrance Énergies."
  },
  {
    slug: "bon-de-commande",
    title: "Bon de Commande",
    category: "perso",
    icon: "🧾",
    description: "Générateur de bon de commande."
  },
  {
    slug: "bookwater",
    title: "Bookwater",
    category: "perso",
    icon: "💧",
    description: "Application / page web Bookwater."
  },
  {
    slug: "watersoftplus",
    title: "Watersoft Plus",
    category: "perso",
    icon: "🚰",
    description: "Page dédiée traitement de l'eau Watersoft Plus."
  },
  {
    slug: "moi",
    title: "CV / Page Personnelle",
    category: "perso",
    icon: "👤",
    description: "Présentation personnelle et parcours professionnel."
  }
];

// Correction exacte du slug "audit-immo" -> "auditimmo" vu sur la capture GitHub
DEFAULT_PAGES.forEach(p => {
  if (p.slug === "audit-immo") p.slug = "auditimmo";
});

const CATEGORY_LABELS = {
  "immo-terrain": "Terrain & Visites",
  "immo-admin": "Documents & Suivi PP",
  "prospection": "Estimation & Prospection",
  "perso": "Perso & Autres"
};

let pagesList = [...DEFAULT_PAGES];
let activeCategory = "all";
let searchQuery = "";
let allPreviewsLoaded = false;

// Éléments DOM
const catalogGrid = document.getElementById("catalogGrid");
const searchInput = document.getElementById("searchInput");
const clearSearch = document.getElementById("clearSearch");
const categoryFilters = document.getElementById("categoryFilters");
const countAll = document.getElementById("countAll");
const btnToggleAllPreviews = document.getElementById("btnToggleAllPreviews");
const btnSyncGithub = document.getElementById("btnSyncGithub");
const statusBanner = document.getElementById("statusBanner");

// Modale
const previewModal = document.getElementById("previewModal");
const modalBackdrop = document.getElementById("modalBackdrop");
const modalTitle = document.getElementById("modalTitle");
const modalUrl = document.getElementById("modalUrl");
const modalIframe = document.getElementById("modalIframe");
const modalCopyBtn = document.getElementById("modalCopyBtn");
const modalOpenBtn = document.getElementById("modalOpenBtn");
const modalCloseBtn = document.getElementById("modalCloseBtn");

function getPageUrl(slug) {
  return `${BASE_URL}/${slug}/`;
}

function showBanner(message) {
  statusBanner.textContent = message;
  statusBanner.hidden = false;
  setTimeout(() => {
    statusBanner.hidden = true;
  }, 5000);
}

function copyToClipboard(text, buttonEl) {
  navigator.clipboard.writeText(text).then(() => {
    const originalText = buttonEl.textContent;
    buttonEl.textContent = "✅ Copié !";
    setTimeout(() => {
      buttonEl.textContent = originalText;
    }, 1500);
  });
}

function openModal(page) {
  const url = getPageUrl(page.slug);
  modalTitle.textContent = `${page.icon} ${page.title}`;
  modalUrl.textContent = url;
  modalUrl.href = url;
  modalOpenBtn.href = url;
  modalIframe.src = url;
  modalCopyBtn.onclick = () => copyToClipboard(url, modalCopyBtn);
  previewModal.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeModal() {
  previewModal.hidden = true;
  modalIframe.src = "about:blank";
  document.body.style.overflow = "";
}

function loadCardPreview(previewBox, url) {
  if (previewBox.dataset.loaded === "true") return;
  previewBox.dataset.loaded = "true";

  const placeholder = previewBox.querySelector(".preview-placeholder");
  if (placeholder) placeholder.remove();

  const wrapper = document.createElement("div");
  wrapper.className = "preview-iframe-wrapper";

  const iframe = document.createElement("iframe");
  iframe.src = url;
  iframe.loading = "lazy";
  iframe.title = "Aperçu miniature";

  wrapper.appendChild(iframe);
  previewBox.insertBefore(wrapper, previewBox.firstChild);
}

function renderCatalog() {
  countAll.textContent = pagesList.length;

  const filtered = pagesList.filter(page => {
    const matchesCat = activeCategory === "all" || page.category === activeCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !q ||
      page.title.toLowerCase().includes(q) ||
      page.slug.toLowerCase().includes(q) ||
      page.description.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  catalogGrid.innerHTML = "";

  if (filtered.length === 0) {
    catalogGrid.innerHTML = `<p style="grid-column: 1/-1; text-align:center; color:#64748b; padding:2rem;">Aucune page trouvée pour cette recherche.</p>`;
    return;
  }

  filtered.forEach(page => {
    const url = getPageUrl(page.slug);
    const card = document.createElement("article");
    card.className = "card";

    card.innerHTML = `
      <div class="preview-box" data-url="${url}">
        <span class="badge-cat">${CATEGORY_LABELS[page.category] || "Page"}</span>
        <div class="preview-placeholder">
          <span class="folder-icon">${page.icon}</span>
          <button type="button" class="btn btn-secondary btn-load-preview">👁️ Charger l'aperçu</button>
        </div>
        <div class="preview-overlay-actions">
          <button type="button" class="btn btn-primary btn-zoom">🔍 Agrandir</button>
          <a href="${url}" target="_blank" rel="noopener" class="btn btn-secondary">↗️ Ouvrir</a>
        </div>
      </div>

      <div class="card-body">
        <div>
          <h2 class="card-title">${page.title}</h2>
          <span class="card-slug">/${page.slug}/</span>
          <p class="card-desc">${page.description}</p>
        </div>

        <div class="card-footer">
          <a href="${url}" target="_blank" rel="noopener" class="btn btn-primary">↗️ Ouvrir</a>
          <button type="button" class="btn btn-secondary btn-zoom-footer">🔍 Aperçu</button>
          <button type="button" class="btn btn-secondary btn-icon-only btn-copy" title="Copier l'URL">📋</button>
        </div>
      </div>
    `;

    const previewBox = card.querySelector(".preview-box");
    const btnLoad = card.querySelector(".btn-load-preview");
    const btnZoom = card.querySelector(".btn-zoom");
    const btnZoomFooter = card.querySelector(".btn-zoom-footer");
    const btnCopy = card.querySelector(".btn-copy");

    btnLoad.addEventListener("click", () => loadCardPreview(previewBox, url));
    btnZoom.addEventListener("click", () => openModal(page));
    btnZoomFooter.addEventListener("click", () => openModal(page));
    btnCopy.addEventListener("click", () => copyToClipboard(url, btnCopy));

    if (allPreviewsLoaded) {
      loadCardPreview(previewBox, url);
    }

    catalogGrid.appendChild(card);
  });
}

// Synchronisation automatique avec l'API publique GitHub pour détecter de nouveaux dossiers
async function syncWithGithub() {
  btnSyncGithub.disabled = true;
  btnSyncGithub.textContent = "⏳ Synchro...";

  try {
    const res = await fetch(GITHUB_API_URL);
    if (!res.ok) throw new Error("Erreur API GitHub");
    const items = await res.json();

    const existingSlugs = new Set(pagesList.map(p => p.slug.toLowerCase()));
    let addedCount = 0;

    items.forEach(item => {
      if (item.type === "dir" && !item.name.startsWith(".")) {
        if (!existingSlugs.has(item.name.toLowerCase())) {
          pagesList.unshift({
            slug: item.name,
            title: item.name.replace(/-/g, " "),
            category: "perso",
            icon: "🆕",
            description: "Nouveau dossier détecté automatiquement sur GitHub."
          });
          addedCount++;
        }
      }
    });

    renderCatalog();
    if (addedCount > 0) {
      showBanner(`✅ ${addedCount} nouveau(x) dossier(s) détecté(s) sur GitHub et ajouté(s) au catalogue !`);
    } else {
      showBanner("✅ Catalogue déjà à jour avec tous les dossiers du dépôt GitHub.");
    }
  } catch (err) {
    showBanner("⚠️ Impossible de joindre l'API GitHub pour le moment (affichage de la liste locale).");
  } finally {
    btnSyncGithub.disabled = false;
    btnSyncGithub.textContent = "🔄 Sync GitHub";
  }
}

// Événements
searchInput.addEventListener("input", e => {
  searchQuery = e.target.value;
  clearSearch.hidden = !searchQuery;
  renderCatalog();
});

clearSearch.addEventListener("click", () => {
  searchQuery = "";
  searchInput.value = "";
  clearSearch.hidden = true;
  renderCatalog();
});

categoryFilters.addEventListener("click", e => {
  const btn = e.target.closest(".filter-chip");
  if (!btn) return;
  document.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
  btn.classList.add("active");
  activeCategory = btn.dataset.cat;
  renderCatalog();
});

btnToggleAllPreviews.addEventListener("click", () => {
  allPreviewsLoaded = !allPreviewsLoaded;
  btnToggleAllPreviews.textContent = allPreviewsLoaded
    ? "🙈 Masquer les aperçus"
    : "👁️ Charger tous les aperçus";
  renderCatalog();
});

btnSyncGithub.addEventListener("click", syncWithGithub);
modalCloseBtn.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", closeModal);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !previewModal.hidden) closeModal();
});

// Initialisation
renderCatalog();
