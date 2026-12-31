# Verificación de Ronda

## Catálogo de 17 juegos

En Windows con Node 24.16 y pnpm 10.32.1 pasaron la verificación estricta de TypeScript, el build de producción, **112 pruebas en 14 archivos de Vitest** y **9 pruebas de navegador en Chrome**. Se usó una base de prueba independiente. Los navegadores se ejecutaron en una misma PC.

- [Pruebas del catálogo](../tests/e2e/catalog.spec.ts). Dos perfiles crearon un grupo, entraron juntos a los 17 juegos, votaron los cambios y regresaron al inicio con el grupo intacto. Se comprobó la carga de las fichas, búsqueda sin acentos, filtros, traspaso de mando en vuelo, golpes de minigolf, aceleración, disparo en Distrito y la disponibilidad de un plano guardado al cambiar las reglas del garaje.
- [Simulaciones](../tests/expansion.test.ts). Se crearon partidas con el mínimo y el máximo del manifiesto, se simuló la reincorporación de cada identidad y se leyó su vista. También se probaron aterrizajes con dos y seis personas, averías y desvío, carreras con fantasma, entradas tardías en combate y oclusión. El [ensayo de tiros](../tests/putts.mjs) encontró soluciones de 1, 1, 2, 2, 1 y 2 golpes para los seis hoyos en su reloj de prueba.
- [Quinta Cuerda](art/fifth-line.md). La prueba aislada de renderizado a 1920 × 1080 en una Radeon RX 580 con ocho dianas y giro continuo dibujó 5 136 fotogramas en 36 segundos, con 142,66 FPS de media e intervalo p95 de 7,1 ms. Con el límite activado se midieron 30,00 FPS. En la compilación de producción se abrió y cerró el circuito de seis aros con T y X y se disparó en una partida de tres perfiles.
- [Carga y limpieza](screens/catalog/measurements.json). A 20 Mbps y 50 ms de latencia HTTP, el botón de invitar apareció a los 757 ms en frío y 427 ms con caché. Se forzó la decodificación de las diecisiete imágenes, incluso las que se cargarían al desplazar la página. Imágenes y fuentes listas a los 1 436 y 684 ms. Se alternó diez veces entre el estudio y la arena. Después de cada salida quedó una conexión, sin lienzos ni contextos de audio o gráficos activos. El heap de JavaScript pasó de 6,90 MB tras la segunda salida a 7,41 MB en reposo.
- Se guardaron vistas a [390](screens/catalog/hub-390.jpg), [1280](screens/catalog/hub-1280.jpg), [1366](screens/catalog/hub-1366.jpg), [1440](screens/catalog/hub-1440.jpg) y [1920 px](screens/catalog/hub-1920.jpg), sin desbordamiento horizontal del documento. [Firefox y WebKit](compat.md) repitieron el recorrido del hub, el estudio y la arena.
- [Cadencia del navegador](screens/catalog/cadence.json). Se midieron cuatro segundos por título y perfil en dos páginas de Chrome a 1366 × 768. Ningún intervalo de `requestAnimationFrame` superó 50 ms durante estas 34 muestras. La medida sirve para detectar bloqueos del hilo principal. No mide los fotogramas dibujados por cada motor ni la latencia entre acción e imagen. Para repetirla define `$env:CATALOG_PERF='1'` y ejecuta `pnpm.cmd e2e catalog.spec.ts`.
- [Carga simultánea](screens/catalog/rooms.jsonl). Dos salas locales con seis participantes sintéticos en Estudio 16 y ocho en Quinta Cuerda. El ensayo de 26 segundos envió entradas y notas con 0, 30, 80 y 150 ms de latencia añadida. Se mantuvieron los 14 clientes, con cero errores y un p95 acumulado del paso de simulación de 0,98 ms al final de la prueba. El p95 del viaje de ida y vuelta a 150 ms añadidos fue de 184,34 ms.

Estas pruebas distinguen la apertura de cada juego de una partida completa. Aún faltan sesiones de varias horas, observación de personas y pruebas en equipos separados. Consulta la [guía de la expansión](expansion.md) para conocer los límites de cada simulación.

## Resultados de la primera entrega con dos títulos

Las siguientes secciones conservan las mediciones anteriores para comparar cambios. Las capturas de este bloque son históricas.

Las pruebas usan Windows, Node 24.16.0, pnpm 10.32.1 y Chrome 159.0.8154.113. Equipo con Ryzen 5 2600 y Radeon RX 580. Se comprobó la instalación con lockfile, la apertura del esquema en carpetas nuevas, TypeScript estricto, build de producción y el arranque repetido mediante `Play.cmd --no-open`. Se mantuvo el documento de entrada en la raíz.

- Vitest ejecutó 35 pruebas en cuatro archivos. Cubren servidor, registro y plantilla, audio y movimientos, impactos, recarga y reintentos de Quinta Cuerda.
- Playwright ejecutó seis recorridos contra la compilación de producción con PostgreSQL embebido y WebSocket reales, perfiles independientes y base nueva. Se probaron cambios de nombre, favoritos, alta local, amigos, acceso con un clic, revocación de código, bloqueo, práctica, reto con micrófono virtual, historial, reconexión, votación y retorno al proyecto musical. El ensayo de cinco integrantes mantuvo los controles separados a 1366, 1024 y 390 px.
- En el recorrido de tres perfiles A abrió Estudio 16, B entró por enlace y C por código. Piano y bajo grabaron cuatro notas cada uno. C recargó y recuperó las ocho. B autorizó la mezcla, A exportó un WAV estéreo de 20,278 s con señal. El grupo votó, disparó en el FPS, alcanzó el marcador y volvió a las ocho notas originales. Se ejecutó tanto el cierre rápido como una partida de tres minutos completos. Los clientes automatizados estuvieron en el mismo PC.
- El [ensayo musical](studio.md) incluye captura virtual, entrada simultánea con batería y edición de piano, restauración de tomas, prueba de fragmentos, exportación y WebRTC entre dos participantes. [Pruebas del servidor](backend.md) incluyen el corte de diez segundos, reserva expirada mediante reloj de prueba, dos salas, 14 clientes sintéticos y cuatro condiciones de retardo. La prueba de 26 s tuvo cero errores y una duración de tick p95 de 0,948 ms.
- La [revisión de la arena](art/fifth-line.md) incluye vídeo, impacto y repetición. En su escena de práctica de desarrollo, 747 intervalos de animación a 1080p y escala completa dieron p50 de 6,9 ms y p95 de 7,1 ms con aceleración gráfica. No se midió esa tasa en ocho pantallas físicas.

## Diez minutos de audio en tiempo real

El comando `node tests/realtime.mjs` usa el mezclador y planificador de Estudio 16 en Chrome. Dos pistas con el mismo impulso sintético se enviaron por separado a izquierda y derecha. Un AudioWorklet observó la salida durante 600 s a 48 kHz, 120 BPM y ocho compases de 4/4 por vuelta. La lectura inicial contaba como pulsos distintos las dos muestras contiguas que puede ocupar un impulso al comenzar entre fotogramas. Al agruparlas y repetir la prueba, se midieron **38 de 38 pulsos en cada canal**. [Muestras, posiciones y resumen](screens/realtime.json).

| Distancia absoluta en ms | p50 | p95 | Máximo |
| --- | ---: | ---: | ---: |
| Entre ambas pistas del mismo impulso | 0 | 0 | 0 |
| Respecto a una secuencia de periodos exactos de 16 s desde el primer impulso, en el reloj de audio | 1,83 | 109,92 | 139,44 |
| Corrección pendiente entre los relojes que estima el planificador, 21 433 observaciones | 3 | 6 | 34 |

La mezcla de esas dos fuentes cumple el objetivo de 20 ms de separación. El motor sigue el transporte común y ajusta las dos pistas juntas. Se observó una desviación acumulada de hasta 139,44 ms respecto a contar fotogramas de audio a frecuencia nominal. Esta cifra es distinta del desfase entre pistas y requiere un ensayo con interfaces físicas y relojes de dos equipos. La prueba en un único contexto no mide audio en altavoces ni sincronía entre dispositivos.

## Grabación simultánea con retardo añadido

El comando `node --import tsx tests/latency.mjs` abre dos perfiles de Chrome y una base nueva en el equipo. Un intermediario local retiene los paquetes WebSocket la mitad del RTT nominal por sentido, con variación de hasta 5 ms por sentido y preservando el orden. HTTP se sirve sin retraso artificial. Todas las celdas muestran **p50 / p95** en milisegundos. Se usaron 18 pulsaciones individuales y 12 pares por condición. Con tan pocas muestras, el p95 de esta tabla coincide con el máximo.

| RTT añadido | Inicio local | Llegada remota | Variación de llegada | Inicio remoto | Separación de notas guardadas |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 30 | 2,36 / 4,03 | 38,16 / 63,74 | 7,72 / 31,80 | 38,12 / 63,71 | 3,47 / 4,63 |
| 80 | 2,14 / 3,62 | 95,20 / 106,85 | 1,02 / 11,65 | 95,13 / 106,82 | 3,47 / 3,47 |
| 150 | 1,91 / 2,47 | 170,59 / 173,91 | 3,68 / 17,69 | 170,55 / 173,81 | 2,31 / 2,31 |

El inicio es el tiempo desde ordenar la pulsación hasta observar en DevTools la creación del nodo Web Audio. La llegada se mide al observar el mensaje remoto. Las dos notificaciones usan canales independientes y pueden llegar al instrumento de medida en orden distinto. La variación es la diferencia absoluta entre tiempos de llegada sucesivos, descontando el momento de cada pulsación. Quedan fuera la espera del búfer de escucha, el micrófono, el dispositivo de salida y la latencia acústica.

Para la última columna se dispararon pulsaciones por pares en piano y bajo, se guardaron las tomas, se comprobó que ambos clientes recibieron los mismos datos y se convirtió la distancia entre notas de ticks a ms. Incluye el desfase de lanzar dos acciones desde Playwright. En el [primer ensayo](screens/latency-initial.json) el máximo fue 20,83 ms. Se pasó a marcar las pulsaciones con el reloj compartido de alta resolución y a estimar el desfase según la mediana de los tres viajes más rápidos. En el [segundo ensayo](screens/latency.json) el máximo fue 4,63 ms. La carga de Windows y del navegador varía entre ejecuciones.

## Rendimiento del build

[Datos sin redondear](screens/measurements.json). Una ejecución de Chromium con viewport de 1366 × 768. DevTools limitó el tráfico HTTP a 20 Mbps y añadió 50 ms de latencia. Se midió el tiempo hasta ver el control de invitación, luego hasta decodificar imágenes y fuentes. La primera entrada a un juego mide el tiempo hasta el lienzo de sala o el contador de balas desde el clic. Los bytes incluyen la actividad de cada ventana de prueba. La automatización y el trabajo concurrente en el PC pueden influir en las mediciones.

| Ventana | Inicio interactivo | Bytes recibidos |
| --- | ---: | ---: |
| Hub con caché vacía | 606 ms | 1 114 760 |
| Hub recargado | 369 ms | 5 246 |
| Primera entrada al estudio | 852 ms | 1 934 970 |
| Primera entrada al FPS | 1 016 ms | 862 228 |

Las imágenes y fuentes del hub quedaron listas a los 982 y 416 ms. Entre las diez aperturas se volvió al inicio, se solicitó recolección de basura y se consultaron los objetos vivos del motor. El contador de eventos de destrucción de Chrome no permitía distinguir contextos cerrados de abiertos. Al consultar directamente los objetos tras cada salida se observó un socket, un usuario en el servidor, cero lienzos y cero contextos activos de Web Audio o WebGL2. Tras calentar ambos módulos quedaron 199 listeners y 288 nodos. El heap de JavaScript pasó de 6,13 MB tras el segundo lanzamiento a 6,52 MB tras el décimo. Queda por observar su evolución en una sesión de varias horas.

En el [build final](screens/measurements-final-build.json) el hub respondió en 630 ms en frío y 398 ms en caliente. Estudio 16 y Quinta Cuerda abrieron en 818 y 1 049 ms. En la última salida se contaron 225 listeners frente a los 199 habituales. Para investigarlo se hizo un [ensayo adicional de veinte aperturas](screens/measurements-extended.json). Desde la segunda salida hasta la vigésima se observaron 199 listeners y 288 nodos en todas las lecturas, también tras 4,5 s en reposo. Se mantuvieron un socket y un cliente, sin contextos de audio o gráficos activos en el hub. El heap después de la segunda apertura fue de 6,18 MB y al quedar en reposo fue de 6,82 MB. No se ha determinado la causa exacta del aumento de memoria. Para repetir el ensayo ampliado en una terminal nueva de PowerShell, define `$env:EXTENDED_METRICS='1'` y ejecuta `pnpm.cmd e2e metrics.spec.ts`.

## Lectura de la interfaz

[Primera revisión a 1440](screens/hub-first.jpg) y [segunda revisión](screens/hub-1440.jpg). El primer pase dejaba enlaces inferiores bajo el pliegue. Se corrigieron proporciones y espaciado para mantener visibles los controles. Se verificó el ancho del documento y la disposición del build en [1280 × 720](screens/hub-1280.jpg), [1366 × 768](screens/hub-1366.jpg), [1920 × 1080](screens/hub-1920.jpg) y [390 px](screens/hub-390.jpg). En móvil se apilan los títulos y la navegación ocupa una segunda fila. Los juegos requieren teclado y ratón. [Sala en acción](screens/studio.jpg) · [Arena en partida](screens/arena.jpg) · [Cierre](screens/results.jpg).

## Guion de observación de 15 minutos

Esta prueba humana está pendiente. Entrega a tres personas una dirección de inicio, tres perfiles y el objetivo de crear una canción y jugar una ronda juntos. Solicita permiso antes de registrar comentarios. No sugieras qué botones pulsar.

| Minutos | Observar |
| --- | --- |
| 0–2 | ¿Qué identifican en cinco segundos? ¿Dónde buscan a los demás? Anota el primer clic y cualquier confusión entre grupo y sala. |
| 2–6 | ¿Consiguen grabar dos pistas y corregir un error? Observa si distinguen el sonido local, el remoto y el bucle. |
| 6–8 | ¿Encuentran el guardado, el permiso de exportación y el voto? ¿Algún visitante se mueve sin querer? |
| 8–12 | Observa cómo aprenden el gancho y el rearme, cuándo se ríen, qué consideran injusto y si reconocen un impacto. |
| 12–15 | ¿Piden revancha, vuelven al estudio o se van? Comprueba si identifican quién conserva el proyecto. Pregunta qué fue difícil y qué repetirían. |

Registrar tiempos, errores de navegación y frases voluntarias sin asignar una puntuación de satisfacción. Las [pruebas de Firefox y WebKit](compat.md) se ejecutaron en Windows. Faltan Safari, teléfonos físicos, dos equipos en LAN e interfaces de audio reales.
