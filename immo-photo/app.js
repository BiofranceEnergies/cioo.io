const STORAGE_LOGO_KEY = "immophoto_logo_dataurl";

const state = {
  photos: [], // { id, file, url, room, retouched, brightness, contrast, saturation, sharpness }
  logoDataUrl: localStorage.getItem(STORAGE_LOGO_KEY) || null,
  logoImg: null,
};

// Éléments DOM
const seoTypeInput = document.getElementById("seoType");
const seoCityInput = document.getElementById("seoCity");
const maxWidthSelect = document.getElementById("maxWidth");
const jpegQualitySelect = document.getElementById("jpegQuality");
const blurThresholdInput = document.getElementById("blurThreshold");
const blurThresholdValue = document.getElementById("blurThresholdValue");

const logoInput = document.getElementById("logoInput");
const btnClearLogo = document.getElementById("btnClearLogo");
const logoPreview = document.getElementById("logoPreview");
const logoStatus = document.getElementById("logoStatus");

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

// Détection de netteté (variance du Laplacien sur miniature niveaux de gris)
async function computeSharpness(file) {
  const img = await loadImageFromFile(file);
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

  if (count === 0) return 0;
  const mean = sum / count;
  return Math.round(sumSq / count - mean * mean);
}

// Gestion du logo
function loadLogoImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

async function initLogo() {
  if (state.logoDataUrl) {
    try {
      state.logoImg = await loadLogoImage(state.logoDataUrl);
      logoPreview.src = state.logoDataUrl;
      logoPreview.hidden = false;
      btnClearLogo.hidden = false;
      logoStatus.textContent = "Logo mémorisé";
    } catch {
      state.logoDataUrl = null;
      state.logoImg = null;
      localStorage.removeItem(STORAGE_LOGO_KEY);
    }
  }
}

logoInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    state.logoDataUrl = ev.target.result;
    localStorage.setItem(STORAGE_LOGO_KEY, state.logoDataUrl);
    await initLogo();
    renderGrid();
    showToast("Logo enregistré pour tes prochains imports");
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

btnClearLogo.addEventListener("click", () => {
  state.logoDataUrl = null;
  state.logoImg = null;
  localStorage.removeItem(STORAGE_LOGO_KEY);
  logoPreview.hidden = true;
  btnClearLogo.hidden = true;
  logoStatus.textContent = "Aucun logo chargé";
  renderGrid();
});

// Import des photos + analyse de flou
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
      sharpness: null, // null = analyse en cours
    };
    state.photos.push(photo);
    added.push(photo);
  }
  renderGrid();

  for (const photo of added) {
    try {
      photo.sharpness = await computeSharpness(photo.file);
    } catch {
      photo.sharpness = 999;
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

logoOpacityInput.addEventListener("input", () => {
  opacityValue.textContent = `${logoOpacityInput.value} %`;
  renderGrid();
});

logoSizeInput.addEventListener("input", () => {
  sizeValue.textContent = `${logoSizeInput.value} %`;
  renderGrid();
});

// Rendu de la grille
function renderGrid() {
  const count = state.photos.length;
  const threshold = Number(blurThresholdInput.value);
  const blurryCount = state.photos.filter((p) => p.sharpness !== null && p.sharpness < threshold).length;

  toolbar.hidden = count === 0;
  summaryText.textContent = `${count} photo${count > 1 ? "s" : ""}`;
  exportCount.textContent = String(count);
  btnExportZip.disabled = count === 0;

  btnRemoveBlurry.hidden = blurryCount === 0;
  blurryCountEl.textContent = String(blurryCount);

  photoGrid.innerHTML = "";
  const useWatermark = applyWatermarkCheckbox.checked && Boolean(state.logoDataUrl);
  const excludeCover = excludeCoverCheckbox.checked;
  const opacity = Number(logoOpacityInput.value) / 100;
  const sizePct = Number(logoSizeInput.value);

  state.photos.forEach((photo, index) => {
    const card = document.createElement("article");
    const isBlurry = photo.sharpness !== null && photo.sharpness < threshold;
    const isWarn = photo.sharpness !== null && !isBlurry && photo.sharpness < threshold * 1.4;
    card.className = `photo-card${isBlurry ? " is-blurry" : ""}`;

    const showWm = useWatermark && !(excludeCover && index === 0);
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

    card.innerHTML = `
      <div class="photo-thumb-wrap">
        <img class="photo-img" src="${photo.url}" alt="" loading="lazy" style="filter:${filterCss};" />
        ${
          showWm
            ? `<img class="photo-watermark-preview" src="${state.logoDataUrl}" alt="" style="opacity:${opacity}; width:${sizePct}%;" />`
            : ""
        }
        <span class="photo-badge-index">#${String(index + 1).padStart(2, "0")}${
          index === 0 ? " • Couverture" : ""
        }</span>
        ${sharpnessBadge}
        ${
          photo.retouched
            ? `<span class="photo-badge-ai">Photo retouchée / rénovation virtuelle</span>`
            : ""
        }
      </div>
      <div class="photo-meta">
        <div class="photo-filename">${filename}</div>
        <input type="text" placeholder="Pièce (ex. salon, cuisine, jardin)" value="${photo.room.replace(/"/g, "&quot;")}" />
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

  // Filigrane centré
  const shouldWatermark =
    applyWatermarkCheckbox.checked &&
    state.logoImg &&
    !(excludeCoverCheckbox.checked && index === 0);

  if (shouldWatermark) {
    const opacity = Number(logoOpacityInput.value) / 100;
    const sizeRatio = Number(logoSizeInput.value) / 100;
    const wmW = width * sizeRatio;
    const wmH = (state.logoImg.naturalHeight / state.logoImg.naturalWidth) * wmW;
    const x = (width - wmW) / 2;
    const y = (height - wmH) / 2;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(state.logoImg, x, y, wmW, wmH);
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

initLogo();
