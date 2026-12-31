# Taller de pista

Costa Luz es un circuito de exhibición al mediodía. Las tribunas en terrazas, las banderas de la barrera y la doble franja en el cupé aluden a las carreras de playa. Plástico naranja, asfalto frío, cristales azules y neumáticos con radios marfil. La cámara baja gira del frente al seguimiento. Las ruedas se mueven con el avance y el tono del motor sigue la velocidad. El título inclinado y las cifras tabulares usan Space Grotesk.

## Primera prueba

Pulsa Acelerar. La trayectoria base sigue el óvalo. W activa el turbo, S frena y A/D permiten variar la línea. Las seis pruebas cambian el criterio de éxito. Para velocidad punta elige Volt 3 y relación larga. Prueba frenar a los 100 m en la prueba de precisión. La subida se representa mediante resistencia de pendiente en el mismo banco de circuito. El comportamiento es arcade. Historial separa la mejor puntuación del pico de velocidad. La curva superpuesta indica el primer punto de ventaja medido.

## Revisión

La vista original dejaba una columna sobre el techo y alternaba píxeles en el damero. Se apartó el pórtico, se corrigieron las juntas y la cámara muestra las tribunas. Los faros ahora sobresalen del morro. Los valores de par, agarre y tope permiten comparar ajustes antes de arrancar.
## Pruebas compartidas

`pnpm exec vitest run games/engineering/engineering.test.ts` recorre las doce misiones de ingeniería con las simulaciones del servidor. `node --import tsx games/engineering/preview.mjs` abre Chrome sin interfaz en un puerto local aislado y toma vistas de diseño y acción. Las pruebas humanas y las mediciones en dispositivos físicos siguen pendientes.

El servidor conserva diez versiones manuales o de ensayo por banco. Cada prueba almacena el plano, el resultado y una serie temporal acotada. El propietario del proyecto conserva los bancos de la sala, incluidos los doce más recientes en competencia. El fantasma interpola muestras del ensayo previo. El modo competitivo fija objetivo y presupuesto desde la sala. Se comparan los mejores resultados con tantos intentos como decida el anfitrión. En taller compartido se edita la misma máquina y el piloto puede entregar el mando.

La pestaña Control convierte bloques y texto en las mismas reglas. Una línea como `tiempo >= 1 : turbo = 1` compara un sensor con un número y escribe un valor permitido en un actuador. Límite de ocho reglas, 80 caracteres por línea y 512 en total. No hay llamadas, ciclos, memoria dinámica ni acceso al navegador desde el programa. Un error detiene la automatización y deja el control manual disponible.

