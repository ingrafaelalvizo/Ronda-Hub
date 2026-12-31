# Pacto de los ríos

El aspecto de la ciudad se inspira en las maquetas de pueblos ribereños. La cámara en tres cuartos deja ver los tejados de terracota, los surcos de trigo y los canales. El río verde azulado separa las dos orillas. El puerto y el reloj marcan el centro de cada ciudad. Los puestos tienen toldos a rayas y las banderas llevan motivos geométricos. Cada ciudad tiene un símbolo propio en el diario y en las listas de vecinos. Se usaron modelos originales de Three.js y las fuentes Georgia y Space Grotesk.

Al bajar la producción se detiene el humo de los talleres sin recursos. Las aspas del molino se ralentizan cuando faltan trabajadores. El puente muestra los colores del ocupante y hasta cinco figuras de guardia. El indicador de Río da la cifra exacta. La opción de movimiento reducido anula las animaciones ambientales y los desplazamientos suaves de cámara.

## Primera partida

1. Elige Ciudad libre y Prosperidad para aprender contra el consejo automático. En una sala para dos a ocho personas, Ciudad compartida permite repartir la construcción, la diplomacia y el ejército de una sola ciudad. Todos tienen acceso a los tres. Dos alianzas agrupa las ciudades por orilla. Ciudades rivales permite pactar alianzas de dos durante la partida.
2. Pulsa una parcela marcada para levantar una casa. Selecciona Cantera y después una parcela libre. Las cosechas llegan cada seis segundos. El oro paga a los soldados. El trigo alimenta a la población y a la milicia. Construye terrazas si escasea el trigo. Una ciudad abastecida aumenta su población hasta llenar las viviendas. Los caminos mejoran la producción. Cada ciudad recibe una bonificación regional.
3. Arrastra el mapa, usa WASD o activa el desplazamiento por borde en Consejo. Acerca la vista con la rueda o los botones. En Diario puedes centrar una ciudad aliada y revisar las últimas dieciséis entradas de la economía. Los costes de construcción se deducen al colocar cada edificio. Retirar una obra libera la parcela sin devolver recursos.
4. Elige Río, construye el puente local y asigna defensores. El control cambia si el atacante supera la guarnición más el apoyo defensivo. Explorar un puerto rival revela la ciudad durante 45 segundos y permite disputar un puente lejano. La niebla se calcula en el servidor.
5. Desde Pactos, ofrece ocho piedras por paso libre durante cinco minutos. Quien recibe la oferta puede firmar, responder con otros términos o rechazarla. Los borradores caducan en 45 segundos. Si no hay un puente con acceso para ambas ciudades, el envío entre orillas tarda 20 segundos en barcaza. La calzada y los puentes tardan ocho. Las rutas se fijan al partir. Una caja dorada señala cada entrega activa. Las otras barcazas ambientan el río.

Cada firma reserva la carga de ambos lados en la misma operación. La ruptura de un pacto vigente cuesta hasta cuatro de oro. Vencer o romper el acuerdo devuelve la carga pendiente y revoca los permisos. Solo el acuerdo de comercio permite al proponente repetir el intercambio tras cada entrega. El pacto de defensa impide ataques mutuos y aporta un defensor adicional si hay reservas. Una alianza comparte visión, puntos, defensa y paso.

## Resultado y recuperación

El objetivo puede ser 170 puntos de prosperidad por ciudad aliada, seis monumentos en conjunto o 90 segundos acumulados de control de puentes. La prosperidad suma cinco por familia, seis por intercambio bilateral entregado, dos por camino, cuatro por taller, doce por monumento y uno por cada cuatro de oro hasta 35. Al cumplirse los cinco o diez minutos gana el mayor avance proporcional. En igualdad de avance se comparte la victoria.

El hub conserva la plaza durante el periodo de reconexión. Si sale el último administrador de una ciudad, el consejo automático pasa a gestionarla. El consejo construye, abre un puente libre al minuto y acepta propuestas sencillas en las que recibe tanto como entrega. Los pactos de alianza quedan reservados a los jugadores.

En una sala privada usa Consejo y guardado. Los participantes disponen de 30 segundos para aceptar por unanimidad. Para recuperar la partida inicia una sala con el mismo anfitrión, los perfiles que participaron al guardar y las mismas opciones. Pulsa Reanudar y recoge las confirmaciones. La instantánea conserva el reloj, las obras, la exploración, los pactos y las cargas en tránsito.

## Revisión y pruebas

La primera vista dejaba una orilla desnuda, ocultaba parte del reloj y recortaba las aspas. Se amplió el bosque, se elevó el tejado de la torre y se adelantó el eje del molino. La segunda captura muestra las dos ciudades tras levantar una casa, abrir el puente y explorar la otra orilla.

- `node --import tsx games/engineering/preview.mjs pacto` abre Chrome local sin interfaz. La escena se guarda en `games/engineering/node_modules/.art/pacto-run.jpg`.
- `pnpm exec vitest run games/pacto/server.test.ts` comprueba las tres victorias, el empate, la defensa, la disputa del puente, el comercio, las contraofertas, la ruptura durante un envío, los votos y la visibilidad de ocho ciudades.

El combate se resuelve por números en cada puente y el transporte por tiempos según los permisos de paso. El trazado visual de una entrega es esquemático. Quedan pendientes las pruebas de equilibrio con grupos humanos de distintos tamaños.
