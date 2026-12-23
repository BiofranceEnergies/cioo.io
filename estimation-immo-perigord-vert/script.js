document.addEventListener('DOMContentLoaded', () => {

    // --- CONFIGURATION COMMUNE TELEGRAM (VIA RELAIS GOOGLE APPS SCRIPT) ---
    const TELEGRAM_RELAY_URL = "https://script.google.com/macros/s/AKfycbxdaNTnVqFBGTX1b93QFf-yZGV_VxC8EWE8p--t1belqtiTrOuFYnN60_Jer1OGtjHRSA/exec";

    function sendTelegram(title, message, tags = "eyes", priority = "default") {
        return fetch(TELEGRAM_RELAY_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify({
                title: title,
                message: message,
                tags: tags,
                priority: priority
            })
        }).catch(err => console.error("Erreur relais Telegram:", err));
    }


    // --- CONFIGURATION BASE ECM V2 ---
    const GOOGLE_SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbzN6ClYq7pAmRDkDZq3IIBbYcSFcDvepkT-X-G4145lmlvr36KzGpnoYZMdu87VqGB54g/exec";
    let ecmPropertiesCache = [];

    // Préchargement silencieux des biens de la Base ECM V2
    async function chargerBaseECM() {
        if (ecmPropertiesCache.length > 0) return ecmPropertiesCache;
        try {
            const response = await fetch(GOOGLE_SHEETS_API_URL);
            const data = await response.json();
            if (data && Array.isArray(data.properties)) {
                ecmPropertiesCache = data.properties.filter(p => {
                    if (!p.price || !p.surface || p.surface < 20) return false;
                    if (/\bdoublon\b/i.test(p.desc || "")) return false;
                    const t = (p.type || "").toLowerCase();
                    if (t.includes("commercial") || t.includes("tertiaire") || t.includes("terrain") || t.includes("immeuble de rapport")) return false;
                    return true;
                });
            }
        } catch (err) {
            console.error("Erreur chargement Base ECM V2:", err);
        }
        return ecmPropertiesCache;
    }
    chargerBaseECM();


    // --- 0. NOTIFICATION TELEGRAM DE VISITE (SPÉCIFIQUE LP OBSERVATOIRE) ---
    const urlParams = new URLSearchParams(window.location.search);
    if (!urlParams.has('no_track') && !sessionStorage.getItem('tg_visit_obs_sent')) {
        const ref = document.referrer;
        let provenance = "Direct";

        if (urlParams.has('gclid')) {
            provenance = "Google Ads";
        } else if (urlParams.has('fbclid') || (ref && ref.includes('facebook.'))) {
            provenance = "Facebook / Meta Ads";
        } else if (urlParams.get('utm_source')) {
            provenance = `Campagne (${urlParams.get('utm_source')})`;
        } else if (ref && ref.includes('reseau-proprietes-privees-smat')) {
            provenance = "Passerelle Carte de Visite";
        } else if (ref && ref.includes('google.')) {
            provenance = "Google (Recherche / Maps)";
        } else if (ref) {
            provenance = `Lien externe : ${ref}`;
        }

        const messageVisite = `Visiteur sur LP Observatoire Estimation (${provenance})`;

        sendTelegram("👀 Visiteur LP Estimation", messageVisite, "bar_chart")
            .then(() => {
                sessionStorage.setItem('tg_visit_obs_sent', 'true');
            });
    }


    // --- 0.1 MOUCHARD TELEGRAM + CONVERSION GOOGLE ADS : CLICS SUR LE TÉLÉPHONE ---
    document.querySelectorAll('a[href^="tel:"]').forEach(link => {
        link.addEventListener('click', () => {
            let zone = "LP Estimation";
            if (link.closest('.navbar')) zone = "Barre du haut (LP Estimation)";
            else if (link.closest('.mobile-sticky-cta')) zone = "Bouton flottant mobile (LP Estimation)";
            else if (link.closest('#step-result')) zone = "Écran résultat simulation (Option A)";
            else if (link.closest('.advisor-banner')) zone = "Bannière conseiller bas de page";

            sendTelegram("📞 Clic téléphone LP Estimation", `Un visiteur a cliqué pour appeler (${zone})`, "telephone_receiver", "high");

            if (typeof gtag === 'function') {
                gtag('event', 'conversion', {
                    'send_to': 'AW-11242044118/wMtCCOKQyLgdENb1z_Ap',
                    'value': 1.0,
                    'currency': 'EUR'
                });
            }
        });
    });


    // --- 1. ANIMATIONS AU SCROLL ---
    const elementsToAnimate = document.querySelectorAll('.anim');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    elementsToAnimate.forEach(el => observer.observe(el));


    // --- 2. GESTION COOKIES RGPD ---
    const cookieBanner = document.getElementById('cookieBanner');
    const acceptBtn = document.getElementById('cookieAccept');
    const rejectBtn = document.getElementById('cookieRefuse');

    function updateConsent(granted) {
        const status = granted ? 'granted' : 'denied';

        if (typeof gtag === 'function') {
            gtag('consent', 'update', {
                'ad_storage': status,
                'ad_user_data': status,
                'ad_personalization': status,
                'analytics_storage': status
            });
        }

        if (cookieBanner) {
            cookieBanner.classList.remove('show');
        }

        localStorage.setItem('cookieConsent', granted ? 'accepted' : 'rejected');
    }

    const savedConsent = localStorage.getItem('cookieConsent');
    if (savedConsent === 'accepted') {
        updateConsent(true);
    } else if (!savedConsent) {
        setTimeout(() => {
            if (cookieBanner) cookieBanner.classList.add('show');
        }, 1200);
    }

    if (acceptBtn) acceptBtn.addEventListener('click', () => updateConsent(true));
    if (rejectBtn) rejectBtn.addEventListener('click', () => updateConsent(false));


    // --- 3. GESTION MENTIONS LÉGALES ---
    const legalModal = document.getElementById("legalModal");
    const openLegalBtn = document.getElementById("openModalBtn");
    const closeLegalBtn = document.getElementById("closeModalBtn");

    if (openLegalBtn && legalModal) {
        openLegalBtn.addEventListener("click", (e) => {
            e.preventDefault();
            legalModal.style.display = "block";
        });
    }
    if (closeLegalBtn && legalModal) {
        closeLegalBtn.addEventListener("click", () => {
            legalModal.style.display = "none";
        });
    }
    window.addEventListener("click", (event) => {
        if (event.target === legalModal) legalModal.style.display = "none";
    });


    // --- 4. MODULE ESTIMATION EN DIRECT (2 ÉTAPES OFFERTES + BASE ECM V2) ---
    const formCard = document.querySelector('.hero-sim-card-col');
    const formMainHeading = document.getElementById('form-main-heading');
    const formTopBadge = document.getElementById('form-top-badge');
    const step1 = document.getElementById('step-1');
    const step2 = document.getElementById('step-2');
    const stepResult = document.getElementById('step-result');
    const stepIndicator = document.getElementById('step-indicator');

    const btnToStep2 = document.getElementById('btn-to-step-2');
    const btnBackToStep1 = document.getElementById('btn-back-to-step-1');
    const btnSubmit = document.getElementById('btn-submit-estimation');

    const communeInput = document.getElementById('commune');
    const communeCpHidden = document.getElementById('commune_cp');
    const communeDropdown = document.getElementById('commune-suggestions');
    const surfaceInput = document.getElementById('surface_hab');
    const terrainSelect = document.getElementById('surface_terrain');
    const typeHidden = document.getElementById('type_bien');
    const chambresHidden = document.getElementById('nb_chambres');
    const etatHidden = document.getElementById('etat_bien');
    const dpeHidden = document.getElementById('dpe_bien');
    const atoutsHidden = document.getElementById('atouts_bien');
    const assainissementHidden = document.getElementById('assainissement_bien');
    const summaryText1 = document.getElementById('summary-text-1');

    function scrollToFormCard() {
        if (formCard && window.innerWidth <= 960) {
            formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function formatPrix(n) {
        return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    }

    // --- MOUCHARD TELEGRAM : DÉBUT DE REMPLISSAGE DU FORMULAIRE (ÉTAPE 1) ---
    if (step1) {
        const notifierDebutSaisie = () => {
            if (!sessionStorage.getItem('tg_form_start_sent')) {
                sessionStorage.setItem('tg_form_start_sent', 'true');
                sendTelegram("✍️ Début estimation", "Un visiteur commence à remplir l'étape 1 du formulaire d'estimation.", "pencil2");
            }
        };
        step1.addEventListener('click', notifierDebutSaisie, { once: true });
        step1.addEventListener('input', notifierDebutSaisie, { once: true });
    }

    // 4.1 Gestion des boutons pilules (sélection simple)
    function setupPillGroup(groupId, hiddenInputId) {
        const group = document.getElementById(groupId);
        if (!group) return;
        const buttons = group.querySelectorAll('.pill-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                buttons.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                const target = document.getElementById(hiddenInputId);
                if (target) target.value = btn.dataset.value;
            });
        });
    }
    setupPillGroup('typeBienGroup', 'type_bien');
    setupPillGroup('chambresGroup', 'nb_chambres');
    setupPillGroup('etatBienGroup', 'etat_bien');
    setupPillGroup('dpeGroup', 'dpe_bien');
    setupPillGroup('assainissementGroup', 'assainissement_bien');

    // 4.1b Gestion des boutons pilules multi-sélection (Dépendances & Atouts)
    const atoutsGroup = document.getElementById('atoutsGroup');
    if (atoutsGroup && atoutsHidden) {
        const atoutBtns = atoutsGroup.querySelectorAll('.pill-btn');
        atoutBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const val = btn.dataset.value;
                if (val === 'Aucun') {
                    atoutBtns.forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                    atoutsHidden.value = 'Aucun';
                } else {
                    const aucunBtn = atoutsGroup.querySelector('[data-value="Aucun"]');
                    if (aucunBtn) aucunBtn.classList.remove('selected');
                    btn.classList.toggle('selected');

                    const selectedVals = Array.from(atoutBtns)
                        .filter(b => b.classList.contains('selected') && b.dataset.value !== 'Aucun')
                        .map(b => b.dataset.value);

                    if (selectedVals.length === 0) {
                        if (aucunBtn) aucunBtn.classList.add('selected');
                        atoutsHidden.value = 'Aucun';
                    } else {
                        atoutsHidden.value = selectedVals.join(' + ');
                    }
                }
            });
        });
    }

    // 4.1c Autocomplétion officielle sur le champ Commune / Code postal
    let communeTimer;
    if (communeInput && communeDropdown) {
        communeInput.addEventListener('input', (e) => {
            clearTimeout(communeTimer);
            if (communeCpHidden) communeCpHidden.value = '';
            const query = e.target.value.trim();

            if (query.length < 2) {
                communeDropdown.style.display = 'none';
                communeDropdown.innerHTML = '';
                return;
            }

            communeTimer = setTimeout(async () => {
                try {
                    const apiUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&type=municipality&limit=6`;
                    const res = await fetch(apiUrl);
                    const data = await res.json();

                    if (data.features && data.features.length > 0) {
                        communeDropdown.innerHTML = '';
                        data.features.forEach(feature => {
                            const props = feature.properties;
                            const nomOfficiel = props.city || props.name;
                            const cpOfficiel = props.postcode || '';
                            const item = document.createElement('div');
                            item.className = 'address-item';
                            item.textContent = `${nomOfficiel} (${cpOfficiel})`;
                            item.addEventListener('click', () => {
                                communeInput.value = nomOfficiel;
                                if (communeCpHidden) communeCpHidden.value = cpOfficiel;
                                communeDropdown.style.display = 'none';
                                communeDropdown.innerHTML = '';
                            });
                            communeDropdown.appendChild(item);
                        });
                        communeDropdown.style.display = 'block';
                    } else {
                        communeDropdown.style.display = 'none';
                    }
                } catch (err) {
                    console.error("Erreur API Commune:", err);
                }
            }, 200);
        });

        document.addEventListener('click', (e) => {
            if (!communeInput.contains(e.target) && !communeDropdown.contains(e.target)) {
                communeDropdown.style.display = 'none';
            }
        });
    }

    function normaliserTexte(str) {
        return (str || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/['’\-]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    // 4.2 Étape 1 -> Étape 2
    if (btnToStep2) {
        btnToStep2.addEventListener('click', () => {
            const commune = communeInput ? communeInput.value.trim() : '';
            const surface = surfaceInput ? surfaceInput.value.trim() : '';

            if (!commune) {
                communeInput.focus();
                alert("Merci d'indiquer la commune ou le code postal du bien.");
                return;
            }
            if (!surface || parseInt(surface) <= 0) {
                surfaceInput.focus();
                alert("Merci d'indiquer une surface habitable approximative.");
                return;
            }

            const typeVal = typeHidden ? typeHidden.value : 'Maison';
            const chVal = chambresHidden ? chambresHidden.value : '3 chambres';

            if (summaryText1) {
                summaryText1.textContent = `${typeVal} • ${surface} m² • ${chVal} • ${commune}`;
            }

            if (!sessionStorage.getItem('tg_step2_sent')) {
                sessionStorage.setItem('tg_step2_sent', 'true');
                sendTelegram("➡️ Étape 2 atteinte : " + commune, `${typeVal} • ${surface} m² • ${chVal} • ${commune}`, "arrow_right");
            }

            step1.style.display = 'none';
            step2.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Étape 2 / 2';
            scrollToFormCard();
        });
    }

    // 4.3 Étape 2 -> Étape 1
    if (btnBackToStep1) {
        btnBackToStep1.addEventListener('click', () => {
            step2.style.display = 'none';
            step1.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Étape 1 / 2';
            scrollToFormCard();
        });
    }

    // 4.4 Calcul en direct depuis les biens réels de la Base ECM V2 + Pondérations Métier
    function calculerEstimationDepuisBaseECM(properties, communeSaisie, surfaceVal, typeVal, criteres) {
        const communeNorm = normaliserTexte(communeSaisie);

        let targetRooms = 3;
        if (criteres.chambres.startsWith('1')) targetRooms = 2;
        else if (criteres.chambres.startsWith('4')) targetRooms = 4;
        else if (criteres.chambres.startsWith('5')) targetRooms = 5;

        const dansCommune = properties.filter(p => {
            const pComm = normaliserTexte(p.commune);
            const memeCommune = (pComm === communeNorm) || pComm.includes(communeNorm) || communeNorm.includes(pComm);
            const surfaceProche = Math.abs(p.surface - surfaceVal) <= Math.max(45, surfaceVal * 0.45);
            return memeCommune && surfaceProche;
        });

        const dansBassinSimilaire = properties.filter(p => {
            const surfaceProche = Math.abs(p.surface - surfaceVal) <= Math.max(35, surfaceVal * 0.30);
            const chambresProches = !p.rooms || Math.abs(p.rooms - targetRooms) <= 1;
            return surfaceProche && chambresProches;
        });

        let echantillon = [...dansCommune];
        if (echantillon.length < 5) {
            const refsExistantes = new Set(echantillon.map(p => p.ref));
            dansBassinSimilaire.forEach(p => {
                if (!refsExistantes.has(p.ref)) echantillon.push(p);
            });
        }
        if (echantillon.length === 0) echantillon = [...properties];

        const sqmList = echantillon
            .map(p => p.sqmPrice || Math.round(p.price / p.surface))
            .filter(v => v > 300 && v < 5000)
            .sort((a, b) => a - b);

        let baseSqmM2 = 1520;
        if (sqmList.length > 0) {
            const mid = Math.floor(sqmList.length / 2);
            baseSqmM2 = sqmList.length % 2 !== 0
                ? sqmList[mid]
                : Math.round((sqmList[mid - 1] + sqmList[mid]) / 2);
        }

        const nbConcurrents = dansCommune.length >= 2
            ? dansCommune.length
            : Math.min(18, Math.max(3, dansBassinSimilaire.length));

        let coef = 1.0;
        let ajustementForfaitaire = 0;

        if (typeVal.includes('Pavillon')) coef += 0.04;
        else if (typeVal.includes('Propriété')) coef += 0.06;
        else if (typeVal.includes('bourg')) coef -= 0.05;

        if (criteres.etat === 'Habitable de suite') coef += 0.08;
        else if (criteres.etat === 'À rafraîchir') coef -= 0.10;
        else if (criteres.etat === 'Rénovation complète') coef -= 0.32;

        if (criteres.chambres === '1 ou 2 chambres') coef -= 0.05;
        else if (criteres.chambres === '4 chambres') coef += 0.04;
        else if (criteres.chambres === '5 chambres et +') coef += 0.07;

        if (criteres.dpe === 'A / B / C') coef += 0.08;
        else if (criteres.dpe === 'E') coef -= 0.05;
        else if (criteres.dpe === 'F ou G') coef -= 0.13;

        if (criteres.atouts.includes('Garage / Grange')) coef += 0.05;
        if (criteres.atouts.includes('Piscine')) coef += 0.08;

        if (criteres.terrain === 'Moins de 500 m²') coef -= 0.04;
        else if (criteres.terrain === '2 000 à 10 000 m²') coef += 0.05;
        else if (criteres.terrain === 'Plus de 10 000 m²') coef += 0.09;

        if (criteres.assainissement === 'À revoir / Inconnu') {
            ajustementForfaitaire -= 6000;
        }

        const valeurCentrale = (surfaceVal * baseSqmM2 * coef) + ajustementForfaitaire;
        const prixBas = Math.max(30000, Math.round((valeurCentrale * 0.955) / 1000) * 1000);
        const prixHaut = Math.max(prixBas + 8000, Math.round((valeurCentrale * 1.045) / 1000) * 1000);
        const prixMoyen = Math.round(((prixBas + prixHaut) / 2) / 500) * 500;

        return {
            prixBas,
            prixHaut,
            prixMoyen,
            moyenneM2: Math.round(baseSqmM2),
            nbConcurrents,
            totalBase: properties.length
        };
    }

    // 4.5 Affichage direct de la fourchette offerte + Notification Telegram
    if (btnSubmit) {
        btnSubmit.addEventListener('click', async () => {
            btnSubmit.disabled = true;
            btnSubmit.innerHTML = `<span>Analyse des biens ECM en cours</span><span class="loading-dots"><span></span><span></span><span></span></span>`;

            try {
                const communeVal = communeInput ? communeInput.value.trim() : '';
                const surfaceVal = surfaceInput ? parseInt(surfaceInput.value.trim(), 10) : 0;
                const typeVal = typeHidden ? typeHidden.value : 'Maison';
                const terrainVal = terrainSelect ? terrainSelect.value : '';
                const chVal = chambresHidden ? chambresHidden.value : '3 chambres';
                const etatVal = etatHidden ? etatHidden.value : 'Habitable de suite';
                const dpeVal = dpeHidden ? dpeHidden.value : 'Inconnu';
                const atoutsVal = atoutsHidden ? atoutsHidden.value : 'Aucun';
                const assainVal = assainissementHidden ? assainissementHidden.value : 'Fosse conforme';

                const criteresObj = {
                    etat: etatVal,
                    chambres: chVal,
                    dpe: dpeVal,
                    atouts: atoutsVal,
                    terrain: terrainVal,
                    assainissement: assainVal
                };

                const properties = await chargerBaseECM();
                const estResult = calculerEstimationDepuisBaseECM(properties, communeVal, surfaceVal, typeVal, criteresObj);

                const badgeElem = document.getElementById('result-property-badge');
                const inZoneBox = document.getElementById('result-in-zone');
                const outZoneBox = document.getElementById('result-out-zone');
                const disclaimerLine = document.getElementById('result-disclaimer-line');
                const btnSendLead = document.getElementById('btn-send-lead');

                if (badgeElem) badgeElem.textContent = `${typeVal} • ${surfaceVal} m² • ${chVal} • ${communeVal}`;

                const fourchetteTexte = `${formatPrix(estResult.prixBas)} € – ${formatPrix(estResult.prixHaut)} €`;

                document.getElementById('result-price-range').textContent = fourchetteTexte;
                document.getElementById('gauge-low').textContent = `${formatPrix(estResult.prixBas)} €`;
                document.getElementById('gauge-mid').textContent = `~${formatPrix(estResult.prixMoyen)} €`;
                document.getElementById('gauge-high').textContent = `${formatPrix(estResult.prixHaut)} €`;

                document.getElementById('result-avg-sqm').textContent = `${formatPrix(estResult.moyenneM2)} €`;
                document.getElementById('result-competition-count').textContent = estResult.nbConcurrents;

                if (btnSendLead) {
                    btnSendLead.textContent = `Recevoir la liste des ${estResult.nbConcurrents} biens concurrents →`;
                }

                if (disclaimerLine) {
                    if (dpeVal === 'Inconnu') {
                        disclaimerLine.textContent = `Calcul basé sur un DPE moyen (D) et ${estResult.totalBase || 208} biens suivis autour de Nontron.`;
                    } else {
                        disclaimerLine.textContent = `Calcul intégrant votre DPE (${dpeVal}) sur ${estResult.totalBase || 208} biens suivis autour de Nontron.`;
                    }
                }

                inZoneBox.style.display = 'block';
                outZoneBox.style.display = 'none';

                const tgMessage = `[Simulation Offerte - Base ECM ${estResult.totalBase} biens]
📍 ${communeVal}
🏠 ${typeVal} • ${surfaceVal} m² • ${chVal} • Terrain: ${terrainVal}
🔨 État: ${etatVal} • DPE: ${dpeVal}
🌿 Atouts: ${atoutsVal} • Assainissement: ${assainVal}
📊 Médiane secteur ECM: ${estResult.moyenneM2} €/m² (${estResult.nbConcurrents} concurrents)
💰 Fourchette affichée: ${fourchetteTexte}`;

                sendTelegram("Simulation Offerte : " + communeVal, tgMessage, "house,chart_with_upwards_trend", "default");

                // Masquer l'en-tête du formulaire pour un vrai rendu SaaS
                if (formMainHeading) formMainHeading.style.display = 'none';
                if (formTopBadge) formTopBadge.textContent = 'Analyse terminée';
                if (stepIndicator) stepIndicator.textContent = 'Résultat';

                step2.style.display = 'none';
                stepResult.style.display = 'block';
                scrollToFormCard();
            } catch (err) {
                console.error("Erreur lors du calcul de l'estimation:", err);
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = "Afficher mon estimation →";
                alert("Une erreur technique est survenue. Vous pouvez réessayer ou m'appeler directement au 06 48 89 34 80.");
            }
        });
    }

    // --- 4.6 RECOMMENCER / MODIFIER L'ESTIMATION ---
    const btnRestart = document.getElementById('btn-restart-estimation');
    if (btnRestart) {
        btnRestart.addEventListener('click', () => {
            if (stepResult && step1) {
                stepResult.style.display = 'none';
                step1.style.display = 'block';
                if (formMainHeading) formMainHeading.style.display = 'block';
                if (formTopBadge) formTopBadge.textContent = 'Estimation anonyme';
                if (stepIndicator) stepIndicator.textContent = 'Étape 1 / 2';
                if (btnSubmit) {
                    btnSubmit.disabled = false;
                    btnSubmit.innerHTML = "Afficher mon estimation →";
                }
                const leadForm = document.getElementById('lead-form');
                const leadSuccessMsg = document.getElementById('lead-success-msg');
                const btnSendLead = document.getElementById('btn-send-lead');
                if (leadForm) {
                    leadForm.style.display = 'block';
                    leadForm.reset();
                }
                if (leadSuccessMsg) leadSuccessMsg.style.display = 'none';
                if (btnSendLead) {
                    btnSendLead.disabled = false;
                    btnSendLead.textContent = 'Recevoir la liste des biens concurrents →';
                }
                scrollToFormCard();
            }
        });
    }

    // --- MOUCHARD TELEGRAM : DÉBUT DE SAISIE DES COORDONNÉES + FORMATAGE TÉLÉPHONE ---
    const leadEmailField = document.getElementById('lead_email');
    const leadTelField = document.getElementById('lead_tel');
    const notifierDebutCoordonnees = () => {
        if (!sessionStorage.getItem('tg_lead_typing_sent')) {
            sessionStorage.setItem('tg_lead_typing_sent', 'true');
            const communeVal = communeInput ? communeInput.value.trim() : 'Inconnue';
            sendTelegram("📝 Saisie coordonnées en cours", `Le visiteur commence à taper son e-mail / téléphone (${communeVal}).`, "memo");
        }
    };
    if (leadEmailField) leadEmailField.addEventListener('input', notifierDebutCoordonnees, { once: true });
    if (leadTelField) {
        leadTelField.addEventListener('input', notifierDebutCoordonnees, { once: true });
        leadTelField.addEventListener('input', (e) => {
            let chiffres = e.target.value.replace(/\D/g, '').slice(0, 10);
            e.target.value = chiffres.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
        });
    }

    // --- 4.7 ENVOI DU CONTACT (DONNANT-DONNANT : E-MAIL + TÉLÉPHONE) VERS TELEGRAM ---
    const leadForm = document.getElementById('lead-form');
    if (leadForm) {
        leadForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const btnSendLead = document.getElementById('btn-send-lead');
            const leadEmailInput = document.getElementById('lead_email');
            const leadTelInput = document.getElementById('lead_tel');
            const leadSuccessMsg = document.getElementById('lead-success-msg');

            const email = leadEmailInput ? leadEmailInput.value.trim() : '';
            const tel = (leadTelInput && leadTelInput.value.trim()) ? leadTelInput.value.trim() : 'Non renseigné';

            if (!email) {
                if (leadEmailInput) leadEmailInput.focus();
                alert("Merci de renseigner votre adresse e-mail.");
                return;
            }

            if (btnSendLead) {
                btnSendLead.disabled = true;
                btnSendLead.textContent = 'Envoi en cours...';
            }

            const communeVal = communeInput ? communeInput.value.trim() : 'Inconnue';
            const typeVal = typeHidden ? typeHidden.value : 'Maison';
            const surfaceVal = surfaceInput ? surfaceInput.value.trim() : '?';
            const terrainVal = terrainSelect ? terrainSelect.value : '?';
            const chVal = chambresHidden ? chambresHidden.value : '?';
            const etatVal = etatHidden ? etatHidden.value : '?';
            const dpeVal = dpeHidden ? dpeHidden.value : '?';
            const atoutsVal = atoutsHidden ? atoutsHidden.value : '?';
            const assainVal = assainissementHidden ? assainissementHidden.value : '?';
            const fourchette = document.getElementById('result-price-range')?.textContent || 'N/A';

            const leadMessage = `[NOUVEAU CONTACT - ÉTUDE DÉTAILLÉE]
📧 E-mail : ${email}
📞 Tél : ${tel}
📍 Commune : ${communeVal}
🏠 Bien : ${typeVal} • ${surfaceVal} m² • ${chVal} • Terrain: ${terrainVal}
🔨 État: ${etatVal} • DPE: ${dpeVal}
🌿 Atouts: ${atoutsVal} • Assainissement: ${assainVal}
💰 Fourchette affichée: ${fourchette}`;

            try {
                await sendTelegram(`🔥 LEAD Estimation : ${communeVal}`, leadMessage, "fire,email", "high");

                if (typeof gtag === 'function') {
                    gtag('event', 'conversion', {
                        'send_to': 'AW-11242044118/wMtCCOKQyLgdENb1z_Ap',
                        'value': 1.0,
                        'currency': 'EUR'
                    });
                }

                leadForm.style.display = 'none';
                if (leadSuccessMsg) leadSuccessMsg.style.display = 'block';
            } catch (err) {
                console.error("Erreur envoi lead Telegram:", err);
                if (btnSendLead) {
                    btnSendLead.disabled = false;
                    btnSendLead.textContent = 'Recevoir la liste des biens concurrents →';
                }
                alert("Une erreur est survenue lors de l'envoi. Vous pouvez m'appeler directement au 06 48 89 34 80.");
            }
        });
    }

});
