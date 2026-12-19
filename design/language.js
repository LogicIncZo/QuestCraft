/* ==========================================================================
   QuestCraft — Design language reference behaviour
   Small progressive enhancements for design/language.html:
   scroll-spy navigation, swatch copy, motion replay and segmented control.
   ========================================================================== */

(() => {
    'use strict';

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isReducedMotion = () => reducedMotionQuery.matches;

    /* ----------------------------------------------------------------------
       Live region for copy feedback
       ---------------------------------------------------------------------- */
    const live = document.createElement('div');
    live.className = 'dl-sr';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    document.body.appendChild(live);

    let liveTimer = null;
    function announce(message) {
        window.clearTimeout(liveTimer);
        live.textContent = '';
        window.setTimeout(() => {
            live.textContent = message;
        }, 30);
        liveTimer = window.setTimeout(() => {
            live.textContent = '';
        }, 2200);
    }

    /* ----------------------------------------------------------------------
       Scroll-spy navigation
       ---------------------------------------------------------------------- */
    const navLinks = Array.from(document.querySelectorAll('.dl-nav a[href^="#"]'));
    const sections = navLinks
        .map((link) => document.querySelector(link.getAttribute('href')))
        .filter(Boolean);
    const sideNav = document.querySelector('.dl-nav');
    let currentSectionId = null;

    function setActive(id, scrollNav = false) {
        if (id === currentSectionId) return;
        currentSectionId = id;
        let activeLink = null;
        navLinks.forEach((link) => {
            const active = link.getAttribute('href') === `#${id}`;
            link.classList.toggle('active', active);
            if (active) {
                link.setAttribute('aria-current', 'true');
                activeLink = link;
            } else {
                link.removeAttribute('aria-current');
            }
        });
        // On phones/tablets the nav is a horizontal pill strip; bring a
        // partially hidden active pill into view without moving the page.
        if (scrollNav && activeLink && sideNav && sideNav.scrollWidth > sideNav.clientWidth + 4) {
            const navRect = sideNav.getBoundingClientRect();
            const linkRect = activeLink.getBoundingClientRect();
            if (linkRect.left < navRect.left + 8 || linkRect.right > navRect.right - 8) {
                const target =
                    sideNav.scrollLeft +
                    (linkRect.left + linkRect.width / 2) -
                    (navRect.left + navRect.width / 2);
                sideNav.scrollTo({
                    left: Math.max(0, target),
                    behavior: isReducedMotion() ? 'auto' : 'smooth',
                });
            }
        }
    }

    if (sections.length) {
        let ticking = false;

        function updateActive() {
            ticking = false;
            const offset = window.innerWidth <= 1024 ? 140 : 100;
            const probe = window.scrollY + offset;
            let current = sections[0];
            for (const section of sections) {
                const top = section.getBoundingClientRect().top + window.scrollY;
                if (top <= probe) {
                    current = section;
                } else {
                    break;
                }
            }
            if (
                window.innerHeight + window.scrollY >=
                document.documentElement.scrollHeight - 4
            ) {
                current = sections[sections.length - 1];
            }
            setActive(current.id, true);
        }

        function requestUpdate() {
            if (ticking) return;
            ticking = true;
            window.requestAnimationFrame(updateActive);
        }

        window.addEventListener('scroll', requestUpdate, { passive: true });
        window.addEventListener('resize', requestUpdate);
        window.addEventListener('hashchange', requestUpdate);

        navLinks.forEach((link) => {
            link.addEventListener('click', () => {
                const id = link.getAttribute('href').slice(1);
                currentSectionId = null;
                setActive(id, false);
            });
        });

        updateActive();
    }

    /* ----------------------------------------------------------------------
       Swatch click-to-copy
       ---------------------------------------------------------------------- */
    async function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch {
                // fall through to the textarea fallback
            }
        }
        try {
            const area = document.createElement('textarea');
            area.value = text;
            area.setAttribute('readonly', '');
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(area);
            return ok;
        } catch {
            return false;
        }
    }

    document.querySelectorAll('.dl-swatch[data-copy]').forEach((swatch) => {
        swatch.addEventListener('click', async () => {
            const token = swatch.dataset.copy;
            const ok = await copyText(token);
            if (ok) {
                swatch.classList.add('is-copied');
                announce(`Copied ${token}`);
                window.setTimeout(() => swatch.classList.remove('is-copied'), 1200);
            } else {
                announce(`Could not copy ${token}. Select it manually.`);
            }
        });
    });

    /* ----------------------------------------------------------------------
       Segmented control demo
       ---------------------------------------------------------------------- */
    document.querySelectorAll('[data-seg-group]').forEach((group) => {
        const buttons = Array.from(group.querySelectorAll('button'));
        buttons.forEach((button) => {
            button.addEventListener('click', () => {
                buttons.forEach((other) => {
                    const active = other === button;
                    other.classList.toggle('active', active);
                    other.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
            });
        });
    });

    /* ----------------------------------------------------------------------
       Motion specimen replay
       ---------------------------------------------------------------------- */
    const replayBtn = document.getElementById('motionReplay');
    const motionCard = document.getElementById('motionCard');
    const motionDie = document.getElementById('motionDie');
    const motionToken = document.getElementById('motionToken');
    const motionBar = document.getElementById('motionBar');
    const motionStatus = document.getElementById('motionStatus');

    if (replayBtn && motionCard && motionDie && motionToken && motionBar) {
        const timers = [];
        let playing = false;

        function after(ms, fn) {
            timers.push(window.setTimeout(fn, ms));
        }

        function resetMotion() {
            timers.forEach((timer) => window.clearTimeout(timer));
            timers.length = 0;
            motionCard.classList.remove('replay');
            motionDie.classList.remove('rolling', 'landed');
            motionToken.classList.remove('hop');
            motionBar.style.width = '35%';
        }

        function replay() {
            if (playing) return;
            playing = true;
            replayBtn.disabled = true;
            resetMotion();

            if (isReducedMotion()) {
                motionBar.style.width = '78%';
                if (motionStatus) motionStatus.textContent = 'Reduced motion: state resolved instantly.';
                after(320, () => {
                    playing = false;
                    replayBtn.disabled = false;
                });
                return;
            }

            if (motionStatus) motionStatus.textContent = 'Rolling the dice…';
            // Card entrance
            void motionCard.offsetWidth;
            motionCard.classList.add('replay');
            // Dice tumble, then land
            motionDie.classList.add('rolling');
            after(480, () => {
                motionDie.classList.remove('rolling');
                void motionDie.offsetWidth;
                motionDie.classList.add('landed');
                if (motionStatus) motionStatus.textContent = 'Moving 3 spaces…';
            });
            after(300, () => motionDie.classList.remove('landed'));
            // Token hop
            after(560, () => motionToken.classList.add('hop'));
            // Resource bar and settle
            after(660, () => {
                motionBar.style.width = '78%';
                if (motionStatus) motionStatus.textContent = 'Resolved. Ready.';
            });
            after(1200, () => {
                motionToken.classList.remove('hop');
                playing = false;
                replayBtn.disabled = false;
            });
        }

        replayBtn.addEventListener('click', replay);
        if (motionStatus && isReducedMotion()) {
            motionStatus.textContent = 'Reduced motion is on: replay resolves instantly.';
        }
    }
})();
