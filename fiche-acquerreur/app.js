const STORAGE_KEY = 'pp_fiche_acquereur_2026_v1';

// Parsing montant numérique tolérant espaces et virgules
function parseEuro(val) {
  if (!val) return 0;
  const cleaned = String(val).replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatEuro(num) {
  if (!num) return '';
  return Math.round(num).toLocaleString('fr-FR');
}

// Calcul automatique du TOTAL A FINANCER
function calculerTotal() {
  const pv = parseEuro(document.getElementById('prix_vente').value);
  const hon = parseEuro(document.getElementById('honoraires_ttc').value);
  const notaire = parseEuro(document.getElementById('frais_notaire').value);
  const total = pv + hon + notaire;
  document.getElementById('total_a_financer').value = total > 0 ? formatEuro(total) : '';
  saveToLocalStorage();
}

// Collecte toutes les données du formulaire en objet JSON
function getFormData() {
  const form = document.getElementById('ficheAcquereurForm');
  const data = {
    _meta: {
      type: 'fiche-acquereur-tracfin-pp',
      version: '2026.1',
      updatedAt: new Date().toISOString(),
      showAgentStrip: document.getElementById('agentStrip').style.display !== 'none'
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
  const form = document.getElementById('ficheAcquereurForm');

  if (data._meta && typeof data._meta.showAgentStrip === 'boolean') {
    document.getElementById('agentStrip').style.display = data._meta.showAgentStrip ? 'flex' : 'none';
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
    }
  } catch (e) {}
}

// Export fichier JSON
function exportJSON() {
  const data = getFormData();
  const acq1 = (data.fields.acq1_nom || 'Acquereur').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Fiche_Acquereur_TRACFIN_${acq1}.json`;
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

// Export HTML autonome figé avec les valeurs saisies (intègre CSS/JS pour partage client)
async function exportStandaloneHTML() {
  const clone = document.documentElement.cloneNode(true);
  const origInputs = document.querySelectorAll('input, textarea');
  const cloneInputs = clone.querySelectorAll('input, textarea');

  origInputs.forEach((el, idx) => {
    const target = cloneInputs[idx];
    if (!target) return;
    if (el.type === 'checkbox') {
      if (el.checked) target.setAttribute('checked', 'checked');
      else target.removeAttribute('checked');
    } else if (el.tagName === 'TEXTAREA') {
      target.textContent = el.value;
    } else {
      target.setAttribute('value', el.value);
    }
  });

  // Embarquer style.css inline dans l'export figé pour que le fichier exporté reste 100% autonome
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

  const acq1 = (document.querySelector('[name="acq1_nom"]').value || 'Client').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const htmlContent = '<!DOCTYPE html>\n' + clone.outerHTML;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Fiche_Acquereur_TRACFIN_${acq1}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

// Afficher / Masquer bandeau conseiller
function toggleAgentStrip() {
  const strip = document.getElementById('agentStrip');
  strip.style.display = (strip.style.display === 'none') ? 'flex' : 'none';
  saveToLocalStorage();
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
  if (!confirm("Effacer tous les champs pour repartir d'une fiche acquéreur vierge ?")) return;
  document.getElementById('ficheAcquereurForm').reset();
  localStorage.removeItem(STORAGE_KEY);
}

// Écouteurs d'événements
document.addEventListener('DOMContentLoaded', () => {
  loadFromLocalStorage();
  document.getElementById('ficheAcquereurForm').addEventListener('input', saveToLocalStorage);
  document.getElementById('ficheAcquereurForm').addEventListener('change', saveToLocalStorage);
});
