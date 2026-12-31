# Pulso lógico

Una maqueta escolar controla una calle con comercios de toldo rayado, un elevador de cristal y una cinta industrial. Resolución de escena 352 × 66, sin suavizado, contorno de un píxel y coordenadas enteras. Paleta de tinta azul, ladrillo, crema y menta. La luz cambia el tráfico y los motores mueven la maqueta. El tablero 9 × 5 conserva botones nativos con foco visible. Las señales también se distinguen en el analizador y mediante tonos.

## Primera prueba

En Semáforo, coloca un inversor en cualquier cable de la fila roja y pulsa Probar. V sigue a A y R invierte B, que comparte el pulso de A. En las otras dos misiones sustituye la puerta central por Y o por O excl. Las puertas reciben pulsos de vecinos cuyas flechas apuntan a ellas. M retrasa un pulso, T exige dos consecutivos, +1 alterna en los flancos y µ lee la salida de Control. Las pruebas ocultas del servidor usan una secuencia adicional y las cuatro combinaciones posibles. Al detener la partida se conservan las muestras de salida.

## Revisión

La primera pasada mostraba flechas aisladas sobre casillas del mismo tono. Se unieron las pistas y se añadieron contactos al encapsulado de cada puerta. El analizador usa un eje de doce pulsos que se mantiene estable al cambiar la frecuencia del reloj.
## Pruebas compartidas

`pnpm exec vitest run games/engineering/engineering.test.ts` recorre las doce misiones de ingeniería con las simulaciones del servidor. `node --import tsx games/engineering/preview.mjs` abre Chrome sin interfaz en un puerto local aislado y toma vistas de diseño y acción. Las pruebas humanas y las mediciones en dispositivos físicos siguen pendientes.

El servidor conserva diez versiones manuales o de ensayo por banco. Cada prueba almacena el plano, el resultado y una serie temporal acotada. El propietario del proyecto conserva los bancos de la sala, incluidos los doce más recientes en competencia. El fantasma interpola muestras del ensayo previo. El modo competitivo fija objetivo y presupuesto desde la sala. Se comparan los mejores resultados con tantos intentos como decida el anfitrión. En taller compartido se edita la misma máquina y el piloto puede entregar el mando.

La pestaña Control convierte bloques y texto en las mismas reglas. Una línea como `tiempo >= 1 : turbo = 1` compara un sensor con un número y escribe un valor permitido en un actuador. Límite de ocho reglas, 80 caracteres por línea y 512 en total. No hay llamadas, ciclos, memoria dinámica ni acceso al navegador desde el programa. Un error detiene la automatización y deja el control manual disponible.

