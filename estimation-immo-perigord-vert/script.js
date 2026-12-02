document.addEventListener('DOMContentLoaded', () => {

    // --- CONFIGURATION COMMUNE NTFY ---
    const NTFY_TOPIC = "lp-visite-sylvain-982";

    function sendNtfy(title, message, tags = "eyes", priority = "default") {
        const url = `https://ntfy.sh/${NTFY_TOPIC}?title=${encodeURIComponent(title)}&tags=${encodeURIComponent(tags)}&priority=${priority}`;
        return fetch(url, {
            method: 'POST',
            mode: 'no-cors',
            body: message
        }).catch(err => console.error("Erreur ntfy:", err));
    }


    // --- 0. NOTIFICATION NTFY DE VISITE (SPÉCIFIQUE LP OBSERVATOIRE) ---
    if (!sessionStorage.getItem('ntfy_visit_obs_sent')) {
        const urlParams = new URLSearchParams(window.location.search);
        const ref = document.referrer;
        let provenance = "Direct";

        if (urlParams.has('gclid')) {
            provenance = "Google Ads";
        } else if (urlParams.has('fbclid') || (ref && ref.includes('facebook.'))) {
            provenance = "Facebook / Meta Ads";
        } else if (urlParams.get('utm_source')) {
            provenance = `Campagne (${urlParams.get('utm_source')})`;
        } else if (ref && ref.includes('google.')) {
            provenance = "Google (Recherche / Maps)";
        } else if (ref) {
            provenance = `Lien externe : ${ref}`;
        }

        const messageVisite = `Visiteur sur LP Observatoire Estimation (${provenance})`;

        sendNtfy("👀 Visiteur LP Estimation", messageVisite, "bar_chart")
            .then(() => {
                sessionStorage.setItem('ntfy_visit_obs_sent', 'true');
            });
    }


    // --- 0.1 MOUCHARD NTFY : CLICS SUR LE NUMÉRO DE TÉLÉPHONE ---
    document.querySelectorAll('a[href^="tel:"]').forEach(link => {
        link.addEventListener('click', () => {
            let zone = "LP Estimation";
            if (link.closest('.navbar')) zone = "Barre du haut (LP Estimation)";
            else if (link.closest('.mobile-sticky-cta')) zone = "Bouton flottant mobile (LP Estimation)";
            else if (link.closest('#step-result')) zone = "Écran résultat simulation";
            else if (link.closest('.advisor-banner')) zone = "Bannière conseiller bas de page";

            sendNtfy("📞 Clic téléphone LP Estimation", `Un visiteur a cliqué pour appeler (${zone})`, "telephone_receiver", "high");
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


    // --- 4. MODULE ESTIMATION EN DIRECT (TUNNEL 3 ÉTAPES + BASE ECM V2) ---
    const step1 = document.getElementById('step-1');
    const step2 = document.getElementById('step-2');
    const step3 = document.getElementById('step-3');
    const stepResult = document.getElementById('step-result');
    const stepIndicator = document.getElementById('step-indicator');

    const btnToStep2 = document.getElementById('btn-to-step-2');
    const btnBackToStep1 = document.getElementById('btn-back-to-step-1');
    const btnToStep3 = document.getElementById('btn-to-step-3');
    const btnBackToStep2 = document.getElementById('btn-back-to-step-2');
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

    const addressInput = document.getElementById('address_input');
    const addressDropdown = document.getElementById('address-suggestions');
    const nameInput = document.getElementById('client_name');
    const phoneInputStep3 = document.getElementById('client_phone');
    const summaryText1 = document.getElementById('summary-text-1');
    const summaryText2 = document.getElementById('summary-text-2');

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

    // Normalisation du nom de commune pour correspondre à la base ECM (majuscules + tirets)
    function normaliserCommuneECM(str) {
        return str
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toUpperCase()
            .replace(/['’\s]+/g, "-")
            .replace(/-+/g, "-")
            .replace(/^-|-$/g, "");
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

            step1.style.display = 'none';
            step2.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Étape 2 / 3';
        });
    }

    // 4.3 Étape 2 -> Étape 1
    if (btnBackToStep1) {
        btnBackToStep1.addEventListener('click', () => {
            step2.style.display = 'none';
            step1.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Étape 1 / 3';
        });
    }

    // 4.4 Étape 2 -> Étape 3 (avec notification NTFY des critères complets)
    if (btnToStep3) {
        btnToStep3.addEventListener('click', () => {
            const commune = communeInput ? communeInput.value.trim() : '';
            const surface = surfaceInput ? surfaceInput.value.trim() : '';
            const typeVal = typeHidden ? typeHidden.value : 'Maison';
            const terrainVal = terrainSelect ? terrainSelect.value : '';
            const chVal = chambresHidden ? chambresHidden.value : '3 chambres';
            const etatVal = etatHidden ? etatHidden.value : 'Habitable de suite';
            const dpeVal = dpeHidden ? dpeHidden.value : 'Inconnu';
            const atoutsVal = atoutsHidden ? atoutsHidden.value : 'Aucun';
            const assainVal = assainissementHidden ? assainissementHidden.value : 'Fosse conforme';

            if (summaryText2) {
                summaryText2.textContent = `${typeVal} • ${surface} m² • ${chVal} • DPE ${dpeVal}`;
            }

            // Mouchard NTFY Étape 2 validée (avant coordonnées)
            const msgStep2 = `📍 ${commune}
🏠 ${typeVal} • ${surface} m² • ${chVal} • Terrain: ${terrainVal}
🔨 État: ${etatVal} • DPE: ${dpeVal}
🌿 Atouts: ${atoutsVal} • Assainissement: ${assainVal}
⏳ En attente des coordonnées (Étape 3)...`;
            sendNtfy("📝 Critères validés (LP Estimation)", msgStep2, "pencil");

            step2.style.display = 'none';
            step3.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Étape 3 / 3';
            if (nameInput) nameInput.focus();
        });
    }

    // 4.5 Étape 3 -> Étape 2
    if (btnBackToStep2) {
        btnBackToStep2.addEventListener('click', () => {
            step3.style.display = 'none';
            step2.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Étape 2 / 3';
        });
    }

    // 4.6 Autocomplétion de l'adresse (API Adresse Gouv)
    let debounceTimer;
    if (addressInput && addressDropdown) {
        addressInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            const query = e.target.value.trim();

            if (query.length < 3) {
                addressDropdown.style.display = 'none';
                addressDropdown.innerHTML = '';
                return;
            }

            debounceTimer = setTimeout(async () => {
                try {
                    const communeBrute = communeInput ? communeInput.value.trim() : '';
                    const cpBrut = communeCpHidden ? communeCpHidden.value.trim() : '';
                    let apiUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=5`;

                    if (cpBrut) {
                        apiUrl += `&postcode=${cpBrut}`;
                    } else if (/^\d{5}$/.test(communeBrute)) {
                        apiUrl += `&postcode=${communeBrute}`;
                    } else if (communeBrute.length > 0) {
                        apiUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query + ' ' + communeBrute)}&limit=5`;
                    }

                    const res = await fetch(apiUrl);
                    const data = await res.json();

                    if (data.features && data.features.length > 0) {
                        addressDropdown.innerHTML = '';
                        data.features.forEach(feature => {
                            const item = document.createElement('div');
                            item.className = 'address-item';
                            item.textContent = feature.properties.label;
                            item.addEventListener('click', () => {
                                addressInput.value = feature.properties.label;
                                addressDropdown.style.display = 'none';
                                addressDropdown.innerHTML = '';
                            });
                            addressDropdown.appendChild(item);
                        });
                        addressDropdown.style.display = 'block';
                    } else {
                        addressDropdown.style.display = 'none';
                    }
                } catch (err) {
                    console.error("Erreur API Adresse:", err);
                }
            }, 250);
        });

        document.addEventListener('click', (e) => {
            if (!addressInput.contains(e.target) && !addressDropdown.contains(e.target)) {
                addressDropdown.style.display = 'none';
            }
        });
    }

    // 4.7 Formatage téléphone
    if (phoneInputStep3) {
        phoneInputStep3.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, '');
            if (val.length > 10) val = val.substring(0, 10);
            e.target.value = val.replace(/(\d{2})(?=\d)/g, '$1 ');
        });
    }

    // 4.8 Calcul des pondérations métier Périgord Vert sur le socle ECM V2 (fourchette resserrée ± 4,5 %)
    function appliquerPonderationsMetier(prixBasBase, prixHautBase, criteres) {
        let coef = 1.0;
        let ajustementForfaitaire = 0;

        // 1. Nombre de chambres
        if (criteres.chambres === '1 ou 2 chambres') coef -= 0.05;
        else if (criteres.chambres === '4 chambres') coef += 0.04;
        else if (criteres.chambres === '5 chambres et +') coef += 0.07;

        // 2. Classe énergétique (DPE)
        if (criteres.dpe === 'A / B / C') coef += 0.06;
        else if (criteres.dpe === 'E') coef -= 0.05;
        else if (criteres.dpe === 'F ou G') coef -= 0.12;

        // 3. Dépendances & atouts
        if (criteres.atouts.includes('Garage / Grange')) coef += 0.05;
        if (criteres.atouts.includes('Piscine')) coef += 0.07;

        // 4. Terrain
        if (criteres.terrain === 'Moins de 500 m²') coef -= 0.04;
        else if (criteres.terrain === '2 000 à 10 000 m²') coef += 0.04;
        else if (criteres.terrain === 'Plus de 10 000 m²') coef += 0.08;

        // 5. Assainissement
        if (criteres.assainissement === 'À revoir / Inconnu') {
            ajustementForfaitaire -= 6000;
        }

        // Calcul sur la valeur médiane ECM + encadrement resserré à ± 4,5 %
        const valeurMedianeBase = (prixBasBase + prixHautBase) / 2;
        const valeurAffine = (valeurMedianeBase * coef) + ajustementForfaitaire;

        const basAffine = Math.max(25000, Math.round((valeurAffine * 0.955) / 1000) * 1000);
        const hautAffine = Math.max(basAffine + 6000, Math.round((valeurAffine * 1.045) / 1000) * 1000);

        return { prixBas: basAffine, prixHaut: hautAffine };
    }

    // 4.9 Soumission, Interrogation Base ECM V2 & Notification Complète
    if (btnSubmit) {
        btnSubmit.addEventListener('click', async () => {
            const address = addressInput ? addressInput.value.trim() : '';
            const name = nameInput ? nameInput.value.trim() : '';
            const phone = phoneInputStep3 ? phoneInputStep3.value.trim() : '';

            if (!name) {
                nameInput.focus();
                alert("Merci d'indiquer votre prénom ou nom.");
                return;
            }

            const cleanPhone = phone.replace(/\D/g, '');

            const fauxNumeros = [
                '0600000000', '0700000000', '0500000000',
                '0612345678', '0712345678', '0512345678',
                '0601020304', '0701020304', '0611223344',
                '0699999999', '0799999999', '0666666666'
            ];

            const estMobileValide = /^(06|07)\d{8}$/.test(cleanPhone);
            const estFixeLocalValide = /^05\d{8}$/.test(cleanPhone);
            const estSuiteIdentique = /^(\d)\1{9}$/.test(cleanPhone);

            if (!estMobileValide && !estFixeLocalValide) {
                phoneInputStep3.focus();
                alert("Merci d'indiquer un numéro joignable valide (commençant par 06, 07 ou 05).");
                return;
            }

            if (fauxNumeros.includes(cleanPhone) || estSuiteIdentique) {
                phoneInputStep3.focus();
                alert("Ce numéro semble incorrect. Merci d'indiquer un vrai numéro pour valider la demande.");
                return;
            }

            btnSubmit.disabled = true;
            btnSubmit.innerHTML = `<span>Croisement avec la base ECM</span><span class="loading-dots"><span></span><span></span><span></span></span>`;

            const communeVal = communeInput ? communeInput.value.trim() : '';
            const cpVal = communeCpHidden ? communeCpHidden.value.trim() : '';
            const communeNorm = normaliserCommuneECM(communeVal);
            const surfaceVal = surfaceInput ? parseInt(surfaceInput.value.trim()) : 0;
            const typeVal = typeHidden ? typeHidden.value : 'Maison';
            const terrainVal = terrainSelect ? terrainSelect.value : '';
            const chVal = chambresHidden ? chambresHidden.value : '3 chambres';
            const etatVal = etatHidden ? etatHidden.value : 'Habitable de suite';
            const dpeVal = dpeHidden ? dpeHidden.value : 'Inconnu';
            const atoutsVal = atoutsHidden ? atoutsHidden.value : 'Aucun';
            const assainVal = assainissementHidden ? assainissementHidden.value : 'Fosse conforme';

            const criteresObj = {
                chambres: chVal,
                dpe: dpeVal,
                atouts: atoutsVal,
                terrain: terrainVal,
                assainissement: assainVal
            };

            // 1. Interrogation directe de Google Sheets (Base ECM V2) avec normalisation & repli secteur
            const webAppUrl = "https://script.google.com/macros/s/AKfycbz3-6_6lZvLyKcnYC5P6NiB_qyP9EOIjMguEahlGvk8ZtxMVr7ckXlilD0Mgr468fYW/exec";

            async function interrogerBaseECM(cibleCommune) {
                const paramsUrl = `?action=estimer&commune=${encodeURIComponent(cibleCommune)}&surface=${surfaceVal}&type=${encodeURIComponent(typeVal)}&etat=${encodeURIComponent(etatVal)}&chambres=${encodeURIComponent(chVal)}&dpe=${encodeURIComponent(dpeVal)}&atouts=${encodeURIComponent(atoutsVal)}&assainissement=${encodeURIComponent(assainVal)}`;
                const response = await fetch(webAppUrl + paramsUrl);
                return await response.json();
            }

            let dataResult = null;
            try {
                dataResult = await interrogerBaseECM(communeNorm);

                // Si la commune exacte n'a pas de match dans ECM, repli sur le code postal puis sur Nontron
                if (!dataResult || !dataResult.success || dataResult.specificite) {
                    if (cpVal) {
                        const resCp = await interrogerBaseECM(cpVal);
                        if (resCp && resCp.success && !resCp.specificite) dataResult = resCp;
                    }
                    if ((!dataResult || !dataResult.success || dataResult.specificite) && communeNorm !== 'NONTRON') {
                        const resSecteur = await interrogerBaseECM('NONTRON');
                        if (resSecteur && resSecteur.success && !resSecteur.specificite) dataResult = resSecteur;
                    }
                }
            } catch (err) {
                console.error("Erreur interrogation Google Sheets:", err);
            }

            const badgeElem = document.getElementById('result-property-badge');
            const inZoneBox = document.getElementById('result-in-zone');
            const outZoneBox = document.getElementById('result-out-zone');
            const tagsContainer = document.getElementById('result-criteria-tags');
            const warningText = document.getElementById('result-warning-text');

            if (badgeElem) badgeElem.textContent = `${typeVal} • ${surfaceVal} m² • ${chVal} • ${communeVal}`;

            let fourchetteTexte = "";

            // 2. Traitement de la réponse & application des pondérations métier
            if (dataResult && dataResult.success && !dataResult.specificite) {
                const affine = appliquerPonderationsMetier(dataResult.prix_bas, dataResult.prix_haut, criteresObj);
                fourchetteTexte = `${affine.prixBas.toLocaleString('fr-FR')} € – ${affine.prixHaut.toLocaleString('fr-FR')} €`;

                document.getElementById('result-price-range').textContent = fourchetteTexte;
                document.getElementById('result-avg-sqm').textContent = `${dataResult.moyenne_m2.toLocaleString('fr-FR')} €`;
                document.getElementById('result-competition-count').textContent = dataResult.nb_concurrents;

                inZoneBox.style.display = 'block';
                outZoneBox.style.display = 'none';
            } else if (dataResult && dataResult.specificite) {
                fourchetteTexte = "Non chiffrée en direct (hors base / atypique)";
                inZoneBox.style.display = 'none';
                outZoneBox.style.display = 'block';
            } else {
                let basePrixM2 = typeVal.includes('Pavillon') ? 1550 : 1380;
                if (etatVal.includes('rafraîchir')) basePrixM2 *= 0.88;
                if (etatVal.includes('Rénovation')) basePrixM2 *= 0.60;

                const prixEstime = Math.round((surfaceVal * basePrixM2) / 1000) * 1000;
                const prixBasSecours = Math.round((prixEstime * 0.92) / 1000) * 1000;
                const prixHautSecours = Math.round((prixEstime * 1.08) / 1000) * 1000;
                const affine = appliquerPonderationsMetier(prixBasSecours, prixHautSecours, criteresObj);

                fourchetteTexte = `${affine.prixBas.toLocaleString('fr-FR')} € – ${affine.prixHaut.toLocaleString('fr-FR')} € (secours)`;

                document.getElementById('result-price-range').textContent = `${affine.prixBas.toLocaleString('fr-FR')} € – ${affine.prixHaut.toLocaleString('fr-FR')} €`;
                document.getElementById('result-avg-sqm').textContent = `${Math.round(basePrixM2).toLocaleString('fr-FR')} €`;
                document.getElementById('result-competition-count').textContent = "4";

                inZoneBox.style.display = 'block';
                outZoneBox.style.display = 'none';
            }

            // Affichage des badges de critères retenus
            if (tagsContainer) {
                const tags = [
                    `État : ${etatVal}`,
                    `DPE : ${dpeVal}`,
                    `Terrain : ${terrainVal}`,
                    `Assainissement : ${assainVal}`
                ];
                if (atoutsVal !== 'Aucun') tags.push(`Atouts : ${atoutsVal}`);

                tagsContainer.innerHTML = tags.map(t => `<span class="criteria-tag">${t}</span>`).join('');
            }

            // Message d'alerte dynamique selon le DPE
            if (warningText) {
                if (dpeVal === 'F ou G') {
                    warningText.innerHTML = `Votre bien étant classé <strong>F ou G</strong>, une décote énergétique a déjà été intégrée. Une visite sur place permet d'évaluer le coût réel des travaux d'isolation/chauffage pour défendre votre prix net vendeur auprès des banques.`;
                } else if (dpeVal === 'Inconnu') {
                    warningText.innerHTML = `Votre DPE n'étant pas encore renseigné, le calcul est basé sur une classe moyenne (D). En Périgord Vert, un classement F ou G peut entraîner <strong>20 000 à 45 000 € d'écart</strong> : seule une analyse sur place permet de figer le prix exact.`;
                } else {
                    warningText.innerHTML = `Ce positionnement intègre votre DPE (${dpeVal}), vos prestations et le stock concurrentiel local. Seule une visite sur place (toiture, environnement, exposition) permet de figer le prix net vendeur qui déclenchera une offre rapide.`;
                }
            }

            // 3. Notification NTFY immédiate avec tous les critères et la fourchette affinée
            const adresseAffichee = address ? `${address} (${communeVal})` : `${communeVal} (adresse non renseignée)`;
            const ntfyMessage = `[LP Estimation - Base ECM]
👤 ${name} - 📞 ${phone}
📍 ${adresseAffichee}
🏠 ${typeVal} • ${surfaceVal} m² • ${chVal} • Terrain: ${terrainVal}
🔨 État: ${etatVal} • DPE: ${dpeVal}
🌿 Atouts: ${atoutsVal} • Assainissement: ${assainVal}
💰 Fourchette affinée: ${fourchetteTexte}`;

            sendNtfy("Prospect Estimation : " + name, ntfyMessage, "house,euro", "high");

            // --- CONVERSION GOOGLE ADS (Lead Simulateur Périgord Vert) ---
            if (typeof gtag === 'function') {
                gtag('event', 'conversion', {
                    'send_to': 'AW-11242044118/wMtCCOKQyLgdENb1z_Ap',
                    'value': 1.0,
                    'currency': 'EUR'
                });
            }

            // 4. Transition vers l'écran résultat
            step3.style.display = 'none';
            stepResult.style.display = 'block';
            if (stepIndicator) stepIndicator.textContent = 'Résultat';
        });
    }

    // --- 4.10 RECOMMENCER / MODIFIER L'ESTIMATION ---
    const btnRestart = document.getElementById('btn-restart-estimation');
    if (btnRestart) {
        btnRestart.addEventListener('click', () => {
            if (stepResult && step1) {
                stepResult.style.display = 'none';
                step1.style.display = 'block';
                if (stepIndicator) stepIndicator.textContent = 'Étape 1 / 3';
                if (btnSubmit) {
                    btnSubmit.disabled = false;
                    btnSubmit.innerHTML = "Afficher ma fourchette maintenant →";
                }
            }
        });
    }

});
