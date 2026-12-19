document.addEventListener('DOMContentLoaded', () => {

    // --- CONFIGURATION COMMUNE NTFY ---
     // --- CONFIGURATION COMMUNE NTFY (VIA RELAIS GOOGLE APPS SCRIPT) ---
    const NTFY_TOPIC = "lp-visite-sylvain-982";
    const NTFY_RELAY_URL = "https://script.google.com/macros/s/AKfycbxdaNTnVqFBGTX1b93QFf-yZGV_VxC8EWE8p--t1belqtiTrOuFYnN60_Jer1OGtjHRSA/exec";

    function sendNtfy(title, message, tags = "eyes", priority = "default") {
        return fetch(NTFY_RELAY_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify({
                topic: NTFY_TOPIC,
                title: title,
                message: message,
                tags: tags,
                priority: priority
            })
        }).catch(err => console.error("Erreur relais ntfy:", err));
    }


    // --- 0. NOTIFICATION NTFY DE VISITE (CARTE DE VISITE) ---
    if (!sessionStorage.getItem('ntfy_visit_sent')) {
        const urlParams = new URLSearchParams(window.location.search);
        const ref = document.referrer;
        let provenance = "Direct";

        if (urlParams.has('gclid')) {
            provenance = "Google Ads (Campagne payante)";
        } else if (urlParams.get('source') === 'fiche-google' || urlParams.get('utm_source') === 'google_business') {
            provenance = "Fiche Google Établissement";
        } else if (ref && ref.includes('google.')) {
            provenance = "Google (Recherche / Maps)";
        } else if (ref) {
            provenance = `Lien externe : ${ref}`;
        }

        const messageVisite = `Visiteur sur Carte de Visite LP Nontron (${provenance})`;

        sendNtfy("👀 Visiteur Carte de Visite", messageVisite, "eyes")
            .then(() => {
                sessionStorage.setItem('ntfy_visit_sent', 'true');
            });
    }


    // --- 0.1 MOUCHARD NTFY : CLICS SUR LE NUMÉRO DE TÉLÉPHONE ---
    document.querySelectorAll('a[href^="tel:"]').forEach(link => {
        link.addEventListener('click', () => {
            let zone = "Carte de Visite";
            if (link.closest('.navbar')) zone = "Barre du haut (Carte de visite)";
            else if (link.closest('.mobile-sticky-cta')) zone = "Bouton flottant mobile (Carte de visite)";
            else if (link.closest('.local-anchor-card')) zone = "Carte photo Nontron";

            sendNtfy("📞 Clic téléphone Carte de Visite", `Un visiteur a cliqué pour appeler (${zone})`, "telephone_receiver", "high");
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
    const cookieBanner = document.getElementById('cookie-banner') || document.getElementById('cookieBanner');
    const acceptBtn = document.getElementById('cookie-accept') || document.getElementById('cookieAccept');
    const rejectBtn = document.getElementById('cookie-reject') || document.getElementById('cookieRefuse');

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
        }, 1000);
    }

    if (acceptBtn) acceptBtn.addEventListener('click', () => updateConsent(true));
    if (rejectBtn) rejectBtn.addEventListener('click', () => updateConsent(false));


    // --- 3. GESTION MODALE VIDÉO MÉTHODE (50 SECONDES) ---
    const videoModal = document.getElementById("video-modal") || document.getElementById("videoModal");
    const openVideoBtn = document.getElementById("open-video-btn") || document.getElementById("openVideoBtn");
    const closeVideoBtn = document.getElementById("close-video") || document.getElementById("closeVideoBtn");
    const youtubePlayer = document.getElementById("youtube-player") || document.getElementById("videoIframe");
    const videoUrl = "https://www.youtube.com/embed/ePCvHf_q9JE?autoplay=1";

    if (openVideoBtn && videoModal && youtubePlayer) {
        openVideoBtn.addEventListener("click", (e) => {
            e.preventDefault();
            youtubePlayer.src = videoUrl;
            videoModal.style.display = "block";

            if (!sessionStorage.getItem('ntfy_video_sent')) {
                sendNtfy("🎬 Vidéo méthode lancée", "Un visiteur regarde la vidéo méthode (50 sec)", "clapper");
                sessionStorage.setItem('ntfy_video_sent', 'true');
            }
        });

        const stopAndCloseVideo = () => {
            videoModal.style.display = "none";
            youtubePlayer.src = "";
        };

        if (closeVideoBtn) closeVideoBtn.addEventListener("click", stopAndCloseVideo);
        window.addEventListener("click", (event) => {
            if (event.target === videoModal) stopAndCloseVideo();
        });
    }


    // --- 4. GESTION MENTIONS LÉGALES ---
    const legalModal = document.getElementById("legal-modal") || document.getElementById("legalModal");
    const openLegalBtn = document.getElementById("open-legal") || document.getElementById("openModalBtn");
    const closeLegalBtn = legalModal ? (legalModal.querySelector(".close-btn") || document.getElementById("closeModalBtn")) : null;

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


    // --- 5. FORMULAIRE DE RAPPEL DIRECT (NOM + TÉLÉPHONE) ---
    const projetGroup = document.getElementById('projetGroup');
    const projetHidden = document.getElementById('projet_client');
    if (projetGroup && projetHidden) {
        const buttons = projetGroup.querySelectorAll('.pill-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                buttons.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                projetHidden.value = btn.dataset.value;
            });
        });
    }

    const callbackName = document.getElementById('callback_name');
    const callbackPhone = document.getElementById('callback_phone');
    const btnSubmitCallback = document.getElementById('btn-submit-callback');
    const callbackFormBox = document.getElementById('callback-form-box');
    const callbackSuccessBox = document.getElementById('callback-success-box');
    const btnResetCallback = document.getElementById('btn-reset-callback');

    if (callbackPhone) {
        callbackPhone.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, '');
            if (val.length > 10) val = val.substring(0, 10);
            e.target.value = val.replace(/(\d{2})(?=\d)/g, '$1 ');
        });
    }

    if (btnSubmitCallback) {
        btnSubmitCallback.addEventListener('click', () => {
            const name = callbackName ? callbackName.value.trim() : '';
            const phone = callbackPhone ? callbackPhone.value.trim() : '';
            const projet = projetHidden ? projetHidden.value : 'Contact';

            if (!name) {
                callbackName.focus();
                alert("Merci d'indiquer votre nom ou prénom.");
                return;
            }

            const cleanPhone = phone.replace(/\D/g, '');
            const fauxNumeros = [
                '0600000000', '0700000000', '0500000000',
                '0612345678', '0712345678', '0512345678',
                '0601020304', '0701020304', '0611223344',
                '0699999999', '0799999999', '0666666666'
            ];
            const estValide = /^(06|07|05)\d{8}$/.test(cleanPhone);
            const estSuiteIdentique = /^(\d)\1{9}$/.test(cleanPhone);

            if (!estValide || fauxNumeros.includes(cleanPhone) || estSuiteIdentique) {
                callbackPhone.focus();
                alert("Merci d'indiquer un numéro de téléphone valide (commençant par 06, 07 ou 05).");
                return;
            }

            const ntfyMsg = `[Carte de Visite - Demande de rappel]
👤 ${name}
📞 ${phone}
🎯 Objet : ${projet}`;

            sendNtfy("📞 Demande de rappel : " + name, ntfyMsg, "telephone_receiver,star", "high");

            if (typeof gtag === 'function') {
                gtag('event', 'conversion', {
                    'send_to': 'AW-11242044118/wMtCCOKQyLgdENb1z_Ap',
                    'value': 1.0,
                    'currency': 'EUR'
                });
            }

            document.getElementById('callback-confirm-name').textContent = name;
            document.getElementById('callback-confirm-phone').textContent = phone;
            callbackFormBox.style.display = 'none';
            callbackSuccessBox.style.display = 'block';
        });
    }

    if (btnResetCallback) {
        btnResetCallback.addEventListener('click', () => {
            callbackSuccessBox.style.display = 'none';
            callbackFormBox.style.display = 'block';
            if (callbackName) callbackName.value = '';
            if (callbackPhone) callbackPhone.value = '';
        });
    }

    // --- 6. MOUCHARD CLIC VERS L'OUTIL D'ESTIMATION EN LIGNE ---
    const btnGoObservatoire = document.getElementById('btn-go-observatoire');
    if (btnGoObservatoire) {
        btnGoObservatoire.addEventListener('click', () => {
            sendNtfy("➡️ Clic vers Simulateur ECM", "Un visiteur de ta carte de visite ouvre le simulateur d'estimation en ligne", "rocket");
        });
    }

});
