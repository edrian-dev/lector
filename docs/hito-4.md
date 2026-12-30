# Hito 4: frases, glosario propio, copiar nota, búsqueda manual y atajos

## Qué hace

- Con texto del libro seleccionado, `Alt/Option + Shift + L` abre la consulta de la frase: lo reconocido dentro de ella y un campo para escribir su significado.
- El glosario se amplía y corrige desde el tooltip y desde la página de opciones.
- «Copiar nota» deja en el portapapeles un texto para pegar a mano en una nota de O'Reilly.
- `Alt/Option + Shift + B` (o «Buscar») consulta una palabra escrita a mano, para las que están dentro de imágenes.
- Los tres atajos se configuran en «Atajos».

| Archivo | Responsabilidad |
|---|---|
| `src/core/phrase.ts` | Selección → frase de palabras completas |
| `src/core/analyze.ts` | Lo reconocido en una frase o en un término escrito |
| `src/core/shortcuts.ts`, `note.ts` | Atajos y texto de la nota |
| `src/core/glossary.ts` | Glosario incluido más el del usuario |
| `src/core/placement.ts` | Colocación sin tapar la selección ni el menú nativo |
| `src/content/open.ts`, `shortcut.ts` | Apertura de los tres tooltips y atajos |
| `src/ui/phrase.ts`, `term.ts`, `copy.ts` | Contenido de la frase, formulario del glosario y copia |
| `src/options/glossary.ts`, `shortcuts.ts` | Secciones «Glosario» y «Atajos» |

## Decisiones

### Regla de la frase

- La selección debe empezar y terminar dentro de `#book-content`. Sin eso, el atajo no hace nada y la tecla llega a la página.
- Se admiten `em`, `strong` y subrayados nativos en medio. Las palabras cortadas en los extremos se completan y se descarta la puntuación exterior.
- Si la selección toca más de un bloque (dos párrafos, o un elemento de lista y su lista anidada) se explica que no está admitido. No se guarda nada.
- Límite: 300 caracteres. El máximo de `termino` pasó de 200 a 300 para que quepa una frase.
- Nunca se traduce: el significado lo escribe el usuario y es obligatorio.
- «Reconocido en la frase» muestra las expresiones (las más largas primero, incluidas las separadas) y después cada palabra una vez, con su forma base. Los artículos, preposiciones y similares salen de una lista fija y quedan ocultos hasta pedirlos.

### Cómo se evita el menú nativo

La colocación recibe la selección y el rectángulo actual de `[data-testid="annotatable-add-popup"]` (solo lectura). Si no existe, reserva una franja de 60 px debajo de la selección. Orden: arriba, a un lado, debajo de todo, y si no cabe se reduce y desplaza por dentro. La colocación de la consulta de una palabra no cambió.

Si la selección ocupa casi toda la ventana no queda sitio y el tooltip puede taparla.

### Foco y selección (observado en Chromium 161)

| Se enfoca, dentro del shadow root | La selección de la página |
|---|---|
| Un `div` o un botón | Se conserva |
| Un campo de texto | Se pierde |

Por eso el tooltip de la frase recibe el foco al abrirse, y la selección y el menú nativo siguen ahí. Volver a pulsar el atajo devuelve el foco al tooltip. Un `mousedown` en sus zonas no editables hace `preventDefault`, así que pulsar sus botones tampoco deshace la selección.

Al escribir en «Mi significado» o en el campo de búsqueda la selección se pierde, inevitablemente. La frase ya está copiada, así que se guarda igual. Pulsar el menú nativo cuenta como clic fuera y cierra el tooltip.

La extensión no modifica la selección, con una excepción: si falla la API del portapapeles, el método de reserva selecciona un campo propio.

### Glosario propio

- `chrome.storage.local`, en `glosarioUsuario`, con la clave normalizada del término (la misma del glosario incluido). `data/glosario.json` no se toca.
- Al mezclar: el texto del usuario gana y se rotula «Glosario (tuyo)», sin «Pendiente de revisión»; sus variantes se **suman** a las incluidas; `oculto` quita la entrada incluida con todas sus grafías; un término nuevo simplemente se añade.
- El nombre de un término existente no se cambia al editarlo: sería otra entrada.
- «Borrar» elimina tu versión y reaparece la incluida. «Ocultar este término» está en el formulario del tooltip; «Restaurar», en opciones.
- El service worker mezcla ambos y rehace la mezcla cuando cambia el almacén.

### Actualizaciones de la extensión

`chrome.storage.local` se conserva entre actualizaciones de la misma extensión (mismo ID). Una extensión sin empaquetar mantiene su ID mientras se cargue desde la misma carpeta. **Si quitas la extensión, los datos se borran**: exporta antes.

Versión 2 del esquema: `glosarioUsuario`, `ajustes.atajos` y `tipo` en cada aparición. La migración `1 → 2` se escribe en la primera lectura. Los archivos exportados con la versión 1 se importan; una versión anterior de Lector no puede leer datos de la 2.

### Copiar nota

```
término — significado
Nota: …
"contexto corto"
```

La segunda y la tercera línea solo si hay nota o contexto. Se usa `navigator.clipboard.writeText` dentro del clic; si falla, `execCommand('copy')` desde un campo propio; si también falla, se muestra el texto seleccionado para copiarlo a mano. No se pega nada: escribir en las notas del sitio exigiría tocar su interfaz y su formato, y una nota creada sin que la veas sería difícil de deshacer. No hace falta ningún permiso.

### Búsqueda manual y apariciones en imágenes

El panel se abre arriba a la derecha (debajo o a la izquierda del menú nativo si lo taparía). Recorre glosario, expresión y palabra con formas base, sin coincidencias aproximadas. Con varias palabras se busca la expresión completa.

Guardar crea una entrada y una aparición `tipo: 'imagen'`: capítulo, fecha y el término escrito, sin contexto, con estado `sin-ancla`. No se busca ni se pinta, y en «Mis palabras» figura como «En una imagen».

La regla de importación «toda entrada tiene al menos una aparición» se mantiene, porque una imagen también es una aparición. Para `imagen` se exige contexto vacío y `sin-ancla`; para `texto` se rechaza `sin-ancla`.

### Atajos

Se reconocen por `event.code` con los modificadores exactos. Se exige Alt, Control o Comando (Mayús sola no basta) y no se repiten entre acciones. Solo hacen `preventDefault` cuando actúan. Se ignoran al escribir en campos de la página, pero funcionan dentro del tooltip, también `Alt + Shift + M`, que antes se ignoraba ahí.

## Problemas encontrados

- En las pruebas, Chromium conserva el service worker antiguo de una extensión cargada por línea de comandos aunque cambien los archivos y la versión.
- `chrome.runtime.reload()` en modo sin ventana no vuelve a activar una extensión cargada así.
- Un término de glosario llamado `constructor` era rechazado al importar por la protección contra claves peligrosas; dentro del glosario solo se rechaza `__proto__`.

## Criterios de aceptación

Pruebas e2e en `tests/e2e/phrases.spec.ts`.

| Criterio | Cubierto por |
|---|---|
| [x] Frase a través de `em`, `strong` y subrayado; sin tapar selección ni menú; selección intacta | "looks up a selected phrase…", "keeps the tooltip clear…"; `phrase.test.ts`, `placement.test.ts` |
| [x] Dos párrafos: mensaje y nada guardado | "refuses a selection across paragraphs" |
| [x] Frase guardada, marcada tras recargar y cambiar de capítulo; palabra guardada dentro | "saves a phrase that stays marked…" |
| [x] Subrayado y nota nativos siguen funcionando | "leaves native highlighting and notes working" (imitación local) |
| [x] Añadir, editar, ocultar, restaurar, exportar e importar el glosario | "lets the user add, change…"; `user-glossary.test.ts` |
| [x] El glosario propio sobrevive a una actualización (simulada, ver abajo) | "keeps the user glossary across an update…" |
| [x] La nota copiada es la de `formatNote` y no se pega | "copies a note…"; `note.test.ts` |
| [x] Búsqueda manual y aparición en imagen | "searches for a word that is only in an image"; `analyze.test.ts` |
| [x] Atajos configurables sin recargar | "lets the shortcuts be changed…"; `shortcuts.test.ts` |
| [x] Datos v1 migran y un archivo v1 se importa | "upgrades a version 1 store…"; `store-migrate.test.ts`, `store-validate.test.ts` |
| [x] Solo `storage`, sin red, libro intacto | `manifest.test.ts`; comprobaciones de peticiones y de `outerHTML` en las e2e |

La actualización se simula así: se compila en una carpeta temporal, se guarda un término, se cierra el navegador, se recompila con otro glosario incluido, se borra la caché de service workers del perfil y se abre de nuevo con el mismo perfil. El almacén no se toca.

## Lo que no se pudo automatizar

- **Nada de este hito está verificado en learning.oreilly.com.** El menú nativo y la nota de las pruebas son imitaciones.
- Una actualización real con el botón «Recargar» de `chrome://extensions`.
- Los atajos con la tecla Opción en un macOS real y su choque con atajos del sistema o de otras extensiones.
- El portapapeles en el sitio real (una política de permisos del sitio podría impedir `writeText`).
- Lectores de pantalla.

## Pendientes y límites conocidos

- No se midió el tiempo de análisis de una frase de 300 caracteres con el diccionario completo.
- El paquete `content.js` pasó de unos 35 kB (desarrollo) a unos 49 kB; el límite de la prueba subió de 40 a 60 kB.
- La consulta de una frase requiere seleccionar con ratón o con la navegación por cursor del navegador.
- Las apariciones en imágenes no se ven en el libro: solo en «Mis palabras».
