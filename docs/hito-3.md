# Hito 3: las palabras guardadas siguen marcadas

## Qué hace

- Desde el tooltip se guarda una palabra o expresión con su significado (la acepción elegida, editada o escrita a mano) y una nota opcional.
- Al volver al capítulo, el lugar guardado aparece subrayado. Al pasar el puntero se ve una tarjeta con el significado y la nota; con Option/Alt + clic se puede editar o borrar.
- `Alt/Option + Shift + M` oculta o muestra las marcas en todas las pestañas.
- La página de opciones («Mis palabras») lista lo guardado por capítulo y permite editar, borrar, exportar, importar y borrar todo.

| Archivo | Responsabilidad |
|---|---|
| `src/core/store/` | Tipos, cambios (funciones puras), migraciones, validación, comparación para repintar y tramo de una expresión |
| `src/core/anchor.ts` | Contexto de un lugar y búsqueda posterior en el capítulo |
| `src/background/store.ts` | Único escritor de `chrome.storage.local` |
| `src/content/marks.ts` | Pintado, observadores y estados |
| `src/content/hover.ts`, `shortcut.ts` | Tarjeta al pasar el puntero y atajo |
| `src/ui/saved.ts`, `card.ts`, `host.ts` | Guardado dentro del tooltip, tarjeta, aviso y shadow host |
| `src/options/` | Página de opciones |

## Decisiones

### Modelo

Un solo documento bajo la clave `lector`: `{ version: 1, entradas, apariciones, ajustes }`.

- Una **entrada** es un término con un significado. El mismo término puede tener varias.
- Una **aparición** es un lugar: `pathname`, texto exacto del libro y hasta 32 caracteres antes y después, cortados en el borde del bloque. Nunca se guarda un párrafo.
- `termino` es la forma del significado elegido (`carry out`), `formaBase` la forma base del diccionario cuando difiere de lo pulsado, y `exacto` el texto del libro (`carried out`; en un verbo separado, todo el tramo: `set the signal up`).
- Guardar el mismo término (sin distinguir mayúsculas) con el mismo significado añade una aparición a la entrada existente. Editar esa entrada cambia todos sus lugares.
- «Borrar» en el tooltip borra ese lugar; la entrada desaparece con el último. En opciones, además, «Borrar en los N lugares».

`migrate` aplica pasos puros en orden (`0 → 1` crea lo que falta). Ante una versión desconocida no carga ni escribe.

### Un solo escritor

El service worker atiende las peticiones de una en una, así dos pestañas no se pisan. Las pestañas piden por mensaje y se enteran de los cambios con `chrome.storage.onChanged`.

### Cómo se vuelve a encontrar un lugar

Se marca solo si hay **exactamente un** lugar válido entre todos los bloques del capítulo, comparando con los espacios colapsados. Ninguno: `no-localizada`. Dos o más: `ambigua`. Un lugar es válido si:

- al guardarlo se obtendría exactamente el mismo contexto. Por eso un prefijo de menos de 32 caracteres exige que antes solo haya eso desde el inicio del bloque (vacío: el texto empieza el bloque), y lo mismo con el sufijo y el final;
- ninguno de sus extremos cae dentro de una palabra, con la misma noción de palabra que la consulta (`port` en `report` o `trade` en `trade-off` no cuentan).
 No hay coincidencia aproximada ni «la más cercana»: una marca en el sitio equivocado enseñaría un significado que no corresponde, y eso es peor que no marcar.

Los `Range` solo existen dentro del pintado actual y se reconstruyen en cada repintado. El DOM de `#book-content` no se toca: se pinta con CSS Custom Highlight API.

### Repintado y guarda contra bucles

- Se repinta al cargar, al aparecer `#book-content`, al cambiar de capítulo, ante cualquier mutación dentro del libro (agrupadas 200 ms, con un máximo de 1 s) y cuando cambian los datos.
- El cambio de ruta se detecta con `popstate` y con la Navigation API (`currententrychange`), porque `pushState` no lanza `popstate`.
- Pintar no muta el DOM, así que no hay realimentación por el `MutationObserver`.
- Escribir un estado sí cambia el almacén. Para no repintar por eso, se compara una proyección sin estados; los estados solo se escriben si cambiaron, en un lote y tras 1 s de calma.
- Un capítulo sin texto todavía no produce estados.
- Antes de que exista el libro se observa `body` con `subtree` (el contenedor puede aparecer a cualquier profundidad) y se desconecta al encontrarlo.

### Tarjeta al pasar el puntero

`mousemove` en `document`, limitado a una comprobación cada 60 ms. Se obtiene la posición del cursor bajo el puntero, se comprueba si cae en un rango pintado (`isPointInRange`) y después en sus rectángulos. Sale a los 350 ms, no recibe puntero ni foco y no aparece con el tooltip abierto.

### Atajo

`Alt + Shift + M`, reconocido por `event.code === 'KeyM'` porque en macOS Option cambia el carácter escrito. Se ignora al escribir en campos de texto y en páginas sin libro.

### Permisos

Solo `storage`: las palabras viven en `chrome.storage.local`. No se piden `unlimitedStorage` (hay unos 10 MB, miles de palabras), `tabs`, `downloads` (se exporta con un enlace `download`) ni permisos de host.

### Importar reemplaza

Importar sustituye todo lo guardado, sin fusionar: fusionar obliga a resolver conflictos entre entradas y el uso previsto es restaurar una copia. Antes se valida el archivo, se muestran el resumen o los errores y se pide confirmación. El worker vuelve a validar. Se rechazan campos desconocidos, claves como `__proto__`, apariciones sin entrada y entradas sin apariciones.

### Cambios sobre el hito 2

- La explicación del glosario ahora se puede elegir, como una acepción.
- El paquete del content script se minifica también en desarrollo, para mantener la prueba que limita `content.js` a 40 kB.

## Medidas

Chromium de Playwright, página local, 29-12-2026.

| Medida | Valor |
|---|---|
| Repintado de 300 marcas en un capítulo de 208.424 caracteres | 29,5 a 34,1 ms |
| 500 mutaciones en 5 ráfagas | 5 repintados; ninguno más tras 2 s de calma |
| `anchorAll`, 300 apariciones, 202.840 caracteres (jsdom) | 33 ms |

## Problemas encontrados

- `chrome.storage` no conserva el orden de inserción de las claves: la comparación no depende del orden y las apariciones se ordenan por fecha.
- Al reescribirse un párrafo, los rangos antiguos quedan colapsados en el elemento hasta el siguiente repintado (200 ms). No pintan nada.
- La barra de la página local, al crecer con más botones, tapaba palabras en ventanas pequeñas; ahora ocupa una línea.

## Criterios de aceptación

Pruebas e2e en `tests/e2e/marks.spec.ts`.

| Criterio | Cubierto por |
|---|---|
| [x] Guardar desde el tooltip pinta sin cambiar el libro | "saves from the tooltip and paints..." |
| [x] Las marcas vuelven tras recargar, cambiar de capítulo y `history.back()` | "keeps the marks after a reload..." |
| [x] Palabra repetida: solo la guardada | "marks only the saved one..."; `anchor.test.ts` |
| [x] Límite de palabra y bordes de bloque (título de una palabra) | "keeps a one-word heading apart..."; `anchor.test.ts` |
| [x] Ambigua o ausente: sin marca y señalada | "does not paint an ambiguous or missing place..." |
| [x] Un subrayado nativo no desplaza las marcas | "does not drift..." |
| [x] Párrafo reescrito: solo su marca se pierde | "loses only the mark of a rewritten paragraph" |
| [x] 300 marcas, repintado rápido y sin ciclos | "repaints 300 marks quickly..." |
| [x] Tarjeta solo sobre lo guardado y con demora | "shows a card on hover..." |
| [x] Editar y borrar desde tooltip y opciones | "edits and deletes..." |
| [x] Atajo, persistencia y campos de texto | "hides and shows the marks..." |
| [x] Exportar, borrar, importar; archivo mal formado | "exports, clears and imports..."; `store-validate.test.ts` |
| [x] Contexto de 32 + 32 caracteres como máximo | "never stores more than 32..."; `anchor.test.ts` |
| [x] Solo el permiso `storage` | `manifest.test.ts` |

## Pendientes y límites conocidos

- **Nada de este hito está verificado en learning.oreilly.com.**
- Un texto guardado en un bloque de menos de 32 caracteres a un lado queda ligado a ese borde: si el sitio u otra extensión añade texto al principio o al final del bloque, deja de localizarse.
- Un lugar cuyo fragmento no es único se guarda, pero no se marca; al reabrir el tooltip sobre él no figura como guardado (sí en «Mis palabras»).
- El estado de cada lugar es el de la última visita a su capítulo.
- Si el sitio cambiara la URL más de 1 s antes que el contenido, los estados serían erróneos hasta el repintado siguiente.
- La tarjeta y la consulta requieren puntero; no hay equivalente de teclado para abrirlas.
- Borrar una palabra no pide confirmación ni se puede deshacer.
- No comprobado: choque de `Alt + Shift + M` con atajos del sistema o de otras extensiones, y el comportamiento al llenar la cuota.
