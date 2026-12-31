# Apogeo

> El juego se retiró. [GalaxyKeepers](galaxykeepers.md) ocupa su lugar en el catálogo.

La Bruma es una base meteorológica de sobremesa sobre mesetas violetas. La hora es el atardecer. El fuselaje de esmalte marfil, la cofia coral y los radios de color miel destacan frente al terreno mate. Un ojo de buey turquesa, la torre de cinco pisos y tres parabólicas inclinadas identifican el lugar. La cámara permite inspección orbital y conserva la escala del cohete durante la salida. Los paneles usan Space Grotesk y números tabulares. El escape responde al estado real del motor y el tono sigue la velocidad.

## Primera prueba

Pulsa Lanzar. La masa y la combinación de módulos determinan el impulso. La argolla marca el centro de masa estimado. El gráfico del editor anticipa el vuelo sin intervención manual y dibuja una banda ilustrativa de ±6 %. La cápsula se separa con E entre 90 y 135 unidades. En recuperación, abre la vela con P después del apogeo y corrige el viento con A o D. Prueba también las dos reglas de Control. Son unidades de juguete. El diseño usa anclajes fijos para cada categoría y simetría por pares, sin arrastre libre.

## Revisión

La vista inicial mostró la argolla atravesando el ojo de buey sin reflejar bien la carga. Ahora su altura procede de las masas por módulo. La cápsula se aparta según el instante de separación. La comparación se hace entre las curvas de altitud y el vuelo fantasma.
## Pruebas compartidas

`pnpm exec vitest run games/engineering/engineering.test.ts` recorre las doce misiones de ingeniería con las simulaciones del servidor. `node --import tsx games/engineering/preview.mjs` abre Chrome sin interfaz en un puerto local aislado y toma vistas de diseño y acción. Las pruebas humanas y las mediciones en dispositivos físicos siguen pendientes.

El servidor conserva diez versiones manuales o de ensayo por banco. Cada prueba almacena el plano, el resultado y una serie temporal acotada. El propietario del proyecto conserva los bancos de la sala, incluidos los doce más recientes en competencia. El fantasma interpola muestras del ensayo previo. El modo competitivo fija objetivo y presupuesto desde la sala. Se comparan los mejores resultados con tantos intentos como decida el anfitrión. En taller compartido se edita la misma máquina y el piloto puede entregar el mando.

La pestaña Control convierte bloques y texto en las mismas reglas. Una línea como `tiempo >= 1 : turbo = 1` compara un sensor con un número y escribe un valor permitido en un actuador. Límite de ocho reglas, 80 caracteres por línea y 512 en total. No hay llamadas, ciclos, memoria dinámica ni acceso al navegador desde el programa. Un error detiene la automatización y deja el control manual disponible.

