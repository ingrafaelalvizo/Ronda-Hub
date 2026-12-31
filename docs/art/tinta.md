# Tinta de ida y vuelta

Una oficina postal de papel de estraza, fichas crema, tinta índigo y cinta bermellón. La paloma mensajera lleva una carta sellada y anuncia el inicio de la historia. La hoja de dibujo respeta una proporción de 8 por 5. La tipografía editorial en cursiva identifica las consignas y la interfaz de entrega usa una sans serif. El dibujo de portada es una entrega de prueba de un gato astronauta con pizza. Se hizo con los trazos, pinceles y colores admitidos por el juego. El personaje del correo es SVG original. Las entregas tienen una señal musical breve de síntesis local.

## Recorrido

Con tres a diez personas, escribe una ocurrencia o acepta la sugerencia. Los participantes alternan dibujo e interpretación durante tres o cinco páginas por historia. Con dos personas se empieza dibujando consignas secretas distintas. La otra persona recibe el dibujo y trata de descifrarlo. En el reto, tres trazos y el uso exclusivo de azul se validan en el servidor. Los otros dos retos se cumplen por honor.

La fase termina al entregar todos o vencer el reloj. Se recupera el último borrador, se marca la ausencia si estaba vacío y se aplica una consigna de reserva cuando falta la primera frase. Los borradores y páginas viven en memoria durante esa partida. Un usuario que se reconecta dentro de la reserva recupera su avance. En la revelación, la primera persona aún presente puede pausar hasta 25 segundos, avanzar o saltar la historia. Las demás pueden reaccionar. Los controles locales permiten ocultar la aportación o reportar al autor mediante la cola del hub. Solo se descargan postales propias. Hay un voto por persona. Entre historias empatadas gana la mostrada primero.

## Revisión

Se comprobó la entrada de puntero y el ciclo deshacer y rehacer en Chrome. En la revisión de portada se quitó del recorte la cinta de la mesa. En Vitest se ensayaron dos, tres, seis y diez participantes, secreto de las cadenas, expiración de turnos, regreso con borrador y sustitución del conductor. Las pruebas usaron la interfaz local del módulo y clientes de prueba. No hubo evaluación humana. Se reproduce con `pnpm exec vitest run games/tinta` y `node --import tsx games/arts/check.mjs`.
