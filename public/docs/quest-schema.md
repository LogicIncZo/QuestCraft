# QuestCraft JSON Schema Guide

Every game in QuestCraft is defined by a single `quest.json` file. This guide provides a detailed reference for all the objects and properties you can use to create your own custom quest.

## Table of Contents

1.  [Root Object: `QuestConfig`](#root-object-questconfig)
2.  [`LocalizedString` Object](#localizedstring-object)
3.  [`QuestMetadata` Object](#questmetadata-object)
4.  [`ResourceDefinition` Object](#resourcedefinition-object)
5.  [`Board` Object](#board-object)
6.  [`BoardLocation` Object](#boardlocation-object)
7.  [`ChanceCard` / `CommunityChestCard` Object](#chancecard--communitychestcard-object)
8.  [`FooterSection` Object](#footersection-object)
9.  [Pregenerated Scenarios](#pregenerated-scenarios)
10. [Helper Objects](#helper-objects)

---

## Root Object: `QuestConfig`

The root object contains the entire configuration for the quest.

| Property                | Type                   | Required | Description                                                                                                                                                           |
| ----------------------- | ---------------------- | :------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                  | `LocalizedString`      |   Yes    | The creative and thematic title of the quest.                                                                                                                         |
| `description`           | `LocalizedString`      |   Yes    | A short, one-sentence tagline describing the quest's theme.                                                                                                           |
| `positivity`            | `number`               |    No    | A value from 0.0 (dystopian) to 1.0 (optimistic). Affects AI generation tone. Defaults to `0.5`.                                                                      |
| `groundingInReality`    | `boolean`              |    No    | If `true`, the AI will use web search to generate dynamic scenarios based on real-world events. **Note: This requires selecting a search-enabled model in settings.** |
| `metadata`              | `QuestMetadata`        |    No    | Learning and shelf metadata: category, difficulty, tags, player counts, duration, learning objectives, and debrief prompts.                                          |
| `resources`             | `ResourceDefinition[]` |   Yes    | An array of 2-4 core resources players manage.                                                                                                                        |
| `playerColors`          | `string[]`             |   Yes    | An array of four Tailwind CSS text color classes for player tokens (e.g., `"text-red-600"`).                                                                          |
| `board`                 | `Board`                |   Yes    | The object defining the game board structure.                                                                                                                         |
| `chanceCards`           | `ChanceCard[]`         |   Yes    | An array of 'Chance' cards.                                                                                                                                           |
| `communityChestCards`   | `ChanceCard[]`         |    No    | An optional array of 'Community Chest' style cards.                                                                                                                   |
| `footerSections`        | `FooterSection[]`      |   Yes    | Content for informational modals (e.g., Rules, About).                                                                                                                |
| `pregeneratedScenarios` | `ScenariosByLocation`  |    No    | A dictionary of pre-written scenarios keyed by location name.                                                                                                         |

---

## `LocalizedString` Object

Many user-facing text fields in the schema use a `LocalizedString` object to support internationalization. This object contains key-value pairs where the key is a language code and the value is the translated string.

**Supported Language Codes:**

- `en`: English
- `es`: Spanish
- `hi`: Hindi
- `ta`: Tamil

**Example:**

```json
"name": {
  "en": "My Awesome Quest",
  "es": "Mi Búsqueda Impresionante",
  "hi": "मेरा बहुत बढ़िया खोज",
  "ta": "எனது அற்புதமான குவெஸ்ட்"
}
```

---

## `QuestMetadata` Object

Optional metadata used by the shelf filters, preflight checks, quest preview, and end-of-game debrief. Every text entry accepts a `LocalizedString` (or a plain string shorthand for English). Learning objectives and debrief prompts are validated on import: empty entries, unsupported language keys, and malformed values are dropped, and duplicates are removed. Missing lists default to empty, so older quests keep working without them.

| Property             | Type                 | Required | Description                                                                                          |
| -------------------- | -------------------- | :------: | ---------------------------------------------------------------------------------------------------- |
| `category`           | `LocalizedString`    |    No    | Thematic category shown on the shelf and in recap prompts.                                           |
| `difficulty`         | `string`             |    No    | One of `introductory`, `intermediate`, or `advanced`.                                                |
| `tags`               | `string[]`           |    No    | Short shelf filter tags. Blank and duplicate tags are removed.                                       |
| `minPlayers`         | `number`             |    No    | Minimum player count (1–8). Defaults to 2 when omitted.                                              |
| `maxPlayers`         | `number`             |    No    | Maximum player count (1–8). Defaults to 4 when omitted.                                              |
| `durationMinutes`    | `number`             |    No    | Estimated session length in minutes. Defaults to a 25–35 minute estimate in the preview.             |
| `learningObjectives` | `LocalizedString[]`  |    No    | What players should learn; shown in the quest About/preview view.                                    |
| `debriefPrompts`     | `LocalizedString[]`  |    No    | Quest-specific discussion prompts shown at game over, in About/preview, and in exported recaps.     |

**Example:**

```json
"metadata": {
  "category": { "en": "Civics · Trade-offs" },
  "difficulty": "intermediate",
  "tags": ["Civics", "Trade"],
  "minPlayers": 2,
  "maxPlayers": 4,
  "durationMinutes": 35,
  "learningObjectives": [
    { "en": "Explain how trade-offs affect public trust." },
    { "en": "Compare short-term gains with long-term costs." }
  ],
  "debriefPrompts": [
    { "en": "Which choice protected trust best, and why?" },
    { "en": "What would you do differently in the next round?" }
  ]
}
```

---

## `ResourceDefinition` Object

Defines a single resource that players track.

| Property       | Type              | Required | Description                                                                                       |
| -------------- | ----------------- | :------: | ------------------------------------------------------------------------------------------------- |
| `name`         | `LocalizedString` |   Yes    | Display name of the resource (e.g., "Money", "Credibility").                                      |
| `icon`         | `string`          |   Yes    | Must be one of: `'MoneyIcon'`, `'TimeIcon'`, or `'InfoIcon'`.                                     |
| `barColor`     | `string`          |   Yes    | A Tailwind CSS background color class (e.g., `"bg-green-500"`).                                   |
| `initialValue` | `number`          |   Yes    | The starting value for this resource for all players.                                             |
| `minimumValue` | `number`          |    No    | The value at which a player goes bankrupt if this resource drops to or below it. Defaults to `0`. |
| `maximumValue` | `number`          |    No    | The maximum possible value for this resource. If not set, there is no upper limit.                |

---

## `Board` Object

Defines the game board.

| Property       | Type              | Required | Description                                                                                                                       |
| -------------- | ----------------- | :------: | --------------------------------------------------------------------------------------------------------------------------------- |
| `jailPosition` | `number`          |   Yes    | The array index of the 'JAIL' space in the `locations` array.                                                                     |
| `locations`    | `BoardLocation[]` |   Yes    | An array of location objects. The total number of locations must be a multiple of 4 (e.g., 20, 24, 28) to ensure a square layout. |

---

## `BoardLocation` Object

Defines a single space on the board.

| Property      | Type              | Required | Description                                                                               |
| ------------- | ----------------- | :------: | ----------------------------------------------------------------------------------------- |
| `name`        | `LocalizedString` |   Yes    | The name of the space (e.g., "Local Market", "Server Outage").                            |
| `description` | `LocalizedString` |   Yes    | A short description used by the AI to generate relevant scenarios.                        |
| `type`        | `string`          |   Yes    | The type of space. See `BoardLocationType` values below.                                  |
| `color`       | `string`          |    No    | For `'PROPERTY'` spaces, a Tailwind CSS background color class (e.g., `"bg-yellow-600"`). |

### `BoardLocationType` Enum

- `START`
- `PROPERTY` (A space that can trigger a scenario)
- `CHANCE`
- `COMMUNITY_CHEST`
- `UTILITY` (Can also trigger a scenario)
- `TAX`
- `JAIL`
- `FREE_PARKING`
- `GO_TO_JAIL`

---

## `ChanceCard` / `CommunityChestCard` Object

Defines a card that gives a direct outcome.

| Property          | Type               | Required | Description                                                     |
| ----------------- | ------------------ | :------: | --------------------------------------------------------------- |
| `description`     | `LocalizedString`  |   Yes    | The text displayed on the card.                                 |
| `resourceChanges` | `ResourceChange[]` |   Yes    | An array of [`ResourceChange`](#resourcechange-object) objects. |

---

## `FooterSection` Object

Defines the content for buttons in the game's footer.

| Property  | Type              | Required | Description                                                                              |
| --------- | ----------------- | :------: | ---------------------------------------------------------------------------------------- |
| `title`   | `LocalizedString` |   Yes    | The text for the button (e.g., "Rules", "About").                                        |
| `content` | `LocalizedString` |   Yes    | The content to display in the modal. Can contain simple HTML like `<strong>` and `<ul>`. |

---

## Pregenerated Scenarios

The `pregeneratedScenarios` object is a dictionary where keys are the `name` of a `BoardLocation` (specifically, the English name) and values are an array of `ManagedScenario` objects. This allows you to write your own branching stories for specific board spaces.

### `ManagedScenario` Object

A scenario is a mini-story with a choice.

| Property      | Type               | Required | Description                                                            |
| ------------- | ------------------ | :------: | ---------------------------------------------------------------------- |
| `id`          | `string`           |   Yes    | A unique identifier for the scenario.                                  |
| `title`       | `LocalizedString`  |   Yes    | A short, catchy title for the scenario.                                |
| `description` | `LocalizedString`  |   Yes    | A paragraph describing the situation.                                  |
| `choices`     | `[Choice, Choice]` |   Yes    | An array containing exactly two `Choice` objects.                      |
| `sourceUrl`   | `string`           |    No    | A URL to a news article or source for "Grounded in Reality" scenarios. |
| `sourceTitle` | `LocalizedString`  |    No    | The title of the source article.                                       |
| `custom`      | `boolean`          |   Yes    | `false` for pre-generated, `true` for AI-generated.                    |
| `enabled`     | `boolean`          |   Yes    | Whether the scenario is active.                                        |

### `Choice` Object

| Property  | Type              | Required | Description                       |
| --------- | ----------------- | :------: | --------------------------------- |
| `text`    | `LocalizedString` |   Yes    | The text for the choice button.   |
| `outcome` | `ChoiceOutcome`   |   Yes    | The result of making this choice. |

### `ChoiceOutcome` Object

| Property          | Type               | Required | Description                                                                                                          |
| ----------------- | ------------------ | :------: | -------------------------------------------------------------------------------------------------------------------- |
| `explanation`     | `LocalizedString`  |   Yes    | Text explaining the outcome of the choice.                                                                           |
| `resourceChanges` | `ResourceChange[]` |   Yes    | An array of [`ResourceChange`](#resourcechange-object) objects defining the resource modifications for this outcome. |

---

## Helper Objects

### `ResourceChange` Object

Defines a change to a single player resource.

| Property                                                                            | Type     | Required | Description                                                                              |
| ----------------------------------------------------------------------------------- | -------- | :------: | ---------------------------------------------------------------------------------------- |
| `name`                                                                              | `string` |   Yes    | The **lowercase English** name of the resource to change. Must match a defined resource. |
| `value`                                                                             | `number` |   Yes    | The amount to change the resource by (can be negative).                                  |
| **Example:** `[{ "name": "money", "value": 20 }, { "name": "time", "value": -10 }]` |
