#!/usr/bin/env node
/**
 * End-to-end smoke suite for QuestCraft's "Game Table" build, driven by
 * agent-browser against a production preview.
 *
 * Covers:
 *   1. Play library loads with all shipped quests
 *   2. Static assets serve with correct content types
 *   3. Every shipped quest starts a table with the right board layout
 *      (ring for 20/24/32, track for 3/7)
 *   4. Full game flow: pick -> setup -> roll -> resolve -> pass -> reload -> resume,
 *      session recap + Markdown/CSV/print report
 *      (including Rules/About dialogs and the End game confirm)
 *   5. AI drawer entry point (chat/audit/usage/model)
 *   6. Settings: five sections + language switch
 *   7. Docs: three-column article with headings + TOC and localized content
 *   8. Phone 390px playable flow, and no horizontal overflow at 360px
 *   9. Console error scan
 *
 * Usage:
 *   npm run build && npx vite preview --port 4173
 *   node e2e/e2e.mjs [--base-url http://localhost:4173]
 *
 * Requires the `agent-browser` CLI on PATH.
 */

import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const baseUrlArgIdx = args.indexOf('--base-url');
const BASE_URL =
    baseUrlArgIdx >= 0 ? args[baseUrlArgIdx + 1] : process.env.BASE_URL || 'http://localhost:4173';

const CMD_TIMEOUT_MS = 45_000;
let passed = 0;
let failed = 0;
const failures = [];

const ok = (name) => {
    passed++;
    console.log(`  \x1b[32m✓\x1b[39m ${name}`);
};

const fail = (name, detail) => {
    failed++;
    failures.push({ name, detail });
    console.log(`  \x1b[31m✗ ${name}\n    ${detail}\x1b[39m`);
};

const ab = (args_, timeoutMs = CMD_TIMEOUT_MS) =>
    execFileSync('agent-browser', args_, {
        encoding: 'utf8',
        timeout: timeoutMs,
        stdio: ['ignore', 'pipe', 'pipe'],
    });

const evalJs = (script) => {
    const raw = ab(['eval', script]).trim();
    // agent-browser prints string results as JSON-encoded strings.
    if (raw.startsWith('"') && raw.endsWith('"')) {
        try {
            return JSON.parse(raw);
        } catch {
            return raw;
        }
    }
    return raw;
};

/** Run a snippet that clicks the first visible button matching a label/text. */
const clickButton = (label) => {
    const needle = JSON.stringify(label);
    const script = `(() => {
        const needle = ${needle};
        const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
        const buttons = [...document.querySelectorAll('button')].filter(visible);
        const match = buttons.find((b) => (b.getAttribute('aria-label') || '') === needle)
            || buttons.find((b) => (b.getAttribute('aria-label') || '').includes(needle))
            || buttons.find((b) => b.textContent.trim() === needle)
            || buttons.find((b) => b.textContent.trim().includes(needle));
        if (!match) return 'missing';
        match.click();
        return 'ok';
    })()`;
    return evalJs(script);
};

const clickSelector = (selector) => {
    ab(['scrollintoview', selector]);
    ab(['wait', 120]);
    ab(['click', selector]);
};

const assert = (name, condition, detail = '') => {
    if (condition) ok(name);
    else fail(name, detail);
};

const goto = (path = '/') => {
    ab(['open', `${BASE_URL}${path}`]);
    ab(['wait', 1600]);
};

const dismissOnboarding = () => {
    if (!waitForSelector('#onboardingDialog', 1200)) return false;
    clickSelector('#onboardingSkip');
    ab(['wait', 350]);
    return true;
};

const reloadHomeClean = (keepOnboarding = false) => {
    goto('/');
    ab(['eval', 'localStorage.clear()']);
    ab(['eval', 'location.reload()']);
    ab(['wait', 1800]);
    if (!keepOnboarding) dismissOnboarding();
};

const overflowScript =
    'JSON.stringify({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })';

const noOverflow = (label) => {
    try {
        const { sw, iw } = JSON.parse(evalJs(overflowScript));
        assert(`${label}: no horizontal overflow (${iw}px)`, sw <= iw, `scrollWidth ${sw} > ${iw}`);
    } catch (error) {
        fail(`${label}: no horizontal overflow`, String(error));
    }
};

const waitForSelector = (selector, timeoutMs = 8000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        const found = evalJs(`!!document.querySelector(${JSON.stringify(selector)})`);
        if (found === 'true') return true;
        ab(['wait', 150]);
    }
    return false;
};

// Shipped quests on the Play shelf (validation-quest.json is a test fixture
// kept under public/quests but not registered for the library).
const SHIPPED_QUESTS = [
    { path: '/quests/aadhaar-quest.json', name: 'Aadhaar Quest', tiles: 32, layout: 'ring' },
    {
        path: '/quests/architects-of-ai-quest.json',
        name: 'Architects of AI',
        tiles: 24,
        layout: 'ring',
    },
    { path: '/quests/carbon-crawl-quest.json', name: 'Carbon Crawl', tiles: 20, layout: 'ring' },
    {
        path: '/quests/chennai_-city-of-mayors-quest.json',
        name: 'Chennai: City of Mayors',
        tiles: 20,
        layout: 'ring',
    },
    {
        path: '/quests/equity-&-etiquette_-the-vishaka-challenge-quest.json',
        name: 'Equity & Etiquette',
        tiles: 20,
        layout: 'ring',
    },
    {
        path: '/quests/foodie-fun_-the-healthy-habits-game-quest.json',
        name: 'Foodie Fun',
        tiles: 7,
        layout: 'track',
    },
    {
        path: '/quests/metro-master_-urban-transit-challenge-quest.json',
        name: 'Metro Master',
        tiles: 3,
        layout: 'track',
    },
    {
        path: '/quests/paws-&-progress_-city-strays-quest.json',
        name: 'Paws & Progress',
        tiles: 20,
        layout: 'ring',
    },
];

// ---------------------------------------------------------------------------
console.log(`QuestCraft e2e → ${BASE_URL}\n`);

try {
    execFileSync('agent-browser', ['--version'], { encoding: 'utf8', timeout: 10_000 });
} catch {
    console.error(
        'agent-browser CLI not found on PATH. Install: https://github.com/vercel-labs/agent-browser'
    );
    process.exit(2);
}

try {
    ab(['console', '--clear']);
} catch {
    /* ignore */
}

ab(['set', 'viewport', '1440', '900']);
ab(['set', 'media', 'light', 'reduced-motion']);

// -- 1. Home page -----------------------------------------------------------
console.log('[1] Play library');
reloadHomeClean(true);
const title = ab(['get', 'title']);
const homeText = evalJs('document.body.innerText');
const questCount = Number(evalJs("document.querySelectorAll('#questGrid .quest-card').length"));
assert(
    'app title and library heading render',
    /QuestCraft/.test(title) && /Pick a quest/.test(homeText) && /Quest shelf/.test(homeText),
    `title="${title}"`
);
assert(
    'hero offers create and import actions',
    /Create a quest/.test(homeText) && /Import a quest file/.test(homeText),
    'missing hero actions'
);
assert(
    'all shipped quests are on the shelf',
    questCount >= SHIPPED_QUESTS.length &&
        SHIPPED_QUESTS.every(
            (q) => evalJs(`!!document.querySelector('button[data-quest="${q.path}"]')`) === 'true'
        ),
    `quest card count = ${questCount}`
);
console.log('[1b] First-run onboarding');
const onboardingShown = waitForSelector('#onboardingDialog', 2500);
assert('first visit shows onboarding dialog', onboardingShown, 'onboarding dialog missing');
if (onboardingShown) {
    const onboardingText = evalJs('document.querySelector("#onboardingDialog")?.innerText || ""');
    assert(
        'onboarding explains the table and offers skip',
        /Welcome to QuestCraft/i.test(onboardingText) && /Skip for now/i.test(onboardingText),
        onboardingText.slice(0, 140)
    );
    clickSelector('#onboardingSkip');
    ab(['wait', 350]);
    const onboardingGone = evalJs('!document.querySelector("#onboardingDialog")');
    const onboardingSeen = evalJs(
        'localStorage.getItem("questcraft-onboarding-complete") === "true"'
    );
    assert(
        'skipping onboarding dismisses it and is remembered',
        onboardingGone === 'true' && onboardingSeen === 'true',
        `gone=${onboardingGone} seen=${onboardingSeen}`
    );
}

console.log('[1d] Shelf quest preview');
const previewSelector = 'button[data-preview-quest="/quests/paws-&-progress_-city-strays-quest.json"]';
const previewTriggerFound = waitForSelector(previewSelector, 4000);
if (previewTriggerFound) {
    evalJs(`(() => { const btn = document.querySelector(${JSON.stringify(previewSelector)}); btn.focus(); btn.click(); return true; })()`);
} else {
    evalJs(`document.querySelector(${JSON.stringify(previewSelector)})?.click()`);
}
const previewOpen = waitForSelector('[aria-labelledby="quest-preview-title"]', 4000);
const previewText = evalJs(
    `document.querySelector('[aria-labelledby="quest-preview-title"]')?.innerText || ''`
);
assert(
    'shelf Preview opens a dialog with metadata, resources and rules summary',
    previewOpen &&
        /Quest preview/i.test(previewText) &&
        /Paws & Progress/i.test(previewText) &&
        /Category/i.test(previewText) &&
        /Difficulty/i.test(previewText) &&
        /Players/i.test(previewText) &&
        /Duration/i.test(previewText) &&
        /Starting resources/i.test(previewText) &&
        /Rules summary/i.test(previewText) &&
        /Start table/i.test(previewText),
    previewText.slice(0, 180)
);
ab(['press', 'Escape']);
ab(['wait', 250]);
const previewEscaped =
    evalJs(`!document.querySelector('[aria-labelledby="quest-preview-title"]')`) === 'true' &&
    evalJs('document.activeElement?.getAttribute("data-preview-quest") || ""') ===
        '/quests/paws-&-progress_-city-strays-quest.json';
assert(
    'Escape closes Preview and returns focus to its shelf button',
    previewEscaped,
    'preview stayed open or focus was not returned'
);
clickSelector(previewSelector);
waitForSelector('[aria-labelledby="quest-preview-title"]', 4000);
clickSelector('[data-action="preview-close"]');
ab(['wait', 250]);
assert(
    'Preview Close button dismisses the dialog',
    evalJs(`!document.querySelector('[aria-labelledby="quest-preview-title"]')`) === 'true',
    'preview dialog still open'
);

console.log('[1c] Shelf filters');
const totalCards = Number(evalJs("document.querySelectorAll('#questGrid .quest-card').length"));
ab(['select', '#questDifficultyFilter', 'advanced']);
ab(['wait', 300]);
const advancedCount = Number(evalJs("document.querySelectorAll('#questGrid .quest-card').length"));
const advancedTexts = JSON.parse(
    evalJs(
        `JSON.stringify([...document.querySelectorAll('#questGrid .quest-card')].map((c) => c.innerText))`
    )
);
assert(
    'difficulty filter narrows shelf to advanced quests',
    advancedCount > 0 &&
        advancedCount < totalCards &&
        advancedTexts.every((text) => /Advanced/i.test(text)),
    `advanced=${advancedCount} total=${totalCards}`
);
clickButton('Clear filters');
ab(['wait', 300]);
const clearedCount = Number(evalJs("document.querySelectorAll('#questGrid .quest-card').length"));
assert(
    'clear filters restores the full shelf',
    clearedCount === totalCards,
    `cleared=${clearedCount} total=${totalCards}`
);
ab(['select', '#questTagFilter', 'Climate']);
ab(['wait', 300]);
const climateCount = Number(evalJs("document.querySelectorAll('#questGrid .quest-card').length"));
const climateText = evalJs("document.querySelector('#questGrid')?.innerText || ''");
assert(
    'tag filter matches quest metadata',
    climateCount === 1 && /Carbon Crawl/.test(climateText),
    `climate=${climateCount}`
);
clickButton('Clear filters');
ab(['wait', 300]);

noOverflow('Home 1440');
const homeA11y = JSON.parse(
    evalJs(
        `JSON.stringify({
            main: document.querySelectorAll('main').length,
            skip: document.querySelector('.skip-link')?.textContent || '',
            skipHref: document.querySelector('.skip-link')?.getAttribute('href') || ''
        })`
    )
);
assert(
    'home exposes a main landmark and skip link',
    homeA11y.main === 1 &&
        /Skip to main content/i.test(homeA11y.skip) &&
        homeA11y.skipHref === '#main-content',
    JSON.stringify(homeA11y)
);

// -- 2. Static asset content types ------------------------------------------
console.log('[2] Static asset content types');
const ctQuest = evalJs(
    `fetch('/quests/aadhaar-quest.json').then((r) => r.headers.get('content-type') || 'none')`
);
const ctDoc = evalJs(
    `fetch('/docs/introduction.md').then((r) => r.headers.get('content-type') || 'none')`
);
const ctLocalizedDoc = evalJs(
    `fetch('/docs/es/introduction.md').then((r) => r.headers.get('content-type') || 'none')`
);
assert('quests/*.json served as JSON', /json/i.test(ctQuest), `got content-type: ${ctQuest}`);
assert(
    'docs/*.md served as markdown/text',
    /markdown|text/i.test(ctDoc),
    `got content-type: ${ctDoc}`
);
assert(
    'localized docs/{lang}/*.md served as markdown/text',
    /markdown|text/i.test(ctLocalizedDoc),
    `got content-type: ${ctLocalizedDoc}`
);

// -- 3. Every shipped quest renders the right board layout -------------------
console.log('[3] Shipped quests render ring/track boards');
for (const quest of SHIPPED_QUESTS) {
    goto('/');
    const selector = `button[data-quest="${quest.path}"]`;
    const cardFound = waitForSelector(selector, 4000);
    if (!cardFound) {
        fail(`${quest.name}: card found`, `missing ${selector}`);
        continue;
    }
    clickSelector(selector);
    if (!waitForSelector('#startGameBtn', 5000)) {
        fail(`${quest.name}: setup screen`, 'startGameBtn not found');
        continue;
    }
    clickSelector('#startGameBtn');
    if (!waitForSelector('.board', 6000)) {
        fail(`${quest.name}: game board`, '.board did not render');
        continue;
    }
    const info = JSON.parse(
        evalJs(
            `JSON.stringify({ cls: document.querySelector('.board').className, tiles: document.querySelectorAll('.tile').length })`
        )
    );
    const isRing = !/board--(track|stack)/.test(info.cls);
    const isTrack = /board--track/.test(info.cls);
    const layoutOk = quest.layout === 'ring' ? isRing : isTrack;
    assert(
        `${quest.name}: ${quest.tiles} tiles, ${quest.layout} layout`,
        layoutOk && info.tiles === quest.tiles,
        `class="${info.cls}" tiles=${info.tiles}`
    );
}

// -- 4. Full game flow on desktop --------------------------------------------
console.log('[4] Full game flow: setup -> roll -> resolve -> pass -> reload -> resume');
reloadHomeClean();
clickSelector('button[data-quest="/quests/paws-&-progress_-city-strays-quest.json"]');
const setupReady = waitForSelector('#startGameBtn', 5000);
assert(
    'setup screen appears for a quest',
    setupReady && /Who's playing/.test(evalJs('document.body.innerText')),
    'setup did not render'
);
if (setupReady) {
    ab(['fill', 'input[aria-label="Seat 1 name"]', 'Asha Rao']);
    const initials = evalJs("document.querySelector('.name-row .name-token')?.textContent.trim()");
    assert(
        'seat name updates its token initials live',
        initials === 'AR',
        `initials="${initials}"`
    );

    clickSelector('#startGameBtn');
    const gameReady = waitForSelector('.board', 6000);
    assert(
        'game table renders with Roll button',
        gameReady && evalJs('!!document.querySelector("#rollBtn")') === 'true',
        'roll button missing'
    );
    const coachVisible = evalJs(
        '!!document.querySelector(".coach-marks") && /1\. Roll/.test(document.querySelector(".coach-marks").innerText) && /4\. Pass/.test(document.querySelector(".coach-marks").innerText)'
    );
    assert(
        'first turn shows non-blocking Roll/Move/Resolve/Pass coach marks',
        coachVisible === 'true',
        'coach marks missing'
    );
    clickSelector('#gameHelpBtn');
    const helpReady = waitForSelector('.help-dialog', 4000);
    const helpText = evalJs('document.querySelector(".help-dialog")?.innerText || ""');
    assert(
        'table help dialog explains dice, resources, jail, scenario source and turn phases',
        helpReady &&
            /How the table works/.test(helpText) &&
            /Dice and movement/.test(helpText) &&
            /Resources and bankruptcy/.test(helpText) &&
            /Jail turns/.test(helpText) &&
            /Pre-written or fresh AI story/i.test(helpText) &&
            /Turn phases/i.test(helpText),
        helpText.slice(0, 160)
    );
    ab(['press', 'Escape']);
    ab(['wait', 250]);
    const helpClosed = evalJs('!document.querySelector(".help-dialog")') === 'true';
    assert('Escape closes table help and leaves the table usable', helpClosed, 'dialog stayed open');
    clickSelector('[data-action="coach-dismiss"]');
    const coachGone =
        evalJs('!document.querySelector(".coach-marks")') === 'true' &&
        evalJs('localStorage.getItem("questcraft-coach-marks-dismissed")') === 'true';
    assert(
        'dismissing coach marks hides them and persists the choice',
        coachGone,
        'coach marks not dismissed or not persisted'
    );
    const gameA11y = JSON.parse(
        evalJs(
            `JSON.stringify({
                heading: document.querySelector('#screen-game h1')?.textContent || '',
                boardRole: document.querySelector('.board')?.getAttribute('role') || '',
                dice: [...document.querySelectorAll('.die')].map((d) => ({
                    role: d.getAttribute('role'),
                    label: d.getAttribute('aria-label')
                }))
            })`
        )
    );
    assert(
        'game table exposes a heading, labelled board group and die images',
        /Paws & Progress/.test(gameA11y.heading) &&
            gameA11y.boardRole === 'group' &&
            gameA11y.dice.length === 2 &&
            gameA11y.dice.every((d) => d.role === 'img' && /^Die showing/.test(d.label || '')),
        JSON.stringify(gameA11y)
    );
    const boardHint = evalJs(
        'document.querySelector("#boardKeyboardHint")?.textContent || ""'
    );
    ab(['eval', 'document.querySelector(".board .tile")?.focus()']);
    ab(['press', 'ArrowRight']);
    const boardNext = evalJs('document.activeElement?.getAttribute("data-index") || ""');
    ab(['press', 'End']);
    const boardEndIndex = evalJs(
        'String(document.querySelectorAll(".board .tile").length - 1)'
    );
    const boardLast = evalJs('document.activeElement?.getAttribute("data-index") || ""');
    ab(['press', 'Home']);
    const boardHome = evalJs('document.activeElement?.getAttribute("data-index") || ""');
    assert(
        'keyboard users can move across board spaces with arrow, End and Home keys',
        /arrow keys/i.test(boardHint) &&
            boardNext === '1' &&
            boardLast === boardEndIndex &&
            boardHome === '0',
        JSON.stringify({ boardHint, boardNext, boardLast, boardEndIndex, boardHome })
    );

    // Seed the two dice to 1 + 2 = 3 so Paws & Progress lands on a property
    // with a pre-written scenario. Grounded quests ask the AI first; we take
    // the pre-written story via Cancel so the flow stays offline-safe.
    evalJs(
        '(() => { const seq = [0.05, 0.25]; let i = 0; Math.random = () => seq[i++ % seq.length]; return "seeded"; })()'
    );
    ab(['click', '#rollBtn']);
    const cardReady = waitForSelector(
        '[data-action="cancel-generation"], [data-action="pregen"], [data-action="choose"], [data-action="continue"]',
        6000
    );
    assert(
        'rolling the dice lands on and resolves a space card',
        cardReady,
        'no space card appeared'
    );
    if (cardReady) {
        if (evalJs('!!document.querySelector(\'[data-action="cancel-generation"]\')') === 'true') {
            ab(['click', '[data-action="cancel-generation"]']);
            waitForSelector('[data-action="choose"]', 4000);
        } else if (evalJs('!!document.querySelector(\'[data-action="pregen"]\')') === 'true') {
            assert(
                'property offers a scenario source choice',
                evalJs('!!document.querySelector(\'[data-action="dynamic"]\')') === 'true',
                'dynamic option missing'
            );
            ab(['click', '[data-action="pregen"]']);
            waitForSelector('[data-action="choose"]', 4000);
        }
        const chooseReady =
            evalJs('!!document.querySelector(\'[data-action="choose"]\')') === 'true';
        assert('scenario card offers choices', chooseReady, 'choice buttons did not appear');
        if (chooseReady) {
            ab(['click', '[data-action="choose"]']);
        }
        const outcomeReady = waitForSelector('[data-action="continue"]', 4000);
        const outcomeText = evalJs('document.querySelector(".action-card")?.innerText || ""');
        assert(
            'choice resolves into an outcome with a delta and continue action',
            outcomeReady &&
                /You chose:/.test(outcomeText) &&
                /[+−-]\d/.test(outcomeText) &&
                /Continue|Pass the dice|Next/i.test(outcomeText),
            outcomeText.slice(0, 140)
        );
        if (outcomeReady) {
            ab(['click', '[data-action="continue"]']);
            ab(['wait', 500]);
        }
    }

    const turnText = evalJs('document.querySelector(".subbar-turn")?.innerText || ""');
    assert(
        'turn passes clockwise to Player 2',
        /Player 2/.test(turnText),
        `turn text: ${turnText}`
    );
    const savedRaw = evalJs('localStorage.getItem("questcraft-game-state") || ""');
    assert(
        'game state saves the table snapshot',
        /"table"/.test(savedRaw),
        'saved state missing table'
    );
}
noOverflow('Game 1440');

// Reload into the library and resume the saved table.
goto('/');
const sessionShown = waitForSelector('.session-card', 4000);
assert('saved session card appears on the library', sessionShown, 'session card missing');
if (sessionShown) {
    const sessionText = evalJs('document.querySelector(".session-card")?.innerText || ""');
    assert(
        'saved card shows quest, seat and resume action',
        /Paws & Progress/.test(sessionText) &&
            /Player 2/.test(sessionText) &&
            /(Resume game|Return to the table)/i.test(sessionText),
        sessionText.slice(0, 160)
    );
    clickSelector('.session-card button');
    const resumed = waitForSelector('.board', 6000);
    const resumedTurn = evalJs('document.querySelector(".subbar-turn")?.innerText || ""');
    assert(
        'resume restores the table at the saved turn',
        resumed && /Player 2/.test(resumedTurn),
        `turn text: ${resumedTurn}`
    );

    if (resumed) {
        const rulesClicked = clickButton('Rules');
        const rulesOpen =
            rulesClicked === 'ok' && waitForSelector('[aria-labelledby="info-dialog-title"]', 2500);
        const rulesText = evalJs('document.querySelector("#info-dialog-title")?.innerText || ""');
        assert(
            'Rules dialog opens from the in-game top bar',
            rulesOpen && /Paws & Progress/.test(rulesText),
            rulesText
        );
        if (rulesOpen) {
            ab(['click', 'button[aria-label="Close dialog"]']);
            ab(['wait', 250]);
        }

        const endClicked = clickButton('End game');
        const confirmOpen = endClicked === 'ok' && waitForSelector('[role="alertdialog"]', 2500);
        assert('End game opens a confirm dialog', confirmOpen, 'confirm dialog missing');
        if (confirmOpen) {
            ab(['click', '.modal-actions .btn-danger']);
            ab(['wait', 600]);
            const homeAfterEnd = evalJs('document.body.dataset.screen');
            const saveAfterEnd = evalJs('localStorage.getItem("questcraft-game-state") || ""');
            assert(
                'confirming End game clears the save and returns to the library',
                homeAfterEnd === 'library' && saveAfterEnd === '',
                `screen=${homeAfterEnd}`
            );
        }
    }
}

console.log('[4b] End-of-game learning recap');
reloadHomeClean();
evalJs(`(async () => {
    const quest = await fetch('/quests/paws-&-progress_-city-strays-quest.json').then((r) => r.json());
    const resources = {};
    for (const r of quest.resources) {
        const name = (r.name && r.name.en ? r.name.en : String(r.name || 'resource')).trim().toLowerCase();
        resources[name] = Number(r.initialValue) || 0;
    }
    const firstKey = Object.keys(resources)[0] || 'score';
    const players = [
        {
            id: 0,
            name: 'Asha',
            isAI: false,
            position: 19,
            resources: { ...resources },
            color: '',
            inJail: false,
            jailTurns: 0,
            isBankrupt: false,
            out: false
        },
        {
            id: 1,
            name: 'Ravi',
            isAI: false,
            position: 0,
            resources: Object.fromEntries(Object.keys(resources).map((k) => [k, 0])),
            color: '',
            inJail: false,
            jailTurns: 0,
            isBankrupt: true,
            out: true
        }
    ];
    const table = {
        questConfig: quest,
        questKey: '/quests/paws-&-progress_-city-strays-quest.json',
        players,
        current: 0,
        turn: 3,
        phase: 'roll',
        dice: [1, 1],
        lastRoll: null,
        card: null,
        scenarioCursor: {},
        chanceCursor: 0,
        chestCursor: 0,
        flash: null,
        winner: null,
        history: [
            {
                turn: 1,
                playerId: 0,
                playerName: 'Asha',
                locIndex: 17,
                space: 'Community Action',
                kind: 'scenario',
                title: 'Community Action',
                choice: 'Buy spare parts',
                outcome: 'The stall rewards your choice.',
                deltas: [{ name: firstKey, value: 10, next: resources[firstKey] + 10 }]
            },
            {
                turn: 2,
                playerId: 1,
                playerName: 'Ravi',
                locIndex: 4,
                space: 'Bureaucracy Blight',
                kind: 'fee',
                title: 'Bureaucracy Blight',
                outcome: 'A fee was deducted.',
                deltas: [{ name: firstKey, value: -5, next: 0 }]
            }
        ]
    };
    const state = {
        players: [],
        currentPlayerIndex: 0,
        gamePhase: 'TURN_START',
        diceResult: null,
        activeScenario: null,
        activeChoiceOutcome: null,
        activeCard: null,
        activeLocation: null,
        table,
        questKey: table.questKey
    };
    localStorage.setItem(
        'questcraft-game-saves',
        JSON.stringify({
            schemaVersion: 1,
            data: [{ questKey: table.questKey, updatedAt: Date.now(), state }]
        })
    );
    return 'seeded';
})()`);
ab(['eval', 'location.reload()']);
ab(['wait', 1800]);
waitForSelector('.session-card', 4000);
clickSelector('.session-card button');
waitForSelector('.board', 6000);
evalJs(
    '(() => { const seq = [0.05, 0.25]; let i = 0; Math.random = () => seq[i++ % seq.length]; return "seeded"; })()'
);
ab(['click', '#rollBtn']);
const recapShown = waitForSelector('.game-recap', 6000);
const recapText = evalJs('document.querySelector(".game-recap")?.innerText || ""');
assert(
    'finishing a game shows the learning recap with winner, turns, timeline and prompts',
    recapShown &&
        /Learning recap/.test(recapText) &&
        /Winner: Asha/.test(recapText) &&
        /Turns played/i.test(recapText) &&
        /Decision timeline/i.test(recapText) &&
        /Buy spare parts/i.test(recapText) &&
        /Discuss together/i.test(recapText),
    recapText.slice(0, 220)
);
const overActions = JSON.parse(
    evalJs(
        `JSON.stringify([...document.querySelectorAll('.card-actions button')].map((b) => b.textContent.trim()))`
    )
);
assert(
    'game-over recap keeps Rematch and Back to the shelf actions',
    overActions.some((label) => /Rematch/i.test(label)) &&
        overActions.some((label) => /Back to the shelf/i.test(label)),
    JSON.stringify(overActions)
);

// Session report export/print actions save local content and print cleanly.
evalJs(`(() => {
    window.__qcReportExports = [];
    window.__qcReportDownloads = [];
    window.__qcOriginalBlob = window.Blob;
    window.Blob = function (parts, options) {
        window.__qcReportExports.push({
            content: Array.isArray(parts) ? parts.map(String).join('') : String(parts || ''),
            type: (options && options.type) || ''
        });
        return new window.__qcOriginalBlob(parts, options);
    };
    window.Blob.prototype = window.__qcOriginalBlob.prototype;
    window.__qcOriginalCreateURL = URL.createObjectURL;
    URL.createObjectURL = function (blob) {
        return window.__qcOriginalCreateURL.call(URL, blob);
    };
    window.__qcOriginalAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        window.__qcReportDownloads.push(this.download || '');
    };
    window.__qcOriginalPrint = window.print;
    window.__qcPrintCalls = 0;
    window.__qcPrintText = '';
    window.print = function () {
        window.__qcPrintCalls += 1;
        const report = document.querySelector('[data-session-report="print"]');
        window.__qcPrintText = report ? report.textContent || '' : '';
    };
    return 'hooked';
})()`);
const reportButtonsReady = waitForSelector('[data-action="export-markdown"]', 4000);
clickSelector('[data-action="export-markdown"]');
ab(['wait', 250]);
clickSelector('[data-action="export-csv"]');
ab(['wait', 250]);
clickSelector('[data-action="print-recap"]');
ab(['wait', 250]);
const reportExport = JSON.parse(
    evalJs(
        `JSON.stringify({
            ready: !!document.querySelector('[data-action="export-markdown"]') && !!document.querySelector('[data-action="export-csv"]') && !!document.querySelector('[data-action="print-recap"]'),
            files: window.__qcReportDownloads,
            exports: window.__qcReportExports,
            printCalls: window.__qcPrintCalls,
            printText: window.__qcPrintText,
            printMountedAfter: !!document.querySelector('[data-session-report="print"]'),
            hasKeyHooks: /apiKey|sessionStorage|promptTemplate/i.test(window.__qcPrintText || '')
        })`
    )
);
const markdownExport = reportExport.exports.find((entry) => /text\/markdown/.test(entry.type));
const csvExport = reportExport.exports.find((entry) => /text\/csv/.test(entry.type));
assert(
    'finished recap exports Markdown and CSV session reports locally',
    reportButtonsReady &&
        reportExport.ready &&
        reportExport.files.some((name) => /^session-report-.*-\d{8}\.md$/.test(name)) &&
        reportExport.files.some((name) => /^session-report-.*-\d{8}\.csv$/.test(name)) &&
        !!markdownExport &&
        !!csvExport &&
        /# Session report:/.test(markdownExport.content) &&
        /Winner:\*\* Asha/.test(markdownExport.content) &&
        /Choice: Buy spare parts/.test(markdownExport.content) &&
        /Which choice in Paws & Progress/.test(markdownExport.content) &&
        /Section,Quest,Date,Players,Winner,Turns/.test(csvExport.content) &&
        /Decision,/.test(csvExport.content) &&
        /Buy spare parts/.test(csvExport.content),
    JSON.stringify({ files: reportExport.files, types: reportExport.exports.map((e) => e.type) })
);
assert(
    'Print action targets a clean print-only recap without app chrome or sensitive data',
    reportExport.printCalls === 1 &&
        !reportExport.printMountedAfter &&
        /Session report: Paws & Progress/i.test(reportExport.printText) &&
        /Asha/.test(reportExport.printText) &&
        /Buy spare parts/.test(reportExport.printText) &&
        !reportExport.hasKeyHooks,
    JSON.stringify({ printCalls: reportExport.printCalls, mountedAfter: reportExport.printMountedAfter }).slice(0, 240)
);
evalJs(`(() => {
    window.Blob = window.__qcOriginalBlob;
    URL.createObjectURL = window.__qcOriginalCreateURL;
    HTMLAnchorElement.prototype.click = window.__qcOriginalAnchorClick;
    window.print = window.__qcOriginalPrint;
    return 'restored';
})()`);
const historyBeforeRematch = Number(
    evalJs(
        `JSON.parse(localStorage.getItem('questcraft-game-history') || '{}').data?.length || 0`
    )
);
const rematchButton = evalJs(
    `(() => { const btn = document.querySelector('[data-action="again"]'); if (!btn) return false; btn.click(); return true; })()`
);
ab(['wait', 600]);
const rematchState = JSON.parse(
    evalJs(
        `JSON.stringify({
            phase: document.querySelector('#screen-game')?.getAttribute('data-phase') || '',
            turn: document.querySelector('#gameTurnText')?.textContent || '',
            board: !!document.querySelector('.board'),
            players: [...document.querySelectorAll('.seat-row .seat-name, .seat-name')].map((n) => n.textContent.trim()),
            history: JSON.parse(localStorage.getItem('questcraft-game-history') || '{}').data?.length || 0,
            save: (() => {
                const raw = JSON.parse(localStorage.getItem('questcraft-game-saves') || '{}');
                const table = raw.data?.[0]?.state?.table;
                return table ? { questKey: table.questKey, names: table.players.map((p) => p.name), ai: table.players.map((p) => !!p.isAI) } : null;
            })(),
            lastSetup: (() => {
                const raw = JSON.parse(localStorage.getItem('questcraft-last-table-setups') || '{}');
                return raw.data?.['/quests/paws-&-progress_-city-strays-quest.json'] || null;
            })()
        })`
    )
);
assert(
    'Rematch starts the same quest with the same seats and keeps history',
    rematchButton === 'true' &&
        rematchState.phase === 'roll' &&
        /Asha/.test(rematchState.turn) &&
        rematchState.board &&
        rematchState.history === historyBeforeRematch &&
        rematchState.history >= 1 &&
        rematchState.save?.questKey === '/quests/paws-&-progress_-city-strays-quest.json' &&
        JSON.stringify(rematchState.save?.names) === JSON.stringify(['Asha', 'Ravi']) &&
        JSON.stringify(rematchState.save?.ai) === JSON.stringify([false, false]) &&
        rematchState.lastSetup?.names?.slice(0, 2).join(',') === 'Asha,Ravi',
    JSON.stringify(rematchState)
);

// Exit the rematch and verify the finished game feeds the local progress dashboard.
const endRematch = clickButton('End game');
if (endRematch === 'ok' && waitForSelector('[role="alertdialog"]', 2500)) {
    ab(['click', '.modal-actions .btn-danger']);
    ab(['wait', 700]);
}
clickButton('Settings');
ab(['wait', 700]);
const progressInfo = JSON.parse(
    evalJs(
        `JSON.stringify({
            screen: document.body.dataset.screen,
            hasSection: !!document.querySelector('#settings-progress'),
            text: document.querySelector('#settings-progress')?.innerText || '',
            hasClear: !!document.querySelector('#settings-progress [data-action="clear-history"]')
        })`
    )
);
assert(
    'Progress dashboard lists the finished game with local summary and clear action',
    progressInfo.screen === 'settings' &&
        progressInfo.hasSection &&
        /Paws/i.test(progressInfo.text) &&
        /Quests completed/i.test(progressInfo.text) &&
        /Time played/i.test(progressInfo.text) &&
        /Last winner: Asha/i.test(progressInfo.text) &&
        progressInfo.hasClear,
    progressInfo.text.slice(0, 240)
);
reloadHomeClean();
ab(['wait', 500]);

// -- 5. AI drawer ------------------------------------------------------------
console.log('[5] AI drawer');
const aiClicked = evalJs(
    `(() => {
        const trigger = document.getElementById('aiToggle');
        if (!trigger) return 'missing';
        trigger.focus();
        trigger.click();
        return 'ok';
    })()`
);
ab(['wait', 350]);
const drawerInfo = JSON.parse(
    evalJs(
        `JSON.stringify({ hidden: document.querySelector('#aiDrawer')?.hidden, text: document.querySelector('#aiDrawer')?.innerText || '' })`
    )
);
assert(
    'AI chip opens the single AI drawer with usage, chat, audit and model entries',
    aiClicked === 'ok' &&
        drawerInfo.hidden === false &&
        /AI at the table/i.test(drawerInfo.text) &&
        /Open chat/i.test(drawerInfo.text) &&
        /View audit log/i.test(drawerInfo.text) &&
        /Change model/i.test(drawerInfo.text),
    `hidden=${drawerInfo.hidden}`
);
if (drawerInfo.hidden === false) {
    ab(['press', 'Shift+Tab']);
    const trapped = JSON.parse(
        evalJs(
            `JSON.stringify({
                inside: !!document.activeElement?.closest('#aiDrawer'),
                label:
                    document.activeElement?.getAttribute('aria-label') ||
                    document.activeElement?.textContent?.trim().slice(0, 40) ||
                    ''
            })`
        )
    );
    assert(
        'AI drawer traps Tab focus inside the panel',
        trapped.inside === true,
        JSON.stringify(trapped)
    );

    ab(['click', '#aiDrawer .drawer-row']);
    const chatReady = waitForSelector('#aiDrawer .chat-form input', 2000);
    assert('chat opens inside the AI drawer', chatReady, 'chat input missing');
    ab(['press', 'Escape']);
    ab(['wait', 300]);
    const closed = evalJs('document.querySelector("#aiDrawer")?.hidden');
    assert('Escape closes the AI drawer', closed === 'true', `hidden=${closed}`);
    const focusBack = evalJs('document.activeElement?.id || ""');
    assert(
        'Escape returns focus to the AI trigger',
        focusBack === 'aiToggle',
        `active id="${focusBack}"`
    );
}

// -- 6. Settings + i18n ------------------------------------------------------
console.log('[6] Settings and language switch');
const settingsClicked = clickButton('Settings');
ab(['wait', 600]);
const settingsInfo = JSON.parse(
    evalJs(
        `JSON.stringify({ screen: document.body.dataset.screen, sections: [...document.querySelectorAll('.settings-nav a')].map((a) => a.textContent.trim()), heading: document.querySelector('#settings-title')?.textContent || '' })`
    )
);
assert(
    'Settings screen renders',
    settingsClicked === 'ok' && settingsInfo.screen === 'settings',
    `screen=${settingsInfo.screen}`
);
assert(
    'Settings exposes five reachable sections',
    settingsInfo.sections.length === 5 &&
        /AI & connection/.test(settingsInfo.sections.join(' ')) &&
        /Language/.test(settingsInfo.sections.join(' ')) &&
        /Progress/.test(settingsInfo.sections.join(' ')) &&
        /Quests/.test(settingsInfo.sections.join(' ')) &&
        /Data & privacy/.test(settingsInfo.sections.join(' ')),
    settingsInfo.sections.join(', ')
);
try {
    ab(['select', '#language-selector', 'ta']);
    ab(['wait', 500]);
    const langState = JSON.parse(
        evalJs(
            `JSON.stringify({ value: document.querySelector('#language-selector')?.value, aiText: document.querySelector('#settings-ai')?.innerText || '' })`
        )
    );
    assert(
        'UI switches to Tamil',
        langState.value === 'ta' && /திறந்த மூல/.test(langState.aiText),
        `value=${langState.value}`
    );
    ab(['select', '#language-selector', 'en']);
    ab(['wait', 300]);
} catch (error) {
    fail('UI switches to Tamil', String(error));
}

// -- 7. Docs ----------------------------------------------------------------
console.log('[7] Documentation');
clickButton('Learn');
const docsReady = waitForSelector('.doc-body h1', 5000);
const docsInfo = JSON.parse(
    evalJs(
        `JSON.stringify({
            screen: document.body.dataset.screen,
            len: document.querySelector('.doc-body')?.innerText.length || 0,
            toc: document.querySelectorAll('.docs-toc a').length,
            nav: document.querySelectorAll('.docs-nav-item').length,
            heading: document.querySelector('.doc-body h1')?.innerText || ''
        })`
    )
);
assert(
    'docs article renders with nav and table of contents',
    docsReady &&
        docsInfo.screen === 'docs' &&
        docsInfo.len > 300 &&
        docsInfo.nav >= 5 &&
        docsInfo.toc > 0,
    JSON.stringify(docsInfo)
);
if (docsReady) {
    const firstHeading = docsInfo.heading;
    ab(['click', '.docs-nav nav button:nth-child(2)']);
    ab(['wait', 900]);
    const secondHeading = evalJs('document.querySelector(".doc-body h1")?.innerText || ""');
    assert(
        'switching docs loads a different article',
        secondHeading !== '' && secondHeading !== firstHeading && secondHeading !== 'undefined',
        `first="${firstHeading}" second="${secondHeading}"`
    );
    clickButton('Facilitator Guide');
    ab(['wait', 900]);
    const facilitatorDoc = JSON.parse(
        evalJs(
            `JSON.stringify({
                heading: document.querySelector('.doc-body h1')?.innerText || '',
                body: document.querySelector('.doc-body')?.innerText || '',
                active: document.querySelector('.docs-nav-item.active')?.innerText || ''
            })`
        )
    );
    assert(
        'Facilitator Guide opens from the docs nav with session and debrief guidance',
        /facilitator guide/i.test(facilitatorDoc.heading) &&
            /session setup/i.test(facilitatorDoc.body) &&
            /ai-offline fallback/i.test(facilitatorDoc.body) &&
            /debrief facilitation/i.test(facilitatorDoc.body) &&
            /facilitator guide/i.test(facilitatorDoc.active),
        JSON.stringify({ heading: facilitatorDoc.heading, active: facilitatorDoc.active })
    );

    // Spanish docs load translated markdown; English-only technical pages fall back cleanly.
    clickButton('Settings');
    ab(['wait', 600]);
    ab(['select', '#language-selector', 'es']);
    ab(['wait', 500]);
    clickButton('Aprender');
    const spanishDocsReady = waitForSelector('.doc-body h1', 5000);
    ab(['wait', 900]);
    const spanishDoc = JSON.parse(
        evalJs(
            `JSON.stringify({
                screen: document.body.dataset.screen,
                heading: document.querySelector('.doc-body h1')?.innerText || '',
                lang: document.querySelector('.doc-body')?.getAttribute('data-doc-lang') || '',
                fallback: document.querySelector('.doc-body')?.getAttribute('data-doc-fallback') || '',
                text: document.querySelector('.doc-body')?.innerText || '',
                error: !!document.querySelector('.doc-body [role="alert"]')
            })`
        )
    );
    assert(
        'Spanish docs load translated markdown with es language metadata',
        spanishDocsReady &&
            spanishDoc.screen === 'docs' &&
            /Bienvenido a QuestCraft/i.test(spanishDoc.heading) &&
            /El problema que resolvemos/i.test(spanishDoc.text) &&
            spanishDoc.lang === 'es' &&
            spanishDoc.fallback === 'false' &&
            !spanishDoc.error,
        JSON.stringify(spanishDoc).slice(0, 260)
    );

    ab(['click', '.docs-nav nav button:nth-child(6)']);
    ab(['wait', 900]);
    const fallbackDoc = JSON.parse(
        evalJs(
            `JSON.stringify({
                heading: document.querySelector('.doc-body h1')?.innerText || '',
                lang: document.querySelector('.doc-body')?.getAttribute('data-doc-lang') || '',
                fallback: document.querySelector('.doc-body')?.getAttribute('data-doc-fallback') || '',
                text: document.querySelector('.doc-body')?.innerText || '',
                hasHtmlFallback: /<!doctype|<html/i.test(document.querySelector('.doc-body')?.innerHTML || '')
            })`
        )
    );
    assert(
        'English-only technical docs fall back to English without rendering HTML',
        /architecture & design/i.test(fallbackDoc.heading) &&
            fallbackDoc.lang === 'en' &&
            fallbackDoc.fallback === 'true' &&
            !fallbackDoc.hasHtmlFallback,
        JSON.stringify(fallbackDoc).slice(0, 260)
    );

    // Restore English for the remaining checks.
    clickButton('Configuración');
    ab(['wait', 600]);
    ab(['select', '#language-selector', 'en']);
    ab(['wait', 500]);
    clickButton('Learn');
    ab(['wait', 700]);
}
noOverflow('Docs 1440');

// -- 7b. Quest templates and shelf remix ------------------------------------
console.log('[7b] Quest templates and shelf remix');
clickButton('Play');
waitForSelector('#questGrid', 4000);
const remixSelector = '[data-remix-quest="/quests/aadhaar-quest.json"]';
waitForSelector(remixSelector, 4000);
clickSelector(remixSelector);
const remixStudio = waitForSelector('.studio-title-row', 5000);
const remixInfo = JSON.parse(
    evalJs(
        `JSON.stringify({
            screen: document.body.dataset.screen,
            kicker: document.querySelector('.studio-title-row .kicker')?.textContent || '',
            spaces: document.querySelector('.spaces-pill')?.textContent || ''
        })`
    )
);
assert(
    'Remix opens an editable copy in Quest Maker with a remix suffix',
    remixStudio &&
        remixInfo.screen === 'maker' &&
        /Aadhaar Quest \(remix\)/i.test(remixInfo.kicker) &&
        /\d+ spaces/.test(remixInfo.spaces),
    JSON.stringify(remixInfo)
);
clickButton('Start new brief');
const templateReady = waitForSelector('button[data-template="educational-starter"]', 4000);
assert('Quest Maker brief shows starter templates', templateReady, 'template chooser missing');
clickSelector('button[data-template="educational-starter"]');
const templateStudio = waitForSelector('.studio-title-row', 5000);
const templateInfo = JSON.parse(
    evalJs(
        `JSON.stringify({
            screen: document.body.dataset.screen,
            kicker: document.querySelector('.studio-title-row .kicker')?.textContent || '',
            spaces: document.querySelector('.spaces-pill')?.textContent || '',
            loading: /Writing the quest outline/.test(document.body.innerText)
        })`
    )
);
assert(
    'Template opens the studio without an AI outline call',
    templateStudio &&
        templateInfo.screen === 'maker' &&
        /Classroom starter/i.test(templateInfo.kicker) &&
        /12 spaces/.test(templateInfo.spaces) &&
        !templateInfo.loading,
    JSON.stringify(templateInfo)
);
const preflightState = () =>
    JSON.parse(
        evalJs(
            `(() => {
                const panel = document.querySelector('.preflight-panel');
                const btn = (label) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
                return JSON.stringify({
                    status: panel?.dataset.preflightStatus || '',
                    errors: document.querySelector('[data-preflight-error-count]')?.textContent || '',
                    warnings: document.querySelector('[data-preflight-warning-count]')?.textContent || '',
                    playtestDisabled: btn('Playtest')?.disabled,
                    continueDisabled: [...document.querySelectorAll('button')].find((b) => /Continue to Playtest/i.test(b.textContent))?.disabled,
                    copyDisabled: btn('Copy JSON')?.disabled,
                    downloadDisabled: btn('Download JSON')?.disabled
                });
            })()`
        )
    );
const cleanPreflight = preflightState();
assert(
    'Valid template shows clean preflight and enables playtest and sharing',
    cleanPreflight.status === 'clean' &&
        /^0 errors/.test(cleanPreflight.errors) &&
        cleanPreflight.playtestDisabled === false &&
        cleanPreflight.continueDisabled === false &&
        cleanPreflight.copyDisabled === false &&
        cleanPreflight.downloadDisabled === false,
    JSON.stringify(cleanPreflight)
);
evalJs(
    `(() => {
        window.__copiedQuestJson = '';
        window.__downloadedQuest = null;
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async (text) => { window.__copiedQuestJson = text; } }
        });
        const originalClick = HTMLAnchorElement.prototype.click;
        window.__restoreAnchorClick = () => { HTMLAnchorElement.prototype.click = originalClick; };
        HTMLAnchorElement.prototype.click = function () {
            window.__downloadedQuest = { download: this.download, href: String(this.href).slice(0, 40) };
        };
        return 'ok';
    })()`
);
clickButton('Copy JSON');
ab(['wait', 250]);
clickButton('Download JSON');
ab(['wait', 250]);
const sharedJson = JSON.parse(
    evalJs(
        `(() => {
            const copied = window.__copiedQuestJson || '';
            const downloaded = window.__downloadedQuest;
            if (window.__restoreAnchorClick) window.__restoreAnchorClick();
            return JSON.stringify({
                copiedTemplate: copied.includes('"Classroom starter"') && copied.includes('"resources"'),
                copiedLength: copied.length,
                downloadedName: downloaded?.download || '',
                downloadedHref: downloaded?.href || '',
                toast: document.body.innerText.includes('Quest JSON copied')
            });
        })()`
    )
);
assert(
    'Valid template share actions copy and download JSON',
    sharedJson.copiedTemplate &&
        sharedJson.copiedLength > 100 &&
        sharedJson.downloadedName === 'classroom-starter.json' &&
        sharedJson.downloadedHref.startsWith('data:text/json') &&
        sharedJson.toast,
    JSON.stringify(sharedJson)
);
const boardState = () =>
    JSON.parse(
        evalJs(
            `JSON.stringify({
                spaces: document.querySelector('.spaces-pill')?.textContent || '',
                error: document.querySelector('.maker-board-error')?.textContent || '',
                rows: document.querySelectorAll('.space-row').length
            })`
        )
    );
evalJs(`document.querySelector('[data-action="add-space"]')?.click()`);
ab(['wait', 200]);
const addedOne = boardState();
assert(
    'Board tab adds one localized space and shows the group-of-four warning',
    /13 spaces/.test(addedOne.spaces) &&
        addedOne.rows === 13 &&
        /groups of four/i.test(addedOne.error),
    JSON.stringify(addedOne)
);
evalJs(
    `document.querySelector('.space-row:last-child [data-action="remove-space"]')?.click()`
);
ab(['wait', 200]);
const removedOne = boardState();
assert(
    'Board tab removes the selected space and clears the warning',
    /12 spaces/.test(removedOne.spaces) &&
        removedOne.rows === 12 &&
        removedOne.error === '',
    JSON.stringify(removedOne)
);
evalJs(`document.querySelector('[data-action="add-space-four"]')?.click()`);
ab(['wait', 200]);
const addedFour = boardState();
assert(
    'Board tab still adds four spaces at a time',
    /16 spaces/.test(addedFour.spaces) &&
        addedFour.rows === 16 &&
        addedFour.error === '',
    JSON.stringify(addedFour)
);
evalJs(`document.querySelector('button[aria-label="Remove space 3"]')?.click()`);
ab(['wait', 200]);
const removedThird = boardState();
assert(
    'Board tab removes an arbitrary selected space and flags the size',
    /15 spaces/.test(removedThird.spaces) &&
        removedThird.rows === 15 &&
        /groups of four/i.test(removedThird.error),
    JSON.stringify(removedThird)
);
const blockedPreflight = preflightState();
assert(
    'Blocking preflight errors disable playtest and share actions',
    blockedPreflight.status === 'blocked' &&
        /1 error/.test(blockedPreflight.errors) &&
        blockedPreflight.playtestDisabled === true &&
        blockedPreflight.continueDisabled === true &&
        blockedPreflight.copyDisabled === true &&
        blockedPreflight.downloadDisabled === true,
    JSON.stringify(blockedPreflight)
);
evalJs(`document.querySelector('[data-action="add-space"]')?.click()`);
ab(['wait', 200]);
const boardRestored = boardState();
assert(
    'Board tab returns to a valid size after adding one space back',
    /16 spaces/.test(boardRestored.spaces) && boardRestored.error === '',
    JSON.stringify(boardRestored)
);
const setInputValue = (selector, value) =>
    evalJs(
        `(() => {
            const el = document.querySelector(${JSON.stringify(selector)});
            if (!el) return 'missing';
            const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
            setter.call(el, ${JSON.stringify(value)});
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return 'ok';
        })()`
    );
clickButton('Resources');
waitForSelector('[data-action="add-resource"]', 4000);
const resourceState = () =>
    JSON.parse(
        evalJs(
            `(() => {
                const rows = [...document.querySelectorAll('.resource-editor')];
                const lastInput = rows[rows.length - 1]?.querySelector('input');
                return JSON.stringify({
                    rows: rows.length,
                    last: lastInput?.value || '',
                    alerts: [...document.querySelectorAll('.editor-panel .maker-error')].map((el) => el.textContent).join(' '),
                    saveDisabled: [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save draft')?.disabled
                });
            })()`
        )
    );
const resourcesBefore = resourceState();
clickSelector('[data-action="add-resource"]');
ab(['wait', 200]);
const resourcesAdded = resourceState();
assert(
    'Resource editor adds a resource with localized default name',
    resourcesAdded.rows === resourcesBefore.rows + 1 &&
        resourcesAdded.last === `Resource ${resourcesBefore.rows + 1}`,
    JSON.stringify({ resourcesBefore, resourcesAdded })
);
setInputValue(
    'input[aria-label="Resource 2 name"]',
    evalJs(`document.querySelector('input[aria-label="Resource 1 name"]')?.value || ''`)
);
ab(['wait', 200]);
const resourcesDuplicate = resourceState();
assert(
    'Resource editor flags duplicate names and disables saving',
    /already named/i.test(resourcesDuplicate.alerts) && resourcesDuplicate.saveDisabled === true,
    JSON.stringify(resourcesDuplicate)
);
setInputValue('input[aria-label="Resource 2 name"]', 'Hope');
ab(['wait', 200]);
const resourcesFixed = resourceState();
assert(
    'Resource editor clears duplicate error after renaming',
    /already named/i.test(resourcesFixed.alerts) === false && resourcesFixed.saveDisabled === false,
    JSON.stringify(resourcesFixed)
);
clickSelector('button[aria-label="Remove resource 3"]');
ab(['wait', 200]);
const resourcesRemoved = resourceState();
assert(
    'Resource editor removes a resource and keeps the draft valid',
    resourcesRemoved.rows === resourcesBefore.rows && resourcesRemoved.saveDisabled === false,
    JSON.stringify(resourcesRemoved)
);
clickButton('Cards');
waitForSelector('[data-action="add-chance-card"]', 4000);
const cardState = () =>
    JSON.parse(
        evalJs(
            `JSON.stringify({
                cards: document.querySelectorAll('.card-editor').length,
                deltas: document.querySelectorAll('.delta-row').length,
                alerts: [...document.querySelectorAll('.editor-panel .maker-error')].map((el) => el.textContent).join(' ')
            })`
        )
    );
const cardsBefore = cardState();
clickSelector('[data-action="add-chance-card"]');
ab(['wait', 200]);
const cardsAdded = cardState();
assert(
    'Card editor adds a chance card to the deck',
    cardsAdded.cards === cardsBefore.cards + 1,
    JSON.stringify({ cardsBefore, cardsAdded })
);
evalJs(
    `(() => {
        const cards = [...document.querySelectorAll('.card-editor')];
        cards[cards.length - 1]?.querySelector('[data-action="add-resource-change"]')?.click();
    })()`
);
ab(['wait', 200]);
const cardsWithDelta = cardState();
assert(
    'Card editor adds a resource delta to the new card',
    cardsWithDelta.deltas === cardsAdded.deltas + 1,
    JSON.stringify({ cardsAdded, cardsWithDelta })
);
evalJs(
    `(() => {
        const cards = [...document.querySelectorAll('.card-editor')];
        cards[cards.length - 1]?.querySelector('[data-action="remove-card"]')?.click();
    })()`
);
ab(['wait', 200]);
const cardsRemoved = cardState();
assert(
    'Card editor removes a card from the deck',
    cardsRemoved.cards === cardsBefore.cards,
    JSON.stringify({ cardsBefore, cardsRemoved })
);
clickButton('Resources');
ab(['wait', 200]);
noOverflow('Maker template 1440');
ab(['wait', 700]);
const autosavedDraft = JSON.parse(
    evalJs(
        `JSON.stringify((() => {
            try {
                const record = JSON.parse(localStorage.getItem('questcraft-maker-draft') || 'null');
                return {
                    version: record?.version,
                    tab: record?.tab,
                    spaces: record?.draft?.board?.locations?.length,
                    resource2: record?.draft?.resources?.[1]?.name?.en || ''
                };
            } catch (error) {
                return { error: String(error) };
            }
        })())`
    )
);
assert(
    'Quest Maker autosaves the active template draft with tab metadata',
    autosavedDraft.version === 1 &&
        autosavedDraft.tab === 'Resources' &&
        autosavedDraft.spaces === 16 &&
        autosavedDraft.resource2 === 'Hope',
    JSON.stringify(autosavedDraft)
);
ab(['eval', 'location.reload()']);
ab(['wait', 2200]);
const restoreNoticeReady = waitForSelector('.maker-restore-notice', 5000);
const restoredDraft = JSON.parse(
    evalJs(
        `JSON.stringify({
            notice: document.querySelector('.maker-restore-notice')?.textContent || '',
            tab: document.querySelector('.paper-tabs button[aria-selected="true"]')?.textContent.trim() || '',
            spaces: document.querySelector('.spaces-pill')?.textContent || '',
            resource2: document.querySelector('input[aria-label="Resource 2 name"]')?.value || '',
            hasDiscard: !!document.querySelector('[data-action="discard-restored-draft"]'),
            hasStartNew: !!document.querySelector('[data-action="start-new-brief"]')
        })`
    )
);
assert(
    'Reload restores the autosaved draft in the same tab with a restore notice',
    restoreNoticeReady &&
        /Draft restored/i.test(restoredDraft.notice) &&
        restoredDraft.tab === 'Resources' &&
        /16 spaces/.test(restoredDraft.spaces) &&
        restoredDraft.resource2 === 'Hope' &&
        restoredDraft.hasDiscard &&
        restoredDraft.hasStartNew,
    JSON.stringify(restoredDraft)
);
clickButton('Start new brief');
ab(['wait', 250]);
const clearedRestore = JSON.parse(
    evalJs(
        `JSON.stringify({
            cleared: localStorage.getItem('questcraft-maker-draft') === null,
            brief: /What should the table teach/.test(document.body.innerText)
        })`
    )
);
assert(
    'Starting a new brief clears the restored draft autosave',
    clearedRestore.cleared && clearedRestore.brief,
    JSON.stringify(clearedRestore)
);
waitForSelector('button[data-template="blank-12"]', 4000);
clickButton('Play');
waitForSelector('#questGrid', 4000);

// -- 7c. Classroom quest packs import/export --------------------------------
console.log('[7c] Classroom quest packs');
const packQuest = (name) => ({
    name: { en: name },
    description: { en: `${name} description` },
    resources: [{ name: { en: 'Trust' }, icon: 'MoneyIcon', initialValue: 5 }],
    board: {
        locations: [
            { name: { en: 'Start' }, description: { en: 'Begin' }, type: 'START' },
            { name: { en: 'Finish' }, description: { en: 'End' }, type: 'PROPERTY' },
        ],
    },
});
const classroomPack = {
    format: 'questcraft-quest-pack',
    version: 1,
    metadata: { name: 'Civics Unit', description: 'Two lessons', language: 'en' },
    quests: [packQuest('Pack Lesson A'), packQuest('Pack Lesson B'), { name: { en: 'Broken' } }],
};
const openImport = () => {
    clickButton('Import a quest file');
    return waitForSelector('#import-title', 4000);
};
const importModalReady = openImport();
if (importModalReady) {
    setInputValue('textarea[aria-label="Quest JSON"]', JSON.stringify(classroomPack));
    clickButton('Add to shelf');
    ab(['wait', 300]);
}
const packSummary1 = JSON.parse(
    evalJs(
        `JSON.stringify({
            ready: !!document.querySelector('[data-import-summary="true"]'),
            text: document.querySelector('[data-import-summary="true"]')?.innerText || '',
            stored: JSON.parse(localStorage.getItem('questcraft-custom-quests') || '[]').map((q) => q.name?.en || '')
        })`
    )
);
assert(
    'Importing a quest pack adds valid quests and summarizes added, skipped and failed entries',
    importModalReady &&
        packSummary1.ready &&
        /Civics Unit/.test(packSummary1.text) &&
        /2 added/.test(packSummary1.text) &&
        /0 skipped \(duplicate\)/.test(packSummary1.text) &&
        /1 failed/.test(packSummary1.text) &&
        /1 invalid quest entries were skipped/.test(packSummary1.text) &&
        JSON.stringify(packSummary1.stored) === JSON.stringify(['Pack Lesson A', 'Pack Lesson B']),
    JSON.stringify(packSummary1).slice(0, 260)
);
if (packSummary1.ready) {
    clickSelector('[data-action="import-pack-done"]');
    ab(['wait', 250]);
}
const reimportReady = openImport();
if (reimportReady) {
    setInputValue('textarea[aria-label="Quest JSON"]', JSON.stringify(classroomPack));
    clickButton('Add to shelf');
    ab(['wait', 300]);
}
const packSummary2 = JSON.parse(
    evalJs(
        `JSON.stringify({
            text: document.querySelector('[data-import-summary="true"]')?.innerText || '',
            stored: JSON.parse(localStorage.getItem('questcraft-custom-quests') || '[]').length
        })`
    )
);
assert(
    'Re-importing the same pack skips duplicates without changing stored quests',
    reimportReady &&
        /0 added/.test(packSummary2.text) &&
        /2 skipped \(duplicate\)/.test(packSummary2.text) &&
        /Skipped duplicates: Pack Lesson A, Pack Lesson B/.test(packSummary2.text) &&
        packSummary2.stored === 2,
    JSON.stringify(packSummary2).slice(0, 260)
);
if (packSummary2.text) {
    clickSelector('[data-action="import-pack-done"]');
    ab(['wait', 250]);
}
const badVersionReady = openImport();
if (badVersionReady) {
    setInputValue(
        'textarea[aria-label="Quest JSON"]',
        JSON.stringify({ ...classroomPack, version: 2 })
    );
    clickButton('Add to shelf');
    ab(['wait', 250]);
}
const badVersion = JSON.parse(
    evalJs(
        `JSON.stringify({
            error: document.querySelector('#import-title')?.closest('.modal')?.querySelector('[role="alert"]')?.textContent || '',
            summary: !!document.querySelector('[data-import-summary="true"]')
        })`
    )
);
assert(
    'Unsupported quest pack versions show a localized error and do not import',
    badVersionReady &&
        /version is not supported/i.test(badVersion.error) &&
        badVersion.summary === false,
    JSON.stringify(badVersion)
);
clickButton('Cancel');
ab(['wait', 250]);

clickButton('Settings');
waitForSelector('#export-quest-pack', 4000);
const settingsPackReady = waitForSelector('input[data-pack-quest="Pack Lesson A"]', 4000);
if (settingsPackReady) {
    evalJs(
        `(() => {
            const a = document.querySelector('input[data-pack-quest="Pack Lesson A"]');
            const b = document.querySelector('input[data-pack-quest="Pack Lesson B"]');
            if (a) a.click();
            if (b) b.click();
            return 'ok';
        })()`
    );
    ab(['wait', 200]);
    setInputValue('#quest-pack-name', 'Civics Unit Export');
    setInputValue('#quest-pack-description', 'For period 2');
    ab(['wait', 200]);
}
const packSelection = JSON.parse(
    evalJs(
        `JSON.stringify({
            selected: document.getElementById('quest-pack-selected')?.textContent || '',
            disabled: document.getElementById('export-quest-pack')?.disabled
        })`
    )
);
assert(
    'Settings lets facilitators select custom quests and name a pack for export',
    settingsPackReady && /2 selected/.test(packSelection.selected) && packSelection.disabled === false,
    JSON.stringify(packSelection)
);
noOverflow('Settings pack builder 1440');
evalJs(`(() => {
    window.__qcPackExports = [];
    window.__qcPackDownloads = [];
    window.__qcPackOriginalBlob = window.Blob;
    window.Blob = function (parts, options) {
        window.__qcPackExports.push({
            content: Array.isArray(parts) ? parts.map(String).join('') : String(parts || ''),
            type: (options && options.type) || ''
        });
        return new window.__qcPackOriginalBlob(parts, options);
    };
    window.Blob.prototype = window.__qcPackOriginalBlob.prototype;
    window.__qcPackOriginalAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        window.__qcPackDownloads.push(this.download || '');
    };
    return 'hooked';
})()`);
clickSelector('#export-quest-pack');
ab(['wait', 300]);
const packExport = JSON.parse(
    evalJs(
        `JSON.stringify({
            files: window.__qcPackDownloads,
            exports: window.__qcPackExports,
            toast: document.body.innerText.includes('Quest pack exported')
        })`
    )
);
evalJs(`(() => {
    window.Blob = window.__qcPackOriginalBlob;
    HTMLAnchorElement.prototype.click = window.__qcPackOriginalAnchorClick;
    return 'restored';
})()`);
let exportedPack = null;
try {
    exportedPack = JSON.parse(packExport.exports?.[0]?.content || '{}');
} catch {
    exportedPack = null;
}
assert(
    'Export downloads a versioned quest pack with metadata and selected quests',
    packExport.files?.includes('civics-unit-export.questpack.json') &&
        /application\/json/i.test(packExport.exports?.[0]?.type || '') &&
        packExport.toast &&
        exportedPack?.format === 'questcraft-quest-pack' &&
        exportedPack?.version === 1 &&
        exportedPack?.metadata?.name === 'Civics Unit Export' &&
        exportedPack?.metadata?.description === 'For period 2' &&
        exportedPack?.metadata?.language === 'en' &&
        exportedPack?.quests?.length === 2 &&
        exportedPack.quests[0].name.en === 'Pack Lesson A' &&
        exportedPack.quests[1].name.en === 'Pack Lesson B',
    JSON.stringify({ files: packExport.files, meta: exportedPack?.metadata, count: exportedPack?.quests?.length }).slice(0, 240)
);
// -- 7d. Local backup and restore --------------------------------------------
console.log('[7d] Local backup and restore (issue #118)');
const storedQuestsBeforeBackup = JSON.parse(
    evalJs(`localStorage.getItem('questcraft-custom-quests') || '[]'`)
);
evalJs(`sessionStorage.setItem('questcraft-session-api-key', 'qc-e2e-secret-not-exported')`);
evalJs(`(() => {
    window.__qcBackupExports = [];
    window.__qcBackupDownloads = [];
    window.__qcBackupOriginalBlob = window.Blob;
    window.Blob = function (parts, options) {
        window.__qcBackupExports.push({
            content: Array.isArray(parts) ? parts.map(String).join('') : String(parts || ''),
            type: (options && options.type) || ''
        });
        return new window.__qcBackupOriginalBlob(parts, options);
    };
    window.Blob.prototype = window.__qcBackupOriginalBlob.prototype;
    window.__qcBackupOriginalAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        window.__qcBackupDownloads.push(this.download || '');
    };
    return 'hooked';
})()`);
clickSelector('#export-backup-btn');
ab(['wait', 300]);
const backupExport = JSON.parse(
    evalJs(
        `JSON.stringify({
            files: window.__qcBackupDownloads,
            exports: window.__qcBackupExports,
            toast: document.body.innerText.includes('Backup downloaded'),
            secretStillInSession: sessionStorage.getItem('questcraft-session-api-key') === 'qc-e2e-secret-not-exported'
        })`
    )
);
evalJs(`(() => {
    window.Blob = window.__qcBackupOriginalBlob;
    HTMLAnchorElement.prototype.click = window.__qcBackupOriginalAnchorClick;
    sessionStorage.removeItem('questcraft-session-api-key');
    return 'restored';
})()`);
let exportedBackup = null;
try {
    exportedBackup = JSON.parse(backupExport.exports?.[0]?.content || '{}');
} catch {
    exportedBackup = null;
}
const exportedBackupRaw = backupExport.exports?.[0]?.content || '';
assert(
    'Export downloads a versioned JSON backup that excludes session keys and audit logs by default',
    backupExport.files?.[0]?.startsWith('questcraft-backup-') &&
        backupExport.files?.[0]?.endsWith('.json') &&
        /application\/json/i.test(backupExport.exports?.[0]?.type || '') &&
        backupExport.toast &&
        backupExport.secretStillInSession &&
        exportedBackup?.format === 'questcraft-backup' &&
        exportedBackup?.schemaVersion === 1 &&
        typeof exportedBackup?.exportedAt === 'string' &&
        Array.isArray(exportedBackup?.data?.customQuests) &&
        exportedBackup.data.customQuests.length === storedQuestsBeforeBackup.length &&
        exportedBackup?.data?.auditLogs === undefined &&
        !exportedBackupRaw.includes('qc-e2e-secret-not-exported') &&
        !exportedBackupRaw.includes('"apiKey"'),
    JSON.stringify({
        files: backupExport.files,
        toast: backupExport.toast,
        secretStillInSession: backupExport.secretStillInSession,
        format: exportedBackup?.format,
        version: exportedBackup?.schemaVersion,
        quests: exportedBackup?.data?.customQuests?.length
    }).slice(0, 300)
);

const setBackupFile = (content, filename = 'questcraft-backup.json') =>
    evalJs(
        `(() => {
            const input = document.getElementById('backup-file-input');
            if (!input) return 'missing';
            const file = new File([${JSON.stringify(content)}], ${JSON.stringify(filename)}, {
                type: 'application/json'
            });
            const dt = new DataTransfer();
            dt.items.add(file);
            try {
                input.files = dt.files;
            } catch {
                Object.defineProperty(input, 'files', { value: dt.files, configurable: true });
            }
            input.dispatchEvent(new Event('change', { bubbles: true }));
            return 'ok';
        })()`
    );

setBackupFile('{ this is not valid json');
const invalidBackup = JSON.parse(
    evalJs(
        `JSON.stringify({
            error: document.getElementById('backup-error')?.textContent || '',
            pending: !!document.getElementById('backup-restore-pending'),
            stored: (JSON.parse(localStorage.getItem('questcraft-custom-quests') || '[]')).length
        })`
    )
);
assert(
    'Invalid backup files show a clear error and do not change stored data',
    /not valid JSON/i.test(invalidBackup.error) &&
        invalidBackup.pending === false &&
        invalidBackup.stored === storedQuestsBeforeBackup.length,
    JSON.stringify(invalidBackup)
);

const backupFixture = {
    format: 'questcraft-backup',
    schemaVersion: 1,
    exportedAt: '2026-12-21T10:00:00.000Z',
    data: {
        customQuests: [packQuest('Pack Lesson A'), packQuest('Backup Lesson C')],
        stats: {
            totalInputTokens: 12,
            totalOutputTokens: 3,
            totalCost: 0.01,
            timePlayedInSeconds: 5
        }
    }
};
setBackupFile(JSON.stringify(backupFixture));
const backupPreviewReady = waitForSelector('#backup-restore-pending', 4000);
if (backupPreviewReady) {
    noOverflow('Settings backup restore 1440');
}
const backupPreview = JSON.parse(
    evalJs(
        `JSON.stringify({
            ready: document.querySelector('#backup-restore-ready')?.textContent || '',
            mergeChecked: document.getElementById('backup-mode-merge')?.checked === true,
            restoreDisabled: document.getElementById('restore-backup-btn')?.disabled === true
        })`
    )
);
assert(
    'Choosing a backup previews counts and defaults to merge mode',
    backupPreviewReady &&
        /Backup ready: 2 custom quests, 0 saved games, 0 finished games, 0 audit entries/.test(
            backupPreview.ready
        ) &&
        backupPreview.mergeChecked &&
        backupPreview.restoreDisabled === false,
    JSON.stringify(backupPreview)
);
clickSelector('#restore-backup-btn');
const mergeDialogReady = waitForSelector('[role="alertdialog"]', 3000);
if (mergeDialogReady) {
    clickSelector('[role="alertdialog"] .modal-actions .btn-primary');
}
ab(['wait', 500]);
const mergeRestore = JSON.parse(
    evalJs(
        `JSON.stringify({
            summary: document.getElementById('backup-restore-summary')?.innerText || '',
            toast: document.body.innerText.includes('Backup restored'),
            questNames: JSON.parse(localStorage.getItem('questcraft-custom-quests') || '[]').map((q) => q.name?.en || ''),
            tokens: JSON.parse(localStorage.getItem('questcraft-usage-stats') || '{}').totalInputTokens || 0
        })`
    )
);
assert(
    'Merge restore adds new records, skips duplicates, updates storage and reports a summary',
    mergeDialogReady &&
        /Restore complete/.test(mergeRestore.summary) &&
        /Restored 2 records, skipped 1\./.test(mergeRestore.summary) &&
        /Custom quests 1/.test(mergeRestore.summary) &&
        mergeRestore.toast &&
        mergeRestore.questNames.includes('Pack Lesson A') &&
        mergeRestore.questNames.includes('Pack Lesson B') &&
        mergeRestore.questNames.includes('Backup Lesson C') &&
        mergeRestore.tokens === 12,
    JSON.stringify({
        summary: mergeRestore.summary.slice(0, 180),
        toast: mergeRestore.toast,
        questNames: mergeRestore.questNames,
        tokens: mergeRestore.tokens
    }).slice(0, 320)
);

clickButton('Play');
waitForSelector('#questGrid', 4000);

// -- 7e. Offline PWA shell ---------------------------------------------------
console.log('[7e] Offline app shell');
evalJs(`(() => {
    window.__qcSwReady = false;
    window.__qcSwError = '';
    window.__qcCacheState = null;
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready.then((reg) => {
            window.__qcSwScope = reg.scope;
            window.__qcSwReady = true;
            (async () => {
                try {
                    const keys = await caches.keys();
                    const name = keys.find((key) => key.startsWith('questcraft-'));
                    if (!name) {
                        window.__qcCacheState = { error: 'no questcraft cache' };
                        return;
                    }
                    const cache = await caches.open(name);
                    const requests = await cache.keys();
                    const paths = requests.map((r) => new URL(r.url).pathname);
                    window.__qcCacheState = {
                        cacheName: name,
                        keys,
                        paths,
                        hasRoot: paths.includes('/'),
                        controller: !!navigator.serviceWorker.controller
                    };
                } catch (error) {
                    window.__qcCacheState = { error: String(error) };
                }
            })();
        }).catch((error) => {
            window.__qcSwError = String(error);
        });
    } else {
        window.__qcSwError = 'service worker unsupported';
    }
    return 'checking';
})()`);
let swReady = false;
const swStart = Date.now();
while (Date.now() - swStart < 20000) {
    if (evalJs('window.__qcSwReady === true') === 'true') {
        swReady = true;
        break;
    }
    ab(['wait', 200]);
}
let swCache = { error: 'not checked' };
const cacheStart = Date.now();
while (Date.now() - cacheStart < 10000) {
    const raw = evalJs('JSON.stringify(window.__qcCacheState || null)');
    swCache = JSON.parse(raw || 'null') || { error: 'pending' };
    if (swCache.cacheName) break;
    ab(['wait', 200]);
}
assert(
    'Production build registers a versioned service worker and precaches the app shell and assets',
    swReady &&
        swCache.cacheName &&
        /^questcraft-v1-/.test(swCache.cacheName) &&
        swCache.hasRoot &&
        swCache.paths.includes('/quests/aadhaar-quest.json') &&
        swCache.paths.includes('/locales/en.json') &&
        swCache.paths.includes('/docs/introduction.md') &&
        swCache.paths.includes('/prompts/chat-general.txt') &&
        swCache.paths.some((path) => /^\/assets\/.*\.js$/.test(path)) &&
        !swCache.paths.some((path) => path.startsWith('/api/')),
    JSON.stringify({ swReady, error: swCache.error, cache: swCache.cacheName, count: swCache.paths?.length }).slice(0, 240)
);
ab(['set', 'offline', 'on']);
ab(['wait', 300]);
ab(['reload']);
ab(['wait', 2200]);
const offlineHome = JSON.parse(
    evalJs(
        `JSON.stringify({
            online: navigator.onLine,
            hasGrid: !!document.querySelector('#questGrid'),
            cards: document.querySelectorAll('#questGrid .quest-card').length,
            banner: document.querySelector('.offline-banner')?.textContent || '',
            heading: document.querySelector('h1')?.textContent || '',
            hasApp: /Pick a quest/i.test(document.body.innerText)
        })`
    )
);
assert(
    'Offline reload serves the cached shelf and shows the offline banner',
    offlineHome.online === false &&
        offlineHome.hasApp &&
        offlineHome.hasGrid &&
        offlineHome.cards >= SHIPPED_QUESTS.length &&
        /offline/i.test(offlineHome.banner),
    JSON.stringify(offlineHome).slice(0, 260)
);
let offlineQuestStarted = false;
if (offlineHome.hasGrid) {
    clickSelector('button[data-quest="/quests/aadhaar-quest.json"]');
    const offlineSetup = waitForSelector('#startGameBtn', 5000);
    if (offlineSetup) {
        clickSelector('#startGameBtn');
        offlineQuestStarted = waitForSelector('.board', 6000);
    }
}
const offlineGame = JSON.parse(
    evalJs(
        `JSON.stringify({
            tiles: document.querySelectorAll('.board .tile').length,
            roll: !!document.querySelector('#rollBtn')
        })`
    )
);
assert(
    'A cached quest can be opened and started while offline',
    offlineQuestStarted && offlineGame.tiles > 0 && offlineGame.roll,
    JSON.stringify(offlineGame)
);
ab(['set', 'offline', 'off']);
ab(['wait', 300]);

// -- 8. Phone 390 flow + 360 overflow sweep ----------------------------------
console.log('[8] Phone 390px flow and 360px overflow');
ab(['set', 'viewport', '390', '844']);
ab(['wait', 400]);
reloadHomeClean();
noOverflow('Home 390');
const homeMobile = JSON.parse(
    evalJs(
        `JSON.stringify({
            brand: (() => { const r = document.querySelector('.brand')?.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height)] : null; })(),
            aiHeight: Math.round(document.querySelector('#aiToggle')?.getBoundingClientRect().height || 0),
            searchHeight: Math.round(document.querySelector('.search-box')?.getBoundingClientRect().height || 0),
            searchFont: parseFloat(getComputedStyle(document.querySelector('#questSearch')).fontSize)
        })`
    )
);
assert(
    'phone home top bar and search meet 44px touch and 16px input floors',
    homeMobile.brand &&
        homeMobile.brand[0] >= 44 &&
        homeMobile.brand[1] >= 44 &&
        homeMobile.aiHeight >= 44 &&
        homeMobile.searchHeight >= 44 &&
        homeMobile.searchFont >= 16,
    JSON.stringify(homeMobile)
);

const mobileCard = 'button[data-quest="/quests/aadhaar-quest.json"]';
clickSelector(mobileCard);
const mobileStart = waitForSelector('#startGameBtn', 5000);
noOverflow('Setup 390');
if (mobileStart) {
    const setupMobile = JSON.parse(
        evalJs(
            `JSON.stringify({
                seatFont: parseFloat(getComputedStyle(document.querySelector('.name-input')).fontSize),
                seatHeight: Math.round(document.querySelector('.name-input')?.getBoundingClientRect().height || 0),
                modeHeight: Math.round(document.querySelector('.segment')?.getBoundingClientRect().height || 0),
                startHeight: Math.round(document.querySelector('#startGameBtn')?.getBoundingClientRect().height || 0)
            })`
        )
    );
    assert(
        'phone setup inputs use 16px text and 44px controls',
        setupMobile.seatFont >= 16 &&
            setupMobile.seatHeight >= 44 &&
            setupMobile.modeHeight >= 44 &&
            setupMobile.startHeight >= 44,
        JSON.stringify(setupMobile)
    );

    clickSelector('#startGameBtn');
    const mobileGame = waitForSelector('.board', 6000);
    const mobileBoard = JSON.parse(
        evalJs(
            `JSON.stringify({ cls: document.querySelector('.board')?.className || '', tiles: document.querySelectorAll('.tile').length })`
        )
    );
    assert(
        'phone board falls back to stacked tiles',
        mobileGame && /board--stack/.test(mobileBoard.cls) && mobileBoard.tiles === 32,
        JSON.stringify(mobileBoard)
    );
    const gameMobile = JSON.parse(
        evalJs(
            `JSON.stringify({
                top: [...document.querySelectorAll('.topbar button')]
                    .filter((el) => el.offsetWidth > 0)
                    .map((el) => ({
                        label: el.getAttribute('aria-label') || el.textContent.trim(),
                        w: Math.round(el.getBoundingClientRect().width),
                        h: Math.round(el.getBoundingClientRect().height)
                    })),
                rollHeight: Math.round(document.querySelector('#rollBtn')?.getBoundingClientRect().height || 0)
            })`
        )
    );
    assert(
        'phone game top bar controls and Roll button meet the 44px touch floor',
        gameMobile.top.every((el) => el.w >= 44 && el.h >= 44) && gameMobile.rollHeight >= 44,
        JSON.stringify(gameMobile.top)
    );
    noOverflow('Game 390');

    // 1 + 1 = 2 lands on Chance, which resolves offline with no AI call.
    evalJs('Math.random = () => 0.05; "seeded"');
    ab(['click', '#rollBtn']);
    const outcomeReady = waitForSelector('[data-action="continue"]', 5000);
    assert('phone roll resolves the landed space', outcomeReady, 'outcome card did not appear');
    if (outcomeReady) {
        ab(['click', '[data-action="continue"]']);
        ab(['wait', 500]);
    }
    const mobileTurn = evalJs('document.querySelector(".subbar-turn")?.innerText || ""');
    assert('phone turn passes to the next player', /Player 2/.test(mobileTurn), mobileTurn);
    noOverflow('Game 390 after turn');
}

ab(['set', 'viewport', '360', '800']);
ab(['wait', 400]);
noOverflow('Game 360');

const endMobile = clickButton('End game');
if (endMobile === 'ok' && waitForSelector('[role="alertdialog"]', 2500)) {
    ab(['click', '.modal-actions .btn-danger']);
    ab(['wait', 500]);
}
noOverflow('Home 360');

clickButton('Create');
waitForSelector('#maker-title', 3000);
noOverflow('Maker 360');

clickButton('Learn');
waitForSelector('.doc-body h1', 4000);
noOverflow('Docs 360');

clickButton('Settings');
ab(['wait', 500]);
noOverflow('Settings 360');

ab(['set', 'viewport', '320', '640']);
ab(['wait', 400]);
noOverflow('Settings 320');
clickButton('Play');
ab(['wait', 500]);
noOverflow('Home 320');
clickSelector('button[data-quest="/quests/aadhaar-quest.json"]');
waitForSelector('#startGameBtn', 4000);
noOverflow('Setup 320');
clickSelector('#startGameBtn');
waitForSelector('.board', 6000);
noOverflow('Game 320');
const endAt320 = clickButton('End game');
if (endAt320 === 'ok' && waitForSelector('[role="alertdialog"]', 2500)) {
    ab(['click', '.modal-actions .btn-danger']);
    ab(['wait', 500]);
}
clickButton('Create');
waitForSelector('#maker-title', 3000);
noOverflow('Maker 320');
clickButton('Learn');
waitForSelector('.doc-body h1', 4000);
noOverflow('Docs 320');

// -- 9. Console error scan ----------------------------------------------------
console.log('[9] Console error scan');
const consoleOut = ab(['console']);
const errorLines = consoleOut
    .split('\n')
    .filter((line) => /\[error\]/i.test(line))
    .filter(
        (line) =>
            !/Community Gateway|API call failed|Failed to generate dynamic scenario|Initial AI connection test failed|Loading may be slow/i.test(
                line
            )
    );
assert(
    'no unexpected console errors during the run',
    errorLines.length === 0,
    `${errorLines.length} console error(s):\n      ${errorLines.slice(0, 5).join('\n      ')}`
);

let pageErrors = '';
try {
    pageErrors = ab(['errors']);
} catch {
    /* older agent-browser may lack errors subcommand */
}
const unexpectedPageErrors = pageErrors
    .split('\n')
    .filter(
        (line) =>
            line.trim() &&
            !/no page errors/i.test(line) &&
            /Error|TypeError|ReferenceError/i.test(line)
    );
assert(
    'no uncaught page errors during the run',
    unexpectedPageErrors.length === 0,
    unexpectedPageErrors.slice(0, 5).join('\n')
);

// ---------------------------------------------------------------------------
console.log(`\n${passed} passed, ${failed} failed`);
if (failures.length) {
    console.log('\nFailures:');
    for (const f of failures) console.log(`  - ${f.name}: ${f.detail}`);
    process.exit(1);
}
