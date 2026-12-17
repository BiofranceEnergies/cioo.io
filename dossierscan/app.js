// === CONFIGURATION ===
const API_URL = 'https://script.google.com/macros/s/AKfycbzFO8WxVljkSJVRTRDgwUg1wHW-I3MTnqlRERfGodga4YvaFfDQ_UBUtCscfGaR7fBg/exec';

const LABELS = {
  '01_CNI_Passeport_Vendeur_1': 'CNI / Passeport (Vendeur 1)',
  '02_CNI_Passeport_Vendeur_2': 'CNI / Passeport (Vendeur 2)',
  '03_Acte_Propriete': 'Acte de propriété',
  '04_Livret_Famille': 'Livret de famille',
  '05_Taxe_Fonciere': 'Taxe foncière',
  '06_Facture_Electricite': "Facture d'électricité",
  '07_Contrat_Mariage': 'Contrat de mariage',
  '08_Diag_DPE': 'DPE',
  '09_Diag_Amiante': 'Amiante',
  '10_Diag_Plomb': 'Plomb (CREP)',
  '11_Diag_Electricite': 'Électricité',
  '12_Diag_Gaz': 'Gaz',
  '13_Diag_Termites': 'Termites',
  '14_Diag_ERP': 'ERP',
  '15_Diag_Assainissement': 'Assainissement'
};

const selectEl = document.getElementById('propertySelect');
const refreshBtn = document.getElementById('refreshBtn');
const createBtn = document.getElementById('createBtn');
const newFolderInput = document.getElementById('newFolderName');
const progressSection = document.getElementById('progressSection');
const progressText = document.getElementById('progressText');
const progressFill = document.getElementById('progressFill');
const openRootLink = document.getElementById('openRootLink');
const checklistContainer = document.getElementById('checklistContainer');
const generalGrid = document.getElementById('generalGrid');
const diagGrid = document.getElementById('diagGrid');
const messageEl = document.getElementById('message');

let currentId = '';

function showMessage(text) {
  messageEl.textContent = text;
  messageEl.classList.remove('hidden');
}

function hideMessage() {
  messageEl.classList.add('hidden');
}

async function apiGet(params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${API_URL}?${qs}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
}

async function loadProperties(selectIdAfter = '') {
  try {
    showMessage('Chargement de la liste des dossiers...');
    const data = await apiGet({ action: 'list' });
    selectEl.innerHTML = '<option value="">-- Choisir un bien --</option>';
    data.properties.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      selectEl.appendChild(opt);
    });
    hideMessage();
    if (selectIdAfter) {
      selectEl.value = selectIdAfter;
      loadStatus(selectIdAfter);
    }
  } catch (err) {
    showMessage('Erreur : ' + err.message);
  }
}

async function loadStatus(id) {
  if (!id) {
    progressSection.classList.add('hidden');
    checklistContainer.classList.add('hidden');
    return;
  }
  currentId = id;
  try {
    showMessage('Vérification des sous-dossiers Drive...');
    const data = await apiGet({ action: 'status', id });
    openRootLink.href = data.url;
    renderChecklist(data.items);
    progressSection.classList.remove('hidden');
    checklistContainer.classList.remove('hidden');
    hideMessage();
  } catch (err) {
    showMessage('Erreur : ' + err.message);
  }
}

function renderChecklist(items) {
  generalGrid.innerHTML = '';
  diagGrid.innerHTML = '';

  let done = 0;
  let totalApplicable = 0;

  items.forEach(item => {
    if (!item.isNA) {
      totalApplicable++;
      if (item.count > 0) done++;
    }

    const tile = document.createElement('div');
    tile.className = 'tile';
    if (item.isNA) tile.classList.add('na');
    else if (item.count > 0) tile.classList.add('ok');

    const title = LABELS[item.folderName] || item.folderName;
    const statusText = item.isNA
      ? 'Non applicable'
      : item.count > 0
        ? `${item.count} fichier(s)`
        : 'Manquant';

    tile.innerHTML = `
      <div>
        <div class="tile-title">${title}</div>
        <div class="tile-status">${statusText}</div>
      </div>
      <div class="tile-actions">
        <a class="btn-drive" href="${item.url}" target="_blank">Ouvrir Drive</a>
        <button class="btn-na" type="button">${item.isNA ? 'Activer' : 'N/A'}</button>
      </div>
    `;

    tile.querySelector('.btn-na').addEventListener('click', async () => {
      try {
        await apiGet({
          action: 'toggleNA',
          id: currentId,
          folder: item.folderName,
          value: (!item.isNA).toString()
        });
        loadStatus(currentId);
      } catch (err) {
        showMessage('Erreur : ' + err.message);
      }
    });

    if (item.folderName.includes('_Diag_')) {
      diagGrid.appendChild(tile);
    } else {
      generalGrid.appendChild(tile);
    }
  });

  const pct = totalApplicable > 0 ? Math.round((done / totalApplicable) * 100) : 100;
  progressText.textContent = `${done} / ${totalApplicable} pièces (${pct}%)`;
  progressFill.style.width = `${pct}%`;
}

selectEl.addEventListener('change', () => loadStatus(selectEl.value));
refreshBtn.addEventListener('click', () => {
  if (currentId) loadStatus(currentId);
  else loadProperties();
});

createBtn.addEventListener('click', async () => {
  const name = newFolderInput.value.trim();
  if (!name) return;
  try {
    showMessage(`Création du dossier "${name}"...`);
    const created = await apiGet({ action: 'create', name });
    newFolderInput.value = '';
    await loadProperties(created.id);
  } catch (err) {
    showMessage('Erreur : ' + err.message);
  }
});

loadProperties();
