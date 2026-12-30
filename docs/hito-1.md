# Hito 1: palabra y oración con Option/Alt + clic

## Qué hace

Option/Alt + clic en una palabra dentro de `#book-content` ejecuta `console.log('[lector]', { palabra, oracion }, texto)`, donde `texto` repite ambos valores en texto plano (`palabra: … | oracion: …`). Nada más.

| Archivo | Responsabilidad |
|---|---|
| `src/core/segment.ts` | Palabra y oración en una posición de un texto (sin DOM) |
| `src/core/text-map.ts` | Bloque → texto plano y mapa de ida y vuelta a `(nodo, offset)` |
| `src/core/lookup.ts` | Une los dos anteriores |
| `src/content/caret.ts` | Posición del cursor bajo el puntero |
| `src/content/main.ts` | Eventos, comprobación del punto y salida en consola |

## Decisiones

| Decisión | Motivo |
|---|---|
| El content script coincide con todo el origen | El sitio es una SPA: se puede llegar a un libro sin cargar el documento |
| Listeners en `document` (captura), sin guardar nodos | Los hijos de `#book-content` se reemplazan en cada capítulo; todo se resuelve en cada evento |
| `text-map` conserva los espacios originales | Los offsets quedan 1:1 con los nodos |
| `br` y los bloques anidados aportan un `\n` sin nodo | Evita fundir palabras; el texto del bloque anidado pertenece a ese bloque |
| Un solo guion (U+002D, U+2010, U+2011) une palabras | `trade-off` es una palabra; rayas y `--` separan |
| Los saltos de línea se leen como espacios al segmentar oraciones | `Intl.Segmenter` corta la oración en cada salto, y el HTML puede traer saltos en medio de una oración |
| El punto del clic debe caer sobre los rectángulos de la palabra (margen de 2 px) | La API del cursor devuelve el texto más cercano aunque el clic esté en un margen |
| `preventDefault` en `mousedown` y `click`, solo si hay palabra | No crear selección (abre el menú nativo) y no descargar enlaces |
| `localhost:5179` solo en el build de desarrollo | El build de producción no accede a la página local |
| Sin hoja de estilos | No hay nada que pintar en este hito |

### Prueba de riesgo del pintado

Antes de la funcionalidad se pintó una palabra con `CSS.highlights` desde el content script. Funcionó en el mundo aislado y el usuario lo confirmó en el sitio real. La prueba se retiró; queda disponible para un hito posterior.

## Problemas encontrados

- **Clic lejos del texto:** `caretPositionFromPoint` devolvió un nodo de texto al pulsar bajo un párrafo o en el margen izquierdo. Sobre una imagen de bloque devolvió el elemento contenedor. Se resolvió con la comprobación de rectángulos.
- **Option/Alt + clic en un enlace:** sin `preventDefault`, Chromium descarga el destino.
- **Doble clic con Alt:** sin `preventDefault`, selecciona la palabra.
- **Saltos de línea del HTML:** cortaban oraciones; ver la decisión de arriba.

## Criterios de aceptación

| Criterio | Cubierto por |
|---|---|
| [x] Palabra dentro de `em` o `strong` | `lookup.test.ts`; e2e "finds words inside em and strong" |
| [x] Palabra partida entre nodos (incluido subrayado) | `lookup.test.ts` (caso `architect`); e2e "rebuilds a word split..." y "...native-style highlight splits it" |
| [x] `don't` y `trade-off` como una palabra | `segment.test.ts`, `lookup.test.ts`; e2e "keeps apostrophes and hyphens..." |
| [x] Funciona tras reemplazar los hijos sin recargar | e2e "keeps working after the chapter is replaced..." |
| [x] Nada fuera de `#book-content`, en imágenes ni en vacío | e2e "stays silent away from book words..." |
| [x] El clic no crea selección | e2e "never creates a selection" |
| [x] DOM de `#book-content` idéntico | `text-map.test.ts`, `lookup.test.ts`; e2e "leaves the book DOM identical..." |
| [x] `text-map` y segmentación con pruebas unitarias | `text-map.test.ts`, `segment.test.ts` |

Las e2e usan la página local, no el sitio real.

## Pendientes y límites conocidos

- Verificado en el sitio real (2026-12-29, un libro, dos capítulos): Option/Alt + clic registra la palabra y la oración correctas en palabra normal, en cursiva, con apóstrofo curvo y con guion; no hay registro en imágenes, espacio entre párrafos ni fuera de `#book-content`; sigue funcionando tras cambiar de capítulo sin recargar; el DOM de `#book-content` queda idéntico, sin selección ni menú nativo. El pintado con `CSS.highlights` también se confirmó allí.
- No verificado en el sitio real: palabra partida por un subrayado nativo (solo en la página local) y ausencia de descarga al hacer Option/Alt + clic en un enlace (solo se confirmó que no navega).
- Texto escrito directamente en un `div` sin bloque: no responde.
- Un `div` u otro contenedor no incluido en la lista de bloques, dentro de un bloque, puede fundir palabras contiguas.
- `br` y los bloques anidados no terminan la oración.
- La segmentación de oraciones puede fallar con abreviaturas.
- Palabras cortadas con guion entre líneas en el propio texto no se reconstruyen.
- Un guion discrecional (U+00AD) quedaría dentro de `palabra`.
- Si ya había una selección, el clic con Option/Alt sobre una palabra no la borra.
- El clic no se detiene (`stopPropagation`): el lector también lo recibe, por ejemplo sobre un subrayado nativo.
- El respaldo `caretRangeFromPoint` no tiene pruebas.
- Hito 2 o posterior: selección de frase con atajo, tooltip en un shadow host propio, pintado de la palabra consultada, diccionario.
