(() => {
  const STORAGE_KEY = "pp_releve_mesures_v1";

  let state = {
    address: "",
    owner: "",
    date: new Date().toISOString().slice(0, 10),
    notes: "",
    rooms: []
  };

  let activeModalRoomId = null;

  // Éléments DOM
  const propAddress = document.getElementById("propAddress");
  const propOwner = document.getElementById("propOwner");
  const propDate = document.getElementById("propDate");
  const propNotes = document.getElementById("propNotes");
  const roomsList = document.getElementById("roomsList");
  const emptyState = document.getElementById("emptyState");
  const roomCountBadge = document.getElementById("roomCountBadge");
  const totalHabEl = document.getElementById("totalHab");
  const totalAnnEl = document.getElementById("totalAnn");

  const photoModal = document.getElementById("photoModal");
  const modalImg = document.getElementById("modalImg");

  // Initialisation
  function init() {
    loadFromStorage();
    bindGlobalEvents();
    render();
  }

  function loadFromStorage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        state = { ...state, ...parsed };
      }
    } catch (e) {
      console.warn("Impossible de lire le stockage local :", e);
    }
    propAddress.value = state.address || "";
    propOwner.value = state.owner || "";
    propDate.value = state.date || new Date().toISOString().slice(0, 10);
    propNotes.value = state.notes || "";
  }

  function saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      alert("⚠️ Mémoire du navigateur pleine (trop de photos). Exportez le dossier en JSON.");
    }
  }

  function bindGlobalEvents() {
    propAddress.addEventListener("input", (e) => { state.address = e.target.value; saveToStorage(); });
    propOwner.addEventListener("input", (e) => { state.owner = e.target.value; saveToStorage(); });
    propDate.addEventListener("change", (e) => { state.date = e.target.value; saveToStorage(); });
    propNotes.addEventListener("input", (e) => { state.notes = e.target.value; saveToStorage(); });

    // Boutons d'ajout rapide de pièces
    document.querySelectorAll(".room-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const baseName = btn.dataset.name;
        const type = btn.dataset.type || "hab";
        const autoInc = btn.dataset.inc === "true";
        addRoom(baseName, type, autoInc);
      });
    });

    // Export PDF / Impression
    document.getElementById("btnPrintPdf").addEventListener("click", prepareAndPrintPdf);

    // Export JSON
    document.getElementById("btnExportJson").addEventListener("click", exportJson);

    // Import JSON
    document.getElementById("inputImportJson").addEventListener("change", importJson);

    // Réinitialiser
    document.getElementById("btnReset").addEventListener("click", () => {
      if (confirm("Effacer toutes les pièces et démarrer un nouveau bien ?")) {
        state = {
          address: "",
          owner: "",
          date: new Date().toISOString().slice(0, 10),
          notes: "",
          rooms: []
        };
        propAddress.value = "";
        propOwner.value = "";
        propDate.value = state.date;
        propNotes.value = "";
        saveToStorage();
        render();
      }
    });

    // Modale Photo
    document.getElementById("btnCloseModal").addEventListener("click", () => {
      photoModal.hidden = true;
      activeModalRoomId = null;
    });

    document.getElementById("btnDeleteModalPhoto").addEventListener("click", () => {
      if (!activeModalRoomId) return;
      const room = state.rooms.find((r) => r.id === activeModalRoomId);
      if (room) {
        room.photo = null;
        saveToStorage();
        render();
      }
      photoModal.hidden = true;
      activeModalRoomId = null;
    });
  }

  function addRoom(baseName, type, autoInc) {
    let finalName = baseName;
    if (autoInc) {
      const existingCount = state.rooms.filter((r) =>
        r.name.toLowerCase().startsWith(baseName.toLowerCase())
      ).length;
      finalName = `${baseName} ${existingCount + 1}`;
    }

    const newRoom = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: finalName,
      level: "RDC",
      length: "",
      width: "",
      surface: "",
      type: type, // 'hab' ou 'ann'
      obs: "",
      photo: null
    };

    state.rooms.push(newRoom);
    saveToStorage();
    render();

    // Défilement doux vers la nouvelle pièce ajoutée
    setTimeout(() => {
      const cards = document.querySelectorAll(".room-card");
      if (cards.length) {
        cards[cards.length - 1].scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);
  }

  function updateRoom(id, field, value) {
    const room = state.rooms.find((r) => r.id === id);
    if (!room) return;

    room[field] = value;

    // Recalcul automatique L x l -> surface
    if (field === "length" || field === "width") {
      const l = parseFloat(String(room.length).replace(",", "."));
      const w = parseFloat(String(room.width).replace(",", "."));
      if (!isNaN(l) && !isNaN(w) && l > 0 && w > 0) {
        room.surface = (l * w).toFixed(2);
      }
    }

    saveToStorage();
    updateTotals();
  }

  function deleteRoom(id) {
    state.rooms = state.rooms.filter((r) => r.id !== id);
    saveToStorage();
    render();
  }

  // Compression photo automatique (max 800px, JPEG 0.72 -> ~90 Ko)
  function handlePhotoCapture(id, file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const MAX_SIZE = 800;
        let width = img.width;
        let height = img.height;

        if (width > height && width > MAX_SIZE) {
          height = Math.round((height * MAX_SIZE) / width);
          width = MAX_SIZE;
        } else if (height >= width && height > MAX_SIZE) {
          width = Math.round((width * MAX_SIZE) / height);
          height = MAX_SIZE;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.72);
        const room = state.rooms.find((r) => r.id === id);
        if (room) {
          room.photo = compressedDataUrl;
          saveToStorage();
          render();
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }

  function formatFr(num) {
    return num.toFixed(2).replace(".", ",") + " m²";
  }

  function updateTotals() {
    let hab = 0;
    let ann = 0;

    state.rooms.forEach((r) => {
      const s = parseFloat(String(r.surface).replace(",", "."));
      if (!isNaN(s) && s > 0) {
        if (r.type === "hab") hab += s;
        else ann += s;
      }
    });

    totalHabEl.textContent = formatFr(hab);
    totalAnnEl.textContent = formatFr(ann);
    roomCountBadge.textContent = state.rooms.length;

    return { hab, ann, total: hab + ann };
  }

  function render() {
    roomsList.innerHTML = "";
    emptyState.style.display = state.rooms.length === 0 ? "block" : "none";

    state.rooms.forEach((room) => {
      const card = document.createElement("div");
      card.className = `room-card ${room.type === "ann" ? "is-annexe" : ""}`;

      card.innerHTML = `
        <div class="room-top-row">
          <input type="text" class="room-name-input" value="${escapeHtml(room.name)}" placeholder="Nom de la pièce">
          <select class="room-level-select">
            ${["RDC", "R+1", "R+2", "Combles", "Sous-sol", "Extérieur"]
              .map((lvl) => `<option value="${lvl}" ${room.level === lvl ? "selected" : ""}>${lvl}</option>`)
              .join("")}
          </select>
          <button type="button" class="btn-del-room" title="Supprimer">✕</button>
        </div>

        <div class="room-measure-row">
          <div class="dim-box">
            <span>Long. (m)</span>
            <input type="number" step="0.01" inputmode="decimal" class="len-input" value="${room.length}" placeholder="0.00">
          </div>
          <span class="math-sign">×</span>
          <div class="dim-box">
            <span>Larg. (m)</span>
            <input type="number" step="0.01" inputmode="decimal" class="wid-input" value="${room.width}" placeholder="0.00">
          </div>
          <span class="math-sign">=</span>
          <div class="dim-box">
            <span>Surface (m²)</span>
            <input type="number" step="0.01" inputmode="decimal" class="surface-input" value="${room.surface}" placeholder="0.00">
          </div>
        </div>

        <div class="room-bottom-row">
          <button type="button" class="type-toggle ${room.type}">
            ${room.type === "hab" ? "Habitable" : "Annexe"}
          </button>
          <input type="text" class="room-obs-input" value="${escapeHtml(room.obs)}" placeholder="Obs. (sol, placard, expo...)">
          <label class="photo-btn-label" title="Prendre une photo">
            📷
            <input type="file" accept="image/*" capture="environment" class="photo-input" hidden>
          </label>
          ${room.photo ? `<img src="${room.photo}" class="room-thumb" alt="Aperçu">` : ""}
        </div>
      `;

      // Événements de la carte
      const nameInput = card.querySelector(".room-name-input");
      const levelSelect = card.querySelector(".room-level-select");
      const lenInput = card.querySelector(".len-input");
      const widInput = card.querySelector(".wid-input");
      const surfInput = card.querySelector(".surface-input");
      const typeBtn = card.querySelector(".type-toggle");
      const obsInput = card.querySelector(".room-obs-input");
      const photoInput = card.querySelector(".photo-input");
      const thumbImg = card.querySelector(".room-thumb");
      const delBtn = card.querySelector(".btn-del-room");

      nameInput.addEventListener("input", (e) => updateRoom(room.id, "name", e.target.value));
      levelSelect.addEventListener("change", (e) => updateRoom(room.id, "level", e.target.value));

      lenInput.addEventListener("input", (e) => {
        updateRoom(room.id, "length", e.target.value);
        surfInput.value = room.surface;
      });

      widInput.addEventListener("input", (e) => {
        updateRoom(room.id, "width", e.target.value);
        surfInput.value = room.surface;
      });

      surfInput.addEventListener("input", (e) => {
        updateRoom(room.id, "surface", e.target.value);
      });

      typeBtn.addEventListener("click", () => {
        room.type = room.type === "hab" ? "ann" : "hab";
        saveToStorage();
        render();
      });

      obsInput.addEventListener("input", (e) => updateRoom(room.id, "obs", e.target.value));

      photoInput.addEventListener("change", (e) => {
        if (e.target.files && e.target.files[0]) {
          handlePhotoCapture(room.id, e.target.files[0]);
        }
      });

      if (thumbImg) {
        thumbImg.addEventListener("click", () => {
          activeModalRoomId = room.id;
          modalImg.src = room.photo;
          photoModal.hidden = false;
        });
      }

      delBtn.addEventListener("click", () => deleteRoom(room.id));

      roomsList.appendChild(card);
    });

    updateTotals();
  }

  // Préparation du tableau PDF et déclenchement impression
  function prepareAndPrintPdf() {
    const totals = updateTotals();

    // Formatage date FR
    let dateFr = state.date;
    if (state.date && state.date.includes("-")) {
      const parts = state.date.split("-");
      dateFr = `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    document.getElementById("printDate").textContent = dateFr || "-";

    document.getElementById("printTotalHab").textContent = formatFr(totals.hab);
    document.getElementById("printTotalAnn").textContent = formatFr(totals.ann);
    document.getElementById("printTotalAll").textContent = formatFr(totals.total);
    document.getElementById("printRoomCount").textContent = state.rooms.length;

    const tbody = document.getElementById("printTableBody");
    tbody.innerHTML = "";

    state.rooms.forEach((r) => {
      const s = parseFloat(String(r.surface).replace(",", "."));
      const surfText = !isNaN(s) && s > 0 ? formatFr(s) : "-";
      const dimText =
        r.length && r.width
          ? `${String(r.length).replace(".", ",")} × ${String(r.width).replace(".", ",")} m`
          : "Saisie directe";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHtml(r.level)}</strong></td>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td>${dimText}</td>
        <td><strong>${surfText}</strong></td>
        <td>
          <span class="${r.type === "hab" ? "badge-print-hab" : "badge-print-ann"}">
            ${r.type === "hab" ? "Habitable" : "Annexe"}
          </span>
        </td>
        <td>${escapeHtml(r.obs || "-")}</td>
        <td>${r.photo ? `<img src="${r.photo}" class="print-photo" alt="Photo">` : "-"}</td>
      `;
      tbody.appendChild(tr);
    });

    window.print();
  }

  // Export / Import JSON pour sauvegarde Drive
  function exportJson() {
    const slug = (state.address || "releve-surfaces")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const filename = `mesures_${slug}_${state.date || "bien"}.json`;

    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJson(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (parsed && Array.isArray(parsed.rooms)) {
          state = parsed;
          propAddress.value = state.address || "";
          propOwner.value = state.owner || "";
          propDate.value = state.date || "";
          propNotes.value = state.notes || "";
          saveToStorage();
          render();
        } else {
          alert("Fichier JSON non reconnu.");
        }
      } catch (err) {
        alert("Erreur lors de la lecture du fichier JSON.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  init();
})();
