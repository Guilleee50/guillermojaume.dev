---
title: "motobrief.es: ¿sopla fuerte para ir en moto?"
description: "Cómo añadí avisos de rachas de viento a motobrief.es eligiendo los umbrales con un año de anemómetros de Meteocat, y por qué el modelo que mejor encaja no se pudo medir ese día."
date: 2026-12-02T01:15:00Z
image: ../../assets/blog/motobrief-rachas-de-viento.png
imageAlt: "Terminal del servidor mostrando que las rachas de 45 km/h o más se avisan unos 49 días al año, los 26 tests pasando, la API histórica de Open-Meteo respondiendo 429 y el contenedor de motobrief arrancado"
tags: [homelab, docker, astro]
lang: es
draft: false
---

> **Actualización (2 de diciembre de 2026):** Open-Meteo me desbloqueó, pude medir AROME con el viento y acertó más. La web ya usa sus rachas y avisa desde 50 km/h. Los números, [al final](#actualización-arome-sí-acierta-más).

En el [post anterior](/blog/motobrief-medir-antes-de-cambiar) terminaba diciendo que lo siguiente era el viento, y que también lo mediría primero. En una moto de 125, una racha de 50 km/h se nota mucho: te mueve de carril al adelantar a un camión o al salir de detrás de un edificio en una ronda.

Igual que siempre, con Claude Code como copiloto: primero los datos, luego decidir entre los dos, luego el código.

## Qué se puede medir

Para el viento hay dos números que importan:

- **La velocidad media**: el viento que sopla de forma constante.
- **Las rachas**: los golpes de viento de unos segundos. En moto es lo que de verdad te desplaza, así que es lo que avisa motobrief.

Open-Meteo da las dos cosas, pero con una diferencia que pasaba fácil por alto. La velocidad es el valor **en ese instante**, mientras que la racha es **el máximo de la hora anterior**, como la lluvia. Si no se tiene en cuenta, el aviso llega con una hora de retraso, el mismo fallo que ya corregí con la lluvia.

Del otro lado, Meteocat publica cada media hora la **racha máxima a 10 metros** de sus estaciones. En Barcelona hay tres: el Raval, Zona Universitària y el Observatori Fabra. La del Fabra está a 410 metros, en Collserola, donde sopla bastante más, así que la usé solo como referencia. Para la ciudad tomé la racha más fuerte entre el Raval y Zona Universitària: si sopla fuerte en cualquiera de los dos sitios, cuenta.

## ¿Cuánto viento hace en Barcelona?

Lo primero fue saber con qué frecuencia hace viento de verdad. Un aviso que salta cada dos días se acaba ignorando.

Un año de datos, de diciembre de 2025 a noviembre de 2026, contando solo de 6 a 23 h, que es cuando se coge la moto:

| Racha real | Días al año |
|---|---|
| ≥ 30 km/h | 153 |
| ≥ 40 km/h | 48 |
| ≥ 50 km/h | 24 |
| ≥ 60 km/h | 7 |
| ≥ 70 km/h | 2 |

Rachas de 30 km/h hay casi un día de cada dos: eso no merece aviso. A partir de 40 empieza a notarse, y por encima de 60 son pocos días al año, pero son los que importan.

## El modelo exagera

Después comparé lo que predijo el modelo por defecto de Open-Meteo con lo que midieron las estaciones.

**Acierta bien cuándo sopla.** La correlación con lo observado es de 0,76, y el máximo cae justo en la hora correcta. Eso confirma de paso que desplazar la racha una hora es lo correcto.

**Pero exagera la fuerza.** En el 1 % de horas más ventosas, el modelo da rachas de 58 km/h donde las estaciones midieron 52. Si avisara con el número del modelo tal cual, desde 40 km/h, saltaría 94 días al año, y la mitad serían falsas alarmas.

Así que la pregunta pasó a ser: **¿desde qué racha prevista conviene avisar?** Contando como acierto que la racha real llegue como mucho una hora antes o después:

| Aviso si el modelo da… | Días con aviso | Detecta rachas reales ≥ 40 | Falsas alarmas |
|---|---|---|---|
| ≥ 40 km/h | 94 | 78 % | 52 % |
| **≥ 45 km/h** | **49** | **66 %** | **26 %** |
| ≥ 50 km/h | 29 | 51 % | 12 % |
| ≥ 60 km/h | 13 | 25 % | 5 % |

Ninguna fila es la correcta: es elegir entre avisar más o molestar menos. Esta decisión la tomé yo con los números delante, y elegí dos niveles:

- **«Rachas» desde 45 km/h.** Unos 49 días al año, casi los mismos que los 48 días reales con rachas de 40 o más. Una de cada cuatro veces será falsa alarma. Y avisa en el 92 % de las horas con rachas de verdad fuertes, de 60 o más.
- **«Rachas fuertes» desde 65 km/h.** Unos 10 días al año: los días en que conviene pensarse si coger la moto.

## Solo cuando hay que avisar

La otra decisión fue cómo enseñarlo. Poner la racha en cada casilla daría más información, pero llenaría la pantalla de números que casi siempre no importan. Así que el viento **solo aparece cuando hay aviso**:

- **La tarjeta de «Ahora»** añade «Rachas de hasta 52 km/h» y un consejo: cuidado al adelantar camiones y en zonas abiertas como puentes, rondas y frente al mar. Con rachas fuertes, el consejo cambia: en una moto ligera, piénsatelo.
- **Si ahora no sopla pero lo hará**, avisa de cuándo, igual que con la lluvia.
- **El resumen de cada día** lo dice con frases: «Rachas fuertes de hasta 71 km/h de 7 a 11 h». Si en un tramo seguido hay rachas y rachas fuertes, el tramo entero se marca como fuerte.
- **Las casillas** con aviso llevan un icono y la racha en km/h.

Va en violeta, para no confundirse con el azul de la lluvia, con un tono para el modo claro y otro para el oscuro.

Las reglas viven en el mismo sitio que las de la lluvia:

```ts
export const THRESHOLDS = {
  rainMm: 0.2,
  rainProb: 60,
  maybeProb: 30,
  wetRoadHours: 3,
  gustKmh: 45,        // «Rachas»: ~49 días al año
  strongGustKmh: 65,  // «Rachas fuertes»: ~10 días al año
};
```

Estos días no hay viento en Barcelona, así que para verlo hice capturas con una respuesta de prueba: la previsión real con rachas inventadas a ciertas horas. Así comprobé también que la racha que Open-Meteo marca a las 03:00 aparece en la casilla de las 2.

## El modelo que no se pudo medir

Con la lluvia, el modelo AROME HD de Météo-France acertó más que el de por defecto. Lo lógico era probarlo también con el viento. No pude.

La API histórica de Open-Meteo empezó a tardar: el modelo por defecto, 104 segundos para un año; AROME, más de cinco minutos sin responder, ni siquiera pidiéndolo por trimestres. Al rato, todas las peticiones, incluso las de un solo día, devolvían esto:

```json
{"reason":"Too many concurrent requests","error":true}
```

Las peticiones de AROME que se habían quedado colgadas seguían abiertas en su servidor y contaban como simultáneas. Lo primero que comprobé fue que no afectara a la web: motobrief usa otra API de Open-Meteo, la de previsión, que seguía respondiendo con normalidad.

Así que los avisos usan, de momento, las rachas del modelo por defecto, que es el que sí pude medir. El script que hace la comparación, `tools/comparar-viento.py`, quedó en el repo, preparado para no repetir el atasco: pide los datos por trimestres, de una petición en una, y espera y reintenta si recibe un 429. Si un modelo no responde, sigue con los demás. Cuando Open-Meteo nos desbloquee, lo vuelvo a ejecutar con AROME, y si acierta más, se cambia, como hice con la lluvia.

## Lo que aprendí por el camino

- **Cada variable tiene su hora.** La velocidad del viento es instantánea y la racha es el máximo de la hora anterior, aunque las dos vienen en la misma respuesta y con la misma marca de tiempo. Hay que mirar la documentación variable por variable.
- **Un `curl` sin tiempo límite puede esperar para siempre.** La primera descarga estuvo seis minutos parada sin decir nada. Desde entonces, cada petición lleva `--max-time`.
- **Aislar demasiado también rompe.** Para las capturas puse el contenedor sin red, por prudencia, y se quedó colgado intentando descargar Chromium. La página de prueba solo hablaba consigo misma, así que la red no era ningún riesgo.
- **En JavaScript, `undefined` activa el valor por defecto.** Un test quería simular una respuesta sin rachas pasando `undefined` a la función auxiliar, pero ese parámetro tenía un valor por defecto, así que le llegaban rachas de todas formas. El fallo estaba en el test, no en la web.
- **Una captura oscura idéntica a la clara no es modo oscuro.** Las dos capturas pesaban exactamente lo mismo, y eso hizo sospechar. La opción de Chromium que usé no forzaba el modo oscuro; con `--force-dark-mode` sí.

## Cómo queda

| | Antes | Después |
|---|---|---|
| Viento | Nada | Avisos de rachas a 45 y 65 km/h |
| Umbrales | | Elegidos con un año de anemómetros de Meteocat |
| Cuándo se ve | | Solo con aviso: «Ahora», próximo aviso, resumen y casillas |
| Modelo | | El de por defecto; AROME pendiente de medir |
| Tests | 21 | 26 |

Lo siguiente: medir AROME con el viento cuando Open-Meteo lo permita, y algún día, que la web funcione sin conexión. Mientras tanto, a usarla con la moto.

## Actualización: AROME sí acierta más

Unas horas después de publicar esto, la API histórica volvió a responder: cada trimestre de AROME HD tardó menos de un segundo. Ejecuté `tools/comparar-viento.py` tal cual estaba, con los tres modelos y el mismo año de anemómetros.

**AROME HD sigue mejor cuándo sopla.** La correlación con lo observado sube de 0,76 a 0,85, y el máximo sigue en la hora correcta:

| Modelo | Correlación con lo observado |
|---|---|
| Por defecto | 0,76 |
| AROME seamless | 0,82 |
| **AROME HD** | **0,85** |

**Pero exagera todavía más la fuerza.** En el 1 % de horas más ventosas da 63 km/h, frente a los 58 del modelo por defecto y los 52 medidos. Así que no basta con cambiar de modelo: hay que subir el umbral. Comparando con el mismo número de días de aviso:

| Aviso | Días con aviso | Detecta rachas reales ≥ 40 | Falsas alarmas |
|---|---|---|---|
| Por defecto ≥ 45 (lo que había) | 49 | 66 % | 26 % |
| **AROME HD ≥ 50** | **47** | **77 %** | **12 %** |

Avisa los mismos días, detecta más y da la mitad de falsas alarmas. Con «Rachas fuertes» desde 65, AROME HD avisa unos 14 días al año y acierta el 80 % de las horas con rachas reales de 60 o más; el modelo por defecto se quedaba en el 56 %.

El cambio fue el mismo que con la lluvia:

- **Rachas de AROME HD** las primeras ~48 horas, y del modelo por defecto donde AROME no llega. La consulta a Open-Meteo ya pedía los dos modelos, así que solo cambió qué serie se lee.
- **«Rachas» desde 50 km/h** y «Rachas fuertes» desde 65.

Más allá de 48 horas, el modelo por defecto avisa ahora desde 50 en vez de 45: algo menos de avisos en las horas que menos importan para decidir si coger la moto. Y la misma advertencia que con la lluvia: la API histórica mide previsiones hechas pocas horas antes, así que a dos días vista acertará algo menos.

| | Antes | Ahora |
|---|---|---|
| Modelo de rachas | Por defecto | AROME HD (por defecto más allá de ~48 h) |
| Umbrales | 45 y 65 km/h | 50 y 65 km/h |
| Detecta rachas reales ≥ 40 | 66 % | 77 % |
| Falsas alarmas | 26 % | 12 % |
| Tests | 26 | 27 |
