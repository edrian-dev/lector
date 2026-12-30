# Hito 2: tooltip, glosario y diccionario

## Qué hace

Option/Alt + clic en una palabra del libro abre un tooltip con la oración, el glosario, las expresiones reconocidas y la palabra del diccionario. Sustituye a la salida por consola del hito 1. La fuente del diccionario se describe al final.

| Archivo | Responsabilidad |
|---|---|
| `src/core/lemma.ts` | Candidatos a forma base |
| `src/core/phrases.ts` | Expresiones de varias palabras que incluyen la palabra pulsada |
| `src/core/glossary.ts` | Índice y validación del glosario |
| `src/core/dictionary.ts` | Formato de la fuente, fragmentos (`shards`) y lectura con caché |
| `src/core/resolve.ts` | Orden de las secciones |
| `src/core/placement.ts`, `theme.ts` | Posición del tooltip y tema claro u oscuro |
| `src/background/main.ts` | Service worker: glosario y diccionario |
| `src/ui/` | Shadow host, tooltip, contenido y estilos |
| `src/content/content.css` | Pintado `::highlight(lector-activa)` |
| `src/shared/messages.ts` | Contrato de mensajes |

## Decisiones

| Decisión | Motivo |
|---|---|
| Service worker con el glosario y el diccionario | Ninguna pestaña carga el diccionario; el content script solo pregunta |
| Diccionario en `dict/s_<prefijo>.json` según la primera palabra del lema | Se lee solo lo necesario. Caché LRU de 32 fragmentos. Un fragmento inexistente significa «sin entradas» |
| Glosario incluido en `background.js` | Es pequeño y el build lo valida |
| Mensaje `{ type: 'lookup', palabra, oracion, offsetInSentence }` → `{ ok, result, atribuciones }` o `{ ok: false, error }` | El desplazamiento identifica qué aparición se pulsó |
| Sin permisos nuevos | `background.service_worker` y la mensajería no los requieren; el worker solo lee archivos propios con `chrome.runtime.getURL`, sin `web_accessible_resources` |
| `content.css` declarado en el manifiesto | Es el único estilo que entra en la página |
| Mapas de fuente externos en desarrollo | El mapa incrustado falseaba el tamaño de `content.js` |

### Orden de búsqueda

1. Glosario (expresiones y formas base de la palabra).
2. Expresiones del diccionario (máximo 3, de la más larga a la más corta).
3. La palabra: se prueba tal cual, luego el lema que declara el diccionario y después sus formas base; **gana la primera que tenga entrada**.

Solo coincidencias exactas. Sin resultados, el tooltip lo dice.

### Formas base

Posesivo, verbos irregulares (más de 120), plurales irregulares y sufijos `-s`, `-es`, `-ies`, `-ed`, `-ied`, `-ing`, `-er`, `-est`, con consonante doblada y `e` muda. Como máximo 8 candidatos. Se generan candidatos de más; solo cuenta el que tiene entrada.

Límites:

- No hay categoría gramatical. Si la forma pulsada tiene entrada propia (`saw`, `left`, `found`), no se muestra además la del verbo irregular.
- `data` se mantiene como `data`.
- Una lista de excepciones (`this`, `bus`, `series`, `always`...) evita derivaciones falsas.

### Expresiones

- Secuencias de 2 a 5 palabras que incluyan la pulsada, sin cruzar puntuación, probando cada palabra en sus formas base.
- Verbos separables: partícula adverbial de una lista fija con hasta 3 palabras en medio (`set the system up`), solo si la entrada es un verbo. Se activa pulsando el verbo o la partícula.

Límites: sin análisis gramatical, todavía pueden aparecer falsos positivos (ver «Verbos separables» al final). No se reconocen huecos de más de 3 palabras.

### Posición

Arriba de la palabra, centrado y ajustado al margen; si no cabe, abajo, derecha e izquierda. Se usan todos los rectángulos de la palabra (puede ocupar dos líneas). Si no cabe entero en ningún lado, se reduce la altura al mayor hueco vertical y se desplaza por dentro. Solo si ese hueco no llega a 96 px se elige el lado con más espacio y se ajusta a la ventana: es el único caso en que puede tapar la palabra.

### Tema

Se toma el primer fondo no transparente desde el primer hijo de `#book-content` hacia arriba (así se incluye `.orm-ChapterReader-readerContainer`); si no hay, `prefers-color-scheme`. Solo lectura.

### Cierre y teclado

- Se cierra con `Esc`, clic fuera, el botón, una consulta nueva, cambio de capítulo (hijos de `#book-content` reemplazados o cambio de ruta) y cuando la palabra sale de la ventana. Al cerrar se libera el `Range`.
- El foco va al tooltip sin desplazar la página. `Tab` llega al botón y a las acepciones; las flechas mueven; `Espacio` o `Enter` marcan. La marca es solo visual: no se guarda nada.
- Las teclas pulsadas dentro del tooltip no llegan a la página.

## Problemas encontrados

- La barra fija de la página local se hace más alta en ventanas estrechas y tapaba la palabra en la prueba: la prueba coloca la palabra bajo la barra.
- En la ventana de 480×400 el tooltip completo no cabe ni arriba ni abajo; de ahí la reducción de altura.
- Para medir el tamaño natural hay que quitar `max-height`, lo que reinicia el desplazamiento interno; se guarda y se restaura.
- Tras recargar la extensión, el content script antiguo sigue en la pestaña: el tooltip pide recargar la página.
- Los archivos `dict/_*.json` cargan sin problema: Chromium solo reserva el prefijo `_` en la raíz de la extensión.

## Criterios de aceptación

| Criterio | Cubierto por |
|---|---|
| [x] El glosario va primero si el término está en ambas fuentes | `resolve.test.ts`; e2e "shows the glossary before the dictionary..." |
| [x] Forma base (`decides`, `systems`) | `lemma.test.ts`; e2e "offers the base form" |
| [x] `carried out` ofrece `carry out`, también desde `out` | `phrases.test.ts`; e2e "offers the expression before the single word" |
| [x] Sin resultado, lo dice y no inventa | e2e "says clearly when there is no result" |
| [x] Dentro de la ventana y sin tapar la palabra | `placement.test.ts`; e2e "stays inside the viewport..." y "fits a small viewport" |
| [x] No cambia desplazamiento, disposición ni DOM del libro | e2e "changes neither scroll, layout nor the book" |
| [x] Cierra con `Esc`, clic fuera, botón y cambio de capítulo | e2e "closes with Esc..." |
| [x] Usable con teclado | e2e "is usable with the keyboard" |
| [x] Modo oscuro | `theme.test.ts`; e2e "follows the theme of the reader" |
| [x] El diccionario no se carga por pestaña | e2e "keeps the dictionary in the worker..." |
| [x] Sin red | e2e: comprobación de solicitudes al cerrar cada prueba (ver límite abajo) |

Límite de la comprobación de red: las pruebas registran las solicitudes de las páginas. Las del service worker solo se inspeccionan en la prueba de fragmentos; el resto se apoya en que el código solo usa `fetch(chrome.runtime.getURL(...))`.

## Pendientes

- **Nada de este hito está verificado en learning.oreilly.com**: tooltip, tema, posición, convivencia con el menú nativo y con otras extensiones.
- Revisar las 36 entradas de `data/glosario.json` (`revisado: false`).
- Las palabras muy comunes (`set`, `run`) muestran decenas de acepciones; falta decidir si plegarlas.
- Guardar la acepción elegida (hito 3).
- Probado solo con el Chromium de Playwright.

## Fuente del diccionario

**Decisión** (del autor): WikDict inglés→español como base y el Wikcionario en español (solo entradas inglesas, vía kaikki.org) como complemento. En el tooltip van primero las definiciones del Wikcionario y debajo los equivalentes de WikDict con su glosa inglesa; cada bloque nombra su fuente.

**Motivo**: en [la comparación](comparacion-diccionarios.md) la combinación cubrió 48 de 50 términos. El Wikcionario redacta mejor y WikDict cubre mucho más.

### Cifras medidas (datos descargados el 29-12-2026)

| Dato | Valor |
|---|---|
| Lemas | 82.197 (22.612 de varias palabras) |
| Con WikDict / con Wikcionario | 78.094 / 15.946 |
| Formas flexionadas que apuntan a su lema | 2.515 |
| `data/generated/dictionary.json` | 17,6 MB |
| `dist/dict/` (fragmentos) | 545 archivos, 17,6 MB; el mayor, 383 kB (`s_re.json`) |
| Cobertura de los 50 términos (glosario + diccionario) | 49; falta `rely on` (sí aparece `rely`) |

Ocupa casi el doble de los 9 MB estimados en la comparación: el formato guarda la fuente, la categoría y la glosa de cada acepción con nombres de campo completos.

### Conversión

- Solo entran entradas con texto en español. Se descartan las filas de WikDict sin entrada léxica.
- La clave es la palabra en minúsculas; se conserva la grafía original para mostrarla (`lema`).
- Entradas de WikDict ordenadas por la importancia que declara la fuente; acepciones y equivalentes, en el orden original y sin repetidos.
- Las acepciones que solo dicen «pasado de…», «plural de…» no se muestran: alimentan `formaDe`. La búsqueda prueba la palabra pulsada, después ese lema declarado y por último las reglas.
- Textos recortados a 300 caracteres (definiciones y equivalentes) y 160 (glosa inglesa).
- La salida es determinista: dos ejecuciones con los mismos archivos dan el mismo resultado.

### Fragmentos

`dict/s_<prefijo>.json`, con dos letras de la primera palabra. Un prefijo cuyo fragmento pasaría de 400 kB toma una letra más; la lista va en `dict/INDEX.json`. El prefijo `s_` evita nombres reservados en Windows (`con.json`). El worker lee el índice una vez y solo los fragmentos que necesita cada consulta.

### Verbos separables

Con el diccionario grande, el hueco solo se admite si la entrada es un verbo y la partícula es `up, out, off, down, over, away, back, apart, along, around, through`. Las expresiones contiguas no cambian. Sobre 16 oraciones inventadas sin verbo separado, los falsos positivos bajaron de 3 (`make for`, `put on`, `ask for`) a 0; se siguieron reconociendo los 10 casos correctos. Sigue habiendo falsos positivos posibles: en «Hand the signed forms over» también aparece `sign over`. El glosario no exige categoría.

### Acepciones malas conocidas

Las fuentes traen para texto técnico `rollback` («abstinencia»), `stateless` («apátrida») y `upfront` («evidentemente»). No se filtran: el glosario las cubre y aparece primero, igual que `middleware`, `workaround`, `out of the box`, `overhead` y `bottleneck`.

### Actualizar los datos

```sh
pnpm dict:fetch --force   # descarga de nuevo y reescribe data/sources/SOURCES.json
pnpm dict:build
pnpm test                 # incluye las comprobaciones con el diccionario real
pnpm build
```

Las direcciones son fijas, pero los editores sustituyen los archivos: `SOURCES.json` guarda fecha, tamaño y SHA-256 de lo usado. La licencia y la atribución de los datos están en [`data/LICENSE-DATOS.md`](../data/LICENSE-DATOS.md), que también se copia a `dist/dict/`.
