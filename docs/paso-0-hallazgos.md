# Paso 0 — Hallazgos sobre el lector de learning.oreilly.com

Investigación previa a diseñar una extensión de Chrome (Manifest V3) que muestre significados de palabras.

- **Fecha:** 2026-12-29
- **Alcance:** un solo libro, dos documentos (`preface03.html` y `ch01.html`), sesión iniciada, escritorio.
- **Método:** JavaScript en la página que devuelve solo estructura (etiquetas, clases, atributos, conteos, longitudes, booleanos). No se leyó texto del libro, ni cookies, ni cabeceras, ni APIs internas.
- **Convención:** "Observado" es lo que se midió en la página. "Supuesto" es una inferencia que no se comprobó.

> Nota de método: en una consulta se devolvió por error el valor del atributo `data-pdf-bookmark` de tres secciones, que contiene el título de la sección. No se volvió a leer ese atributo. Conviene excluirlo de cualquier inspección futura.

## 1. Tabla de hallazgos

| # | Pregunta | Respuesta | Evidencia (observada) | Confianza |
|---|---|---|---|---|
| 1a | ¿DOM principal, iframe o Shadow DOM? | DOM principal | 5 iframes, todos de 0×0, sin `src` y con 0 `<p>`. Único shadow root: `#immersive-translate-popup`, de otra extensión instalada, con 0 `<p>` | Alta |
| 1b | ¿Contenedor del capítulo? | `div#book-content` | Cadena: `main#main` → `#content-panel` → `article` → `section[data-testid="contentViewer"]` → `div[data-testid="enhancedAnnotatable"]` → `div#book-content` → `div.orm-ChapterReader-readerContainer` → `section[data-type]` | Alta |
| 1c | ¿Clases generadas o semánticas? | Mixtas: el shell usa clases con hash; el contenido usa nombres semánticos | Shell: `_contentSection_1fuan_98`, `css-zv7ju9`. Contenido: `#book-content`, `orm-ChapterReader-*`, `data-type`, `sect1`, `figure`, `inlineimage` | Alta |
| 1d | ¿Párrafos continuos o fragmentados? | Poco fragmentados | Prefacio: 104 `<p>`; 48 con un solo nodo de texto; promedio 3,48 nodos por párrafo; máximo 15. Los cortes vienen de `em` (102) y `strong` (79), no de spans por palabra. `user-select: auto` | Alta |
| 1e | ¿Hay `<p>` que no son del libro? | Sí | 20 `<p>` dentro del `article` pero fuera de `#book-content` (barra de progreso, estado de quiz) | Alta |
| 2a | ¿Recarga el documento al cambiar de capítulo? | No, es una SPA | La marca en `window` sobrevivió al pasar de `preface03.html` a `ch01.html` | Alta |
| 2b | ¿Cambia la URL? | Sí, con entrada nueva en el historial | El `pathname` cambió; `history.length` pasó de 2 a 3 | Alta |
| 2c | ¿El contenedor se reemplaza o se reutiliza? | `#book-content` y sus ancestros se reutilizan; sus descendientes se reemplazan | Mismo nodo (`===`) para `main`, `#content-panel`, `article`, `contentViewer`, `#book-content`. `.orm-ChapterReader-readerContainer` y `section[data-type]` quedaron desconectados y hay nodos nuevos | Alta |
| 2d | ¿La URL cambia por otras causas? | Sí: el fragmento (`#...`) cambia al desplazarse | El hash de la URL fue distinto en tres lecturas sucesivas dentro del mismo capítulo | Media |
| 3a | ¿Cuántas imágenes frente a párrafos? | 139 `img` frente a 185 `<p>` en el capítulo 1 | 139 `img` (todas PNG), 0 `svg`, 0 `canvas`, 88 `figure`, 0 `figcaption`, 2 `table`, 0 imágenes de fondo CSS | Alta |
| 3b | ¿Tamaños? | Alto de 13 a 720 px (mediana 156); ancho de 20 a 626 px (mediana 250) | 59 de menos de 100 px de alto, 53 entre 100 y 400 px, 27 de más de 400 px. 88 en `div.figure`, 51 en `span.inlineimage` | Alta |
| 3c | ¿Qué proporción del capítulo es imagen? | Hasta 51 % del alto, frente a 23 % de párrafos | Suma de altos de `img`: 29 023 px; de `<p>`: 13 150 px; alto de `#book-content`: 56 603 px. Es cota superior: imágenes lado a lado se cuentan dos veces | Media |
| 3d | ¿SVG con `<text>` seleccionable? | No hay SVG en el contenido | 0 `svg` y 0 `svg text` dentro de `#book-content` | Alta |
| 3e | ¿Texto alternativo útil? | No | Las 139 `img` tienen `alt`, con longitud promedio de 5 caracteres | Alta |
| 3f | ¿Cuántas figuras llevan texto importante? | 6 de 10 | Dato aportado por el usuario sobre una muestra de 10 figuras; no se abrieron las imágenes | Media |
| 4a | ¿Cómo marca el subrayado nativo? | Envuelve el texto en un `span` | Antes: `a a #text(310)`. Después: `a a span.orm-annotation-highlight > #text(139)`, `#text(171)`. Nodos de texto 1 → 2; elementos 2 → 3; longitud total 310 en ambos casos | Alta |
| 4b | ¿Qué atributos lleva el `span`? | `class`, `id`, `data-annotation-id`, `tabindex`, `style` | Clases `orm-annotation-highlight orm-annotation-highlight-yellow`. `id` y `data-annotation-id` son el mismo UUID | Alta |
| 4c | ¿Usa capa superpuesta o CSS Custom Highlight API? | Ninguna de las dos | `CSS.highlights.size` es 0 antes, después y tras recargar. Las únicas mutaciones dentro de `#book-content` fueron el `span` y un atributo de floating-ui | Alta |
| 4d | ¿Mismo resultado tras recargar? | Sí, idéntico | Misma secuencia de nodos, mismas longitudes (139 + 171), mismo UUID, mismos cinco atributos | Alta |
| 5a | ¿Aparece un menú nativo al seleccionar? | Sí | `div[data-testid="annotatable-add-popup"]`, 408×43 px, `position: absolute`, `z-index: 3`, 10 px debajo de la selección, con 5 botones | Alta |
| 5b | ¿Dónde se inserta? | Como hermano de `#book-content` | Su padre es `div[data-testid="enhancedAnnotatable"]`, el mismo padre de `#book-content`. No modifica el párrafo. Tras recargar, sin selección, no existe en el DOM | Alta |
| 5c | ¿Efectos colaterales del menú? | Pone `data-floating-ui-inert` en `#book-content` mientras está abierto | Mutación de atributo registrada al abrir y al cerrar; ausente tras recargar | Alta |
| 5d | ¿`CSS.highlights` disponible? | Sí, y el sitio no lo usa | `'highlights' in CSS` es `true`; registro vacío | Alta |
| 5e | ¿`document.caretPositionFromPoint` disponible? | Sí | `typeof` devuelve `function`; también existe `caretRangeFromPoint` | Alta |
| 5f | ¿Otros actores en la página? | Otra extensión ya inyecta un shadow host | `div#immersive-translate-popup` con `shadowRoot` abierto | Alta |

## 2. Selectores encontrados y fragilidad

| Selector | Para qué sirve | Fragilidad | Motivo |
|---|---|---|---|
| `#book-content` | Raíz del contenido del libro; sobrevive al cambio de capítulo | Baja | `id` semántico, único en el documento, mismo nodo entre capítulos |
| `[data-testid="contentViewer"]` | Sección que envuelve al lector | Baja a media | Los `data-testid` suelen ser estables, pero existen para pruebas del sitio y pueden renombrarse sin aviso |
| `[data-testid="enhancedAnnotatable"]` | Padre común de `#book-content` y del menú nativo | Baja a media | Igual que el anterior |
| `.orm-ChapterReader-readerContainer` | Envoltorio que se reemplaza en cada capítulo | Baja a media | Nombre de sistema de diseño (`orm-`), sin hash. Lleva una clase adicional de tema (`orm-ChapterReader-white`) que cambia con el modo de color |
| `#book-content section[data-type]` | Raíz semántica del capítulo (`preface`, `sect1`, ...) | Baja | Proviene del HTML del libro, no de la aplicación. Puede variar entre editoriales o formatos |
| `#book-content p` | Párrafos del libro | Baja | Los `<p>` no tienen clase ni `id`. Hay que acotar a `#book-content` para no incluir los 20 `<p>` de interfaz |
| `.orm-annotation-highlight` | Subrayados nativos | Baja a media | Clase sin hash; la variante de color es una clase aparte (`-yellow`) |
| `[data-annotation-id]` | Subrayados nativos, por atributo | Baja | Atributo de datos funcional, con UUID |
| `[data-testid="annotatable-add-popup"]` | Menú nativo de selección | Baja a media | `data-testid`. Su clase (`css-6zrnk1`) es generada y no debe usarse |
| `[data-testid="add-highlight-button"]` y similares | Botones del menú (`color-picker-button`, `add-note-button`, `copy-text-button`, `copy-link-button`) | Baja a media | `data-testid` |
| `div.figure img`, `span.inlineimage img` | Figuras de bloque e íconos en línea | Baja | Clases del HTML del libro; pueden variar entre títulos |
| `main#main`, `#content-panel` | Shell de la aplicación | Media | `id` semánticos, pero pertenecen al shell y no al lector |
| `._contentSection_1fuan_98`, `._contentViewer_105ec_1`, `.css-zv7ju9`, `.css-6zrnk1` | Ninguno recomendable | Alta | Clases con hash (CSS Modules y Emotion). Supuesto: cambian con cada despliegue del sitio |

## 3. Implicaciones para la extensión

**Dónde inyectar**

- Alcanza con un content script en el documento principal. No hace falta inyectar en iframes ni atravesar Shadow DOM.
- El script debe limitarse a `#book-content`. Fuera de ese nodo hay párrafos de interfaz y mucha actividad de mutaciones (barra de progreso, tabla de contenidos) que no interesan.

**Ciclo de vida**

- El cambio de capítulo no recarga el documento, así que el content script se ejecuta una sola vez por pestaña. No puede depender de la carga de página para inicializarse en cada capítulo.
- `#book-content` persiste y sus hijos se reemplazan. Observar los hijos directos de ese nodo es la señal más directa de "capítulo nuevo".
- Usar el cambio de URL como señal es menos fiable: el fragmento cambia al desplazarse, por lo que habría que comparar solo el `pathname`.
- Cualquier referencia a nodos de un capítulo queda huérfana al navegar. El estado de la extensión no debe guardar nodos entre capítulos.

**Cómo localizar la palabra**

- El texto está en nodos largos y continuos, así que obtener el nodo y el offset bajo el puntero con `caretPositionFromPoint` y expandir hasta los límites de palabra es viable.
- Una palabra puede quedar repartida entre dos nodos en dos casos: en el borde de un `em` o `strong`, y en el borde de un subrayado nativo que empiece o termine a mitad de palabra. La detección de límites debe poder cruzar nodos hermanos dentro del mismo párrafo.

**Cómo marcar sin romper el lector**

- El subrayado nativo modifica el DOM del párrafo (divide nodos de texto e inserta un `span`). Supuesto: el sitio guarda la posición del subrayado como rango relativo a la estructura del párrafo. Si la extensión también insertara elementos dentro de los párrafos, podría desplazar esos rangos o provocar subrayados mal ubicados.
- La CSS Custom Highlight API está disponible y el sitio no la usa, de modo que permite resaltar la palabra consultada sin tocar el DOM y sin colisión de nombres con el lector.
- La extensión no debería usar las clases `orm-annotation-*` ni el atributo `data-annotation-id`.

**Dónde poner la interfaz propia**

- El menú nativo aparece 10 px debajo de la selección y mide 408×43 px. Una interfaz propia que también reaccione a la selección y se ubique debajo quedaría encimada.
- Dos formas de evitar el choque: ubicar la interfaz propia en otra posición (por ejemplo arriba de la palabra), o activarla con un gesto distinto de la selección (doble clic, tecla modificadora, pasar el puntero). La segunda evita además que ambos menús aparezcan a la vez.
- La interfaz propia no debería insertarse dentro de `#book-content`: sus hijos se reemplazan al navegar y el nodo recibe `data-floating-ui-inert` cuando se abre el menú nativo. Supuesto: ese atributo indica que floating-ui trata el contenido como inerte mientras el menú está abierto.
- Un shadow host propio colgado de `body` aísla los estilos de la extensión de los del sitio (Emotion, CSS Modules) y de los de otras extensiones.

**Límite de cobertura por imágenes**

- En el capítulo medido, las imágenes ocupan hasta la mitad del alto, 6 de 10 figuras llevan texto importante según la muestra del usuario, y no hay `alt` ni `figcaption` aprovechables.
- Una extensión que solo lea texto del DOM no cubre ese contenido. Cubrirlo exigiría reconocimiento de texto en imágenes, que es una decisión de alcance aparte.
- Supuesto: esta proporción es propia de la serie del libro medido, muy visual, y sería menor en libros técnicos convencionales.

**Convivencia con otras extensiones**

- Ya hay una extensión de traducción inyectando su propio shadow host. Supuesto: al traducir puede modificar el contenido de los párrafos. La extensión nueva debería tolerar que el DOM de un párrafo cambie después de haberlo leído.

## 4. Lo que no se pudo comprobar

| Pendiente | Por qué no se comprobó | Cómo verificarlo |
|---|---|---|
| Si el `span` del subrayado viene en el HTML del servidor o lo inyecta el cliente al cargar | Tras recargar solo se vio el estado final. Distinguirlo exigía leer respuestas de red, fuera de las restricciones | En DevTools → Network, recargar y mirar las solicitudes que se disparan después del documento. O en Elements, poner "Break on → subtree modifications" sobre `#book-content` antes de recargar y ver si el `span` se inserta después del contenido |
| Subrayado que cruza un `em`, un `strong` o varios párrafos | Solo se probó una frase dentro de un único nodo de texto | Subrayar una frase que incluya texto en cursiva y otra que abarque dos párrafos; en Elements, contar cuántos `span.orm-annotation-highlight` aparecen y si comparten `data-annotation-id` |
| Si la posición del subrayado se guarda como rango dependiente del DOM | Requiere ver la carga útil que se envía al guardar | En Network, filtrar por la solicitud que se dispara al subrayar y revisar la forma de los datos enviados (offsets, XPath, selectores de texto) |
| Si las clases con hash cambian entre despliegues | Requiere observar el sitio en dos momentos distintos | Anotar hoy `_contentSection_1fuan_98` y volver a buscarla en unas semanas |
| Otros libros y formatos (vídeo, cursos, libros de otra editorial, código con `pre`) | Solo se abrió un libro; el capítulo medido tenía 0 `pre` | Repetir en un libro con mucho código: `document.querySelectorAll('#book-content pre').length` y revisar si `#book-content` existe |
| Navegación por tabla de contenidos, botón Atrás del navegador o enlace interno | Solo se probó el control "siguiente" | Guardar una marca en `window` y una referencia a `#book-content`; navegar por cada vía; comprobar que la marca sigue y que `ref === document.querySelector('#book-content')` |
| Cómo cambia el fragmento de la URL al desplazarse (`pushState` o `replaceState`) | No se midió `history.length` durante el desplazamiento | Anotar `history.length`, desplazarse varias secciones y volver a leerlo |
| Qué eventos escucha el lector (`mouseup`, `selectionchange`, `keydown`) | Los listeners no son enumerables desde JavaScript de página | En Elements, seleccionar `#book-content` y abrir el panel Event Listeners con "Ancestors" activado |
| Si el menú nativo aparece siempre debajo de la selección | Se observó una sola vez, con espacio libre abajo | Seleccionar una frase en la última línea visible de la ventana y ver si el menú se mueve arriba |
| Comportamiento del menú con selección por teclado o doble clic | Solo se probó arrastre con el mouse | Hacer doble clic sobre una palabra y comprobar si existe `[data-testid="annotatable-add-popup"]` |
| Notas (el botón `add-note-button`) | No se crearon notas | Crear una nota y comparar la estructura del párrafo igual que con el subrayado |
| Modos de color y tipografía del lector | No se cambió ninguna preferencia | Cambiar el tema y revisar qué clases cambian en `.orm-ChapterReader-readerContainer` y en su `section` ancestro (`ucvMode-*`, `ucvFamily-*`) |
| Proporción real de texto dentro de imágenes | La muestra fue de 10 figuras de un capítulo | Repetir el conteo en dos capítulos más y en un libro de otra serie |
| Ventana angosta o móvil | Solo escritorio | Activar el modo de dispositivo en DevTools y repetir la cadena de contenedores |

## Estado de la cuenta tras la investigación

Quedó un subrayado amarillo creado por el usuario durante la prueba, en el capítulo 1. No se creó ni modificó nada más.
