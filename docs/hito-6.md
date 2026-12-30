# Hito 6: acepción sugerida por un modelo

## Qué hace

- Después de mostrar el resultado local, el service worker pregunta a un modelo Claude cuál de las acepciones **ya mostradas** encaja en la frase, y el tooltip la marca con «Sugerida por el modelo».
- El modelo no traduce ni escribe nada que se muestre: solo devuelve un número.
- Es opcional y está desactivado. Sin clave, sin conexión o ante cualquier error, todo funciona como antes.
- Solo en la consulta de una palabra (Option/Alt + clic). Las frases y «Buscar» no cambian.

| Archivo | Responsabilidad |
|---|---|
| `src/core/model/` | Candidatas, prompt, lectura de la respuesta, caché, reglas de la clave y flujo de la sugerencia (todo sin red) |
| `src/background/anthropic.ts` | La única llamada a Anthropic, con el SDK oficial |
| `src/background/secrets.ts` | Guardar, borrar y probar la clave |
| `src/content/sense.ts`, `src/content/changes.ts` | Pedir la sugerencia y enterarse de los cambios |
| `src/options/model.ts` | La sección «Modelo (opcional)» |
| `src/core/store/` | Esquema 4: `ajustes.modelo` |

## Decisiones

### El modelo se llama detrás de un puerto

`SenseChooser` recibe palabra, frase, textos candidatos, modelo y señal, y devuelve `{ indice }`. El resto del código depende solo de eso, así que un servidor propio podría sustituirlo.

### Qué se pregunta y qué no

No se llama al modelo si está desactivado o no hay clave, si hay un término de glosario, si hay menos de 2 acepciones o ningún resultado, si hay más de **40** acepciones o la frase supera **600** caracteres. Por encima de un límite se omite la consulta; nunca se recorta la lista en silencio.

El worker vuelve a resolver la consulta: la página nunca le entrega los textos de las acepciones. Las de una expresión llevan la expresión delante, porque sin ella no se sabe qué palabras cubren.

### La llamada

| Modelo | `thinking` | `max_tokens` |
|---|---|---|
| `claude-haiku-5-5` (por defecto) | `disabled` | 64 |
| `claude-sonnet-5-6` | no se envía | 2048 |
| `claude-opus-5-6` | no se envía | 2048 |

Siempre `effort: low` y salida estructurada `{ indice: integer }`; sin `temperature`, `top_p` ni `top_k`. Un reintento, 15 s por intento y 35 s como máximo en total. `-1`, un índice fuera de rango, `refusal`, `max_tokens`, `schema_enforcement_failed` o un JSON ilegible significan «sin sugerencia», sin mensaje de error.

### La clave

- Está en `chrome.storage.local` bajo `lector:clave-api`, **sin cifrar**, fuera del documento principal. No se exporta.
- El worker llama a `setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`: el content script no puede leer el almacén. Si la llamada fallara, no se deja guardar la clave.
- Los mensajes `secret:*` y `cache:*` solo se aceptan desde `options.html` de la propia extensión.
- La opción solo recibe si hay clave y sus cuatro últimos caracteres. Los mensajes de error son propios, nunca los de la API.
- Borrar la clave desactiva el modelo.

### El content script ya no lee el almacén

Como consecuencia, las marcas y los atajos dejan de usar `storage.onChanged`. El worker avisa a las pestañas (`lector:store-changed`) y cada una vuelve a pedir lo que necesita; solo se repinta si cambia lo que se pinta. Las pestañas se listan con `chrome.tabs.query`, que para obtener sus identificadores no pide permiso.

### Caché

`lector:cache-modelo`: hasta 2.000 respuestas, se descarta la más antigua. La clave es el SHA-256 de palabra, frase y candidatas; no se guarda texto del libro. «Sin sugerencia» también se guarda; los errores no. Las peticiones iguales en curso comparten una sola llamada.

No depende del modelo a propósito: cambiar de modelo no vuelve a preguntar. Para comparar, vacía la caché.

### Esquema 4

`ajustes.modelo = { activo, modelo }`. La migración `3 → 4` lo añade desactivado. Se exporta e importa; la clave no. Una versión anterior de Lector no puede leer datos de la 4.

### Espera

La línea «Consultando al modelo…» aparece solo cuando hay una llamada pendiente: el worker lo avisa (`sense:pending`) justo antes. Una respuesta que llega con el tooltip cerrado o con otra consulta abierta se ignora, pero queda en la caché.

### Permiso nuevo

`host_permissions: ['https://api.anthropic.com/*']`, para que el service worker pueda llamar a la API. `permissions` sigue siendo solo `storage`.

### Desarrollo

La URL base se fija al compilar. `build:dev` apunta a `http://localhost:5179/fake-anthropic`, un imitador incluido en `scripts/serve.mjs`: **una compilación de desarrollo nunca llama a Anthropic**, así que para usar el modelo de verdad hay que cargar `dist/`.

## Medidas

| Archivo (producción) | Antes | Ahora |
|---|---|---|
| `background.js` | 39 kB | 535 kB |
| `content.js` | 49 kB | 51 kB |

El crecimiento de `background.js` es el SDK: `new Anthropic()` arrastra todos sus recursos. El SDK no está en `content.js`.

## Problemas encontrados

- El SDK 1.25.0 envía la clave de API como `Authorization: Bearer`, no en `x-api-key`.
- Con el almacén restringido, `storage.onChanged` deja de llegar al content script (véase arriba).

## Criterios de aceptación

Pruebas e2e en `tests/e2e/model.spec.ts`.

| Criterio | Cubierto por |
|---|---|
| [x] Desactivado, con o sin clave, no se envía nada | "sends nothing while the model is off…" |
| [x] Acepción marcada y una sola llamada por palabra y frase | "marks the suggested sense…"; `model-suggest.test.ts`, `model-cache.test.ts` |
| [x] Ajustes por modelo | "sends another model no thinking setting"; `anthropic.test.ts` |
| [x] Glosario y acepción única sin llamada | "does not ask about a glossary term…"; `model-candidates.test.ts` |
| [x] Espera y respuestas tardías | "says there is a wait…" |
| [x] Clave rechazada: aviso discreto y tooltip utilizable | "reports a refused key…"; `anthropic.test.ts` |
| [x] La clave no se lee desde la página ni desde el content script | "keeps the key from the page…"; `model-secret.test.ts` |
| [x] La exportación no incluye clave ni caché | "leaves the key and the cache out of the export" |
| [x] Hitos 1 a 5 | Las demás e2e |

Cambios en pruebas anteriores: la versión esperada es la 4, y `manifest.test.ts` pasa de «ningún `host_permissions`» a «exactamente `https://api.anthropic.com/*`».

## Pendientes y límites conocidos

- **Nunca se ha llamado a la API real.** Las pruebas usan un imitador: no están verificadas la aceptación de la petición, la autenticación, los mensajes de error reales ni la calidad de las sugerencias.
- **Nada de este hito está verificado en learning.oreilly.com.**
- No probado con lectores de pantalla reales.
- Si la acepción sugerida queda fuera de la parte visible del tooltip, este se desplaza hasta ella, salvo que el lector ya lo haya desplazado. Corregido tras la prueba en el sitio real; la prueba automática cubre solo el cálculo, no el desplazamiento en el navegador.
- La misma palabra dos veces en una frase comparte respuesta en la caché.
- Importar un archivo con `activo: true` en un navegador que ya tiene clave deja el modelo activado.
- Sonnet y Opus piensan siempre: tardan y cuestan más que Haiku para la misma tarea.
