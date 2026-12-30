# Hito 8: tarjeta de vocabulario escrita por el modelo

## Qué hace

- Con el modelo activado y una clave guardada, **cada** consulta de una palabra (Option/Alt + clic) pide una tarjeta de vocabulario: categoría, registro, pronunciación, traducción, definición, qué significa en esa frase, cómo se usa y ejemplos.
- El tooltip muestra solo la tarjeta. El glosario y el diccionario quedan detrás de «Ver diccionario».
- Sustituye a los dos flujos anteriores: elegir una acepción ([hito 6](hito-6.md)) y traducir cuando no hay resultado ([hito 7](hito-7.md)).
- Desactivado, sin clave o con una frase demasiado larga, la vista es la del diccionario, como antes. Las frases y «Buscar» no cambian.

| Archivo | Cambio |
|---|---|
| `src/core/model/` | La tarjeta (`card.ts`), el puerto `CardWriter` (`port.ts`), un solo prompt, la lectura de la respuesta, la caché y el flujo |
| `src/core/excerpt.ts` | El fragmento de la frase y la palabra en negrita en los ejemplos |
| `src/background/anthropic.ts` | Una sola llamada, `writer` |
| `src/ui/vocab-card.ts`, `src/ui/tooltip.ts`, `src/ui/styles.ts` | La tarjeta y los estados de espera, error y palabra desconocida |
| `src/options/options.html` | El texto de la sección del modelo y su casilla |
| `scripts/fake-anthropic.mjs` | El imitador responde con tarjetas |

## Decisiones

### Los datos de la tarjeta

| Campo | Contenido | Máximo |
|---|---|---|
| `categoria` | sustantivo, verbo, adjetivo, adverbio, pronombre, preposición, conjunción, determinante, interjección, expresión, verbo frasal, nombre propio, abreviatura u otro | |
| `registro` | neutro, formal, informal o técnico; neutro no se muestra | |
| `pronunciacion` | AFI, puede faltar | 60 |
| `traduccion` | De uno a tres equivalentes; para un nombre propio, una sola descripción | 160 |
| `definicion`, `enContexto` | Una frase corta en español | 200 |
| `usos` | Hasta 3 pares de patrón y explicación | 80 y 160 |
| `ejemplos` | Hasta 2 frases nuevas en inglés con su traducción | 200 |

Todo es texto plano. El código recorta, junta espacios, descarta los elementos incompletos y cambia una categoría o un registro desconocidos por «otro» y «neutro». Sin traducción no hay tarjeta.

### La llamada

| Modelo | `thinking` | `max_tokens` |
|---|---|---|
| `claude-haiku-5-5` | `disabled` | 800 |
| `claude-sonnet-5-6` | no se envía | 2048 |
| `claude-opus-5-6` | no se envía | 2048 |

Siempre `effort: low` y salida estructurada; sin `temperature`, `top_p` ni `top_k`. El esquema no usa `maxItems` ni longitudes, que la API no admite o no aplica: los límites se aplican en el código. No se envían las acepciones del diccionario.

Un rechazo, una respuesta cortada, `schema_enforcement_failed` o un JSON ilegible son un **error**: nunca se muestra una tarjeta a medias ni se guarda en la caché.

### Cuándo se pregunta

En toda consulta de una palabra, también las del glosario, las de una sola acepción y las que no tienen resultado. Se omite si la frase supera **600** caracteres o la palabra **60**.

### Caché

La misma clave de almacenamiento, `lector:cache-modelo`. Cada entrada nueva es el SHA-256 de una etiqueta, la palabra y la frase, con la tarjeta ya limpia o «sin tarjeta». El límite baja a **1.000** entradas (una tarjeta ocupa en torno a 1 kB). Las entradas de los hitos 6 y 7 no se usan y salen al llenarse; hasta entonces cuentan en el contador. No depende del modelo, no se exporta y los errores no se guardan.

La tarjeta guardada en la caché contiene texto escrito por el modelo, que puede repetir palabras de la frase. El texto del libro no se guarda.

### El tooltip

- La cabecera con la palabra aparece enseguida, con un esqueleto y «Consultando al modelo…». «Ver diccionario» ya funciona.
- «En esta oración» cita unos 140 caracteres alrededor de la palabra.
- **Guardar:** el botón propone la traducción de la tarjeta, o la acepción elegida en el diccionario si hay una. Se guarda con `origen: 'manual'`; el esquema no cambia.
- El botón de guardar está al pie de la tarjeta y pasa a la barra inferior mientras el diccionario está abierto, para tenerlo cerca de las acepciones.
- Con error: el aviso, «Reintentar» y el diccionario abierto. Si el modelo no conoce la palabra: una línea y el diccionario abierto.
- Ancho de hasta 400 px con la tarjeta. La altura máxima sigue siendo 360 px, así que **la tarjeta completa se recorre con desplazamiento** y «Guardar palabra» no se ve al abrirla.
- Colores propios en claro y oscuro, con contraste de al menos 4,5:1 (calculado, no auditado con una herramienta). El esqueleto solo se anima sin `prefers-reduced-motion`.
- No se cargan fuentes ni imágenes de fuera: se usa la fuente del sistema y el marcador del botón se dibuja con CSS.

## Privacidad

**Con el modelo activado, cada palabra que consultas y su frase se envían a Anthropic**, salvo que ya estén en la caché. A diferencia del hito 6, también las del glosario y las de una sola acepción. No se envían el capítulo, la dirección de la página, las acepciones ni tus palabras guardadas. Desactivado no se envía nada. Sin permisos ni dependencias nuevas.

## Probar a mano

1. `pnpm build:dev` y carga `dist-dev/` (usa el imitador local: no llama a Anthropic ni cobra).
2. `pnpm serve` y abre `http://localhost:5179/reader.html`.
3. En «Opciones» guarda una clave inventada, por ejemplo `sk-ant-inventada-1234`, y activa «Explicar cada palabra con el modelo».
4. Option/Alt + clic en una palabra: tarjeta. Prueba «Ver diccionario», «Guardar palabra» y el botón de tema oscuro de la página.
5. Con claves que contengan `slow`, `bad`, `flaky` o `mute` verás la espera, la clave rechazada, un error que se resuelve al reintentar y la palabra desconocida. Vacía la caché al cambiar de clave.

Para probar el modelo real hay que cargar `dist/` con tu clave; cada consulta nueva se cobra.

## Medidas

| Archivo (producción) | Hito 7 | Ahora |
|---|---|---|
| `background.js` | 536 kB | 537 kB |
| `content.js` | 52 kB | 60 kB |

## Criterios de aceptación

Pruebas e2e en `tests/e2e/model.spec.ts`.

| Criterio | Cubierto por |
|---|---|
| [x] Tarjeta con todas las secciones, como texto | "shows the card of the word…"; `vocab-card.test.ts` |
| [x] Espera y respuestas tardías | "shows a skeleton while it waits…" |
| [x] Una sola llamada por palabra y frase | "asks only once…"; `model-cache.test.ts` |
| [x] Error y reintento | "reports a failure…"; "reports a refused key…" |
| [x] Palabra desconocida | "says the model does not know the word…" |
| [x] «Ver diccionario» con el teclado | "opens and closes the dictionary…" |
| [x] Guardar desde la tarjeta | "saves the translation of the card…" |
| [x] Desactivado: vista del diccionario y ninguna llamada | "sends nothing while the model is off…" |
| [x] Tema oscuro y ventana estrecha | "takes the colours of a dark page…" |

Pruebas eliminadas con el código que probaban: las de las candidatas, la elección de índice, la traducción, la marca de la acepción sugerida y el desplazamiento hasta ella.

## Pendientes y límites conocidos

- **Probado en learning.oreilly.com con la API real y Haiku 5.5, solo con tres palabras** (un verbo, un nombre propio y un sustantivo): la API acepta el esquema, la tarjeta llega en 2 a 3,5 s, la segunda consulta sale de la caché, «Ver diccionario» alterna las acepciones y el DOM del libro no cambia. No están verificados los errores reales, guardar desde la tarjeta, el modo oscuro en el sitio ni si 800 tokens bastan siempre con Haiku.
- Con el modelo activo el tooltip mide hasta 640 px de alto (los demás siguen en 360 px). En una ventana baja, o con poco sitio encima y debajo de la palabra, la tarjeta sigue necesitando desplazamiento. Sin probar en el sitio real.
- El cliente sigue esperando 15 s por intento. Con Sonnet u Opus, que piensan y escriben más que antes, podría quedarse corto y mostrar «Sin conexión con el modelo.». Sin probar.
- No probado con lectores de pantalla reales.
- La pronunciación la escribe el modelo y puede estar equivocada, como el resto de la tarjeta.
- La palabra solo sale en negrita en los ejemplos cuando aparece tal como la consultaste (no en otras formas).
- Si guardas mientras se espera la tarjeta, el formulario se abre sin significado y no se rellena al llegar.
