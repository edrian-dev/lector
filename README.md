# Lector

Extensión de Chrome (Manifest V3) para leer libros en inglés en learning.oreilly.com.
Option/Alt + clic en una palabra muestra su significado en español sin salir de la lectura.
El diccionario combina WikDict y el Wikcionario en español (unas 82.000 entradas, 17,6 MB) y va dentro de la extensión.

## Requisitos

- Node 22.18 o posterior (el build importa TypeScript directamente; la conversión del diccionario usa `node:sqlite` y se probó con Node 26).
- pnpm.
- Chrome o Chromium reciente (probado solo con el Chromium de Playwright, versión 161).

## Instalación

```sh
pnpm install
pnpm exec playwright install chromium   # solo para las pruebas e2e
pnpm dict:fetch                         # descarga las fuentes (unos 121 MB) en data/sources/
pnpm dict:build                         # genera data/generated/dictionary.json
pnpm build
```

`dict:fetch` y `dict:build` se ejecutan en ese orden la primera vez y cuando quieras actualizar los datos (`pnpm dict:fetch --force`). `build:dev` y las pruebas no los necesitan.

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dict:fetch` | Descarga las fuentes del diccionario si faltan |
| `pnpm dict:build` | Las convierte a `data/generated/` |
| `pnpm build` | Compila la extensión en `dist/` (sitio real, diccionario completo) |
| `pnpm build:dev` | Compila en `dist-dev/` (sitio real y página local, diccionario de prueba) |
| `pnpm serve` | Sirve la página local en `http://localhost:5179/reader.html` |
| `pnpm typecheck` | Comprueba tipos |
| `pnpm test` | Pruebas unitarias |
| `pnpm test:e2e` | Compila `dist-dev/` y prueba la extensión en un navegador |
| `pnpm check` | Tipos, pruebas unitarias y build |

## Cargar la extensión en Chrome

1. Compila: `pnpm build` para el sitio, o `pnpm build:dev` para la página local.
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar extensión sin empaquetar** y elige `dist/` o `dist-dev/`.
4. Para la página local, ejecuta `pnpm serve` y abre `http://localhost:5179/reader.html`.

Carga solo una de las dos a la vez: ambas actúan en el sitio real y verías cada consulta repetida.
Después de recompilar, pulsa **Recargar** en la extensión y recarga la pestaña.

## Uso

Haz Option/Alt + clic en una palabra del libro. El tooltip muestra, en este orden, el glosario técnico, las expresiones reconocidas (`carried out` → `carry out`) y la palabra en el diccionario. Con el [modelo](#modelo-opcional) activado muestra una tarjeta de vocabulario y lo anterior queda en «Ver diccionario».

- Cerrar: `Esc`, clic fuera o el botón ×.
- Teclado: `Tab` recorre el tooltip, las flechas cambian de acepción y `Espacio` o `Enter` la eligen.

## Modelo (opcional)

Un modelo Claude puede escribir una tarjeta de cada palabra que consultas: traducción, categoría (sustantivo, adjetivo, expresión, conjunción…), pronunciación, qué significa en esa frase, cómo se usa y ejemplos. El texto es del modelo, no del diccionario, y puede contener errores. Desde la tarjeta puedes guardar la palabra, y «Ver diccionario» muestra el glosario y las acepciones. Está desactivado de serie.

1. Crea una clave de API en la consola de Anthropic. El uso se cobra en esa cuenta.
2. En «Opciones» → «Modelo (opcional)», guarda la clave, pulsa «Probar clave» (no tiene coste) y activa «Explicar cada palabra con el modelo».
3. Elige el modelo: Haiku 5.5 (por defecto), Sonnet 5.6 u Opus 5.6 (exige que la cuenta conserve los datos 30 días).

Usa `dist/`: una compilación de desarrollo (`dist-dev/`) nunca llama a Anthropic, sino a un imitador local. Detalles en [`docs/hito-8.md`](docs/hito-8.md).

## Frases

Selecciona texto de un párrafo y pulsa `Alt/Option + Shift + L`. Se muestran las expresiones y palabras reconocidas; el significado de la frase lo escribes tú (no hay traducción automática). Con «Guardar frase» queda marcada como una palabra. Máximo 300 caracteres y un solo párrafo.

## Buscar

`Alt/Option + Shift + B`, o «Buscar» en el tooltip, para escribir una palabra o expresión, por ejemplo una que está en una imagen. Lo guardado así figura en «Mis palabras» como «En una imagen» y no se marca.

## Copiar nota

En una palabra guardada (tooltip u opciones), «Copiar nota» copia `término — significado`, la nota y el contexto corto. Pégalo tú en una nota de O'Reilly: la extensión nunca pega nada.

## Atajos

En «Opciones» → «Atajos», pulsa «Grabar» y la combinación nueva. Exige Alt, Control o Comando. «Restablecer» vuelve a `L`, `B` y `M` con Alt + Mayús.

## Palabras guardadas

- **Guardar:** «Guardar palabra» en el tooltip. El significado se rellena con la acepción elegida y se puede editar, con una nota opcional.
- **Marcas:** el lugar guardado queda subrayado. Pasa el puntero para ver el significado; Option/Alt + clic para editar o borrar.
- **Ocultar o mostrar:** `Alt/Option + Shift + M` (configurable).
- **Mis palabras:** enlace del tooltip o de «Opciones». Lista, repaso y estadísticas.
- **Copias:** en «Opciones», exportar e importar en JSON (importar reemplaza todo) y borrar todo.

## Repaso

En «Mis palabras»:

- **Lista:** búsqueda por término, significado y nota; filtros por libro, capítulo y estado (pendientes hoy, aprendidas); orden por fecha o término; editar, borrar, copiar la nota y «Volver al capítulo».
- **Repaso:** el término y su contexto corto; `Espacio` o `Intro` muestra el significado; `1` «No la sabía», `2` «La sabía». Respeta los filtros de libro y capítulo.
- **Estadísticas:** guardadas, pendientes hoy, aprendidas y palabras por caja.

Cinco cajas, con intervalos en días del calendario local:

| Caja | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Días | 1 | 2 | 4 | 8 | 16 |

Una palabra nueva se puede repasar el mismo día. Acertar la sube una caja; acertar en la 5 la marca como aprendida; fallar la devuelve a la 1.

Se marca solo cuando el texto guardado aparece una única vez en el capítulo. Si no, «Mis palabras» lo señala como ambiguo o no localizado.

## Glosario y diccionario

- Tu glosario: «Añadir al glosario» o «Editar en el glosario» en el tooltip, o la sección «Glosario» de opciones. Tus términos ganan a los incluidos, viajan en la exportación y se conservan al actualizar la extensión; al quitarla se borran, así que exporta antes.
- Glosario incluido: edita [`data/glosario.json`](data/glosario.json) (formato en [`data/README.md`](data/README.md)), compila y recarga la extensión.
- Diccionario: `pnpm build` genera `dict/s_<prefijo>.json`, `dict/INDEX.json` y `dict/ATTRIBUTION.json` a partir de `data/generated/dictionary.json`. Para otro archivo con el mismo formato: `node scripts/build.mjs --dictionary=<ruta>`.
- Los datos del diccionario son CC BY-SA 4.0 ([`data/LICENSE-DATOS.md`](data/LICENSE-DATOS.md)); el glosario es texto propio y no está bajo esa licencia. El tooltip muestra el crédito y el desplegable **Fuentes**.

## Privacidad y datos

De serie no se envía nada: el diccionario va dentro de la extensión. No modifica el contenido del libro.

**Con el modelo activado** (opcional, ver arriba), cada consulta nueva de una palabra envía a Anthropic **la palabra y su frase**, con tu propia clave, también cuando la palabra está en el glosario o en el diccionario. No se envían las acepciones, el capítulo, la dirección de la página ni tus palabras guardadas. Lo que Anthropic haga con esos datos depende de las condiciones de tu cuenta.

Permisos:

- `storage`: guardar tus palabras y ajustes.
- `https://api.anthropic.com/*`: para que el service worker pueda llamar a la API de Claude cuando tú activas el modelo. No da acceso a ninguna otra página ni se usa mientras está desactivado. Chrome lo muestra al instalar o actualizar la extensión.

Datos:

- **Qué se guarda:** las palabras y frases con tu significado y nota; de cada lugar, la ruta del capítulo, el texto elegido y hasta 32 caracteres a cada lado (nunca párrafos); los títulos del capítulo y del libro; el progreso del repaso; tu glosario y los ajustes. Con el modelo, además, tu clave de API (**sin cifrar**, ilegible para las páginas y el content script) y una caché de hasta 1.000 tarjetas escritas por el modelo, identificadas por hash, sin el texto del libro.
- **Dónde:** en `chrome.storage.local` de este navegador. No se sincroniza.
- **Borrado:** quitar la extensión borra todos los datos. La clave y la caché también se pueden borrar desde «Opciones».
- **Copias:** exporta de vez en cuando desde «Opciones». El archivo JSON contiene tus palabras, progreso, glosario y ajustes sin cifrar; **no** contiene la clave ni la caché.

## Documentación

- [`docs/paso-0-hallazgos.md`](docs/paso-0-hallazgos.md): investigación del lector.
- [`docs/hito-1.md`](docs/hito-1.md), [`docs/hito-2.md`](docs/hito-2.md), [`docs/hito-3.md`](docs/hito-3.md), [`docs/hito-4.md`](docs/hito-4.md), [`docs/hito-5.md`](docs/hito-5.md), [`docs/hito-6.md`](docs/hito-6.md), [`docs/hito-7.md`](docs/hito-7.md) y [`docs/hito-8.md`](docs/hito-8.md): decisiones, problemas y pendientes.
