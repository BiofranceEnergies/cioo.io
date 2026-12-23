const STORAGE_KEY = "cioo_carnet_adresses_v1";

let data = {
  biens: [],
  contacts: []
};

let currentView = "biens";
let searchQuery = "";

// --- Initialisation ---
document.addEventListener("DOMContentLoaded", () => {
  loadFromStorage();
  bindEvents();
  render();
});

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      data.biens = Array.isArray(parsed.biens) ? parsed.biens : [];
      data.contacts = Array.isArray(parsed.contacts) ? parsed.contacts : [];
    }
  } catch (e) {
    console.error("Erreur lecture localStorage", e);
  }
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add("hidden"), 2500);
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugify(str = "") {
  return str.toLowerCase().replace(/\s+/g, "-");
}

// --- Événements ---
function bindEvents() {
  // Onglets
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      btn.classList.add("active");
      currentView = btn.dataset.view;
      document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
      document.getElementById(`view-${currentView}`).classList.add("active");
      render();
    });
  });

  // Recherche
  document.getElementById("search-input").addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    render();
  });

  // Boutons ajout
  document.getElementById("btn-add-bien").addEventListener("click", () => openBienModal());
  document.getElementById("btn-add-contact").addEventListener("click", () => openContactModal());

  // Fermeture modales
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.close).classList.add("hidden");
    });
  });

  // Soumission formulaires
  document.getElementById("form-bien").addEventListener("submit", handleSaveBien);
  document.getElementById("form-contact").addEventListener("submit", handleSaveContact);

  // Suppressions
  document.getElementById("btn-delete-bien").addEventListener("click", handleDeleteBien);
  document.getElementById("btn-delete-contact").addEventListener("click", handleDeleteContact);

  // Export / Import JSON
  document.getElementById("btn-export").addEventListener("click", exportJSON);
  document.getElementById("input-import").addEventListener("change", importJSON);
}

// --- Rendu ---
function render() {
  if (currentView === "biens") {
    renderBiens();
  } else {
    renderContacts();
  }
}

function renderBiens() {
  const container = document.getElementById("biens-list");
  const filtered = data.biens.filter((bien) => {
    if (!searchQuery) return true;
    const matchBien =
      (bien.ref || "").toLowerCase().includes(searchQuery) ||
      (bien.titre || "").toLowerCase().includes(searchQuery) ||
      (bien.statut || "").toLowerCase().includes(searchQuery);
    const linkedContacts = data.contacts.filter((c) => (c.bienIds || []).includes(bien.id));
    const matchContact = linkedContacts.some(
      (c) =>
        (c.nom || "").toLowerCase().includes(searchQuery) ||
        (c.tel || "").toLowerCase().includes(searchQuery) ||
        (c.email || "").toLowerCase().includes(searchQuery)
    );
    return matchBien || matchContact;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">Aucun bien trouvé. Clique sur <strong>+ Nouveau bien</strong> pour démarrer.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((bien) => {
      const linked = data.contacts.filter((c) => (c.bienIds || []).includes(bien.id));
      const contactsHtml =
        linked.length === 0
          ? `<div style="font-size:0.85rem;color:#6b7280;">Aucun contact lié à ce bien.</div>`
          : linked.map((c) => buildContactRow(c, true)).join("");

      return `
        <article class="bien-card">
          <div class="bien-header">
            <div>
              <div class="bien-ref">${escapeHtml(bien.ref)}</div>
              <div class="bien-title">${escapeHtml(bien.titre)}</div>
            </div>
            <div class="bien-meta">
              <span class="badge badge-${slugify(bien.statut)}">${escapeHtml(bien.statut)}</span>
            </div>
          </div>
          <div class="bien-contacts">
            ${contactsHtml}
          </div>
          <div class="bien-footer">
            <button class="action-btn" onclick="openContactModal(null, '${bien.id}')">+ Lier un contact</button>
            <button class="action-btn" onclick="openBienModal('${bien.id}')">Modifier le bien</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderContacts() {
  const container = document.getElementById("contacts-list");
  const filtered = data.contacts.filter((c) => {
    if (!searchQuery) return true;
    const matchSelf =
      (c.nom || "").toLowerCase().includes(searchQuery) ||
      (c.role || "").toLowerCase().includes(searchQuery) ||
      (c.tel || "").toLowerCase().includes(searchQuery) ||
      (c.email || "").toLowerCase().includes(searchQuery) ||
      (c.note || "").toLowerCase().includes(searchQuery);
    const matchBien = (c.bienIds || []).some((id) => {
      const b = data.biens.find((item) => item.id === id);
      return (
        b &&
        ((b.ref || "").toLowerCase().includes(searchQuery) ||
          (b.titre || "").toLowerCase().includes(searchQuery))
      );
    });
    return matchSelf || matchBien;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">Aucun contact trouvé.</div>`;
    return;
  }

  container.innerHTML = filtered.map((c) => buildContactRow(c, false)).join("");
}

function buildContactRow(c, inline) {
  const telClean = (c.tel || "").replace(/\s+/g, "");
  const biensTags = !inline && c.bienIds && c.bienIds.length
    ? `<div class="contact-biens-tags">${c.bienIds
        .map((id) => {
          const b = data.biens.find((x) => x.id === id);
          return b ? `<span class="mini-bien-tag">${escapeHtml(b.ref)} · ${escapeHtml(b.titre)}</span>` : "";
        })
        .join("")}</div>`
    : "";

  return `
    <div class="contact-row ${inline ? "inline" : ""}">
      <div class="contact-info">
        <div class="contact-name">
          <span>${escapeHtml(c.nom)}</span>
          <span class="role-tag role-${slugify(c.role)}">${escapeHtml(c.role)}</span>
        </div>
        ${c.note ? `<div class="contact-note">${escapeHtml(c.note)}</div>` : ""}
        ${biensTags}
      </div>
      <div class="contact-actions">
        ${telClean ? `<a class="action-btn" href="tel:${escapeHtml(telClean)}">Appeler</a>` : ""}
        ${telClean ? `<a class="action-btn" href="sms:${escapeHtml(telClean)}">SMS</a>` : ""}
        ${c.email ? `<button class="action-btn" onclick="copyText('${escapeHtml(c.email)}')">Copier email</button>` : ""}
        <button class="action-btn" onclick="openContactModal('${c.id}')">Modifier</button>
      </div>
    </div>
  `;
}

// --- Actions rapides ---
window.copyText = (text) => {
  navigator.clipboard.writeText(text).then(
    () => showToast("Email copié !"),
    () => showToast("Impossible de copier")
  );
};

// --- Modale Bien ---
window.openBienModal = (id = null) => {
  const modal = document.getElementById("modal-bien");
  const title = document.getElementById("modal-bien-title");
  const delBtn = document.getElementById("btn-delete-bien");

  if (id) {
    const bien = data.biens.find((b) => b.id === id);
    if (!bien) return;
    title.textContent = "Modifier le bien";
    document.getElementById("bien-id").value = bien.id;
    document.getElementById("bien-ref").value = bien.ref || "";
    document.getElementById("bien-titre").value = bien.titre || "";
    document.getElementById("bien-statut").value = bien.statut || "En vente";
    delBtn.classList.remove("hidden");
  } else {
    title.textContent = "Nouveau bien";
    document.getElementById("form-bien").reset();
    document.getElementById("bien-id").value = "";
    delBtn.classList.add("hidden");
  }
  modal.classList.remove("hidden");
};

function handleSaveBien(e) {
  e.preventDefault();
  const id = document.getElementById("bien-id").value;
  const ref = document.getElementById("bien-ref").value.trim();
  const titre = document.getElementById("bien-titre").value.trim();
  const statut = document.getElementById("bien-statut").value;

  if (id) {
    const bien = data.biens.find((b) => b.id === id);
    if (bien) {
      bien.ref = ref;
      bien.titre = titre;
      bien.statut = statut;
    }
    showToast("Bien mis à jour");
  } else {
    data.biens.unshift({ id: generateId("bien"), ref, titre, statut });
    showToast("Bien ajouté");
  }

  saveToStorage();
  document.getElementById("modal-bien").classList.add("hidden");
  render();
}

function handleDeleteBien() {
  const id = document.getElementById("bien-id").value;
  if (!id || !confirm("Supprimer ce bien ? Les contacts associés seront conservés dans l'annuaire.")) return;

  data.biens = data.biens.filter((b) => b.id !== id);
  data.contacts.forEach((c) => {
    c.bienIds = (c.bienIds || []).filter((bid) => bid !== id);
  });

  saveToStorage();
  document.getElementById("modal-bien").classList.add("hidden");
  showToast("Bien supprimé");
  render();
}

// --- Modale Contact ---
window.openContactModal = (id = null, preselectBienId = null) => {
  const modal = document.getElementById("modal-contact");
  const title = document.getElementById("modal-contact-title");
  const delBtn = document.getElementById("btn-delete-contact");
  const cbContainer = document.getElementById("contact-biens-checkboxes");

  let selectedBienIds = [];

  if (id) {
    const contact = data.contacts.find((c) => c.id === id);
    if (!contact) return;
    title.textContent = "Modifier le contact";
    document.getElementById("contact-id").value = contact.id;
    document.getElementById("contact-nom").value = contact.nom || "";
    document.getElementById("contact-role").value = contact.role || "Vendeur";
    document.getElementById("contact-tel").value = contact.tel || "";
    document.getElementById("contact-email").value = contact.email || "";
    document.getElementById("contact-note").value = contact.note || "";
    selectedBienIds = contact.bienIds || [];
    delBtn.classList.remove("hidden");
  } else {
    title.textContent = "Nouveau contact";
    document.getElementById("form-contact").reset();
    document.getElementById("contact-id").value = "";
    if (preselectBienId) selectedBienIds = [preselectBienId];
    delBtn.classList.add("hidden");
  }

  if (data.biens.length === 0) {
    cbContainer.innerHTML = `<span style="font-size:0.83rem;color:#6b7280;">Aucun bien créé pour l'instant.</span>`;
  } else {
    cbContainer.innerHTML = data.biens
      .map(
        (b) => `
      <label class="checkbox-item">
        <input type="checkbox" value="${b.id}" ${selectedBienIds.includes(b.id) ? "checked" : ""}>
        <span><strong>${escapeHtml(b.ref)}</strong> — ${escapeHtml(b.titre)}</span>
      </label>
    `
      )
      .join("");
  }

  modal.classList.remove("hidden");
};

function handleSaveContact(e) {
  e.preventDefault();
  const id = document.getElementById("contact-id").value;
  const nom = document.getElementById("contact-nom").value.trim();
  const role = document.getElementById("contact-role").value;
  const tel = document.getElementById("contact-tel").value.trim();
  const email = document.getElementById("contact-email").value.trim();
  const note = document.getElementById("contact-note").value.trim();
  const bienIds = Array.from(
    document.querySelectorAll("#contact-biens-checkboxes input:checked")
  ).map((el) => el.value);

  if (id) {
    const contact = data.contacts.find((c) => c.id === id);
    if (contact) {
      Object.assign(contact, { nom, role, tel, email, note, bienIds });
    }
    showToast("Contact mis à jour");
  } else {
    data.contacts.unshift({ id: generateId("cnt"), nom, role, tel, email, note, bienIds });
    showToast("Contact ajouté");
  }

  saveToStorage();
  document.getElementById("modal-contact").classList.add("hidden");
  render();
}

function handleDeleteContact() {
  const id = document.getElementById("contact-id").value;
  if (!id || !confirm("Supprimer ce contact ?")) return;

  data.contacts = data.contacts.filter((c) => c.id !== id);
  saveToStorage();
  document.getElementById("modal-contact").classList.add("hidden");
  showToast("Contact supprimé");
  render();
}

// --- Export / Import JSON ---
function exportJSON() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "carnet_adresses.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("carnet_adresses.json exporté");
}

function importJSON(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const parsed = JSON.parse(event.target.result);
      if (Array.isArray(parsed.biens) && Array.isArray(parsed.contacts)) {
        data = parsed;
        saveToStorage();
        render();
        showToast("Carnet importé avec succès");
      } else {
        showToast("Format JSON invalide");
      }
    } catch {
      showToast("Erreur de lecture du JSON");
    }
    e.target.value = "";
  };
  reader.readAsText(file);
}
