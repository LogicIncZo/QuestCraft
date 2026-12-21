# Guía del esquema JSON de QuestCraft

Cada juego de QuestCraft se define mediante un único archivo `quest.json`. Esta guía ofrece una referencia detallada de todos los objetos y propiedades que puedes usar para crear tu propia misión.

## Índice

1.  [Objeto raíz: `QuestConfig`](#root-object-questconfig)
2.  [Objeto `LocalizedString`](#localizedstring-object)
3.  [Objeto `QuestMetadata`](#questmetadata-object)
4.  [Objeto `ResourceDefinition`](#resourcedefinition-object)
5.  [Objeto `Board`](#board-object)
6.  [Objeto `BoardLocation`](#boardlocation-object)
7.  [Objeto `ChanceCard` / `CommunityChestCard`](#chancecard--communitychestcard-object)
8.  [Objeto `FooterSection`](#footersection-object)
9.  [Escenarios pregenerados](#pregenerated-scenarios)
10. [Objetos auxiliares](#helper-objects)

---

## Objeto raíz: `QuestConfig`

El objeto raíz contiene toda la configuración de la misión.

| Propiedad               | Tipo                   | Obligatorio | Descripción                                                                                                                                                 |
| ----------------------- | ---------------------- | :---------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                  | `LocalizedString`      |     Sí      | El título creativo y temático de la misión.                                                                                                                 |
| `description`           | `LocalizedString`      |     Sí      | Una frase breve que describe el tema de la misión.                                                                                                          |
| `positivity`            | `number`               |     No      | Valor de 0.0 (distópico) a 1.0 (optimista). Afecta el tono de la IA. Por defecto `0.5`.                                                                     |
| `groundingInReality`    | `boolean`              |     No      | Si es `true`, la IA usa búsqueda web para generar escenarios dinámicos basados en eventos reales. **Nota: requiere elegir un modelo con búsqueda en ajustes.** |
| `metadata`              | `QuestMetadata`        |     No      | Metadatos de aprendizaje y estantería: categoría, dificultad, etiquetas, jugadores, duración, objetivos de aprendizaje y preguntas de cierre.               |
| `resources`             | `ResourceDefinition[]` |     Sí      | Matriz de 2 a 4 recursos principales que gestionan los jugadores.                                                                                           |
| `playerColors`          | `string[]`             |     Sí      | Matriz de cuatro clases de color de texto de Tailwind para las fichas (por ejemplo, `"text-red-600"`).                                                      |
| `board`                 | `Board`                |     Sí      | Objeto que define la estructura del tablero.                                                                                                                |
| `chanceCards`           | `ChanceCard[]`         |     Sí      | Matriz de tarjetas de 'Oportunidad'.                                                                                                                        |
| `communityChestCards`   | `ChanceCard[]`         |     No      | Matriz opcional de tarjetas estilo 'Arca comunitario'.                                                                                                      |
| `footerSections`        | `FooterSection[]`      |     Sí      | Contenido de ventanas informativas (por ejemplo, Reglas, Acerca de).                                                                                        |
| `pregeneratedScenarios` | `ScenariosByLocation`  |     No      | Diccionario de escenarios preescritos indexado por nombre de casilla.                                                                                       |

---

## Objeto `LocalizedString`

Muchos campos de texto visibles usan un objeto `LocalizedString` para admitir varios idiomas. Contiene pares clave-valor donde la clave es el código de idioma y el valor es el texto traducido.

**Códigos de idioma admitidos:**

- `en`: inglés
- `es`: español
- `hi`: hindi
- `ta`: tamil

**Ejemplo:**

```json
"name": {
  "en": "My Awesome Quest",
  "es": "Mi Búsqueda Impresionante",
  "hi": "मेरा बहुत बढ़िया खोज",
  "ta": "எனது அற்புதமான குவெஸ்ட்"
}
```

---

## Objeto `QuestMetadata`

Metadatos opcionales usados por los filtros de la estantería, las comprobaciones previas, la vista previa y el cierre de partida. Cada texto acepta un `LocalizedString` (o una cadena simple para inglés). Los objetivos de aprendizaje y las preguntas de cierre se validan al importar: las entradas vacías, los idiomas no admitidos y los valores mal formados se descartan, y se eliminan los duplicados. Las listas ausentes quedan vacías, así que las misiones antiguas siguen funcionando.

| Propiedad            | Tipo                | Obligatorio | Descripción                                                                                   |
| -------------------- | ------------------- | :---------: | --------------------------------------------------------------------------------------------- |
| `category`           | `LocalizedString`   |     No      | Categoría temática mostrada en la estantería y en las preguntas de cierre.                    |
| `difficulty`         | `string`            |     No      | Una de `introductory`, `intermediate` o `advanced`.                                           |
| `tags`               | `string[]`          |     No      | Etiquetas breves para filtrar. Se eliminan vacías y duplicadas.                               |
| `minPlayers`         | `number`            |     No      | Número mínimo de jugadores (1–8). Por defecto 2.                                              |
| `maxPlayers`         | `number`            |     No      | Número máximo de jugadores (1–8). Por defecto 4.                                              |
| `durationMinutes`    | `number`            |     No      | Duración estimada de la sesión en minutos. Por defecto 25–35 min en la vista previa.          |
| `learningObjectives` | `LocalizedString[]` |     No      | Qué deben aprender los jugadores; se muestra en Acerca de y en la vista previa.               |
| `debriefPrompts`     | `LocalizedString[]` |     No      | Preguntas de debate propias de la misión, mostradas al finalizar y en los resúmenes exportados. |

**Ejemplo:**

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

## Objeto `ResourceDefinition`

Define un recurso que los jugadores gestionan.

| Propiedad      | Tipo              | Obligatorio | Descripción                                                                                          |
| -------------- | ----------------- | :---------: | ---------------------------------------------------------------------------------------------------- |
| `name`         | `LocalizedString` |     Sí      | Nombre visible del recurso (por ejemplo, "Dinero", "Credibilidad").                                  |
| `icon`         | `string`          |     Sí      | Debe ser `'MoneyIcon'`, `'TimeIcon'` o `'InfoIcon'`.                                                  |
| `barColor`     | `string`          |     Sí      | Clase de color de fondo de Tailwind (por ejemplo, `"bg-green-500"`).                                  |
| `initialValue` | `number`          |     Sí      | Valor inicial del recurso para todos los jugadores.                                                  |
| `minimumValue` | `number`          |     No      | Valor en el que un jugador quiebra si el recurso baja a ese nivel o menos. Por defecto `0`.          |
| `maximumValue` | `number`          |     No      | Valor máximo posible del recurso. Si no se indica, no hay límite superior.                           |

---

## Objeto `Board`

Define el tablero de juego.

| Propiedad      | Tipo              | Obligatorio | Descripción                                                                                                               |
| -------------- | ----------------- | :---------: | ------------------------------------------------------------------------------------------------------------------------- |
| `jailPosition` | `number`          |     Sí      | Índice de la casilla 'JAIL' en el arreglo `locations`.                                                                     |
| `locations`    | `BoardLocation[]` |     Sí      | Arreglo de casillas. El total debe ser múltiplo de 4 (por ejemplo, 20, 24, 28) para mantener un diseño cuadrado.           |

---

## Objeto `BoardLocation`

Define una casilla del tablero.

| Propiedad     | Tipo              | Obligatorio | Descripción                                                                             |
| ------------- | ----------------- | :---------: | --------------------------------------------------------------------------------------- |
| `name`        | `LocalizedString` |     Sí      | Nombre de la casilla (por ejemplo, "Mercado local", "Caída del servidor").               |
| `description` | `LocalizedString` |     Sí      | Descripción breve que la IA usa para generar escenarios relevantes.                     |
| `type`        | `string`          |     Sí      | Tipo de casilla. Consulta los valores de `BoardLocationType` abajo.                     |
| `color`       | `string`          |     No      | Para casillas `'PROPERTY'`, una clase de fondo de Tailwind (por ejemplo, `"bg-yellow-600"`). |

### Enumeración `BoardLocationType`

- `START`
- `PROPERTY` (casilla que puede activar un escenario)
- `CHANCE`
- `COMMUNITY_CHEST`
- `UTILITY` (también puede activar un escenario)
- `TAX`
- `JAIL`
- `FREE_PARKING`
- `GO_TO_JAIL`

---

## Objeto `ChanceCard` / `CommunityChestCard`

Define una tarjeta que produce un resultado directo.

| Propiedad         | Tipo               | Obligatorio | Descripción                                                      |
| ----------------- | ------------------ | :---------: | ---------------------------------------------------------------- |
| `description`     | `LocalizedString`  |     Sí      | Texto que se muestra en la tarjeta.                              |
| `resourceChanges` | `ResourceChange[]` |     Sí      | Matriz de objetos [`ResourceChange`](#resourcechange-object).    |

---

## Objeto `FooterSection`

Define el contenido de los botones del pie del juego.

| Propiedad | Tipo              | Obligatorio | Descripción                                                                                |
| --------- | ----------------- | :---------: | ------------------------------------------------------------------------------------------ |
| `title`   | `LocalizedString` |     Sí      | Texto del botón (por ejemplo, "Reglas", "Acerca de").                                      |
| `content` | `LocalizedString` |     Sí      | Contenido de la ventana modal. Puede incluir HTML simple como `<strong>` y `<ul>`.          |

---

## Escenarios pregenerados

El objeto `pregeneratedScenarios` es un diccionario cuyas claves son el `name` de un `BoardLocation` (concretamente su nombre en inglés) y cuyos valores son arreglos de objetos `ManagedScenario`. Permite escribir historias ramificadas propias para casillas concretas.

### Objeto `ManagedScenario`

Un escenario es una mini-historia con una elección.

| Propiedad     | Tipo                | Obligatorio | Descripción                                                               |
| ------------- | ------------------- | :---------: | ------------------------------------------------------------------------- |
| `id`          | `string`            |     Sí      | Identificador único del escenario.                                        |
| `title`       | `LocalizedString`   |     Sí      | Título breve y atractivo del escenario.                                   |
| `description` | `LocalizedString`   |     Sí      | Párrafo que describe la situación.                                        |
| `choices`     | `[Choice, Choice]`  |     Sí      | Arreglo con exactamente dos objetos `Choice`.                             |
| `sourceUrl`   | `string`            |     No      | URL de una noticia o fuente para escenarios "Basados en la realidad".     |
| `sourceTitle` | `LocalizedString`   |     No      | Título del artículo de origen.                                            |
| `custom`      | `boolean`           |     Sí      | `false` para pregenerados, `true` para generados por IA.                  |
| `enabled`     | `boolean`           |     Sí      | Si el escenario está activo.                                              |

### Objeto `Choice`

| Propiedad | Tipo              | Obligatorio | Descripción                       |
| --------- | ----------------- | :---------: | --------------------------------- |
| `text`    | `LocalizedString` |     Sí      | Texto del botón de opción.        |
| `outcome` | `ChoiceOutcome`   |     Sí      | Resultado de elegir esta opción.  |

### Objeto `ChoiceOutcome`

| Propiedad         | Tipo               | Obligatorio | Descripción                                                                                          |
| ----------------- | ------------------ | :---------: | ---------------------------------------------------------------------------------------------------- |
| `explanation`     | `LocalizedString`  |     Sí      | Texto que explica el resultado de la elección.                                                       |
| `resourceChanges` | `ResourceChange[]` |     Sí      | Arreglo de objetos [`ResourceChange`](#resourcechange-object) con los cambios de recursos del resultado. |

---

## Objetos auxiliares

### Objeto `ResourceChange`

Define un cambio en un recurso de un jugador.

| Propiedad | Tipo     | Obligatorio | Descripción                                                                                 |
| --------- | -------- | :---------: | ------------------------------------------------------------------------------------------- |
| `name`    | `string` |     Sí      | Nombre del recurso **en inglés y en minúsculas**. Debe coincidir con un recurso definido.   |
| `value`   | `number` |     Sí      | Cantidad de cambio del recurso (puede ser negativa).                                        |
| **Ejemplo:** `[{ "name": "money", "value": 20 }, { "name": "time", "value": -10 }]` |
