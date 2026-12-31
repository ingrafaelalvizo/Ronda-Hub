# Los 17 juegos de Ronda

Selecciona **Ingeniería** para abrir uno de los tres bancos de pruebas. En **Creativos** encontrarás el estudio, dibujo, doblaje y pintura. **En solitario** incluye juegos individuales y modalidades de práctica. **Para mi grupo** filtra por el tamaño actual de tu grupo. El buscador acepta texto sin acentos. Pulsa la imagen de un juego para ver la escena y los controles, **Jugar** para empezar con los valores por defecto y **Crear sala** para cambiar mapas, reglas o duración.

[Catálogo completo a 1366 px](screens/catalog/hub-1366.jpg) · [Vista de móvil](screens/catalog/hub-390.jpg) · [Cómo invitar a alguien](../README.md#invitar-y-cambiar-de-juego)

## Empieza por aquí

| Juego | Personas | Primera partida |
| --- | --- | --- |
| [Estudio 16](studio.md) | 1–6 | Elige Piano, graba con A S D F, vuelve a escuchar la toma y abre Edición. |
| [Quinta Cuerda](art/fifth-line.md) | 2–8 o práctica | Engánchate a la grúa con E, apunta a otra fachada y mantén C. Acelera hacia la salida con Mayús. Suelta las cuerdas por separado. T inicia el circuito de seis aros. |
| [GalaxyKeepers](art/galaxykeepers.md) | 1–8 | Elige héroe, fija el rumbo a Mossgrave y aterriza con Espacio. Lleva el botín a la bodega y despega antes de que acabe la noche. |
| [Taller de pista](art/pista.md) | 1–4 | Ajusta el motor y la transmisión. Prueba la aceleración y compara dos curvas desde Historial. |
| [Pulso lógico](art/pulso.md) | 1–4 | Completa el semáforo conectando piezas en la cuadrícula. Pulsa Paso para seguir las señales. |
| [Tinta de ida y vuelta](art/tinta.md) | 2–10 | Dibuja la frase o describe la ilustración que recibas. Entrega tu página y descubre la transformación al final. |
| [Jardín compartido](art/jardin.md) | 1–6 | Gira los canales para regar los brotes, elige pigmentos, pinta y guarda una postal. |
| [Cabina improvisada](art/cabina.md) | 1–6 | Elige el corto y edita las frases. Para doblar con voz, usa una sala privada y comparte cada toma cuando quieras. |
| [Turno de vuelo](art/vuelo.md) | 1–8 | Elige Salto de 4 min, mantén la asistencia y usa Potencia máxima. Entrega el control a la segunda persona y coordina la llegada. |
| [Cielo partido](art/cielo.md) | 2–12 o práctica | Sigue los ocho anillos con las flechas. En escolta, localiza al carguero y vigila el radar. |
| [Distrito de lluvia](art/distrito.md) | 2–10 o práctica | Entra al objetivo móvil, usa las coberturas y defiende el punto junto a tu equipo. |
| [Pacto de los ríos](art/pacto.md) | 2–8 o práctica | En Ciudad libre, construye una casa y una cantera. Intercambia piedra por derecho de paso. |
| [Aleta a la vista](art/aleta.md) | 2–10 o práctica | Repara boyas con E y alcanza el barco. Al jugar como tiburón, sigue las vibraciones y reserva el impulso para el último tramo. |
| [Último compás](art/compas.md) | 2–8 o práctica | Prueba el alcance de J y K contra el entrenador. H muestra las zonas de impacto. En grupo se enfrentan dos y los demás esperan su turno. |
| [Costa abajo](art/costa.md) | 2–8 o práctica | Acelera con W, derrapa con espacio y usa Mayús al salir de la curva. En contrarreloj compites contra tu mejor vuelta. |
| [Club de las mareas](art/mareas.md) | 1–8 | Arrastra hacia atrás y suelta. En el primer hoyo prueba un tiro recto al 75 %. V cambia la cámara. |
| [Sobremesa orbital](art/orbital.md) | 2–8 o práctica | Elige una ruta para ver su coste. Paga con tus cartas, negocia o roba antes de pasar. |

## Cómo llevar un auto del taller a la carrera

Abre tu propio Taller de pista. Modifica una pieza, pulsa **Guardar plano** y comprueba la versión en **Historial**. Sal al inicio y elige **Costa abajo → Crear sala → Garaje → Permitir planos del Taller**. También puedes elegir Contrarreloj. Una vez en pista y con el auto detenido, selecciona **Mi diseño del taller**.

El servidor consulta el proyecto del propio conductor. Usa el banco compartido si existe o su banco individual. Solo transmite la disponibilidad del auto a la carrera. El reglaje intercambia aceleración por respuesta de dirección dentro de los límites de los vehículos de serie. La carrocería de carrera es propia. Los programas y la telemetría se quedan en el taller.

## Alcance de esta versión

Los quince títulos del hito E tienen reglas jugables, cliente, servidor y opciones de sala. Se incluyeron también los juegos del anexo y los tres propuestos para más adelante. Algunos detalles del diseño largo siguen en versión inicial.

- El escritorio con teclado y ratón es la plataforma probada. Falta soporte general de mando, reasignación completa y pruebas en móviles físicos. Los títulos 3D necesitan WebGL 2.
- La aviación usa sistemas ficticios y trayectorias simplificadas. Los paneles del avión son controles sobre la vista 3D. Faltan una cabina completamente manipulable, más escenarios y meteorología volumétrica. Ninguno sirve como instrucción de vuelo.
- Los talleres usan física de juego y reglas acotadas. El combate urbano, las rutas de comercio, la conducción y el movimiento de la pelota simplifican la geometría y la simulación. El minigolf ofrece seis hoyos y dos longitudes de partida.
- Las partidas breves y los ensayos sintéticos cubren reglas y errores frecuentes. Quedan las pruebas de equilibrio con grupos humanos, la revisión completa de animaciones en todos los estados, sesiones largas en varios equipos y redes con latencias distintas. Las tasas medidas en una escena de práctica no predicen el rendimiento de todo el catálogo.

[Verificación](verification.md) · [Estado general](PROGRESS.md) · [Arquitectura](architecture.md) · [Recursos y atribución](assets.md)