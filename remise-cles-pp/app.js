const STORAGE_KEY = 'pp_remise_cles_2026_v1';

// Ajuste automatiquement la hauteur de tous les champs multi-lignes
function autoResizeAllTextareas() {
  document.querySelectorAll('textarea.auto-grow').forEach(ta => {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  });
}

// Affiche ou masque le 3e bloc de signature (2e acquéreur)
function updateSignatureLayout() {
  const toggle = document.getElementById('toggleAcq2Sig');
  const grid = document.getElementById('signaturesGrid');
  const colAcq2 = document.getElementById('sigColAcq2');
  if (!toggle || !grid || !colAcq2) return;

  if (toggle.checked) {
    colAcq2.style.display = 'flex';
    grid.classList.remove('two-cols');
  } else {
    colAcq2.style.display = 'none';
    grid.classList.add('two-cols');
  }
  saveToLocalStorage();
}

// Met à jour dynamiquement le pied de page avec l'adresse et le dossier
function updateFooterSummary() {
  const adresse = (document.querySelector('[name="bien_adresse_courte"]').value || '').trim();
  const dossier = (document.querySelector('[name="dossier_objet"]').value || '').trim();
  const footerEl = document.getElementById('footerSummary');
  if (!footerEl) return;

  let parts = ['Attestation de remise des clés'];
  if (adresse) parts.push(adresse);
  if (dossier) parts.push(`(${dossier})`);
  footerEl.textContent = parts.join(' - ');
}

// Collecte toutes les données du formulaire en objet JSON
function getFormData() {
  const form = document.getElementById('remiseClesForm');
  const toggleAcq2 = document.getElementById('toggleAcq2Sig');
  const data = {
    _meta: {
      type: 'remise-cles-pp',
      version: '2026.1',
      hasSecondAcqSignature: toggleAcq2 ? toggleAcq2.checked : false,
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
  const form = document.getElementById('remiseClesForm');
  const toggleAcq2 = document.getElementById('toggleAcq2Sig');

  if (toggleAcq2 && data._meta && typeof data._meta.hasSecondAcqSignature === 'boolean') {
    toggleAcq2.checked = data._meta.hasSecondAcqSignature;
  }

  const elements = form.querySelectorAll('input, textarea, select');
  elements.forEach(el => {
    if (!el.name || !(el.name in data.fields)) return;
    if (el.type === 'checkbox') {
      el.checked = Boolean(data.fields[el.name]);
    } else {
      el.value = data.fields[el.name] || '';
    }
  });

  updateSignatureLayout();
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
      updateSignatureLayout();
      autoResizeAllTextareas();
    }
  } catch (e) {}
  updateFooterSummary();
}

// Export fichier JSON
function exportJSON() {
  const data = getFormData();
  const adresse = (data.fields.bien_adresse_courte || 'Bien').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Attestation_Remise_Cles_PP_${adresse}.json`;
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

  const adresse = (document.querySelector('[name="bien_adresse_courte"]').value || 'Bien').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const htmlContent = '<!DOCTYPE html>\n' + clone.outerHTML;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Attestation_Remise_Cles_PP_${adresse}.html`;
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
  if (!confirm("Effacer les champs du dossier pour repartir d'une attestation vierge ?")) return;
  document.getElementById('remiseClesForm').reset();
  const toggleAcq2 = document.getElementById('toggleAcq2Sig');
  if (toggleAcq2) toggleAcq2.checked = false;
  updateSignatureLayout();
  autoResizeAllTextareas();
  localStorage.removeItem(STORAGE_KEY);
  updateFooterSummary();
}

// Écouteurs d'événements
document.addEventListener('DOMContentLoaded', () => {
  loadFromLocalStorage();
  const form = document.getElementById('remiseClesForm');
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
