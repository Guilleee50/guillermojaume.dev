---
title: "motobrief.es: medir antes de cambiar"
description: "Un fallo de una hora, un modelo meteorológico elegido con un año de pluviómetros de Meteocat, la web instalable en el móvil y una alerta para cuando la previsión se queda vieja."
date: 2026-12-02T00:30:00Z
image: ../../assets/blog/motobrief-medir-antes-de-cambiar.png
imageAlt: "Terminal del servidor mostrando la comparación de modelos con un 91 % de lluvia detectada, los 21 tests pasando, Chromium dando la web por instalable y la regla de alerta superando sus tests"
tags: [homelab, docker, astro]
lang: es
draft: false
---

Hace unos días publiqué [motobrief.es](/blog/motobrief-llueve-para-ir-en-moto), una web que dice si llueve para ir en moto por Barcelona. Terminaba ese post diciendo que tocaba usarla y ver si los avisos encajaban con la calle. Antes de eso le pedí a Claude Code que revisara lo que teníamos y propusiera mejoras, y que si había varias opciones, eligiéramos entre los dos.

Salieron cuatro pasos, uno por rama y *pull request*, como siempre:

1. Corregir un fallo que nadie había visto.
2. Cambiar el modelo meteorológico, **si los datos lo justificaban**.
3. Hacer la web instalable en el móvil.
4. Vigilarla: avisar si la previsión se queda vieja y saber si alguien la usa.

## La lluvia llegaba una hora tarde

La previsión viene de [Open-Meteo](https://open-meteo.com/). Su documentación dice que el dato de lluvia de las 18:00 es la **suma de la hora anterior**, es decir, lo que llueve de 17 a 18 h. La web lo trataba como si fuera de 18 a 19 h.

Lo más curioso es que el propio código lo sabía. El comentario del formato decía "lluvia caída durante la hora anterior", pero la pantalla pintaba cada casilla como la hora siguiente. Dos consecuencias:

- "Lluvia de 18 a 20 h" era en realidad de 17 a 19 h. **Avisaba una hora tarde**, que en moto es justo el error malo: sales tranquilo y te pilla.
- La tarjeta de "Ahora", a las 14:37, enseñaba la lluvia de 13 a 14 h, que ya había pasado.

Gracias a la separación en piezas del primer post, el arreglo fue en un solo sitio, el adaptador de Open-Meteo, que ahora etiqueta cada dato con la hora en que empieza:

```ts
const hours: HourData[] = hourly.time.map((time, i) => ({
  time: previousHour(time),   // el dato de las 18:00 es de 17 a 18 h
  rainMm: ...,
}));
```

Reglas, vista y pantalla no cambiaron, porque ya esperaban eso. Un test con la muestra guardada comprueba que los 1,2 mm que Open-Meteo marca a las 18:00 salen de 17 a 18 h.

## ¿Un modelo mejor? Primero, medir

Open-Meteo usa por defecto un modelo de escala europea. Para Cataluña hay otro con mucha más resolución: **AROME HD**, de Météo-France, a 1,5 km. La primera idea era sencilla: cambiar al de más resolución, que para los chubascos de Barcelona debería acertar más.

Antes de tocar nada lo probamos contra la API real, y salieron dos problemas:

- **AROME no da probabilidad de lluvia.** Las 96 horas venían vacías. La probabilidad sale de modelos *de conjunto*, que calculan muchas variantes, y AROME no lo es. Sin probabilidad desaparece el aviso de "Puede llover".
- **Daba lluvia que no llovió.** El día anterior, AROME marcaba 0,9 mm por la tarde y el modelo por defecto, 0. Miramos los pluviómetros de **Meteocat** en Barcelona, que publican sus datos abiertos sin clave, y no había caído ni una gota en ninguno.

Un solo caso no demuestra nada, pero sí que "AROME es mejor" era una suposición. Así que le pedí lo que considero la opción correcta: **medirlo**.

### Un año de previsiones contra un año de pluviómetros

Open-Meteo guarda lo que predijo cada modelo en el pasado (su *Historical Forecast API*). Meteocat guarda lo que llovió cada media hora en sus estaciones. Con un script de Python que solo usa la biblioteca estándar comparamos un año entero, de diciembre de 2025 a noviembre de 2026, contra los pluviómetros del Raval y de Zona Universitària: **360 horas con lluvia**.

Cuento como acierto que la lluvia llegue como mucho una hora antes o después de lo avisado, que es lo que importa en moto:

| Cómo se decide "Lluvia" | Detecta | Falsas alarmas |
|---|---|---|
| Modelo por defecto (mm + probabilidad), lo que había | 88 % | 40 % |
| AROME (versión que combina con ARPEGE más allá de su alcance) | 68 % | 26 % |
| AROME HD solo | 78 % | 26 % |
| **mm de AROME HD + probabilidad del modelo por defecto** | **91 %** | **36 %** |

Tres conclusiones:

1. **La versión de AROME que yo habría elegido empeoraba la web.** Detectaba mucha menos lluvia que lo que ya había. Sin medir, habría hecho la web peor creyendo que la mejoraba.
2. **La combinación gana en las dos cosas a la vez**: más lluvia detectada y menos falsas alarmas. La mejora es modesta, unos 3 o 4 puntos en cada una, pero se repite en las horas de 6 a 23 h y añadiendo el Observatori Fabra.
3. **La probabilidad exagera.** Cuando el modelo por defecto da entre 30 y 60 %, solo llovió en el 19 % de esas horas. Cuando da 60 % o más, que es cuando la web dice "Lluvia", llovió en el 48 %. Es material para ajustar los umbrales más adelante, también midiendo.

Hay una limitación que conviene decir: el histórico guarda las primeras horas de cada pasada del modelo, así que mide la previsión **a pocas horas vista**, no la de mañana.

### Una consulta, dos modelos

Open-Meteo deja pedir varios modelos a la vez y añade el nombre del modelo a cada variable. La consulta de nginx sigue siendo una sola, con la misma caché de 15 minutos:

```
/v1/forecast?...&models=best_match,meteofrance_arome_france_hd&...
```

El adaptador toma los mm de AROME HD y la probabilidad del modelo por defecto. AROME HD solo llega a unas 42-48 horas, así que para la última hora de mañana usa los mm del otro modelo. Y si un día Open-Meteo no devuelve AROME, la web sigue funcionando en vez de dar error. El test del primer post, el que obliga a que la consulta de nginx coincida con la del código, hizo su trabajo: al cambiar una, fallaba hasta cambiar la otra.

El script quedó en el repo, en `tools/comparar-modelos.py`, con los resultados en su cabecera. Cuando toque ajustar los umbrales, se vuelve a ejecutar.

La página ahora menciona también a Météo-France, de quien es el modelo.

## Instalable en el móvil

Una herramienta que quieres mirar cada mañana antes de coger la moto tiene que estar a un toque, no en una pestaña perdida del navegador. Así que la hice instalable (una *PWA*):

- Un **manifest** con el nombre, los colores y los iconos.
- **Iconos** de 192 y 512 px, y uno *maskable* para Android, que recorta los iconos en círculo o en otras formas. La gota tiene que caber en el 80 % central para que no la corte.
- El **icono de iPhone** (`apple-touch-icon`), que no existía.
- `theme-color` igual que el fondo de la página, en modo claro y oscuro, para que la barra del sistema no salga de otro color.

De paso añadí una **imagen al compartir** el enlace por WhatsApp o Telegram, con una fila de horas como las de la web, y un `sitemap.xml`.

Los iconos y la imagen se dibujan en SVG y un script los convierte a PNG con Chromium dentro de un contenedor. Un test comprueba que cada icono del manifest existe y mide lo que dice.

Para comprobar que Chrome la da por instalable no bastaba con mirarla. Usamos el protocolo de depuración de Chromium, el mismo que usan las DevTools, que tiene una función que devuelve los motivos por los que una web **no** se puede instalar. La lista salió vacía, primero en un contenedor de prueba y luego en producción.

No tiene modo sin conexión. Para eso hace falta un *service worker*, y uno mal hecho deja la web atascada en versiones viejas. Prefiero hacerlo en un paso aparte y con calma.

## ¿La previsión está al día?

nginx guarda la respuesta de Open-Meteo 15 minutos, y si Open-Meteo falla, sigue sirviendo la última buena. Es justo lo que quería, pero tiene un riesgo: si Open-Meteo pasa horas caído, la web sigue enseñando una previsión **vieja sin que nadie lo note**. La sonda de Blackbox seguía viendo un 200 y todo en verde.

La pista está en la cabecera `X-Cache`, que nginx pone en cada respuesta: `HIT` si sale de la caché vigente, `MISS` si acaba de preguntar a Open-Meteo y `STALE` si sirve la copia vieja. Añadí un módulo de Blackbox que da por fallida la sonda cuando ve `STALE`:

```yaml
http_api_fresca:
  prober: http
  http:
    valid_status_codes: [200]
    fail_if_header_matches:
      - header: X-Cache
        regexp: '^(STALE|UPDATING)$'
```

Hay una trampa. Con la actualización en segundo plano activada, cuando la caché caduca, la primera petición recibe la copia vieja mientras nginx pide la nueva. Es decir: **un `STALE` cada 15 minutos es normal**, aunque Open-Meteo funcione perfectamente. Si Open-Meteo falla, en cambio, son todas.

Por eso la alerta no salta con un fallo, sino cuando en una hora entera no ha habido **ni una respuesta nueva**:

```yaml
- alert: PrevisionDesactualizada
  expr: max_over_time(probe_success{job="api_frescura"}[1h]) == 0
  for: 5m
```

La probé con `promtool test rules`, que simula series temporales. Con un `STALE` cada 15 minutos no salta. Si Open-Meteo cae en el minuto 30, no ha saltado en el 94 y sí en el 97.

Después, contra la web real. Un Blackbox de prueba, con un módulo que falla a propósito con `HIT`, confirmó que la cabecera llega a través de Cloudflare y que la sonda falla cuando coincide. Y pidiendo `/api/lluvia` cada 10 segundos durante 16 minutos salió un único `STALE`, justo cuando caducó la caché. Las otras 95 respuestas fueron `HIT`.

Esa vez la sonda no lo vio, porque el `STALE` se lo lleva la primera petición que llega, y fue la mía. Es otro motivo para no alertar por un fallo suelto.

## ¿La usa alguien?

En el primer post decidí que motobrief no tendría cookies ni analítica, y eso no ha cambiado. Pero los logs de nginx ya están en Loki desde [el post de la monitorización](/blog/vigilando-mi-homelab), y quería saber si alguien más que yo la usa.

El panel de visitas que ya tenía contaba **peticiones**, y casi todas eran de bots y escáneres. Para contar **personas** busqué una señal mejor: `/api/lluvia` solo la pide el JavaScript de la página cuando se abre en un navegador, y los escáneres no ejecutan JavaScript. A eso le añadí dos filtros:

- **Referer de motobrief.** El navegador manda `Referer: https://motobrief.es/` al pedir la previsión desde la página. Un bot que pide la API directamente no lo hace.
- **Sin navegadores de bots.** Googlebot y otros sí ejecutan JavaScript y mandan ese referer. Se reconocen por su *user agent*.

```logql
{container="motobrief"} |= "/api/lluvia"
  | pattern `<_> - - [<_>] "<method> <path> <_>" <status> <_> "<ref>" "<ua>" "<ip>"`
  | path = "/api/lluvia" | ref =~ `https://motobrief\.es/.*`
  | ua !~ "(?i).*(bot|crawl|spider|headless|curl|...).*"
```

Salían 20 IPs en una semana, más de lo que esperaba. Mirándolas una a una, la mayoría eran **bots disfrazados**: doce IPs de varios países, cada una con una sola petición y el mismo "Chrome 146 en Windows". Los logs no permiten separarlos limpiamente. Pero los bots cargan una vez y se van, mientras que una persona vuelve otro día o deja la página abierta, que se actualiza sola cada 15 minutos.

Así que el panel enseña dos cifras:

- **Cargan**: todas las IPs. Cuenta de más.
- **Repiten**: IPs con dos o más consultas. Es la señal de uso real.

El resultado de la primera semana: **repiten 2**, y son mi casa y mi móvil. De momento, el único usuario soy yo. Prefiero un panel que me diga eso a uno que me enseñe 20 visitas que no existen.

## Lo que aprendí por el camino

- **Un comentario correcto no arregla el código.** El formato de los datos decía bien qué significaba cada hora, pero nadie lo comprobó contra la pantalla. Ahora hay un test con la muestra que lo fija.
- **Desplegado no es fusionado.** Después de fusionar la primera PR di por desplegada la corrección. Al comprobarlo, el contenedor llevaba tres días en marcha y el JavaScript servido era el mismo archivo de antes. Claude no aceptó un "ya está" y miró qué servía la web de verdad.
- **El `$` de una variable de nginx es un fin de línea en `grep`.** Para probar el adaptador con la consulta real, la saqué del `nginx.conf` con un `grep` que contenía `$openmeteo`. El `$` anclaba al final, la consulta salió vacía, Open-Meteo respondió con un error y el adaptador lo rechazó. Parecía un fallo del código nuevo y era de la prueba.
- **La red por defecto de Docker no tiene DNS interno.** En el contenedor de prueba la previsión se quedaba en "Cargando…". nginx usa `127.0.0.11` para resolver Open-Meteo, y ese DNS solo existe en las redes creadas a mano, como `tunnel`, no en la red por defecto. En producción cargó a la primera.
- **`promtool` también compara las anotaciones.** El primer test de la alerta falló aunque la alerta saltaba bien: no había puesto en el test el texto del mensaje.
- **En LogQL, `\.` no vale entre comillas dobles.** La expresión del referer necesitaba un punto literal. Entre comillas invertidas, que son cadenas literales en LogQL, se escribe tal cual.
- **Una cuenta vacía no es un cero.** Si nadie repite, la consulta no devuelve nada y Grafana enseña "No data". Con `or vector(0)` enseña un 0.

## Cómo queda

| | Antes | Después |
|---|---|---|
| Hora de la lluvia | Una hora tarde | Correcta, con test |
| Modelo | El de por defecto | mm de AROME HD + probabilidad del de por defecto, elegido con un año de datos |
| Lluvia detectada / falsas alarmas | 88 % / 40 % | 91 % / 36 % |
| En el móvil | Una pestaña más | Instalable, con icono propio |
| Al compartir | Solo texto | Tarjeta con imagen |
| Previsión vieja | Nadie se enteraba | Alerta a Discord tras 1 h |
| Uso | Desconocido | Panel con personas que repiten, sin cookies |
| Tests | 15 | 21 |

Lo siguiente, el viento: en una 125, una racha de 50 km/h se nota mucho. Y cuando lo haga, también lo mediré primero.
