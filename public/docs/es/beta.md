# Guía de la beta privada

Bienvenido a la beta privada de QuestCraft. Esta página explica qué está listo, qué
sigue limitado y cómo obtener ayuda.

## Qué probar primero

1. Elige una misión publicada en la estantería de Jugar, elige asientos y completa uno o dos turnos.
2. Abandona a mitad de partida, recarga y retoma desde la tarjeta de sesión guardada en la biblioteca.
3. Prueba **Crear una misión** (Creador de misiones) o **Importar un archivo de misión** desde la biblioteca.
4. Cambia el idioma de la interfaz en **Configuración → Idioma** y comprueba tu idioma
   en la biblioteca, la preparación y las pantallas de juego.
5. Abre el panel de IA desde la barra superior para ver el uso, el registro de auditoría y el modelo activo.

## Cómo funciona la IA en la beta

- El **Nivel Comunitario** predeterminado usa una puerta de enlace compartida con un breve límite de solicitudes por IP. Si alcanzas el límite, espera un minuto e inténtalo de nuevo.
- Puedes pegar tu propia clave de proveedor en **Configuración → Conexión de IA**. La clave permanece en sessionStorage durante esta pestaña y se borra al cerrarla.
- Cuando no se puede acceder a la IA, la mesa recurre a historias preescritas o generadas localmente para que ningún turno se bloquee.
- La salida de la IA puede ser imprecisa o no relacionada con el tema. Trata los escenarios como ideas para debatir, no como hechos autorizados. No pegues información personal sensible en las indicaciones.

## Datos y privacidad

QuestCraft guarda las misiones, ajustes, estadísticas, registros de auditoría y partidas
guardadas en el localStorage de este navegador. En la beta no hay cuentas ni sincronización en la nube,
así que borrar los datos del navegador o usar otro dispositivo empieza de cero salvo que muevas tus datos manualmente. Usa **Configuración → Datos y privacidad → Copia de seguridad y restauración**
para descargar una copia JSON versionada (las claves de API de sesión nunca se incluyen y los registros de auditoría son opcionales) y restaurarla en otro dispositivo combinando o reemplazando datos. Usa **Configuración → Datos y privacidad → Restablecer datos**
para borrar todo en este dispositivo.

Consulta la página **Privacidad y seguridad de datos** para ver la lista completa de almacenamiento.

## Limitaciones conocidas de la beta

- Aún no hay cuentas, sincronización en la nube ni multijugador en tiempo real; los jugadores comparten un dispositivo.
- Las guías de ayuda principales están traducidas al español, hindi y tamil; las páginas técnicas de arquitectura y evaluación de modelos pueden seguir en inglés, con respaldo automático al inglés cuando falte una traducción.
- La introducción inicial presenta la mesa, el idioma y el proveedor de IA; puede repetirse desde Configuración → Datos y privacidad.
- No se han activado análisis ni informes de fallos; informa de problemas mediante el enlace de incidencias de GitHub en el README del repositorio.
- El resultado del Creador de misiones y las misiones importadas deben revisarse antes de compartirlas con estudiantes.
- Los límites de la puerta de enlace comunitaria son orientativos por instancia de servidor; el uso intensivo o automatizado puede limitarse.

## Comentarios y soporte

Informa de errores o solicita funciones en la página de incidencias de GitHub del repositorio. Incluye el nombre de la misión, lo que esperabas, lo que ocurrió y tu navegador o dispositivo. Por privacidad o seguridad, evita publicar datos personales en una incidencia pública.
