# Licencia de los datos del diccionario

Esta licencia cubre **solo los datos**, no el código de la extensión.

## Qué datos

Los datos convertidos del diccionario: `data/generated/dictionary.json` y los archivos `dict/s_*.json` de `dist/dict/`. Derivan de WikDict y del Wikcionario en español, y se distribuyen bajo **Creative Commons Atribución-CompartirIgual 4.0 Internacional (CC BY-SA 4.0)**: <https://creativecommons.org/licenses/by-sa/4.0/>. Texto legal: <https://creativecommons.org/licenses/by-sa/4.0/legalcode>.

## Cambios realizados

- WikDict: se conservan la palabra inglesa, la categoría, la glosa inglesa y los equivalentes en español; se descartan las filas sin entrada léxica.
- Wikcionario: se conservan solo las entradas inglesas, su categoría y sus definiciones en español; las acepciones que solo indican una flexión se convierten en un índice de formas; se descartan ejemplos, pronunciación y etimología.
- En ambos: se quita marcado wiki, se recortan textos muy largos, se combinan las dos fuentes por palabra en minúsculas y se convierte todo a JSON.

## Atribución

**Wikcionario en español**

> Definiciones del Wikcionario en español (<https://es.wiktionary.org/>), © sus colaboradores, extraídas con Wiktextract y distribuidas por kaikki.org. Licencia CC BY-SA 4.0. Datos modificados: filtrados a entradas inglesas, combinados con otra fuente y convertidos a JSON. Autores en el historial de `https://es.wiktionary.org/wiki/PALABRA`.

**WikDict**

> Datos del diccionario: WikDict (<https://www.wikdict.com/>), de Karl Bartel, extraídos de Wiktionary mediante DBnary (Gilles Sérasset). © colaboradores de Wiktionary. Licencia CC BY-SA 4.0. Datos modificados: filtrados, combinados con otra fuente y convertidos a JSON. Los autores de cada entrada figuran en el historial de `https://en.wiktionary.org/wiki/PALABRA`.

## Avisos

- La versión de CC BY-SA que WikDict aplica a sus descargas **no se verificó en su sitio**: la web no la indica. La 4.0 es la que declaran DBnary y la cabecera de FreeDict.
- Esto no es asesoramiento legal.

## Lo que no está bajo esta licencia

El glosario (`data/glosario.json`) es texto propio del autor de Lector y **no** se distribuye bajo CC BY-SA. No debe copiarse en él texto de las fuentes anteriores. El diccionario de prueba (`data/dictionary-dev.json`) también es texto propio.
