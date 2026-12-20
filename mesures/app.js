(() => {
  const STORAGE_KEY = "pp_releve_mesures_v1";

  const DOCS_MEMO_LIST = [
    "Acte de propriété",
    "CNI / Passeport vendeur(s)",
    "Livret de famille / Contrat",
    "Taxe foncière",
    "Facture électricité / gaz",
    "Diagnostics (DDT)",
    "Assainissement (SPANC)",
    "Factures travaux / Permis"
  ];

  const GLAZING_OPTIONS = [
    { label: "Fenêtre", cat: "glazing" },
    { label: "Baie vitrée", cat: "glazing" },
    { label: "Porte-fenêtre", cat: "glazing" },
    { label: "Velux", cat: "glazing" },
    { label: "PVC", cat: "glazing" },
    { label: "Alu", cat: "glazing" },
    { label: "Bois", cat: "glazing" },
    { label: "Simple vitrage", cat: "glazing" },
    { label: "Double vitrage", cat: "glazing" },
    { label: "Triple vitrage", cat: "glazing" },
    { label: "VR Élec", cat: "glazing" },
    { label: "VR Manuel", cat: "glazing" },
    { label: "Volets battants", cat: "glazing" },
    { label: "Sol carrelage", cat: "floor" },
    { label: "Sol parquet massif", cat: "floor" },
    { label: "Sol parquet flottant", cat: "floor" },
    { label: "Sol PVC / Lino", cat: "floor" },
    { label: "Sol moquette", cat: "floor" },
    { label: "Sol tomettes / pierre", cat: "floor" },
    { label: "Sol béton / dalle", cat: "floor" }
  ];

  const TYPE_CYCLE = ["hab", "ann", "pool"];
  const TYPE_LABELS = {
    hab: "Habitable",
    ann: "Annexe",
    pool: "Piscine"
  };

  let state = {
    address: "",
    owner: "",
    date: new Date().toISOString().slice(0, 10),
    notes: "",
    checkedDocs: [],
    rooms: []
  };

  let activeModalRoomId = null;

  // État d'ouverture des cartes (accordéon) : ensemble des IDs dépliés
  const expandedRoomIds = new Set();

  // Éléments DOM
  const propAddress = document.getElementById("propAddress");
  const propOwner = document.getElementById("propOwner");
  const propDate = document.getElementById("propDate");
  const propNotes = document.getElementById("propNotes");
  const docsChecklist = document.getElementById("docsChecklist");
  const roomsList = document.getElementById("roomsList");
  const emptyState = document.getElementById("emptyState");
  const roomCountBadge = document.getElementById("roomCountBadge");
  const btnToggleAll = document.getElementById("btnToggleAll");
  const totalHabEl = document.getElementById("totalHab");
  const totalAnnEl = document.getElementById("totalAnn");
  const totalPoolEl = document.getElementById("totalPool");
  const poolSep = document.getElementById("poolSep");
  const poolTotalItem = document.getElementById("poolTotalItem");

  // Bouton flottant et tiroir d'ajout de pièce
  const fabAddRoom = document.getElementById("fabAddRoom");
  const addRoomDrawer = document.getElementById("addRoomDrawer");
  const btnCloseDrawer = document.getElementById("btnCloseDrawer");

  const photoModal = document.getElementById("photoModal");
  const modalImg = document.getElementById("modalImg");

  // Modale fiche surfaces (PNG)
  const btnAideSurfaces = document.getElementById("btnAideSurfaces");
  const modalSurfaces = document.getElementById("modalSurfaces");
  const btnCloseSurfaces = document.getElementById("btnCloseSurfaces");

  function init() {
    loadFromStorage();
    // Par défaut au chargement, seule la dernière pièce est dépliée
    if (state.rooms.length > 0) {
      expandedRoomIds.add(state.rooms[state.rooms.length - 1].id);
    }
    bindGlobalEvents();
    renderDocsMemo();
    render();
  }

  function loadFromStorage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        state = { ...state, ...parsed };
        if (!Array.isArray(state.checkedDocs)) state.checkedDocs = [];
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

  function openDrawer() {
    if (addRoomDrawer) addRoomDrawer.hidden = false;
  }

  function closeDrawer() {
    if (addRoomDrawer) addRoomDrawer.hidden = true;
  }

  function renderDocsMemo() {
    if (!docsChecklist) return;
    docsChecklist.innerHTML = "";

    DOCS_MEMO_LIST.forEach((docName) => {
      const isChecked = state.checkedDocs.includes(docName);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `doc-pill ${isChecked ? "checked" : ""}`;
      btn.innerHTML = `<span>${isChecked ? "☑" : "☐"}</span><span>${escapeHtml(docName)}</span>`;

      btn.addEventListener("click", () => {
        if (state.checkedDocs.includes(docName)) {
          state.checkedDocs = state.checkedDocs.filter((d) => d !== docName);
        } else {
          state.checkedDocs.push(docName);
        }
        saveToStorage();
        renderDocsMemo();
      });

      docsChecklist.appendChild(btn);
    });
  }

  function bindGlobalEvents() {
    propAddress.addEventListener("input", (e) => { state.address = e.target.value; saveToStorage(); });
    propOwner.addEventListener("input", (e) => { state.owner = e.target.value; saveToStorage(); });
    propDate.addEventListener("change", (e) => { state.date = e.target.value; saveToStorage(); });
    propNotes.addEventListener("input", (e) => { state.notes = e.target.value; saveToStorage(); });

    // Ouverture / fermeture du tiroir d'ajout de pièce
    if (fabAddRoom) fabAddRoom.addEventListener("click", openDrawer);
    if (btnCloseDrawer) btnCloseDrawer.addEventListener("click", closeDrawer);
    if (addRoomDrawer) {
      addRoomDrawer.addEventListener("click", (e) => {
        if (e.target === addRoomDrawer) closeDrawer();
      });
    }

    document.querySelectorAll(".room-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const baseName = btn.dataset.name;
        const type = btn.dataset.type || "hab";
        const autoInc = btn.dataset.inc === "true";
        closeDrawer();
        addRoom(baseName, type, autoInc);
      });
    });

    // Tout plier / Tout déplier
    if (btnToggleAll) {
      btnToggleAll.addEventListener("click", () => {
        const allExpanded = state.rooms.length > 0 && state.rooms.every((r) => expandedRoomIds.has(r.id));
        if (allExpanded) {
          expandedRoomIds.clear();
        } else {
          state.rooms.forEach((r) => expandedRoomIds.add(r.id));
        }
        render();
      });
    }

    document.getElementById("btnPrintPdf").addEventListener("click", prepareAndPrintPdf);
    document.getElementById("btnExportJson").addEventListener("click", exportJson);
    document.getElementById("inputImportJson").addEventListener("change", importJson);

    document.getElementById("btnReset").addEventListener("click", () => {
      if (confirm("Effacer toutes les pièces et démarrer un nouveau bien ?")) {
        state = {
          address: "",
          owner: "",
          date: new Date().toISOString().slice(0, 10),
          notes: "",
          checkedDocs: [],
          rooms: []
        };
        expandedRoomIds.clear();
        propAddress.value = "";
        propOwner.value = "";
        propDate.value = state.date;
        propNotes.value = "";
        saveToStorage();
        renderDocsMemo();
        render();
      }
    });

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

    // Ouverture / fermeture modale fiche surfaces (PNG)
    if (btnAideSurfaces && modalSurfaces && btnCloseSurfaces) {
      btnAideSurfaces.addEventListener("click", () => {
        modalSurfaces.hidden = false;
      });

      btnCloseSurfaces.addEventListener("click", () => {
        modalSurfaces.hidden = true;
      });

      modalSurfaces.addEventListener("click", (e) => {
        if (e.target === modalSurfaces) modalSurfaces.hidden = true;
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (modalSurfaces && !modalSurfaces.hidden) modalSurfaces.hidden = true;
        if (addRoomDrawer && !addRoomDrawer.hidden) closeDrawer();
      }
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
      level: type === "pool" ? "Extérieur" : "RDC",
      surface: "",
      type: type,
      tags: [],
      obs: "",
      photo: null
    };

    // Replier automatiquement les pièces précédentes pour garder la page courte
    expandedRoomIds.clear();
    expandedRoomIds.add(newRoom.id);

    state.rooms.push(newRoom);
    saveToStorage();
    render();

    setTimeout(() => {
      const card = roomsList.querySelector(`[data-room-id="${newRoom.id}"]`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        const surfInput = card.querySelector(".surface-input");
        if (surfInput) surfInput.focus();
      }
    }, 60);
  }

  function updateRoom(id, field, value) {
    const room = state.rooms.find((r) => r.id === id);
    if (!room) return;

    room[field] = value;
    saveToStorage();
    updateTotals();

    // Mettre à jour en direct le bandeau résumé de l'accordéon
    const card = roomsList.querySelector(`[data-room-id="${id}"]`);
    if (card) {
      if (field === "name") {
        const nameEl = card.querySelector(".room-summary-name");
        if (nameEl) nameEl.textContent = value || "Pièce sans nom";
      } else if (field === "level") {
        const lvlEl = card.querySelector(".room-summary-level");
        if (lvlEl) lvlEl.textContent = value;
      } else if (field === "surface") {
        const surfEl = card.querySelector(".room-summary-surface");
        if (surfEl) surfEl.textContent = formatSummarySurface(value);
      }
    }
  }

  function formatSummarySurface(val) {
    const s = parseFloat(String(val).replace(",", "."));
    return !isNaN(s) && s > 0 ? formatFr(s) : "— m²";
  }

  function toggleTag(id, tag) {
    const room = state.rooms.find((r) => r.id === id);
    if (!room) return;
    if (!Array.isArray(room.tags)) room.tags = [];

    if (room.tags.includes(tag)) {
      room.tags = room.tags.filter((t) => t !== tag);
    } else {
      room.tags.push(tag);
    }
    saveToStorage();
    render();
  }

  function deleteRoom(id) {
    state.rooms = state.rooms.filter((r) => r.id !== id);
    expandedRoomIds.delete(id);
    saveToStorage();
    render();
  }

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
    let pool = 0;
    let hasPoolRoom = false;

    state.rooms.forEach((r) => {
      if (r.type === "pool") hasPoolRoom = true;
      const s = parseFloat(String(r.surface).replace(",", "."));
      if (!isNaN(s) && s > 0) {
        if (r.type === "hab") hab += s;
        else if (r.type === "pool") pool += s;
        else ann += s;
      }
    });

    totalHabEl.textContent = formatFr(hab);
    totalAnnEl.textContent = formatFr(ann);
    totalPoolEl.textContent = formatFr(pool);

    const showPool = hasPoolRoom || pool > 0;
    poolSep.hidden = !showPool;
    poolTotalItem.hidden = !showPool;

    roomCountBadge.textContent = state.rooms.length;

    if (btnToggleAll) {
      btnToggleAll.hidden = state.rooms.length === 0;
      const allExpanded = state.rooms.length > 0 && state.rooms.every((r) => expandedRoomIds.has(r.id));
      btnToggleAll.textContent = allExpanded ? "Tout plier" : "Tout déplier";
    }

    return { hab, ann, pool, showPool };
  }

  function render() {
    roomsList.innerHTML = "";
    emptyState.style.display = state.rooms.length === 0 ? "block" : "none";

    state.rooms.forEach((room) => {
      if (!Array.isArray(room.tags)) room.tags = [];

      const isExpanded = expandedRoomIds.has(room.id);
      const card = document.createElement("div");
      const cardClass =
        room.type === "ann" ? "is-annexe" : room.type === "pool" ? "is-pool" : "";
      card.className = `room-card ${cardClass} ${isExpanded ? "" : "is-collapsed"}`;
      card.dataset.roomId = room.id;

      const tagsHtml =
        room.type !== "pool"
          ? `<div class="glazing-tags">
              ${GLAZING_OPTIONS.map((opt) => {
                const isFloor = opt.cat === "floor";
                const isActive = room.tags.includes(opt.label);
                return `<button type="button" class="tag-chip ${isFloor ? "tag-floor" : ""} ${
                  isActive ? "active" : ""
                }" data-tag="${escapeHtml(opt.label)}">${escapeHtml(opt.label)}</button>`;
              }).join("")}
            </div>`
          : "";

      card.innerHTML = `
        <div class="room-summary-bar" role="button" tabindex="0">
          <div class="room-summary-left">
            <span class="room-chevron">▼</span>
            <span class="room-summary-name">${escapeHtml(room.name || "Pièce sans nom")}</span>
            <span class="room-summary-level">${escapeHtml(room.level)}</span>
          </div>
          <div class="room-summary-right">
            ${room.photo ? `<span class="room-summary-photo" title="Photo jointe">📷</span>` : ""}
            <span class="room-summary-surface">${formatSummarySurface(room.surface)}</span>
          </div>
        </div>

        <div class="room-card-body">
          <div class="room-top-row">
            <input type="text" class="room-name-input" value="${escapeHtml(room.name)}" placeholder="Nom de la pièce">
            <select class="room-level-select">
              ${["RDC", "R+1", "R+2", "Combles", "Sous-sol", "Extérieur"]
                .map((lvl) => `<option value="${lvl}" ${room.level === lvl ? "selected" : ""}>${lvl}</option>`)
                .join("")}
            </select>
            <button type="button" class="btn-del-room" title="Supprimer">✕</button>
          </div>

          <div class="room-main-row">
            <div class="surface-box">
              <input type="number" step="0.01" inputmode="decimal" class="surface-input" value="${room.surface}" placeholder="0,00">
              <span class="surface-unit">m²</span>
            </div>
            <button type="button" class="type-toggle ${room.type}">
              ${TYPE_LABELS[room.type] || "Habitable"}
            </button>
            <div class="photo-actions">
              <label class="photo-btn-label" title="Prendre une photo">
                📷 Photo
                <input type="file" accept="image/*" capture="environment" class="photo-input" hidden>
              </label>
              ${room.photo ? `<img src="${room.photo}" class="room-thumb" alt="Aperçu">` : ""}
            </div>
          </div>

          ${tagsHtml}

          <input type="text" class="room-obs-input" value="${escapeHtml(room.obs)}" placeholder="${
            room.type === "pool"
              ? "Ex : 8x4m, liner, traitement sel, volet roulant..."
              : "Autres obs. (placard, exposition, état...)"
          }">
        </div>
      `;

      const summaryBar = card.querySelector(".room-summary-bar");
      summaryBar.addEventListener("click", () => {
        if (expandedRoomIds.has(room.id)) {
          expandedRoomIds.delete(room.id);
        } else {
          expandedRoomIds.add(room.id);
        }
        render();
      });

      const nameInput = card.querySelector(".room-name-input");
      const levelSelect = card.querySelector(".room-level-select");
      const surfInput = card.querySelector(".surface-input");
      const typeBtn = card.querySelector(".type-toggle");
      const obsInput = card.querySelector(".room-obs-input");
      const photoInput = card.querySelector(".photo-input");
      const thumbImg = card.querySelector(".room-thumb");
      const delBtn = card.querySelector(".btn-del-room");

      nameInput.addEventListener("input", (e) => updateRoom(room.id, "name", e.target.value));
      levelSelect.addEventListener("change", (e) => updateRoom(room.id, "level", e.target.value));
      surfInput.addEventListener("input", (e) => updateRoom(room.id, "surface", e.target.value));

      typeBtn.addEventListener("click", () => {
        const idx = TYPE_CYCLE.indexOf(room.type);
        room.type = TYPE_CYCLE[(idx + 1) % TYPE_CYCLE.length];
        saveToStorage();
        render();
      });

      card.querySelectorAll(".tag-chip").forEach((chip) => {
        chip.addEventListener("click", () => toggleTag(room.id, chip.dataset.tag));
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

  function prepareAndPrintPdf() {
    const totals = updateTotals();

    let dateFr = state.date;
    if (state.date && state.date.includes("-")) {
      const parts = state.date.split("-");
      dateFr = `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    document.getElementById("printDate").textContent = dateFr || "-";

    document.getElementById("printTotalHab").textContent = formatFr(totals.hab);
    document.getElementById("printTotalAnn").textContent = formatFr(totals.ann);
    document.getElementById("printTotalPool").textContent = totals.showPool
      ? formatFr(totals.pool)
      : "Aucune";
    document.getElementById("printRoomCount").textContent = state.rooms.length;

    const tbody = document.getElementById("printTableBody");
    tbody.innerHTML = "";

    state.rooms.forEach((r) => {
      const s = parseFloat(String(r.surface).replace(",", "."));
      const surfText = !isNaN(s) && s > 0 ? formatFr(s) : "-";

      const tagsStr = Array.isArray(r.tags) && r.tags.length ? r.tags.join(" • ") : "";
      const fullObs = [tagsStr, r.obs].filter(Boolean).join(" — ") || "-";

      const badgeClass =
        r.type === "hab"
          ? "badge-print-hab"
          : r.type === "pool"
          ? "badge-print-pool"
          : "badge-print-ann";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHtml(r.level)}</strong></td>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td><strong>${surfText}</strong></td>
        <td>
          <span class="${badgeClass}">
            ${TYPE_LABELS[r.type] || "Habitable"}
          </span>
        </td>
        <td>${escapeHtml(fullObs)}</td>
        <td>${r.photo ? `<img src="${r.photo}" class="print-photo" alt="Photo">` : "-"}</td>
      `;
      tbody.appendChild(tr);
    });

    window.print();
  }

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
          if (!Array.isArray(state.checkedDocs)) state.checkedDocs = [];
          expandedRoomIds.clear();
          if (state.rooms.length > 0) {
            expandedRoomIds.add(state.rooms[state.rooms.length - 1].id);
          }
          propAddress.value = state.address || "";
          propOwner.value = state.owner || "";
          propDate.value = state.date || "";
          propNotes.value = state.notes || "";
          saveToStorage();
          renderDocsMemo();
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
