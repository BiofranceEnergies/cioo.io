const STORAGE_KEY = 'cioo_gemini_api_key';
const MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite'
];

const apiKeyInput = document.getElementById('apiKeyInput');
const toggleKeyBtn = document.getElementById('toggleKeyBtn');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const keyStatus = document.getElementById('keyStatus');

const docTitleInput = document.getElementById('docTitle');
const docDateInput = document.getElementById('docDate');

const dropZone = document.getElementById('dropZone');
const audioInput = document.getElementById('audioInput');
const fileInfo = document.getElementById('fileInfo');
const fileNameEl = document.getElementById('fileName');
const fileSizeEl = document.getElementById('fileSize');
const audioPlayer = document.getElementById('audioPlayer');
const clearFileBtn = document.getElementById('clearFileBtn');

const processBtn = document.getElementById('processBtn');
const loader = document.getElementById('loader');
const loaderText = document.getElementById('loaderText');
const errorBox = document.getElementById('errorBox');

const resultSection = document.getElementById('resultSection');
const reportTitle = document.getElementById('reportTitle');
const reportDate = document.getElementById('reportDate');
const reportFile = document.getElementById('reportFile');
const summaryContent = document.getElementById('summaryContent');
const transcriptContent = document.getElementById('transcriptContent');

const copySummaryBtn = document.getElementById('copySummaryBtn');
const copyTranscriptBtn = document.getElementById('copyTranscriptBtn');
const printBtn = document.getElementById('printBtn');

let selectedFile = null;
let audioObjectUrl = null;

// Initialisation
(function init() {
  const savedKey = localStorage.getItem(STORAGE_KEY);
  if (savedKey) {
    apiKeyInput.value = savedKey;
    keyStatus.textContent = 'Clé enregistrée en local';
  }
  const today = new Date().toISOString().split('T')[0];
  docDateInput.value = today;
})();

// Gestion de la clé API
toggleKeyBtn.addEventListener('click', () => {
  apiKeyInput.type = apiKeyInput.type === 'password' ? 'text' : 'password';
});

saveKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    localStorage.removeItem(STORAGE_KEY);
    keyStatus.textContent = 'Clé supprimée';
    keyStatus.style.color = '#6b7280';
    return;
  }
  localStorage.setItem(STORAGE_KEY, key);
  keyStatus.textContent = 'Clé enregistrée en local';
  keyStatus.style.color = '#059669';
});

// Sélection / Glisser-déposer de fichier audio
dropZone.addEventListener('click', () => audioInput.click());

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    handleFile(e.dataTransfer.files[0]);
  }
});

audioInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    handleFile(e.target.files[0]);
  }
});

clearFileBtn.addEventListener('click', () => {
  selectedFile = null;
  audioInput.value = '';
  if (audioObjectUrl) {
    URL.revokeObjectURL(audioObjectUrl);
    audioObjectUrl = null;
  }
  audioPlayer.removeAttribute('src');
  fileInfo.classList.add('hidden');
  dropZone.classList.remove('hidden');
  processBtn.disabled = true;
  hideError();
});

function handleFile(file) {
  hideError();
  if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg)$/i.test(file.name)) {
    showError('Ce fichier ne semble pas être un audio valide (MP3, M4A, WAV, OGG).');
    return;
  }

  selectedFile = file;
  fileNameEl.textContent = file.name;
  fileSizeEl.textContent = formatSize(file.size);

  if (audioObjectUrl) {
    URL.revokeObjectURL(audioObjectUrl);
  }
  audioObjectUrl = URL.createObjectURL(file);
  audioPlayer.src = audioObjectUrl;

  dropZone.classList.add('hidden');
  fileInfo.classList.remove('hidden');
  processBtn.disabled = false;
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function getMimeType(file) {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop().toLowerCase();
  const map = {
    mp3: 'audio/mp3',
    m4a: 'audio/mp4',
    wav: 'audio/wav',
    ogg: 'audio/ogg'
  };
  return map[ext] || 'audio/mp3';
}

// 1. Téléversement via l'API Files de Gemini (supporte jusqu'à 2 Go)
async function uploadFileToGemini(file, mimeType, apiKey) {
  const initResponse = await fetch(
    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(file.size),
        'X-Goog-Upload-Header-Content-Type': mimeType,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        file: {
          display_name: file.name
        }
      })
    }
  );

  if (!initResponse.ok) {
    const errData = await initResponse.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Échec d'initialisation de l'envoi (${initResponse.status})`);
  }

  const uploadUrl = initResponse.headers.get('X-Goog-Upload-URL');
  if (!uploadUrl) {
    throw new Error("Impossible d'obtenir l'URL de téléversement Gemini.");
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Length': String(file.size),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize'
    },
    body: file
  });

  if (!uploadResponse.ok) {
    const errData = await uploadResponse.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Échec du téléversement audio (${uploadResponse.status})`);
  }

  const result = await uploadResponse.json();
  return result.file;
}

// 2. Attendre que le fichier soit prêt (état ACTIVE)
async function waitForFileActive(fileMeta, apiKey) {
  let current = fileMeta;
  const maxAttempts = 60;
  let attempts = 0;

  while (current.state === 'PROCESSING' && attempts < maxAttempts) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    attempts++;

    const statusResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${current.name}?key=${encodeURIComponent(apiKey)}`
    );
    if (!statusResp.ok) {
      throw new Error(`Erreur lors de la vérification du fichier (${statusResp.status})`);
    }
    current = await statusResp.json();
  }

  if (current.state === 'FAILED') {
    throw new Error('Le traitement du fichier audio par Gemini a échoué.');
  }
  if (current.state === 'PROCESSING') {
    throw new Error('Le fichier met trop de temps à être traité. Réessaie dans quelques instants.');
  }

  return current;
}

// 3. Appel API avec bascule automatique si un modèle est saturé (503 / 429) ou indisponible (404 / no longer available)
async function generateWithFallback(apiKey, activeFile, mimeType, prompt) {
  let lastError = null;

  for (let i = 0; i < MODELS.length; i++) {
    const model = MODELS[i];
    if (i === 0) {
      setLoading(true, `Transcription et synthèse par ${model} en cours…`);
    } else {
      setLoading(true, `Modèle précédent indisponible ou saturé, bascule sur ${model}…`);
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  file_data: {
                    mime_type: activeFile.mimeType || mimeType,
                    file_uri: activeFile.uri
                  }
                }
              ]
            }
          ],
          generationConfig: {
            response_mime_type: 'application/json',
            temperature: 0.2
          }
        })
      }
    );

    if (response.ok) {
      return await response.json();
    }

    const errData = await response.json().catch(() => ({}));
    const msg = errData?.error?.message || `Erreur API (${response.status})`;
    lastError = new Error(msg);

    const isTemporaryOverload =
      response.status === 503 ||
      response.status === 429 ||
      response.status === 404 ||
      /high demand|overloaded|try again later|rate limit|no longer available/i.test(msg);

    if (!isTemporaryOverload) {
      throw lastError;
    }
  }

  throw lastError || new Error('Tous les modèles Gemini sont temporairement indisponibles. Réessaie dans un instant.');
}

// 4. Lancement complet (upload -> attente -> transcription avec fallback)
processBtn.addEventListener('click', async () => {
  hideError();
  const apiKey = apiKeyInput.value.trim() || localStorage.getItem(STORAGE_KEY);
  if (!apiKey) {
    showError('Renseigne et enregistre d’abord ta clé API Gemini en haut de la page.');
    return;
  }
  if (!selectedFile) {
    showError('Sélectionne d’abord un fichier audio.');
    return;
  }

  try {
    const mimeType = getMimeType(selectedFile);

    setLoading(true, 'Envoi du fichier audio vers Gemini…');
    const uploadedFile = await uploadFileToGemini(selectedFile, mimeType, apiKey);

    setLoading(true, 'Préparation du fichier audio…');
    const activeFile = await waitForFileActive(uploadedFile, apiKey);

    const prompt = `Tu es un assistant de transcription professionnelle en français.
Analyse cet enregistrement audio et réponds UNIQUEMENT avec un objet JSON valide respectant exactement cette structure :
{
  "summary": "Un résumé très lisible avec des sauts de ligne (\\n) et des puces (• ). Utilise EXACTEMENT ce gabarit :\\nCONTEXTE\\n(une phrase courte)\\n\\nPOINTS CLÉS\\n• ...\\n• ...\\n\\nCHIFFRES, DATES & NOMS\\n• ... (ou « Aucun élément chiffré ou nom propre mentionné. »)\\n\\nACTIONS À SUIVRE\\n• ... (ou « Aucune action spécifique requise. »)",
  "transcript": "La retranscription fidèle, intégrale et lisible en français. S'il y a plusieurs interlocuteurs, identifie les changements de voix sous forme de dialogue séparé par des sauts de ligne (ex: « Locuteur 1 : ...\\nLocuteur 2 : ... »), en utilisant les prénoms ou rôles (ex: Sylvain, Vendeur, Acquéreur) uniquement s'ils sont clairement identifiables dans l'audio. S'il n'y a qu'une seule personne qui parle, découpe simplement en paragraphes propres sans étiquette."
}`;

    const data = await generateWithFallback(apiKey, activeFile, mimeType, prompt);
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Réponse vide renvoyée par Gemini.');
    }

    const parsed = JSON.parse(rawText);

    // Mise à jour du rapport imprimable
    reportTitle.textContent = docTitleInput.value.trim() || selectedFile.name.replace(/\.[^.]+$/, '');
    reportDate.textContent = docDateInput.value
      ? `Date : ${formatDateFr(docDateInput.value)}`
      : '';
    reportFile.textContent = `Fichier : ${selectedFile.name}`;

    summaryContent.textContent = (parsed.summary || '').trim();
    transcriptContent.textContent = (parsed.transcript || '').trim();

    resultSection.classList.remove('hidden');
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    showError(err.message || 'Une erreur est survenue pendant le traitement.');
  } finally {
    setLoading(false);
  }
});

function formatDateFr(isoDate) {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function setLoading(isLoading, text = '') {
  processBtn.disabled = isLoading;
  loaderText.textContent = text;
  loader.classList.toggle('hidden', !isLoading);
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove('hidden');
}

function hideError() {
  errorBox.textContent = '';
  errorBox.classList.add('hidden');
}

// Boutons Copier & Imprimer
copySummaryBtn.addEventListener('click', () => copyText(summaryContent.innerText, copySummaryBtn));
copyTranscriptBtn.addEventListener('click', () => copyText(transcriptContent.innerText, copyTranscriptBtn));

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const original = btn.textContent;
    btn.textContent = '✅ Copié !';
    setTimeout(() => (btn.textContent = original), 1600);
  } catch {
    showError('Impossible de copier dans le presse-papiers.');
  }
}

printBtn.addEventListener('click', () => {
  window.print();
});
