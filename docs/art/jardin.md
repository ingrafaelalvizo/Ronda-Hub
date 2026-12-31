# Jardín compartido

Las acequias y pequeños puentes de una huerta dan forma a un tablero visto desde arriba. El agua clara, las piedras de la fuente, las flores de seis pétalos y las mariposas se dibujan mediante Canvas 2D. Tres estaciones alternan verdes de primavera, turquesas y ocres. El borde de madera separa los canales interactivos del arroyo de fondo. Se reservaron los números para las recetas de pigmento, de modo que cada color tenga también una indicación textual. El sonido de giro cambia al llevar agua a una pieza.

## Recorrido

De una a seis personas. Gira las piezas hasta que el agua llegue desde la fuente al centro de cada botón floral. Elige el número del pigmento y toca el brote regado. Una flor correcta queda fijada. El servidor vuelve a calcular las conexiones con cada giro. Se avanza cuando todos los brotes tienen el pigmento indicado y reciben agua. La persona que abrió el jardín puede adelantar la transición. El modo de historia incluye tres tableros de dificultad creciente y también se puede jugar uno solo. En pintura libre todos los canales están conectados. Se pueden plantar flores sin receta y dibujar encima de la escena. Cada participante deshace o limpia solo sus trazos. La postal local combina la vista actual del huerto con los trazos del grupo.

## Revisión

El primer encuadre de 1280 por 668 mostraba una parte del lienzo por usar su resolución intrínseca. Se corrigió la escala y se verificó la coincidencia del tablero y la capa de dibujo. La captura usa los mismos giros y colores que acepta el servidor. Se comprobaron 120 semillas de generación, tres niveles consecutivos con entradas válidas y el aislamiento de trazos de seis autores. Ejecuta `pnpm exec vitest run games/jardin` y `node --import tsx games/arts/check.mjs`. Las pruebas de navegador usaron un ratón simulado en Chrome. Falta una prueba táctil en hardware.
