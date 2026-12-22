# Guía del facilitador

Esta guía ayuda a docentes, coordinadores de talleres, bibliotecarios y estudiantes autónomos a dirigir una sesión de QuestCraft con confianza. Una mesa suele durar de 20 a 40 minutos, incluidos la preparación y el cierre.

## Antes de la sesión

1.  **Elige la misión.** Abre **Jugar** y usa los filtros de la estantería para elegir un tema, una franja de edad y una duración. Previsualiza una misión para leer su descripción, recursos, resumen de reglas, objetivos de aprendizaje y preguntas de cierre.
2.  **Lee los objetivos de aprendizaje.** Si la misión incluye objetivos de aprendizaje (en sus metadatos), escribe uno en la pizarra para que el grupo sepa qué practica. Las misiones sin objetivos propios también funcionan: usa las preguntas por categoría que aparecen en el resumen final.
3.  **Decide los dispositivos.** QuestCraft funciona en una pantalla compartida o en dispositivos individuales. En una pantalla compartida, turnad quién pulsa el dado y las opciones. Con dispositivos individuales, cada jugador puede llevar su propia mesa.
4.  **Prueba la configuración de la sala.** Comprueba el volumen, el contraste del proyector y la carga. Si planeas usar QuestCraft Community en línea, confirma la red una vez antes de que llegue el alumnado.

## Preparación de la sesión

- **Jugadores:** Elige de 2 a 4 jugadores (hasta 8 en misiones personalizadas) e introduce nombres legibles. Con grupos jóvenes, forme parejas o equipos.
- **Idioma:** Configura el idioma de la interfaz en **Configuración** antes de empezar la mesa para que cada estudiante pueda leer las tarjetas en inglés, español, hindi o tamil.
- **Conexión de IA:** El nivel **QuestCraft Community** funciona sin clave de API cuando hay red. Una clave personal de proveedor es opcional y permanece solo en la pestaña del navegador.
- **Accesibilidad:** QuestCraft admite navegación por teclado, foco visible, preferencias de movimiento reducido y diseños móviles de 320 px. Amplía el navegador al 125–150 % para aulas compartidas. Lee en voz alta el texto de las tarjetas a quien lo necesite y deja que los jugadores elijan si tiran el dado o lo pulsa el facilitador.

## Ritmo de los turnos

Un ritmo constante mantiene la mesa en marcha:

1.  **Tirar y mover.** Lee en voz alta la casilla donde cae.
2.  **Leer la tarjeta.** Haz una pausa de 10–15 segundos para que el grupo valore las dos opciones.
3.  **Votar o dejar que el jugador activo elija.** Pide un motivo breve antes de revelar el resultado.
4.  **Leer el resultado y los cambios de recursos.** Destaca el intercambio de valor, no solo la puntuación.
5.  **Continuar.** Mantén los turnos breves; el resumen final guarda la reflexión más profunda.

Para una clase de 45 minutos, planifica unos 25 minutos de juego, 5 para los últimos turnos y 15 para el cierre. Si falta tiempo, detente tras un número fijo de rondas: el aprendizaje continúa en el cierre.

## Alternativa sin IA

QuestCraft está diseñado para seguir funcionando cuando la IA no está disponible:

- Si falla la generación de escenarios dinámicos, QuestCraft usa una historia segura sin conexión para la casilla y el turno puede continuar.
- Los escenarios pregenerados que incluye la misión nunca necesitan conexión.
- Si la aplicación indica que está sin conexión, sigue jugando con las historias alternativas o pausa y anota las casillas donde se omitió una historia personalizada.
- Cuando vuelva la red, continúa la mesa; no hay que reinstalar nada.

## Facilitar el cierre

La pantalla de fin de partida comienza con un **Resumen de aprendizaje**: ganador, turnos jugados, cronología de decisiones, mayores subidas y bajadas y preguntas de debate. Las preguntas específicas de la misión aparecen cuando las proporciona; si no, QuestCraft ofrece preguntas por categoría.

Usa estos pasos para un cierre de 8–15 minutos:

1.  **Pide al jugador activo que cuente una decisión.** ¿Qué valoró y qué esperaba?
2.  **Usa la cronología.** Elige un momento de alto impacto del resumen y pregunta al grupo si otra opción habría cambiado el resultado.
3.  **Conecta con el objetivo de aprendizaje.** Pide al alumnado que nombre una situación real que funcione como las opciones de la mesa.
4.  **Da voz a todos.** Haz una ronda rápida: una idea o pregunta por jugador, empezando por los más callados.
5.  **Cierra con una acción de transferencia.** Pide a cada jugador que escriba o diga una pequeña acción que podría probar fuera del juego.

Si una misión no tiene preguntas de cierre propias, las preguntas por categoría preguntan qué cambió más los recursos, qué intercambios importaron y qué acción se transfiere a la vida real. También puedes añadir `learningObjectives` y `debriefPrompts` a los `metadata` de una misión personalizada: consulta la [Guía del esquema JSON de misiones](./quest-schema).

## Consejos para grupos mixtos

- **Estudiantes callados:** Deja que las parejas comenten antes de elegir y que un portavoz comparta un motivo.
- **Grupos competitivos:** Destaca los intercambios y la gestión de recursos por encima de ganar; pregunta qué sacrificó el ganador.
- **Sesiones cortas:** Usa una misión de 12 casillas o detente a los 30 minutos y pasa al resumen.
- **Sesiones remotas:** Comparte una pantalla y nombra a un clicador por turno, o pide a cada estudiante que abra la misma misión en local.

## Modo sin conexión para el aula

QuestCraft se puede instalar como aplicación web progresiva en los despliegues de producción. Abre la aplicación una vez con conexión y el navegador guardará en caché la interfaz, las misiones incluidas, los idiomas, la documentación y las indicaciones. Después, la estantería y la preparación de la misión siguen abriéndose sin red, y las historias de respaldo sin conexión mantienen los turnos sin IA. Las funciones de IA en línea vuelven automáticamente al recuperar la conexión. El desarrollo local y las pruebas nunca registran el service worker.

## Recordatorio de privacidad

Las misiones, creaciones, partidas guardadas y el historial permanecen en el navegador de este dispositivo. Las solicitudes de IA solo envían la indicación y el contexto de la misión necesarios para generar la historia; las claves de sesión nunca salen de la pestaña. Consulta [Privacidad y seguridad de datos](./privacy) para el mapa completo de datos.
