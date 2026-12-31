# Sobremesa orbital

Una carta de navegación nocturna en índigo y oro organiza nueve mundos ilustrados con lunas craterizadas, franjas de gas y anillos. Los cargamentos de Sol, Hielo, Brote y Plasma tienen color y símbolo. Las rutas completadas se vuelven continuas y los objetivos privados se perfilan en ámbar. La selección levanta las cartas. La pulsación produce una nota de sintetizador. Las ilustraciones son SVG originales y los símbolos de interfaz proceden de Lucide.

## Recorrido

De dos a ocho personas o práctica con la capitana Cobre. Cada turno dura 35 segundos. Elige una ruta para seleccionar automáticamente dos cartas, o escoge cartas para ver qué rutas puedes pagar. Al comprar una ruta se reponen las cartas. Cada ruta da tres puntos más uno si toca una anterior. Completar las dos rutas del encargo privado añade seis. Cada piloto puede usar la misma ruta una vez. También puede ofrecer a otro piloto una carta por otra antes de viajar. Solo ven la oferta los dos participantes. Un canje requiere aceptación y se resuelve una sola vez. La máquina acepta un canje válido si puede pagarlo.

Robar o agotar el reloj añade dos cartas y pasa el turno. Cuando no caben en el límite de diez se sustituyen las dos primeras. Tras seis o diez rondas, ganan los pilotos con mayor puntuación. Las manos, las ofertas y los objetivos se filtran por destinatario.

## Revisión

Se comprobó que la vista de terceros omite las ofertas y las cartas privadas. Las pruebas cubren doble gasto, respuestas duplicadas, una mesa de ocho y partida con la máquina. En Chrome se probó elegir la primera ruta con su selección de pago y completarla. El recorte de portada se ajustó para excluir el borde superior de las cartas. Ejecuta `pnpm exec vitest run games/orbital` y `node --import tsx games/arts/check.mjs`. No hay pruebas humanas de equilibrio.
