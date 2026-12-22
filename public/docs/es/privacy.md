# Privacidad y seguridad de datos

En QuestCraft estamos profundamente comprometidos con tu privacidad y la seguridad de tus datos. Esta página explica qué datos maneja la aplicación, dónde se guardan y cómo puedes controlarlos.

## Arquitectura del lado del cliente

Lo más importante que debes entender es que QuestCraft es principalmente una **aplicación del lado del cliente**. Esto significa que:

- **Sin servidores para el juego principal:** No operamos servidores backend para ejecutar el juego ni guardar tus datos cuando usas tu propia clave de API. La aplicación funciona directamente en tu navegador.
- **Sin análisis ni rastreo:** No ejecutamos análisis, rastreadores publicitarios ni scripts de monitoreo de terceros. Lo que ocurre en tu navegador se queda en tu navegador.

## Puerta de enlace comunitaria de QuestCraft

Para ofrecer una experiencia sin configuración, QuestCraft ofrece un proveedor de IA "Puerta de enlace comunitaria". Es la única vez que la aplicación se comunica con un servicio backend operado por nosotros.

- **Qué es:** La Puerta de enlace comunitaria es un servicio backend que actúa como **proxy sin estado**. Su única función es recibir tu solicitud de IA, añadir de forma segura una clave de API compartida y reenviarla a nuestros proveedores de IA externos ([OpenRouter](https://openrouter.ai) y NVIDIA NIM).
- **Tratamiento de datos:** Cuando usas el Nivel Comunitario, tus indicaciones (por ejemplo, ideas de juegos, mensajes de chat o solicitudes de escenarios) se envían a nuestro backend.
- **Nuestra promesa de privacidad:** Nuestro backend **no registra, almacena ni monitorea** el contenido de tus indicaciones ni de las respuestas de la IA. Los datos pasan por nuestro servicio sin retenerse. Solo se guarda en memoria del servidor el tiempo de las solicitudes para limitar la frecuencia.
- **Metadatos operativos:** Para mantener el servicio sano, registramos metadatos en cada solicitud de la Puerta de enlace comunitaria: un ID aleatorio de solicitud, nombre de acción, modelo/proveedor, intentos y alternativas, estado HTTP, duración, clase de error, recuentos de tokens cuando el proveedor los informa y la versión desplegada. Estos registros nunca contienen texto de indicaciones, respuestas de IA ni claves de API. También podemos recibir informes de fallos sin contenido desde el navegador (nombre del error, mensaje y pila depurados, ruta, versión y contexto) mediante nuestro endpoint propio `/api/telemetry`; no usamos análisis ni rastreadores.
- Para saber cómo OpenRouter y NVIDIA tratan los datos que reciben, consulta sus respectivas políticas de privacidad.
- **Para máxima privacidad:** Si prefieres que tus datos nunca pasen por nuestro backend, cambia a otro proveedor en el menú **Configuración** y usa tu propia clave de API. Con tu propia clave, todas las solicitudes se envían **directamente desde tu navegador al proveedor de IA** (por ejemplo, Google u OpenAI), sin pasar por nuestra Puerta de enlace comunitaria.

## Datos guardados en tu navegador

Para ofrecer una experiencia fluida, QuestCraft usa el `localStorage` de tu navegador (los registros grandes se duplican en IndexedDB) y `sessionStorage`. Estas son funciones web estándar que guardan datos en tu propio ordenador. Esta es la lista completa de lo que guardamos:

1.  **Ajustes de la aplicación (`questcraft-app-settings`):**
    - **Qué es:** Tu proveedor de IA seleccionado, nombre del modelo, URL base e idioma preferido. Tu clave de API **no** se guarda aquí.
    - **Cómo se usa:** Configura el servicio de IA y establece el idioma de la interfaz.

2.  **Estado del juego (`questcraft-game-state`):**
    - **Qué es:** Una instantánea completa de tu partida actual, incluida la configuración de la misión, datos de jugadores, posiciones, recursos y fase actual.
    - **Cómo se usa:** Permite cerrar o recargar el navegador y retomar la partida exactamente donde la dejaste.

3.  **Misiones personalizadas (`questcraft-custom-quests`):**
    - **Qué es:** La configuración JSON completa de las misiones que creas con el Creador de misiones o cargas manualmente.
    - **Cómo se usa:** Guarda tus creaciones para jugarlas más tarde sin generarlas de nuevo ni pegar el JSON cada vez.

4.  **Registro de auditoría de IA (`questcraft-ai-audit-log`):**
    - **Qué es:** Un registro de solicitudes recientes enviadas al proveedor de IA, incluidas indicaciones, respuestas y errores.
    - **Cómo se usa:** Aporta transparencia y ayuda a depurar el comportamiento de la IA.

5.  **Estadísticas de uso (`questcraft-usage-stats`):**
    - **Qué es:** Un recuento agregado del uso de tokens, coste estimado y tiempo jugado.
    - **Cómo se usa:** Ayuda a llevar el control de tu uso de la API.

6.  **Clave de API de sesión (`questcraft-session-api-key`, sessionStorage):**
    - **Qué es:** Una clave de proveedor que pegas explícitamente en **Configuración → Conexión de IA**.
    - **Cómo se usa:** Permanece solo en esta pestaña y se borra al cerrar la pestaña o el navegador. Nunca se escribe en `localStorage`.

7.  **Preferencias del creador e interfaz (`questcraft-current-page`, `questcraft-ai-connectivity-status`):**
    - **Qué es:** La última pantalla visitada y si la última comprobación de conexión de IA tuvo éxito.
    - **Cómo se usa:** Restaura tu lugar tras recargar y colorea el indicador de estado de la IA.

8.  **Caché de escenarios pregenerados (`questcraft-pregen-*`):**
    - **Qué es:** Escenarios generados para una misión que pueden reutilizarse sin otra llamada a la IA.
    - **Cómo se usa:** Mantiene los turnos rápidos y permite jugar sin conexión con historias existentes.

## Cómo controlar tus datos

Tienes control completo sobre los datos guardados en tu navegador.

- **Ver y borrar registros:** Puedes ver el Registro de auditoría de IA en el menú **Configuración** y borrar todos los registros allí.
- **Eliminar misiones personalizadas:** Puedes gestionar y eliminar tus misiones guardadas en **Configuración → Misiones** o en la biblioteca.
- **Copia de seguridad y restauración:** **Configuración → Datos y privacidad → Copia de seguridad y restauración** permite descargar una copia JSON versionada de ajustes, misiones personalizadas, partidas guardadas, historial terminado, estadísticas y preferencias, y restaurarla en este u otro dispositivo. Los registros de auditoría de IA (que contienen indicaciones y respuestas) se excluyen salvo que los incluyas. Las claves de API de la sesión nunca se exportan ni se importan. La restauración valida el archivo antes de cambiar nada, permite elegir combinar o reemplazar con confirmación, informa cuántos registros se restauraron u omitieron y revierte los cambios si el almacenamiento del navegador está lleno o no disponible.
- **Restablecimiento completo:** El botón **Restablecer datos** en **Configuración → Datos y privacidad** borra todas las entradas `questcraft-*` de `localStorage`, `sessionStorage` y la copia de IndexedDB, devolviendo la aplicación a su estado inicial.

Tu privacidad es primordial. Al ofrecer tanto una Puerta de enlace comunitaria cómoda como una opción de clave directa al proveedor, queremos darte una herramienta potente y control total sobre tu información.
