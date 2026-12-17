// === CONFIGURATION ===
const API_URL = 'https://script.google.com/macros/s/AKfycbzFO8WxVljkSJVRTRDgwUg1wHW-I3MTnqlRERfGodga4YvaFfDQ_UBUtCscfGaR7fBg/exec';

const selectEl = document.getElementById('propertySelect');
const refreshBtn = document.getElementById('refreshBtn');
const createBtn = document.getElementById('createBtn');
const newFolderInput = document.getElementById('newFolderName');
const progressSection = document.getElementById('progressSection');
const progressText = document.getElementById('progressText');
const totalFilesText = document.getElementById('totalFilesText');
const progressFill = document.getElementById('progressFill');
const openDocsBtn = document.getElementById('openDocsBtn');
const checklistContainer = document.getElementById('checklistContainer');
const generalGrid = document.getElementById('generalGrid');
const diagGrid = document.getElementById('diagGrid');
const messageEl = document.getElementById('message');

let currentId = '';
let currentDocsUrl = '';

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
    showMessage('Lecture des fichiers dans Documents_Vendeur...');
    const data = await apiGet({ action: 'status', id });
    currentDocsUrl = data.url;
    openDocsBtn.href = data.url;
    totalFilesText.textContent = `${data.totalFiles} fichier(s) dans le dossier`;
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

    const statusText = item.isNA
      ? 'Non applicable'
      : item.count > 0
        ? item.fileNames.join(', ')
        : 'Manquant';

    // Si le PDF est trouvé, le bouton ouvre le fichier ; sinon il ouvre Documents_Vendeur
    const targetUrl = item.fileUrl || currentDocsUrl;
    const btnLabel = item.fileUrl ? 'Voir PDF' : 'Drive';

    tile.innerHTML = `
      <div>
        <div class="tile-title">${item.label}</div>
        <div class="tile-status">${statusText}</div>
      </div>
      <div class="tile-actions">
        <a class="btn-drive" href="${targetUrl}" target="_blank">${btnLabel}</a>
        <button class="btn-na" type="button">${item.isNA ? 'Activer' : 'N/A'}</button>
      </div>
    `;

    tile.querySelector('.btn-na').addEventListener('click', async () => {
      try {
        await apiGet({
          action: 'toggleNA',
          id: currentId,
          key: item.key,
          value: (!item.isNA).toString()
        });
        loadStatus(currentId);
      } catch (err) {
        showMessage('Erreur : ' + err.message);
      }
    });

    if (item.key.includes('_Diag_')) {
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
