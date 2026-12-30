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

## `dictionary-dev.json`

Diccionario de prueba, escrito a mano, mientras no se elija la fuente real. Formato: `atribucion` (`nombre`, `licencia`, `url`, `texto`) y `palabras` (lema en minúsculas → lista de `{ "categoria"?, "acepciones" }`).
