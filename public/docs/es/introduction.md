# ¡Bienvenido a QuestCraft!

QuestCraft es un motor de juegos de mesa interactivo impulsado por IA generativa. Transforma temas educativos, materiales de capacitación o cualquier idea creativa en un juego de mesa jugable al estilo Monopoly que se ejecuta completamente en tu navegador. Nuestro objetivo es hacer que el aprendizaje y la creación de contenido sean más atractivos y prácticos mediante el poder del juego y la IA generativa.

La aplicación está organizada en páginas lógicas para una experiencia fluida, incluida una pantalla de inicio, un área de juego, un Creador de misiones dedicado y ajustes. Cuenta con un diseño totalmente adaptable a ordenadores y dispositivos móviles, con el tablero y las tarjetas de acción apilados verticalmente y navegación inferior en pantallas pequeñas. Y lo mejor de todo: tu progreso se guarda automáticamente en el navegador, para que puedas dejar tu misión y volver cuando quieras.

## El problema que resolvemos

Los métodos tradicionales de aprendizaje suelen quedarse cortos al enseñar habilidades complejas basadas en decisiones.

- **Contenido estático:** Las presentaciones y los documentos son pasivos y no pueden simular consecuencias del mundo real.
- **Barreras de entrada altas:** Crear tutoriales interactivos suele requerir código personalizado, servidores y mucho tiempo de desarrollo.
- **Falta de participación:** El alumnado puede desconectarse rápidamente con contenido no interactivo.

QuestCraft aborda estos retos ofreciendo una plataforma de aprendizaje basado en escenarios sin configuración y muy atractiva.

## Funciones principales

- **Inicio sin fricción:** Empieza enseguida con el **Nivel Comunitario de QuestCraft**, un proveedor de IA gratuito integrado que funciona sin clave de API y usa modelos de código abierto líderes.
- **Crear con IA:** Usa el asistente del Creador de misiones para generar juegos de mesa completos y jugables a partir de una descripción de tu idea.
- **Generar escenarios dinámicos:** Usa la búsqueda de Google (con Gemini) o modelos compatibles con búsqueda (en OpenRouter) para crear retos basados en eventos actuales del mundo real.
- **Jugar y personalizar:** Carga misiones prediseñadas, juega tus creaciones o carga cualquier archivo `quest.json` desde una URL o pegando su contenido.
- **Ejecutar en cualquier lugar:** La aplicación es completamente sin servidor y funciona en tu navegador. Sin backend, sin bases de datos y sin configuraciones complejas.
- **Mantener el control:** El estado del juego se guarda localmente y el Registro de auditoría de IA ofrece transparencia total sobre las interacciones con la IA.
- **Compatibilidad con varios idiomas:** Genera y juega misiones en inglés, español, hindi y tamil.

## Primeros pasos y configuración

QuestCraft está diseñado para ser fácil de usar. De forma predeterminada usa el **Nivel Comunitario de QuestCraft**, que no requiere configuración.

### Configuración del servidor y de compilación

Las claves de proveedor nunca se compilan en el paquete del navegador. Los indicadores públicos de compilación están en `.env.example` (por ejemplo, `MAKER_MODE_DISABLED`, `TOKEN_LIMIT`, `DEV_MODE`, `DEBUG_LEVEL`). Los secretos compartidos de la puerta de enlace (`OPENROUTER_API_KEY`, `NVIDIA_API_KEY`), los orígenes CORS adicionales (`ALLOWED_ORIGINS`) y los controles beta de abuso (`RATE_LIMIT_PER_MINUTE`, `REQUIRE_ALLOWED_ORIGIN`) pertenecen al entorno del proyecto de Vercel para `/api/generate`.

### Usar tu propia clave

Para usar tus modelos privados, abre **Configuración → Conexión de IA**, elige un proveedor y pega una clave. Las claves de sesión se guardan solo en el `sessionStorage` de esta pestaña y nunca se escriben en `localStorage`. También puedes indicar una URL base y un modelo compatibles con OpenAI personalizados.

### Configuración del proveedor de IA

De forma predeterminada, la aplicación usa el **Nivel Comunitario de QuestCraft**. Si has introducido tu propia clave de API, puedes elegir otro servicio de IA en el menú **Configuración**. Para instrucciones detalladas, consulta la [Guía del Creador de misiones](./maker-guide).
