# Datos editables

## `glosario.json`

Glosario técnico propio. Es una lista; cada entrada tiene exactamente estos campos:

```json
{
  "termino": "trade-off",
  "variantes": ["trade-offs", "tradeoff"],
  "explicacion": "Explicación sencilla en español.",
  "ejemplo": "Invented example sentence in English.",
  "revisado": false
}
```

- Las mayúsculas no importan. El guion y el espacio se consideran iguales (`trade-off` y `trade off`); la forma pegada (`tradeoff`) debe figurar en `variantes`.
- Añade los plurales y otras grafías en `variantes`.
- Una misma grafía no puede pertenecer a dos entradas.
- Cambia `revisado` a `true` cuando hayas revisado la entrada; así desaparece el aviso «Pendiente de revisión».
- El build falla con un mensaje si una entrada está mal formada. Después de editar, compila y recarga la extensión.

Este archivo es el glosario **incluido** en la extensión. Lo que cada usuario añade, corrige u oculta desde la interfaz se guarda aparte, en `chrome.storage.local`, y tiene prioridad: actualizar este archivo no cambia una entrada que el usuario haya sobrescrito, salvo para sumarle variantes nuevas.

## `dictionary-dev.json`

Diccionario de prueba, escrito a mano; lo usan `build:dev` y las pruebas. Tiene el mismo formato que `generated/dictionary.json`:

```json
{
  "fuentes": [{ "id": "dev", "nombre": "...", "licencia": "...", "licenciaUrl": "", "url": "", "texto": "..." }],
  "palabras": {
    "decide": { "entradas": [{ "fuente": "dev", "categoria": "verbo", "acepciones": [{ "texto": "decidir", "glosa": "opcional" }] }] },
    "decides": { "formaDe": ["decide"] }
  }
}
```

## `sources/` y `generated/`

Archivos descargados y convertidos (`pnpm dict:fetch`, `pnpm dict:build`). No se versionan. Licencia de los datos: [`LICENSE-DATOS.md`](LICENSE-DATOS.md).
