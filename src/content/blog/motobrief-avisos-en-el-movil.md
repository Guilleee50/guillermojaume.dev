---
title: "motobrief.es: avisos en el móvil"
description: "Cómo motobrief.es pasó de una web que hay que abrir a una que te avisa: compartir la previsión, funcionar sin conexión, avisos push firmados por mi propio servidor, trayectos entre dos zonas y un resumen cada mañana."
date: 2026-12-09T23:00:00Z
image: ../../assets/blog/motobrief-avisos-en-el-movil.png
imageAlt: "Terminal del servidor mostrando el test de cifrado con el vector del RFC 8291 superado, el aviso de prueba enviado con resultado ok, el resumen de la mañana «Barcelona: seco hoy y mañana» y los 102 tests pasando"
tags: [homelab, docker, astro, seguridad]
lang: es
draft: false
---

En el [post anterior](/blog/motobrief-probadores-ida-y-vuelta) motobrief.es estrenó versiones, una zona para probadores por invitación y su primera función nueva: «Ida y vuelta», que te dice si te mojas en el trayecto. Funcionaba, pero tenía un problema de fondo: **había que acordarse de abrirla**. Y la mañana que se te olvida es justo la que llueve.

Este post cuenta cómo pasó de una web que consultas a una que te avisa. Van de la 0.9 a la 0.14, cinco versiones:

1. Compartir la previsión y animar a instalarla.
2. Que funcione sin conexión.
3. Avisos en el móvil antes de cada trayecto.
4. Trayectos entre dos zonas.
5. Un resumen cada mañana.

Las tres últimas son para probadores. Como siempre, cada cambio en su rama, con su *pull request*, y una vista previa en el servidor antes de fusionar.

## Compartir e instalar (0.9)

Dos cosas pequeñas que faltaban:

- **Compartir la previsión.** Un botón debajo de los días abre el menú de compartir del móvil con la respuesta de ese momento: «¿Llueve para ir en moto en Barcelona? A las 08:15: Seco hasta las 18 h…» y el enlace. Lleva la hora porque quien lo recibe puede leerlo más tarde. Si el navegador no tiene menú de compartir, el texto se copia para pegarlo donde quieras.
- **Aviso para instalarla.** En Android y en el ordenador, el navegador avisa cuando una web se puede instalar (el evento `beforeinstallprompt`) y basta un botón. En iPhone y iPad no existe ese evento, así que la web explica cómo hacerlo a mano: Compartir → «Añadir a pantalla de inicio». Con «Ahora no» el aviso desaparece un mes, y no sale si ya está instalada.

Detectar un iPad tiene truco: desde hace años **se presenta como un Mac**. Lo que lo delata es que tiene pantalla táctil:

```ts
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
```

## Sin conexión (0.10)

Los sitios donde más miras si llueve, el parking o la entrada del metro, son justo los que no tienen cobertura. En el [post de medir](/blog/motobrief-medir-antes-de-cambiar) dejé el modo sin conexión para más adelante, porque un *service worker* mal hecho deja la web atascada en versiones viejas. Tocaba hacerlo con calma.

El *service worker* es un pequeño programa que el navegador instala con la web y que se pone en medio de sus peticiones. El de motobrief hace muy poco a propósito:

- **La portada y la previsión, primero de la red.** Si hay conexión, se usa la respuesta nueva y se guarda una copia. Si no la hay, o la red tarda más de 5 segundos, sale la última copia guardada.
- **Avisa de que es de antes.** La copia lleva una cabecera con el momento en que llegó, y la página enseña «Sin conexión · previsión de las 7:45», o «de ayer a las 21:30». Una previsión vieja que parece nueva es peor que ninguna.
- **Nada de probadores.** `/beta` y su API pasan sin tocar. Una invitación revocada no debe seguir viéndose desde la caché del móvil.

La primera versión tenía un fallo que solo se veía sin conexión: **el logo de la cabecera salía roto**. Guardaba la página y sus estilos, pero no el logo, el icono ni el *manifest*, que están fuera de la carpeta de archivos de la web. Se arregló en la misma rama, antes de fusionar.

## Avisos antes de salir (0.11)

Esta era la grande. En «Ida y vuelta» pones a qué hora sales y vuelves; ahora, además, puedes activar **avisos**: 45 minutos antes de cada trayecto te llega una notificación si va a llover, puede llover, el suelo está mojado o hay rachas. Si está seco, no te molesta. Eliges los días, de lunes a viernes por defecto.

### Web Push, sin intermediarios

Las notificaciones de una web funcionan así: el navegador se suscribe y da una dirección del servicio de push de su fabricante (Apple, Google, Mozilla o Microsoft) y dos claves. El servidor de la web manda el mensaje a esa dirección y el servicio lo entrega al móvil.

Lo habitual es usar una biblioteca o un servicio externo para esto. Yo quería que motobrief siguiera **sin dependencias**, así que el envío está escrito con lo que trae Node:

- **El mensaje va cifrado** para ese navegador (RFC 8291). Apple o Google lo entregan, pero no pueden leerlo. Hay un test que cifra con los valores de ejemplo del propio RFC y comprueba que sale exactamente lo mismo.
- **El servidor se identifica** con una firma propia (VAPID, RFC 8292). Las claves se generan la primera vez y se guardan en la base de datos.

### Un contenedor con salida a Internet, y solo uno

Desde el post anterior, la API de probadores vive en una red interna de Docker **sin acceso a Internet**. Para mandar avisos hace falta salir, así que los envía otro contenedor, `motobrief-avisos`. Usa la misma imagen que la API, con otro programa:

- Cada 20 segundos mira qué trayectos salen dentro de 45 minutos.
- Pide la previsión al nginx de la web por la red interna, la misma caché de 15 minutos que ve todo el mundo.
- La evalúa con las mismas reglas que la página. El aviso y la pantalla nunca se contradicen.
- Cada trayecto se mira una vez al día.

Hay un detalle de seguridad importante: **la dirección a la que se envía la manda el navegador**. Es un dato del usuario. Sin más control, cualquiera podría registrar una dirección suya y usar mi servidor para hacer peticiones a donde quisiera. Por eso solo se aceptan las de los cuatro servicios de push conocidos:

```ts
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,                    // Chrome, Edge en Android, Samsung...
  /^web\.push\.apple\.com$/,                   // Safari (iPhone con la app instalada, Mac)
  /^updates\.push\.services\.mozilla\.com$/,   // Firefox
  /^[a-z0-9-]+\.notify\.windows\.com$/,        // Edge en Windows
];
```

Si el servicio responde que la suscripción ya no existe (404 o 410), se borra.

### Lo que se guarda

Para avisarte, el servidor necesita saber a qué hora sales. Hasta ahora esas horas solo estaban en el navegador. Con avisos, de **los dispositivos que los activan** se guardan la suscripción, las horas, lo que tardas y los días. Nada más, y se borra al desactivarlos o al revocar la invitación. La página lo dice al lado del botón.

### El iPhone, como siempre, aparte

- En iPhone y iPad, las notificaciones de una web **solo llegan con la web instalada** en la pantalla de inicio. Desde Safari, no.
- Safari solo deja suscribirse **como respuesta directa a un toque**. Si entre el toque y la suscripción hay cualquier espera (por ejemplo, pedir algo al servidor), lo rechaza. Así que lo primero que hace el botón es suscribirse, y después todo lo demás.

Para probarlo sin esperar a que llueva, hay un botón «Enviar uno de prueba».

## De una zona a otra (0.13)

En la [0.12](/blog/motobrief-medir-otra-vez) motobrief pasó de Barcelona a 17 zonas del área. Muchos trayectos no empiezan y acaban en el mismo municipio, así que «Ida y vuelta» y sus avisos tienen ahora **zona de salida y de llegada**.

Un trayecto mira las horas que toca **en las dos zonas** y se queda con lo peor, porque no se sabe en qué punto del camino te va a pillar. Si lo peor solo está en una, lo dice:

> Vuelta a las 18:00: te mojas en Sabadell

Los avisos que ya estaban guardados no tenían zonas. La base de datos se actualiza sola al arrancar y los deja en Barcelona, que es lo que eran. Hay un test que abre una base de datos de la versión anterior y comprueba que no se pierde nada.

## El resumen de la mañana (0.14)

Los avisos solo llegan si hay algo que avisar. Pero yo quería también lo contrario: **saber que está seco sin abrir nada**. Así nació el resumen de la mañana:

- Eliges la hora (de 5:00 a 11:00), la zona y los días.
- A esa hora te llega la respuesta de la portada: «Sabadell: seco hasta las 18 h», con el detalle debajo.
- Si en ese móvil tienes avisos de «Ida y vuelta», añade cómo pintan tus trayectos de hoy: «Ida a las 8:00: seco. Vuelta a las 18:00: puede llover en Barcelona.»
- Al tocarlo, abre la página de esa zona.

Lo envía el mismo contenedor de los avisos, una vez al día. Si estuvo parado (el servidor se reinicia solo a las 4:00 cuando hay actualizaciones), lo manda hasta una hora tarde. Más tarde ya no sirve.

El primer resumen de prueba que me llegó al iPhone decía «Barcelona: seco hoy y mañana». Justo lo que quería leer antes de coger la moto.

## Lo que aprendí por el camino

- **Dos funciones, una sola suscripción.** El navegador da una única suscripción de push por web. El botón «Desactivar» de los avisos la anulaba, y eso habría cortado también el resumen sin que nadie lo notara. Lo vimos al diseñar el resumen, antes de que pasara: ahora desactivar uno solo borra sus datos del servidor.
- **Un dato del usuario puede ser una dirección de Internet.** La URL del servicio de push parece un detalle técnico, pero es algo que te manda un desconocido. Lista blanca y fuera.
- **Lo que solo pasa sin conexión hay que probarlo sin conexión.** El logo roto solo aparecía con el móvil sin red. Con conexión, todo se veía perfecto.
- **Chromium no guarda una cookie segura por `http://`.** En la vista previa, el navegador de pruebas no guardaba la sesión de probador porque la cookie es `Secure` y la vista previa va por `http://` a una IP. Con un pequeño redirector para que la dirección sea `localhost`, que los navegadores tratan como segura, funcionó.
- **Una migración se prueba con la base de datos vieja.** Añadir columnas es fácil. Lo importante es que la base de datos de verdad, con los avisos de verdad, siga funcionando. Antes de dar la 0.13 por buena comprobé que mis avisos guardados seguían ahí, con sus horas.

## Cómo queda

| | Antes | Ahora |
|---|---|---|
| Versión | 0.8.0 | 0.14.0 |
| Compartir | Copiar el enlace a mano | Botón con la respuesta y la hora |
| Sin conexión | Página en blanco | Última previsión, diciendo de cuándo es |
| Avisos | Ninguno: hay que abrir la web | 45 min antes de cada trayecto, solo si hay algo |
| Trayectos | En una sola zona | De una zona a otra, con lo peor de las dos |
| Cada mañana | Abrir la web | Resumen a la hora que elijas |
| Contenedores | 2 | 3 (solo uno sale a Internet, y solo a los servicios de push) |
| Tests | 63 | 102 |

Mientras hacía todo esto, también fui midiendo: umbrales de lluvia, rachas por zona, cuánto falla la previsión de mañana y cuándo avisar de hielo. Eso va en el [siguiente post](/blog/motobrief-medir-otra-vez).
