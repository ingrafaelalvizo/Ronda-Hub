# Compatibilidad de escritorio

Se probaron dos motores de Playwright en Windows sin ventana a 1366 × 768. Cada uno abrió un perfil invitado independiente. La primera prueba usó la aplicación servida en `http://127.0.0.1:3210`. Tras corregir el arranque sin audio, el segundo pase usó un cliente de desarrollo en `http://127.0.0.1:5337` con la misma API y WebSocket de 3210.

| Flujo | Firefox 162.0.1 | WebKit 27.2 |
| --- | --- | --- |
| Hub | Carga de las 17 portadas y acción de invitar | Carga de las 17 portadas y acción de invitar |
| Estudio 16 | Pulsación y liberación de A, S, D. Tres notas visibles en el editor tras guardar | El motor de Windows carece de AudioContext y OfflineAudioContext. No se puede tocar ni exportar en esta compilación |
| Exportación | WAV de dos canales, 20,278 s, pico de 6898 en PCM de 16 bits en la prueba del catálogo completo | No disponible |
| Quinta Cuerda | WebGL 2 y captura de mouse. Disparo de práctica de 5 a 4 balas | WebGL 2. Disparo de 5 a 4 balas en modo silencioso. Rechazó la captura de mouse y mostró la alternativa de control dentro de la ventana |
| Vuelta al hub | Regresó sin lienzos activos | Regresó sin lienzos activos |

El primer pase de WebKit detectó una excepción al activar el FPS sin Web Audio. El cliente ahora conserva el disparo y muestra **Sin audio** junto al modo. El segundo pase comprobó el indicador, el disparo y la salida. En una última prueba WebKit mostró el aviso de compatibilidad de Estudio 16 y permitió salir de la sala. Al cerrar ese navegador el proxy de desarrollo registró ECONNRESET, con el flujo concluido y sin errores de página. Los resultados de WebKit se limitan a este binario de Playwright en Windows. Falta probar Safari en macOS y dispositivos iOS. El WAV se comprobó por su cabecera y señal digital. La prueba no mide la salida acústica.

Se repitió el recorrido con ambos motores sobre la compilación final de producción servida en el puerto 3210. Ambos terminaron sin errores de página. Los siguientes informes y capturas corresponden a esa ejecución.

[Informe Firefox](compat/firefox.json) · [Informe WebKit](compat/webkit.json) · [Teclado](compat/firefox-keyboard.jpg) · [Editor](compat/firefox-notes.jpg) · [Práctica Firefox](compat/firefox-arena.jpg) · [Hub WebKit](compat/webkit-hub.jpg) · [Aviso de Web Audio](compat/webkit-audio-unavailable.jpg) · [Práctica WebKit](compat/webkit-arena.jpg)

## Repetir

Con la aplicación local y una base de desarrollo en marcha, ejecuta desde la raíz del proyecto en PowerShell.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location).Path '.tmp/browsers'
pnpm.cmd exec playwright install firefox webkit
node tests/compat.mjs
```

La descarga se necesita una sola vez por versión de los motores. El script usa la carpeta local automáticamente cuando existe. Para limitar la prueba a un motor añade `firefox` o `webkit` al comando de Node. Para probar los archivos fuente sin reconstruir la aplicación establece `$env:COMPAT_DEV = '1'` antes de ejecutar el script. Las capturas y los resultados de cada ejecución quedan en `.tmp/compat`. La ausencia de APIs se consigna como limitación del motor. Una excepción de página o una comprobación funcional fallida da un código de salida distinto de cero.


