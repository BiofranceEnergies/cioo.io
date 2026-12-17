const fileInput = document.getElementById('jsonFile');
const jsonText = document.getElementById('jsonText');
const fillBtn = document.getElementById('fillBtn');
const statusDiv = document.getElementById('status');

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  jsonText.value = await file.text();
  statusDiv.textContent = `Fichier chargé : ${file.name}`;
});

fillBtn.addEventListener('click', async () => {
  let data;
  try {
    data = JSON.parse(jsonText.value);
  } catch (err) {
    statusDiv.textContent = '❌ JSON invalide : vérifie la syntaxe.';
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  statusDiv.textContent = 'Injection en cours...';

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: fillIziConnect,
      args: [data]
    });

    const best = results.map(r => r.result).filter(Boolean).sort((a, b) => b.filled - a.filled)[0];
    if (best && best.filled > 0) {
      statusDiv.textContent = `✅ ${best.filled} champ(s) rempli(s) ! Vérifie puis clique sur Enregistrer.`;
    } else {
      statusDiv.textContent = '⚠️ Aucun champ trouvé. Es-tu bien sur la page d’édition d’un bien IziConnect ?';
    }
  } catch (err) {
    statusDiv.textContent = '❌ Erreur : ' + err.message;
  }
});

function fillIziConnect(data) {
  let filled = 0;

  function setElementValue(el, value) {
    if (!el || value === undefined || value === null || value === '') return false;

    if (el.type === 'checkbox') {
      const checked = Boolean(value);
      if (el.checked !== checked) {
        el.checked = checked;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }

    if (el.tagName === 'SELECT') {
      const target = String(value).trim().toLowerCase();
      const option = [...el.options].find(
        o => o.value.toLowerCase() === target || o.text.trim().toLowerCase() === target
      ) || [...el.options].find(
        o => o.text.trim().toLowerCase().includes(target)
      );
      if (option) {
        el.value = option.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    }

    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function findEl(key) {
    return document.querySelector(`[name="${key}"]`) || document.getElementById(key);
  }

  // 1. Meta (statut, type, web)
  if (data.meta) {
    if (data.meta.reference && setElementValue(findEl('products_model'), data.meta.reference)) filled++;
    if (data.meta.statut_label && setElementValue(findEl('C_121'), data.meta.statut_label)) filled++;
    if (data.meta.type_bien_label && setElementValue(findEl('C_27'), data.meta.type_bien_label)) filled++;
    if (typeof data.meta.web_actif === 'boolean' && setElementValue(findEl('cmn-toggle-products_status'), data.meta.web_actif)) filled++;
  }

  // 2. Champs principaux, vendeur, pub, diffusion
  for (const section of ['champs', 'vendeur', 'pub', 'diffusion']) {
    if (!data[section]) continue;
    for (const [key, val] of Object.entries(data[section])) {
      if (setElementValue(findEl(key), val)) filled++;
    }
  }

  // 3. Pièces (lignes 0 à 29)
  if (Array.isArray(data.pieces)) {
    data.pieces.slice(0, 30).forEach((p, i) => {
      if (setElementValue(findEl(`niveau_${i}`), p.niveau)) filled++;
      if (setElementValue(findEl(`piece_${i}`), p.piece)) filled++;
      if (setElementValue(findEl(`surface_${i}`), p.surface)) filled++;
      if (setElementValue(findEl(`exposition_${i}`), p.exposition)) filled++;
      if (setElementValue(findEl(`situation_${i}`), p.situation)) filled++;
      if (setElementValue(findEl(`commentaires_${i}`), p.commentaires)) filled++;
    });
  }

  return { filled };
}
