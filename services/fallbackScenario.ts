import type {
    BoardLocation,
    LocalizedString,
    ManagedScenario,
    Player,
    QuestConfig,
} from '../types';
import { getLocalizedString } from '../utils/localization';

/**
 * Deterministic, offline-safe scenario builder used when the AI provider
 * fails AND the quest ships no pre-generated scenarios for a location.
 * Keeps the current turn playable instead of deadlocking the game in an
 * error state (issue #78), and varies the dilemma by space and resources so
 * offline play does not repeat the same generic card (issue #15).
 *
 * Language coverage mirrors the app's supported language list; unknown
 * languages naturally fall back to 'en' via getLocalizedString.
 */

type LocTemplate = Record<string, (loc: string) => string>;
type DescTemplate = Record<string, (loc: string, player: string) => string>;
type ResourceTemplate = Record<string, (resource: string) => string>;
type TwoResourceTemplate = Record<string, (gain: string, loss: string) => string>;
type TextTemplate = Record<string, string>;

interface FallbackVariant {
    key: string;
    title: LocTemplate;
    description: DescTemplate;
    safeText: TextTemplate;
    riskyText: TextTemplate;
    safeExplanation: ResourceTemplate;
    riskyExplanation: TwoResourceTemplate;
    safeChange: { resource: 'gain' | 'loss'; value: number };
    riskyGain: number;
    riskyLoss: number;
    singleResourceNet: number;
}

const VARIANTS: FallbackVariant[] = [
    {
        key: 'detour',
        title: {
            en: (loc) => `Unexpected Detour at ${loc}`,
            es: (loc) => `Desvío inesperado en ${loc}`,
            hi: (loc) => `${loc} पर अनपेक्षित मोड़`,
            ta: (loc) => `${loc}இல் எதிர்பாராத திருப்பம்`,
        },
        description: {
            en: (loc, player) =>
                `A routine visit to ${loc} takes an unplanned turn. Weigh your options carefully, ${player}.`,
            es: (loc, player) =>
                `Una visita de rutina a ${loc} toma un giro inesperado. Sopesa tus opciones, ${player}.`,
            hi: (loc, player) =>
                `${loc} की एक साधारण यात्रा अनपेक्षित रूप से मुड़ जाती है। अपने विकल्पों पर विचार करें, ${player}.`,
            ta: (loc, player) =>
                `${loc}க்கான வழக்கமான வருகை எதிர்பாராத திருப்பத்தை எடுக்கிறது. உங்கள் விருப்பங்களை கவனமாக எடைபோடுங்கள், ${player}.`,
        },
        safeText: {
            en: 'Play it safe',
            es: 'Jugar seguro',
            hi: 'सुरक्षित रहें',
            ta: 'பாதுகாப்பாக விளையாடு',
        },
        riskyText: {
            en: 'Take the risk',
            es: 'Asumir el riesgo',
            hi: 'जोखिम उठाएँ',
            ta: 'இடரை ஏற்றுக்கொள்',
        },
        safeExplanation: {
            en: (r) => `You proceed cautiously. It costs you a little ${r}.`,
            es: (r) => `Procedes con cautela. Te cuesta un poco de ${r}.`,
            hi: (r) => `आप सावधानी से आगे बढ़ते हैं। इसमें थोड़ा ${r} खर्च होता है।`,
            ta: (r) => `நீங்கள் எச்சரிக்கையாக முன்னேறுகிறீர்கள். இதற்கு சற்று ${r} செலவாகும்.`,
        },
        riskyExplanation: {
            en: (g, l) => `You push your luck: a solid ${g} boost, but it drains ${l}.`,
            es: (g, l) => `Arriesgas: una buena mejora de ${g}, pero agota ${l}.`,
            hi: (g, l) => `आप जोखिम लेते हैं: ${g} में अच्छी वृद्धि, लेकिन ${l} खर्च होता है।`,
            ta: (g, l) => `நீங்கள் இடர் எடுக்கிறீர்கள்: ${g} நல்ல அதிகரிப்பு, ஆனால் ${l} குறைகிறது.`,
        },
        safeChange: { resource: 'gain', value: -5 },
        riskyGain: 12,
        riskyLoss: -8,
        singleResourceNet: 4,
    },
    {
        key: 'crossroads',
        title: {
            en: (loc) => `Crossroads at ${loc}`,
            es: (loc) => `Encrucijada en ${loc}`,
            hi: (loc) => `${loc} पर दो रास्ते`,
            ta: (loc) => `${loc}இல் சந்திப்பு`,
        },
        description: {
            en: (loc, player) =>
                `Two opportunities appear at ${loc}. One protects what you have; the other could change your fortunes, ${player}.`,
            es: (loc, player) =>
                `Dos oportunidades aparecen en ${loc}. Una protege lo que tienes; la otra podría cambiar tu suerte, ${player}.`,
            hi: (loc, player) =>
                `${loc} पर दो अवसर दिखते हैं। एक आपकी मौजूदा स्थिति बचाता है, दूसरा भाग्य बदल सकता है, ${player}.`,
            ta: (loc, player) =>
                `${loc}இல் இரண்டு வாய்ப்புகள் தோன்றுகின்றன. ஒன்று உங்களிடம் இருப்பதைப் பாதுகாக்கும்; மற்றொன்று உங்கள் அதிர்ஷ்டத்தை மாற்றலாம், ${player}.`,
        },
        safeText: {
            en: 'Hold your ground',
            es: 'Mantener la posición',
            hi: 'अपनी जगह बनाए रखें',
            ta: 'உங்கள் நிலையில் நில்லுங்கள்',
        },
        riskyText: {
            en: 'Seize the opening',
            es: 'Aprovechar la apertura',
            hi: 'अवसर का लाभ उठाएँ',
            ta: 'வாய்ப்பைப் பயன்படுத்துங்கள்',
        },
        safeExplanation: {
            en: (r) => `You steady yourself and spend a little ${r} to stay prepared.`,
            es: (r) => `Te mantienes firme y gastas un poco de ${r} para seguir preparado.`,
            hi: (r) => `आप संयम रखते हैं और तैयार रहने के लिए थोड़ा ${r} खर्च करते हैं।`,
            ta: (r) => `நீங்கள் அமைதியாக இருந்து தயாராக இருக்க சற்று ${r} செலவிடுகிறீர்கள்.`,
        },
        riskyExplanation: {
            en: (g, l) => `You seize the moment: ${g} rises, while ${l} takes a hit.`,
            es: (g, l) => `Aprovechas el momento: ${g} sube, mientras ${l} recibe un golpe.`,
            hi: (g, l) => `आप अवसर लपकते हैं: ${g} बढ़ता है, जबकि ${l} को नुकसान होता है।`,
            ta: (g, l) => `நீங்கள் தருணத்தைப் பயன்படுத்துகிறீர்கள்: ${g} உயர்கிறது, ஆனால் ${l} பாதிக்கப்படுகிறது.`,
        },
        safeChange: { resource: 'loss', value: -3 },
        riskyGain: 9,
        riskyLoss: -2,
        singleResourceNet: 5,
    },
    {
        key: 'challenge',
        title: {
            en: (loc) => `A Test at ${loc}`,
            es: (loc) => `Una prueba en ${loc}`,
            hi: (loc) => `${loc} पर एक परीक्षा`,
            ta: (loc) => `${loc}இல் ஒரு சோதனை`,
        },
        description: {
            en: (loc, player) =>
                `A small challenge awaits at ${loc}. How will you answer it, ${player}?`,
            es: (loc, player) =>
                `Un pequeño desafío te espera en ${loc}. ¿Cómo responderás, ${player}?`,
            hi: (loc, player) =>
                `${loc} पर एक छोटी चुनौती आपका इंतजार कर रही है। आप कैसे जवाब देंगे, ${player}?`,
            ta: (loc, player) =>
                `${loc}இல் ஒரு சிறிய சவால் உங்களுக்காகக் காத்திருக்கிறது. எப்படி பதிலளிப்பீர்கள், ${player}?`,
        },
        safeText: {
            en: 'Use the proven approach',
            es: 'Usar el método probado',
            hi: 'परीक्षित तरीका अपनाएँ',
            ta: 'நிரூபிக்கப்பட்ட வழியைப் பயன்படுத்துங்கள்',
        },
        riskyText: {
            en: 'Try the bold approach',
            es: 'Probar el enfoque audaz',
            hi: 'साहसिक तरीका आज़माएँ',
            ta: 'துணிச்சலான வழியை முயலுங்கள்',
        },
        safeExplanation: {
            en: (r) => `The familiar path works. You gain a little ${r}, but it takes effort.`,
            es: (r) => `El camino conocido funciona. Ganas un poco de ${r}, pero requiere esfuerzo.`,
            hi: (r) => `पुराना रास्ता काम करता है। आपको थोड़ा ${r} मिलता है, पर मेहनत लगती है।`,
            ta: (r) => `பழக்கமான வழி வேலை செய்கிறது. சிறிது ${r} கிடைக்கிறது, ஆனால் உழைப்பு தேவை.`,
        },
        riskyExplanation: {
            en: (g, l) => `The bold attempt pays off with ${g}, though it costs ${l}.`,
            es: (g, l) => `El intento audaz da sus frutos con ${g}, aunque cuesta ${l}.`,
            hi: (g, l) => `साहसिक प्रयास से ${g} मिलता है, हालांकि ${l} खर्च होता है।`,
            ta: (g, l) => `துணிச்சலான முயற்சி ${g} தருகிறது, ஆனால் ${l} செலவாகிறது.`,
        },
        safeChange: { resource: 'gain', value: -2 },
        riskyGain: 15,
        riskyLoss: -10,
        singleResourceNet: 5,
    },
    {
        key: 'windfall',
        title: {
            en: (loc) => `An Opening at ${loc}`,
            es: (loc) => `Una oportunidad en ${loc}`,
            hi: (loc) => `${loc} पर एक नया अवसर`,
            ta: (loc) => `${loc}இல் ஒரு வாய்ப்பு`,
        },
        description: {
            en: (loc, player) =>
                `Something has shifted in your favour at ${loc}. Decide how much to commit, ${player}.`,
            es: (loc, player) =>
                `Algo ha cambiado a tu favor en ${loc}. Decide cuánto comprometer, ${player}.`,
            hi: (loc, player) =>
                `${loc} पर परिस्थितियाँ आपके पक्ष में बदली हैं। तय करें कि कितना दांव लगाना है, ${player}.`,
            ta: (loc, player) =>
                `${loc}இல் சூழல் உங்களுக்குச் சாதகமாக மாறியுள்ளது. எவ்வளவு முன்னேறுவது என்று முடிவு செய்யுங்கள், ${player}.`,
        },
        safeText: {
            en: 'Take the steady gain',
            es: 'Tomar la ganancia segura',
            hi: 'स्थिर लाभ लें',
            ta: 'நிலையான லாபத்தை எடுங்கள்',
        },
        riskyText: {
            en: 'Go all in',
            es: 'Ir con todo',
            hi: 'पूरा दांव लगाएँ',
            ta: 'முழுமையாக முயலுங்கள்',
        },
        safeExplanation: {
            en: (r) => `You bank the reliable result, adding to your ${r} at a small cost elsewhere.`,
            es: (r) => `Aseguras el resultado fiable y sumas a tu ${r} con un pequeño coste en otro lugar.`,
            hi: (r) => `आप भरोसेमंद परिणाम लेते हैं और थोड़ी कीमत पर अपना ${r} बढ़ाते हैं।`,
            ta: (r) => `நீங்கள் நம்பகமான முடிவை எடுத்து சிறிய செலவில் உங்கள் ${r}வை அதிகரிக்கிறீர்கள்.`,
        },
        riskyExplanation: {
            en: (g, l) => `You commit fully: a big ${g} swing, offset by a drop in ${l}.`,
            es: (g, l) => `Te comprometes por completo: una gran subida de ${g}, compensada por una caída en ${l}.`,
            hi: (g, l) => `आप पूरी तरह मुकर जाते हैं: ${g} में बड़ी वृद्धि, लेकिन ${l} में गिरावट।`,
            ta: (g, l) => `நீங்கள் முழுமையாக முன்னேறுகிறீர்கள்: ${g} பெரிய உயர்வு, ஆனால் ${l} சரிவு.`,
        },
        safeChange: { resource: 'loss', value: -6 },
        riskyGain: 18,
        riskyLoss: -12,
        singleResourceNet: 6,
    },
];

const hashString = (value: string): number => {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) {
        hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
    }
    return hash;
};

const localize = (
    templates: Record<string, (...args: string[]) => string>,
    ...args: string[]
): LocalizedString =>
    Object.fromEntries(Object.entries(templates).map(([lang, fn]) => [lang, fn(...args)]));

export const buildFallbackScenario = (
    questConfig: QuestConfig,
    player: Player,
    location: BoardLocation
): ManagedScenario => {
    const locationName = getLocalizedString(location.name, 'en');
    const playerName = player.name || 'Player';

    const resourceNames = questConfig.resources
        .map((r) => getLocalizedString(r.name, 'en').toLowerCase())
        .filter(Boolean);
    const hash = hashString(
        `${locationName}|${location.type || ''}|${resourceNames.join(',')}`
    );
    const primaryIndex = resourceNames.length ? hash % resourceNames.length : 0;
    const gainResource = resourceNames[primaryIndex] ?? 'resources';
    const lossResource =
        resourceNames.length > 1
            ? resourceNames[(primaryIndex + 1) % resourceNames.length]
            : gainResource;
    const variant = VARIANTS[(hash + locationName.length) % VARIANTS.length];
    const safeResource =
        variant.safeChange.resource === 'gain' ? gainResource : lossResource;

    const riskyChanges =
        gainResource === lossResource
            ? [{ name: gainResource, value: variant.singleResourceNet }]
            : [
                  { name: gainResource, value: variant.riskyGain },
                  { name: lossResource, value: variant.riskyLoss },
              ];

    const slug = locationName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    return {
        id: `fallback-${variant.key}-${slug}`,
        title: localize(variant.title, locationName),
        description: localize(variant.description, locationName, playerName),
        choices: [
            {
                text: { ...variant.safeText },
                outcome: {
                    explanation: localize(variant.safeExplanation, safeResource),
                    resourceChanges: [
                        { name: safeResource, value: variant.safeChange.value },
                    ],
                },
            },
            {
                text: { ...variant.riskyText },
                outcome: {
                    explanation: localize(
                        variant.riskyExplanation,
                        gainResource,
                        lossResource
                    ),
                    resourceChanges: riskyChanges,
                },
            },
        ],
        sourceTitle: { en: 'Offline fallback scenario' },
        custom: false,
        enabled: true,
    };
};
