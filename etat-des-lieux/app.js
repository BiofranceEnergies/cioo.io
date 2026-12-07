const STORAGE_KEY = 'pp_etat_des_lieux_2026_v1';

// Ajuste automatiquement la hauteur de tous les champs multi-lignes
function autoResizeAllTextareas() { 
  document.querySelectorAll('textarea.auto-grow').forEach(ta => {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  });
}

// Synchronise la date de visite vers les dates des signatures si elles sont vides
function syncVisitDateToSignatures() {
  const visitDate = (document.querySelector('[name="visite_date"]').value || '').trim();
  if (!visitDate) return;
  ['acquereur_date', 'conseiller_date', 'vendeur_date'].forEach(fieldName => {
    const el = document.querySelector(`[name="${fieldName}"]`);
    if (el && !el.value.trim()) {
      el.value = visitDate;
    }
  });
}

// Met à jour dynamiquement le pied de page avec l'adresse et la date de visite
function updateFooterSummary() {
  const adresse = (document.querySelector('[name="bien_adresse"]').value || '').trim();
  const ville = (document.querySelector('[name="bien_ville"]').value || '').trim();
  const dateVisite = (document.querySelector('[name="visite_date"]').value || '').trim();
  const footerEl = document.getElementById('footerSummary');
  if (!footerEl) return;

  let parts = ['État des lieux'];
  if (adresse || ville) parts.push([adresse, ville].filter(Boolean).join(' '));
  if (dateVisite) parts.push(`(${dateVisite})`);
  footerEl.textContent = parts.join(' - ');
}

// Collecte toutes les données du formulaire en objet JSON
function getFormData() {
  const form = document.getElementById('etatLieuxForm');
  const data = {
    _meta: {
      type: 'etat-des-lieux-pp',
      version: '2026.1',
      updatedAt: new Date().toISOString()
    },
    fields: {}
  };

  const elements = form.querySelectorAll('input, textarea, select');
  elements.forEach(el => {
    if (!el.name) return;
    if (el.type === 'checkbox') {
      data.fields[el.name] = el.checked;
    } else {
      data.fields[el.name] = el.value;
    }
  });
  return data;
}

// Applique un objet JSON au formulaire
function setFormData(data) {
  if (!data || !data.fields) return;
  const form = document.getElementById('etatLieuxForm');

  const elements = form.querySelectorAll('input, textarea, select');
  elements.forEach(el => {
    if (!el.name || !(el.name in data.fields)) return;
    if (el.type === 'checkbox') {
      el.checked = Boolean(data.fields[el.name]);
    } else {
      el.value = data.fields[el.name] || '';
    }
  });

  updateFooterSummary();
  autoResizeAllTextareas();
  saveToLocalStorage();
}

// Sauvegarde automatique dans le navigateur
function saveToLocalStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getFormData()));
  } catch (e) {}
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      setFormData(JSON.parse(raw));
    } else {
      autoResizeAllTextareas();
    }
  } catch (e) {}
  updateFooterSummary();
}

// Export fichier JSON
function exportJSON() {
  const data = getFormData();
  const ville = (data.fields.bien_ville || 'Bien').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const dateStr = (data.fields.visite_date || '').trim().replace(/[^0-9]/g, '-');
  const suffix = dateStr ? `${ville}_${dateStr}` : ville;
  const filename = `Etat_des_Lieux_PP_${suffix}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Import fichier JSON
function importJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const json = JSON.parse(e.target.result);
      setFormData(json);
    } catch (err) {
      alert("Erreur lors de la lecture du fichier JSON : " + err.message);
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// Export HTML autonome figé avec les valeurs saisies (intègre CSS pour partage)
async function exportStandaloneHTML() {
  const clone = document.documentElement.cloneNode(true);
  const origElements = document.querySelectorAll('input, textarea');
  const cloneElements = clone.querySelectorAll('input, textarea');

  origElements.forEach((el, idx) => {
    const target = cloneElements[idx];
    if (!target) return;
    if (el.tagName === 'TEXTAREA') {
      target.textContent = el.value;
      target.style.height = el.style.height;
    } else if (el.type === 'checkbox') {
      if (el.checked) target.setAttribute('checked', 'checked');
      else target.removeAttribute('checked');
    } else {
      target.setAttribute('value', el.value);
    }
  });

  try {
    const cssResp = await fetch('style.css');
    if (cssResp.ok) {
      const cssText = await cssResp.text();
      const linkTag = clone.querySelector('link[href="style.css"]');
      if (linkTag) {
        const styleTag = document.createElement('style');
        styleTag.textContent = cssText;
        linkTag.replaceWith(styleTag);
      }
    }
  } catch (e) {}

  const scriptTag = clone.querySelector('script[src="app.js"]');
  if (scriptTag) scriptTag.remove();

  const toolbar = clone.querySelector('.toolbar');
  if (toolbar) toolbar.remove();
  clone.querySelector('body').style.paddingTop = '14px';

  const ville = (document.querySelector('[name="bien_ville"]').value || 'Bien').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const htmlContent = '<!DOCTYPE html>\n' + clone.outerHTML;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Etat_des_Lieux_PP_${ville}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

// Bascule Mode Lecture / Édition
function toggleReadOnly() {
  document.body.classList.toggle('read-only');
  const btn = document.getElementById('btnReadOnly');
  if (document.body.classList.contains('read-only')) {
    btn.innerHTML = '✏️ Mode Édition';
    btn.classList.remove('btn-secondary');
    btn.classList.add('btn-primary');
  } else {
    btn.innerHTML = '👁️ Mode Lecture';
    btn.classList.remove('btn-primary');
    btn.classList.add('btn-secondary');
  }
}

// Remise à zéro vierge
function resetForm() {
  if (!confirm("Effacer les champs de l'état des lieux pour repartir d'une fiche vierge ?")) return;
  document.getElementById('etatLieuxForm').reset();
  autoResizeAllTextareas();
  localStorage.removeItem(STORAGE_KEY);
  updateFooterSummary();
}

// Écouteurs d'événements
document.addEventListener('DOMContentLoaded', () => {
  loadFromLocalStorage();
  const form = document.getElementById('etatLieuxForm');
  const visitInput = document.querySelector('[name="visite_date"]');

  if (visitInput) {
    visitInput.addEventListener('change', () => {
      syncVisitDateToSignatures();
      saveToLocalStorage();
    });
  }

  form.addEventListener('input', () => {
    autoResizeAllTextareas();
    updateFooterSummary();
    saveToLocalStorage();
  });
  form.addEventListener('change', () => {
    autoResizeAllTextareas();
    updateFooterSummary();
    saveToLocalStorage();
  });
  window.addEventListener('resize', autoResizeAllTextareas);
});
