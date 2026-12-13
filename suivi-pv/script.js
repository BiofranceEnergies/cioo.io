// ============================================================
// CONFIGURATION DE LA PASSERELLE GOOGLE APPS SCRIPT
// ============================================================
const API_URL = 'https://script.google.com/macros/s/AKfycby7ZXuTRwYKCoBnuCnFaeVmqOWqeZBeDoBMiLPngxExiu3HhCmm2Tpvjv07lNGULrLx/exec';

const DEFAULT_TARIFS = {
  tarifAbo: 0.51693,
  tarifAboBV: 0.19726,
  tarifBase: 0.1348,
  tarifAch: 0.0499,
  tarifCEE: 0.012,
  tarifTICFE: 0.03085,
  tarifCTA: 15.0
};

let appData = {
  releves: [],
  factures: [],
  chargeUrbanSolar: 4752,
  dateFinChargeUrban: '2026-10-31'
};

let chartDailyInstance = null;
let chartInvoicesInstance = null;

// ============================================================
// INITIALISATION
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  chargerTarifsSauvegardes();
  attacherEvenements();
  chargerDonnees();
});

function attacherEvenements() {
  document.getElementById('btnRefresh').addEventListener('click', chargerDonnees);
  document.getElementById('dateDebut').addEventListener('change', recalculerTout);
  document.getElementById('dateFin').addEventListener('change', recalculerTout);

  document.getElementById('simFactor').addEventListener('input', (e) => {
    const val = Number(e.target.value).toFixed(1);
    document.getElementById('simFactorLabel').textContent = `× ${val}`;
    document.getElementById('simTitleFactor').textContent = `× ${val}`;
    document.getElementById('thSimFactor').textContent = `×${val}`;
    document.getElementById('thSimFactorTTC').textContent = `×${val}`;
    recalculerTout();
  });

  Object.keys(DEFAULT_TARIFS).forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      sauvegarderTarifs();
      recalculerTout();
    });
  });

  document.getElementById('btnResetTarifs').addEventListener('click', () => {
    Object.entries(DEFAULT_TARIFS).forEach(([id, val]) => {
      document.getElementById(id).value = val;
    });
    sauvegarderTarifs();
    recalculerTout();
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => appliquerPreset(btn.dataset.preset));
  });
}

function chargerTarifsSauvegardes() {
  try {
    const saved = JSON.parse(localStorage.getItem('pv_tarifs_urban'));
    if (saved) {
      Object.entries(DEFAULT_TARIFS).forEach(([id, defVal]) => {
        document.getElementById(id).value = saved[id] !== undefined ? saved[id] : defVal;
      });
    }
  } catch (e) {}
}

function sauvegarderTarifs() {
  const current = {};
  Object.keys(DEFAULT_TARIFS).forEach((id) => {
    current[id] = Number(document.getElementById(id).value) || 0;
  });
  localStorage.setItem('pv_tarifs_urban', JSON.stringify(current));
}

function appliquerPreset(type) {
  const dates = appData.releves.map((r) => r.date).sort();
  const minDate = dates[0] || '2024-12-27';
  const today = new Date().toISOString().slice(0, 10);

  if (type === 'facture') {
    document.getElementById('dateDebut').value = '2026-11-26';
    document.getElementById('dateFin').value = '2026-12-27';
  } else if (type === '30j') {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    document.getElementById('dateDebut').value = d.toISOString().slice(0, 10);
    document.getElementById('dateFin').value = today;
  } else if (type === '2026') {
    document.getElementById('dateDebut').value = '2026-01-01';
    document.getElementById('dateFin').value = '2026-12-31';
  } else if (type === 'tout') {
    document.getElementById('dateDebut').value = minDate;
    document.getElementById('dateFin').value = today;
  }
  recalculerTout();
}

// ============================================================
// CHARGEMENT DES DONNÉES DEPUIS GOOGLE SHEETS
// ============================================================
async function chargerDonnees() {
  const badge = document.getElementById('statusBadge');
  badge.className = 'badge badge-loading';
  badge.textContent = 'Synchronisation...';

  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    appData = json;

    badge.className = 'badge badge-ok';
    badge.textContent = `Connecté (${appData.releves.length} jours)`;
    recalculerTout();
    dessinerGraphiqueFactures();
  } catch (err) {
    badge.className = 'badge badge-err';
    badge.textContent = 'Erreur de connexion';
    console.error(err);
  }
}

// ============================================================
// CALCULS ÉNERGÉTIQUES & FACTURE URBAN SOLAR
// ============================================================
function recalculerTout() {
  const dateDebut = document.getElementById('dateDebut').value;
  const dateFin = document.getElementById('dateFin').value;
  const simFactor = Number(document.getElementById('simFactor').value) || 1;

  // Filtrage des relevés sur la période
  const periode = appData.releves.filter((r) => r.date >= dateDebut && r.date <= dateFin);

  // Nombre de jours calendaires entre dateDebut et dateFin inclus
  const d1 = new Date(dateDebut + 'T00:00:00');
  const d2 = new Date(dateFin + 'T00:00:00');
  const nbJours = !isNaN(d1) && !isNaN(d2) && d2 >= d1
    ? Math.round((d2 - d1) / 86400000) + 1
    : periode.length;

  let sumConso = 0;
  let sumProd = 0;
  let sumInj = 0;
  let sumAuto = 0;

  periode.forEach((r) => {
    sumConso += r.conso;
    sumProd += r.production;
    sumInj += r.injection;
    sumAuto += r.autoconso;
  });

  // Stock BV au début et à la fin de la période
  const avantPeriode = appData.releves.filter((r) => r.date < dateDebut);
  const stockDebut = avantPeriode.length > 0 ? avantPeriode[avantPeriode.length - 1].stockBV : 0;
  const stockFin = periode.length > 0 ? periode[periode.length - 1].stockBV : stockDebut;

  // Mise à jour des KPI
  document.getElementById('kpiConso').textContent = fmtKwh(sumConso);
  document.getElementById('kpiJours').textContent = `${nbJours} jours (${periode.length} relevés)`;
  document.getElementById('kpiProd').textContent = fmtKwh(sumProd);
  document.getElementById('kpiProdMoy').textContent = `${fmtNum(nbJours > 0 ? sumProd / nbJours : 0)} kWh / jour`;
  document.getElementById('kpiInj').textContent = fmtKwh(sumInj);
  document.getElementById('kpiInjPart').textContent = `${fmtNum(sumProd > 0 ? (sumInj / sumProd) * 100 : 0)} % de la prod`;
  document.getElementById('kpiAuto').textContent = fmtKwh(sumAuto);
  document.getElementById('kpiTauxAuto').textContent = `${fmtNum(sumProd > 0 ? (sumAuto / sumProd) * 100 : 0)} % d'autoconso`;
  document.getElementById('kpiStockBV').textContent = fmtKwh(stockFin);
  document.getElementById('kpiChargeUrban').textContent =
    `Charge Urban Solar : ${fmtNum(appData.chargeUrbanSolar)} kWh (au ${formatDateFR(appData.dateFinChargeUrban)})`;

  // Lecture des tarifs
  const tAbo = Number(document.getElementById('tarifAbo').value) || 0;
  const tAboBV = Number(document.getElementById('tarifAboBV').value) || 0;
  const tBase = Number(document.getElementById('tarifBase').value) || 0;
  const tAch = Number(document.getElementById('tarifAch').value) || 0;
  const tCEE = Number(document.getElementById('tarifCEE').value) || 0;
  const tTICFE = Number(document.getElementById('tarifTICFE').value) || 0;
  const tCTA = (Number(document.getElementById('tarifCTA').value) || 0) / 100;
  const TVA = 1.20;

  // --- SCÉNARIO RÉEL ---
  const stockDispoReel = stockDebut + sumInj;
  const kwhHorsBVReel = Math.max(0, sumConso - stockDispoReel);
  const kwhDansBVReel = sumConso - kwhHorsBVReel;

  const aboReelHT = nbJours * tAbo;
  const bvReelHT = nbJours * tAboBV;
  const baseReelHT = kwhHorsBVReel * tBase;
  const achReelHT = kwhDansBVReel * tAch;
  const ceeReelHT = sumConso * tCEE;
  const ticfeReelHT = sumConso * tTICFE;
  // CTA calculée sur la part fixe d'acheminement (environ 25,6 % de l'abonnement base + acheminement fixe)
  const ctaReelHT = (aboReelHT + bvReelHT) * tCTA * 1.27;
  const totalReelHT = aboReelHT + bvReelHT + baseReelHT + achReelHT + ceeReelHT + ticfeReelHT + ctaReelHT;

  // --- SCÉNARIO SIMULÉ (Conso × simFactor) ---
  const consoSim = sumConso * simFactor;
  const kwhHorsBVSim = Math.max(0, consoSim - stockDispoReel);
  const kwhDansBVSim = consoSim - kwhHorsBVSim;

  const baseSimHT = kwhHorsBVSim * tBase;
  const achSimHT = kwhDansBVSim * tAch;
  const ceeSimHT = consoSim * tCEE;
  const ticfeSimHT = consoSim * tTICFE;
  const ctaSimHT = ctaReelHT;
  const totalSimHT = aboReelHT + bvReelHT + baseSimHT + achSimHT + ceeSimHT + ticfeSimHT + ctaSimHT;

  // Affichage tableau facture
  document.getElementById('cellJoursAbo').textContent = `${nbJours} j`;
  document.getElementById('cellJoursBV').textContent = `${nbJours} j`;
  document.getElementById('cellKwhBase').textContent = `${fmtNum(kwhHorsBVReel)} kWh`;
  document.getElementById('hintHorsBV').textContent = `Simulé : ${fmtNum(kwhHorsBVSim)} kWh hors stock`;
  document.getElementById('cellKwhAch').textContent = `${fmtNum(kwhDansBVReel)} kWh`;
  document.getElementById('cellKwhCEE').textContent = `${fmtNum(sumConso)} kWh`;
  document.getElementById('cellKwhTICFE').textContent = `${fmtNum(sumConso)} kWh`;

  setCellPair('abo', aboReelHT, aboReelHT, TVA);
  setCellPair('bv', bvReelHT, bvReelHT, TVA);
  setCellPair('base', baseReelHT, baseSimHT, TVA);
  setCellPair('ach', achReelHT, achSimHT, TVA);
  setCellPair('cee', ceeReelHT, ceeSimHT, TVA);
  setCellPair('ticfe', ticfeReelHT, ticfeSimHT, TVA);
  setCellPair('cta', ctaReelHT, ctaSimHT, TVA);
  setCellPair('total', totalReelHT, totalSimHT, TVA);

  remplirTableauJournalier(periode);
  dessinerGraphiqueJournalier(periode);
}

function setCellPair(prefix, reelHT, simHT, tva) {
  document.getElementById(`${prefix}ReelHT`).textContent = fmtEur(reelHT);
  document.getElementById(`${prefix}ReelTTC`).textContent = fmtEur(reelHT * tva);
  document.getElementById(`${prefix}SimHT`).textContent = fmtEur(simHT);
  document.getElementById(`${prefix}SimTTC`).textContent = fmtEur(simHT * tva);
}

// ============================================================
// TABLEAU JOURNALIER & GRAPHIQUES
// ============================================================
function remplirTableauJournalier(periode) {
  const tbody = document.getElementById('dailyTableBody');
  document.getElementById('tableCount').textContent = `${periode.length} jours affichés`;
  tbody.innerHTML = periode
    .slice()
    .reverse()
    .map(
      (r) => `
      <tr>
        <td>${formatDateFR(r.date)}</td>
        <td>${fmtNum(r.conso)}</td>
        <td>${fmtNum(r.production)}</td>
        <td>${fmtNum(r.injection)}</td>
        <td>${fmtNum(r.autoconso)}</td>
        <td>${fmtNum(r.tauxAutoconso * 100)} %</td>
        <td><strong>${fmtNum(r.stockBV)}</strong></td>
      </tr>`
    )
    .join('');
}

function dessinerGraphiqueJournalier(periode) {
  const ctx = document.getElementById('chartDaily');
  if (chartDailyInstance) chartDailyInstance.destroy();

  chartDailyInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: periode.map((r) => formatDateFR(r.date).slice(0, 5)),
      datasets: [
        {
          label: 'Production PV (kWh)',
          data: periode.map((r) => r.production),
          backgroundColor: 'rgba(234, 88, 12, 0.75)'
        },
        {
          label: 'Conso Linky (kWh)',
          data: periode.map((r) => r.conso),
          backgroundColor: 'rgba(2, 132, 199, 0.75)'
        },
        {
          label: 'Injection BV (kWh)',
          data: periode.map((r) => r.injection),
          backgroundColor: 'rgba(13, 148, 136, 0.75)'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function dessinerGraphiqueFactures() {
  const ctx = document.getElementById('chartInvoices');
  if (chartInvoicesInstance) chartInvoicesInstance.destroy();

  const factures = appData.factures || [];
  chartInvoicesInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: factures.map((f) => formatDateFR(f.date)),
      datasets: [
        {
          label: 'Facture Urban Solar (€ TTC)',
          data: factures.map((f) => f.montant),
          borderColor: '#7c3aed',
          backgroundColor: 'rgba(124, 58, 237, 0.12)',
          fill: true,
          tension: 0.25
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

// ============================================================
// UTILITAIRES DE FORMATAGE
// ============================================================
function fmtNum(val) {
  return Number(val || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtKwh(val) {
  return `${fmtNum(val)} kWh`;
}

function fmtEur(val) {
  return `${fmtNum(val)} €`;
}

function formatDateFR(iso) {
  if (!iso || iso.length < 10) return iso || '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
