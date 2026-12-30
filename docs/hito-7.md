# Hito 7: traducción del modelo cuando no hay resultado

## Qué hace

- Si la consulta de una palabra (Option/Alt + clic) no encuentra **nada** en el glosario, en las expresiones ni en el diccionario, y el modelo está activado con una clave guardada, el service worker pide una traducción al modelo.
- El mensaje «Sin resultados…» aparece primero y se queda. Debajo se añade la sección «Traducción del modelo» con la nota «Generada por el modelo, no viene del diccionario.».
- Con resultados locales todo sigue como en el [hito 6](hito-6.md): el modelo solo devuelve un número y no escribe nada que se muestre.
- Desactivado o sin clave, el comportamiento y el mensaje son los de antes. Las frases y «Buscar» no cambian.

| Archivo | Cambio |
|---|---|
| `src/core/model/` | Segunda operación del puerto (`Translator`), prompt, lectura de la respuesta, clave de caché propia y rama sin resultados |
| `src/background/anthropic.ts` | `translator`, con el mismo cliente que `chooser` |
| `src/ui/render.ts`, `src/ui/tooltip.ts` | La sección con la traducción |
| `src/options/options.html` | El texto de la sección del modelo |
| `scripts/fake-anthropic.mjs` | El imitador responde también a traducciones |

## Decisiones

### Una operación más en el mismo puerto

`Translator` recibe palabra, frase, modelo y señal, y devuelve `{ traduccion: string | null }`. El mensaje sigue siendo `sense:suggest`, con un estado nuevo, `traducida`. «Se preguntó y no hay traducción» usa `sin-eleccion`.

### Cuándo se pregunta

Si la resolución local no tiene ninguna sección. Se omite si la frase supera **600** caracteres o la palabra **60**.

Añadido después del hito: también cuando el diccionario sí tiene acepciones pero el modelo responde que ninguna encaja (por ejemplo, un nombre propio que coincide con una palabra común). En ese caso se hace una segunda llamada, y la traducción se muestra **encima** de las acepciones con la nota "Ninguna acepción del diccionario encaja en esta oración." Las acepciones se conservan. Una elección ilegible (rechazo, respuesta cortada) cuenta igual que "ninguna encaja" y también pide la traducción.

### La llamada

| Modelo | `thinking` | `max_tokens` |
|---|---|---|
| `claude-haiku-5-5` | `disabled` | 128 |
| `claude-sonnet-5-6` | no se envía | 2048 |
| `claude-opus-5-6` | no se envía | 2048 |

Siempre `effort: low` y salida estructurada `{ traduccion: string }`; sin `temperature`, `top_p` ni `top_k`.

El prompt (en inglés) pide traducir la palabra según su uso en la frase: de uno a tres equivalentes separados por comas; si es un nombre propio, marca o sigla sin traducción, una descripción de ocho palabras como máximo; si no la sabe, una cadena vacía. La frase va entrecomillada como dato.

### El texto del modelo no es de confianza

Se exige `stop_reason: end_turn`, se juntan espacios y saltos de línea y se corta a **160** caracteres. Se inserta siempre como texto, nunca como HTML. Vacío, `refusal`, `max_tokens`, `schema_enforcement_failed` o un JSON ilegible significan «sin traducción», sin mensaje de error. Los errores de la API usan los mismos mensajes que en el hito 6.

### Guardar

La traducción se puede elegir como una acepción y rellena el campo «Significado», que sigue siendo editable. La palabra se guarda con `origen: 'manual'`: nada dice que venga del diccionario. El esquema no cambia, así que los datos guardados **no registran** que el significado lo escribió el modelo.

### Caché

Se reutiliza `lector:cache-modelo`, ahora también con **traducciones escritas por el modelo** (o una cadena vacía si no la hay). Sigue sin guardar texto del libro: la clave es el SHA-256 de una etiqueta, la palabra y la frase, y no puede coincidir con la de una elección de acepción. El límite de 2.000, el contador y «Vaciar caché del modelo» cubren ambas cosas. Las entradas del hito 6 siguen valiendo. Los errores no se guardan.

La traducción depende de la palabra tal como está escrita y de la frase; no depende del modelo, igual que la elección de acepción.

### Accesibilidad

La sección se distingue por su título y su nota, no por el color, y tiene `data-origen="modelo"`. Se anuncia por la región viva que ya existía. Si queda fuera de la parte visible, el tooltip se desplaza hasta ella.

## Medidas

| Archivo (producción) | Hito 6 | Ahora |
|---|---|---|
| `background.js` | 535 kB | 536 kB |
| `content.js` | 51 kB | 52 kB |

Sin dependencias ni permisos nuevos.

## Criterios de aceptación

Pruebas e2e en `tests/e2e/model.spec.ts`.

| Criterio | Cubierto por |
|---|---|
| [x] Palabra desconocida: sección con título, nota y texto sin interpretar | "translates a word found nowhere…"; `render.test.ts` |
| [x] La misma consulta no vuelve a llamar | La misma prueba; `model-suggest.test.ts` |
| [x] Desactivado: «Sin resultados» y ninguna llamada | "leaves a word found nowhere as before…" |
| [x] Traducción vacía: ninguna sección | "adds nothing when the model knows no translation" |
| [x] Clave rechazada: aviso discreto | "reports a failed translation discreetly" |
| [x] Con acepciones sigue eligiendo un índice | "marks the suggested sense…" |
| [x] Límites de frase y palabra | `model-suggest.test.ts` |
| [x] Guardar sin atribuirlo al diccionario | La primera e2e; `render.test.ts` |
| [x] Hitos 1 a 6 | Las demás pruebas |

Cambio en una prueba anterior: en `model-suggest.test.ts`, "skips a lookup with nothing to choose between" usaba una consulta sin resultados, que ahora pide una traducción; pasa a usar una con una sola acepción.

## Pendientes y límites conocidos

- **Nunca se ha llamado a la API real.** No están verificadas la aceptación de la petición ni la calidad de las traducciones.
- **Nada de este hito está verificado en learning.oreilly.com.**
- No probado con lectores de pantalla reales ni revisado a ojo en tema oscuro; la sección usa los estilos que ya existían.
- El modelo puede equivocarse o inventar. La nota lo señala, pero no lo corrige.
- Una palabra sin resultado, incluidos nombres propios o identificadores del libro, ahora se envía a Anthropic con su frase.
