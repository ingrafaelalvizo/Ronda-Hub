# Club de las mareas

Un campo flotante de minigolf flanqueado por muelles y veleros. La cámara alta permite ver el fieltro menta, las bandas de madera, el hueco oscuro y el banderín rojo. El barco y las casas aportan escala. Una señal breve acompaña el golpe y otra confirma que la pelota ha entrado.

![Vista de Club de las mareas](../../apps/web/public/mareas.jpg)

## Cómo jugar

Elige tres o seis hoyos. Arrastra hacia atrás y suelta para tirar. Las flechas ajustan orientación y potencia. Usa espacio para golpear, Esc para cancelar y V para revisar el terreno. Prueba un 75 % de fuerza en línea recta en Primera brisa.

Los jugadores golpean en paralelo. Cada hoyo concede nueve tiros y 110 segundos. Si se agota el límite sin embocar, se anotan diez golpes. Estudia el rebote de los muros y el ciclo del ferry. El cierre reproduce el tiro destacado cuando existe.

## Revisión

Se comprobó el marcador de los dos participantes en navegador. El script de búsqueda de tiros usa los mismos pasos de física que el servidor y encontró recorridos de uno o dos golpes en cada hoyo. Las [pruebas de regresión](../../tests/putts.test.ts) repiten esas entradas, comprueban tiros débiles y extremos y verifican el retorno tras caer al agua. La simulación se realiza en el plano de juego y el peralte del tercer hoyo aplica una fuerza lateral.

[Todos los juegos](../expansion.md) · [Pruebas y mediciones](../verification.md)
