import type {
    BoardLocation,
    LanguageCode,
    LocalizedString,
    QuestConfig,
    ResourceDefinition,
} from '../types';
import { BoardLocationType } from '../types';
import { getLocalizedString } from './localization';
import { normalizeQuestConfig } from './questView';

export type QuestTemplateId = 'blank-12' | 'blank-20' | 'educational-starter';

export interface QuestTemplateDefinition {
    id: QuestTemplateId;
    nameKey: string;
    descriptionKey: string;
    spaces: number;
}

export const QUEST_TEMPLATES: QuestTemplateDefinition[] = [
    {
        id: 'blank-12',
        nameKey: 'makerTemplateBlank12Name',
        descriptionKey: 'makerTemplateBlank12Desc',
        spaces: 12,
    },
    {
        id: 'blank-20',
        nameKey: 'makerTemplateBlank20Name',
        descriptionKey: 'makerTemplateBlank20Desc',
        spaces: 20,
    },
    {
        id: 'educational-starter',
        nameKey: 'makerTemplateEducationalName',
        descriptionKey: 'makerTemplateEducationalDesc',
        spaces: 12,
    },
];

const DEED_CYCLE = [
    'bg-amber-600',
    'bg-rose-600',
    'bg-emerald-600',
    'bg-blue-500',
    'bg-purple-500',
];

const localized = (en: string, es: string, hi: string, ta: string): LocalizedString => ({
    en,
    es,
    hi,
    ta,
});

const DEFAULT_SPACE_NAMES: Record<string, LocalizedString> = {
    START: localized('Start', 'Inicio', 'शुरुआत', 'தொடக்கம்'),
    JAIL: localized('Jail', 'Cárcel', 'जेल', 'சிறை'),
    CHANCE: localized('Chance', 'Suerte', 'अवसर', 'வாய்ப்பு'),
    COMMUNITY_CHEST: localized('Community chest', 'Cofre comunitario', 'सामुदायिक संदूक', 'சமூகப் பெட்டகம்'),
    TAX: localized('Tax', 'Impuesto', 'कर', 'வரி'),
    FREE_PARKING: localized('Free parking', 'Parada libre', 'मुफ़्त ठहराव', 'இலவச நிறுத்தம்'),
    GO_TO_JAIL: localized('Go to jail', 'Ve a la cárcel', 'जेल जाओ', 'சிறைக்குச் செல்'),
    UTILITY: localized('Utility', 'Servicio', 'सुविधा', 'பயன்பாடு'),
};

const SPACE_NAME_FORMS: Record<
    LanguageCode,
    (index: number) => string
> = {
    en: (index) => `Space ${index}`,
    es: (index) => `Casilla ${index}`,
    hi: (index) => `खाना ${index}`,
    ta: (index) => `இடம் ${index}`,
};

const TEMPLATE_NAMES: Record<QuestTemplateId, Record<LanguageCode, string>> = {
    'blank-12': {
        en: 'Blank 12-space board',
        es: 'Tablero en blanco de 12 casillas',
        hi: 'खाली 12-खाने वाला बोर्ड',
        ta: 'காலியான 12-இடப் பலகை',
    },
    'blank-20': {
        en: 'Blank 20-space board',
        es: 'Tablero en blanco de 20 casillas',
        hi: 'खाली 20-खाने वाला बोर्ड',
        ta: 'காலியான 20-இடப் பலகை',
    },
    'educational-starter': {
        en: 'Classroom starter',
        es: 'Inicio de aula',
        hi: 'कक्षा शुरुआत',
        ta: 'வகுப்பறை தொடக்கம்',
    },
};

const TEMPLATE_DESCRIPTIONS: Record<QuestTemplateId, Record<LanguageCode, string>> = {
    'blank-12': {
        en: 'A compact quick-play board with standard spaces, ready to edit.',
        es: 'Un tablero compacto de juego rápido con casillas estándar, listo para editar.',
        hi: 'मानक खानों वाला छोटा, तेज़ खेलने योग्य बोर्ड, संपादन के लिए तैयार।',
        ta: 'நிலையான இடங்களுடன் விரைவாக விளையாடக்கூடிய சிறிய பலகை, திருத்தத் தயார்.',
    },
    'blank-20': {
        en: 'A full ring board for longer classroom sessions, ready to edit.',
        es: 'Un tablero circular completo para sesiones más largas, listo para editar.',
        hi: 'लंबे कक्षा सत्रों के लिए पूरा रिंग बोर्ड, संपादन के लिए तैयार।',
        ta: 'நீண்ட வகுப்பறை அமர்வுகளுக்கான முழு வளையப் பலகை, திருத்தத் தயார்.',
    },
    'educational-starter': {
        en: 'A 12-space learning quest with sample decks and discussion prompts.',
        es: 'Una misión de aprendizaje de 12 casillas con mazos de ejemplo y preguntas de conversación.',
        hi: 'नमूना डेक और चर्चा संकेतों वाली 12-खानों की सीखने की क्वेस्ट।',
        ta: 'மாதிரி அட்டைகள் மற்றும் கலந்துரையாடல் கேள்விகளுடன் 12-இடக் கற்றல் குவெஸ்ட்.',
    },
};

const BOARD_SHAPES: Record<string, BoardLocationType[]> = {
    'blank-12': [
        BoardLocationType.START,
        BoardLocationType.PROPERTY,
        BoardLocationType.CHANCE,
        BoardLocationType.PROPERTY,
        BoardLocationType.TAX,
        BoardLocationType.PROPERTY,
        BoardLocationType.JAIL,
        BoardLocationType.PROPERTY,
        BoardLocationType.COMMUNITY_CHEST,
        BoardLocationType.PROPERTY,
        BoardLocationType.FREE_PARKING,
        BoardLocationType.PROPERTY,
    ],
    'blank-20': [
        BoardLocationType.START,
        BoardLocationType.PROPERTY,
        BoardLocationType.CHANCE,
        BoardLocationType.PROPERTY,
        BoardLocationType.TAX,
        BoardLocationType.PROPERTY,
        BoardLocationType.JAIL,
        BoardLocationType.PROPERTY,
        BoardLocationType.COMMUNITY_CHEST,
        BoardLocationType.PROPERTY,
        BoardLocationType.FREE_PARKING,
        BoardLocationType.PROPERTY,
        BoardLocationType.CHANCE,
        BoardLocationType.PROPERTY,
        BoardLocationType.UTILITY,
        BoardLocationType.PROPERTY,
        BoardLocationType.COMMUNITY_CHEST,
        BoardLocationType.PROPERTY,
        BoardLocationType.TAX,
        BoardLocationType.PROPERTY,
    ],
};

const EDUCATIONAL_SPACES: {
    type: BoardLocationType;
    name: LocalizedString;
    description: LocalizedString;
}[] = [
    {
        type: BoardLocationType.START,
        name: localized('Start', 'Inicio', 'शुरुआत', 'தொடக்கம்'),
        description: localized(
            'Collect your learning tokens as you pass.',
            'Recoge tus fichas de aprendizaje al pasar.',
            'गुज़रते समय अपने सीखने के टोकन लें।',
            'கடக்கும்போது உங்கள் கற்றல் டோக்கன்களை சேகரியுங்கள்.'
        ),
    },
    {
        type: BoardLocationType.PROPERTY,
        name: localized('Library', 'Biblioteca', 'पुस्तकालय', 'நூலகம்'),
        description: localized(
            'Find a source and note one useful fact.',
            'Encuentra una fuente y anota un dato útil.',
            'एक स्रोत खोजें और एक उपयोगी तथ्य लिखें।',
            'ஒரு ஆதாரத்தைக் கண்டறிந்து பயனுள்ள தகவலைக் குறிப்பிடுங்கள்.'
        ),
    },
    {
        type: BoardLocationType.CHANCE,
        name: localized('Quiz Time', 'Hora del reto', 'प्रश्न समय', 'வினா நேரம்'),
        description: localized(
            'Answer a quick question to earn Knowledge.',
            'Responde una pregunta rápida para ganar Conocimiento.',
            'ज्ञान कमाने के लिए एक त्वरित प्रश्न का उत्तर दें।',
            'அறிவைப் பெற ஒரு விரைவு வினாவுக்கு பதிலளிக்கவும்.'
        ),
    },
    {
        type: BoardLocationType.PROPERTY,
        name: localized('Study Group', 'Grupo de estudio', 'अध्ययन समूह', 'படிப்புக் குழு'),
        description: localized(
            'Share a tip with the table.',
            'Comparte un consejo con la mesa.',
            'मेज़ के साथ एक सुझाव साझा करें।',
            'மேசையுடன் ஒரு குறிப்பைப் பகிரவும்.'
        ),
    },
    {
        type: BoardLocationType.TAX,
        name: localized('Distraction', 'Distracción', 'ध्यान भटकाव', 'கவனச்சிதறல்'),
        description: localized(
            'Lose a little Focus when time slips away.',
            'Pierde un poco de Concentración cuando se escapa el tiempo.',
            'समय निकलते ही थोड़ा ध्यान खोएँ।',
            'நேரம் செல்லும்போது சிறிது கவனத்தை இழக்கவும்.'
        ),
    },
    {
        type: BoardLocationType.PROPERTY,
        name: localized('Science Lab', 'Laboratorio', 'विज्ञान प्रयोगशाला', 'அறிவியல் ஆய்வகம்'),
        description: localized(
            'Test an idea with a partner.',
            'Prueba una idea con un compañero.',
            'साथी के साथ एक विचार आज़माएँ।',
            'ஒரு கூட்டாளருடன் ஒரு யோசனையைச் சோதிக்கவும்.'
        ),
    },
    {
        type: BoardLocationType.JAIL,
        name: localized('Reflection Corner', 'Rincón de reflexión', 'चिंतन कोना', 'சிந்தனை மூளை'),
        description: localized(
            'Pause and explain what you learned so far.',
            'Haz una pausa y explica lo que has aprendido.',
            'रुकें और अब तक जो सीखा उसे समझाएँ।',
            'நிறுத்தி இதுவரை கற்றதை விளக்குங்கள்.'
        ),
    },
    {
        type: BoardLocationType.PROPERTY,
        name: localized('Peer Review', 'Revisión entre pares', 'साथी समीक्षा', 'சக மதிப்பாய்வு'),
        description: localized(
            'Give helpful feedback to another player.',
            'Da comentarios útiles a otro jugador.',
            'दूसरे खिलाड़ी को उपयोगी प्रतिक्रिया दें।',
            'மற்றொரு வீரருக்கு உதவும் கருத்தைச் சொல்லுங்கள்.'
        ),
    },
    {
        type: BoardLocationType.COMMUNITY_CHEST,
        name: localized('Community Chest', 'Cofre comunitario', 'सामुदायिक संदूक', 'சமூகப் பெட்டகம்'),
        description: localized(
            'Draw a shared classroom event.',
            'Roba un evento compartido del aula.',
            'कक्षा की साझा घटना खींचें।',
            'வகுப்பின் பகிர்ந்த நிகழ்வை எடுங்கள்.'
        ),
    },
    {
        type: BoardLocationType.PROPERTY,
        name: localized('Project Studio', 'Estudio de proyectos', 'परियोजना स्टूडियो', 'திட்டப் பணியகம்'),
        description: localized(
            'Plan one small step for a team project.',
            'Planifica un pequeño paso para un proyecto en equipo.',
            'टीम परियोजना के लिए एक छोटा कदम तय करें।',
            'குழு திட்டத்திற்கான ஒரு சிறிய படியைத் திட்டமிடுங்கள்.'
        ),
    },
    {
        type: BoardLocationType.FREE_PARKING,
        name: localized('Break Time', 'Hora de descanso', 'विश्राम समय', 'ஓய்வு நேரம்'),
        description: localized(
            'Take a breath and reset.',
            'Respira y vuelve a empezar.',
            'गहरी साँस लें और नए सिरे से शुरू करें।',
            'மூச்சு விட்டு மீண்டும் தொடங்குங்கள்.'
        ),
    },
    {
        type: BoardLocationType.PROPERTY,
        name: localized('Book Fair', 'Feria del libro', 'पुस्तक मेला', 'புத்தகக் கண்காட்சி'),
        description: localized(
            'Trade a fact for a new idea.',
            'Intercambia un dato por una idea nueva.',
            'एक नए विचार के लिए तथ्य का आदान-प्रदान करें।',
            'புதிய யோசனைக்காக ஒரு தகவலைப் பரிமாறவும்.'
        ),
    },
];

const makeDeedColor = (index: number) => DEED_CYCLE[index % DEED_CYCLE.length];

const blankQuest = (count: 12 | 20, language: LanguageCode): QuestConfig => {
    const id = count === 12 ? 'blank-12' : 'blank-20';
    const types = BOARD_SHAPES[id];
    const typeSeen: Record<string, number> = {};
    const locations = types.map((type, index) => {
        const occurrence = (typeSeen[type] = (typeSeen[type] || 0) + 1);
        const totalForType = types.filter((entry) => entry === type).length;
        let base =
            DEFAULT_SPACE_NAMES[type] ||
            localized(`Space ${index}`, `Casilla ${index}`, `खाना ${index}`, `இடம் ${index}`);
        if (type !== BoardLocationType.PROPERTY && totalForType > 1) {
            base = Object.fromEntries(
                Object.entries(base).map(([lang, value]) => [lang, `${value} ${occurrence}`])
            ) as LocalizedString;
        }
        const name =
            type === BoardLocationType.PROPERTY
                ? {
                      ...base,
                      [language]: SPACE_NAME_FORMS[language](index),
                  }
                : base;
        const location: BoardLocation = {
            name,
            description: localized(
                type === BoardLocationType.PROPERTY ? 'A space ready for your topic.' : '',
                type === BoardLocationType.PROPERTY ? 'Una casilla lista para tu tema.' : '',
                type === BoardLocationType.PROPERTY ? 'आपके विषय के लिए तैयार खाना।' : '',
                type === BoardLocationType.PROPERTY ? 'உங்கள் தலைப்பிற்குத் தயாரான இடம்.' : ''
            ),
            type,
        };
        if (
            type === BoardLocationType.PROPERTY ||
            type === BoardLocationType.UTILITY
        ) {
            location.color = makeDeedColor(index);
        }
        return location;
    });
    const resources: ResourceDefinition[] = [
        {
            name: localized('Money', 'Dinero', 'पैसा', 'பணம்'),
            icon: 'MoneyIcon',
            barColor: 'bg-amber-600',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 300,
        },
        {
            name: localized('Knowledge', 'Conocimiento', 'ज्ञान', 'அறிவு'),
            icon: 'InfoIcon',
            barColor: 'bg-purple-500',
            initialValue: 50,
            minimumValue: 0,
            maximumValue: 200,
        },
    ];
    return normalizeQuestConfig({
        name: { ...TEMPLATE_NAMES[id] },
        description: { ...TEMPLATE_DESCRIPTIONS[id] },
        supportedLanguages: ['en'],
        metadata: {
            difficulty: 'introductory',
            tags: [count === 12 ? 'Quick play' : 'Longer session', 'Template'],
            minPlayers: 2,
            maxPlayers: 4,
            durationMinutes: count === 12 ? 20 : 35,
        },
        resources,
        board: {
            jailPosition: types.indexOf(BoardLocationType.JAIL),
            locations,
        },
        chanceCards: [
            {
                description: localized(
                    'A quick win. Gain 10 Knowledge.',
                    'Un logro rápido. Gana 10 de Conocimiento.',
                    'एक त्वरित जीत। 10 ज्ञान पाएँ।',
                    'ஒரு விரைவு வெற்றி. 10 அறிவு பெறுங்கள்.'
                ),
                resourceChanges: [{ name: 'knowledge', value: 10 }],
            },
        ],
        communityChestCards: [
            {
                description: localized(
                    'The table shares a useful tip. Gain 10 Money.',
                    'La mesa comparte un consejo útil. Gana 10 de Dinero.',
                    'मेज़ एक उपयोगी सुझाव साझा करती है। 10 पैसा पाएँ।',
                    'மேசை ஒரு பயனுள்ள குறிப்பைப் பகிர்கிறது. 10 பணம் பெறுங்கள்.'
                ),
                resourceChanges: [{ name: 'money', value: 10 }],
            },
        ],
        footerSections: [
            {
                title: localized('Rules', 'Reglas', 'नियम', 'விதிகள்'),
                content: localized(
                    'Roll two dice, move clockwise and resolve the space you land on. Keep both resources above zero.',
                    'Tira dos dados, avanza en sentido horario y resuelve la casilla donde caigas. Mantén ambos recursos por encima de cero.',
                    'दो पासे फेंकें, दक्षिणावर्त चलें और जिस खाने पर उतरें उसे हल करें। दोनों संसाधन शून्य से ऊपर रखें।',
                    'இரண்டு பகடைகளை உருட்டி, கடிகார திசையில் நகர்ந்து, விழும் இடத்தைத் தீர்க்கவும். இரு வளங்களையும் பூஜ்ஜியத்திற்கு மேல் வையுங்கள்.'
                ),
            },
        ],
    });
};

const educationalStarterQuest = (): QuestConfig => {
    const locations: BoardLocation[] = EDUCATIONAL_SPACES.map((space, index) => {
        const location: BoardLocation = {
            name: space.name,
            description: space.description,
            type: space.type,
        };
        if (
            space.type === BoardLocationType.PROPERTY ||
            space.type === BoardLocationType.UTILITY
        ) {
            location.color = makeDeedColor(index);
        }
        return location;
    });
    const resources: ResourceDefinition[] = [
        {
            name: localized('Knowledge', 'Conocimiento', 'ज्ञान', 'அறிவு'),
            icon: 'InfoIcon',
            barColor: 'bg-purple-500',
            initialValue: 100,
            minimumValue: 0,
            maximumValue: 250,
        },
        {
            name: localized('Focus', 'Concentración', 'ध्यान', 'கவனம்'),
            icon: 'TimeIcon',
            barColor: 'bg-blue-500',
            initialValue: 60,
            minimumValue: 0,
            maximumValue: 150,
        },
    ];
    return normalizeQuestConfig({
        name: { ...TEMPLATE_NAMES['educational-starter'] },
        description: { ...TEMPLATE_DESCRIPTIONS['educational-starter'] },
        supportedLanguages: ['en'],
        metadata: {
            difficulty: 'introductory',
            tags: ['Classroom', 'Learning', '12 spaces'],
            minPlayers: 2,
            maxPlayers: 6,
            durationMinutes: 25,
        },
        resources,
        board: {
            jailPosition: locations.findIndex(
                (location) => location.type === BoardLocationType.JAIL
            ),
            locations,
        },
        chanceCards: [
            {
                description: localized(
                    'You found a great study guide. Gain 15 Knowledge.',
                    'Encontraste una buena guía de estudio. Gana 15 de Conocimiento.',
                    'आपको एक अच्छी अध्ययन मार्गदर्शिका मिली। 15 ज्ञान पाएँ।',
                    'சிறந்த படிப்பு வழிகாட்டி கிடைத்தது. 15 அறிவு பெறுங்கள்.'
                ),
                resourceChanges: [{ name: 'knowledge', value: 15 }],
            },
            {
                description: localized(
                    'A noisy room makes it hard to concentrate. Lose 10 Focus.',
                    'Una sala ruidosa dificulta la concentración. Pierde 10 de Concentración.',
                    'शोरगुल वाले कमरे में ध्यान लगाना कठिन है। 10 ध्यान खोएँ।',
                    'சத்தமான அறையில் கவனம் செலுத்துவது கடினம். 10 கவனம் இழக்கவும்.'
                ),
                resourceChanges: [{ name: 'focus', value: -10 }],
            },
        ],
        communityChestCards: [
            {
                description: localized(
                    'A classmate shares notes. Gain 10 Focus.',
                    'Un compañero comparte apuntes. Gana 10 de Concentración.',
                    'सहपाठी नोट्स साझा करता है। 10 ध्यान पाएँ।',
                    'வகுப்புத் தோழர் குறிப்புகளைப் பகிர்கிறார். 10 கவனம் பெறுங்கள்.'
                ),
                resourceChanges: [{ name: 'focus', value: 10 }],
            },
        ],
        footerSections: [
            {
                title: localized('Rules', 'Reglas', 'नियम', 'விதிகள்'),
                content: localized(
                    'Roll two dice and resolve the space you land on. Read each scenario aloud and discuss the choice together before voting.',
                    'Tira dos dados y resuelve la casilla donde caigas. Lee cada escenario en voz alta y comenten la opción juntos antes de votar.',
                    'दो पासे फेंकें और जिस खाने पर उतरें उसे हल करें। हर परिदृश्य ज़ोर से पढ़ें और वोट से पहले विकल्प पर साथ चर्चा करें।',
                    'இரண்டு பகடைகளை உருட்டி விழும் இடத்தைத் தீர்க்கவும். ஒவ்வொரு சூழ்நிலையையும் சத்தமாகப் படித்து, வாக்களிப்பதற்கு முன் தேர்வைப் பற்றி கலந்துரையாடுங்கள்.'
                ),
            },
            {
                title: localized('About', 'Acerca de', 'परिचय', 'பற்றி'),
                content: localized(
                    'A short classroom quest for practising discussion, evidence and collaborative decisions.',
                    'Una misión breve de aula para practicar la conversación, la evidencia y las decisiones colaborativas.',
                    'चर्चा, प्रमाण और सहयोगी निर्णयों का अभ्यास करने वाली छोटी कक्षा क्वेस्ट।',
                    'கலந்துரையாடல், ஆதாரம் மற்றும் கூட்டு முடிவெடுத்தலைப் பயிற்சி செய்யும் சிறிய வகுப்பறை குவெஸ்ட்.'
                ),
            },
        ],
    });
};

export const createQuestFromTemplate = (
    templateId: QuestTemplateId,
    language: LanguageCode = 'en'
): QuestConfig => {
    if (templateId === 'educational-starter') return educationalStarterQuest();
    if (templateId === 'blank-20') return blankQuest(20, language);
    return blankQuest(12, language);
};

export const REMIX_SUFFIXES: Record<LanguageCode, string> = {
    en: ' (remix)',
    es: ' (remezcla)',
    hi: ' (रिमिक्स)',
    ta: ' (ரீமிக்ஸ்)',
};

const remixSuffixFor = (language: string): string =>
    REMIX_SUFFIXES[language as LanguageCode] || REMIX_SUFFIXES.en;

/**
 * Deep-copies a quest and appends a localized remix suffix to every available
 * localized name. The source config and its nested values are never mutated.
 */
export const remixQuestConfig = (
    source: QuestConfig,
    language: LanguageCode = 'en'
): QuestConfig => {
    const copy = JSON.parse(JSON.stringify(source)) as QuestConfig;
    const sourceName = source.name || {};
    const nextName: LocalizedString = {};
    for (const [lang, value] of Object.entries(sourceName)) {
        if (typeof value !== 'string' || !value.trim()) continue;
        nextName[lang] = `${value.trim()}${remixSuffixFor(lang)}`;
    }
    const fallback = getLocalizedString(sourceName, language) || 'Quest';
    if (!nextName[language]) {
        nextName[language] = `${fallback}${remixSuffixFor(language)}`;
    }
    if (!nextName.en) {
        nextName.en = `${getLocalizedString(sourceName, 'en') || fallback}${remixSuffixFor('en')}`;
    }
    copy.name = nextName;
    return copy;
};
