# Cabina improvisada

El cine de bolsillo presenta dos cortos originales animados en SVG. En Correo lunar, una pareja de carteros transporta un regalo por un cielo de estrellas móviles. En Café en el arrecife, dos vecinos marinos conversan frente a una taza humeante entre peces y burbujas. Las siluetas tienen contorno ciruela, color plano, trama tenue y guantes grandes. Los cambios de plano, la inclinación del cuerpo, los párpados y el ritmo de la boca marcan el turno del personaje. La boca sigue la frase, sin análisis de fonemas. La sintonía de tres notas cambia en cada toma. Sonidos generados en Web Audio.

## Recorrido y privacidad

De una a seis personas. El servidor asigna seis líneas de tres segundos. Cada participante ensaya, cambia el subtítulo de sus líneas y pulsa Aplicar. En una sala pública el texto se elige entre variantes del guion. En las privadas o de amigos se permite escribir y usar un micrófono en localhost o HTTPS con MediaRecorder. Al grabar se pide permiso. La toma permanece en el navegador hasta pulsar Compartir en sala. El archivo propio se puede descargar en WAV antes de grabar otra línea. Los otros clientes tienen que aceptar escuchar las voces. Silenciar o bloquear desde el hub restringe entregas futuras. Retirar un audio impide nuevas entregas, sin recuperar las copias que hayan recibido otros dispositivos.

El audio compartido es PCM mono de 16 kHz, máximo tres segundos por línea. Se valida y se retiene solo en memoria durante la partida. Cada cliente autorizado lo solicita por separado. Se puede jugar con subtítulos sin dispositivo. La sala estrena el corto cuando todos están listos o termina el ensayo. Después se vota una línea y la primera persona presente puede repetir la función o pasar a resultados.

## Revisión

Se comprobó en Chrome la grabación por dispositivo virtual, la edición y la autorización de una toma local. La segunda pasada redujo el espacio entre controles al compartir en ventanas de poca altura. Los tests comprueban propiedad de línea, visibilidad de grabaciones, votación única y cierre con una y seis personas. Ejecuta `pnpm exec vitest run games/cabina` y `node --import tsx games/arts/check.mjs`. Pendientes las pruebas con micrófono físico y perfiles en distintas redes.
