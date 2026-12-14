---
title: "Mi web, renovada: menos scroll, un buzón que llega a Discord y una prueba de trabajo contra bots"
description: "Rediseñé la portada para que se lea de un vistazo, puse el blog a la vista y añadí una caja de contacto que me avisa en Discord, protegida contra bots con una prueba de trabajo hecha en casa."
date: 2026-12-13T12:00:00Z
image: ../../assets/blog/mi-web-renovada.png
imageAlt: "Terminal del servidor con los resultados: la portada pasa de 5,4 a 4,2 pantallas, un envío sin reto da 400, la prueba de trabajo tarda 0,7 s en el móvil y el CV se sirve con no-cache"
tags: [homelab, seguridad, docker, astro]
lang: es
draft: false
---

En el [post anterior](/blog/revision-de-seguridad-homelab) revisé la seguridad de todo el servidor. Esta vez le tocaba a la propia web: la que lees ahora.

Funcionaba, pero tenía tres problemas. Había que hacer mucho scroll, el blog no aparecía en la portada y los textos eran largos: la clase de párrafo que nadie lee. Así que me senté con Claude Code con una lista corta: mejor interfaz, menos scroll, el blog a la vista y textos que se lean de un vistazo. Por el camino salieron un buzón de contacto, una prueba de trabajo contra bots y un problema de caché que no esperaba.

Las reglas, las de siempre: cada cambio en una rama, una vista previa antes de fusionar y capturas en móvil y ordenador antes de decir que algo está bien.

## Menos scroll

Lo primero fue medir. Chromium en un contenedor cargaba la portada y sumaba el alto de cada sección:

```
escritorio alto 4848 pantallas 5.4 hero:900 about:641 experience:548 projects:908 skills:703 ...
movil      alto 6904 pantallas 8.2 hero:844 about:1145 experience:699 projects:1386 skills:1406 ...
```

**5,4 pantallas en el ordenador y 8,2 en el móvil**, y sin blog. La cabecera ocupaba la pantalla entera solo para el nombre y dos botones. El último proyecto se quedaba solo en una fila. Experiencia y Formación eran dos secciones casi vacías.

Los cambios:

- **La cabecera ya no ocupa toda la pantalla**: el «Sobre mí» y la tarjeta `~/info.json` van al lado del nombre.
- **Los proyectos van en 3 columnas**, así que ninguno se queda solo en una fila.
- **Experiencia y Formación juntas**, en «Trayectoria», lado a lado.
- **En el móvil**, proyectos, posts y habilidades se deslizan en horizontal en vez de apilarse.
- **Menos relleno** entre secciones.

## El blog, a la vista

Llevo 13 posts y no aparecían en la portada. Ahora hay una sección **«Últimos posts»** justo después de Proyectos, con los tres más recientes y un enlace a todos. En la versión inglesa salen los mismos posts con una nota que avisa de que están en castellano.

## Menos texto (y la IA, a la vista)

El «Sobre mí» eran tres párrafos: **129 palabras** que empezaban por «Mi enfoque es diferenciador». Ahora es una frase y tres puntos, **58 palabras**:

> Desarrollador que se pasó a la ciberseguridad: sé cómo se construye el software, y eso me ayuda a protegerlo.
>
> - **Software en producción** en Inetum: Mobile World Congress y recetas electrónicas.
> - **Homelab propio**: publico mis webs sin abrir puertos y vigilo cada acceso.
> - **IA en el día a día**: desarrollo y opero todo con Claude Code, con permisos mínimos.

El tercer punto es nuevo. Uso Claude Code a diario para este servidor y sus webs, y la forma en que lo uso también dice algo de seguridad: no lee secretos, `sudo` solo para comandos de lectura (el resto lo ejecuto yo) y cada cambio pasa por una PR que reviso. Ahora tiene su tarjeta en Habilidades y su línea en `~/info.json`.

Las descripciones de los proyectos y la experiencia también bajaron a una o dos líneas. Y el proyecto motobrief pasó a llamarse como la web ahora: [diademoto](https://diademoto.com).

## El CV, a juego (y dos versiones viejas a la vez)

El CV en PDF tenía el mismo problema: un perfil de 8 líneas. Lo dejé en 3, con los mismos puntos que la web.

Al desplegarlo comprobé que el PDF que se descargaba desde fuera era el nuevo. No lo era:

```
$ for i in 1 2 3 4; do curl -s https://guillermojaume.dev/cv.pdf | wc -c; done
654586
662805
654586
662805
```

El servidor tenía la versión actual, de 654.689 bytes. Cloudflare guardaba **dos versiones antiguas** en caché y servía una u otra según la petición: la del CV original y la de un cambio intermedio. El PDF llevaba 4 horas de caché, y durante ese tiempo Cloudflare no preguntaba a mi servidor si había algo nuevo.

El arreglo es una cabecera en nginx solo para el CV:

```nginx
location ~ ^/cv(-en)?\.pdf$ {
    add_header Cache-Control "no-cache" always;
    try_files $uri =404;
}
```

A pesar del nombre, `no-cache` no prohíbe guardar el archivo: obliga a **preguntar antes de usarlo**. Si no ha cambiado, el servidor responde `304` y no envía nada:

```
Revalidar con ETag "6b1dee5f-9fd61": 304, 0 bytes
```

Después de purgar la caché una vez, Cloudflare ya no responde `HIT` sino `MISS` o `REVALIDATED`: pregunta siempre. El próximo CV se verá al momento.

## Un buzón que llega a Discord

Quería que me pudieran escribir sin tener que abrir el correo. Así que ahora hay una caja de contacto en la portada (nombre, email opcional y mensaje) que me avisa en un canal de Discord.

La parte fácil es el formulario. La difícil es no abrir un agujero, porque es la primera cosa de esta web que **acepta datos de cualquiera**:

```
navegador → nginx → portfolio-api ──(SQLite)── portfolio-mensajes → Discord
```

- **`portfolio-api`** comprueba el mensaje y lo guarda. Es la API del ranking del calendario de Navidad, y sigue sin acceso a Internet.
- **`portfolio-mensajes`** es un contenedor nuevo que lee la cola de la base de datos y la envía al webhook de Discord. Es lo único del portfolio con salida a Internet, no recibe peticiones y solo acepta URLs `https://discord.com/api/webhooks/...`. La URL del webhook es un secreto: va en un archivo de solo lectura, nunca en una variable de entorno.
- **Si Discord falla**, el mensaje no se pierde: se reintenta con esperas cada vez más largas. Si lleva más de 15 minutos sin salir, el contenedor pasa a *unhealthy* y salta la alerta que ya tenía para eso.

Un mensaje de un desconocido que llega a mi Discord es, en el fondo, contenido que no controlo. Así que llega **inerte**: sin formato (un `[texto](enlace)` no puede esconder adónde lleva), con los enlaces desactivados como se hace con los indicadores de compromiso, y sin poder mencionar a nadie:

```
[gana](https://phish.example)  →  \[gana\]\(hxxps://phish.example\)
@everyone                      →  \@everyone
```

Se guarda solo lo que escribe la persona y la fecha, nada de IP ni navegador, y todo se borra a los 90 días. El formulario lo dice al lado del botón.

Contra el spam puse lo básico desde el principio:

- **Un campo trampa** que las personas no ven y los bots rellenan.
- **Un mínimo de 3 segundos** entre ver el formulario y enviarlo.
- **Límites** por persona, con la IP real que pasa Cloudflare, y por hora entre todos.

Lo probé como lo haría alguien con malas intenciones:

```
GET:                                403
Desde otra web (cross-site):        400
Cuerpo de 20 KB:                    413
Bot con trampa:                     201 (cree que ha ido bien; no se guarda)
Ráfaga de 15 desde la misma IP:     201 201 201 201 429 429 429 ...
```

## Una prueba de trabajo contra bots

El campo trampa para a los bots tontos. Pero cualquier script que envíe el formulario directamente, sin abrir la página, se lo salta. Para eso añadí una **prueba de trabajo**: la misma idea que el *proof of work* de Bitcoin o Hashcash, a escala de formulario.

1. Cuando alguien toca el formulario, el navegador pide un **reto** a mi servidor. Va firmado con HMAC, caduca a los 10 minutos y vale para un solo mensaje.
2. El navegador busca un número tal que `SHA-256(reto:número)` empiece por **18 bits a cero**. Son unos 262.000 intentos de media, y se calculan mientras la persona escribe.
3. Al enviar, la API lo comprueba con un solo hash.

La gracia está en esa asimetría: a quien escribe le cuesta un segundo de cálculo que ni ve, y a mi servidor, comprobarlo, una sola operación. Un bot que quiera mandar mil mensajes tiene que hacer mil veces ese trabajo.

Hubo un detalle que cambió el diseño. Lo natural era usar `crypto.subtle`, el SHA-256 del navegador. Pero **solo existe en páginas https** (o en localhost), y yo pruebo la vista previa desde el móvil por `http://` en la red de casa. Así que el SHA-256 está escrito en JavaScript puro, y un test comprueba que da exactamente lo mismo que el de Node en 200 entradas al azar. Va por tramos de 4.000 intentos, devolviendo el control al navegador entre uno y otro, para que la página no se congele.

Para elegir la dificultad lo medí en Chromium, con la CPU ralentizada para simular móviles, 8 veces cada caso:

| CPU | Mediana | Peor caso |
|---|---|---|
| Ordenador | 0,24 s | 1,1 s |
| Móvil (4 veces más lenta) | 0,68 s | 2,5 s |
| Móvil lento (6 veces más lenta) | 1,98 s | 9,6 s |

El peor caso es largo por pura mala suerte: buscar un hash es una lotería, y a veces toca tarde. Pero el cálculo empieza al tocar el formulario, y con el mínimo de 3 segundos, la espera al pulsar «Enviar» fue de **0 segundos** incluso en el móvil simulado.

Y los intentos de saltársela:

```
Bot sin prueba de trabajo:          400 {"error":"reto"}
Bajando la dificultad a 1 bit:      400  (cambia el reto, la firma deja de valer)
Nonce inventado:                    400
Con el trabajo hecho:               201
El mismo reto otra vez:             400
```

Un detalle de usabilidad: la API comprueba el reto **después** de validar los campos. Si alguien escribe mal su email y lo corrige, el reto que ya resolvió le sigue valiendo.

Lo que no hace: un spammer que programe un bot solo para mi web puede resolverla, porque en su ordenador tarda una fracción de segundo. Contra eso siguen los límites por IP y por hora. La prueba de trabajo para a lo que más abunda: los bots que envían formularios a ciegas por toda la web.

## Imagen al compartir y sitemap

Dos cosas pequeñas que se notan fuera de la web:

- **Una imagen al compartir.** Al pegar la dirección en WhatsApp o LinkedIn salía solo el título. Ahora sale una tarjeta con mi nombre y `~/info.json`, a juego con las portadas del blog, en castellano y en inglés.
- **`/sitemap.xml`**, generado en cada build: la portada y el blog en los dos idiomas, cada uno con su equivalente (`hreflang`), y cada post con su fecha. Y un `robots.txt` que apunta a él.

## Lo que aprendí por el camino

- **Medir antes de rediseñar.** «Hay que hacer mucho scroll» es una impresión. «5,4 pantallas, y la cabecera ocupa una entera» es algo que se puede arreglar y comprobar.
- **Menos palabras, más lectores.** El «Sobre mí» dice lo mismo con 58 palabras que con 129.
- **Desplegar no es lo mismo que publicar.** El servidor tenía el CV nuevo y Cloudflare seguía sirviendo dos viejos. Hay que comprobar desde fuera, varias veces.
- **`no-cache` no significa «no guardar».** Significa «pregunta antes de usarlo»; lo de no guardar es `no-store`.
- **Un formulario público es una entrada de datos de desconocidos.** Hay que tratar lo que llega como no fiable también al mostrarlo, y en Discord más.
- **Lo que solo funciona en https también afecta a las pruebas.** `crypto.subtle` habría funcionado en producción y fallado en la vista previa del móvil.
- **Una prueba de trabajo es asimétrica.** Cuesta mucho calcularla y casi nada comprobarla, y esa diferencia es toda la protección.

## Cómo queda

| | Antes | Ahora |
|---|---|---|
| Portada en el ordenador | 5,4 pantallas, sin blog | 4,2 pantallas, con blog y caja de contacto |
| Portada en el móvil | 8,2 pantallas | 5,9 pantallas |
| «Sobre mí» | 3 párrafos, 129 palabras | 1 frase y 3 puntos, 58 palabras |
| Blog en la portada | No | Los 3 últimos posts |
| IA | No aparecía | Cabecera, `~/info.json`, Habilidades y CV |
| CV tras actualizarlo | Hasta 4 h de copias viejas en Cloudflare | `no-cache`: 304 sin descarga si no cambia |
| Contacto | Email, LinkedIn y GitHub | Además, una caja que llega a Discord |
| Bots en el formulario | — | Trampa, 3 s mínimo, límites y prueba de trabajo de 18 bits |
| Imagen al compartir la portada | Ninguna | Tarjeta de 1200×630 en dos idiomas |
| Sitemap | No | Una URL por página (18 hoy), con `hreflang` |
| Tests de la API | 7 | 18 |

Lo siguiente: una alerta si llegan más mensajes de lo normal y, en enero, Astro 7 en esta web, cuando la familia termine el calendario.
