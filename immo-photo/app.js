const STORAGE_LOGOS_KEY = "immophoto_logos_v2";
const STORAGE_DEFAULT_LOGO_KEY = "immophoto_default_logo_id";
const LEGACY_LOGO_KEY = "immophoto_logo_dataurl";

const state = {
  photos: [], // { id, file, url, room, retouched, brightness, contrast, saturation, sharpness, dhash, duplicateOf, logoId }
  logos: [], // { id, name, dataUrl, opacity, size }
  defaultLogoId: localStorage.getItem(STORAGE_DEFAULT_LOGO_KEY) || null,
  logoImgs: new Map(), // id -> HTMLImageElement
};

// Éléments DOM
const seoTypeInput = document.getElementById("seoType");
const seoCityInput = document.getElementById("seoCity");
const maxWidthSelect = document.getElementById("maxWidth");
const jpegQualitySelect = document.getElementById("jpegQuality");
const blurThresholdInput = document.getElementById("blurThreshold");
const blurThresholdValue = document.getElementById("blurThresholdValue");
const dupThresholdInput = document.getElementById("dupThreshold");
const dupThresholdValue = document.getElementById("dupThresholdValue");

const logoInput = document.getElementById("logoInput");
const logoListEl = document.getElementById("logoList");
const logoStatus = document.getElementById("logoStatus");
const activeLogoNameLabel = document.getElementById("activeLogoNameLabel");
const activeLogoNameLabel2 = document.getElementById("activeLogoNameLabel2");

const logoOpacityInput = document.getElementById("logoOpacity");
const opacityValue = document.getElementById("opacityValue");
const logoSizeInput = document.getElementById("logoSize");
const sizeValue = document.getElementById("sizeValue");
const applyWatermarkCheckbox = document.getElementById("applyWatermark");
const excludeCoverCheckbox = document.getElementById("excludeCover");

const dropZone = document.getElementById("dropZone");
const photoInput = document.getElementById("photoInput");
const toolbar = document.getElementById("toolbar");
const summaryText = document.getElementById("summaryText");
const btnRemoveDuplicates = document.getElementById("btnRemoveDuplicates");
const dupCountEl = document.getElementById("dupCount");
const btnRemoveBlurry = document.getElementById("btnRemoveBlurry");
const blurryCountEl = document.getElementById("blurryCount");
const btnClearPhotos = document.getElementById("btnClearPhotos");
const photoGrid = document.getElementById("photoGrid");
const btnExportZip = document.getElementById("btnExportZip");
const exportCount = document.getElementById("exportCount");
const toastEl = document.getElementById("toast");

// Utilitaires
function slugify(str) {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function showToast(msg, duration = 2600) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toastEl.hidden = true;
  }, duration);
}

function buildFilename(index, room) {
  const type = slugify(seoTypeInput.value) || "bien";
  const city = slugify(seoCityInput.value) || "ville";
  const num = String(index + 1).padStart(2, "0");
  const roomSlug = slugify(room);
  return roomSlug ? `${type}-${city}-${num}-${roomSlug}.jpg` : `${type}-${city}-${num}.jpg`;
}

function buildFilterString(photo) {
  return `brightness(${photo.brightness}%) contrast(${photo.contrast}%) saturate(${photo.saturation}%)`;
}

function saveLogos() {
  try {
    localStorage.setItem(STORAGE_LOGOS_KEY, JSON.stringify(state.logos));
    if (state.defaultLogoId) {
      localStorage.setItem(STORAGE_DEFAULT_LOGO_KEY, state.defaultLogoId);
    } else {
      localStorage.removeItem(STORAGE_DEFAULT_LOGO_KEY);
    }
  } catch (err) {
    console.error(err);
    showToast("Espace local insuffisant pour mémoriser ce logo");
  }
}

function getLogoById(id) {
  return state.logos.find((l) => l.id === id) || null;
}

function getDefaultLogo() {
  return getLogoById(state.defaultLogoId) || state.logos[0] || null;
}

function resolveLogoForPhoto(photo, index) {
  if (!applyWatermarkCheckbox.checked) return null;
  if (excludeCoverCheckbox.checked && index === 0) return null;
  if (photo.logoId === "none") return null;
  if (photo.logoId && photo.logoId !== "default") {
    return getLogoById(photo.logoId) || getDefaultLogo();
  }
  return getDefaultLogo();
}

function syncActiveLogoSliders() {
  const active = getDefaultLogo();
  if (!active) {
    activeLogoNameLabel.textContent = "aucun";
    activeLogoNameLabel2.textContent = "aucun";
    logoOpacityInput.disabled = true;
    logoSizeInput.disabled = true;
    logoOpacityInput.value = 35;
    logoSizeInput.value = 35;
    opacityValue.textContent = "35 %";
    sizeValue.textContent = "35 %";
    return;
  }

  activeLogoNameLabel.textContent = active.name;
  activeLogoNameLabel2.textContent = active.name;
  logoOpacityInput.disabled = false;
  logoSizeInput.disabled = false;
  logoOpacityInput.value = active.opacity;
  logoSizeInput.value = active.size;
  opacityValue.textContent = `${active.opacity} %`;
  sizeValue.textContent = `${active.size} %`;
}

function renderLogoLibrary() {
  logoListEl.innerHTML = "";
  const count = state.logos.length;

  if (count === 0) {
    logoStatus.textContent = "Aucun logo mémorisé";
    syncActiveLogoSliders();
    return;
  }

  logoStatus.textContent = `${count} logo${count > 1 ? "s" : ""} mémorisé${count > 1 ? "s" : ""} — clique pour définir par défaut`;

  state.logos.forEach((logo) => {
    const isDefault = logo.id === state.defaultLogoId;
    const chip = document.createElement("div");
    chip.className = `logo-chip${isDefault ? " is-default" : ""}`;
    chip.title = isDefault
      ? `${logo.name} (logo par défaut)`
      : `Définir "${logo.name}" comme logo par défaut`;

    chip.innerHTML = `
      <img class="logo-chip-thumb" src="${logo.dataUrl}" alt="" />
      <div class="logo-chip-info">
        <span class="logo-chip-name">${logo.name.replace(/</g, "&lt;")}</span>
        <span class="logo-chip-meta">${logo.opacity}% • ${logo.size}%${isDefault ? " • défaut" : ""}</span>
      </div>
      <button type="button" class="logo-chip-del" title="Supprimer ce logo">✕</button>
    `;

    chip.addEventListener("click", (e) => {
      if (e.target.closest(".logo-chip-del")) return;
      state.defaultLogoId = logo.id;
      saveLogos();
      renderLogoLibrary();
      renderGrid();
    });

    chip.querySelector(".logo-chip-del").addEventListener("click", (e) => {
      e.stopPropagation();
      state.logos = state.logos.filter((l) => l.id !== logo.id);
      state.logoImgs.delete(logo.id);
      state.photos.forEach((p) => {
        if (p.logoId === logo.id) p.logoId = "default";
      });
      if (state.defaultLogoId === logo.id) {
        state.defaultLogoId = state.logos[0]?.id || null;
      }
      saveLogos();
      renderLogoLibrary();
      renderGrid();
      showToast(`Logo "${logo.name}" supprimé`);
    });

    logoListEl.appendChild(chip);
  });

  syncActiveLogoSliders();
}

// Analyse combinée : netteté (variance du Laplacien) + empreinte dHash (64 bits)
async function analyzeImage(file) {
  const img = await loadImageFromFile(file);

  // 1. Score de netteté
  const sampleW = 320;
  const sampleH = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * sampleW));
  const canvas = document.createElement("canvas");
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, sampleW, sampleH);

  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
  const gray = new Float32Array(sampleW * sampleH);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const lap =
        gray[idx - sampleW] +
        gray[idx + sampleW] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }
  const mean = count ? sum / count : 0;
  const sharpness = count ? Math.round(sumSq / count - mean * mean) : 0;

  // 2. Empreinte dHash (9x8 pixels)
  const hCanvas = document.createElement("canvas");
  hCanvas.width = 9;
  hCanvas.height = 8;
  const hCtx = hCanvas.getContext("2d", { willReadFrequently: true });
  hCtx.drawImage(img, 0, 0, 9, 8);
  const hData = hCtx.getImageData(0, 0, 9, 8).data;

  let dhash = "";
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i1 = (y * 9 + x) * 4;
      const i2 = (y * 9 + x + 1) * 4;
      const g1 = 0.299 * hData[i1] + 0.587 * hData[i1 + 1] + 0.114 * hData[i1 + 2];
      const g2 = 0.299 * hData[i2] + 0.587 * hData[i2 + 1] + 0.114 * hData[i2 + 2];
      dhash += g1 > g2 ? "1" : "0";
    }
  }

  return { sharpness, dhash };
}

function hammingDistance(h1, h2) {
  if (!h1 || !h2 || h1.length !== h2.length) return 64;
  let dist = 0;
  for (let i = 0; i < h1.length; i++) {
    if (h1[i] !== h2[i]) dist++;
  }
  return dist;
}

// Marque les doublons en gardant systématiquement la photo la plus nette
function detectDuplicates() {
  const maxDist = Number(dupThresholdInput.value);
  state.photos.forEach((p) => {
    p.duplicateOf = null;
  });

  for (let i = 0; i < state.photos.length; i++) {
    const a = state.photos[i];
    if (!a.dhash || a.duplicateOf !== null) continue;

    const cluster = [i];
    for (let j = i + 1; j < state.photos.length; j++) {
      const b = state.photos[j];
      if (!b.dhash || b.duplicateOf !== null) continue;
      if (hammingDistance(a.dhash, b.dhash) <= maxDist) {
        cluster.push(j);
      }
    }

    if (cluster.length > 1) {
      let bestIdx = cluster[0];
      for (const idx of cluster) {
        const sBest = state.photos[bestIdx].sharpness ?? -1;
        const sCurr = state.photos[idx].sharpness ?? -1;
        if (sCurr > sBest) bestIdx = idx;
      }
      for (const idx of cluster) {
        if (idx !== bestIdx) {
          state.photos[idx].duplicateOf = bestIdx + 1;
        }
      }
    }
  }
}

// Gestion des logos
function loadLogoImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

async function initLogos() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_LOGOS_KEY) || "[]");
    if (Array.isArray(saved)) {
      state.logos = saved;
    }
  } catch {
    state.logos = [];
  }

  // Migration automatique depuis l'ancien logo unique
  const legacyUrl = localStorage.getItem(LEGACY_LOGO_KEY);
  if (state.logos.length === 0 && legacyUrl) {
    const id = crypto.randomUUID();
    state.logos.push({
      id,
      name: "Logo 1",
      dataUrl: legacyUrl,
      opacity: 35,
      size: 35,
    });
    state.defaultLogoId = id;
    localStorage.removeItem(LEGACY_LOGO_KEY);
    saveLogos();
  }

  if (state.logos.length > 0 && !getLogoById(state.defaultLogoId)) {
    state.defaultLogoId = state.logos[0].id;
    saveLogos();
  }

  for (const logo of state.logos) {
    try {
      const img = await loadLogoImage(logo.dataUrl);
      state.logoImgs.set(logo.id, img);
    } catch {
      // Ignore un logo corrompu
    }
  }

  renderLogoLibrary();
}

logoInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const cleanName = file.name.replace(/\.[^.]+$/, "").trim() || `Logo ${state.logos.length + 1}`;

  const reader = new FileReader();
  reader.onload = async (ev) => {
    const dataUrl = ev.target.result;
    try {
      const img = await loadLogoImage(dataUrl);
      const id = crypto.randomUUID();
      const logo = {
        id,
        name: cleanName,
        dataUrl,
        opacity: 35,
        size: 35,
      };
      state.logos.push(logo);
      state.logoImgs.set(id, img);
      state.defaultLogoId = id;
      saveLogos();
      renderLogoLibrary();
      renderGrid();
      showToast(`Logo "${cleanName}" ajouté et défini par défaut`);
    } catch {
      showToast("Impossible de lire ce fichier logo");
    }
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

// Import des photos + analyse flou & doublons
async function addFiles(fileList) {
  const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;

  const added = [];
  for (const file of files) {
    const photo = {
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
      room: "",
      retouched: false,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      sharpness: null,
      dhash: null,
      duplicateOf: null,
      logoId: "default", // "default" | "none" | <logo.id>
    };
    state.photos.push(photo);
    added.push(photo);
  }
  renderGrid();

  for (const photo of added) {
    try {
      const result = await analyzeImage(photo.file);
      photo.sharpness = result.sharpness;
      photo.dhash = result.dhash;
    } catch {
      photo.sharpness = 999;
      photo.dhash = null;
    }
  }
  renderGrid();
}

photoInput.addEventListener("change", (e) => {
  addFiles(e.target.files);
  e.target.value = "";
});

["dragenter", "dragover"].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
  });
});

dropZone.addEventListener("drop", (e) => {
  addFiles(e.dataTransfer.files);
});

btnClearPhotos.addEventListener("click", () => {
  state.photos.forEach((p) => URL.revokeObjectURL(p.url));
  state.photos = [];
  renderGrid();
});

btnRemoveDuplicates.addEventListener("click", () => {
  detectDuplicates();
  const toRemove = state.photos.filter((p) => p.duplicateOf !== null);
  toRemove.forEach((p) => URL.revokeObjectURL(p.url));
  state.photos = state.photos.filter((p) => p.duplicateOf === null);
  renderGrid();
  showToast(`${toRemove.length} doublon${toRemove.length > 1 ? "s" : ""} écarté${toRemove.length > 1 ? "s" : ""}`);
});

btnRemoveBlurry.addEventListener("click", () => {
  const threshold = Number(blurThresholdInput.value);
  const toRemove = state.photos.filter((p) => p.sharpness !== null && p.sharpness < threshold);
  toRemove.forEach((p) => URL.revokeObjectURL(p.url));
  state.photos = state.photos.filter((p) => p.sharpness === null || p.sharpness >= threshold);
  renderGrid();
  showToast(`${toRemove.length} photo${toRemove.length > 1 ? "s" : ""} floue${toRemove.length > 1 ? "s" : ""} écartée${toRemove.length > 1 ? "s" : ""}`);
});

// Mise à jour dynamique des réglages
[seoTypeInput, seoCityInput, applyWatermarkCheckbox, excludeCoverCheckbox].forEach((el) => {
  el.addEventListener("input", renderGrid);
  el.addEventListener("change", renderGrid);
});

blurThresholdInput.addEventListener("input", () => {
  blurThresholdValue.textContent = blurThresholdInput.value;
  renderGrid();
});

dupThresholdInput.addEventListener("input", () => {
  dupThresholdValue.textContent = dupThresholdInput.value;
  renderGrid();
});

logoOpacityInput.addEventListener("input", () => {
  const active = getDefaultLogo();
  if (!active) return;
  active.opacity = Number(logoOpacityInput.value);
  opacityValue.textContent = `${active.opacity} %`;
  saveLogos();
  renderLogoLibrary();
  renderGrid();
});

logoSizeInput.addEventListener("input", () => {
  const active = getDefaultLogo();
  if (!active) return;
  active.size = Number(logoSizeInput.value);
  sizeValue.textContent = `${active.size} %`;
  saveLogos();
  renderLogoLibrary();
  renderGrid();
});

// Rendu de la grille
function renderGrid() {
  detectDuplicates();

  const count = state.photos.length;
  const threshold = Number(blurThresholdInput.value);
  const blurryCount = state.photos.filter((p) => p.sharpness !== null && p.sharpness < threshold).length;
  const dupCount = state.photos.filter((p) => p.duplicateOf !== null).length;

  toolbar.hidden = count === 0;
  summaryText.textContent = `${count} photo${count > 1 ? "s" : ""}`;
  exportCount.textContent = String(count);
  btnExportZip.disabled = count === 0;

  btnRemoveDuplicates.hidden = dupCount === 0;
  dupCountEl.textContent = String(dupCount);

  btnRemoveBlurry.hidden = blurryCount === 0;
  blurryCountEl.textContent = String(blurryCount);

  photoGrid.innerHTML = "";
  const defaultLogo = getDefaultLogo();

  state.photos.forEach((photo, index) => {
    const card = document.createElement("article");
    const isBlurry = photo.sharpness !== null && photo.sharpness < threshold;
    const isWarn = photo.sharpness !== null && !isBlurry && photo.sharpness < threshold * 1.4;
    const isDup = photo.duplicateOf !== null;

    card.className = `photo-card${isBlurry ? " is-blurry" : ""}${isDup ? " is-duplicate" : ""}`;

    const appliedLogo = resolveLogoForPhoto(photo, index);
    const filename = buildFilename(index, photo.room);
    const filterCss = buildFilterString(photo);
    const hasAdjust =
      photo.brightness !== 100 || photo.contrast !== 100 || photo.saturation !== 100;

    let sharpnessBadge = `<span class="photo-badge-sharpness badge-warn">Analyse…</span>`;
    if (photo.sharpness !== null) {
      if (isBlurry) {
        sharpnessBadge = `<span class="photo-badge-sharpness badge-blur" title="Score : ${photo.sharpness}">Floue (${photo.sharpness})</span>`;
      } else if (isWarn) {
        sharpnessBadge = `<span class="photo-badge-sharpness badge-warn" title="Score : ${photo.sharpness}">Limite (${photo.sharpness})</span>`;
      } else {
        sharpnessBadge = `<span class="photo-badge-sharpness badge-ok" title="Score : ${photo.sharpness}">Net (${photo.sharpness})</span>`;
      }
    }

    const logoOptionsHtml = [
      `<option value="default"${photo.logoId === "default" ? " selected" : ""}>Logo : Défaut${defaultLogo ? ` (${defaultLogo.name.replace(/</g, "&lt;")})` : ""}</option>`,
      ...state.logos.map(
        (l) =>
          `<option value="${l.id}"${photo.logoId === l.id ? " selected" : ""}>Logo : ${l.name.replace(/</g, "&lt;")} (${l.opacity}% / ${l.size}%)</option>`
      ),
      `<option value="none"${photo.logoId === "none" ? " selected" : ""}>Logo : Aucun</option>`,
    ].join("");

    card.innerHTML = `
      <div class="photo-thumb-wrap">
        <img class="photo-img" src="${photo.url}" alt="" loading="lazy" style="filter:${filterCss};" />
        ${
          appliedLogo
            ? `<img class="photo-watermark-preview" src="${appliedLogo.dataUrl}" alt="" style="opacity:${appliedLogo.opacity / 100}; width:${appliedLogo.size}%;" />`
            : ""
        }
        <span class="photo-badge-index">#${String(index + 1).padStart(2, "0")}${
          index === 0 ? " • Couverture" : ""
        }</span>
        ${sharpnessBadge}
        ${
          isDup
            ? `<span class="photo-badge-dup">Doublon de #${String(photo.duplicateOf).padStart(2, "0")}</span>`
            : ""
        }
        ${
          photo.retouched
            ? `<span class="photo-badge-ai">Photo retouchée / rénovation virtuelle</span>`
            : ""
        }
      </div>
      <div class="photo-meta">
        <div class="photo-filename">${filename}</div>
        <input type="text" placeholder="Pièce (ex. salon, cuisine, jardin)" value="${photo.room.replace(/"/g, "&quot;")}" />
        <select class="photo-logo-select">${logoOptionsHtml}</select>
        <div class="photo-actions">
          <label class="checkbox-label">
            <input type="checkbox" ${photo.retouched ? "checked" : ""} />
            Retouchée IA
          </label>
          <div class="move-btns">
            <button type="button" class="icon-btn btn-up" ${index === 0 ? "disabled" : ""} title="Monter">◀</button>
            <button type="button" class="icon-btn btn-down" ${index === count - 1 ? "disabled" : ""} title="Descendre">▶</button>
            <button type="button" class="icon-btn danger btn-del" title="Supprimer">✕</button>
          </div>
        </div>
        <details class="photo-adjust"${hasAdjust ? " open" : ""}>
          <summary>Éclaircir / Ajuster${hasAdjust ? " •" : ""}</summary>
          <div class="adjust-controls">
            <label>
              Luminosité : <strong class="val-bright">${photo.brightness} %</strong>
              <input type="range" class="range-bright" min="60" max="150" value="${photo.brightness}" />
            </label>
            <label>
              Contraste : <strong class="val-contrast">${photo.contrast} %</strong>
              <input type="range" class="range-contrast" min="70" max="140" value="${photo.contrast}" />
            </label>
            <label>
              Saturation : <strong class="val-sat">${photo.saturation} %</strong>
              <input type="range" class="range-sat" min="50" max="150" value="${photo.saturation}" />
            </label>
            <div class="adjust-btns">
              <button type="button" class="icon-btn btn-auto">Auto</button>
              <button type="button" class="icon-btn btn-reset">Réinitialiser</button>
            </div>
          </div>
        </details>
      </div>
    `;

    const roomInput = card.querySelector('input[type="text"]');
    const filenameEl = card.querySelector(".photo-filename");
    roomInput.addEventListener("input", (e) => {
      photo.room = e.target.value;
      filenameEl.textContent = buildFilename(index, photo.room);
    });

    const logoSelect = card.querySelector(".photo-logo-select");
    logoSelect.addEventListener("change", (e) => {
      photo.logoId = e.target.value;
      renderGrid();
    });

    const retouchedCb = card.querySelector('input[type="checkbox"]');
    retouchedCb.addEventListener("change", (e) => {
      photo.retouched = e.target.checked;
      renderGrid();
    });

    card.querySelector(".btn-up").addEventListener("click", () => {
      [state.photos[index - 1], state.photos[index]] = [state.photos[index], state.photos[index - 1]];
      renderGrid();
    });

    card.querySelector(".btn-down").addEventListener("click", () => {
      [state.photos[index + 1], state.photos[index]] = [state.photos[index], state.photos[index + 1]];
      renderGrid();
    });

    card.querySelector(".btn-del").addEventListener("click", () => {
      URL.revokeObjectURL(photo.url);
      state.photos.splice(index, 1);
      renderGrid();
    });

    const imgEl = card.querySelector(".photo-img");
    const rBright = card.querySelector(".range-bright");
    const rContrast = card.querySelector(".range-contrast");
    const rSat = card.querySelector(".range-sat");
    const vBright = card.querySelector(".val-bright");
    const vContrast = card.querySelector(".val-contrast");
    const vSat = card.querySelector(".val-sat");

    const syncFilter = () => {
      imgEl.style.filter = buildFilterString(photo);
      vBright.textContent = `${photo.brightness} %`;
      vContrast.textContent = `${photo.contrast} %`;
      vSat.textContent = `${photo.saturation} %`;
    };

    rBright.addEventListener("input", (e) => {
      photo.brightness = Number(e.target.value);
      syncFilter();
    });
    rContrast.addEventListener("input", (e) => {
      photo.contrast = Number(e.target.value);
      syncFilter();
    });
    rSat.addEventListener("input", (e) => {
      photo.saturation = Number(e.target.value);
      syncFilter();
    });

    card.querySelector(".btn-auto").addEventListener("click", () => {
      photo.brightness = 112;
      photo.contrast = 106;
      photo.saturation = 108;
      rBright.value = photo.brightness;
      rContrast.value = photo.contrast;
      rSat.value = photo.saturation;
      syncFilter();
    });

    card.querySelector(".btn-reset").addEventListener("click", () => {
      photo.brightness = 100;
      photo.contrast = 100;
      photo.saturation = 100;
      rBright.value = 100;
      rContrast.value = 100;
      rSat.value = 100;
      syncFilter();
    });

    photoGrid.appendChild(card);
  });
}

// Rendu haute qualité sur Canvas
function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

async function renderPhotoBlob(photo, index) {
  const img = await loadImageFromFile(photo.file);
  const maxW = Number(maxWidthSelect.value);
  const quality = Number(jpegQualitySelect.value);

  let width = img.naturalWidth;
  let height = img.naturalHeight;
  if (maxW > 0 && width > maxW) {
    height = Math.round((height * maxW) / width);
    width = maxW;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.filter = buildFilterString(photo);
  ctx.drawImage(img, 0, 0, width, height);
  ctx.filter = "none";

  // Filigrane centré (spécifique à la photo ou défaut)
  const appliedLogo = resolveLogoForPhoto(photo, index);
  const logoImg = appliedLogo ? state.logoImgs.get(appliedLogo.id) : null;

  if (appliedLogo && logoImg) {
    const opacity = appliedLogo.opacity / 100;
    const sizeRatio = appliedLogo.size / 100;
    const wmW = width * sizeRatio;
    const wmH = (logoImg.naturalHeight / logoImg.naturalWidth) * wmW;
    const x = (width - wmW) / 2;
    const y = (height - wmH) / 2;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(logoImg, x, y, wmW, wmH);
    ctx.restore();
  }

  // Mention légale si photo retouchée / Google Flow
  if (photo.retouched) {
    const text = "Photo retouchée / rénovation virtuelle";
    const fontSize = Math.max(14, Math.round(width * 0.018));
    ctx.save();
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const metrics = ctx.measureText(text);
    const padX = Math.round(fontSize * 0.7);
    const padY = Math.round(fontSize * 0.45);
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + padY * 2;
    const margin = Math.round(fontSize * 0.8);
    const bx = width - boxW - margin;
    const by = height - boxH - margin;

    ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + padX, by + boxH / 2);
    ctx.restore();
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

// Export ZIP
btnExportZip.addEventListener("click", async () => {
  if (!state.photos.length) return;
  btnExportZip.disabled = true;
  btnExportZip.textContent = "Génération en cours...";

  try {
    const zip = new JSZip();
    for (let i = 0; i < state.photos.length; i++) {
      const photo = state.photos[i];
      const blob = await renderPhotoBlob(photo, i);
      const name = buildFilename(i, photo.room);
      zip.file(name, blob);
    }

    const zipName = `${slugify(seoTypeInput.value) || "bien"}-${slugify(seoCityInput.value) || "photos"}-immophoto.zip`;
    const content = await zip.generateAsync({ type: "blob" });

    const a = document.createElement("a");
    a.href = URL.createObjectURL(content);
    a.download = zipName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    showToast(`ZIP prêt : ${zipName}`);
  } catch (err) {
    console.error(err);
    showToast("Erreur pendant la génération du ZIP");
  } finally {
    btnExportZip.disabled = false;
    btnExportZip.innerHTML = `Exporter le ZIP (<span id="exportCount">${state.photos.length}</span>)`;
  }
});

initLogos();
