---
title: "motobrief.es: medir, otra vez"
description: "Umbrales de lluvia, 17 zonas, la previsión de mañana, el hielo y gráficos por hora en motobrief.es, cada cambio decidido con datos de Meteocat. Y un contenedor que, desde ahora, mide el acierto todos los días."
date: 2026-12-09T23:30:00Z
image: ../../assets/blog/motobrief-medir-otra-vez.png
imageAlt: "Terminal del servidor mostrando el acierto de «Lluvia» subiendo de 0,55 a 0,62, la previsión de mañana bajando a 0,44, la medición del hielo con la previsión hasta 2 °C más templada en los valles y el contenedor de acierto midiendo 11 zonas"
tags: [homelab, docker, astro]
lang: es
draft: false
---

En [medir antes de cambiar](/blog/motobrief-medir-antes-de-cambiar) elegí el modelo meteorológico de motobrief.es con un año de pluviómetros de Meteocat, y en el [post de las rachas](/blog/motobrief-rachas-de-viento) hice lo mismo con el viento. Me gustó tanto la idea que se ha convertido en la regla del proyecto: **nada de cambiar un umbral porque parece razonable**. Primero se mide.

Mientras motobrief aprendía a [avisar en el móvil](/blog/motobrief-avisos-en-el-movil), fui midiendo cinco cosas. Cada una acabó en una versión:

1. Los umbrales de probabilidad (0.11.1).
2. Más zonas, cada una con su estación (0.12).
3. La previsión de mañana (0.14.1).
4. El hielo (0.15).
5. Gráficos de probabilidad y temperatura (0.16).

Y al final, algo que lo cambia todo: que motobrief **se mida sola, cada día** (0.17).

Todas las mediciones siguen el mismo método que los posts anteriores: lo que predijo Open-Meteo frente a lo que midieron las estaciones de Meteocat, de diciembre de 2025 a noviembre de 2026. Una hora con «Lluvia» acierta si llueve esa hora o la de al lado. El número que resume el acierto es el **CSI**: horas de lluvia detectadas entre horas de lluvia más avisos falsos. 1 sería perfecto.

## La probabilidad exagera (0.11.1)

En el post de medir ya vi que la probabilidad de lluvia del modelo exagera. Tocaba cuantificarlo. Con un script que prueba todas las combinaciones de umbrales, salió esto:

- Cuando AROME HD (el modelo de los milímetros) no preveía lluvia y la probabilidad estaba entre el **60 y el 80 %**, solo llovió en el **15-20 %** de esas horas.
- Entre el 30 y el 50 %, solo en el 10-15 %.

Hasta entonces, «Lluvia» salía desde el 60 % y «Puede llover» desde el 30 %. El script comparó las combinaciones y me quedé con la que menos días de aviso falso daba sin perder lluvia de verdad:

| Umbrales («Lluvia» / «Puede llover») | CSI | Días con «Lluvia» sin llover | Días de lluvia sin ningún aviso |
|---|---|---|---|
| 60 % / 30 % (lo que había) | 0,55 | 25 | 2 |
| **90 % / 40 %** | **0,62** | **17** | **4** |

Ocho días menos al año de sacar el traje de agua para nada. A cambio, dos días más de lluvia sin aviso, los dos con menos de 1 mm en todo el día.

## De una ciudad a 17 zonas (0.12)

motobrief solo miraba Barcelona. Pero quien va en moto a Barcelona muchas veces sale de Sabadell, Terrassa o Mataró. Así que pasó a **17 zonas**: Barcelona y 16 municipios de alrededor, cada una con su página (`motobrief.es/sabadell`) y su previsión.

La parte técnica fue sencilla gracias a cómo estaba hecha: nginx no reenvía lo que le pidas a Open-Meteo, sino **una consulta fija por zona**, escrita en su configuración. Una zona que no existe da 404, cada zona tiene su propia caché de 15 minutos y un test comprueba que la configuración de nginx y el código piden lo mismo.

La pregunta interesante era otra: **¿valen las reglas de Barcelona para el resto?** Las medí con 12 estaciones de Meteocat repartidas por las zonas:

- **La lluvia, sí.** Tierra adentro el CSI va de 0,58 a 0,66, como en Barcelona. Badalona se queda en 0,52.
- **Las rachas, no.** En Terrassa, Mollet y Martorell el modelo da el viento más flojo de lo que sopla. Con los umbrales de Barcelona (50 y 65 km/h) solo avisaba del 61-66 % de las horas con rachas reales de 40 km/h o más.

Con 45 y 60 km/h en esas zonas (y en Rubí, que comparte estación con Martorell) se recupera. Cada zona puede tener ahora sus propios umbrales de rachas.

## ¿Y la previsión de mañana? (0.14.1)

Todo lo medido hasta aquí tenía una trampa que ya mencioné en el primer post de medir: el histórico de Open-Meteo guarda las primeras horas de cada previsión, así que **solo mide la previsión de unas horas antes**. Pero mucha gente mira motobrief la noche antes.

Open-Meteo tiene otra fuente, la *Previous Runs API*, que guarda lo que se predijo uno y dos días antes. Con ella:

| Estación | CSI hoy | CSI mañana | CSI pasado mañana | Días de lluvia sin aviso (hoy → mañana) |
|---|---|---|---|---|
| Barcelona | 0,61 | **0,44** | 0,35 | 9 → 15 |
| Terrassa | 0,66 | 0,54 | 0,41 | 10 → 15 |
| Sabadell | 0,64 | 0,51 | 0,40 | 12 → 17 |
| Granollers | 0,60 | 0,50 | 0,33 | 8 → 15 |

La previsión de la víspera falla bastante más. Probé a compensarlo: avisar desde 0,1 mm en vez de 0,2 ganaba como mucho cinco días de lluvia y añadía siete u ocho de avisos falsos. Otro modelo para mañana, peor. **No había ningún ajuste que lo arreglara.**

Así que la decisión fue no tocar las reglas y decirlo. Debajo de «Mañana», en la portada y en «Ida y vuelta», ahora pone:

> Falla más que la de hoy: vuelve a mirarla por la mañana.

Es un texto, no un color: un aviso que solo se ve con color no lo ve todo el mundo.

Esta medición tiene un límite: Open-Meteo **no guarda la probabilidad** de días anteriores, así que solo mide «Lluvia», no «Puede llover». Ese hueco es el que acabó llevando a la última parte de este post.

## Hielo (0.15)

En invierno, a primera hora, en Terrassa o Sabadell puede haber escarcha en el asfalto. En moto, eso es tan peligroso como la lluvia. motobrief no decía nada.

La pregunta era desde qué temperatura avisar. Lo intuitivo sería 0 °C. Lo medí con dos inviernos de temperaturas mínimas de Meteocat, mañana a mañana de 5 a 10 h, en siete estaciones:

| Estación | La previsión da de más (mañanas ≤ 5 °C) | Mañanas a ≤ 1 °C en dos inviernos | Detectadas avisando con ≤ 3 °C |
|---|---|---|---|
| Barcelona (Raval) | +0,4 °C | 0 | – |
| Sant Cugat | +0,2 °C | 16 | 16 |
| Castellbisbal | +1,5 °C | 13 | 12 |
| Sabadell | **+1,7 °C** | 33 | 28 |
| Terrassa | +0,4 °C | 9 | 9 |
| Parets (Mollet) | +1,2 °C | 20 | 18 |
| Granollers | +1,5 °C | 5 | 5 |

Lo que salió:

- **En Barcelona y la costa no hay mañanas frías.** En el Raval, ni una a 1 °C o menos en dos inviernos.
- **En los valles, el modelo da las mañanas frías demasiado templadas**, entre 1,2 y 2 °C. El aire frío se queda en el fondo del valle y el modelo, con su rejilla de kilómetro y medio, no lo ve. Con un umbral de 1 °C, en Sabadell solo se habrían avisado **6 de 33** mañanas.
- **Con 3 °C se cogen casi todas.** Las mañanas que avisa de más son de 1 a 3 °C, y con el cielo despejado el asfalto se queda 2 o 3 °C por debajo del aire. Tampoco son avisos de balde.

Así que el aviso de frío sale con **3 °C o menos**, como las rachas: con su icono (un copo de nieve) y su texto, sin cambiar la respuesta sobre la lluvia.

> Frío (1 °C) mañana de 6 a 11 h: puede haber hielo

También llega en los avisos de trayecto y en el resumen de la mañana. En la costa, simplemente, no saldrá nunca.

## Gráficos por hora (0.16)

La tabla «Ver hora a hora» tenía todos los datos, pero una tabla de 18 filas no se lee de un vistazo. Quería algo como la app del Tiempo del iPhone: la probabilidad en barras y la temperatura en una línea.

La tentación era un solo gráfico con las dos cosas, la probabilidad a la izquierda y los grados a la derecha. Es uno de los errores más comunes en gráficos: con dos escalas, dónde se cruzan las líneas depende de cómo elijas los ejes, no de los datos. Así que son **dos gráficos pequeños**, uno encima del otro, con las mismas horas debajo:

- **Probabilidad**: barras azules, con líneas finas en el 40 % (desde ahí, «Puede llover») y en el 90 % (desde ahí, «Lluvia»). Así se ve por qué cada hora dice lo que dice.
- **Temperatura**: una línea naranja. Si hace casi frío, añade la línea de 3 °C con la palabra «Frío».
- Al tocar una hora, se marca en los dos y arriba sale «15 h · 90 % de lluvia · 9 °C».

Los colores no los elegí a ojo. Un script comprueba que el azul y el naranja se distinguen también con los tres tipos de daltonismo y que tienen contraste suficiente sobre el fondo, en modo claro y en oscuro. La primera idea, la línea en el color del texto, no pasó: como dato, el negro se lee como gris.

## Que se mida sola (0.17)

Todo lo anterior lo medí a mano, con datos del año pasado. Funciona, pero tiene dos problemas:

- **No me entero si algo se estropea.** Si Open-Meteo cambia el modelo mañana y empieza a fallar más, nadie lo notaría.
- **Hay cosas que no se pueden medir hacia atrás**, como «Puede llover» la víspera.

Así que motobrief tiene ahora un contenedor más, `motobrief-acierto`, que mide **lo que enseñó la web de verdad**:

- **Cada 5 minutos** guarda la previsión que sirve la web para la hora siguiente y, a partir de las 21:00, la de todo el día siguiente.
- **Cada 30 minutos** lee las estaciones de Meteocat de 11 zonas. Meteocat publica sus datos con menos de una hora de retraso, así que la comparación va casi al día.
- **Compara los últimos 30 días** con las mismas cuentas de todos los scripts: lluvia, días de lluvia sin aviso, «Puede llover», rachas y mañanas frías.

El resultado va a Prometheus y a un panel de Grafana, con alertas a Discord si dejan de llegar datos o si el acierto en Barcelona baja de 0,45 con suficiente lluvia (en la medición de un año estaba en 0,62).

La seguridad sigue la misma idea de siempre. El contenedor sale a Internet **solo para leer Meteocat**. Sus métricas no se publican en ningún puerto: viven en la red interna de motobrief, y es Prometheus el que se une a esa red para leerlas.

Ahora mismo el panel está casi vacío: diciembre suele ser seco y el acierto de 30 días necesita lluvia para decir algo. Dentro de unos meses, cuando toque revisar el 40 % de «Puede llover» o el frío a 3 °C, ya no habrá que ir al año pasado: los datos serán de motobrief.

## Lo que aprendí por el camino

- **Un panel en verde no significa que las alertas lleguen.** Al añadir una sonda para Sabadell descubrí que, tras el reinicio automático de las 4:00, **Docker había arrancado 8 segundos antes de que la red tuviera DNS**. Los contenedores se quedaron sin poder resolver nombres: las sondas daban todas las webs por caídas y Alertmanager no podía avisar a Discord. Un día entero sin alertas. La causa estaba en la configuración de red: con `allow-hotplug`, el arranque no espera a la red; con `auto`, sí. Lo único que avisó fue la vigilancia externa, Healthchecks.io, que me mandó un correo a las 4:08. A Discord no llegó nada porque en ese aviso concreto **el canal de Discord estaba desactivado**.
- **Bajar el umbral no siempre compensa.** Para la previsión de mañana, avisar desde menos lluvia daba más avisos falsos que aciertos. A veces lo correcto es no tocar la regla y avisar de que falla.
- **Un 0 no siempre es un dato.** Tres estaciones de Meteocat (Badalona, Castelldefels y Granollers) no miden rachas. Sin cuidado, el panel habría dicho «0 horas con rachas» en esas zonas, que parece una medida y no lo es. Ahora ahí no sale nada.
- **Una escala automática exagera los días planos.** Si la temperatura va de 12,1 a 12,8 °C, una escala ajustada a los datos lo pinta como una montaña rusa. La escala del gráfico abarca siempre al menos 4 °C.
- **Lo intuitivo era 0 °C.** Con los datos, el umbral bueno del hielo era 3 °C. Sin medir, el aviso no habría salido en la mayoría de las mañanas que importan.

## Cómo queda

| | Antes | Ahora |
|---|---|---|
| «Lluvia» / «Puede llover» | 60 % / 30 % | 90 % / 40 % (8 días menos de aviso falso al año) |
| Zonas | Barcelona | 17, con rachas propias donde hace falta |
| Mañana | Igual que hoy | Aviso de que falla más |
| Hielo | Nada | Aviso desde 3 °C, elegido con dos inviernos de datos |
| Hora a hora | Tabla | Gráficos de probabilidad y temperatura, y la tabla |
| Acierto | Medido a mano con el año pasado | Medido cada día, con panel y alertas |
| Contenedores | 3 | 4 |
| Tests | 85 (0.11) | 114 (0.17) |

Lo siguiente: dejar que el acierto diario acumule datos. Y en la lista de ideas está la niebla: en el Vallès hay mañanas de niebla cerrada, y los aeropuertos de Sabadell y El Prat registran la visibilidad cada media hora. Que es lo mismo que decir: se puede medir.
