const STORAGE_LOGO_KEY = "immophoto_logo_dataurl";

const state = {
  photos: [], // { id, file, url, room, retouched }
  logoDataUrl: localStorage.getItem(STORAGE_LOGO_KEY) || null,
  logoImg: null,
};

// Éléments DOM
const seoTypeInput = document.getElementById("seoType");
const seoCityInput = document.getElementById("seoCity");
const maxWidthSelect = document.getElementById("maxWidth");
const jpegQualitySelect = document.getElementById("jpegQuality");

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

// Import des photos
function addFiles(fileList) {
  const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  for (const file of files) {
    state.photos.push({
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
      room: "",
      retouched: false,
    });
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

// Mise à jour dynamique des réglages
[seoTypeInput, seoCityInput, applyWatermarkCheckbox, excludeCoverCheckbox].forEach((el) => {
  el.addEventListener("input", renderGrid);
  el.addEventListener("change", renderGrid);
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
  toolbar.hidden = count === 0;
  summaryText.textContent = `${count} photo${count > 1 ? "s" : ""}`;
  exportCount.textContent = String(count);
  btnExportZip.disabled = count === 0;

  photoGrid.innerHTML = "";
  const useWatermark = applyWatermarkCheckbox.checked && Boolean(state.logoDataUrl);
  const excludeCover = excludeCoverCheckbox.checked;
  const opacity = Number(logoOpacityInput.value) / 100;
  const sizePct = Number(logoSizeInput.value);

  state.photos.forEach((photo, index) => {
    const card = document.createElement("article");
    card.className = "photo-card";

    const showWm = useWatermark && !(excludeCover && index === 0);
    const filename = buildFilename(index, photo.room);

    card.innerHTML = `
      <div class="photo-thumb-wrap">
        <img class="photo-img" src="${photo.url}" alt="" loading="lazy" />
        ${
          showWm
            ? `<img class="photo-watermark-preview" src="${state.logoDataUrl}" alt="" style="opacity:${opacity}; width:${sizePct}%;" />`
            : ""
        }
        <span class="photo-badge-index">#${String(index + 1).padStart(2, "0")}${
          index === 0 ? " • Couverture" : ""
        }</span>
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

  ctx.drawImage(img, 0, 0, width, height);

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
