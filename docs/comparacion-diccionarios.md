# Diccionario local inglés→español: comparación de fuentes

## Resumen

- FreeDict eng-spa no es una fuente independiente: su cabecera declara que se genera con WikDict (Wiktionary vía DBnary). Comparte 62.989 de sus 63.101 lemas con WikDict y tiene menos (63.101 frente a 78.094).
- Recomendación: WikDict como base y es.wiktionary (solo entradas inglesas) como complemento. Cobertura combinada 48/50 (35/35 palabras, 13/15 expresiones).
- "Encontrado" no significa "sentido correcto": varias entradas solo traen acepciones inútiles para lectura técnica.

## Comparación

| | en.wiktionary (kaikki/Wiktextract) | es.wiktionary (kaikki/Wiktextract) | WikDict en-es | FreeDict eng-spa |
|---|---|---|---|---|
| Licencia | CC BY-SA 4.0 y GFDL | CC BY-SA 4.0 (kaikki indica además GFDL) | CC BY-SA (la web no indica versión) | CC BY-SA 4.0 según cabecera TEI; el archivo COPYING trae el texto 3.0 |
| Fecha de los datos | dump 2026-10-01, extracción 2026-10-30 | dump 2026-12-01, extracción 2026-12-18 | archivo del 2026-11-25 | 2026.12.07 |
| Formato | JSONL.gz | JSONL.gz | SQLite | TEI XML en tar.xz |
| Descarga | 2,9 GB (24,8 GB descomprimido) | 99 MB (1,2 GB descomprimido) | 16,9 MB | 2,8 MB |
| Lemas con español | 62.770 | 16.631 | 78.094 | 63.101 |
| Multipalabra | 17.091 | 803 | 22.341 | 17.196 |
| Verbos multipalabra etiquetados | 2.059 | 32 (marca los phrasal verbs como "phrase") | 2.836 | 2.074 |
| JSON compacto (lema, categoría, español) | 3,4 MB (1,2 gzip) | 1,2 MB (0,39 gzip) | 4,0 MB (1,2 gzip) | 3,5 MB (1,0 gzip) |
| Igual, con glosa inglesa por acepción | 6,5 MB (2,3 gzip) | no aplica (1,3 MB) | 7,9 MB (2,6 gzip) | 6,6 MB (2,2 gzip) |
| Separación de acepciones | glosa inglesa en casi todas | glosas en español, sin glosa inglesa | glosa inglesa en 103.261 de 110.072 filas | glosa inglesa en 78.335 de 83.203 acepciones |
| Categoría gramatical | sí | sí | sí (en el identificador de entrada) | sí en 62.595 lemas |
| Formas flexionadas | sí (lista `forms`) | sí (`forms` y entradas `form_of`) | no en este archivo | no |
| Cobertura palabras (35) | 31 | 22 | 34 | 31 |
| Cobertura expresiones (15) | 13 | 3 | 13 | 13 |
| Total (50) | 44 | 25 | 47 | 44 |

Combinaciones: WikDict+es.wikt 48/50 (82.802 lemas); en.wikt+es.wikt 45/50; FreeDict+es.wikt 45/50; las tres (en, WikDict, es) 48/50.

Las filas sin lexentry de WikDict (5.952, puntuación baja, sin glosa ni categoría) quedan fuera de las cifras; incluirlas sube a 83.517 lemas sin cambiar la cobertura.

## Calidad (observaciones sobre la muestra, juicio propio)

- es.wiktionary: la mejor redacción donde existe (deploy: "Instalar, implementar"; trade-off: "Concesión", "Disyuntiva"; workaround: "Solución provisional a una falla..."; set up y break down con muchas acepciones verbales). Cobertura muy irregular: le faltan layer, coupling, bottleneck, overhead. Algunas definiciones son largas.
- WikDict / FreeDict / en.wikt: acepciones útiles para elegir por glosa inglesa (layer, tackle, yield), con ruido de registro raro o regional (gollete, tongada, baipás) y sin orden fiable por relevancia en FreeDict (layer empieza por "gallina ponedora").
- Encontradas pero inservibles para texto técnico: rollback ("abstinencia", de retirada militar), upfront ("evidentemente"), stateless ("apátrida", sentido jurídico). set up en estas tres fuentes solo trae el adjetivo "listo/preparado"; es.wikt sí tiene el verbo.
- constraint, upfront y rollback faltan en en.wikt actual pero están en WikDict. En el wikitexto vigente, constraint remite la traducción a "restriction"; el origen de la diferencia en los otros dos no está verificado.
- Ninguna tiene "rely on" ni "out of the box". "rely" sí está en WikDict ("atenerse", "fiarse") y sirve de respaldo.

## Cobertura por ítem

Formato: en.wikt, WikDict y FreeDict muestran acepciones/equivalentes distintos y una muestra; es.wikt muestra número de acepciones y muestra. "-" = no encontrado. No hizo falta probar variantes: trade-off coincidió con guion.

| Ítem | en.wikt | es.wikt | WikDict | FreeDict |
|---|---|---|---|---|
| decide | 2/2: decidir, resolver | 2: Decidir / Concluir | 3/2: decidir, resolver | 2/2: decidir, resolver |
| system | 2/1: sistema | 1: Sistema | 6/2: sistema, régimen | 2/2: sistema, régimen |
| layer | 3/7: capa, tongada | - | 5/7: capa, tongada | 3/7: gallina ponedora, ponedora |
| coupling | 3/5: enganche, acoplamiento | - | 3/5: acoplador, acoplamiento | 3/5: acoplador, juntura |
| trade-off | 1/3: dilema, sacrificio | 6: Compensación / Termino medio, solución intermedia | 1/3: dilema, disyuntiva | 1/3: dilema, disyuntiva |
| boundary | 2/11: linde, lindero | 2: Límite / Frontera | 2/7: aledaño, aledaños | 2/10: limes, linde |
| deploy | 2/1: desplegar | 3: Desplegar / Instalar, implementar | 2/1: desplegar | 1/1: desplegar |
| throughput | 2/5: tasa de datos, tasa de transferencia | - | 2/5: tasa de datos, tasa de procesamiento | 2/5: tasa de datos, tasa de transferencia |
| latency | 2/1: latencia | 1: Latencia | 2/1: latencia | 1/1: latencia |
| scalable | 2/1: escalable | - | 2/1: escalable | 1/1: escalable |
| overhead | 5/6: de arriba, de gastos generales | - | 5/6: gastos generales, cableado/cablerío elevado | 5/6: de arriba, de gastos generales |
| bottleneck | 3/9: cuello de botella, cuello | - | 3/7: cuello de botella, gollete | 3/9: cuello de botella, atasco |
| leverage | 5/8: palanca, palanqueo | 4: Apalancamiento, palanqueo, palanca / Influencia, palanca | 5/8: apalancamiento, apalancar | 5/8: apalancamiento, palanca |
| constraint | - (entrada sin es) | - | 2/1: restricción | - |
| robust | 1/1: robusto | - | 1/1: robusto | 1/1: robusto |
| straightforward | 3/8: derecho, rectamente | - | 3/12: recto, franco | 3/12: recto, derecho |
| tackle | 7/14: equipo, aparejo | - | 7/14: entrada, placaje | 7/14: aparejo, equipo |
| yield | 6/14: ceder, ceder el paso | 5: Cosecha / Rendimiento | 6/10: rendimiento, rendir | 6/14: rendimiento, cosecha |
| drawback | 2/6: desventaja, pega | 2: Desventaja, inconveniente / Rembolso parcial | 2/6: desventaja, inconveniente | 2/6: desventaja, inconveniente |
| whereas | 3/7: mientras que (locution), siendo que | 2: Considerando que / Mientras que (por otra parte) | 3/7: mientras que, considerando | 3/7: dado que, visto que |
| nevertheless | 1/7: sin embargo, no obstante | 1: Sin embargo | 1/6: no obstante, sin embargo | 1/7: sin embargo, no obstante |
| thorough | 1/4: detallista, esmerado | 4: Exhaustivo, completo / Meticuloso, concienzudo, minucioso | 2/5: cabal, circunstanciado | 2/5: esmerado, cabal |
| cumbersome | 3/9: pesado, cargante | 4: Voluminoso / Incómodo | 3/9: abultado, aparatoso | 3/9: abultado, aparatoso |
| endeavor | 4/14: tentativa, esfuerzo | 4: Un intento sincero; un esfuerzo determinado o asiduo hacia una meta es | 4/13: esforzarse, intento | 4/14: empresa, empeño |
| mitigate | 1/1: mitigar | 2: Reducir o decrementar; hacer menos severo o más fácil de soportar / Mi | 1/1: mitigar | 1/1: mitigar |
| seamless | 2/10: inconsútil, sin costura | 3: Sin arrugas, cicatrices o rasguños / Sin costuras, sin líneas de unión | 2/8: inconsútil, sin costura | 2/10: continuo, ininterrumpido |
| upfront | - (entrada sin es) | - | 1/1: evidentemente | - |
| workaround | 1/16: elusión, solución alternativa | 2: Procedimiento o método para esquivar o evitar un problema / Solución p | 1/6: acomodación, ajuste | 1/9: acomodación, ajuste |
| outage | 1/4: apagón, corte | 2: Apagón, corte o interrupción de un servicio / Merma | 1/4: apagón, corte | 1/4: apagón, interrupción |
| rollback | - (entrada sin es) | - | 1/1: abstinencia | - |
| stateless | 1/1: apátrida | - | 1/1: apátrida | 1/1: apátrida |
| idempotent | 1/1: idempotente | 1: Idempotente | 2/1: idempotente | 1/1: idempotente |
| middleware | - (entrada sin es) | 1: Middleware | - | - |
| backlog | 2/12: acúmulo, pila | 5: Reserva o acumulación (de inventario, tareas de trabajo, etc.) / Leño  | 2/8: acumulación, acúmulo | 2/11: acumulación, acúmulo |
| stakeholder | 3/10: apostador, baratero (chapas, juego de apuestas) | 2: Interesado (en sentido económico) / Financista, inversionista, accioni | 3/9: interesado, agente de depósito de garantía | 3/10: agente de depósito de garantía, apostador |
| carry out | 1/6: cumplir, efectuar | - | 1/6: realizar, llevar a cabo | 1/6: realizar, llevar a cabo |
| set up | 1/2: preparado, listo | 8: Disponer, preparar, montar, configurar / Ordenar | 1/2: listo, preparado | 1/2: listo, preparado |
| break down | 5/11: descomponerse, averiarse | 10: Aplicado a una máquina: Descomponerse, averiarse / Deshacerse, colapsa | 5/11: descomponerse, estropearse | 5/12: descomponerse, fallar |
| roll out | 1/4: desplegar, distribuir | - | 1/4: desplegar, distribuir | 1/4: distribuir, desplegar |
| figure out | 1/6: averiguar, captar | - | 1/6: averiguar, captar | 1/6: averiguar, captar |
| rely on | - (entrada sin es) | - | - | - |
| deal with | 4/9: tratarse de, ocuparse | 1: Tratar con | 4/9: tratar, encargarse de | 4/9: lidiar con, tratar con |
| come up with | 2/9: ingeniar, ingeniarse | - | 2/7: conseguir, discurrir | 2/9: conseguir, inventar |
| run into | 3/5: darse de bruces con, dar de bruces con | - | 3/6: dar de bruces con, darse de bruces con | 3/6: dar de bruces con, darse de bruces con |
| take over | 1/3: apoderarse, enseñorearse | - | 1/3: adueñarse, apoderarse | 1/3: apoderarse, adueñarse |
| on the fly | 2/5: al vuelo, a vuelapluma | - | 2/4: a bote pronto, a vuelapluma | 2/4: al vuelo, a bote pronto |
| rule of thumb | 1/1: regla / pauta general | - | 1/1: regla / pauta general | 1/1: regla / pauta general |
| in the long run | 1/2: a largo plazo, a la larga | - | 1/2: a la larga, a largo plazo | 1/2: a la larga, a largo plazo |
| out of the box | - (entrada sin es) | - | - | - |
| by and large | 1/2: en gran parte, en buena parte | - | 1/2: en buena parte, en gran parte | 1/2: en buena parte, en gran parte |

## Recomendación y alternativas

1. **WikDict + es.wiktionary (recomendada).** 48/50; unos 9 MB de JSON (unos 3 MB gzip). Mostrar primero es.wikt y debajo las acepciones de WikDict con su glosa inglesa. Coste: dos conversores, deduplicación y dos atribuciones. Las formas de es.wikt ayudan a hallar la forma base, pero no cubren todo el vocabulario.
2. **Solo WikDict.** 47/50, un único conversor. Se pierden las mejores definiciones técnicas y no trae formas flexionadas (haría falta un lematizador por reglas).
3. **en.wiktionary directo.** Más control (incluye `forms`), pero menor cobertura (44/50) y hay que procesar 2,9 GB.
4. **FreeDict.** Sin ventaja sobre WikDict.
5. **es.wiktionary sola.** Insuficiente (25/50).

Apertium eng-spa: descartado; su COPYING es GPL v2 y es un recurso para traducción automática, que el proyecto excluye. No se midió.

En cualquier opción, el glosario propio debería cubrir rollback, upfront, stateless, middleware, rely on, out of the box y workaround.

## Implicaciones de licencia (no soy abogado)

- CC BY-SA 4.0 exige: atribución, aviso de copyright, enlace a la licencia y al material cuando sea practicable, e indicar las modificaciones (sección 3a).
- El JSON convertido o filtrado es, con prudencia, material adaptado: debe distribuirse bajo CC BY-SA 4.0 o compatible (3b y sección 4 sobre derechos de base de datos), sin añadir restricciones técnicas o legales.
- Código propio (MIT o sin licencia): mi lectura es que distribuirlo junto a los datos, en archivos separados, es una agregación y no obliga a licenciar el código como CC BY-SA. No está verificado contra la FAQ de CC (la sección pertinente no se obtuvo). Conviene una carpeta `data/` con su propio LICENSE y declarar que esa licencia solo cubre los datos.
- El glosario propio debe ir en un archivo aparte, sin mezclar texto copiado de estas fuentes; si no, podría quedar sujeto a BY-SA.
- GFDL es la alternativa de la licencia dual; basta con acogerse a CC BY-SA.
- No verificado: compatibilidad con los términos de Chrome Web Store.

## Texto de atribución

CC no impone una redacción literal; estos textos cubren los elementos exigidos.

**WikDict**
> Datos del diccionario: WikDict (https://www.wikdict.com/), de Karl Bartel, extraídos de Wiktionary mediante DBnary (Gilles Sérasset). © colaboradores de Wiktionary. Licencia Creative Commons Atribución-CompartirIgual 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Datos modificados: filtrados y convertidos a JSON. Los autores de cada entrada figuran en el historial de https://en.wiktionary.org/wiki/PALABRA.

(La web de WikDict no precisa la versión; la 4.0 es la que declaran DBnary y la cabecera de FreeDict.)

**es.wiktionary**
> Definiciones del Wikcionario en español (https://es.wiktionary.org/), © sus colaboradores, extraídas con Wiktextract y distribuidas por kaikki.org. Licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Datos modificados: filtrados a entradas inglesas y convertidos a JSON. Autores en el historial de https://es.wiktionary.org/wiki/PALABRA.

**en.wiktionary**
> Traducciones de Wiktionary en inglés (https://en.wiktionary.org/), © sus colaboradores, extraídas con Wiktextract (T. Ylonen, LREC 2022) y distribuidas por kaikki.org. Licencia CC BY-SA 4.0. Datos modificados: filtrados a traducciones al español y convertidos a JSON.

**FreeDict**
> English-español FreeDict+WikDict dictionary 2026.12.07. © 2002-2026 colaboradores de Wiktionary; © 2014-2026 Karl Bartel (WikDict). Licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/legalcode). Datos modificados: convertidos a JSON. https://freedict.org/

## No medido o no verificado

- La corrección de cada acepción: solo se revisó la muestra citada.
- La búsqueda de formas flexionadas (decides, systems): se midió solo la forma base. No se midió cuánto aumentaría el tamaño con un índice de formas.
- El recorte de un subconjunto por frecuencia.
- La versión de CC BY-SA que WikDict aplica a sus descargas.
- La página de copyright de es.wiktionary no se pudo abrir; la licencia se verificó con la API del sitio (rightsinfo) y con kaikki.

## Archivos

Todo en `/private/tmp/claude-501/s/858295364924/scratchpad/dict-compare/`: `scripts/fetch.sh`, `scripts/filter_enwikt.py`, `scripts/analyze.py`, `scripts/common.py`, `scripts/results.txt`, JSON convertidos en `converted/`, descargas en `downloads/`. Es una carpeta temporal: copiar lo que se quiera conservar.
