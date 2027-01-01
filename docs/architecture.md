# Arquitectura y alta de juegos

El workspace de pnpm comparte herramientas y versiones en la raíz. React y Vite sirven la interfaz. El catálogo importa manifiestos pequeños. El cliente se carga mediante `import.meta.glob` al entrar en la partida. En el servidor, `apps/server/registry.ts` registra las funciones que crean simulaciones.

Para las partidas individuales compatibles, `apps/web/solo.worker.ts` carga bajo demanda una sola simulación de la lista de `solo-engine.ts` y ejecuta los mismos pasos de 1/60 s. El trabajador procesa los controles del jugador, guarda el progreso en el navegador a través de la página y espera confirmación de cada vista antes de enviar la siguiente. El servidor no acepta resultados ni proyectos de ese trabajador. El hub puede reconectarse en segundo plano.

En las salas en línea, el servidor negocia la compresión de vistas grandes por WebSocket. Cada conexión mantiene una escritura de vista activa y como máximo una vista pendiente, que se sustituye por la más reciente. Se conservan los eventos y las acciones de la sala. El modo `pnpm host:lan` usa este mismo servidor en una dirección privada con una base de datos separada para invitados.

## Flujo

En las salas privadas alojadas por un jugador, el hub comprueba la identidad, la lista de participantes y los permisos. Solo el creador ejecuta la simulación en `apps/web/host.worker.ts`. Cada invitado recibe su propia vista y puede activar un canal WebRTC directo con el anfitrión. La conexión WebSocket retransmite mensajes cuando el canal directo no está disponible. El hub asigna la identidad de origen, comprueba que cada par incluya al anfitrión y mantiene las puntuaciones de la partida fuera de las estadísticas de cuenta. Al cerrar la sala se descartan las conexiones y el trabajador.

1. El cliente consulta la sesión y crea un invitado cuando hace falta. Las operaciones de acceso, audio e historial usan HTTP de mismo origen. La cookie HttpOnly identifica la conexión WebSocket. Los controles y mensajes de la sala viajan por `/ws`. Los perfiles, relaciones y favoritos se persisten desde acciones del servidor.
2. El grupo y la sala tienen líderes y permisos independientes. El servidor verifica plazas sin ceder el turno entre comprobar y reservar. Las personas con acceso a una sala pueden compartirla. Su capacidad y privacidad se comprueban de nuevo al recibir el código.
3. El inicio asigna una partida nueva y un reloj del servidor. Los mensajes del juego llevan su identificador. El servidor entrega vistas filtradas por jugador y eventos públicos o dirigidos. La simulación avanza en pasos de 1/60 s. El estudio modifica el proyecto por eventos. La arena replica estados a 15 Hz y reconcilia los controles de 30 Hz.
4. El navegador estima el reloj del servidor con muestras de ida y vuelta y suaviza la corrección. La sesión de audio programa contra Web Audio. Una desconexión reserva la plaza 30 s. Los cambios de partida desmontan el juego. El controlador del hub permanece conectado.
5. PostgreSQL embebido mediante PGlite permite instalar en Windows sin Docker ni un servicio administrado. Un escritor por carpeta, una instancia de partidas y WAV privados fuera de `dist`. Un reinicio conserva perfiles, relaciones, proyectos, archivos y resultados. Se pierden las salas, invitaciones, grupos, fragmentos sin confirmar y simulaciones activas. [Operación y copia de seguridad](backend.md).

## Servicios de los juegos adicionales

- Los clientes de vuelo, carreras, minigolf, supervivencia y Distrito comparten [la escena](../games/common/stage.tsx). La geometría estática se agrupa por malla, el renderizado sigue el reloj del navegador y las transformaciones de las entidades se interpolan entre dos estados. Al cambiar de juego se liberan los recursos gráficos y sonoros. [La sala](../games/common/net.ts) simula a 60 pasos por segundo y normalmente publica 20 estados por segundo. Las entradas de movimiento caducan tras 450 ms sin renovación.
- Cada módulo decide qué puede ver cada participante. En Sobremesa orbital las manos y los trueques se filtran por destinatario. Aleta limita la vista del rival por proximidad. En Cabina improvisada las voces necesitan permiso de sus autores y de quienes van a escucharlas. Estos datos no se incluyen en los resultados.
- Cada juego de ingeniería tiene su propio servidor en `games/<id>/server.ts`. Los guardados antiguos se conservan bajo `legacy`. En Costa abajo el servidor comprueba la pertenencia y las opciones del garaje antes de cargar las piezas del coche guardado en Track Workshop.
- Último compás comparte la misma [simulación](../games/compas/duel.ts) entre cliente y servidor. El cliente predice desde el estado recibido y el servidor conserva una ventana para incorporar entradas retrasadas. La sala limita cada combate a dos puestos activos y mantiene el resto en la cola.

## Añadir un juego propio

- Copia el [ejemplo de servidor](../packages/game-sdk/template.ts) y su [cliente React](../packages/game-sdk/Example.tsx) a `games/<id>`. Ajusta las rutas de importación y crea `manifest.ts`, `server.ts` y `client.tsx` con exportación predeterminada.
- Implementa el contrato de [GameProps, GameContext y GameServer](../packages/game-sdk/index.ts). Mantén los datos privados en el servidor. Valida tipos, límites, identidad, pertenencia, fase y secuencia. Usa `ctx.changed` para generar vistas y `ctx.emit` para eventos. Define si se puede entrar tarde y qué hace una reconexión. `ctx.finish` entrega los resultados una vez. `dispose` libera el estado efímero.
- Declara metadatos en español e inglés, jugadores, permisos, dispositivos, opciones, validación y límites por modo. Deja `published` desactivado durante el desarrollo. Registra el manifiesto en `packages/contracts/catalog.ts` y su fábrica en `apps/server/registry.ts`. El cliente debe respetar volumen, pausa de controles y reducción de movimiento. Cierra audio, entradas, animación, temporizadores y recursos gráficos al desmontarse.
- Antes de publicar internamente, aporta arte del juego, licencias, instrucciones y pruebas de extremos de capacidad, abandono, aislamiento, reconexión, duplicados y salida. El [test de contrato](../packages/contracts/catalog.test.ts) comprueba el registro, rechazo de entradas incompatibles y exclusión de la plantilla.
- El registro solo admite juegos nativos activos. Los tipos SDK y enlace reservan futuras integraciones autorizadas. Se necesitarán permisos de uso, un origen aislado y un canal de mensajes validado para un SDK externo. Un enlace abriría fuera de Ronda sin continuidad garantizada. El servidor actual no admite descargar código arbitrario.
- Las opciones estéticas se pueden ampliar en la vista de perfil y en el manifiesto de sala. Mantén cosméticos y marcos fuera de las reglas de daño, física y puntuación.

## Despliegue futuro

La ejecución local no publicó servicios. Para una prueba remota usar un servidor persistente HTTP y WebSocket detrás de HTTPS/WSS, fijar `APP_ORIGIN` exactamente, proteger las métricas y configurar TURN si procede. Separar los archivos de audio y las copias privadas del directorio web. Antes de escalar, migrar la persistencia a PostgreSQL administrado, asignar un único dueño a cada sala y probar restauración, límites y moderación. Mantener reportes en una cola de acceso restringido y evitar telemetría externa.
