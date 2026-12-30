# Lector

Extensión de Chrome (Manifest V3) para leer libros en inglés en learning.oreilly.com.
Hito 1: Option/Alt + clic en una palabra muestra en la consola la palabra y su oración (todavía sin traducción).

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

Abre la consola (DevTools → Console) y haz Option/Alt + clic en una palabra del libro:

```
[lector] { palabra: 'architect', oracion: 'The architect decides ...' } palabra: architect | oracion: The architect decides ...
```

## Privacidad

Sin red y sin permisos declarados: la extensión solo lee la página donde corre su content script.
No modifica el contenido del libro ni guarda nada.

## Documentación

- [`docs/paso-0-hallazgos.md`](docs/paso-0-hallazgos.md): investigación del lector.
- [`docs/hito-1.md`](docs/hito-1.md): decisiones, problemas y pendientes.
