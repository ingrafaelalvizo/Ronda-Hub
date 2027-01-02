# Sesiones, salas y datos locales

## Puesta en marcha

En Windows, `Play.cmd` inicia el servidor y abre el navegador cuando responde la comprobación de salud. `Play.cmd --no-open` omite el navegador. El programa comprueba Node y pnpm, compara la instalación con el archivo de bloqueo y reconstruye el juego si faltan archivos o cambiaron las fuentes. Si encuentra una instancia activa la reutiliza. Después de cambios en el código, usa `pnpm stop` y vuelve a iniciar. La salida del servidor iniciado en segundo plano se guarda en `server.log` dentro de DATA_DIR.

Desde la raíz, con las dependencias instaladas, `pnpm migrate` inicializa la base y termina. `pnpm start` también aplica el esquema al arrancar. Para servir la interfaz desde ese mismo proceso, genera antes `dist/` con `pnpm build`. En desarrollo `pnpm dev` conecta Vite al servidor por proxy. El proceso responde en `http://127.0.0.1:3210/health`. Termina con `pnpm stop` o Ctrl+C para vaciar las escrituras pendientes.

| Variable | Valor predeterminado | Uso |
| --- | --- | --- |
| HOST | 127.0.0.1 | Usa 0.0.0.0 solo para compartir en una red de confianza. |
| PORT | 3210 | Puerto del servidor HTTP y WebSocket. |
| DATA_DIR | data | Carpeta privada de la instancia. Usa otra para pruebas. |
| APP_ORIGIN | sin definir | Sin proxy HTTPS, compara Origin con HTTP y el Host de la petición. Detrás de TLS fija el origen HTTPS exacto, sin barra final. Esto activa cookies Secure. |

El servicio lee variables del proceso. Un único escritor abre PostgreSQL embebido mediante PGlite. `db.pid` protege la base contra otra instancia local, `server.pid` indica que ya se abrió el puerto y `stop` con ese PID solicita el cierre ordenado. Para respaldar, detén el servidor y copia la carpeta de datos completa, incluidos `pg/` y `audio/`. Conserva el respaldo con acceso restringido. Antes de publicar habría que revisar autenticación, moderación y cuotas globales, terminar TLS, limitar el proxy a los orígenes previstos y aislar cada proceso de simulación de las escrituras a una base compartida.

## Quién entra y qué conserva

- La cookie HttpOnly de 90 días guarda un secreto aleatorio. Solo su resumen se conserva en la base. Al registrar una contraseña de 8 a 128 caracteres se actualiza la misma identidad y se rotan las sesiones en una transacción. Node calcula scrypt con sal independiente por cuenta. Guarda tu identificador público para volver a entrar. Un invitado que borra su cookie o cierra sesión antes de registrarse pierde el acceso desde el navegador.
- El servidor admite una conexión activa por identidad. Otra pestaña reemplaza a la anterior. Una desconexión reserva el lugar dos minutos desde que se detecta. Si vuelves a tiempo recibes el estado actual y conservas el lugar. A los 45 segundos toma el mando la primera persona conectada según el orden de entrada. Un grupo sin nadie conectado se conserva 30 minutos. Al salir explícitamente la sucesión es inmediata. La propiedad del proyecto musical permanece en quien abrió la sala.
- Los códigos de seis caracteres duran lo mismo que el grupo o la sala. Renovarlos invalida el anterior. La sala privada se abre con el código o la aprobación del líder. En una sala para amigos hay que ser amigo del líder de sala. Las salas públicas aparecen en la lista general, salvo bloqueos y expulsiones. Una solicitud pendiente vence en un minuto. El servidor comprueba pertenencia, bloqueo y plazas al entrar.
- El código del grupo también permite entrar a la partida que está jugando. La preparación indica disponibilidad. Quien dirige el grupo elige el juego y puede iniciar cuando se alcanza el mínimo. Un grupo admite doce personas. Las sugerencias de los demás miembros no cambian el juego. Se comprueba capacidad y grabación antes de mover juntos a los miembros. Las acciones que llegan después de cerrarse la partida se descartan sin aviso. La sala y la partida tienen identificadores separados y cada revancha usa un nuevo identificador de partida.
- El servidor mantiene conexiones, grupos, sugerencias, invitaciones, salas y partidas en memoria. También guarda una copia de grupos y salas en la base, y al reiniciarlo vuelven con el mismo código. Una partida que corría en el servidor termina. Se mantienen perfiles, contactos, favoritos, bloqueos, resultados, logros y un proyecto por propietario y juego. El nombre de la sesión musical identifica ese proyecto. Al abrir otra sala del mismo juego como propietario, se carga su última revisión. Comparte la sala solo con personas que puedan escuchar ese contenido.
- Los cambios del proyecto actualizan inmediatamente la copia activa. El servidor agrupa cambios de 120 ms, conserva hasta 20 revisiones en PostgreSQL y reintenta los fallos transitorios. Una terminación abrupta podría perder las últimas operaciones en cola. El historial de deshacer por autor pertenece a la partida. Los resultados son únicos por partida y persona. Las recompensas tienen una clave adicional por concepto.
- Solo el propietario puede listar y restaurar las revisiones de su proyecto mediante `GET /api/history/:game` y `POST /api/history/:game`. El cuerpo de la restauración contiene el campo `id` de la versión elegida. Todos los participantes deben haber salido de la sala del proyecto. La restauración crea una revisión nueva y mantiene los permisos actuales de exportación y la lista actual de oyentes. Mientras se guarda el cambio no se puede abrir otra sala con ese proyecto.
- El almacenamiento privado de tomas valida PCM mono de 24 kHz y 16 bits con duración máxima de 40 segundos. La cuota es de 64 MiB por proyecto. Una carga con el mismo identificador, autor y contenido es idempotente. El navegador debe tener sesión y acceso a la partida actual para leer y permiso de edición para subir. Las tomas se conservan aunque se quite el clip del arreglo. Falta una herramienta de purga de tomas antiguas.
- El servidor comprueba el origen de escrituras HTTP y de WebSocket, la sesión, los límites de frecuencia y los mensajes del módulo activo. El registro de errores HTTP utiliza un identificador de petición. Las métricas de `/api/metrics` se sirven a loopback. Si se instala un proxy inverso, hay que mantener esa ruta fuera del proxy público.

## Recuperar una subida de audio

El cliente puede enviar el WAV completo en un solo `PUT /api/audio/:matchId/:id` o conservar el mismo identificador de toma y enviarlo por partes consecutivas de hasta 192 KiB. Cada fragmento lleva un encabezado como `Content-Range: bytes 0-196607/240044`. La posición final es inclusiva. Una respuesta 200 contiene `ok`, el siguiente byte `next` y el indicador `complete`. Si se pierde la respuesta, repite el fragmento con los mismos bytes. Si el servidor responde 409, continúa desde `next`.

Cada petición vuelve a comprobar sesión, participación en la partida y permiso para subir. Solo la persona que inició una toma puede completarla. Las cargas incompletas se conservan en memoria cinco minutos desde el último avance. Hay hasta tres cargas simultáneas y 4 MiB reservados por persona, con topes globales de 64 cargas y 32 MiB. Tras una caducidad o reinicio, el servidor pide volver al byte cero. El navegador necesita conservar el audio de origen. El servidor valida el WAV completo antes de escribirlo y la toma se puede descargar solo después de registrar el archivo en la base.

## Administración privada

Solo quien tenga acceso de confianza a la carpeta de datos debería ejecutar estos comandos. Detén el servidor. Conserva el mismo DATA_DIR que en la partida.

```powershell
node --import tsx apps/server/admin.ts reports
node --import tsx apps/server/admin.ts reviewed 17
```

El primer comando muestra hasta 100 reportes pendientes. Investiga cada caso y sustituye 17 por el número que ya hayas atendido. El segundo comando marca la revisión sin expulsar ni bloquear automáticamente a nadie. Evita redirigir datos personales de esa cola a registros generales.

Para recuperar una cuenta registrada, el responsable local debe verificar la identidad fuera del juego. En una terminal privada de PowerShell, la persona autorizada puede escribir su nueva contraseña cuando se le solicite. Sustituye el identificador por el de la cuenta. La operación invalida todas las sesiones anteriores.

```powershell
$secret = Read-Host "Contraseña nueva" -AsSecureString
try {
  $env:RONDA_TEMP_PASSWORD = [Net.NetworkCredential]::new("", $secret).Password
  node --import tsx apps/server/admin.ts reset p12345678
} finally {
  Remove-Item Env:RONDA_TEMP_PASSWORD -ErrorAction SilentlyContinue
  $secret.Dispose()
}
```

## Pruebas reproducibles

`pnpm exec vitest run apps/server/server.test.ts` abre un puerto efímero de loopback y una base de prueba. Cuatro clientes con cookies separadas comprueban solicitudes de amistad cruzadas, revocación, disputa simultánea por la última plaza, aislamiento de otra sala, grabación activa, archivos privados, consentimiento de edición, duplicación de pestaña, desconexión real de diez segundos, votación de ida y vuelta, doble voto, doble inicio, bloqueo y ascenso de invitado a cuenta. Para la expiración de la plaza, la prueba avanza el reloj de mantenimiento. También provoca un fallo de escritura controlado, repite un resultado y reabre la base para verificar las filas confirmadas.

El recorrido también intenta restaurar sin sesión, con una identidad ajena y con una sala todavía abierta. Al cerrar la sala, la persona propietaria recupera el título anterior y conserva los permisos actuales tras reiniciar la base. La prueba de subida interrumpe una toma de tres partes durante diez segundos, reanuda con el mismo identificador, envía dos solicitudes finales simultáneas y compara los bytes recuperados. También rechaza saltos de posición, fragmentos incompatibles, intentos de otro autor, un WAV inválido y una cuarta carga pendiente de la misma persona.

Una segunda prueba verifica el acceso aprobado por el líder de sala, los cambios entre visibilidad privada, pública y para amigos, la expulsión, el silencio, el registro de un reporte, la transferencia de liderazgo y el paso de un grupo a otro juego. Comprueba que el grupo no puede iniciar otra partida mientras siga en una ajena y que quien se queda conserva la suya.

### Prueba local acotada

`node --import tsx apps/server/load.ts` inicia su propio proceso servidor en loopback con almacenamiento temporal y clientes sintéticos identificados. Se ejecutó en Windows, Node v24.16.0, AMD Ryzen 5 2600 con 12 procesadores lógicos. Las dos salas funcionaron simultáneamente durante cuatro ventanas consecutivas de seis segundos más medio segundo de drenaje cada una. Seis clientes enviaron notas en Estudio 16 y ocho enviaron cambios de orientación en Quinta Cuerda. Las cifras de CPU y memoria corresponden al proceso servidor. El consumo de CPU se expresa respecto a un núcleo lógico. RSS representa la memoria residente al final de cada ventana.

| RTT añadido nominal | Muestras | RTT p50 | RTT p95 | CPU | RSS | Errores |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 ms | 294 | 1,65 ms | 3,43 ms | 6,97 % | 363,8 MiB | 0 |
| 30 ms | 322 | 46,15 ms | 62,22 ms | 8,38 % | 296,4 MiB | 0 |
| 80 ms | 308 | 92,97 ms | 108,39 ms | 3,37 % | 296,5 MiB | 0 |
| 150 ms | 322 | 167,54 ms | 183,67 ms | 6,96 % | 298,1 MiB | 0 |

El simulador introduce retardo en la aplicación antes de enviar y de procesar cada mensaje, repartido entre ida y vuelta, con variación uniforme de hasta 10 ms por dirección. Los temporizadores de Windows, la planificación del proceso y el envío en ráfagas influyen en la diferencia frente al RTT nominal. En la ventana sin retardo no se agrega variación. Las 14 conexiones seguían activas al final. El paso de simulación global de 60 Hz tardó 0,032 ms p50 y 0,948 ms p95 en 1668 muestras acumuladas, incluido el arranque. El ensayo mide señalización y simulación local. Quedan fuera el renderizado, la latencia acústica, el almacenamiento intensivo de audio y las condiciones de un servicio público.
