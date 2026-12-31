# Estado de Ronda

Primera versión jugable local para escritorio. **Ronda** es el nombre provisional. El código y los recursos están en este repositorio. La base de datos y las tomas de audio de cada instalación quedan fuera del control de versiones.

## Recorrido disponible

Abre [Play.cmd](../Play.cmd) y entra a [Ronda](http://127.0.0.1:3210/). Desde Estudio 16 pulsa **Jugar → Invitar → Incluir al grupo**. Abre el enlace en otro perfil. Graben dos pistas, guarden y voten en **Cambiar juego**. Después de jugar en la arena, vuelvan al estudio con el mismo propietario. El [README](../README.md) detalla la configuración para otra PC.

| Hito | Funciona en local | Evidencia |
| --- | --- | --- |
| A | Sala privada, enlaces, código, dos instrumentos a la vez y restauración | [Prueba de tres perfiles](../tests/e2e/session.spec.ts) |
| B | Estudio 16 para 1–6, ocho pistas, 49 muestras, edición, reto de tres autores, micrófono, audio directo opcional, WAV y MIDI | [Guía y pruebas](studio.md) · [Edición](screens/editor.jpg) |
| C | Quinta Cuerda para 2–8 y práctica individual. Dos arenas ampliadas, dos cables, turbina, carreras por paredes, contrarreloj, rachas y repetición | [Controles, vídeo y mediciones](art/fifth-line.md) |
| D | Invitados, cuentas locales, amigos, acceso por permisos, grupos, votos, salas, reconexión, historial, búsqueda, filtros, bloqueo y reportes | [Inicio](screens/catalog/hub-1366.jpg) · [Servidor](backend.md) · [Mediciones](verification.md) |
| E | Quince juegos adicionales con módulos cliente y servidor, desde los tres bancos de ingeniería hasta los cinco títulos de E9. Primeras versiones jugables con profundidad variable | [Guía y límites](expansion.md) · [Recorrido multijugador](../tests/e2e/catalog.spec.ts) |

## Límites conocidos

- La prueba multijugador empleó navegadores aislados en una sola PC. Quedan pendientes dos equipos con dispositivos de audio físicos, MIDI real, móviles físicos y el [playtest con tres personas](verification.md#guion-de-observación-de-15-minutos).
- Los dos canales del ensayo de diez minutos coincidieron en todos los impulsos. Frente a la frecuencia nominal de muestreo hubo hasta 139,44 ms de desviación acumulada. Tras veinte aperturas los contextos se liberaron y la memoria de JavaScript en reposo quedó 0,64 MB por encima de la segunda apertura. Falta comprobar sesiones de varias horas.
- El estudio conserva un proyecto con historial por propietario. La captura de entrada es mono a 24 kHz. Piano, bajo y guitarra usan una capa de muestras con intensidad variable. La batería tiene varias intensidades grabadas. WebRTC requiere conexión directa. No hay TURN. [Compatibilidad por navegador](compat.md).
- El hub se adapta a móvil. La mayoría de los juegos requiere teclado y ratón. La interfaz está en español y los manifiestos incluyen textos en inglés. Falta extraer y traducir el resto de la interfaz. Las fichas contienen vistas del juego.
- Un reinicio conserva proyectos, perfiles y resultados. Las salas, partidas y grupos en curso son temporales. Se probó una sola instancia local. No hay publicación en internet ni servicios externos de pago.

## Siguiente prueba

En dos PC con audífonos y un origen HTTPS de confianza, comprobar la captura de una interfaz física y la alineación de dos pulsos calibrados. Medir el desfase de entrada y la salida acústica por separado. Completar el guion con tres personas, observar el aprendizaje del doble anclaje y comprobar la claridad de los puestos durante el desvío en Turno de vuelo.
