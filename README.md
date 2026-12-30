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

Haz Option/Alt + clic en una palabra del libro. El tooltip muestra, en este orden, el glosario técnico, las expresiones reconocidas (`carried out` → `carry out`) y la palabra en el diccionario.

- Cerrar: `Esc`, clic fuera o el botón ×.
- Teclado: `Tab` recorre el tooltip, las flechas cambian de acepción y `Espacio` o `Enter` la eligen.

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
- **Mis palabras:** enlace del tooltip o «Opciones» de la extensión. Lista por capítulo, exportar e importar en JSON (importar reemplaza todo) y borrar todo.

Se marca solo cuando el texto guardado aparece una única vez en el capítulo. Si no, «Mis palabras» lo señala como ambiguo o no localizado.

## Glosario y diccionario

- Tu glosario: «Añadir al glosario» o «Editar en el glosario» en el tooltip, o la sección «Glosario» de opciones. Tus términos ganan a los incluidos, viajan en la exportación y se conservan al actualizar la extensión; al quitarla se borran, así que exporta antes.
- Glosario incluido: edita [`data/glosario.json`](data/glosario.json) (formato en [`data/README.md`](data/README.md)), compila y recarga la extensión.
- Diccionario: `pnpm build` genera `dict/s_<prefijo>.json`, `dict/INDEX.json` y `dict/ATTRIBUTION.json` a partir de `data/generated/dictionary.json`. Para otro archivo con el mismo formato: `node scripts/build.mjs --dictionary=<ruta>`.
- Los datos del diccionario son CC BY-SA 4.0 ([`data/LICENSE-DATOS.md`](data/LICENSE-DATOS.md)); el glosario es texto propio y no está bajo esa licencia. El tooltip muestra el crédito y el desplegable **Fuentes**.

## Privacidad

Sin IA ni traductores y sin envío de datos: el diccionario va dentro de la extensión.
El único permiso es `storage`, para las palabras guardadas, que se quedan en `chrome.storage.local`. De cada lugar se guarda el texto elegido y hasta 32 caracteres a cada lado, nunca párrafos.
No modifica el contenido del libro.

## Documentación

- [`docs/paso-0-hallazgos.md`](docs/paso-0-hallazgos.md): investigación del lector.
- [`docs/hito-1.md`](docs/hito-1.md), [`docs/hito-2.md`](docs/hito-2.md), [`docs/hito-3.md`](docs/hito-3.md) y [`docs/hito-4.md`](docs/hito-4.md): decisiones, problemas y pendientes.
