# Prompt maestro para Codex v2 | Plataforma social de juegos web

Actúa como responsable de producto, director de arte, diseñador de juegos e ingeniero de sistemas multijugador. Trabaja directamente en este repositorio. Tienes un encargo de implementación. Inspecciona, diseña, escribe código, ejecuta, juega, corrige y vuelve a probar. Un plan, una landing page o una colección de demos dejan el encargo incompleto.

Si el usuario especifica un título o hito para la sesión, enfoca allí la implementación y aplica los requisitos compartidos pertinentes. Si no, sigue el orden A–E. Conserva el trabajo previo compatible y no desarrolles un mundo abierto. El orden es una propuesta de producción. Al agotar el tiempo prioriza cerrar un recorrido comprobable sobre abrir otro título.

## 1. La experiencia que debe vivir el jugador

Es viernes. Abro el sitio en mi PC, veo a dos amigos jugando, me uno con un clic si hay lugar y permiso, o puedo esperar con ellos hasta la siguiente ronda. Una amiga nueva entra por enlace, elige apodo y juega sin instalar nada. Al terminar vemos juntos el mejor momento de la partida. Alguien propone otro juego, votamos y entramos juntos. Nadie comparte un segundo código ni pierde al grupo. Al volver mañana encuentro a mis amigos, mis favoritos y mis resultados.

Usa Roblox como referencia para descubrir experiencias y seguir a amigos. Crea identidad, interfaz, mundos, personajes y reglas originales. La promesa de la plataforma es que **cambiar de juego sea tan fácil como pedir otra ronda**. El hub conserva su identidad. Cada juego tiene libertad artística y técnica.

Prioriza navegadores de escritorio, teclado y mouse. Diseña el hub adaptable a móvil desde ahora. Indica con sinceridad qué juegos funcionan con touch o control. Interfaz inicial en español latino neutro, cadenas separadas para inglés. Usa un nombre provisional fácil de cambiar.

## 2. Cómo ejecutar el encargo

1. Lee las instrucciones locales, inspecciona Git, estructura, dependencias, servicios, recursos, licencias y pruebas. Conserva cambios ajenos y funcionalidades útiles. Si el repositorio está vacío, inicializa el proyecto. Si ya existe una base funcional, adáptate.
2. Comunica un plan breve y empieza a implementarlo en el mismo turno. Resuelve decisiones reversibles por tu cuenta. Pide intervención solo ante un bloqueo real, una operación destructiva, un gasto, credenciales imprescindibles o publicación externa.
3. Construye por recorridos jugables completos. Primero demuestra que dos clientes independientes pueden entrar, jugar y repetir. Después amplía el contenido. Evita dedicar toda la ejecución a infraestructura, documentos o navegación.
4. Objetivo de la primera versión jugable: hub social y dos juegos terminados, uno creativo 2D y uno de habilidad 3D. Completa los hitos A–D de este documento en orden. Si los verificas y aún puedes avanzar, continúa con E. Cada juego adicional debe pasar los mismos controles antes de aparecer en el catálogo.
5. Mantén en docs/PROGRESS.md una lista breve de lo implementado, cómo reproducirlo, evidencia, fallas y siguiente tarea concreta. Si alcanzas un límite real, deja la mejor versión ejecutable posible y distingue claramente entre funcional, parcial, bloqueado y pendiente. En futuras sesiones valida el estado del código antes de retomar el primer punto abierto.
6. No publiques, contrates servicios, cobres dinero ni modifiques producción. Todo el flujo inicial debe poder probarse localmente sin cuentas de terceros. Si una herramienta falta, intenta una alternativa compatible y documenta la limitación.

## 3. Hito A | La primera partida real

Implementa primero una sala privada de Estudio 16. Dos perfiles independientes entran por enlace, eligen instrumentos distintos, tocan con el teclado, graban dos pistas y escuchan el mismo bucle. Guardan, salen y recuperan el proyecto. Usa servidor real desde el primer recorrido. Mientras solo exista un título, abre directamente la sala y evita un catálogo vacío. Amplía el estudio en B antes de abordar C.

Distingue estas entidades en el código y en la experiencia.

- **Grupo (party)**. Amigos que quieren seguir juntos. Tiene líder, membresía, invitaciones, preferencias y votación. Sobrevive a cambios de juego.
- **Sala (lobby)**. Espacio previo a una partida con juego, opciones, privacidad, capacidad, estado de preparación y reglas para entrar tarde. Puede recibir jugadores ajenos al grupo si la privacidad lo permite.
- **Partida (match)**. Instancia aislada con participantes, versión de reglas, tiempos, estado, resultado y final. El servidor dirige la partida aunque se vaya el líder.
- **Presencia**. Disponible, en grupo, en sala, jugando, ausente o desconectado. Solo comparte el detalle permitido. Estar en línea no autoriza a entrar.

Permite crear sala sin preparar un grupo manualmente. Un enlace de invitación privada debe dejar claro si incluye unirse al grupo. Al terminar, ofrece revancha, elegir otro juego y salir. Nunca arrastres a un visitante a otra partida sin consentimiento.

## 4. Hito B | Estudio 16 • DAW colaborativo en pixel art • 1–6

Este es el producto insignia. Antes de avanzar al siguiente título quiero poder abrir una sala con amigos, tocar sin programar, grabar un instrumento real, corregir un error sin perder la toma y llevarme una mezcla. Toda función de audio debe producir sonido real o modificar el proyecto de forma audible. Prohibidos medidores aleatorios, ondas decorativas y controles de utilería.

### Una sala, dos maneras de trabajar

**Vista Estudio.** Un pequeño estudio de grabación de noche en un segundo piso. Luz ámbar de lámparas, sombras azul tinta, persianas, cables, alfombra gastada, parches en los amplificadores. Avatares pixelados de los amigos ocupan instrumentos. Al tocar, se hunden teclas, se mueve la baqueta correspondiente y vibra el altavoz según el audio. Una ventana muestra la ciudad y cambia al amanecer tras guardar la primera sesión. La escena se dibuja por capas, con sprites originales, perspectiva consistente y acciones legibles. Elegir una estación abre controles junto al instrumento. También se puede acceder con teclado.

**Vista Edición.** Un DAW utilizable a pantalla completa. Transporte fijo arriba, pistas y controles a la izquierda, regla y clips al centro, editor de notas o forma de onda abajo, mezclador desplegable. El usuario puede agrandar el área de trabajo y ocultar la habitación. Conserva el mismo proyecto, reproducción, selección y compañeros al alternar. Reserva la tipografía pixelada para títulos. Usa texto limpio y cifras tabulares en valores precisos. A 1366 × 768 permite ver al menos cuatro pistas y editar sin cubrir el transporte.

### Construye por etapas y verifica audio en cada una

1. **Instrumento local.** Desbloquea audio al interactuar. Mapea las teclas físicas de una fila a teclas blancas y las intermedias a negras, con etiquetas visibles y distribución reasignable para teclado español. Cambia octava, intensidad y sustain. Soporta acordes, clic, pads de batería y MIDI opcional si está disponible. Ignora autorepeat, libera notas al perder foco o desconectar el dispositivo e incluye botón de pánico. Al escribir un nombre desactiva los atajos musicales.
2. **Instrumentos y sonidos.** Piano acústico, bajo eléctrico, guitarra y batería con muestras reales autorizadas para redistribución web. Incluye varias alturas y capas de intensidad donde sean pertinentes, envolventes, fundidos y liberaciones creíbles. Añade sintetizador y sampler para sonidos del usuario. Precarga el instrumento activo, comparte un manifiesto de versiones y limita memoria y polifonía. Si faltan muestras usa un instrumento sintético claramente identificado y deja la parte acústica pendiente. Aporta el importador y documenta los derechos de cada banco.
3. **Grabación y edición.** Transporte con play, pausa, stop, grabar, cuenta de entrada, metrónomo, tempo, compás, bucle y posición. Ocho pistas como mínimo por proyecto. Graba eventos de teclado editables y audio en pistas distintas. Piano roll con crear, mover, estirar, borrar, velocidad, selección múltiple, zoom, snap y cuantización opcional con intensidad. Conserva el timing original. Recorta, divide, duplica, desplaza y funde clips sin modificar la fuente. Ofrece varias tomas, overdub y deshacer/rehacer por autor.
4. **Audio real.** Solicita permiso solo al elegir grabar o transmitir. Selección de entrada disponible, prueba de nivel, aviso de saturación, forma de onda calculada del audio y monitorización local apagada inicialmente para evitar acople. Permite guitarra, voz o percusión por micrófono o interfaz. Ofrece calibración de desfase y ajuste manual de la toma en milisegundos. Maneja permiso denegado, dispositivo retirado, grabación interrumpida y falta de espacio. Poder tocar instrumentos virtuales sin micrófono es obligatorio.
5. **Mezcla y entrega.** Ganancia, paneo, mute, solo, medidores reales, envío a reverb y delay, master con margen y aviso de clipping. Guarda proyecto con historial, reabre y exporta WAV estéreo, pistas aisladas y MIDI de las pistas de notas. Incluye colas de efectos y excluye metrónomo y preescucha de la exportación. Prueba el archivo decodificándolo y midiendo canales, duración, señal y silencios previstos.
6. **Colaboración.** Roles de propietario, editor y oyente. Todos ven posición, selección de pista, quién graba y estado de carga de muestras. Pueden tocar instrumentos distintos y grabar al mismo tiempo. Permite armar pistas independientes. Evita que dos personas sobrescriban la misma toma. Las ediciones simultáneas en pistas distintas deben combinarse. Para conflictos sobre el mismo clip usa revisión y recuperación como copia. Nunca borres el trabajo ajeno al deshacer.
7. **Juego opcional.** Una persona graba dos compases de cualquier sonido propio, otra los convierte en percusión y una tercera añade una parte instrumental. Al final, alterna entre la primera toma y la mezcla colectiva. Incluye modo libre sin reloj, puntuación ni obligación de terminar. Las votaciones del hub no interrumpen una grabación activa.

### Resolver el problema de tocar juntos por internet

Distingue cuatro recorridos en la interfaz. No prometas simultaneidad perfecta. Mide latencia, variación y deriva. Enseña qué está escuchando el usuario y permite cambiar de modo.

| Modo | Comportamiento esperado |
| --- | --- |
| Tocar en directo | El instrumento propio suena localmente de inmediato. Se envían eventos con instante, secuencia, instrumento, nota, intensidad y duración o liberación. Cada receptor reproduce con su banco precargado y un buffer breve ajustable. Recupera notas perdidas o atascadas. |
| Jam sincronizada | Todos comparten el transporte. Programa eventos remotos para el próximo pulso, compás o vuelta elegida. Muestra una cuenta de entrada y qué parte se incorporará en la vuelta siguiente. Nunca cuantices destructivamente sin permiso. |
| Grabación conjunta | Cada navegador captura su pista local contra la misma línea de tiempo. Alinea las tomas por posición musical y compensación de dispositivo. Sube fragmentos reanudables con identificadores únicos. La hora de llegada al servidor no determina la posición del clip. |
| Audio en vivo | WebRTC opcional para oír micrófonos e instrumentos conectados. Separa esta señal del máster y de la toma local de alta calidad. Incluye mute, fin de transmisión, indicadores y gestión de eco. Si la red exige TURN sin configurar, explica la limitación y conserva la grabación por pistas. |

Usa el reloj de audio de Web Audio para programar sonido y una correspondencia estimada entre reloj del servidor, reloj monotónico local y AudioContext.currentTime. Reestima con varias muestras de ida y vuelta. Usa ticks musicales y un mapa de tempo versionado. Programa el arranque común ligeramente en el futuro tras confirmar recursos listos. Usa una ventana de planificación anticipada. La animación dibuja el estado del transporte, nunca lo gobierna. Ajusta deriva gradualmente y resincroniza en un límite musical tras suspensión. Usa AudioWorklet si necesitas captura precisa de PCM. Evita procesar audio pesado en el hilo de interfaz.

Almacena metadatos y revisiones en la base de datos. Guarda audio en almacenamiento privado con adaptador local, acceso autorizado y cuotas. Conserva temporalmente tomas pendientes en el dispositivo, ofrece recuperación y elimina copias conforme a la política visible. Nunca grabes automáticamente la voz de otro. Distingue compartir, permitir exportación y publicar. Solicita permiso de cada colaborador antes de incluir sus grabaciones en una exportación compartida. Cambiar de sala detiene micrófono y transmisión. Conserva el proyecto aunque termine el grupo.

### Prueba decisiva del estudio

- A toca con teclado, B graba una fuente de audio y C edita una pista previa. Los tres escuchan un bucle de ocho compases, B repite una toma y el grupo elige la anterior. C se reconecta y recupera el mismo proyecto. Exportan, cierran y vuelven a abrir.
- Usa impulsos de prueba en posiciones conocidas para medir alineación, sin necesitar una canción. Verifica 10 minutos de bucle, cambio de tempo, pérdida de foco, salida y reingreso. Fija como objetivo inicial un error de alineación de hasta 20 ms en la mezcla de fuentes de prueba calibradas. Reporta errores p50, p95 y máximo. Esto no mide la latencia acústica de tocar en vivo.
- Simula 30, 80 y 150 ms de RTT. Separa retardo local, llegada de eventos, jitter, desfase de pistas almacenadas y latencia real de micrófono. Indica qué pudo medirse. Si solo probaste audio virtual, deja la prueba con dos equipos, auriculares e interfaces reales como pendiente.

## 5. Hito C | Quinta Cuerda • FPS acrobático • 2–8 más práctica

Diseña una fantasía de movimiento propia. Una ciudad vertical de talleres de cometas y tranvías aéreos, azoteas de cerámica, toldos tensados y grúas pintadas. Personajes de siluetas marcadas, sombreado por bandas, estelas cortas dibujadas a mano y animación expresiva. El gancho es encadenar un balanceo, soltar en el instante preciso, acertar en el aire y salir con el cargador lleno.

### Reglas obligatorias

- 100 de vida. Impacto en cabeza quita 100. Impacto en cuerpo quita 50. Sin multiplicadores ocultos, armadura, caída de daño con distancia ni regeneración durante la vida. Un disparo de precisión puede eliminar y dos impactos de cuerpo eliminan.
- Armas iniciales de accionamiento manual, rifle de precisión con mira y pistola de precisión con amartillado manual. Ambas tienen cinco disparos y la misma regla de daño. Diferéncialas con óptica, manejo, cadencia y recuperación. Mantén el límite de cinco por vida entre cambios de arma mediante un contador compartido. Esta es una decisión de balance ajustable.
- Cada disparo válido consume uno, incluso si falla. Cada baja confirmada por el servidor restablece exactamente cinco al instante, incluso si fue la última bala. Se puede encadenar una racha indefinida sin recarga. Una asistencia, impacto sin baja o caída propia no rellena. La racha termina al morir. Permite recarga manual y automática al agotar si el disparo no eliminó.
- Orden atómico de resolución para hitscan: validar, descontar, resolver daño, acreditar baja una sola vez, rellenar si corresponde y solo entonces decidir recarga. El rearme entre tiros sigue vigente aunque se rellene el contador. Impide duplicación por reintentos o eventos de otra vida.
- Ensayos obligatorios con cinco fallos, cuatro fallos y headshot, dos impactos de cuerpo, tres bajas consecutivas, disparo en recarga, cambio de arma, dos jugadores sobre el mismo objetivo y mensaje duplicado. Muestra el contador antes y después en las pruebas.

### Movimiento y trickshots

- Gancho de anclaje visible, cuerda que conserva impulso tangencial, salto de pared, deslizamiento, control aéreo limitado, impulso de salida y reenganche. En el suelo enseña alcance y superficie válida. En el aire permite ver por dónde saldrás. La cuerda no atraviesa edificios. Resuelve obstrucciones y evita aceleración infinita. Expón gravedad, aceleración, longitud y topes en configuración.
- Primera arena con anillo exterior para ganar velocidad, patio central para duelos aéreos y rutas bajas de recuperación. Segunda arena con un vacío central, puentes, azoteas escalonadas y rutas alternas. Diseña tres líneas de trickshot reproducibles en cada una. Comprueba que nadie domine todos los puntos de aparición desde una posición.
- Reconoce en servidor tiempo en el aire, giro acumulado con límite contra movimientos artificiales, rebote de pared, distancia y tiempo desde soltar cuerda. Premia estilo con marcador y repetición breve, sin alterar daño. Incluye práctica contra blancos móviles, todos contra todos y duelo por equipos.
- Prioriza baja latencia de entrada, visibilidad y sensación de impacto. FOV, sensibilidad al apuntar y reducción de balanceo configurables. Distingue cuerpo, cabeza y recarga instantánea por animación y audio. Los efectos nunca tapan la mira. Permite desactivar sacudidas y destellos.
- Servidor autoritativo, predicción y reconciliación de movimiento, interpolación remota e historial acotado de hitboxes para compensación de latencia. Valida tiempo, trayectoria, cadencia, oclusión y zona de impacto. Prueba la cuerda y disparos en movimiento a distintos RTT. Usa repeticiones derivadas de estados confirmados.

**Prueba central de integración.** Tres amigos guardan su sesión musical, cambian juntos al FPS y vuelven al mismo proyecto. No quedan micrófonos, sonidos ni punteros capturados por la experiencia anterior. Si hay una subida pendiente ofrece esperar o preservar una copia recuperable. La salida del líder no elimina el proyecto ni transfiere su propiedad.

## 6. Hito D | Hub y experiencia social completos

### Dirección de producto y diseño

La primera pantalla debe responder “¿quién está conectado?”, “¿a qué podemos jugar juntos?” y “¿cómo entro?”. Diseña para alguien que viene a jugar. Evita una portada de marketing, panel administrativo, métricas ornamentales, carruseles vacíos y botones sin acción.

- Crea una composición propia con navegación compacta, área protagonista basada en una escena real del juego, presencia de amigos visible y una barra de grupo persistente que pueda minimizarse. En una pantalla de 1366 × 768 debe ser posible jugar o invitar sin desplazarse.
- Cuando existen dos títulos, da a ambos espacio suficiente para mostrar sus diferencias. No repitas tarjetas para llenar filas. A medida que crezca el catálogo activa búsqueda y filtros por tamaño de grupo, duración, género, dispositivo, cooperativo o competitivo. Ordena primero los títulos compatibles con el grupo actual.
- Da a cada juego portada original, captura real, descripción en una frase, jugadores, duración aproximada, controles, privacidad y acciones para jugar, invitar o practicar cuando aplique. Usa datos reales o elimina el dato. No simules popularidad, partidas activas, reviews ni amigos.
- Diseña estados de primera visita, usuario recurrente, grupo reunido, sin amigos conectados, invitación caducada, sala llena, conexión lenta, carga fallida y servicio degradado. Cada estado ofrece una salida útil.
- Unifica tipografía, navegación, ajuste de volumen, accesibilidad y menú de salida. Permite que paleta, HUD, cámara, animación y sonidos cambien dentro de cada juego. Usa transiciones cortas y deliberadas. Libera el foco de teclado y el puntero al abrir el menú. En multijugador aclara que la partida continúa.
- Prueba a 1280 × 720, 1366 × 768, 1920 × 1080 y en un ancho móvil de 390 px. Revisa contraste, foco visible, zoom, navegación por teclado, reducción de movimiento, mensajes sin depender del color, volumen y silencio. Incluye una ayuda contextual breve que se pueda volver a abrir.

### Identidad y relación entre jugadores

- Invitado inmediato con apodo y avatar original. Permite convertir la sesión a cuenta persistente conservando progreso y amigos de forma transaccional. Implementa un método de autenticación mantenido que funcione en local. Separa nombre visible, identificador público único e identidad interna. Explica cómo recuperar una cuenta y las limitaciones de invitado.
- Perfil, favoritos, recientes, estadísticas por juego y logros derivados de eventos verificados. Solicitudes de amistad por identificador, aceptar, rechazar, eliminar, bloquear, silenciar y reportar. Maneja solicitudes cruzadas. No reveles datos privados en búsquedas.
- Desde un amigo muestra “Unirme”, “Pedir acceso”, “Esperar siguiente ronda” o un motivo claro según privacidad, fase, cupo y compatibilidad. Tras un bloqueo deja de mostrar presencia e invitaciones a la persona bloqueada. No filtres salas privadas en búsquedas.
- Ofrece salas públicas, solo amigos y por invitación. Define de quién deben ser amigos. Implementa código corto, enlace copiable, vencimiento, revocación, control de intentos y validación de permisos al entrar. Procesa el último asiento de forma atómica. Una invitación no garantiza cupo.
- Permite listo, cambiar opciones, expulsar con motivo, transferir liderazgo y volver al grupo. Si se va el líder, concede un periodo de gracia y elige sucesor de forma determinista. Un líder de grupo no adquiere poderes sobre salas ajenas.
- Votación de siguiente juego con propuestas compatibles, plazo, desempate anunciado y opción de salir. Reserva plazas para el grupo antes de moverlo. Si falla una carga, conserva el grupo y ofrece reintentar o volver. Impide iniciar dos partidas por doble clic.
- Incluye mensajes rápidos y reacciones. Deja chat libre público, voz abierta y publicación de contenido para una fase con moderación adecuada. Implementa una cola privada de reportes con acceso restringido y un procedimiento local para revisarla.

## 7. Arquitectura para incorporar juegos independientes

Si partes de cero, usa TypeScript con tipos estrictos, pnpm workspaces, React y Vite para el hub, Node.js con un servidor de salas WebSocket como Colyseus, PostgreSQL para datos persistentes y Playwright para flujos de navegador. Web Audio y Canvas 2D para el estudio y Three.js para el FPS son puntos de partida. Elige una solución de física compatible con servidor después de probar los tiros. Respeta tecnologías existentes que cumplan los requisitos. Verifica compatibilidad de versiones, conserva el lockfile y documenta decisiones que afecten a futuras integraciones.

Empieza con un backend modular y un proceso de simulación separable. Una instancia local es suficiente para el primer lanzamiento de desarrollo. Mantén estados efímeros de partida en memoria y registra resultados persistentes de forma idempotente. No escribas cada frame en la base de datos. Documenta qué ocurre al reiniciar el servidor. Añade coordinación distribuida solo al necesitar múltiples instancias.

Organización orientativa si el repositorio está vacío:

- apps/web — navegación, cuentas, grupo, vistas de sala y carga de juegos.
- apps/server — API, identidad, presencia, permisos, salas, simulaciones y persistencia.
- packages/contracts — esquemas de mensajes versionados, validación y códigos de error.
- packages/game-sdk — ciclo de vida, servicios autorizados y utilidades de prueba.
- packages/ui — componentes compartidos del hub y overlay.
- games/studio16 y games/fifth-line — cada uno con manifest, client, server, shared, assets y tests.
- tests/e2e, infra y docs — pruebas entre juegos, entorno local y guías.

### Contrato de un juego

Implementa los contratos y úsalos de verdad en ambos juegos. El catálogo se deriva de un registro validado. Agregar un tercer juego debe requerir su módulo y registro, sin condicionales por título en perfiles, grupos o navegación.

- Manifest con id estable, versión, compatibilidad de protocolo, metadatos localizados, arte, género, jugadores, dispositivos, capacidades, permisos, entrada tardía, modo espectador, opciones validadas, estado de publicación y entradas separadas para cliente y servidor.
- Ciclo cliente con precarga y progreso, montaje, entrada, restauración, cambio de tamaño, gestión de foco, salida y destrucción. Al cambiar de título libera listeners, timers, workers, audio, puntero, buffers, texturas y contextos gráficos propios. Descarga solo el motor del juego seleccionado.
- Ciclo servidor con creación, autorización, acciones validadas, actualización por tick o evento, vista filtrada por jugador, reconexión, resultado y cierre. Proporciona al juego acceso limitado a identidad pública, reloj y eventos. Mantén credenciales y reglas privadas fuera del bundle web.
- Genera una plantilla mínima de desarrollo excluida del catálogo público, pruebas de contrato y una guía para añadir un juego. Demuestra el registro de la plantilla en un test.
- Distingue juego nativo, integración autorizada mediante SDK y enlace a un título externo. Para juegos de terceros exige licencia y permiso de integración. Si un título solo permite enlace, indica que abre fuera y qué funciones se pierden. Nunca prometas que el grupo entra en el mismo servidor si el tercero no lo admite. Para código externo aislado usa origen separado, sandbox y mensajes con origen, esquema y permisos verificados. Excluye carga arbitraria de código en la primera versión.

### Red y seguridad operativa

- Usa HTTP para operaciones persistentes y conexión en tiempo real para presencia y partida. Define estados, transiciones legales y errores recuperables. Valida en servidor identidad, pertenencia, rol, fase, tipos, rangos, tamaño y frecuencia de cada acción. Controla duplicados, entradas caducadas y dos pestañas con la misma sesión.
- Para dibujo o cartas usa eventos, revisiones, confirmaciones y snapshots por destinatario. Para simulación usa paso fijo, secuencias de entrada, snapshots medidos e interpolación. Ajusta frecuencias por juego según pruebas. Mantén render y simulación independientes.
- Implementa heartbeat, reconexión con espera creciente, ventana inicial de 30 segundos para reservar plaza y restauración desde estado autorizado. No reinicies relojes por refrescar. Tras vencer el plazo, define sustitución, abandono o espectador por juego. Rechaza mensajes retrasados de partidas anteriores.
- Separa resultados de recompensas. Usa una clave única por partida, jugador y concepto para impedir escrituras dobles. Prueba reintentos tras fallo de persistencia. Conserva amistades, favoritos y resultados al reiniciar.
- Usa sesiones seguras, comprobación de origen, autorización por recurso y protección de operaciones de escritura. Aplica límites a invitaciones, búsquedas, mensajes y archivos. Escapa nombres y texto libre. Evita tokens, dibujos, audio y datos personales en logs. Configura secretos por entorno y aporta .env.example sin claves reales.
- Incluye logs con identificadores de correlación, health checks y métricas de salas, latencia, reconexiones, fallos de carga, duración de tick y resultados. Registra los eventos necesarios para medir tiempo hasta jugar, éxito de invitaciones, revancha y cambio de juego en grupo. No añadas seguimiento externo por defecto.

## 8. Hito E | Juegos adicionales con identidad propia

Orden sugerido tras A–D. Prioriza primero la tripulación cooperativa. Cada sección es un encargo independiente que puedes ejecutar si te pido directamente ese título. Reutiliza grupo, invitaciones, accesibilidad y pruebas. Diseña un recorrido completo antes de sumar mapas. Mundo abierto queda explícitamente fuera del alcance actual.

### E1. Turno de vuelo • simulador de tripulación • 1–8

Construye un avión regional ficticio pilotable con cabina interactiva 3D, dos asientos de mando ocupables y cabina de pasajeros conectada. Realismo visual selectivo, paneles con desgaste localizado, instrumentos legibles, luz de amanecer que recorre el tablero al virar y meteorología visible. Diseña procedimientos de juego originales y simplificados. Esta experiencia de entretenimiento no sirve como instrucción aeronáutica.

**La primera misión.** Dos amigos despegan de un aeropuerto insular y se dirigen a una ciudad entre montañas. En crucero, un fallo intermitente de radio coincide con un cambio de clima. La tripulación contrasta información desde puestos distintos, elige entre continuar o desviarse y prepara la cabina para aterrizar. El desenlace muestra cómo influyeron sus decisiones en tiempo, combustible, comodidad y coordinación. Una segunda partida puede transcurrir sin emergencias. Incluye vuelo libre en rutas delimitadas, misiones y escenarios personalizados.

| Puesto | Qué controla | Cómo colabora |
| --- | --- | --- |
| Piloto a los mandos | Cabeceo, alabeo, guiñada, potencia, rodaje, frenado y aproximación | Sigue el plan compartido, confirma cambios y puede ceder el mando. |
| Copiloto | Segundo juego de mandos funcional, navegación, instrumentos, radio, listas y piloto automático | Contrasta lecturas, propone desvíos, acepta el control y puede pilotar cualquier tramo. |
| Técnico de sistemas | Paneles ficticios de energía, comunicaciones, sensores y diagnósticos | Distingue avería real de indicación errónea, asigna recursos y verifica si el servicio volvió. |
| Técnico de operaciones | Consumo, autonomía proyectada, carga, meteorología y aeropuertos alternativos | Compara rutas con reservas distintas. Si falta combustible, coordina un desvío o escala. El avión no se rellena mágicamente en vuelo. |
| Jefe y auxiliares de cabina | Zonas de pasajeros, servicio, incidencias, equipaje, anuncios y preparación de cabina | Organizan tareas por filas, reportan anomalías, suspenden servicio ante turbulencia y confirman estado a los pilotos. |

- Dos pilotos ven el mismo avión. Un único jugador posee los ejes de vuelo en cada instante. Implementa “Tú tienes el control” y “Yo tengo el control” con aceptación, indicador en ambos paneles, registro y transición suave. Si se desconecta quien vuela, activa asistencia temporal y ofrece el mando al otro. Los interruptores y selectores compartidos se sincronizan por separado y muestran quién los cambió.
- Aplica fuerzas simplificadas de sustentación, empuje, resistencia, gravedad, viento y contacto con suelo. Incluye pérdida de velocidad, inercia, consumo y configuraciones de asistencia. Teclado, mouse y mando reasignables. Palanca, pedales, aceleradores, flaps, tren, frenos, compensador, luces, pantallas de actitud, velocidad, altitud, rumbo, mapa, radio y piloto automático deben mover el sistema correspondiente. Haz ampliables los paneles. No coloques interruptores aparentemente utilizables que no hagan nada.
- Implementa un modelo común de sistemas con dependencias y fallas causales. Ejemplo de juego: la radio queda muda, el técnico observa que el canal de audio perdió energía, el copiloto ve que el navegador sigue activo y el personal de cabina confirma que los altavoces tampoco funcionan. Resolver el problema debe restaurar esos sistemas y verse en cada puesto. Variantes con sensor incoherente, combustible limitado y mal tiempo. Usa semillas reproducibles, dificultad y frecuencia configurables.
- Asegura decisiones significativas entre incidentes. Tripulantes de cabina pueden planear servicio, atender peticiones y descubrir problemas antes de una alarma. Evita convertirlos en espectadores o asignar mantenimiento técnico obligatorio a pasajeros. Ofrece mensajes rápidos y confirmaciones visuales para completar la misión sin voz.
- Con dos personas, ambas pueden pilotar y asistentes virtuales cubren puestos vacíos. Con tres o más, deja elegir y cambiar roles con traspaso del estado. Permite varias personas en cabina. Si alguien entra tarde recibe contexto. Cada rol tendrá objetivo, herramientas, información propia y resultados en el informe colectivo.
- Primera entrega vertical: una aeronave terminada, dos aeropuertos principales y uno alternativo, ruta corta de 12–18 minutos, clima configurable, rodaje a estacionamiento y tres incidentes independientes. Demuestra vuelo normal, cambio de piloto durante viraje, pérdida del líder, avería de radio con reparación, desvío por combustible y aterrizaje con dos y seis jugadores. Verifica que todas las estaciones reflejan las consecuencias de la misma decisión.

### E2. Cielo partido • Jet Wars • 2–12 y práctica

Combate aéreo arcade 3D en un archipiélago acotado. Estelas que describen curvas, nubes volumétricas escalables, contraluz y aviones de siluetas distintas. Evita depender de etiquetas para entender la orientación. Ofrece cámara trasera, cabina, vistazo atrás, horizonte estable opcional y ayudas de seguimiento.

- Tres jets ficticios con compromisos distintos entre giro, aceleración y resistencia. El jugador administra velocidad, altura, impulso y enfriamiento. Controles asistidos con mouse, teclado y mando y opción de vuelo manual. Incluye práctica en puertas aéreas, duelos, equipos y escolta de una aeronave de carga.
- Diseña dos arenas con referencias de escala y rutas de distinta altura. Usa cañón arcade, proyectiles guiados con aviso legible y contramedidas de juego. El servidor valida trayectorias, colisiones, puntuación y reapariciones. Sin ventajas de pago.
- Prueba persecución a gran velocidad, entrecruce frontal, límites del mapa, orientación tras reaparecer y colisiones bajo latencia. Comparte matemáticas y herramientas de vuelo con E1 solo donde sirvan a ambos. El control de un jet debe sentirse distinto al de un avión de pasajeros.

### E3. Distrito de lluvia • FPS realista compacto • 2–10

Partidas cortas en una terminal portuaria al amanecer y una estación ferroviaria tras la lluvia. Materiales físicamente coherentes, señalización local inventada, reflejos selectivos, interiores con exposición controlada, distancias legibles y audio espacial por superficies. Crea modelos y animaciones originales para manos, desplazamiento, apuntado y recarga. Evita cubrir una escena vacía con niebla y posprocesado.

Diseña un 3v3 o 5v5 con objetivo móvil de captura y partidas por equipos. Tres equipamientos con peso, recuperación y alcance distintos. Práctica en solitario. Servidor autoritativo para disparos, daño y objetivos. Comparte infraestructura de red con Quinta Cuerda, conserva reglas y movimiento independientes. Antes de un segundo mapa valida una ruta exterior, una interior, oclusión, visibilidad a contraluz, animaciones en primera y tercera persona, audio y rendimiento en calidad media.

### E4. Banco de pruebas • tres juegos de ingeniería

Todos permiten cooperar en una máquina o competir con el mismo presupuesto, objetivo y condiciones iniciales. Bucle común de diseñar, simular, inspeccionar telemetría, modificar y comparar intentos. Guarda planos versionados, historial de pruebas, fantasma del intento anterior y tabla de resultados reproducible. Incluye modo manual, automatización visual y código opcional. Las primeras misiones se pueden resolver sin programar.

1. **Apogeo • cohetes 3D.** Ensamblaje modular por anclajes, simetría, masas, etapas, energía y control. Visualiza centro de masa y trayectoria prevista con incertidumbre. Misiones ficticias de alcanzar una altura, liberar una cápsula científica y recuperar una carga en una plataforma. Un amigo puede pilotar mientras otro supervisa telemetría. Compara precisión, gasto y recuperación. Física de juguete orientada al juego.
2. **Taller de pista • autos 3D.** Chasis, ruedas, motor, transmisión, suspensión, relación de marchas y distribución de masa con efectos observables. Ensayos de aceleración, velocidad punta, frenado, eficiencia con energía fija, subida y vuelta cronometrada. Separa récord de velocidad de mejor rendimiento. Superpone curvas de dos diseños e identifica el punto donde uno gana ventaja. Misma pista, semilla y condiciones en competencia.
3. **Pulso lógico • circuitos pixel art.** Editor de cuadrícula con cables, interruptores, puertas lógicas, sensores, memoria, temporizadores, contadores, actuadores y microcontrolador ficticio. Paso a paso, pausa, reloj ajustable y analizador de señales. Misiones de semáforo, ascensor y clasificadora de paquetes. Permite diagnosticar bucles, entradas flotantes y pulsos perdidos. Usa pruebas ocultas con entradas distintas para validar la solución.

Implementa un lenguaje pequeño interpretado con la misma semántica para bloques y texto. Solo permite leer sensores del juego, evaluar operaciones acotadas y escribir actuadores autorizados. Sin eval, acceso al host, red o archivos. Limita memoria, instrucciones por tick y tamaño. Un programa defectuoso debe detener únicamente su controlador e indicar línea, señal y tick. Comprueba que una solución manual y otra programada pueden alcanzar el mismo objetivo y que el código de un jugador no congela la sala.

### E5. Pacto de los ríos • estrategia urbana 3D • 2–8

Cámara elevada en tres cuartos, desplazamiento por borde opcional, zoom continuo y enfoque rápido en aliados. Casas con tejados de barro, terrazas de cultivo, canales, barcazas y talleres que cambian de actividad según producción. Debe ser posible leer la economía mirando la ciudad. Usa iconos y patrones además del color para facciones.

- Elegir entre administrar juntos una ciudad con responsabilidades compartidas, formar equipos de ciudades o competir todos contra todos. Mapa finito con río, puentes, rutas y recursos asimétricos. Fase inicial de expansión, especialización, negociación y carrera final. Objetivo visible desde el inicio y duración ajustable.
- Población, vivienda, alimentos, madera, piedra, tesorería, caminos, productividad y mantenimiento del ejército. Cada recurso tiene fuentes, destinos y un historial comprensible. Milicia, exploración, defensa y control territorial simplificados. Niebla de guerra calculada por servidor.
- Tratados reales con oferta, contraoferta, firmas, duración, vencimiento, cancelación y consecuencias. Comercio por envíos, derechos de paso, defensa mutua y alianzas con reglas de victoria explícitas. Impide gastar recursos dos veces. Ejemplo jugable: una ciudad aporta piedra para construir un puente a cambio de paso libre por cinco minutos. Al expirar, cambian rutas y permisos.
- Victoria por prosperidad, construcción de una obra común o dominio de objetivos según la sala. Define empate y recuperación tras desconexión. Prueba una victoria sin combatir, una disputa sobre un puente y la ruptura de un tratado durante un envío. Guarda y reanuda partidas privadas por acuerdo.

### E6. Aleta a la vista • supervivencia asimétrica • 2–10

Estética 3D de bloques tallados, mar transparente y arrecifes con cambios de profundidad visibles. Un amigo controla el tiburón y los demás reparan boyas para llamar a un barco de rescate. El tiburón percibe vibraciones, tiene impulso limitado y debe decidir entre patrullar y perseguir. Los nadadores pueden distraer, auxiliar y usar balsas deteriorables. El sonido del motor ayuda a escapar y delata la posición. Ajusta objetivos al número de jugadores, rota el tiburón y permite elegirlo en privado. Incluye dos mapas, final por rescate o captura y una actividad de observación para eliminados que no revele posiciones ocultas. Prueba especialmente el 1 contra 1.

### E7. Último compás • combate lateral 2D • 1v1 y sala de amigos

Sprites originales dibujados a mano, poses de anticipación legibles, escenarios con profundidad y efectos de impacto breves. Cuatro luchadores con alcance, movilidad, defensa y ritmo diferentes. Golpes altos y bajos, bloqueo, agarre, contraataque, combos y remate estilizado. Define startup, actividad y recuperación en datos. Entrenamiento con historial de inputs y visión opcional de hitboxes. Torneo privado, espectador con cola y revancha. Simulación determinista a 60 ticks, predicción y rollback con snapshots. Comprueba desincronización mediante hashes de estado, restauración, entradas simultáneas y ausencia de efectos duplicados. Termina primero un duelo entre dos personajes con animaciones completas.

### E8. Costa abajo • carreras arcade • 2–8

Dos circuitos costeros con rutas arriesgadas y trazada alternativa, derrape, rebufo, contrarreloj, checkpoints ordenados y fantasma personal. Permite usar diseños compatibles del taller en salas personalizadas con reglas comunes. Proporciona autos originales listos para competir sin pasar por el taller. Verifica vueltas inválidas y llegada cerrada bajo latencia.

### E9. Otros títulos que se conservan

Mantén en backlog Sobremesa orbital, cartas con manos privadas y negociación de rutas, Cabina improvisada para doblar clips originales con permiso y Jardín compartido para pintura y puzles cooperativos. Conserva también los dos diseños detallados al final del documento. No generes tarjetas de títulos futuros en el catálogo activo.

## 9. Calidad exigida a cada juego

- Debe entenderse qué hacer en los primeros 30 segundos. Ofrece práctica, ayuda breve o contexto dentro del escenario. La primera acción válida genera respuesta visual inmediata. El cierre explica qué pasó y permite volver a jugar con un clic.
- Define tres decisiones que cambien el resultado o la diversión. Si tras tres partidas solo cambia el color o el escenario, revisa reglas, contenido y variación. Evalúa por separado si funciona con el mínimo y el máximo de jugadores.
- Crea arte coherente dentro de cada título. Trabaja siluetas, materiales, composición, iluminación, profundidad, animaciones de entrada y salida, partículas con propósito, tipografía y legibilidad durante la acción. Usa primitivas como base de modelado y termina su apariencia. Evita cubos de prueba, fondos vacíos y portadas que prometan gráficos ajenos al juego.
- Incorpora efectos originales o con licencia para acciones, aciertos, errores, transiciones y cierre. Controla mezcla, evita saturación y respeta preferencias del navegador. Mantén una lista de procedencia, licencia y atribución de recursos. Si no hay herramientas artísticas externas, crea recursos originales con SVG, geometría, materiales y animaciones procedurales.
- Realiza al menos dos pasadas de revisión visual con capturas reales. Primero corrige jerarquía y composición. Luego revisa movimiento, respuesta al input, tiempos muertos y claridad de los estados. Documenta qué cambió. Una captura bonita por sí sola no demuestra que el juego sea divertido.

### Revisión de arte obligatoria antes de ampliar contenido

Haz una escena pequeña con calidad final antes de multiplicar escenarios. Elige el encuadre que realmente verá el jugador y termina esa vista con los controles activos. Usa los siguientes pasos para cada título.

1. En docs/art/<id>.md define lugar, oficio o cultura que inspira el mundo, hora del día, materiales, paleta, proporciones, formas dominantes, escala, reglas de iluminación, tipografía, movimiento y sonido. Indica tres cosas que solo pertenezcan a ese universo. Dibuja o construye una prueba de composición propia y compara con el resultado en el motor.
2. Construye una biblioteca de piezas con variaciones diseñadas. Crea al menos un objeto protagonista, tres elementos que expliquen la función del lugar y detalles de uso humano. En Estudio 16, por ejemplo, el piano tiene el barniz gastado en el borde, la banqueta proyecta sombra sobre la alfombra y los cables llegan a entradas concretas. Usa detalle donde el jugador mira. Respeta zonas de descanso visual.
3. Para pixel art fija resolución virtual, cuadrícula, densidad, rampas de color y reglas de contorno. Usa escalado entero cuando sea posible, filtrado de vecino más cercano y alinea sprites para evitar parpadeos. No pixeles una ilustración al final para simular el estilo. Para realismo revisa escala, biseles, UV, rugosidad, sombras de contacto y continuidad entre animaciones. Para cartoon comprueba las siluetas en movimiento con efectos desactivados.
4. Evita el aspecto genérico de plantilla. Nada de la misma retícula de tarjetas redondeadas para todo, bordes luminosos por defecto, fondos morado-azules intercambiables, emojis como arte principal, textos promocionales vacíos, barras decorativas, HUD idéntico en todos los géneros o iconos de familias incompatibles. La forma sigue a la tarea. El instrumento, el parabrisas o la arena deben dominar la pantalla correspondiente.
5. Captura la misma vista durante bloqueo de formas, iluminación y pasada final. Adjunta una hoja de comparación con pantalla inicial, acción ordinaria, máxima actividad, estado de error y final. Revisa un clip de 15 segundos a velocidad normal y fotograma a fotograma si hay herramientas disponibles. Corrige deslizamiento de pies, colisiones visuales, clipping, ruido, falta de peso y animaciones sin anticipación. Registra problemas concretos y muestra el antes y el después.
6. Haz tres pruebas de lectura. A tamaño miniatura debe identificarse la actividad. En escala de grises debe distinguirse el foco. Al ocultar el logotipo debe reconocerse qué título es. Comprueba en un playtest humano si una persona identifica dónde interactuar en cinco segundos. No inventes resultados ni te autoasignes una puntuación de satisfacción. Si falta arte esencial, marca la entrega como prototipo jugable y lista exactamente las piezas pendientes.
7. Toma las portadas de escenas alcanzables en la versión entregada. Si utilizas herramientas generativas, revisa perspectiva, continuidad de sprites, proporciones y legibilidad dentro del motor. Nunca incrustes una imagen plana de una interfaz como si sus controles funcionaran.

## 10. Verificación antes de declarar una entrega

Ejecuta pruebas automatizadas y abre la aplicación. Usa perfiles independientes con almacenamiento separado, servidor real y base de datos de prueba. Los mocks son útiles para pruebas unitarias. El recorrido integral debe pasar sin ellos.

| Escenario | Evidencia esperada |
| --- | --- |
| Instalación limpia | Comandos reproducibles, migraciones, arranque, build de producción y prueba del build servido. |
| Invitación | A crea sala, B entra por enlace, C por código. Todos ven la misma lista. Enlace revocado y sala llena dan respuestas útiles. |
| Privacidad | Un usuario bloqueado no ve presencia restringida ni entra por un enlace viejo. Un espectador no recibe información secreta. |
| Concurrencia | Dos clientes disputan la última plaza, solo uno entra. Doble inicio, doble voto y reenvío de resultado tienen un único efecto. |
| Resiliencia | Refrescar, desconectar, volver tras 10 segundos, agotar la reserva y cerrar la pestaña del líder. Nadie queda atrapado. |
| Aislamiento | Dos salas juegan simultáneamente sin mezclar pistas, estados, eventos ni resultados. |
| Continuidad | Tres personas guardan una sesión y completan una partida de FPS, cambian por votación, vuelven al hub y repiten. Verificar miembros, marcadores y persistencia. |
| Recursos | Alternar diez veces entre juegos, revisar memoria, listeners, sockets, audio residual y contextos WebGL. Investigar crecimiento sostenido. |
| Red degradada | Medir con latencia añadida de 150 ms de ida y vuelta, variación y cortes breves. Documentar método y limitaciones de simulación. |
| Compatibilidad | Automatizar al menos Chromium y, si están disponibles, Firefox y WebKit. Distinguir pruebas de motor de pruebas en dispositivos reales. |

Metas iniciales de desarrollo, sujetas a medición: hub interactivo en 3 segundos en conexión de referencia de 20 Mbps y 50 ms de RTT, primera interacción jugable en menos de 10 segundos tras iniciar, 60 FPS a 1080p con calidad ajustable y opción de 30 FPS en equipos modestos. Mide carga en frío y caliente, bytes por juego, tiempos de frame p50/p95 y duración del tick. Informa hardware, navegador, resolución, calidad, render por software si aplica y muestra usada. Si no puedes medir una meta, márcala pendiente.

Ejecuta una prueba local acotada de varias salas simultáneas con clientes sintéticos identificados, sin tocar servicios externos. Informa cantidad, duración, CPU, memoria, errores y latencia observada. No extrapoles capacidad comercial. Distingue pruebas automatizadas de playtests humanos. Deja un guion de 15 minutos para observar a tres amigos sin darles instrucciones adicionales y anotar dónde se pierden, se ríen o piden revancha.

## 11. Entrega y continuidad

Deja el proyecto fácil de correr en Windows 11 con 16 GB de RAM. Evita rutas fijas. Proporciona scripts equivalentes para instalación, servicios locales, migración, desarrollo, pruebas, build y apagado. Cuando sea viable incluye un Play.cmd que compruebe requisitos y abra el hub una vez saludable. Evita reinstalar dependencias y reconstruir todo en cada inicio.

Incluye README con pasos exactos para probar con dos perfiles y con dos PC en la misma red, configuración de host, URL del servidor y requisitos de contexto seguro para funciones que lo necesiten. Explica el despliegue futuro con HTTPS/WSS, servidor persistente de partidas, almacenamiento y copias de seguridad. Mantén la publicación fuera de esta ejecución.

Entrega también arquitectura breve, guía de creación de juegos, registro de recursos, pruebas automatizadas, capturas del hub y de ambos juegos en acción, resultados de rendimiento y estado de avance. Si el repositorio tiene CI, integra los controles relevantes.

La monetización queda para una fase posterior. Conserva un punto de extensión para cosméticos, marcos de perfil y personalización de salas. No introduzcas ventajas competitivas, monedas ficticias sin utilidad, pagos reales ni una tienda vacía.

## Anexo | Diseños de expansión para E9

### Tinta de ida y vuelta • 2–10 personas • ilustración editorial y papel

La diversión está en descubrir cómo cambia una idea al pasar de mano en mano. Cada persona escribe una situación absurda o elige una sugerencia original. Todos trabajan simultáneamente. El servidor distribuye cadenas distintas. Cada turno alterna dibujo e interpretación escrita y enseña solo la última aportación. Evita repeticiones consecutivas del mismo autor. Para dos personas usa un duelo de dibujo e interpretación con consignas secretas del servidor y revelación cruzada. Prueba esa variante por separado.

- Ofrece partida breve y larga, reloj ajustable, modo relajado, preparación anticipada y avance cuando todos terminan. Define qué ocurre si alguien no entrega. Nunca dejes a la sala esperando indefinidamente por un jugador desconectado.
- Crea un lienzo nítido a diferentes densidades de pantalla. Usa coordenadas normalizadas, trazos suaves, varios grosores, borrador, paleta, deshacer, rehacer, limpiar con confirmación y soporte de puntero. Preserva el dibujo al redimensionar y recupera el borrador tras reconectar.
- El servidor cierra cada entrega una vez, limita puntos y bytes por trazo y valida la fase. Ningún cliente recibe el resto de la cadena antes de la revelación, ni siquiera en el JSON.
- La revelación es el momento principal. Presenta la frase original, reproduce los trazos, descubre la interpretación y muestra el cambio más divertido. Sincroniza avanzar, pausa y saltar. Permite reacciones limitadas y votar por la transformación favorita. Resuelve empates y evita votos duplicados.
- Incluye al menos 40 consignas originales variadas en español. Añade un modo de reto en el que cada dibujante recibe una restricción secreta, como dibujar con tres trazos o sin líneas rectas. Revela la restricción junto con la obra. Define cuáles son reglas verificables y cuáles son retos de honor.
- Mantén las creaciones dentro de la sala por defecto. Permite ocultar y reportar una obra. Al terminar, ofrece una postal local de la obra propia. Evita galerías públicas automáticas.
- Verifica partidas de 2, 3 y 6 participantes, rotación con número impar, envío simultáneo, tiempo agotado, reconexión durante dibujo y salida durante revelación.


### Club de las mareas • 1–8 personas • minigolf 3D costero

Crea un pequeño campo artesanal sobre acantilados, muelles y pozas de marea. Madera desgastada, agua turquesa, faro, vegetación movida por el viento, sombras de contacto y banderines legibles. Cada hoyo debe poder reconocerse por su silueta. Define una escala coherente para bola, terreno y obstáculos.

- Apunta arrastrando, ajusta potencia con precisión, cancela sin disparar y ofrece controles equivalentes por teclado. Muestra dirección y primer rebote aproximado. Cámara de preparación, seguimiento amortiguado y vista general recuperable. Evita que muros o vegetación tapen la bola.
- Simula en servidor con paso fijo. Valida turno o condición de reposo, dirección, fuerza y frecuencia. Implementa fricción, pendientes, rebotes, captura según velocidad y distancia, recuperación fuera del campo y detección de bola atascada. Evita atravesar paredes a alta velocidad. El cliente interpola y reconcilia. Nunca acepta una puntuación enviada por el jugador.
- Permite tiros simultáneos con bolas sin colisión entre sí, marcas legibles y opción de atenuar rivales. Tras embocar se puede observar al resto. Define límite de golpes, espera, abandono, empate y revancha.
- Entrega seis hoyos diseñados a mano. El primero enseña a apuntar. El segundo requiere un rebote. El tercero ofrece una curva con peralte. El cuarto cruza un puente móvil. El quinto ofrece un atajo arriesgado sobre agua. El sexto combina una compuerta de marea y dos rutas con distinto riesgo. Señala visualmente los ciclos móviles y ofrece siempre una ruta razonable.
- Implementa ronda rápida de tres hoyos y circuito de seis. Muestra par, golpes, marcador entre hoyos y resultado acumulado. Conserva los eventos del mejor tiro para reproducirlo desde otra cámara al final. Permite saltar la repetición.
- Demuestra que cada hoyo se puede completar con entradas válidas mediante una secuencia de tiros reproducible y prueba manual de cámara y controles. Prueba tiros débiles, extremos, cerca del borde, obstáculos móviles y dos personas golpeando al mismo tiempo. Si un hoyo se siente arbitrario, rediseña la geometría.

## Cierre de cada sesión

**Tu informe final debe decirme** qué puedo jugar hoy, cómo arrancar el proyecto, cómo invitar a otra persona, qué verificaste con clientes independientes, qué problemas siguen abiertos y cuál es el siguiente hito. Si no hubo prueba real de red o navegador, dilo explícitamente. Empieza ahora con la inspección del repositorio y ejecuta el primer recorrido jugable.
