/* ==========================================================================
   QuestCraft — "The Game Table, rebuilt" · static UX prototype logic
   Not shipped. Uses generated data in design/quests-data.js.
   ========================================================================== */

(() => {
    'use strict';

    const QUESTS = Array.isArray(window.QUEST_DATA) ? window.QUEST_DATA : [];
    const CUSTOM_QUESTS = [];
    const SAVE_KEY = 'questcraft-prototype-save-v1';

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
    const esc = (value) =>
        String(value ?? '').replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
        })[ch]);

    const PLAYER_COLORS = ['#d9a441', '#5e9aa8', '#c97b63', '#9a8fc0'];
    const PLAYER_SHAPES = ['circle', 'square', 'pill', 'hex'];
    const MAX_PLAYERS = 4;
    const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const SPACE_META = {
        START: { label: 'Start', icon: 'flag', tone: 'moss' },
        PROPERTY: { label: 'Property', icon: null, tone: 'brass' },
        CHANCE: { label: 'Chance', icon: 'spark', tone: 'plum' },
        TAX: { label: 'Fee', icon: 'receipt', tone: 'clay' },
        UTILITY: { label: 'Utility', icon: 'bolt', tone: 'tide' },
        JAIL: { label: 'Jail', icon: 'shield', tone: 'stone' },
        COMMUNITY_CHEST: { label: 'Community', icon: 'chest', tone: 'tide' },
        FREE_PARKING: { label: 'Parking', icon: 'parking', tone: 'stone' },
        GO_TO_JAIL: { label: 'Go to jail', icon: 'alert', tone: 'clay' },
    };

    const CATEGORY_BY_ID = {
        'aadhaar-quest': 'Civics · Identity',
        'architects-of-ai-quest': 'Technology · AI',
        'chennai_-city-of-mayors-quest': 'Governance · City',
        'carbon-crawl-quest': 'Climate · Sustainability',
        'paws-&-progress_-city-strays-quest': 'Community · Animal welfare',
        'equity-&-etiquette_-the-vishaka-challenge-quest': 'Workplace · Rights',
        'foodie-fun_-the-healthy-habits-game-quest': 'Health · Nutrition',
        'metro-master_-urban-transit-challenge-quest': 'Transit · Cities',
        'validation-quest': 'Reference · Sample',
    };

    const state = {
        page: 'library',
        sessionMode: 'demo',
        dialog: null,
        toastTimer: null,
        setupQuest: null,
        setupMode: 'multi',
        setupCount: 3,
        setupNames: ['Player 1', 'Player 2', 'Player 3', 'Player 4'],
    };

    const game = {
        data: null,
        run: 0,
        timers: [],
        diceInterval: null,
        tileEls: [],
    };

    function getQuest(id) {
        return [...QUESTS, ...CUSTOM_QUESTS].find((q) => q.id === id) || null;
    }

    function deedColor(tw) {
        const value = String(tw || '');
        if (/amber|yellow|orange/.test(value)) return 'var(--deed-brass)';
        if (/red|rose/.test(value)) return 'var(--deed-clay)';
        if (/green|emerald|lime|teal/.test(value)) return 'var(--deed-moss)';
        if (/blue|sky|cyan/.test(value)) return 'var(--deed-tide)';
        if (/indigo|purple|pink|violet|fuchsia/.test(value)) return 'var(--deed-plum)';
        return 'var(--deed-stone)';
    }

    function initials(name) {
        const cleaned = String(name || '?')
            .replace(/\(.*?\)/g, ' ')
            .trim();
        const parts = cleaned.split(/\s+/).filter(Boolean);
        if (!parts.length) return '?';
        return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
    }

    function tokenHtml(name, playerIndex, extraClass = '') {
        const color = PLAYER_COLORS[playerIndex % PLAYER_COLORS.length];
        const shape = PLAYER_SHAPES[playerIndex % PLAYER_SHAPES.length];
        return `<span class="token ${extraClass}" data-shape="${shape}" style="--pc:${color}" aria-hidden="true">${esc(initials(name))}</span>`;
    }

    function resChip(name, colorVar) {
        return `<span class="res-chip"><span class="res-dot" style="--res:${colorVar}"></span>${esc(name)}</span>`;
    }

    function toast(message) {
        const el = $('#toast');
        if (!el) return;
        el.textContent = message;
        el.hidden = false;
        el.style.animation = 'none';
        void el.offsetWidth;
        el.style.animation = '';
        clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => {
            el.hidden = true;
        }, 2800);
    }

    /* ----------------------------------------------------------------------
       Dialogs
       ---------------------------------------------------------------------- */

    function closeDialog() {
        if (state.dialog) {
            state.dialog.remove();
            state.dialog = null;
        }
    }

    // actions: [{ label, variant, onClick, close }]
    function showDialog({ kicker = 'QuestCraft', title, bodyHtml, actions = [] }) {
        closeDialog();
        const wrap = document.createElement('div');
        wrap.className = 'modal-backdrop';
        wrap.id = 'dialogModal';
        const actionHtml = actions
            .map(
                (a, i) =>
                    `<button class="btn ${a.variant || 'btn-paper'} btn-sm" type="button" data-dialog-action="${i}">${esc(a.label)}</button>`
            )
            .join('');
        wrap.innerHTML = `
            <div class="paper modal" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
                <div class="paper-band accent-brass"></div>
                <div class="modal-body">
                    <div class="modal-head">
                        <div>
                            <p class="kicker">${esc(kicker)}</p>
                            <h2 id="dialogTitle">${esc(title)}</h2>
                        </div>
                        <button class="icon-btn dialog-close" type="button" aria-label="Close dialog">${icon('close')}</button>
                    </div>
                    ${bodyHtml || ''}
                    <div class="modal-actions">${actionHtml}</div>
                </div>
            </div>`;
        document.body.appendChild(wrap);
        state.dialog = wrap;
        wrap.addEventListener('click', (event) => {
            if (event.target === wrap) closeDialog();
        });
        $('.dialog-close', wrap).addEventListener('click', closeDialog);
        $$('[data-dialog-action]', wrap).forEach((btn) => {
            btn.addEventListener('click', () => {
                const action = actions[Number(btn.dataset.dialogAction)];
                if (!action) return;
                if (action.onClick) action.onClick();
                if (action.close !== false) closeDialog();
            });
        });
        const focusTarget = $('[data-dialog-action]', wrap) || $('.dialog-close', wrap);
        if (focusTarget) focusTarget.focus();
        return wrap;
    }

    function openConfirm({ kicker, title, body, confirmLabel, cancelLabel = 'Cancel', onConfirm }) {
        showDialog({
            kicker,
            title,
            bodyHtml: `<p class="settings-desc">${esc(body)}</p>`,
            actions: [
                { label: cancelLabel, variant: 'btn-paper btn-sm' },
                {
                    label: confirmLabel,
                    variant: 'btn-danger',
                    onClick: onConfirm,
                },
            ],
        });
    }

    function openInfoDialog(quest, sectionName) {
        if (!quest) return;
        const section = (quest.footerSections || []).find((s) =>
            String(s.title || '')
                .toLowerCase()
                .startsWith(sectionName.toLowerCase())
        );
        const title = section?.title || sectionName;
        let content =
            section?.content ||
            (sectionName === 'About'
                ? quest.description
                : 'Roll two dice and move around the board. Resolve the space you land on, follow the card, and keep every resource above zero. The last player with positive resources wins.');
        const paragraphs = String(content)
            .split(/\n+/)
            .filter(Boolean)
            .map((p) => `<p>${esc(p)}</p>`)
            .join('');
        showDialog({
            kicker: sectionName === 'About' ? 'About this quest' : 'How to play',
            title: `${quest.name} · ${title}`,
            bodyHtml: `<div class="modal-story">${paragraphs}</div>`,
            actions: [{ label: 'Close', variant: 'btn-primary btn-sm' }],
        });
    }

    /* ----------------------------------------------------------------------
       Library + session card
       ---------------------------------------------------------------------- */

    function renderLibrary(query = '') {
        const grid = $('#questGrid');
        const countEl = $('#questCount');
        if (!grid || !countEl) return;
        const all = [...QUESTS, ...CUSTOM_QUESTS];
        const needle = query.trim().toLowerCase();
        const matches = all.filter((q) => {
            if (!needle) return true;
            const haystack = [
                q.name,
                q.description,
                ...(q.resources || []).map((r) => r.name),
                ...(q.locations || []).map((l) => l.name),
            ]
                .join(' ')
                .toLowerCase();
            return haystack.includes(needle);
        });

        countEl.textContent = needle ? `${matches.length} of ${all.length} quests` : `${all.length} quests`;

        if (!matches.length) {
            grid.innerHTML = `<div class="empty-state"><strong>No quest matches “${esc(query.trim())}”</strong>Try a topic like “climate”, “city”, or “AI”, or clear the search to see the full shelf.</div>`;
            return;
        }

        grid.innerHTML = matches
            .map((q) => {
                const kicker = CATEGORY_BY_ID[q.id] || 'Custom quest';
                const resources = (q.resources || []).map((r) => resChip(r.name, deedColor(r.color))).join('');
                return `
                    <button class="quest-card paper" type="button" data-quest="${esc(q.id)}">
                        <span class="quest-band" style="background:${q.accent || '#c9962e'}"></span>
                        <span class="quest-body">
                            <span class="quest-kicker">${esc(kicker)}</span>
                            <span class="quest-title">${esc(q.name)}</span>
                            <span class="quest-desc">${esc(q.description)}</span>
                            <span class="quest-resources">${resources}</span>
                            <span class="quest-foot">
                                <span class="quest-foot-meta">${q.locations.length} spaces</span>
                                <span class="quest-open">Open quest ${icon('arrow')}</span>
                            </span>
                        </span>
                    </button>`;
            })
            .join('');
    }

    function loadSaved() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.questId || !Array.isArray(parsed.players) || !parsed.players.length) return null;
            if (!getQuest(parsed.questId)) return null;
            return normalizeState(parsed);
        } catch (e) {
            return null;
        }
    }

    function saveGame() {
        if (!game.data) return;
        try {
            if (game.data.phase === 'over') {
                localStorage.removeItem(SAVE_KEY);
                return;
            }
            const snapshot = JSON.parse(JSON.stringify(game.data));
            if (snapshot.phase === 'rolling' || snapshot.phase === 'moving') {
                snapshot.phase = 'roll';
                snapshot.card = null;
                snapshot.lastRoll = null;
            }
            localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot));
        } catch (e) {
            // The prototype stays playable even when storage is unavailable.
        }
    }

    function renderSessionCard() {
        const card = $('.session-card');
        if (!card) return;
        const saved = loadSaved();
        if (saved) {
            state.sessionMode = 'saved';
            const quest = getQuest(saved.questId);
            const current = saved.players[saved.current] || saved.players[0];
            card.hidden = false;
            const band = $('.paper-band', card);
            if (band) band.style.background = `linear-gradient(90deg, #a67a20, ${quest.accent || '#c9962e'} 55%, #a67a20)`;
            $('.session-kicker', card).textContent = 'Saved at the table';
            $('h2', card).textContent = quest.name;
            $('.session-meta', card).textContent = `Turn ${saved.turn} · ${current.name}'s turn · ${saved.players.length} players`;
            const spaceName = quest.locations[current.pos % quest.locations.length]?.name || '';
            $('.session-copy', card).textContent =
                saved.card && saved.card.title
                    ? `${saved.card.title} is on the table.`
                    : `${current.name} is ready to roll from ${spaceName}.`;
            const btn = $('#resumeGame', card);
            if (btn) btn.childNodes[0].nodeValue = saved.phase === 'resolve' ? 'Return to the table ' : 'Resume game ';
        } else if (state.sessionMode === 'demo') {
            card.hidden = false;
        } else {
            card.hidden = true;
        }
    }

    function resumeSavedGame() {
        const saved = loadSaved();
        if (saved) {
            enterGame(saved);
            return;
        }
        if (state.sessionMode === 'demo') {
            enterGame(makeDemoState());
        }
    }

    /* ----------------------------------------------------------------------
       Screen navigation
       ---------------------------------------------------------------------- */

    function clearTimers() {
        game.timers.forEach((id) => clearTimeout(id));
        game.timers = [];
        stopDiceTumble();
    }

    function later(fn, ms) {
        const id = setTimeout(() => {
            game.timers = game.timers.filter((t) => t !== id);
            fn();
        }, ms);
        game.timers.push(id);
        return id;
    }

    function closeDrawer() {
        const drawer = $('#aiDrawer');
        const backdrop = $('#aiBackdrop');
        const toggle = $('#aiToggle');
        if (drawer) drawer.hidden = true;
        if (backdrop) backdrop.hidden = true;
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    function showScreen(page) {
        const p = page === 'setup' || page === 'game' ? page : page;
        state.page = p;
        document.body.dataset.screen = p;
        $$('.screen').forEach((screen) => {
            screen.classList.toggle('active', screen.id === `screen-${p}`);
        });
        const navKey = p === 'setup' || p === 'game' ? 'library' : p;
        $$('.mainnav button, .mobile-nav button').forEach((btn) => {
            const active = btn.dataset.nav === navKey;
            btn.classList.toggle('active', active);
            if (active) btn.setAttribute('aria-current', 'page');
            else btn.removeAttribute('aria-current');
        });
        if (p === 'game') {
            requestAnimationFrame(fitBoard);
        }
    }

    function navigate(page) {
        if (state.page === 'game' && game.data && game.data.phase !== 'over') {
            saveGame();
        }
        clearTimers();
        closeDrawer();
        closeDialog();
        closeImportModal();
        if (page === 'game') {
            showScreen('library');
            return;
        }
        if (page === 'library') renderSessionCard();
        showScreen(page);
        const screenEl = $(`#screen-${page}`);
        if (screenEl) screenEl.scrollTop = 0;
    }

    /* ----------------------------------------------------------------------
       AI drawer
       ---------------------------------------------------------------------- */

    function openDrawer() {
        const drawer = $('#aiDrawer');
        const backdrop = $('#aiBackdrop');
        const toggle = $('#aiToggle');
        if (!drawer) return;
        drawer.hidden = false;
        if (backdrop) backdrop.hidden = false;
        if (toggle) toggle.setAttribute('aria-expanded', 'true');
        const closeBtn = $('#aiClose');
        if (closeBtn) closeBtn.focus();
    }

    function initAiDrawer() {
        const toggle = $('#aiToggle');
        const closeBtn = $('#aiClose');
        const backdrop = $('#aiBackdrop');
        const drawer = $('#aiDrawer');
        if (!toggle || !drawer) return;
        toggle.setAttribute('aria-controls', 'aiDrawer');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.addEventListener('click', () => {
            if (drawer.hidden) openDrawer();
            else closeDrawer();
        });
        if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
        if (backdrop) backdrop.addEventListener('click', closeDrawer);

        const body = $('.drawer-body', drawer);
        const rows = $$('.drawer-row', drawer);
        const chat = document.createElement('section');
        chat.className = 'drawer-inline';
        chat.id = 'drawerChat';
        chat.hidden = true;
        chat.innerHTML = `
            <div class="drawer-inline-head">
                <span>Chat with QuestCraft</span>
                <button class="drawer-inline-close" type="button" aria-label="Close chat">${icon('close')}</button>
            </div>
            <div class="chat-log" id="chatLog">
                <div class="chat-msg ai">Ask me about the rules, a quest draft, or the story on the table.</div>
            </div>
            <form class="chat-form" id="chatForm" autocomplete="off">
                <input type="text" id="chatInput" placeholder="Ask about this quest…" aria-label="Message the assistant" />
                <button class="btn btn-dark btn-sm" type="submit">Send</button>
            </form>`;
        const audit = document.createElement('section');
        audit.className = 'drawer-inline';
        audit.id = 'drawerAudit';
        audit.hidden = true;
        audit.innerHTML = `
            <div class="drawer-inline-head">
                <span>Audit log · this session</span>
                <button class="drawer-inline-close" type="button" aria-label="Close audit log">${icon('close')}</button>
            </div>
            <div class="audit-row"><span>Scenario generated · Biometric Mismatch</span><span>1.2s · 640 tok</span></div>
            <div class="audit-row"><span>Connection check · Community</span><span>0.8s · 1 tok</span></div>
            <div class="audit-row"><span>Chat reply</span><span>0.6s · 180 tok</span></div>
            <div class="audit-row"><span>Quest outline · draft</span><span>3.4s · 1,240 tok</span></div>
            <p class="tiny">Every prompt and response is kept on this device only.</p>`;
        const section = $('.drawer-section', drawer);
        if (body) body.insertBefore(audit, section || null);
        if (body) body.insertBefore(chat, section || null);

        function closeInline() {
            chat.hidden = true;
            audit.hidden = true;
            rows.forEach((row) => row.setAttribute('aria-expanded', 'false'));
        }
        function toggleInline(panel, row) {
            const wasOpen = !panel.hidden;
            closeInline();
            if (!wasOpen) {
                panel.hidden = false;
                row.setAttribute('aria-expanded', 'true');
                if (body) panel.scrollIntoView({ block: 'nearest', behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
                if (panel === chat) {
                    const input = $('#chatInput');
                    if (input) input.focus();
                }
            }
        }

        if (rows[0]) {
            rows[0].setAttribute('aria-expanded', 'false');
            rows[0].addEventListener('click', () => toggleInline(chat, rows[0]));
        }
        if (rows[1]) {
            rows[1].setAttribute('aria-expanded', 'false');
            rows[1].addEventListener('click', () => toggleInline(audit, rows[1]));
        }
        $$('.drawer-inline-close', drawer).forEach((btn) => btn.addEventListener('click', closeInline));

        const form = $('#chatForm', chat);
        const input = $('#chatInput', chat);
        const log = $('#chatLog', chat);
        if (form && input && log) {
            form.addEventListener('submit', (event) => {
                event.preventDefault();
                const text = input.value.trim();
                if (!text) return;
                const userMsg = document.createElement('div');
                userMsg.className = 'chat-msg user';
                userMsg.textContent = text;
                log.appendChild(userMsg);
                input.value = '';
                const pending = document.createElement('div');
                pending.className = 'chat-msg ai';
                pending.textContent = 'Thinking…';
                log.appendChild(pending);
                log.scrollTop = log.scrollHeight;
                setTimeout(() => {
                    pending.textContent = makeAiReply(text);
                    if (log) log.scrollTop = log.scrollHeight;
                }, 550);
            });
        }
    }

    function makeAiReply(text) {
        const q = game.data ? getQuest(game.data.questId) : null;
        if (q && /rule|win|goal|bankrupt|how/i.test(text)) {
            const rules = (q.footerSections || []).find((s) => /rule/i.test(s.title || ''));
            if (rules && rules.content) {
                const text = rules.content.replace(/\s+/g, ' ').trim();
                if (text.length <= 280) return text;
                const cut = text.slice(0, 280);
                const lastEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
                return lastEnd > 80 ? cut.slice(0, lastEnd + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
            }
            return 'Roll two dice, move clockwise, resolve the space you land on, and keep every resource above zero. The last player still in the game wins.';
        }
        if (q && game.data) {
            const player = game.data.players[game.data.current];
            const space = q.locations[player.pos % q.locations.length];
            return `At the table, ${player.name} is on ${space.name}. Roll the dice, then resolve the card that lands in the right-hand rail.`;
        }
        return 'In the full app I can explain rules, draft quest changes, and answer questions about any quest on your shelf. Open Play to pull up a quest.';
    }

    /* ----------------------------------------------------------------------
       Import dialog
       ---------------------------------------------------------------------- */

    function openImportModal() {
        const modal = $('#importModal');
        if (!modal) return;
        modal.hidden = false;
        const err = $('#importError');
        if (err) err.hidden = true;
        const url = $('#importModal input[type="url"]');
        if (url) url.focus();
    }

    function closeImportModal() {
        const modal = $('#importModal');
        if (modal) modal.hidden = true;
    }

    function adaptImportedQuest(raw) {
        const en = (v) => (v && typeof v === 'object' ? (v.en ?? Object.values(v)[0]) : v) || '';
        const mapChanges = (list) =>
            (list || [])
                .filter((c) => c && c.name != null && Number.isFinite(Number(c.value)))
                .map((c) => ({ name: String(c.name), value: Number(c.value) }));
        const resources = raw.resources.map((r) => {
            const initial = Number(r.initialValue);
            const safeInitial = Number.isFinite(initial) ? initial : 100;
            return {
                name: en(r.name) || 'Resource',
                initial: safeInitial,
                min: r.minimumValue ?? 0,
                max: r.maximumValue ?? safeInitial * 2,
                color: r.barColor || 'bg-green-500',
            };
        });
        const locations = raw.board.locations.map((l) => ({
            name: en(l.name) || 'Space',
            type: l.type || 'PROPERTY',
            color: l.color || null,
            description: en(l.description) || '',
        }));
        const scenarios = {};
        for (const [key, list] of Object.entries(raw.pregeneratedScenarios || {})) {
            scenarios[key] = (list || []).map((s, i) => ({
                id: s.id || `${key}-${i}`,
                title: en(s.title) || key,
                description: en(s.description) || '',
                choices: (s.choices || []).map((c) => ({
                    text: en(c.text) || 'Choose',
                    outcome: {
                        explanation: en(c.outcome?.explanation) || '',
                        resourceChanges: mapChanges(c.outcome?.resourceChanges),
                    },
                })),
            }));
        }
        return {
            id: `custom-${Date.now()}`,
            accent: '#75688f',
            name: en(raw.name) || 'Imported quest',
            description: en(raw.description) || 'A custom quest added to this prototype shelf.',
            resources,
            locations,
            jailPosition: raw.board.jailPosition ?? null,
            scenarios,
            chanceCards: (raw.chanceCards || []).map((c) => ({
                description: en(c.description) || '',
                resourceChanges: mapChanges(c.resourceChanges),
            })),
            communityChestCards: (raw.communityChestCards || []).map((c) => ({
                description: en(c.description) || '',
                resourceChanges: mapChanges(c.resourceChanges),
            })),
            footerSections: (raw.footerSections || []).map((s) => ({
                title: en(s.title) || '',
                content: en(s.content) || '',
            })),
        };
    }

    function submitImport() {
        const modal = $('#importModal');
        if (!modal) return;
        const err = $('#importError');
        const urlInput = $('input[type="url"]', modal);
        const jsonInput = $('textarea', modal);
        const urlValue = urlInput ? urlInput.value.trim() : '';
        const jsonValue = jsonInput ? jsonInput.value.trim() : '';
        const fail = (message) => {
            if (err) {
                err.textContent = message;
                err.hidden = false;
            }
        };
        if (!urlValue && !jsonValue) {
            fail('Add a quest URL or paste quest JSON first.');
            return;
        }
        if (urlValue && !jsonValue) {
            fail('URL loading is not wired in this static prototype — paste the quest JSON below.');
            return;
        }
        let raw;
        try {
            raw = JSON.parse(jsonValue);
        } catch (e) {
            fail('That is not valid JSON yet. Check for a missing quote, comma, or brace.');
            return;
        }
        if (
            !raw ||
            typeof raw !== 'object' ||
            !raw.name ||
            !raw.board ||
            !Array.isArray(raw.board.locations) ||
            !raw.board.locations.length ||
            !Array.isArray(raw.resources) ||
            !raw.resources.length
        ) {
            fail('A quest needs a name, a board with locations, and at least one resource.');
            return;
        }
        const quest = adaptImportedQuest(raw);
        CUSTOM_QUESTS.push(quest);
        if (urlInput) urlInput.value = '';
        if (jsonInput) jsonInput.value = '';
        if (err) err.hidden = true;
        closeImportModal();
        const search = $('#questSearch');
        if (search) search.value = '';
        renderLibrary('');
        toast(`Added “${quest.name}” to the shelf`);
    }

    /* ----------------------------------------------------------------------
       Quest brief + table setup
       ---------------------------------------------------------------------- */

    function openSetup(quest) {
        if (!quest) return;
        state.setupQuest = quest;
        state.setupMode = 'multi';
        state.setupCount = 3;
        state.setupNames = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
        const n = quest.locations.length;
        $('#setup-title').textContent = quest.name;
        $('#setupDescription').textContent = quest.description;
        $('#setupMeta').textContent = `${n} spaces · 2–4 players · ${quest.resources.length} resources · about 25–35 min`;
        const band = $('#briefBand');
        if (band) band.style.background = `linear-gradient(90deg, #a67a20, ${quest.accent || '#c9962e'} 55%, #a67a20)`;
        const resourceIcons = ['coin', 'clock', 'info'];
        $('#setupResources').innerHTML = quest.resources
            .map(
                (r, i) => `
                <div class="resource-item">
                    <span class="resource-icon">${icon(resourceIcons[i % resourceIcons.length])}</span>
                    <div>
                        <strong>${esc(r.name)}</strong>
                        <span>Starts at ${Number(r.initial).toLocaleString('en-US')}${r.max != null ? ` · range ${Number(r.min ?? 0).toLocaleString('en-US')}–${Number(r.max).toLocaleString('en-US')}` : ''}</span>
                    </div>
                </div>`
            )
            .join('');

        const modeGroup = $('[data-mode]')?.closest('.field');
        $$('#screen-setup [data-mode]').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === state.setupMode));
        renderSetupNames();
        navigate('setup');
        const screenEl = $('#screen-setup');
        if (screenEl) screenEl.scrollTop = 0;
        void modeGroup;
    }

    function renderSetupNames() {
        const single = state.setupMode === 'single';
        const countField = $('#countControl')?.closest('.field');
        if (countField) countField.hidden = single;
        $$('#countControl [data-count]').forEach((btn) => {
            btn.classList.toggle('active', Number(btn.dataset.count) === state.setupCount);
            btn.disabled = single;
        });
        $('#count-label') && ($('#count-label').textContent = 'Players');
        const count = single ? 2 : state.setupCount;
        if (single) state.setupNames[1] = 'Ada (AI)';
        else if (state.setupNames[1] === 'Ada (AI)') state.setupNames[1] = 'Player 2';
        const list = $('#nameList');
        if (!list) return;
        let html = '';
        for (let i = 0; i < count; i += 1) {
            const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
            const shape = PLAYER_SHAPES[i % PLAYER_SHAPES.length];
            const value = single && i === 1 ? 'Ada (AI)' : state.setupNames[i] ?? `Player ${i + 1}`;
            const disabled = single && i === 1;
            html += `
                <label class="name-row">
                    <span class="name-token" data-shape="${shape}" style="--pc:${color}" aria-hidden="true">${esc(initials(value))}</span>
                    <input class="name-input" type="text" maxlength="24" data-player-index="${i}" value="${esc(value)}" aria-label="Seat ${i + 1} name" ${disabled ? 'disabled' : ''} />
                </label>`;
        }
        list.innerHTML = html;
        $$('.name-input', list).forEach((input) => {
            input.addEventListener('input', () => {
                const idx = Number(input.dataset.playerIndex);
                state.setupNames[idx] = input.value;
                const token = input.closest('.name-row')?.querySelector('.name-token');
                if (token) token.textContent = initials(input.value || `Player ${idx + 1}`);
            });
        });
    }

    function startGameFromSetup() {
        const quest = state.setupQuest;
        if (!quest) return;
        const count = state.setupMode === 'single' ? 2 : state.setupCount;
        const configs = [];
        for (let i = 0; i < count; i += 1) {
            const fallback = state.setupMode === 'single' && i === 1 ? 'Ada (AI)' : `Player ${i + 1}`;
            const name = (state.setupNames[i] || '').trim() || fallback;
            configs.push({ name, isAI: state.setupMode === 'single' && i === 1 });
        }
        enterGame(createGame(quest.id, configs));
    }

    /* ----------------------------------------------------------------------
       Game state
       ---------------------------------------------------------------------- */

    function createGame(questId, configs) {
        const quest = getQuest(questId);
        const players = configs.map((c) => {
            const resources = {};
            quest.resources.forEach((r) => {
                resources[r.name] = Number(r.initial);
            });
            return { name: c.name, isAI: !!c.isAI, pos: 0, resources, out: false };
        });
        return {
            questId,
            turn: 1,
            current: 0,
            phase: 'roll',
            players,
            lastRoll: null,
            dice: [1, 1],
            card: null,
            scenarioCursor: {},
            chanceCursor: 0,
            chestCursor: 0,
            flash: null,
            winner: null,
        };
    }

    function normalizeState(input) {
        const data = input;
        data.players = (data.players || []).map((p) => ({ ...p, resources: { ...(p.resources || {}) } }));
        data.scenarioCursor = data.scenarioCursor || {};
        data.chanceCursor = data.chanceCursor || 0;
        data.chestCursor = data.chestCursor || 0;
        data.dice = Array.isArray(data.dice) && data.dice.length === 2 ? data.dice : [1, 1];
        data.flash = null;
        if (data.phase === 'rolling' || data.phase === 'moving') {
            data.phase = 'roll';
            data.card = null;
        }
        if (typeof data.turn !== 'number' || data.turn < 1) data.turn = 1;
        if (!data.players[data.current]) data.current = 0;
        return data;
    }

    function enterGame(data) {
        clearTimers();
        game.run += 1;
        game.data = normalizeState(JSON.parse(JSON.stringify(data)));
        state.sessionMode = 'saved';
        renderGame();
        showScreen('game');
        scheduleAiIfNeeded();
    }

    function makeDemoState() {
        const quest = getQuest('aadhaar-quest') || QUESTS[0];
        const base = createGame(quest.id, [
            { name: 'Player 1', isAI: false },
            { name: 'Player 2', isAI: false },
            { name: 'Player 3', isAI: false },
        ]);
        const values = {
            Money: [1240, 1620, 1480],
            Time: [140, 185, 165],
            Information: [58, 44, 52],
        };
        base.players.forEach((p, i) => {
            p.pos = [1, 12, 23][i] || 0;
            quest.resources.forEach((r) => {
                if (values[r.name] && values[r.name][i] != null) p.resources[r.name] = values[r.name][i];
            });
        });
        base.turn = 3;
        base.current = 0;
        base.lastRoll = 5;
        base.dice = [2, 3];
        base.phase = 'resolve';
        base.card = makeScenarioCard(quest, base, 1);
        return base;
    }

    /* ----------------------------------------------------------------------
       Game chrome: seats, board, tiles, centre, dice
       ---------------------------------------------------------------------- */

    function renderGame() {
        if (!game.data) return;
        renderSeats();
        renderBoard();
        renderCenter();
        renderCardRail();
        updateGameChrome();
        requestAnimationFrame(fitBoard);
        saveGame();
    }

    function updateGameChrome() {
        if (!game.data) return;
        const q = getQuest(game.data.questId);
        const p = game.data.players[game.data.current];
        const screenEl = $('#screen-game');
        if (screenEl) screenEl.dataset.phase = game.data.phase;
        const gq = $('#gameQuestName');
        if (gq) gq.textContent = q.name;
        const turnText = $('#gameTurnText');
        if (turnText) {
            turnText.textContent =
                game.data.phase === 'over'
                    ? `Quest complete · ${game.data.turn} turns`
                    : `${p.name}'s turn · Turn ${game.data.turn}`;
        }
        const phase = game.data.phase;
        let active = 'roll';
        let doneCount = 0;
        if (phase === 'roll' || phase === 'rolling') {
            active = 'roll';
            doneCount = 0;
        } else if (phase === 'moving') {
            active = 'move';
            doneCount = 1;
        } else if (phase === 'resolve') {
            active = 'resolve';
            doneCount = 2;
        } else {
            active = null;
            doneCount = 3;
        }
        const order = ['roll', 'move', 'resolve'];
        $$('#phaseTrack li').forEach((li) => {
            const idx = order.indexOf(li.dataset.phase);
            li.classList.toggle('active', active === li.dataset.phase);
            li.classList.toggle('done', idx < doneCount);
            if (active === li.dataset.phase) li.setAttribute('aria-current', 'step');
            else li.removeAttribute('aria-current');
        });
    }

    function setPhaseTrack(activePhase, doneCount) {
        $$('#phaseTrack li').forEach((li) => {
            const idx = ['roll', 'move', 'resolve'].indexOf(li.dataset.phase);
            li.classList.toggle('active', li.dataset.phase === activePhase);
            li.classList.toggle('done', idx < doneCount);
            if (li.dataset.phase === activePhase) li.setAttribute('aria-current', 'step');
            else li.removeAttribute('aria-current');
        });
    }

    function barPct(value, resource) {
        const min = resource.min ?? 0;
        const max = resource.max ?? (resource.initial ? resource.initial * 2 : 100);
        if (max <= min) return 0;
        return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
    }

    function renderSeats() {
        const list = $('#seatList');
        if (!list || !game.data) return;
        const q = getQuest(game.data.questId);
        const flash = game.data.flash;
        list.innerHTML = game.data.players
            .map((p, idx) => {
                const isCurrent = idx === game.data.current && game.data.phase !== 'over' && !p.out;
                const color = PLAYER_COLORS[idx % PLAYER_COLORS.length];
                const shape = PLAYER_SHAPES[idx % PLAYER_SHAPES.length];
                const rows = q.resources
                    .map((r) => {
                        const rawValue = p.resources[r.name];
                        const value = Number.isFinite(rawValue) ? rawValue : Number(r.initial);
                        const pct = barPct(value, r);
                        const dir = flash && flash.player === idx ? flash.dirs[r.name] : null;
                        const flashClass = dir === 'up' ? ' flash-up' : dir === 'down' ? ' flash-down' : '';
                        return `
                            <div class="seat-res-row">
                                <span class="seat-res-name">${esc(r.name)}</span>
                                <span class="seat-res-val${flashClass}">${Number(value).toLocaleString('en-US')}</span>
                                <span class="seat-bar"><span style="--pct:${pct}%;--res:${deedColor(r.color)}"></span></span>
                            </div>`;
                    })
                    .join('');
                let badge = '';
                if (p.out) badge = '<span class="seat-badge">Out</span>';
                else if (isCurrent) badge = '<span class="seat-badge">Turn</span>';
                return `
                    <article class="seat${isCurrent ? ' current' : ''}${p.out ? ' out' : ''}${idx === game.data.current ? ' is-active-seat' : ''}" aria-label="${esc(p.name)}${isCurrent ? ', current turn' : ''}${p.out ? ', out of the game' : ''}">
                        <div class="seat-head">
                            <span class="token" data-shape="${shape}" style="--pc:${color}" aria-hidden="true">${esc(initials(p.name))}</span>
                            <span class="seat-name">${esc(p.name)}</span>
                            ${p.isAI ? '<span class="seat-ai">AI</span>' : ''}
                            ${badge}
                        </div>
                        <div class="seat-res">${rows}</div>
                    </article>`;
            })
            .join('');
    }

    function isStackBoard() {
        return window.matchMedia('(max-width: 640px)').matches;
    }

    function ringPosition(index, cols) {
        const N = cols;
        if (index === 0) return { col: N, row: N, side: 'corner' };
        if (index <= N - 2) return { col: N - index, row: N, side: 'bottom' };
        if (index === N - 1) return { col: 1, row: N, side: 'corner' };
        if (index <= 2 * N - 3) return { col: 1, row: 2 * N - 1 - index, side: 'left' };
        if (index === 2 * N - 2) return { col: 1, row: 1, side: 'corner' };
        if (index <= 3 * N - 4) return { col: index - 2 * N + 3, row: 1, side: 'top' };
        if (index === 3 * N - 3) return { col: N, row: 1, side: 'corner' };
        return { col: N, row: index - 3 * N + 4, side: 'right' };
    }

    function bandSideFor(side) {
        if (side === 'bottom') return 'top';
        if (side === 'top') return 'bottom';
        if (side === 'left') return 'right';
        if (side === 'right') return 'left';
        return 'top';
    }

    function tileMarkup(loc, index, { bandSide, isStack }) {
        const meta = SPACE_META[loc.type] || SPACE_META.PROPERTY;
        const isProperty = loc.type === 'PROPERTY' || loc.type === 'UTILITY';
        const isCorner =
            loc.type === 'START' ||
            loc.type === 'JAIL' ||
            loc.type === 'FREE_PARKING' ||
            loc.type === 'GO_TO_JAIL' ||
            index === 0;
        const bandTone = isProperty ? deedColor(loc.type === 'UTILITY' ? 'bg-blue-500' : loc.color) : null;
        const hasBand = isProperty && loc.type === 'PROPERTY';
        const side = isStack ? 'top' : bandSide;
        const classes = [
            'tile',
            isProperty ? 'tile--property' : 'tile--special',
            isCorner ? 'tile--corner' : '',
            isProperty ? `band-${side}` : '',
        ]
            .filter(Boolean)
            .join(' ');
        const band = hasBand
            ? `<span class="tile-band band-${side}" style="--deed:${bandTone}"></span>`
            : '';
        const iconHtml = meta.icon ? `<svg class="icon tile-icon" aria-hidden="true"><use href="#i-${meta.icon}"></use></svg>` : '';
        const label = `Space ${index + 1}: ${loc.name}. ${meta.label}.`;
        return {
            classes,
            html: `${band}${iconHtml}<span class="tile-name">${esc(loc.name)}</span><span class="tile-tokens"></span>`,
            label,
        };
    }

    function renderBoard() {
        const board = $('#board');
        if (!board || !game.data) return;
        const q = getQuest(game.data.questId);
        const locations = q.locations;
        const n = locations.length;
        const stack = isStackBoard();
        const track = !stack && (n % 4 !== 0 || n < 8);
        let cols = null;
        let ratio = 1.2;

        board.className = 'board';
        board.style.removeProperty('--cols');
        board.style.removeProperty('--ratio');
        board.style.width = '';
        board.style.height = '';

        if (stack) {
            board.classList.add('board--stack');
            board.setAttribute('aria-label', `${q.name} spaces. Current space first.`);
        } else if (track) {
            board.classList.add('board--track');
            board.setAttribute('aria-label', `${q.name}, ${n} spaces.`);
        } else {
            cols = n / 4 + 1;
            ratio = cols >= 8 ? 1.22 : 1.18;
            board.style.setProperty('--cols', String(cols));
            board.style.setProperty('--ratio', String(ratio));
            board.setAttribute('aria-label', `${q.name} board, ${n} spaces.`);
        }
        board.innerHTML = '';
        game.tileEls = [];

        const center = document.createElement('div');
        center.className = 'board-center';
        center.id = 'boardCenter';
        board.appendChild(center);

        locations.forEach((loc, index) => {
            const pos = cols ? ringPosition(index, cols) : { side: 'top' };
            const bandSide = bandSideFor(pos.side);
            const info = tileMarkup(loc, index, { bandSide, isStack: stack || track });
            const tile = document.createElement('div');
            tile.className = info.classes;
            tile.dataset.index = String(index);
            tile.setAttribute('role', 'group');
            tile.setAttribute('aria-label', info.label);
            tile.title = `${loc.name} · ${(SPACE_META[loc.type] || SPACE_META.PROPERTY).label}`;
            if (cols) {
                tile.style.gridColumn = String(pos.col);
                tile.style.gridRow = String(pos.row);
            }
            tile.innerHTML = info.html;
            board.appendChild(tile);
            game.tileEls[index] = tile;
        });

        renderTokens();
    }

    function renderTokens(hop = null) {
        if (!game.data) return;
        const q = getQuest(game.data.questId);
        const n = q.locations.length;
        game.tileEls.forEach((tile) => {
            if (!tile) return;
            tile.classList.remove('is-current');
            const holder = $('.tile-tokens', tile);
            if (holder) holder.innerHTML = '';
        });
        game.data.players.forEach((p, idx) => {
            const tile = game.tileEls[((p.pos % n) + n) % n];
            if (!tile) return;
            const holder = $('.tile-tokens', tile);
            if (!holder) return;
            const token = document.createElement('span');
            token.className = 'tile-token';
            if (hop && hop.player === idx && hop.index === p.pos) token.classList.add('hop');
            token.dataset.shape = PLAYER_SHAPES[idx % PLAYER_SHAPES.length];
            token.style.setProperty('--pc', PLAYER_COLORS[idx % PLAYER_COLORS.length]);
            token.textContent = initials(p.name);
            token.title = p.name;
            holder.appendChild(token);
        });
        const current = game.data.players[game.data.current];
        if (current && !current.out) {
            const tile = game.tileEls[((current.pos % n) + n) % n];
            if (tile) tile.classList.add('is-current');
        }
    }

    const PIP_MAP = {
        1: [[2, 2]],
        2: [
            [1, 1],
            [3, 3],
        ],
        3: [
            [1, 1],
            [2, 2],
            [3, 3],
        ],
        4: [
            [1, 1],
            [1, 3],
            [3, 1],
            [3, 3],
        ],
        5: [
            [1, 1],
            [1, 3],
            [2, 2],
            [3, 1],
            [3, 3],
        ],
        6: [
            [1, 1],
            [1, 3],
            [2, 1],
            [2, 3],
            [3, 1],
            [3, 3],
        ],
    };

    function pipsHtml(face) {
        return (PIP_MAP[face] || PIP_MAP[1])
            .map(([r, c]) => `<span class="pip" style="grid-row:${r};grid-column:${c}"></span>`)
            .join('');
    }

    function setDieFace(el, face) {
        if (!el) return;
        el.dataset.face = String(face);
        el.innerHTML = pipsHtml(face);
    }

    function dieHtml(face) {
        return `<div class="die" data-face="${face}" aria-label="Die showing ${face}">${pipsHtml(face)}</div>`;
    }

    function centerHtml() {
        const data = game.data;
        const q = getQuest(data.questId);
        const p = data.players[data.current];
        const loc = q.locations[((p.pos % q.locations.length) + q.locations.length) % q.locations.length];
        const color = PLAYER_COLORS[data.current % PLAYER_COLORS.length];
        const shape = PLAYER_SHAPES[data.current % PLAYER_SHAPES.length];
        const dice = data.dice || [1, 1];
        const turnChip = `<span class="token" data-shape="${shape}" style="--pc:${color}" aria-hidden="true">${esc(initials(p.name))}</span>`;

        if (data.phase === 'over') {
            const winner = data.players[data.winner ?? data.current] || p;
            const wIdx = data.winner ?? data.current;
            return `
                <div class="center-kicker">Quest complete</div>
                <div class="center-turn">
                    <span class="token" data-shape="${PLAYER_SHAPES[wIdx % PLAYER_SHAPES.length]}" style="--pc:${PLAYER_COLORS[wIdx % PLAYER_COLORS.length]}" aria-hidden="true">${esc(initials(winner.name))}</span>
                    <span>${esc(winner.name)} wins</span>
                </div>
                <div class="center-result">${data.turn} turns played</div>
                <p class="center-hint">The last seat with positive resources takes the quest.</p>`;
        }

        let result = '';
        let hint = '';
        let buttonLabel = 'Roll dice';
        let disabled = false;
        let buttonIcon = 'play';

        if (data.phase === 'roll') {
            result = `Turn ${data.turn} · ${loc.name}`;
            hint = p.isAI ? `${p.name} is rolling…` : 'Roll two dice, then resolve the space you land on.';
            disabled = p.isAI;
        } else if (data.phase === 'rolling') {
            result = 'Rolling…';
            hint = 'Dice are in the air.';
            buttonLabel = 'Rolling…';
            disabled = true;
        } else if (data.phase === 'moving') {
            result = `Rolled ${data.lastRoll}`;
            hint = `Moving to ${loc.name}…`;
            buttonLabel = 'Moving…';
            disabled = true;
        } else if (data.phase === 'resolve') {
            result = `Rolled ${data.lastRoll} · ${loc.name}`;
            const choiceOpen = data.card && data.card.kind === 'scenario' && data.card.stage === 'choice';
            hint = choiceOpen ? 'Choose a response in the card.' : 'Read the card and continue.';
            buttonLabel = choiceOpen ? 'Choose a response' : 'Pass the dice';
            buttonIcon = 'arrow';
            disabled = true;
        }

        return `
            <div class="center-kicker">${esc(q.name)}</div>
            <div class="center-turn">${turnChip}<span>${esc(p.name)}${p.isAI ? ' · AI' : ''}</span></div>
            <div class="dice-row">${dieHtml(dice[0])}${dieHtml(dice[1])}</div>
            <div class="center-result" id="centerResult" aria-live="polite">${esc(result)}</div>
            <p class="center-hint">${esc(hint)}</p>
            <button class="btn btn-primary" id="rollBtn" type="button" ${disabled ? 'disabled' : ''}>${icon(buttonIcon)}${esc(buttonLabel)}</button>`;
    }

    function renderCenter() {
        const center = $('#boardCenter');
        if (!center || !game.data) return;
        center.innerHTML = centerHtml();
        const rollBtn = $('#rollBtn', center);
        if (rollBtn) rollBtn.addEventListener('click', rollDice);
    }

    function fitBoard() {
        const board = $('#board');
        const stage = $('.board-stage');
        if (!board || !stage || state.page !== 'game' || !game.data) return;
        if (window.innerWidth <= 1024) {
            board.style.width = '';
            board.style.height = '';
            return;
        }
        if (board.classList.contains('board--track') || board.classList.contains('board--stack')) {
            board.style.width = '';
            board.style.height = '';
            return;
        }
        const availW = stage.clientWidth;
        const availH = stage.clientHeight;
        if (availW < 20 || availH < 20) return;
        const ratio = parseFloat(getComputedStyle(board).getPropertyValue('--ratio')) || 1.2;
        let width = Math.min(availW, availH * ratio);
        width = Math.max(260, Math.floor(width));
        board.style.width = `${width}px`;
        board.style.height = `${Math.floor(width / ratio)}px`;
    }

    /* ----------------------------------------------------------------------
       Cards, resources, dice and turn flow
       ---------------------------------------------------------------------- */

    function resolveResource(quest, rawName) {
        const needle = String(rawName ?? '')
            .toLowerCase()
            .trim();
        if (!needle) return null;
        const resources = quest.resources || [];
        return (
            resources.find((r) => r.name.toLowerCase() === needle) ||
            resources.find((r) => needle.includes(r.name.toLowerCase())) ||
            resources.find((r) => r.name.toLowerCase().includes(needle)) ||
            null
        );
    }

    function mapChanges(quest, list) {
        return (list || [])
            .map((c) => {
                const r = resolveResource(quest, c.name);
                if (!r || !Number.isFinite(Number(c.value))) return null;
                return { name: r.name, value: Number(c.value) };
            })
            .filter(Boolean);
    }

    function applyChanges(quest, data, changes) {
        const player = data.players[data.current];
        const applied = [];
        const dirs = {};
        (changes || []).forEach((change) => {
            const r = resolveResource(quest, change.name);
            if (!r) return;
            const value = Number(change.value) || 0;
            const currentRaw = player.resources[r.name];
            const current = Number.isFinite(currentRaw) ? currentRaw : Number(r.initial);
            const next = current + value;
            player.resources[r.name] = next;
            applied.push({ name: r.name, value, next });
            dirs[r.name] = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
        });
        data.flash = { player: data.current, dirs };
        const minMap = {};
        quest.resources.forEach((r) => {
            minMap[r.name] = r.min ?? 0;
        });
        const bankrupt = quest.resources.some((r) => {
            const val = player.resources[r.name];
            return Number.isFinite(val) && val <= (minMap[r.name] ?? 0);
        });
        if (bankrupt) player.out = true;
        return applied;
    }

    function activePlayerIndexes(data) {
        return data.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);
    }

    function checkGameOver(data) {
        const active = activePlayerIndexes(data);
        if (active.length <= 1) {
            data.phase = 'over';
            data.winner = active.length ? active[0] : data.current;
            data.card = { kind: 'over', stage: 'outcome' };
            return true;
        }
        return false;
    }

    function makeScenarioCard(quest, data, locIndex, scenarioIdx = 0) {
        const loc = quest.locations[locIndex];
        const player = data.players[data.current];
        const meta = SPACE_META[loc.type] || SPACE_META.PROPERTY;
        const pool = quest.scenarios && quest.scenarios[loc.name] ? quest.scenarios[loc.name] : [];
        const band = loc.type === 'UTILITY' ? 'band-tide' : 'band-brass';

        if (pool.length) {
            const cursor = data.scenarioCursor[locIndex] || 0;
            const scenario = pool[(cursor + scenarioIdx) % pool.length];
            data.scenarioCursor[locIndex] = cursor + 1;
            return {
                kind: 'scenario',
                kicker: `Scenario · ${loc.name}`,
                title: scenario.title,
                story: scenario.description,
                band,
                stage: 'choice',
                locIndex,
                choices: (scenario.choices || []).map((choice) => ({
                    text: choice.text,
                    changes: mapChanges(quest, choice.outcome?.resourceChanges || []),
                    explanation:
                        choice.outcome?.explanation ||
                        'Your choice shifts the resources on your seat.',
                })),
            };
        }

        const r = quest.resources || [];
        const r0 = r[0];
        const r1 = r[1];
        const r2 = r[2] || r[0];
        const amt = (res, frac, min = 3) => Math.max(min, Math.round((Number(res?.initial) || 100) * frac));
        const choiceA = [];
        const choiceB = [];
        if (r0) {
            choiceA.push({ name: r0.name, value: -amt(r0, 0.05, 5) });
            choiceB.push({ name: r0.name, value: -amt(r0, 0.02, 3) });
        }
        if (r1) choiceA.push({ name: r1.name, value: -Math.max(5, Math.round((Number(r1.initial) || 100) * 0.04)) });
        if (r2) {
            choiceA.push({ name: r2.name, value: 6 });
            choiceB.push({ name: r2.name, value: -3 });
        }
        if (!choiceA.length) choiceA.push({ name: r0?.name || 'Score', value: -5 });
        const n0 = r0?.name || 'your main resource';
        const n1 = r1?.name || 'time';
        const n2 = r2?.name || 'progress';
        return {
            kind: 'scenario',
            kicker: `${meta.label} · ${loc.name}`,
            title: loc.name,
            story: loc.description || `You land on ${loc.name}. Something needs a decision before the dice can pass.`,
            band,
            stage: 'choice',
            locIndex,
            choices: [
                {
                    text: `Lean in: commit ${n0} and ${n1} to do it properly`,
                    changes: choiceA,
                    explanation: `You commit ${n0} and ${n1} to handle ${loc.name}. It costs a little more, but ${n2} improves.`,
                },
                {
                    text: 'Take the cautious route and move on',
                    changes: choiceB,
                    explanation: `You keep most of your ${n0}, but ${n2} slips a little while the problem waits.`,
                },
            ],
            synth: true,
        };
    }

    function makeDeckCard(quest, data, kind, loc) {
        const isChance = kind === 'chance';
        const deck = isChance ? quest.chanceCards : quest.communityChestCards;
        let raw = null;
        if (deck && deck.length) {
            const key = isChance ? 'chanceCursor' : 'chestCursor';
            const cursor = data[key] || 0;
            raw = deck[cursor % deck.length];
            data[key] = cursor + 1;
        }
        const rawChanges = raw && raw.resourceChanges ? raw.resourceChanges : [];
        let changes = mapChanges(quest, rawChanges);
        let description = raw && raw.description ? raw.description : '';
        if (!changes.length) {
            const r0 = quest.resources[0];
            const r2 = quest.resources[2] || quest.resources[0];
            if (r0) changes = [{ name: r0.name, value: -Math.max(5, Math.round((Number(r0.initial) || 100) * 0.03)) }];
            if (r2) changes.push({ name: r2.name, value: 4 });
            description =
                description ||
                loc.description ||
                (isChance
                    ? `A twist at ${loc.name} shifts your resources.`
                    : `The community at ${loc.name} rallies around you.`);
        }
        const applied = applyChanges(quest, data, changes);
        return {
            kind: isChance ? 'chance' : 'chest',
            kicker: `${isChance ? 'Chance' : 'Community chest'} · ${loc.name}`,
            title: isChance ? 'A turn of fate' : 'From the community',
            story: description,
            outcomeText: description,
            band: isChance ? 'band-plum' : 'band-tide',
            stage: 'outcome',
            locIndex: loc.index,
            deltas: applied,
        };
    }

    function makeFeeCard(quest, data, loc, locIndex) {
        const r0 = quest.resources[0];
        const r1 = quest.resources[1];
        const changes = [];
        if (r0) changes.push({ name: r0.name, value: -Math.max(10, Math.round((Number(r0.initial) || 100) * 0.05)) });
        if (r1) changes.push({ name: r1.name, value: -Math.max(5, Math.round((Number(r1.initial) || 100) * 0.03)) });
        const applied = applyChanges(quest, data, changes);
        return {
            kind: 'fee',
            kicker: `Fee · ${loc.name}`,
            title: loc.name,
            story: loc.description || 'A mandatory fee comes due. The cost is taken from your seat at once.',
            outcomeText: loc.description
                ? `${loc.description} The fee is deducted from your seat at once.`
                : 'A mandatory fee comes due. The cost is deducted from your seat at once.',
            band: 'band-clay',
            stage: 'outcome',
            locIndex,
            deltas: applied,
        };
    }

    function makeCardForSpace(quest, data, locIndex) {
        const loc = { ...quest.locations[locIndex], index: locIndex };
        const player = data.players[data.current];
        switch (loc.type) {
            case 'CHANCE':
                return makeDeckCard(quest, data, 'chance', loc);
            case 'COMMUNITY_CHEST':
                return makeDeckCard(quest, data, 'chest', loc);
            case 'TAX':
                return makeFeeCard(quest, data, loc, locIndex);
            case 'FREE_PARKING':
                return {
                    kind: 'rest',
                    kicker: `Rest space · ${loc.name}`,
                    title: 'A quiet turn',
                    story: loc.description || 'Nothing to resolve here. Take a breath and pass the dice.',
                    outcomeText: loc.description
                        ? `${loc.description} No resources change on this space.`
                        : 'Nothing to resolve here. No resources change on this space.',
                    band: 'band-stone',
                    stage: 'outcome',
                    locIndex,
                    deltas: [],
                };
            case 'JAIL':
                return {
                    kind: 'info',
                    kicker: `Corner · ${loc.name}`,
                    title: 'Just visiting',
                    story: loc.description || 'You are only passing through the jail corner.',
                    outcomeText: 'You are only visiting. No resources change this turn.',
                    band: 'band-stone',
                    stage: 'outcome',
                    locIndex,
                    deltas: [],
                };
            case 'GO_TO_JAIL': {
                const jailIdx =
                    quest.jailPosition != null && quest.jailPosition >= 0
                        ? quest.jailPosition
                        : quest.locations.findIndex((l) => l.type === 'JAIL');
                const movedTo = jailIdx >= 0 ? jailIdx : locIndex;
                player.pos = movedTo;
                const jailName = quest.locations[movedTo]?.name || 'Jail';
                return {
                    kind: 'jail',
                    kicker: `Corner · ${loc.name}`,
                    title: 'Sent to jail',
                    story: loc.description || 'Move straight to the jail space.',
                    outcomeText: `${player.name} moves directly to ${jailName}. No resources change this turn.`,
                    band: 'band-clay',
                    stage: 'outcome',
                    locIndex,
                    deltas: [],
                };
            }
            case 'START':
                return {
                    kind: 'rest',
                    kicker: `Corner · ${loc.name}`,
                    title: 'Back at the start',
                    story: loc.description || 'A fresh lap begins from here.',
                    outcomeText: loc.description
                        ? `${loc.description} No resources change on this space.`
                        : 'No resources change on this space. Roll again next turn.',
                    band: 'band-moss',
                    stage: 'outcome',
                    locIndex,
                    deltas: [],
                };
            default:
                return makeScenarioCard(quest, data, locIndex);
        }
    }

    function deltaChipHtml(delta) {
        const value = Number(delta.value) || 0;
        const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
        const sign = value > 0 ? '+' : '';
        const shown = Math.abs(value) >= 1000 ? Math.abs(value).toLocaleString('en-US') : Math.abs(value);
        return `<span class="delta ${cls}">${esc(delta.name)} ${value < 0 ? '−' : sign}${shown}</span>`;
    }

    function idleCardHtml(data) {
        const quest = getQuest(data.questId);
        const player = data.players[data.current];
        const loc = quest.locations[((player.pos % quest.locations.length) + quest.locations.length) % quest.locations.length];
        const moving = data.phase === 'moving';
        const rolling = data.phase === 'rolling';
        let title = 'Roll the dice';
        let story = `${player.name} rolls two dice, moves clockwise, and resolves the space they land on.`;
        if (rolling) {
            title = 'Dice in the air';
            story = `${player.name} rolls two dice — the table is watching.`;
        } else if (moving) {
            title = 'On the move';
            story = `${player.name} is counting spaces from ${loc.name}.`;
        } else if (player.isAI) {
            title = `${player.name} is up`;
            story = `${player.name} is an AI seat. It rolls and chooses on its own, then passes the dice.`;
        }
        return `
            <article class="paper action-card">
                <div class="paper-band accent-felt"></div>
                <div class="card-body">
                    <p class="card-kicker">Turn ${data.turn} · ${esc(player.name)}</p>
                    <h2 class="card-title">${esc(title)}</h2>
                    <p class="card-story">${esc(story)}</p>
                    <ul class="idle-guide" aria-label="What each space means">
                        <li><span class="guide-swatch"></span><span><strong>Property</strong> — a story scenario with a choice that shifts resources.</span></li>
                        <li><span class="guide-swatch plum"></span><span><strong>Chance</strong> — draw from the chance deck for an immediate twist.</span></li>
                        <li><span class="guide-swatch tide"></span><span><strong>Community</strong> — a shared event from the community chest deck.</span></li>
                        <li><span class="guide-swatch clay"></span><span><strong>Fee</strong> — a mandatory cost; the card shows exactly what changes.</span></li>
                        <li><span class="guide-swatch stone"></span><span><strong>Corners</strong> — start, jail, and parking resolve at no cost.</span></li>
                    </ul>
                </div>
            </article>`;
    }

    function actionCardHtml(data) {
        const card = data.card;
        const player = data.players[data.current];
        const isAI = player.isAI;
        const band = card.band || 'band-brass';
        let body = '';
        if (card.stage === 'choice') {
            body = `
                <p class="card-kicker">${esc(card.kicker)}</p>
                <h2 class="card-title">${esc(card.title)}</h2>
                <p class="card-story">${esc(card.story)}</p>
                <div class="choice-list">
                    ${(card.choices || [])
                        .map(
                            (choice, i) =>
                                `<button class="choice-btn" type="button" data-action="choose" data-index="${i}" ${isAI ? 'disabled' : ''}><span>${esc(choice.text)}</span>${icon('arrow')}</button>`
                        )
                        .join('')}
                </div>
                <p class="card-foot-note">${isAI ? `${esc(player.name)} is choosing…` : `${esc(player.name)} chooses — the outcome applies immediately.`}</p>`;
        } else {
            const deltas = (card.deltas || []).length
                ? card.deltas.map(deltaChipHtml).join('')
                : '<span class="delta flat">No resource change</span>';
            const outNote = player.out
                ? `<p class="card-foot-note" style="color:#8a3324;font-weight:700">${esc(player.name)} has run out of a resource and leaves the table.</p>`
                : '';
            body = `
                <p class="card-kicker">${esc(card.kicker)}</p>
                <h2 class="card-title">${esc(card.title)}</h2>
                ${card.chosenText ? `<div class="choice-recap">You chose: ${esc(card.chosenText)}</div>` : ''}
                <p class="outcome-text">${esc(card.outcomeText || card.story || '')}</p>
                <div class="delta-list">${deltas}</div>
                ${outNote}
                <div class="card-actions">
                    <button class="btn btn-primary btn-wide" type="button" data-action="continue" ${isAI ? 'disabled' : ''}>
                        ${isAI ? 'Passing the dice…' : 'Pass the dice'}${icon('arrow')}
                    </button>
                </div>
                <p class="card-foot-note">${isAI ? `${esc(player.name)} is wrapping up the turn…` : 'The dice pass clockwise when you continue.'}</p>`;
        }
        return `
            <article class="paper action-card">
                <div class="paper-band ${band}"></div>
                <div class="card-body">${body}</div>
            </article>`;
    }

    function playerScore(quest, player) {
        return quest.resources.reduce((sum, r) => {
            const value = Number(player.resources[r.name]);
            const initial = Number(r.initial) || 1;
            return sum + Math.max(0, (Number.isFinite(value) ? value : initial) / initial);
        }, 0);
    }

    function makeGameOverCard(data) {
        const quest = getQuest(data.questId);
        const ranked = data.players
            .map((p, i) => ({ ...p, index: i }))
            .sort((a, b) => Number(a.out) - Number(b.out) || playerScore(quest, b) - playerScore(quest, a));
        const winnerIdx = data.winner ?? ranked[0].index;
        const winner = data.players[winnerIdx] || data.players[data.current];
        const rows = ranked
            .map((p) => {
                const status = p.index === winnerIdx ? 'Winner' : p.out ? 'Out of resources' : `On ${quest.locations[((p.pos % quest.locations.length) + quest.locations.length) % quest.locations.length].name}`;
                return `
                    <li>
                        <span class="token" data-shape="${PLAYER_SHAPES[p.index % PLAYER_SHAPES.length]}" style="--pc:${PLAYER_COLORS[p.index % PLAYER_COLORS.length]}" aria-hidden="true">${esc(initials(p.name))}</span>
                        <span>${esc(p.name)}</span>
                        <span>${esc(status)}</span>
                    </li>`;
            })
            .join('');
        return `
            <article class="paper action-card">
                <div class="paper-band accent-brass"></div>
                <div class="card-body">
                    <p class="card-kicker">Quest complete</p>
                    <h2 class="card-title">${esc(winner.name)} wins the table</h2>
                    <p class="card-story">The last seat with positive resources takes ${esc(quest.name)}.</p>
                    <ol class="ranking">${rows}</ol>
                    <div class="card-actions">
                        <button class="btn btn-primary btn-wide" type="button" data-action="again">${icon('play')}Play again</button>
                        <button class="btn btn-paper btn-wide" type="button" data-action="shelf">Back to the shelf</button>
                    </div>
                    <p class="card-foot-note">A rematch keeps the same quest and seats.</p>
                </div>
            </article>`;
    }

    function renderCardRail() {
        const rail = $('#cardRail');
        if (!rail || !game.data) return;
        const data = game.data;
        if (data.phase === 'over') {
            rail.innerHTML = makeGameOverCard(data);
            return;
        }
        if (data.card && (data.phase === 'resolve' || data.phase === 'over')) {
            rail.innerHTML = actionCardHtml(data);
            return;
        }
        rail.innerHTML = idleCardHtml(data);
    }

    function stopDiceTumble() {
        if (game.diceInterval) {
            clearInterval(game.diceInterval);
            game.diceInterval = null;
        }
    }

    function rollDice() {
        if (!game.data || game.data.phase !== 'roll') return;
        const data = game.data;
        const quest = getQuest(data.questId);
        const run = game.run;
        clearTimers();
        data.phase = 'rolling';
        data.card = null;
        data.lastRoll = null;
        const d1 = 1 + Math.floor(Math.random() * 6);
        const d2 = 1 + Math.floor(Math.random() * 6);
        const total = d1 + d2;
        data.dice = [d1, d2];
        renderCenter();
        renderCardRail();
        updateGameChrome();

        if (!REDUCED_MOTION) {
            let tick = 0;
            game.diceInterval = setInterval(() => {
                const dice = $$('.die');
                tick += 1;
                dice.forEach((el, i) => {
                    el.classList.add('rolling');
                    const face = 1 + Math.floor(Math.random() * 6);
                    setDieFace(el, (face + tick + i) % 6 || 1);
                });
            }, 85);
        }

        const settleDelay = REDUCED_MOTION ? 40 : 620;
        later(() => {
            if (run !== game.run || !game.data) return;
            stopDiceTumble();
            const current = game.data;
            current.dice = [d1, d2];
            current.lastRoll = total;
            current.phase = 'moving';
            const diceEls = $$('.die');
            diceEls.forEach((el, i) => {
                el.classList.remove('rolling');
                setDieFace(el, [d1, d2][i]);
                el.classList.add('landed');
                el.setAttribute('aria-label', `Die showing ${[d1, d2][i]}`);
            });
            const resultEl = $('#centerResult');
            if (resultEl) resultEl.textContent = `Rolled ${total}`;
            const btn = $('#rollBtn');
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = `${icon('play')}Moving…`;
            }
            const hintEl = $('.center-hint');
            if (hintEl) hintEl.textContent = `Moving ${total} spaces…`;
            setPhaseTrack('move', 1);

            const player = current.players[current.current];
            const n = quest.locations.length;

            if (REDUCED_MOTION) {
                player.pos = (player.pos + total) % n;
                renderTokens();
                finishMove(run);
                return;
            }

            let remaining = total;
            const stepMs = Math.max(70, Math.min(160, Math.round(1000 / Math.max(1, total))));
            const step = () => {
                if (run !== game.run || !game.data) return;
                player.pos = (player.pos + 1) % n;
                remaining -= 1;
                renderTokens({ player: current.current, index: player.pos });
                const hint = $('.center-hint');
                if (hint) hint.textContent = `Moving to ${quest.locations[player.pos].name}…`;
                if (remaining > 0) later(step, stepMs);
                else later(() => finishMove(run), 170);
            };
            later(step, 70);
        }, settleDelay);
    }

    function finishMove(run) {
        if (run !== game.run || !game.data) return;
        const data = game.data;
        const quest = getQuest(data.questId);
        const player = data.players[data.current];
        data.phase = 'resolve';
        if (checkGameOver(data)) {
            data.phase = 'over';
        } else {
            data.card = makeCardForSpace(quest, data, ((player.pos % quest.locations.length) + quest.locations.length) % quest.locations.length);
            if (checkGameOver(data)) data.phase = 'over';
        }
        renderGame();
        if (window.innerWidth <= 1024) {
            const screenEl = $('#screen-game');
            if (screenEl) screenEl.scrollTop = 0;
        }
        scheduleAiIfNeeded();
        if (data.flash) {
            later(() => {
                if (!game.data) return;
                game.data.flash = null;
                renderSeats();
            }, 1500);
        }
    }

    function chooseOption(index) {
        if (!game.data || game.data.phase !== 'resolve') return;
        const data = game.data;
        const card = data.card;
        if (!card || card.kind !== 'scenario' || card.stage !== 'choice') return;
        const choice = (card.choices || [])[index];
        if (!choice) return;
        const quest = getQuest(data.questId);
        card.stage = 'outcome';
        card.chosenIndex = index;
        card.chosenText = choice.text;
        card.outcomeText = choice.explanation;
        card.deltas = applyChanges(quest, data, choice.changes || []);
        if (checkGameOver(data)) {
            data.phase = 'over';
        }
        renderGame();
        scheduleAiIfNeeded();
        if (data.flash && data.phase !== 'over') {
            later(() => {
                if (!game.data) return;
                game.data.flash = null;
                renderSeats();
            }, 1500);
        }
    }

    function continueCard() {
        if (!game.data || game.data.phase !== 'resolve' || !game.data.card) return;
        if (game.data.card.stage !== 'outcome') return;
        finishTurn();
    }

    function finishTurn() {
        if (!game.data || game.data.phase !== 'resolve') return;
        const data = game.data;
        const n = data.players.length;
        const previous = data.current;
        let next = previous;
        let wrapped = false;
        for (let step = 1; step <= n; step += 1) {
            const idx = (previous + step) % n;
            if (!data.players[idx].out) {
                next = idx;
                wrapped = idx <= previous;
                break;
            }
        }
        data.card = null;
        data.lastRoll = null;
        data.flash = null;
        data.phase = 'roll';
        if (wrapped) data.turn += 1;
        data.current = next;
        renderGame();
        scheduleAiIfNeeded();
    }

    function scheduleAiIfNeeded() {
        if (!game.data || game.data.phase === 'over') return;
        const data = game.data;
        const player = data.players[data.current];
        if (!player || !player.isAI) return;
        const run = game.run;
        if (data.phase === 'roll') {
            later(() => {
                if (run !== game.run || !game.data) return;
                if (game.data.phase === 'roll' && game.data.players[game.data.current]?.isAI) rollDice();
            }, 1000);
        } else if (data.phase === 'resolve' && data.card) {
            if (data.card.stage === 'choice') {
                later(() => {
                    if (run !== game.run || !game.data) return;
                    const card = game.data.card;
                    if (game.data.phase === 'resolve' && card && card.kind === 'scenario' && card.stage === 'choice') {
                        chooseOption(0);
                    }
                }, 1300);
            } else if (data.card.stage === 'outcome') {
                later(() => {
                    if (run !== game.run || !game.data) return;
                    if (game.data.phase === 'resolve' && game.data.card && game.data.card.stage === 'outcome') continueCard();
                }, 1600);
            }
        }
    }

    function playAgain() {
        if (!game.data) return;
        const questId = game.data.questId;
        const configs = game.data.players.map((p) => ({ name: p.name, isAI: p.isAI }));
        enterGame(createGame(questId, configs));
    }

    function backToShelf() {
        clearTimers();
        try {
            localStorage.removeItem(SAVE_KEY);
        } catch (e) {
            // ignore
        }
        game.run += 1;
        game.data = null;
        state.sessionMode = 'none';
        showScreen('library');
        renderSessionCard();
        const screenEl = $('#screen-library');
        if (screenEl) screenEl.scrollTop = 0;
    }

    function confirmEndGame() {
        if (!game.data) return;
        const name = getQuest(game.data.questId)?.name || 'this game';
        openConfirm({
            kicker: 'Leave the table',
            title: 'End this game?',
            body: `Your progress in ${name} will be cleared. You can start a new game from the shelf at any time.`,
            confirmLabel: 'End game',
            onConfirm: () => {
                clearTimers();
                try {
                    localStorage.removeItem(SAVE_KEY);
                } catch (e) {
                    // ignore
                }
                game.run += 1;
                game.data = null;
                state.sessionMode = 'none';
                showScreen('library');
                renderSessionCard();
                const screenEl = $('#screen-library');
                if (screenEl) screenEl.scrollTop = 0;
                toast('Game ended · progress cleared');
            },
        });
    }

    /* ----------------------------------------------------------------------
       Quest Maker
       ---------------------------------------------------------------------- */

    const maker = {
        questId: null,
        title: '',
        spaces: [],
        resources: [],
        tab: 'Board',
        jsonOpen: false,
        inited: false,
    };

    function initMaker() {
        const screen = $('#screen-maker');
        if (!screen || maker.inited) return;
        maker.inited = true;
        const source = getQuest('chennai_-city-of-mayors-quest') || QUESTS[0];
        maker.questId = source.id;
        maker.title = source.name;
        maker.spaces = source.locations.map((l) => ({ ...l }));
        maker.resources = source.resources.map((r) => ({ ...r }));

        const saveDraftBtn = $('.maker-footer .btn-secondary', screen);
        if (saveDraftBtn) {
            saveDraftBtn.removeAttribute('data-nav');
            saveDraftBtn.id = 'saveDraftBtn';
            saveDraftBtn.addEventListener('click', () => toast('Draft saved in this browser (prototype)'));
        }
        const continueBtn = $('.maker-footer .btn-primary', screen);
        if (continueBtn) continueBtn.addEventListener('click', () => playtestMakerQuest());
        const playtestBtn = $('.preview-head .btn', screen);
        if (playtestBtn) playtestBtn.addEventListener('click', () => playtestMakerQuest());
        const genBtn = $('.preview-foot .text-link-light', screen);
        if (genBtn) {
            genBtn.addEventListener('click', () =>
                toast(`Scenarios queued for ${maker.spaces.length} spaces (prototype)`)
            );
        }

        const kicker = $('.studio-title-row .kicker', screen);
        if (kicker) kicker.textContent = `${maker.title} · draft`;

        const panel = document.createElement('div');
        panel.className = 'editor-panel';
        panel.id = 'editorPanel';
        panel.hidden = true;
        const footer = $('.space-footer', screen);
        if (footer && footer.parentNode) footer.parentNode.insertBefore(panel, footer);
        const jsonPanel = $('#jsonPanel', screen);
        if (jsonPanel && footer) footer.parentNode.insertBefore(panel, footer);

        const tabs = $$('.paper-tabs button', screen);
        tabs.forEach((tab, idx) => {
            tab.dataset.tab = String(idx);
            tab.addEventListener('click', () => {
                const label = tab.textContent.trim();
                maker.tab = label;
                tabs.forEach((t) => {
                    const isActive = t === tab;
                    t.classList.toggle('active', isActive);
                    t.setAttribute('aria-selected', isActive ? 'true' : 'false');
                });
                renderMakerTab();
            });
        });

        const spaceList = $('#spaceList', screen);
        if (spaceList) {
            spaceList.addEventListener('input', (event) => {
                const input = event.target.closest('.space-input');
                if (!input) return;
                const idx = Number(input.dataset.index);
                if (!maker.spaces[idx]) return;
                maker.spaces[idx].name = input.value;
                updateMiniTile(idx, input.value);
                if (idx === 0 || maker.spaces.length) {
                    const centerTitle = $('.mini-center .mini-title');
                    if (centerTitle) centerTitle.textContent = maker.title;
                }
            });
        }

        const addBtn = $('.space-footer .btn-paper', screen);
        if (addBtn) {
            addBtn.innerHTML = `${icon('plus')}Add 4 spaces`;
            addBtn.addEventListener('click', () => {
                if (maker.spaces.length >= 40) {
                    toast('This prototype caps the board at 40 spaces');
                    return;
                }
                const start = maker.spaces.length + 1;
                for (let i = 0; i < 4; i += 1) {
                    maker.spaces.push({
                        name: `New space ${start + i}`,
                        type: 'PROPERTY',
                        color: 'bg-amber-600',
                        description: '',
                    });
                }
                renderMakerSpaces();
                renderMiniBoard();
                toast(`Added 4 spaces · board is now ${maker.spaces.length} spaces`);
            });
        }

        const jsonToggle = $('#jsonToggle', screen);
        if (jsonToggle) {
            jsonToggle.setAttribute('aria-expanded', 'false');
            jsonToggle.addEventListener('click', () => {
                maker.jsonOpen = !maker.jsonOpen;
                if (jsonPanel) jsonPanel.hidden = !maker.jsonOpen;
                jsonToggle.textContent = maker.jsonOpen ? 'Back to visual editor' : 'Advanced JSON';
                jsonToggle.setAttribute('aria-expanded', maker.jsonOpen ? 'true' : 'false');
                const tabs = $('.paper-tabs', screen);
                if (tabs) tabs.hidden = maker.jsonOpen;
                renderMakerTab();
            });
        }

        renderMakerSpaces();
        renderMiniBoard();
        renderMakerTab();

        const centerTitle = $('.mini-center .mini-title');
        if (centerTitle) centerTitle.textContent = maker.title;
    }

    function makerMetaForType(type) {
        return SPACE_META[type] || SPACE_META.PROPERTY;
    }

    function renderMakerSpaces() {
        const list = $('#spaceList');
        if (!list) return;
        const count = maker.spaces.length;
        const pill = $('.spaces-pill');
        if (pill) pill.textContent = `${count} spaces`;
        const tiny = $('.space-footer .tiny');
        if (tiny) tiny.textContent = `Showing ${count} spaces · Board size: ${count <= 20 ? 'Standard' : 'Long'}`;

        list.innerHTML = maker.spaces
            .map((loc, idx) => {
                const meta = makerMetaForType(loc.type);
                const chipClass =
                    loc.type === 'START' || loc.type === 'JAIL' || loc.type === 'FREE_PARKING' || loc.type === 'GO_TO_JAIL'
                        ? 'type-special'
                        : loc.type === 'CHANCE' || loc.type === 'COMMUNITY_CHEST'
                          ? 'type-event'
                          : '';
                const isProp = loc.type === 'PROPERTY' || loc.type === 'UTILITY';
                const band = isProp
                    ? `<span class="space-band" style="background:${deedColor(loc.type === 'UTILITY' ? 'bg-blue-500' : loc.color)}"></span>`
                    : '';
                return `
                    <div class="space-row">
                        <span class="drag" aria-hidden="true">${icon('drag')}</span>
                        <span class="space-no">${String(idx + 1).padStart(2, '0')}</span>
                        <input class="space-input" type="text" data-index="${idx}" value="${esc(loc.name)}" aria-label="Space ${idx + 1} name" />
                        <span class="type-chip ${chipClass}">${esc(meta.label)}</span>
                        ${band}
                    </div>`;
            })
            .join('');
    }

    function updateMiniTile(index, name) {
        const mini = $('#miniBoard');
        if (!mini) return;
        const tile = mini.querySelector(`.mini-tile[data-index="${index}"] span`);
        if (tile) tile.textContent = name || 'Space';
    }

    function renderMiniBoard() {
        const mini = $('#miniBoard');
        if (!mini) return;
        const spaces = maker.spaces;
        const n = spaces.length;
        let cols = null;
        if (n >= 8 && n % 4 === 0) cols = n / 4 + 1;
        mini.style.removeProperty('--cols');
        mini.innerHTML = '';
        if (!cols) {
            mini.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
            mini.style.gridTemplateRows = 'auto';
            mini.style.aspectRatio = 'auto';
            spaces.forEach((loc) => {
                const div = document.createElement('div');
                div.className = 'mini-tile';
                div.innerHTML = `<span>${esc(loc.name)}</span>`;
                mini.appendChild(div);
            });
            return;
        }
        mini.style.gridTemplateColumns = '';
        mini.style.gridTemplateRows = '';
        mini.style.aspectRatio = '';
        mini.style.setProperty('--cols', String(cols));
        spaces.forEach((loc, index) => {
            const pos = ringPosition(index, cols);
            const meta = makerMetaForType(loc.type);
            const isProp = loc.type === 'PROPERTY' || loc.type === 'UTILITY';
            const isCorner = loc.type === 'START' || loc.type === 'JAIL' || loc.type === 'FREE_PARKING' || loc.type === 'GO_TO_JAIL' || index === 0;
            const tile = document.createElement('div');
            tile.className = `mini-tile${isProp ? ' has-band' : ''}${isCorner ? ' is-corner' : ''}`;
            tile.dataset.index = String(index);
            tile.style.gridColumn = String(pos.col);
            tile.style.gridRow = String(pos.row);
            if (isProp) tile.style.setProperty('--deed', deedColor(loc.type === 'UTILITY' ? 'bg-blue-500' : loc.color));
            tile.title = `${loc.name} · ${meta.label}`;
            tile.innerHTML = `<span>${esc(loc.name)}</span>`;
            mini.appendChild(tile);
        });
        const center = document.createElement('div');
        center.className = 'mini-center';
        center.innerHTML = `<small>Live table</small><span class="mini-title">${esc(maker.title)}</span><small>${spaces.length} spaces</small>`;
        mini.appendChild(center);
    }

    function renderMakerTab() {
        const screen = $('#screen-maker');
        if (!screen) return;
        const spaceList = $('#spaceList', screen);
        const footer = $('.space-footer', screen);
        const panel = $('#editorPanel', screen);
        const isBoard = maker.tab === 'Board';
        const jsonOpen = maker.jsonOpen;
        if (spaceList) spaceList.hidden = !isBoard || jsonOpen;
        if (footer) footer.hidden = !isBoard || jsonOpen;
        if (!panel) return;
        panel.hidden = isBoard || jsonOpen;
        if (isBoard || jsonOpen) return;

        const q = getQuest(maker.questId) || QUESTS[0];
        if (maker.tab === 'Overview') {
            panel.innerHTML = `
                <label class="field">
                    <span class="field-label">Quest title</span>
                    <input class="editor-input" id="makerTitleInput" type="text" value="${esc(maker.title)}" />
                </label>
                <label class="field">
                    <span class="field-label">One-line promise</span>
                    <textarea class="editor-input" rows="3" aria-label="Quest description">${esc(q.description)}</textarea>
                </label>
                <div class="editor-card">
                    <strong>Reading level &amp; length</strong>
                    <span>General audience · Standard game (20 spaces) · about 25–35 minutes. These defaults came from the brief; edit them under Advanced options.</span>
                </div>
                <div class="editor-row">
                    <label class="field">
                        <span class="field-label">Tone</span>
                        <select class="editor-input"><option>Balanced</option><option>Optimistic</option><option>Gritty</option></select>
                    </label>
                    <label class="field">
                        <span class="field-label">Players</span>
                        <select class="editor-input"><option>2–4</option><option>2–3</option><option>2 only</option></select>
                    </label>
                </div>`;
            const titleInput = $('#makerTitleInput', panel);
            if (titleInput) {
                titleInput.addEventListener('input', () => {
                    maker.title = titleInput.value || 'Untitled quest';
                    const kicker = $('.studio-title-row .kicker', screen);
                    if (kicker) kicker.textContent = `${maker.title} · draft`;
                    const centerTitle = $('.mini-center .mini-title');
                    if (centerTitle) centerTitle.textContent = maker.title;
                });
            }
        } else if (maker.tab === 'Resources') {
            panel.innerHTML = `
                <p>Players track three resources. Keep names short so they fit on every seat card.</p>
                ${maker.resources
                    .map(
                        (r, i) => `
                        <div class="editor-row">
                            <label class="field">
                                <span class="field-label">Resource ${i + 1}</span>
                                <input class="editor-input" type="text" value="${esc(r.name)}" aria-label="Resource ${i + 1} name" />
                            </label>
                            <label class="field">
                                <span class="field-label">Starts at</span>
                                <input class="editor-input" type="number" value="${Number(r.initial)}" aria-label="Resource ${i + 1} starting value" />
                            </label>
                        </div>`
                    )
                    .join('')}
                <div class="editor-card"><strong>Bankruptcy floor</strong><span>A seat leaves the table when any resource reaches zero. Ranges are set to 0–2× the starting value by default.</span></div>`;
        } else if (maker.tab === 'Cards') {
            const cards = q.chanceCards && q.chanceCards.length ? q.chanceCards.slice(0, 3) : [];
            panel.innerHTML = `
                <p>Chance and community cards resolve immediately. Use them for quick twists between story scenarios.</p>
                ${cards
                    .map(
                        (c, i) => `
                        <div class="editor-card">
                            <strong>Chance card ${i + 1}</strong>
                            <span>${esc(c.description)}</span>
                        </div>`
                    )
                    .join('')}
                <div class="editor-card"><strong>Community chest deck</strong><span>${(q.communityChestCards || []).length} shared-event cards are bundled with this quest.</span></div>`;
        } else {
            const scenarioNames = Object.keys(q.scenarios || {});
            const rows = scenarioNames.slice(0, 5).map(
                (name) => `
                    <div class="editor-card">
                        <strong>${esc(name)}</strong>
                        <span>${(q.scenarios[name] || []).length} story scenario${(q.scenarios[name] || []).length === 1 ? '' : 's'} · 2 choices each</span>
                    </div>`
            );
            const remaining = maker.spaces.filter((l) => !scenarioNames.includes(l.name)).length;
            panel.innerHTML = `
                <p>Story scenarios are attached to the spaces players land on. Spaces without one use a quick on-the-spot dilemma.</p>
                ${rows.join('')}
                <div class="editor-card"><strong>${remaining} spaces use an on-the-spot dilemma</strong><span>Playtest to generate full scenarios for every remaining space, or keep the lightweight fallback.</span></div>`;
        }
    }

    function playtestMakerQuest() {
        const source = getQuest(maker.questId) || QUESTS[0];
        const quest = {
            ...source,
            id: `draft-${source.id}`,
            name: maker.title || source.name,
            accent: '#c9962e',
            locations: maker.spaces.map((l) => ({ ...l })),
            resources: maker.resources.map((r) => ({ ...r })),
        };
        const existing = CUSTOM_QUESTS.findIndex((q) => q.id === quest.id);
        if (existing >= 0) CUSTOM_QUESTS[existing] = quest;
        else CUSTOM_QUESTS.push(quest);
        openSetup(quest);
    }

    /* ----------------------------------------------------------------------
       Docs / Learn
       ---------------------------------------------------------------------- */

    const DOC_PAGES = [
        {
            id: 'introduction',
            kicker: 'Introduction',
            title: 'Welcome to QuestCraft',
            lede: 'QuestCraft is an interactive board game engine powered by generative AI. It turns educational topics, training materials, or any creative idea into a playable, Monopoly-style board game that runs entirely in your browser.',
            html: `
                <h2 id="doc-problem">The problem we solve</h2>
                <p>Making a classroom or workshop game usually means hours of design: building the board, writing event cards, balancing resources, and printing everything. QuestCraft compresses that work into a short conversation and leaves the play in the room, not on the screen.</p>
                <div class="doc-callout"><strong>Play and create in the same place.</strong><p>Every quest is a portable JSON file. Make one with the Quest Maker, share it with a URL or file, and load it on any table.</p></div>
                <h2 id="doc-features">Key features</h2>
                <ul>
                    <li>Eight shipped quests across civics, climate, transit, and AI.</li>
                    <li>Two dice, resources, chance cards, and branching choices.</li>
                    <li>AI-written dynamic events that fall back to offline stories.</li>
                    <li>Four interface languages: English, Spanish, Hindi, Tamil.</li>
                </ul>
                <h2 id="doc-start">Getting started</h2>
                <p>Open <strong>Play</strong> to choose a quest, or <strong>Create</strong> to describe an idea. When you start a game, QuestCraft keeps a saved seat for you until the game ends.</p>
                <pre><code>npm install
npm run dev</code></pre>`,
        },
        {
            id: 'quest-schema',
            kicker: 'Reference',
            title: 'Quest JSON Schema',
            lede: 'A quest is a single JSON document. The visual editor writes this shape for you; you only need it when sharing a quest by URL or hand-editing a file.',
            html: `
                <h2 id="doc-shape">Top-level shape</h2>
                <p>Every quest needs a name, a list of resources, and a board whose location count is a multiple of four. Scenarios, chance cards, and footer sections are optional.</p>
                <pre><code>{
  "name": { "en": "Monsoon Ready" },
  "description": { "en": "Navigate a Chennai monsoon." },
  "resources": [
    { "name": { "en": "Public Trust" }, "initialValue": 100 }
  ],
  "board": {
    "jailPosition": 10,
    "locations": [
      { "name": { "en": "Start" }, "type": "START" }
    ]
  },
  "pregeneratedScenarios": {
    "Mylapore Heritage Zone": [ /* scenario objects */ ]
  }
}</code></pre>
                <h2 id="doc-resources">Resources and the board</h2>
                <p>Each resource has a starting value and an optional range. Locations are placed around the board in order from the bottom-right corner and carry one of nine types: <code>START</code>, <code>PROPERTY</code>, <code>CHANCE</code>, <code>TAX</code>, <code>UTILITY</code>, <code>JAIL</code>, <code>COMMUNITY_CHEST</code>, <code>FREE_PARKING</code>, or <code>GO_TO_JAIL</code>.</p>
                <h2 id="doc-scenarios">Scenarios and choices</h2>
                <p>A scenario has a title, a short story, and two or more choices. Each choice carries an explanation and a list of resource changes. Resource names are matched case-insensitively to the quest’s resource list.</p>
                <div class="doc-callout"><strong>Portable by design.</strong><p>QuestCraft stores no server-side quest data. A quest URL or pasted JSON file is all another table needs to play it.</p></div>`,
        },
        {
            id: 'maker-guide',
            kicker: 'Guide',
            title: 'Quest Maker Guide',
            lede: 'The Quest Maker turns an idea into a playable table in three steps: Brief, Studio, and Playtest & share.',
            html: `
                <h2 id="doc-brief">1 · Write the brief</h2>
                <p>Describe the idea in one or two sentences, pick an age range and a length preset, then choose a tone. Use “Surprise me” if you want a starting point. Advanced generation settings stay collapsed until you ask for them.</p>
                <h2 id="doc-studio">2 · Shape it in the studio</h2>
                <p>The studio edits structure, not raw JSON. Switch between Overview, Resources, Board, Cards, and Scenarios in the paper tabs. The live preview on the right updates as you type, so you can see exactly how a space reads on the table.</p>
                <ol>
                    <li>Keep resource names to one or two words so they fit on a seat card.</li>
                    <li>Board spaces always come in groups of four; use “Add 4 spaces” to resize.</li>
                    <li>Open <strong>Advanced JSON</strong> only when you need the exact file.</li>
                </ol>
                <h2 id="doc-playtest">3 · Playtest and share</h2>
                <p>Playtest opens your draft on the real table. Save the draft to your browser shelf, download the JSON to share, or start a full game with your group.</p>
                <div class="doc-callout"><strong>What the AI generates.</strong><p>Generation runs per space, so a slow or failed request never blocks the whole quest. Existing offline scenarios remain available as a fallback.</p></div>`,
        },
        {
            id: 'architecture',
            kicker: 'Reference',
            title: 'Architecture & Design',
            lede: 'QuestCraft is a single-page React application with a thin serverless AI gateway. It is designed to work offline first and use AI as an enhancement, not a dependency.',
            html: `
                <h2 id="doc-stack">Stack</h2>
                <ul>
                    <li>React and TypeScript built with Vite, styled with Tailwind design tokens.</li>
                    <li>Static quests, docs, locales, and prompts served from <code>public/</code>.</li>
                    <li>Free-tier AI traffic routed through a resilient community gateway chain.</li>
                    <li>Local persistence for quests, preferences, statistics, and saved games.</li>
                </ul>
                <h2 id="doc-table">The Game Table design system</h2>
                <p>Surfaces carry fixed meaning. Felt is the table and canvas. Paper is anything you read or act on: quest briefs, cards, dialogs, the editor. Brass marks the current turn and the primary action. Seal red is reserved for destructive actions.</p>
                <h2 id="doc-ai">AI gateway</h2>
                <p>The gateway walks a quality-ordered chain of providers with per-model health cooldowns, strict time budgets, and a soft-fail guard for HTTP 200 error bodies. A clean failure is always preferred over a hung turn.</p>
                <div class="doc-callout"><strong>No keys in the browser.</strong><p>Community-tier calls go through the edge gateway. User-provided keys stay in session storage and are masked in every log line.</p></div>`,
        },
        {
            id: 'privacy',
            kicker: 'Trust',
            title: 'Privacy & Data Safety',
            lede: 'Quests, game progress, preferences, and statistics stay in this browser. No account is required to play.',
            html: `
                <h2 id="doc-stored">What is stored on this device</h2>
                <ul>
                    <li>Your custom quests and drafts.</li>
                    <li>The current saved game for each quest.</li>
                    <li>Preferences such as language and chosen AI provider.</li>
                    <li>Local usage statistics and the AI audit log.</li>
                </ul>
                <h2 id="doc-keys">API keys</h2>
                <p>If you connect your own provider key, it is kept in session storage for that tab only, never in local storage or log output. Clearing the tab ends the session key.</p>
                <h2 id="doc-clear">Clearing your data</h2>
                <p>Settings → Data &amp; privacy → Reset data removes every item above from this browser. Community-tier prompts are processed by the gateway provider and are subject to its retention policy.</p>`,
        },
        {
            id: 'model-evals',
            kicker: 'Reference',
            title: 'AI Model Evals',
            lede: 'Community-tier models are probed live before they join the gateway chain. A model that cannot hold a JSON-only, one-token response does not ship.',
            html: `
                <h2 id="doc-probe">How models are probed</h2>
                <p>Each candidate is tested with a one-token request using JSON response formatting. The probe date and result are recorded next to the chain entry so stale assumptions are visible.</p>
                <h2 id="doc-chain">Chain rules</h2>
                <ul>
                    <li>The chain is ordered by quality but exists for outage insurance.</li>
                    <li>Entry two is deliberately non-NVIDIA to avoid provider concentration.</li>
                    <li>Failures earn an exponential cooldown, capped at ten minutes.</li>
                    <li>A success resets the model’s health entry immediately.</li>
                </ul>
                <h2 id="doc-status">Checking status</h2>
                <p>The <code>gatewayStatus</code> action returns provider and per-model chain health without needing any provider key. Settings → Test connection runs a real 1-token generation against the active connection.</p>
                <div class="doc-callout"><strong>Decision layer.</strong><p>Quest idea pre-screening uses a separate decision model and never generates game text. Any failure returns “no opinion” rather than blocking the creator.</p></div>`,
        },
    ];

    function initDocs() {
        const screen = $('#screen-docs');
        if (!screen) return;
        const navButtons = $$('.docs-nav-item', screen);
        const docBody = $('.doc-body', screen);
        const toc = $('.docs-toc', screen);
        if (!navButtons.length || !docBody) return;

        function renderDoc(index) {
            const page = DOC_PAGES[index] || DOC_PAGES[0];
            navButtons.forEach((btn, i) => {
                btn.classList.toggle('active', i === index);
                if (i === index) btn.setAttribute('aria-current', 'page');
                else btn.removeAttribute('aria-current');
            });
            docBody.innerHTML = `<p class="kicker">${esc(page.kicker)}</p><h1>${esc(page.title)}</h1><p class="doc-lede">${esc(page.lede)}</p>${page.html}`;
            if (toc) {
                const headings = $$('h2', docBody);
                toc.innerHTML =
                    `<div class="toc-head">On this page</div>` +
                    headings
                        .map(
                            (h, i) =>
                                `<a href="#${h.id}" class="${i === 0 ? 'active' : ''}" data-toc="${h.id}">${esc(h.textContent)}</a>`
                        )
                        .join('');
                $$('a', toc).forEach((a) => {
                    a.addEventListener('click', (event) => {
                        event.preventDefault();
                        const target = document.getElementById(a.dataset.toc);
                        if (!target) return;
                        $$('a', toc).forEach((t) => t.classList.toggle('active', t === a));
                        target.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
                    });
                });
            }
        }
        navButtons.forEach((btn, i) => btn.addEventListener('click', () => renderDoc(i)));
        renderDoc(0);
    }

    /* ----------------------------------------------------------------------
       Settings
       ---------------------------------------------------------------------- */

    function initSettings() {
        const screen = $('#screen-settings');
        if (!screen) return;
        const cards = $$('.settings-card', screen);
        const ids = ['settings-ai', 'settings-language', 'settings-quests', 'settings-data'];
        cards.forEach((card, i) => {
            if (ids[i]) card.id = ids[i];
        });
        const links = $$('.settings-nav a', screen);
        links.forEach((link, i) => {
            if (ids[i]) {
                link.href = `#${ids[i]}`;
                link.dataset.target = ids[i];
            }
            link.addEventListener('click', (event) => {
                event.preventDefault();
                const target = document.getElementById(ids[i] || '');
                links.forEach((l) => l.classList.toggle('active', l === link));
                if (target) target.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
            });
        });

        const testBtn = $('#testConnBtn', screen);
        const testResult = $('#testResult', screen);
        if (testBtn && testResult) {
            testBtn.addEventListener('click', () => {
                if (testBtn.disabled) return;
                testBtn.disabled = true;
                const original = testBtn.textContent;
                testBtn.textContent = 'Testing…';
                testResult.className = 'test-result';
                testResult.textContent = 'Sending a 1-token probe…';
                setTimeout(() => {
                    testBtn.disabled = false;
                    testBtn.textContent = original;
                    testResult.className = 'test-result';
                    testResult.innerHTML = `${icon('check')}Connected · 1-token reply in 0.8s`;
                }, 900);
            });
        }

        const resetBtn = $('#resetBtn', screen);
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                openConfirm({
                    kicker: 'Data & privacy',
                    title: 'Reset application data?',
                    body: 'This clears custom quests, AI logs, stats, saved games, and prototype preferences on this device. It cannot be undone.',
                    confirmLabel: 'Reset data',
                    onConfirm: () => {
                        try {
                            localStorage.removeItem(SAVE_KEY);
                        } catch (e) {
                            // ignore
                        }
                        clearTimers();
                        game.run += 1;
                        game.data = null;
                        state.sessionMode = 'none';
                        renderSessionCard();
                        toast('Prototype data cleared on this device');
                    },
                });
            });
        }

        const selects = $$('select', screen);
        const providerSelect = selects[0];
        const readonlyField = $('.readonly-field', screen);
        const chipModel = $('.ai-chip-model');
        const drawerModel = $('.drawer-status strong');
        const drawerSub = $('.drawer-status .tiny');
        const providerInfo = {
            community: {
                model: 'Automatic (resilient chain)',
                short: 'Community',
                name: 'Community Gateway',
                desc: 'Free tier · connected · resilient chain',
            },
            gemini: {
                model: 'gemini-2.5-flash',
                short: 'Gemini',
                name: 'Google Gemini',
                desc: 'Your key · session only · 1-token tested',
            },
            openai: {
                model: 'User-defined model',
                short: 'OpenAI',
                name: 'OpenAI-compatible',
                desc: 'Your endpoint · key kept in this tab only',
            },
            openrouter: {
                model: 'openrouter/auto',
                short: 'OpenRouter',
                name: 'OpenRouter',
                desc: 'Your key · routed by OpenRouter',
            },
            nim: {
                model: 'nvidia/llama-3.1-nemotron',
                short: 'NIM',
                name: 'NVIDIA NIM',
                desc: 'Your key · NVIDIA hosted',
            },
        };
        if (providerSelect && readonlyField) {
            providerSelect.addEventListener('change', () => {
                const info = providerInfo[providerSelect.value] || providerInfo.community;
                readonlyField.textContent = info.model;
                if (chipModel) chipModel.textContent = info.short;
                if (drawerModel) drawerModel.textContent = info.name;
                if (drawerSub) drawerSub.textContent = info.desc;
                toast(`Provider set to ${info.name} — model: ${info.model}`);
            });
        }
        const languageSelect = selects[1];
        if (languageSelect) {
            languageSelect.addEventListener('change', () => {
                const label = languageSelect.options[languageSelect.selectedIndex]?.text || 'English';
                toast(`Language set to ${label}. This static prototype keeps copy in English.`);
            });
        }
    }

    /* ----------------------------------------------------------------------
       Global events + init
       ---------------------------------------------------------------------- */

    let lastStack = false;
    let resizeRaf = null;

    function bindEvents() {
        document.addEventListener('click', (event) => {
            const navEl = event.target.closest('[data-nav]');
            if (navEl) {
                event.preventDefault();
                navigate(navEl.dataset.nav);
                return;
            }
            const resumeEl = event.target.closest('#resumeGame');
            if (resumeEl) {
                resumeSavedGame();
            }
        });

        const questGrid = $('#questGrid');
        if (questGrid) {
            questGrid.addEventListener('click', (event) => {
                const card = event.target.closest('.quest-card');
                if (!card) return;
                const quest = getQuest(card.dataset.quest);
                if (quest) openSetup(quest);
            });
        }

        const search = $('#questSearch');
        if (search) {
            search.addEventListener('input', () => renderLibrary(search.value));
        }

        const setupScreen = $('#screen-setup');
        if (setupScreen) {
            setupScreen.addEventListener('click', (event) => {
                const modeBtn = event.target.closest('[data-mode]');
                if (modeBtn) {
                    state.setupMode = modeBtn.dataset.mode;
                    $$('[data-mode]', setupScreen).forEach((b) => b.classList.toggle('active', b === modeBtn));
                    if (state.setupMode === 'single') state.setupCount = 2;
                    renderSetupNames();
                    return;
                }
                const countBtn = event.target.closest('[data-count]');
                if (countBtn && !countBtn.disabled) {
                    state.setupCount = Number(countBtn.dataset.count);
                    renderSetupNames();
                }
            });
        }

        const startBtn = $('#startGameBtn');
        if (startBtn) startBtn.addEventListener('click', startGameFromSetup);

        const bindInfo = (id, getQuestFn, section) => {
            const btn = $(id);
            if (btn) btn.addEventListener('click', () => openInfoDialog(getQuestFn(), section));
        };
        bindInfo('#briefRulesBtn', () => state.setupQuest, 'Rules');
        bindInfo('#briefAboutBtn', () => state.setupQuest, 'About');
        bindInfo('#gameRulesBtn', () => (game.data ? getQuest(game.data.questId) : null), 'Rules');
        bindInfo('#gameAboutBtn', () => (game.data ? getQuest(game.data.questId) : null), 'About');

        const endBtn = $('#endGameBtn');
        if (endBtn) endBtn.addEventListener('click', confirmEndGame);

        const cardRail = $('#cardRail');
        if (cardRail) {
            cardRail.addEventListener('click', (event) => {
                const btn = event.target.closest('[data-action]');
                if (!btn || btn.disabled) return;
                const action = btn.dataset.action;
                if (action === 'choose') chooseOption(Number(btn.dataset.index));
                else if (action === 'continue') continueCard();
                else if (action === 'again') playAgain();
                else if (action === 'shelf') backToShelf();
            });
        }

        const openImportBtn = $('#openImport');
        if (openImportBtn) openImportBtn.addEventListener('click', openImportModal);
        const importClose = $('#importClose');
        if (importClose) importClose.addEventListener('click', closeImportModal);
        const importCancel = $('#importCancel');
        if (importCancel) importCancel.addEventListener('click', closeImportModal);
        const importSubmit = $('#importSubmit');
        if (importSubmit) importSubmit.addEventListener('click', submitImport);
        const importLoad = $('#importLoad');
        if (importLoad) {
            importLoad.addEventListener('click', () => {
                const modal = $('#importModal');
                if (!modal) return;
                const urlInput = $('input[type="url"]', modal);
                const err = $('#importError');
                const url = urlInput ? urlInput.value.trim() : '';
                if (!url) {
                    if (err) {
                        err.textContent = 'Paste a quest URL first, or use the JSON box below.';
                        err.hidden = false;
                    }
                    return;
                }
                if (err) err.hidden = true;
                toast('URL loading is not wired in this static prototype — paste the JSON below.');
                const jsonInput = $('textarea', modal);
                if (jsonInput) jsonInput.focus();
            });
        }
        const importModal = $('#importModal');
        if (importModal) {
            importModal.addEventListener('click', (event) => {
                if (event.target === importModal) closeImportModal();
            });
        }

        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape') return;
            if (state.dialog) closeDialog();
            else if (importModal && !importModal.hidden) closeImportModal();
            else if (!$('#aiDrawer')?.hidden) closeDrawer();
        });

        window.addEventListener('resize', () => {
            if (resizeRaf) cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => {
                resizeRaf = null;
                const stackNow = isStackBoard();
                if (state.page === 'game' && game.data && stackNow !== lastStack) {
                    lastStack = stackNow;
                    renderBoard();
                    renderCenter();
                }
                fitBoard();
            });
        });
    }

    function init() {
        initMaker();
        initDocs();
        initSettings();
        initAiDrawer();
        bindEvents();
        lastStack = isStackBoard();
        const saved = loadSaved();
        state.sessionMode = saved ? 'saved' : 'demo';
        renderSessionCard();
        renderLibrary('');
        showScreen('library');
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
