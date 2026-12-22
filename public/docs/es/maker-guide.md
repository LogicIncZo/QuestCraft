# Guía del Creador de misiones

¡Bienvenido, Creador de misiones! Esta guía te mostrará cómo crear tu propio juego de mesa interactivo con el motor de QuestCraft. Puedes usar nuestro asistente con IA o crear un juego manualmente.

## Método 1: El asistente del Creador de misiones (recomendado)

El Creador de misiones es una herramienta paso a paso impulsada por IA que construye todo el juego a partir de tus ideas. Es la forma más rápida y sencilla de dar vida a tus conceptos.

### Requisito previo: configurar tu proveedor de IA

QuestCraft funciona directamente con el **Nivel Comunitario de QuestCraft (gratuito)**, que no requiere configuración ni clave de API.

Para usuarios avanzados que quieran modelos específicos o claves privadas, QuestCraft también es compatible con Google Gemini y cualquier servicio que ofrezca una API compatible con OpenAI (como OpenAI, Groq, OpenRouter, Together AI, etc.).

**Importante: configura tu clave de API (avanzado)**

Si eliges tu propio proveedor, debes indicar una clave de API. Pega una clave de sesión en **Configuración → Conexión de IA**; permanece solo en el almacenamiento de sesión de esta pestaña. Para más detalles, consulta la sección "Primeros pasos y configuración" en la [Introducción](./introduction).

**Para configurar tu proveedor en la aplicación:**

1.  Abre **Configuración** en la barra de navegación superior (Jugar, Crear, Aprender, Configuración) o en la navegación inferior del teléfono.
2.  En **Conexión de IA**, selecciona el proveedor deseado en el menú desplegable. El Nivel Comunitario de QuestCraft es el predeterminado.
3.  Si eliges otro proveedor, el campo **Modelo** se rellena con un modelo recomendado, pero puedes cambiarlo por cualquier modelo compatible (por ejemplo, `gemini-2.5-flash` para Gemini o `gpt-4o` para OpenAI).
4.  Si usas un proveedor compatible con OpenAI distinto de OpenAI (como OpenRouter o Groq), asegúrate de introducir la **URL base** correcta.
5.  Para un proveedor propio, pega una **Clave de API de sesión** y confirma el aviso de seguridad. La clave se guarda solo en la sesión de esta pestaña.
6.  Haz clic en **Guardar ajustes de IA** y luego en **Probar conexión** para comprobar el proveedor.

#### Nota sobre internacionalización (i18n) y selección de modelo

QuestCraft puede generar contenido en varios idiomas (inglés, español, hindi y tamil). La calidad del contenido generado depende en gran medida del modelo de IA que elijas.

- **Para contenido multilingüe de alta calidad:** Recomendamos modelos potentes con buenas capacidades multilingües. Si creas misiones en otro idioma, elegir un modelo capaz es fundamental.
- **Modelos recomendados:**
    - **Google Gemini:** `gemini-2.5-flash` es una excelente opción para tareas multilingües.
    - **Compatible con OpenAI:** Modelos como `gpt-4o` o `gpt-4-turbo` suelen ofrecer traducciones y contenido temático de alta calidad.
- **Consideraciones:** El **Nivel Comunitario** gratuito usa un modelo de código abierto potente, pero puede no tener la misma fluidez multilingüe que los modelos propietarios de primer nivel.

#### Configurar la función "Basado en la realidad"

La función **"Basado en la realidad"** genera escenarios dinámicos según eventos reales mediante búsqueda web. Se admite en varios proveedores:

- **Google Gemini:** Está activada por defecto y usa la búsqueda integrada de Google.
- **OpenRouter:** Puedes usarla seleccionando un modelo con búsqueda web. Al elegir OpenRouter aparecerá un menú de modelos; elige uno como `perplexity/llama-3-sonar-large-32k-online`.
- **Nivel Comunitario de QuestCraft:** Está **desactivada** en el nivel gratuito para mantener una experiencia coherente y sin coste. La IA generará escenarios ficticios.
- **Otros proveedores:** Si el modelo elegido tiene búsqueda web integrada puede funcionar, pero no está garantizado oficialmente.

¡Ya estás listo para crear!

### Guía paso a paso

1.  **Abrir el asistente:** Abre **Crear** en la navegación superior (o **Crear una misión** en la pantalla de inicio).
2.  **Describe tu idea:** En el paso **Resumen**, describe el juego que quieres crear. Cuanto más detalle des, mejor será el resultado de la IA.
    > **Idea de ejemplo:**
    > "Un juego sobre los retos de ser artista independiente. Los jugadores deben equilibrar tres recursos: **Dinero** de clientes, **Bienestar** personal para evitar el agotamiento y **Habilidades** técnicas para seguir siendo relevantes."
3.  **Marca "Basado en la realidad" (opcional):** Si quieres escenarios basados en eventos reales, marca la casilla y configura un proveedor compatible (Gemini o un modelo de OpenRouter con búsqueda).
4.  **Generar el esquema:** Haz clic en **Mejorar idea** si quieres ayuda para pulir el resumen y luego en **Generar esquema**. La IA procesa tu idea y crea una configuración completa con recursos, casillas y tarjetas.
5.  **Revisar y ajustar en el Estudio:** El **Estudio** tiene pestañas para Resumen, Recursos, Tablero, Tarjetas y Escenarios. Edita cualquier parte y observa la vista previa en vivo.
6.  **Probar y compartir:** En **Probar y compartir**, tu misión está lista. Puedes:
    - **Descargar quest.json:** Guardar el archivo generado en tu ordenador para usarlo o compartirlo.
    - **Guardar en la estantería:** Conservar la misión en la estantería de este navegador.
    - **Probar:** Guardar la misión y abrir la preparación para jugarla de inmediato.

## Método 2: Creación manual de JSON (avanzado)

Para tener control total, puedes crear o editar un archivo `quest.json` manualmente.

1.  **Obtener una plantilla:** Lo más fácil es descargar el JSON de una misión prediseñada o creada con el asistente.
2.  **Editar el archivo:** Usa la [Guía del esquema JSON de misiones](./quest-schema) como referencia y modifica el archivo con cualquier editor de texto.
3.  **Cargar la misión:** En la pantalla de inicio, haz clic en **Importar un archivo de misión**, pega la URL o el JSON completo y elige **Cargar**. Las misiones importadas se añaden a tu estantería.

## Supervisar las interacciones con la IA

Todas las solicitudes del Creador de misiones a tu proveedor de IA se registran en el **Registro de auditoría de IA**. Abre el botón **IA** en la esquina superior derecha y elige **Ver registro de auditoría** en el panel. El mismo panel también ofrece **Abrir chat**, el uso actual de tokens y **Cambiar modelo** (que abre Configuración).

El registro es útil para revisar indicaciones y respuestas, lo que ayuda a depurar y entender el comportamiento de la IA.
