const BASE_URL = "https://cioo.io";
const GITHUB_API_URL = "https://api.github.com/repos/BiofranceEnergies/cioo.io/contents/";
const GITHUB_FOLDER_BASE_URL = "https://github.com/BiofranceEnergies/cioo.io/tree/main";
const STORAGE_ORDER_KEY = "cioo_custom_cards_order_v1";
const STORAGE_HIDDEN_KEY = "cioo_hidden_cards_v1";

// Icône SVG GitHub compacte
const GITHUB_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`;

// Dossiers sans index.html à la racine (masqués par défaut, réaffichables en 1 clic)
const DEFAULT_HIDDEN_SLUGS = ["courriers-prospection", "dossier-jb"];

const PAGES_METADATA = {
  "Bon-de-visite": {
    title: "Bon de Visite",
    category: "immo-terrain",
    icon: "📝",
    description: "Génération de bons de visite numériques avec signature et import JSON."
  },
  "bilan-technique-pp": {
    title: "Bilan Technique Maisons",
    category: "immo-terrain",
    icon: "🏠",
    description: "Audit technique complet du bien, diagnostics DDT, cadastre et ARCEP."
  },
  "mesures": {
    title: "Relevé de Mesures & Photos",
    category: "immo-terrain",
    icon: "📐",
    description: "Checklist mobile pièce par pièce des surfaces, huisseries et prises de vues."
  },
  "etat-des-lieux": {
    title: "État des Lieux Pré-Acte",
    category: "immo-terrain",
    icon: "🔎",
    description: "Relevé des compteurs (eau, Linky) et vérifications avant acte authentique."
  },
  "remise-cles-pp": {
    title: "Attestation de Remise des Clés",
    category: "immo-terrain",
    icon: "🔑",
    description: "Attestation officielle de remise des clés le jour de la vente."
  },
  "fiche-acquereurs": {
    title: "Fiche Acquéreurs (TRACFIN)",
    category: "immo-admin",
    icon: "🪪",
    description: "Collecte d'identité, financement et obligations réglementaires TRACFIN."
  },
  "suivi-mandats-et-ventes-sylvain": {
    title: "Suivi Mandats & Ventes",
    category: "immo-admin",
    icon: "📋",
    description: "Tableau de bord de suivi des mandats en cours, délais et ventes."
  },
  "izimail": {
    title: "Générateur Email IziMail",
    category: "immo-admin",
    icon: "✉️",
    description: "Création d'emails HTML aux couleurs Propriétés-Privées pour IziConnect."
  },
  "lecteur-izimail": {
    title: "Lecteur / Prévisualisation IziMail",
    category: "immo-admin",
    icon: "📨",
    description: "Visualisation et test du rendu HTML des modèles IziMail."
  },
  "dossier-jb": {
    title: "Dossier Jean-Baptiste Berthelot",
    category: "immo-admin",
    icon: "🤝",
    description: "Sous-dossier contenant les fichiers dédiés à Jean-Baptiste Berthelot."
  },
  "reseau-proprietes-privees-smat": {
    title: "Mini-site Propriétés-Privées (Sylvain)",
    category: "immo-admin",
    icon: "🌐",
    description: "Page de présentation, formulaire de contact et accès observatoire."
  },
  "reseau-proprietes-privees-je-visite": {
    title: "Page Je Visite — Propriétés-Privées",
    category: "immo-admin",
    icon: "🏡",
    description: "Formulaire et page dédiée aux acquéreurs et demandes de visite."
  },
  "ecm": {
    title: "Observatoire Immo & ECM",
    category: "prospection",
    icon: "📈",
    description: "Étude comparative de marché, références vendues et biens concurrents."
  },
  "estimation": {
    title: "Estimation Immobilière",
    category: "prospection",
    icon: "💶",
    description: "Outil d'estimation et présentation de valeur vénale."
  },
  "estimation-immo-perigord-vert": {
    title: "Estimation Immo Périgord Vert",
    category: "prospection",
    icon: "🌲",
    description: "Page d'acquisition vendeurs ciblée secteur Nontron / Périgord Vert."
  },
  "fiche-pour-estimation": {
    title: "Fiche Prise de Notes Estimation",
    category: "prospection",
    icon: "🗒️",
    description: "Formulaire préparatoire lors d'un premier rendez-vous d'estimation."
  },
  "prospection": {
    title: "Interface Prospection Terrain",
    category: "prospection",
    icon: "📍",
    description: "Outil mobile de suivi de prospection et repérage sur le terrain."
  },
  "courriers-prospection": {
    title: "Courriers de Prospection",
    category: "prospection",
    icon: "📬",
    description: "Sous-dossier contenant les modèles HTML de courriers ciblés."
  },
  "radar-dpe-adem": {
    title: "Radar DPE ADEME",
    category: "prospection",
    icon: "📡",
    description: "Repérage et croisement des diagnostics DPE ADEME sur le secteur."
  },
  "suivi-pv": {
    title: "Suivi Production Solaire (PV)",
    category: "perso",
    icon: "☀️",
    description: "Tableau de suivi de l'installation photovoltaïque."
  },
  "biofrance-energies": {
    title: "Biofrance Énergies",
    category: "perso",
    icon: "⚡",
    description: "Page vitrine historique Biofrance Énergies."
  },
  "bon-de-commande": {
    title: "Bon de Commande",
    category: "perso",
    icon: "🧾",
    description: "Générateur de bon de commande."
  },
  "bookwater": {
    title: "Bookwater",
    category: "perso",
    icon: "💧",
    description: "Application / page web Bookwater."
  },
  "watersoftplus": {
    title: "Watersoft Plus",
    category: "perso",
    icon: "🚰",
    description: "Page dédiée traitement de l'eau Watersoft Plus."
  },
  "moi": {
    title: "CV / Page Personnelle",
    category: "perso",
    icon: "👤",
    description: "Présentation personnelle et parcours professionnel."
  }
};

// Outils externes (Google Apps Script, etc.) non présents comme dossiers sur GitHub
const EXTERNAL_PAGES = [
  {
    slug: "extracteur-bilan-technique-pp",
    title: "Extracteur Bilan Technique PP",
    category: "immo-terrain",
    icon: "📄",
    description: "Extrait tous les PDF d'un dossier Google Drive (OCR inclus) en un seul fichier dossier_complet.txt.",
    url: "https://script.google.com/macros/s/AKfycbz0r1DW_3i-MNZg6Y-qe4mAt7LA-TprKa7m0huDUNGxJkmq-sT8BuZIY5kg_XsWmkgZuQ/exec",
    isExternal: true,
    noPreview: true
  }
];

const CATEGORY_LABELS = {
  "immo-terrain": "Terrain & Visites",
  "immo-admin": "Documents & Suivi PP",
  "prospection": "Estimation & Prospection",
  "perso": "Perso & Autres"
};

const CATEGORY_ORDER = {
  "immo-terrain": 1,
  "immo-admin": 2,
  "prospection": 3,
  "perso": 4
};

function getSavedOrder() {
  try {
    const raw = localStorage.getItem(STORAGE_ORDER_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCustomOrder(list) {
  try {
    const slugs = list.map(p => p.slug);
    localStorage.setItem(STORAGE_ORDER_KEY, JSON.stringify(slugs));
    updateResetOrderBtn();
  } catch {}
}

function getHiddenSlugs() {
  try {
    const raw = localStorage.getItem(STORAGE_HIDDEN_KEY);
    if (raw === null) {
      localStorage.setItem(STORAGE_HIDDEN_KEY, JSON.stringify(DEFAULT_HIDDEN_SLUGS));
      return new Set(DEFAULT_HIDDEN_SLUGS);
    }
    return new Set(JSON.parse(raw));
  } catch {
    return new Set(DEFAULT_HIDDEN_SLUGS);
  }
}

function saveHiddenSlugs(set) {
  try {
    localStorage.setItem(STORAGE_HIDDEN_KEY, JSON.stringify([...set]));
  } catch {}
}

function sortPagesWithCustomOrder(list) {
  const savedOrder = getSavedOrder();
  const orderMap = new Map(savedOrder.map((slug, idx) => [slug, idx]));

  return [...list].sort((a, b) => {
    const hasA = orderMap.has(a.slug);
    const hasB = orderMap.has(b.slug);

    if (hasA && hasB) return orderMap.get(a.slug) - orderMap.get(b.slug);
    if (hasA) return -1;
    if (hasB) return 1;

    const orderA = CATEGORY_ORDER[a.category] || 99;
    const orderB = CATEGORY_ORDER[b.category] || 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.title.localeCompare(b.title, "fr");
  });
}

function buildFallbackList() {
  const list = [
    ...Object.entries(PAGES_METADATA).map(([slug, meta]) => ({
      slug,
      ...meta
    })),
    ...EXTERNAL_PAGES
  ];
  return sortPagesWithCustomOrder(list);
}

let pagesList = buildFallbackList();
let hiddenSlugs = getHiddenSlugs();
let showHiddenCards = false;
let activeCategory = "all";
let searchQuery = "";
let previewsEnabled = true;
let draggedSlug = null;

// Défilement automatique pendant le glisser-déposer
let autoScrollSpeed = 0;
let autoScrollFrameId = null;

function startAutoScrollLoop() {
  if (autoScrollFrameId !== null) return;
  function step() {
    if (autoScrollSpeed !== 0 && draggedSlug) {
      window.scrollBy(0, autoScrollSpeed);
      autoScrollFrameId = requestAnimationFrame(step);
    } else {
      autoScrollFrameId = null;
    }
  }
  autoScrollFrameId = requestAnimationFrame(step);
}

function stopAutoScrollLoop() {
  autoScrollSpeed = 0;
  if (autoScrollFrameId !== null) {
    cancelAnimationFrame(autoScrollFrameId);
    autoScrollFrameId = null;
  }
}

document.addEventListener("dragover", e => {
  if (!draggedSlug) return;
  e.preventDefault();

  const edgeZone = 110;
  const maxSpeed = 24;
  const y = e.clientY;
  const viewHeight = window.innerHeight;

  if (y < edgeZone) {
    const intensity = (edgeZone - y) / edgeZone;
    autoScrollSpeed = -Math.ceil(intensity * maxSpeed);
    startAutoScrollLoop();
  } else if (y > viewHeight - edgeZone) {
    const intensity = (y - (viewHeight - edgeZone)) / edgeZone;
    autoScrollSpeed = Math.ceil(intensity * maxSpeed);
    startAutoScrollLoop();
  } else {
    stopAutoScrollLoop();
  }
});

document.addEventListener("drop", () => stopAutoScrollLoop());
document.addEventListener("dragend", () => stopAutoScrollLoop());

const catalogGrid = document.getElementById("catalogGrid");
const searchInput = document.getElementById("searchInput");
const clearSearch = document.getElementById("clearSearch");
const categoryFilters = document.getElementById("categoryFilters");
const countAll = document.getElementById("countAll");
const btnToggleAllPreviews = document.getElementById("btnToggleAllPreviews");
const btnToggleHidden = document.getElementById("btnToggleHidden");
const hiddenCountSpan = document.getElementById("hiddenCount");
const btnSyncGithub = document.getElementById("btnSyncGithub");
const btnResetOrder = document.getElementById("btnResetOrder");
const statusBanner = document.getElementById("statusBanner");

function updateResetOrderBtn() {
  btnResetOrder.hidden = getSavedOrder().length === 0;
}

function updateHiddenBtn() {
  const activeHiddenCount = pagesList.filter(p => hiddenSlugs.has(p.slug)).length;
  hiddenCountSpan.textContent = activeHiddenCount;
  btnToggleHidden.hidden = activeHiddenCount === 0 && !showHiddenCards;
  btnToggleHidden.innerHTML = showHiddenCards
    ? `🙈 Cacher les masquées (<span id="hiddenCount">${activeHiddenCount}</span>)`
    : `👁️ Fiches masquées (<span id="hiddenCount">${activeHiddenCount}</span>)`;
}

const previewModal = document.getElementById("previewModal");
const modalBackdrop = document.getElementById("modalBackdrop");
const modalTitle = document.getElementById("modalTitle");
const modalUrl = document.getElementById("modalUrl");
const modalIframe = document.getElementById("modalIframe");
const modalActions = document.querySelector(".modal-actions");
const modalCopyBtn = document.getElementById("modalCopyBtn");
const modalOpenBtn = document.getElementById("modalOpenBtn");
const modalCloseBtn = document.getElementById("modalCloseBtn");

// Ajout d'un bouton "Dossier GitHub" dans la barre d'actions de la modale
const modalGithubBtn = document.createElement("a");
modalGithubBtn.id = "modalGithubBtn";
modalGithubBtn.className = "btn btn-secondary";
modalGithubBtn.target = "_blank";
modalGithubBtn.rel = "noopener";
modalGithubBtn.innerHTML = `${GITHUB_ICON_SVG} Code GitHub`;
modalActions.insertBefore(modalGithubBtn, modalCopyBtn);

const previewObserver = new IntersectionObserver(
  entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting && previewsEnabled) {
        const box = entry.target;
        if (box.dataset.noPreview === "true") {
          previewObserver.unobserve(box);
          return;
        }
        loadCardPreview(box, box.dataset.url);
        previewObserver.unobserve(box);
      }
    });
  },
  { rootMargin: "200px" }
);

function getPageUrl(page) {
  return page.url ? page.url : `${BASE_URL}/${page.slug}/`;
}

function getPreviewUrl(url) {
  return `${url}${url.includes("?") ? "&" : "?"}no_track=1`;
}

function getGithubFolderUrl(slug) {
  return `${GITHUB_FOLDER_BASE_URL}/${slug}`;
}

function showBanner(message, duration = 4500) {
  statusBanner.textContent = message;
  statusBanner.hidden = false;
  if (duration > 0) {
    setTimeout(() => {
      statusBanner.hidden = true;
    }, duration);
  }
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
  const url = getPageUrl(page);
  modalTitle.textContent = `${page.icon} ${page.title}`;
  modalUrl.textContent = url;
  modalUrl.href = url;
  modalOpenBtn.href = url;

  if (page.isExternal) {
    modalGithubBtn.style.display = "none";
  } else {
    modalGithubBtn.style.display = "";
    modalGithubBtn.href = getGithubFolderUrl(page.slug);
  }

  modalIframe.src = page.noPreview ? "about:blank" : getPreviewUrl(url);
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
  if (!previewBox || previewBox.dataset.loaded === "true") return;
  previewBox.dataset.loaded = "true";

  const placeholder = previewBox.querySelector(".preview-placeholder");
  if (placeholder) placeholder.remove();

  const wrapper = document.createElement("div");
  wrapper.className = "preview-iframe-wrapper";

  const iframe = document.createElement("iframe");
  iframe.src = getPreviewUrl(url);
  iframe.loading = "lazy";
  iframe.title = "Aperçu miniature";

  wrapper.appendChild(iframe);
  previewBox.insertBefore(wrapper, previewBox.firstChild);
}

function updateToggleBtnLabel() {
  btnToggleAllPreviews.textContent = previewsEnabled
    ? "🙈 Masquer les aperçus"
    : "👁️ Afficher les aperçus";
}

function moveCardInList(fromSlug, toSlug) {
  if (!fromSlug || !toSlug || fromSlug === toSlug) return;
  const fromIndex = pagesList.findIndex(p => p.slug === fromSlug);
  const toIndex = pagesList.findIndex(p => p.slug === toSlug);
  if (fromIndex === -1 || toIndex === -1) return;

  const [movedItem] = pagesList.splice(fromIndex, 1);
  pagesList.splice(toIndex, 0, movedItem);

  saveCustomOrder(pagesList);
  renderCatalog();
}

function toggleHideCard(slug) {
  if (hiddenSlugs.has(slug)) {
    hiddenSlugs.delete(slug);
    showBanner(`👁️ Fiche « ${slug} » réaffichée.`);
  } else {
    hiddenSlugs.add(slug);
    showBanner(`🙈 Fiche « ${slug} » masquée (retrouvable via le bouton « Fiches masquées »).`);
  }
  saveHiddenSlugs(hiddenSlugs);
  updateHiddenBtn();
  renderCatalog();
}

function renderCatalog() {
  previewObserver.disconnect();
  updateHiddenBtn();

  const visiblePages = pagesList.filter(p => showHiddenCards || !hiddenSlugs.has(p.slug));
  countAll.textContent = visiblePages.length;

  const filtered = visiblePages.filter(page => {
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
    catalogGrid.innerHTML = `<p style="grid-column: 1/-1; text-align:center; color:#cbd5e1; padding:2rem;">Aucune page trouvée pour cette recherche.</p>`;
    return;
  }

  filtered.forEach(page => {
    const url = getPageUrl(page);
    const githubUrl = page.isExternal ? url : getGithubFolderUrl(page.slug);
    const isHidden = hiddenSlugs.has(page.slug);
    const card = document.createElement("article");
    card.className = `card${isHidden ? " is-hidden-card" : ""}`;
    card.draggable = true;
    card.dataset.slug = page.slug;
    card.dataset.cat = page.category || "perso";

    const placeholderText = page.noPreview
      ? "Application web externe (ouvrir)"
      : previewsEnabled
        ? "Chargement de l'aperçu..."
        : "Aperçu masqué";

    const slugLinkHtml = page.isExternal
      ? `<a href="${url}" target="_blank" rel="noopener" class="card-slug-link" title="Ouvrir Google Apps Script">⚡ Google Apps Script ↗</a>`
      : `<a href="${githubUrl}" target="_blank" rel="noopener" class="card-slug-link" title="Ouvrir le dossier sur GitHub">${GITHUB_ICON_SVG} /${page.slug}/ ↗</a>`;

    card.innerHTML = `
      <div class="preview-box" data-url="${url}" data-no-preview="${page.noPreview ? "true" : "false"}">
        <span class="drag-handle" title="Glisser la fiche pour déplacer">⋮⋮ Déplacer</span>
        <span class="badge-cat">${CATEGORY_LABELS[page.category] || "Page"}</span>
        <div class="preview-placeholder">
          <span class="folder-icon">${page.icon}</span>
          <span style="font-size:0.78rem; color:#475569;">${placeholderText}</span>
        </div>
        <div class="preview-overlay-actions">
          ${page.noPreview ? "" : `<button type="button" class="btn btn-primary btn-zoom">🔍 Agrandir</button>`}
          <a href="${url}" target="_blank" rel="noopener" class="btn ${page.noPreview ? "btn-primary" : "btn-secondary"}">↗️ Ouvrir</a>
        </div>
      </div>

      <div class="card-body">
        <div>
          <h2 class="card-title">${page.title}</h2>
          ${slugLinkHtml}
          <p class="card-desc">${page.description}</p>
        </div>

        <div class="card-footer">
          <a href="${url}" target="_blank" rel="noopener" class="btn btn-primary">↗️ Ouvrir</a>
          ${page.noPreview ? "" : `<button type="button" class="btn btn-secondary btn-zoom-footer">🔍 Aperçu</button>`}
          <button type="button" class="btn btn-secondary btn-icon-only btn-copy" title="Copier l'URL">📋</button>
          <button type="button" class="btn btn-secondary btn-icon-only btn-hide" title="${isHidden ? "Réafficher cette fiche" : "Masquer cette fiche"}">${isHidden ? "👁️" : "🙈"}</button>
        </div>
      </div>
    `;

    card.addEventListener("dragstart", e => {
      draggedSlug = page.slug;
      card.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", page.slug);
    });

    card.addEventListener("dragend", () => {
      draggedSlug = null;
      stopAutoScrollLoop();
      document.querySelectorAll(".card").forEach(c => {
        c.classList.remove("dragging", "drag-over");
      });
    });

    card.addEventListener("dragover", e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (draggedSlug && draggedSlug !== page.slug) {
        card.classList.add("drag-over");
      }
    });

    card.addEventListener("dragleave", () => {
      card.classList.remove("drag-over");
    });

    card.addEventListener("drop", e => {
      e.preventDefault();
      card.classList.remove("drag-over");
      stopAutoScrollLoop();
      const sourceSlug = draggedSlug || e.dataTransfer.getData("text/plain");
      moveCardInList(sourceSlug, page.slug);
    });

    const previewBox = card.querySelector(".preview-box");
    const btnZoom = card.querySelector(".btn-zoom");
    const btnZoomFooter = card.querySelector(".btn-zoom-footer");
    const btnCopy = card.querySelector(".btn-copy");
    const btnHide = card.querySelector(".btn-hide");

    if (btnZoom) btnZoom.addEventListener("click", () => openModal(page));
    if (btnZoomFooter) btnZoomFooter.addEventListener("click", () => openModal(page));
    btnCopy.addEventListener("click", () => copyToClipboard(url, btnCopy));
    btnHide.addEventListener("click", () => toggleHideCard(page.slug));

    if (previewsEnabled && !page.noPreview) {
      previewObserver.observe(previewBox);
    }

    catalogGrid.appendChild(card);
  });
}

async function syncWithGithub(silent = false) {
  btnSyncGithub.disabled = true;
  btnSyncGithub.textContent = "⏳ Synchro...";

  try {
    const res = await fetch(`${GITHUB_API_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Erreur API GitHub");
    const items = await res.json();

    const githubDirs = items.filter(
      item => item.type === "dir" && !item.name.startsWith(".")
    );

    const updatedList = [
      ...githubDirs.map(dir => {
        const slug = dir.name;
        const meta = PAGES_METADATA[slug];
        if (meta) {
          return { slug, ...meta };
        }
        return {
          slug,
          title: slug.replace(/-/g, " "),
          category: "perso",
          icon: "🆕",
          description: "Dossier détecté automatiquement sur GitHub."
        };
      }),
      ...EXTERNAL_PAGES
    ];

    pagesList = sortPagesWithCustomOrder(updatedList);
    renderCatalog();

    if (!silent) {
      showBanner(`✅ Synchronisé avec GitHub (${pagesList.length} outils actifs).`);
    }
  } catch (err) {
    if (!silent) {
      showBanner("⚠️ Impossible de joindre l'API GitHub (affichage de la liste de secours).");
    }
  } finally {
    btnSyncGithub.disabled = false;
    btnSyncGithub.textContent = "🔄 Sync GitHub";
  }
}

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
  previewsEnabled = !previewsEnabled;
  updateToggleBtnLabel();
  renderCatalog();
});

btnToggleHidden.addEventListener("click", () => {
  showHiddenCards = !showHiddenCards;
  renderCatalog();
});

btnResetOrder.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_ORDER_KEY);
  pagesList = sortPagesWithCustomOrder(pagesList);
  updateResetOrderBtn();
  renderCatalog();
  showBanner("↺ Ordre par défaut rétabli.");
});

btnSyncGithub.addEventListener("click", () => syncWithGithub(false));
modalCloseBtn.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", closeModal);
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !previewModal.hidden) closeModal();
});

updateToggleBtnLabel();
updateResetOrderBtn();
renderCatalog();
syncWithGithub(true);
