# Lector

Extensión de Chrome (Manifest V3) para leer libros en inglés en learning.oreilly.com.
Option/Alt + clic en una palabra muestra su significado en español sin salir de la lectura.
El diccionario incluido todavía es **de prueba** (unas pocas palabras); falta elegir la fuente real.

## Requisitos

- Node 22.18 o posterior (el build importa TypeScript directamente).
- pnpm.
- Chrome o Chromium reciente (probado solo con el Chromium de Playwright, versión 161).

## Instalación

```sh
pnpm install
pnpm exec playwright install chromium   # solo para las pruebas e2e
```

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm build` | Compila la extensión en `dist/` (sitio real) |
| `pnpm build:dev` | Compila en `dist-dev/` (sitio real y página local) |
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
- Teclado: `Tab` recorre el tooltip, las flechas cambian de acepción y `Espacio` o `Enter` la marcan (la marca todavía no se guarda).

## Glosario y diccionario

- Glosario: edita [`data/glosario.json`](data/glosario.json) (formato en [`data/README.md`](data/README.md)), compila y recarga la extensión.
- Diccionario: `pnpm build` genera `dict/<dos letras>.json` y `dict/ATTRIBUTION.json` a partir de `data/dictionary-dev.json`. Para usar otra fuente con el mismo formato: `node scripts/build.mjs --dictionary=<ruta>`.

## Privacidad

Sin IA ni traductores, sin permisos declarados y sin envío de datos: el diccionario va dentro de la extensión.
No modifica el contenido del libro ni guarda nada.

## Documentación

- [`docs/paso-0-hallazgos.md`](docs/paso-0-hallazgos.md): investigación del lector.
- [`docs/hito-1.md`](docs/hito-1.md) y [`docs/hito-2.md`](docs/hito-2.md): decisiones, problemas y pendientes.
