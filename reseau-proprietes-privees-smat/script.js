document.addEventListener('DOMContentLoaded', () => {

    // --- CONFIGURATION COMMUNE NTFY ---
    const NTFY_TOPIC = "lp-visite-sylvain-982";
    const OBSERVATOIRE_URL = "https://cioo.io/estimation-immo-perigord-vert/";

    function sendNtfy(title, message, tags = "eyes", priority = "default") {
        const url = `https://ntfy.sh/${NTFY_TOPIC}?title=${encodeURIComponent(title)}&tags=${encodeURIComponent(tags)}&priority=${priority}`;
        return fetch(url, {
            method: 'POST',
            mode: 'no-cors',
            body: message
        }).catch(err => console.error("Erreur ntfy:", err));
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
            else if (link.closest('.contact-form-col')) zone = "Sous la passerelle estimation";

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


    // --- 5. PASSERELLE VERS L'OBSERVATOIRE ESTIMATION EN DIRECT ---
    const btnLaunch = document.getElementById('btn-launch-observatoire');
    const bridgeCommune = document.getElementById('bridge_commune');
    const bridgeSurface = document.getElementById('bridge_surface');

    if (btnLaunch) {
        btnLaunch.addEventListener('click', () => {
            const commune = bridgeCommune ? bridgeCommune.value.trim() : '';
            const surface = bridgeSurface ? bridgeSurface.value.trim() : '';

            const targetUrl = new URL(OBSERVATOIRE_URL);
            if (commune) targetUrl.searchParams.set('commune', commune);
            if (surface && parseInt(surface, 10) > 0) targetUrl.searchParams.set('surface', surface);

            // Conservation éventuelle des paramètres Google Ads / UTM
            const currentParams = new URLSearchParams(window.location.search);
            ['gclid', 'utm_source', 'utm_medium', 'utm_campaign'].forEach(param => {
                if (currentParams.has(param)) {
                    targetUrl.searchParams.set(param, currentParams.get(param));
                }
            });

            const infoDetail = (commune || surface)
                ? ` (${commune || 'commune libre'} • ${surface ? surface + ' m²' : 'surface libre'})`
                : '';
            sendNtfy("➡️ Passage vers Simulateur ECM", `Un visiteur de ta carte de visite lance le simulateur${infoDetail}`, "rocket");

            window.location.href = targetUrl.toString();
        });
    }

});
