# Hito 5: repaso de vocabulario

## Qué hace

- Página `vocabulario.html` («Mis palabras», desde el tooltip o desde «Opciones») con tres vistas: **Lista**, **Repaso** y **Estadísticas**.
- Cada palabra guardada entra en un repaso espaciado de cinco cajas.
- La lista se busca (término, significado y nota, sin distinguir mayúsculas ni acentos), se filtra por libro, capítulo y estado, se ordena por fecha o término, y permite editar, copiar la nota, borrar (con confirmación) y volver al capítulo.

| Archivo | Responsabilidad |
|---|---|
| `src/core/review/leitner.ts` | Cajas, fechas locales, cola del día y cifras |
| `src/core/review/vocab.ts` | Filas de la lista, filtros y orden |
| `src/core/book.ts` | Libro y capítulo de una ruta, títulos y enlace de vuelta |
| `src/core/store/` | Esquema 3: progreso y títulos |
| `src/vocab/` | La página: lista, repaso, estadísticas y cambio de día |

## Decisiones

### Reglas de Leitner

| Caja | Días hasta el repaso siguiente |
|---|---|
| 1 | 1 |
| 2 | 2 |
| 3 | 4 |
| 4 | 8 |
| 5 | 16 |

- Una palabra nueva entra en la caja 1 y está pendiente el mismo día en que se guarda.
- «La sabía»: sube una caja. En la caja 5 se queda en ella y pasa a **aprendida**. Una aprendida sigue volviendo cada 16 días.
- «No la sabía»: vuelve a la caja 1, deja de estar aprendida y vuelve al día siguiente.
- El intervalo es el de la caja **a la que llega** la palabra.
- Está pendiente cuando hoy es igual o posterior a `proximo`. La cola va de la fecha más antigua a la más reciente y, a igual fecha, de la caja más baja.
- Una respuesta solo cuenta si la palabra está pendiente. Así la misma tarjeta respondida dos veces (dos pestañas) no sube dos cajas.

### Días de calendario y horario de verano

Las fechas son textos `AAAA-MM-DD` en hora local. No se suman milisegundos: el día del cambio de hora tiene 23 o 25 horas, y sumar 24 h a las 23:30 saltaría o repetiría una fecha. `addDays` opera sobre año, mes y día (con UTC como calendario neutro, sin cambios de hora). Una tarjeta fallada a las 23:59 está pendiente a las 00:01, sin esperar 24 horas ni la medianoche UTC.

Si cambias de zona horaria, las fechas guardadas no se convierten: «hoy» pasa a ser el de la zona nueva.

### Quién decide qué día es

La página. Envía su `now` en `review:get` y `review:answer`, y el service worker no usa su propio reloj para programar. La pregunta y la respuesta se refieren al mismo instante que ve el usuario, y las funciones del núcleo son puras (ninguna llama a `Date.now()`). El worker sí fecha lo que se guarda.

Una página abierta a través de la medianoche lo detecta con un temporizador de 30 s y al volver a ser visible; la cola se rehace.

### Esquema 3

`repaso` (un progreso por entrada, con su mismo id) y `capitulos` (`pathname` → libro y capítulo). La migración `2 → 3` pone cada palabra en la caja 1, pendiente el día local en que se creó, y deja `capitulos` vacío. Los archivos de las versiones 1 y 2 se importan; uno de la versión 3 exige progreso para cada palabra y ninguno sin palabra. Una versión anterior de Lector no puede leer datos de la 3.

Borrar una palabra (o su último lugar) borra su progreso. El título de un capítulo se borra cuando ya no queda nada guardado en él.

Los mensajes nuevos son `vocab:list`, `review:get` y `review:answer`. El worker sigue siendo el único que escribe.

### Los títulos son datos opcionales

Se toman de `document.title` con la forma `<capítulo> | <libro>` (gana el último ` | `). Sin separador, todo es el capítulo y el libro se nombra con el identificador de la ruta. Sin título guardado (datos anteriores), la lista muestra el archivo del capítulo y nombra el libro por cualquier otro capítulo suyo que tenga título. Las rutas que no son `/library/view/<libro>/<id>/<archivo>` van a «Otros».

### Seguridad del enlace de vuelta

El `pathname` puede venir de un archivo importado. Solo se crea el enlace si empieza por una sola `/` y no tiene `\` ni caracteres de control (el analizador de URL lee `\` como `/` y descarta tabuladores y saltos, lo que cambiaría el destino), y si la URL resultante conserva el origen del lector. El origen se fija al compilar: `https://learning.oreilly.com`, o `http://localhost:5179` en desarrollo. Se abre con `rel="noopener noreferrer"`.

### Una sola lista

La lista de palabras salió de la página de opciones: ahora está solo en `vocabulario.html`. Opciones conserva marcas, exportar, importar, borrar todo, glosario y atajos. La lista es por palabra (antes, por capítulo), con sus lugares dentro.

El tooltip abre la página con `chrome.tabs.create`, que no pide ningún permiso. El único permiso sigue siendo `storage`.

### Accesibilidad

- El reverso no está en la página hasta pedirlo.
- Al mostrarlo, el foco va a la respuesta y no a un botón de calificar: un segundo `Intro` o `Espacio` no califica.
- Cada tarjeta nueva se anuncia con `aria-live`.
- La animación solo existe si no se ha pedido reducir el movimiento.

## Medidas

Chromium 161 de Playwright, 1.000 palabras sembradas, 29-12-2026. Límites de la prueba entre paréntesis.

| Medida | Valor |
|---|---|
| Abrir la página hasta ver las primeras 100 filas | 50 ms (5 s) |
| Buscar (manejador y maquetación) | 2 ms (1 s) |
| Quitar la búsqueda | 5 ms (1 s) |
| Ordenar por término | 6 ms (1 s) |
| Filtrar por libro | 7 ms (1 s) |
| «Mostrar más» | 61 ms (3 s) |
| Empezar un repaso de 1.000 tarjetas | 60 ms (3 s) |
| Responder una tarjeta | 103 ms (3 s) |
| Tamaño almacenado | 585 kB |

La lista se pinta en tandas de 100. Con esa densidad (datos inventados y cortos), los 10 MB de `storage.local` dan para unas 15.000 palabras.

## Cómo se prueba el tiempo

- Unitarias: cada archivo que depende de la zona pone `process.env.TZ = 'America/New_York'` (los archivos corren en procesos aparte) y `leitner.test.ts` comprueba que enero y marzo tienen distinto desfase.
- E2E: `page.clock` de Playwright en `vocabulario.html`. Como la página envía `now`, basta con su reloj. El worker conserva el real, así que los días falsos empiezan mañana.

## Problemas encontrados

- La página local usaba rutas sin identificador de libro. Ahora también acepta `/library/view/<libro>/<id>/<archivo>` y pone un `document.title` inventado por capítulo.
- Un archivo v2 con `repaso` se rechaza como campo desconocido, en vez de sobrescribirlo en silencio.

## Criterios de aceptación

Pruebas e2e en `tests/e2e/vocab.spec.ts`.

| Criterio | Cubierto por |
|---|---|
| [x] Lista con libro y capítulo, búsqueda, filtros y enlace que muestra la marca | "lists words with book and chapter…"; `vocab.test.ts`, `book.test.ts` |
| [x] Repaso con teclado, frente y reverso, intervalos hasta aprendida | "reviews with the keyboard…"; `leitner.test.ts` |
| [x] Medianoche local | "a missed card comes back at local midnight…"; `leitner.test.ts`, `vocab.test.ts` |
| [x] Horario de verano, fin de mes y de año, 29 de febrero | `leitner.test.ts` |
| [x] El progreso sobrevive al cierre del navegador | "keeps the progress after the browser is closed" |
| [x] Exportar, borrar todo e importar, con glosario y progreso | "exports, clears and imports…"; `store-review.test.ts` |
| [x] Borrar quita el progreso desde tooltip, lista y último lugar | "deleting a word removes its progress…"; `store-review.test.ts` (3.000 operaciones al azar) |
| [x] Archivo v2 se importa; `repaso` mal formado se rechaza | "imports a version 2 export…"; `store-review.test.ts` |
| [x] 1.000 palabras | "stays quick with 1,000 words" |
| [x] Solo `storage`, sin red, hitos 1 a 4 | `manifest.test.ts`; comprobación de peticiones; las demás e2e |

Cambios en pruebas anteriores: en `marks.spec.ts` y `phrases.spec.ts` las filas de palabras se comprueban en `vocabulario.html` (borrar pide confirmación), la versión esperada es la 3, y la lista ya no tiene encabezados por ruta. En las unitarias del almacén, los datos de ejemplo y las versiones esperadas pasan a la 3.

## Pendientes y límites conocidos

- **Nada de este hito está verificado en learning.oreilly.com**, en particular la forma de `document.title` y de las rutas. Si el sitio actualizara el título después que la URL, se guardaría el del capítulo anterior.
- No probado con lectores de pantalla reales.
- La búsqueda no distingue «ñ» de «n».
- «Mis palabras» abre una pestaña nueva cada vez.
- No se puede deshacer una respuesta del repaso.
- Si el almacén cambia desde otra pestaña, la lista se redibuja y puede perder el foco del teclado (no mientras se edita).
