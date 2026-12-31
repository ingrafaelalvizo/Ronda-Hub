# Estudio 16

## Primera vuelta

1. Abre **Estudio 16** con **Jugar** y elige Piano. **Invitar** crea un enlace para que otra persona entre a tu sala. Cada integrante empieza en una pista disponible.
2. Toca A, S, D y F o haz clic en el teclado. W y E son sostenidos. Pulsa **Grabar**, toca una frase y pulsa **Finalizar toma**. Si completas una vuelta, la toma se cierra automáticamente. Tu amigo puede usar una pista distinta al mismo tiempo.
3. **Detener** vuelve al inicio. El botón verde reproduce o pausa. Haz clic en los BPM para elegir tempo, compás, longitud del bucle y cuenta de entrada. Seleccionar una duración más corta conserva las notas que queden fuera del bucle.
4. En **Edición**, haz clic en la rejilla para crear una nota. Arrástrala para moverla o usa su borde derecho para estirarla. Mayús permite seleccionar varias. Haz clic derecho para borrar. La fuerza de cuantización al 0 % recupera el momento original de las notas. El menú **Nueva toma** sustituye la interpretación y conserva hasta cuatro alternativas en **Tomas**. **Superponer** agrega sin borrar.
5. **Mezclador** controla la pista seleccionada. M silencia y S aísla. **Guardar** guarda el proyecto del propietario. El botón con participantes o el título del pie permiten renombrar, administrar permisos y cerrar la sesión. Si el propietario abre otra sala del estudio con el mismo perfil, recupera el proyecto. Un invitado depende de la cookie de su navegador.
6. En **Exportar**, los colaboradores deben autorizar el uso de sus aportes para que otras personas los incluyan. La mezcla WAV estéreo incluye una vuelta y 2,5 s para efectos. También puedes exportar una pista aislada o el MIDI de las pistas instrumentales. Un archivo MIDI no contiene el sonido del sampler.

## Reto en cadena

Reúnan a tres editores y abran **Reto en cadena** en el pie del estudio. El propietario lo inicia. Una persona elige **Entrada 1**, graba una palmada u otro sonido propio y espera los dos compases completos. Otra abre **2 · Ritmo**, busca el golpe en la grabación, lo escucha y elige un patrón. El sistema crea una parte editable en el sampler y conserva su toma anterior. Una tercera persona toca y graba en una de las cinco primeras pistas.

Al completar el reto, **Comparar mezcla** alterna la toma inicial y el arreglo colectivo para toda la sala. Al volver al modo libre se recupera la duración previa del bucle. Las pistas quedan en el proyecto. La progresión del reto es temporal. Se verificaron tres autores distintos, la comparación y la restauración de una revisión anterior en Chrome con entrada virtual. [Ver captura](screens/challenge.jpg).

## Grabación de audio y voz opcional

- Se requiere localhost o HTTPS para el micrófono y AudioWorklet. Sin ellos siguen disponibles el teclado y el editor. Elige **Entrada 1** o **Entrada 2**. **Probar entrada** pide permiso y muestra el nivel real. El monitor empieza apagado. Usa audífonos para evitar realimentación. **Estimar** usa los valores de salida del navegador. Ajusta los milisegundos con una fuente conocida si tienes retardo. La estimación no mide la cadena física completa.
- La grabación de entrada se comparte con la sala. La captura PCM mono se codifica en WAV a 24 kHz y 16 bits. La importación toma hasta 40 segundos de un archivo de hasta 12 MB. **Sampler** reproduce la primera muestra al tono original en Do4. En el editor de entrada, pulsa la forma de onda para colocar el corte. Ajusta inicio de fuente, largo, fundido o posición, o divide y duplica. Las referencias comparten el audio original.
- El navegador intenta conservar una toma pendiente por usuario en IndexedDB antes de la subida. Al confirmar la revisión del proyecto se elimina la copia. Si falla, vuelve con el mismo perfil y pulsa **Descargar toma pendiente** antes de intentar otra. Se descarta al volver a acceder después de 24 horas. Las subidas usan fragmentos de hasta 192 KiB con reintentos automáticos y continúan desde el último tramo confirmado por el servidor mientras la pestaña siga abierta. Se necesita espacio disponible tanto en el dispositivo como en el servidor. No cierres la pestaña mientras exportas o subes.
- **Teclado y conexión** permite reasignar teclas, conectar MIDI y elegir el modo. En directo, el instrumento local suena de inmediato. Una espera ajustable absorbe parte de la variación de llegada de las notas remotas. En jam con el transporte activo, el receptor las programa para el próximo pulso, compás o vuelta. En grabación conjunta, cada cliente fija la posición musical de su propia toma contra el transporte común. La jam modifica la escucha y conserva el momento de ejecución al grabar.
- **Audio en vivo** abre un canal WebRTC opcional para salas privadas o de amigos. Primero elige **Entrar para escuchar**. Solo **Transmitir micrófono** solicita acceso al dispositivo. Puedes silenciar o terminar la transmisión, silenciar a un participante localmente o salir del canal. El indicador de transmisión sigue visible con el panel cerrado. El canal usa una conexión directa entre pares con sus propios nodos de audio, independientes de la mezcla y la captura. Los participantes podrían conocer sus direcciones de red. El servidor solo reenvía ofertas y respuestas de audio entre pares admitidos que hayan entrado al canal. No hay servidores STUN o TURN configurados. Las redes que impidan la conexión directa pueden seguir usando las tomas por pistas.

## Implementación y límites

El proyecto v1 contiene ocho pistas, duración en ticks a 480 PPQ, versión de tempo y revisiones por pista. El servidor reserva una pista por grabación, combina cambios independientes y conserva ediciones con revisión obsoleta como alternativas. El historial de deshacer y rehacer es local a cada autor durante la partida y solo funciona si nadie sustituyó esa revisión. Las tomas anteriores y el proyecto se persisten. El propietario conserva su identidad aunque cambie el líder de sala. Las pistas admiten 256 notas o 16 clips. La pista sampler acepta una muestra.

El motor estima la relación entre reloj del servidor y reloj de audio, programa una ventana de 140 ms cada 28 ms y corrige gradualmente la diferencia entre ambos. La interfaz muestra el tiempo de ida y vuelta, la variación media entre las últimas mediciones distintas y la deriva del planificador. Al pulsar **Reproducir**, el servidor espera hasta 2,5 s a que los participantes terminen de preparar sus bancos y tomas. Programa la salida común 180 ms después, con aviso si alguien continúa cargando. Se puede cancelar con pausa. Grabar desde reposo inicia el transporte con su propia cuenta de entrada. La reproducción en vivo depende de la ruta de audio y de la carga del equipo. Quedan pendientes la sincronización acústica automática, el compás variable dentro de una vuelta y las capas adicionales de intensidad de los instrumentos melódicos.

## Procedencia del banco local v1

El directorio `apps/web/public/studio16/v1` contiene 49 archivos que suman 1 346 873 bytes. En tiempo de ejecución se decodifican localmente, se recorta el silencio inicial y se ajusta la ganancia. Los archivos incluidos conservan los bytes de las muestras seleccionadas.

- Piano, bajo eléctrico y guitarra de nailon. 36 muestras de [FluidR3 GM de Frank Wen, renderizadas para MIDI.js por Benjamin Gleitzman](https://github.com/gleitz/midi-js-soundfonts#soundfonts-available). El distribuidor indica [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Se incluyen doce alturas por instrumento. El reproductor transpone desde la muestra más cercana y ajusta la dinámica mediante ganancia.
- Batería. 13 muestras de [Sonic Pi distribuidas con SuperSonic](https://github.com/samaaron/supersonic/blob/main/packages/supersonic-scsynth-samples/PROVENANCE.md), de menegass y Neotone en Freesound, bajo [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Bombo, caja, toms y splash alternan capas suave y fuerte. Los otros pads usan una muestra cada uno.
- El sintetizador, el clic, la reverberación y el retardo son procedurales. Si el banco no se puede cargar, el pie indica el uso de síntesis de respaldo. El audio importado o grabado pertenece a sus respectivos autores.

El importador opcional `node games/studio16/import-bank.mjs` vuelve a seleccionar los archivos desde sus repositorios originales y requiere red. No se ejecuta en el inicio habitual. Revisa la licencia y los cambios del origen antes de regenerar el banco.

## Verificación reproducible

Desde la raíz del proyecto con las dependencias instaladas y Chrome o Chromium de Playwright disponible, ejecuta en PowerShell

```powershell
pnpm exec vitest run games/studio16/studio.test.ts
node games/studio16/verify.mjs
```

Para probar la interfaz con el servidor de desarrollo iniciado en otra terminal, usa una base de pruebas. El script crea perfiles y guarda sus tomas locales. No publica contenido.

```powershell
$env:STUDIO_TRIO = '1'
node games/studio16/playtest.mjs
```

La prueba en Chrome 159.0.8154.113 empleó tres contextos separados y el servidor local. Dos entraron por enlace. Tras grabar seis notas de piano, el primer perfil [grabó una entrada virtual](studio-checks/07-recording.jpg) mientras el segundo grababa batería y el tercero movía una nota de piano. El servidor confirmó los dos fragmentos de la toma de 5,060 s, con rangos de bytes 0–196607 y 196608–242939. Se repitió la entrada, se recuperó la primera toma, se dividió el clip y se deshizo el corte. Se crearon, duplicaron, borraron y movieron notas en el editor. Después de recibir el consentimiento del otro músico, el WAV descargado del proyecto a 108 BPM pesó 3 577 044 bytes. Dos contextos aceptaron el canal WebRTC, se comprobó la conexión y se observó señal real del micrófono virtual remoto. Se probaron los botones de silencio, reactivación, fin y salida.

En la prueba de audio independiente con 120 BPM, el archivo generado y decodificado fue estéreo, 44 100 Hz y 18,5 s. Los picos izquierdo y derecho fueron 0,295 y 0,274. Los primeros 22 000 fotogramas del primer canal fueron silencio. Los cinco archivos instrumentales aislados tuvieron señal. En diez minutos de renderizado determinista de impulsos a 44,1 kHz, los 76 impulsos medidos quedaron en el fotograma esperado. Error p50, p95 y máximo de 0 ms. Es una comprobación de alineación del motor en OfflineAudioContext.

En [diez minutos de reproducción en tiempo real](verification.md#diez-minutos-de-audio-en-tiempo-real) se obtuvieron 38 impulsos por canal, 0 ms de separación entre pistas y hasta 139,44 ms de diferencia acumulada respecto al reloj de muestreo nominal. En [dos navegadores con retardo añadido](verification.md#grabación-simultánea-con-retardo-añadido) se midieron notas simultáneas en piano y bajo a 30, 80 y 150 ms de RTT. Quedan pendientes la acústica y la red física.

En la primera revisión visual se detectó que el estilo base ocultaba los colores activos de grabación y reproducción. También quedaba fuera de vista el Do4 al abrir el editor. La segunda revisión verificó los colores, el teclado en acción y la posición de las notas con arrastre y zoom. Las capturas muestran la [sala](studio-checks/01-room.jpg), [tres participantes](studio-checks/02-playing.jpg), [forma de onda de la entrada virtual](studio-checks/03-voice.jpg), [edición](studio-checks/04-editor.jpg), [vista compacta](studio-checks/05-compact.jpg) y [canal de audio](studio-checks/06-live.jpg). Se trata de pruebas automatizadas en un solo equipo. Sigue pendiente el playtest humano con interfaces y audífonos físicos.
