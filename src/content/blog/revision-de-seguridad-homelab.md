---
title: "Revisando la seguridad de mi homelab, dos semanas después"
description: "Una revisión de seguridad completa del servidor cuando ya tenía webs, APIs y un calendario para la familia: lo que estaba mal, cómo lo arreglé sin romper nada y cómo comprobé cada arreglo."
date: 2026-12-11T00:00:00Z
image: ../../assets/blog/revision-de-seguridad-homelab.png
imageAlt: "Terminal del servidor con las comprobaciones de la revisión: HSTS presente, Prometheus bloqueado desde la web, la redirección ya no deja meter cabeceras y 100 capturas comparadas con 0 píxeles distintos"
tags: [homelab, seguridad, docker, astro]
lang: es
draft: false
---

En el [post anterior](/blog/copia-fuera-de-casa-backblaze-b2) terminé las copias de seguridad con una copia cifrada fuera de casa. Desde que [aseguré el servidor](/blog/asegurando-mi-homelab) por primera vez han pasado dos semanas, y en ese tiempo ha pasado de no tener nada a tener tres webs, dos APIs con base de datos, avisos en el móvil, un calendario de Navidad para la familia y toda la monitorización.

Cada pieza la añadí con cuidado, pero nunca había mirado **el conjunto** de golpe. Así que le pedí a Claude Code una revisión de seguridad detallada, con las reglas de siempre: no leer secretos, sudo solo para comandos de lectura (el resto lo ejecuto yo), explicar antes de cambiar y un commit por cada cosa que funciona.

Y una regla nueva que me puse yo: **que no se rompa nada**. Cada arreglo se prueba antes en un contenedor aislado y se comprueba después desde Internet.

## Qué se revisó

- **Red:** puertos abiertos (`ss -tulpn`), ufw, la configuración efectiva de SSH (`sshd -T`), fail2ban y la política de acceso de Tailscale.
- **Los 14 contenedores**, uno a uno con `docker inspect`: usuario, sistema de archivos de solo lectura, capacidades, redes, montajes y nombres de las variables de entorno (sin mirar sus valores).
- **Las webs:** la configuración de nginx de cada una, las APIs (cómo generan y guardan los códigos y las sesiones) y las cabeceras que llegan de verdad desde Internet.
- **Copias, actualizaciones y dependencias:** los servicios de backup, los registros de `unattended-upgrades` y `npm audit` de cada web.

La mayor parte estaba bien. Ningún servicio escucha fuera de `127.0.0.1` salvo SSH y Grafana por Tailscale, todos los contenedores corren sin root (salvo el proxy del socket de Docker, que necesita leerlo) y con el sistema de archivos en solo lectura, ningún secreto está en variables de entorno, y las sesiones de las APIs usan tokens de 256 bits guardados como hash.

Pero aparecieron siete cosas que arreglar.

## Prometheus, al alcance de la web

La web del tiempo [motobrief](/blog/motobrief-medir-otra-vez) tiene un contenedor que mide cuánto acierta la previsión y publica sus métricas para Prometheus. Para que Prometheus pudiera leerlas, lo uní a la red interna de motobrief.

El problema es que en esa red también están **la web pública, la API de probadores y el servicio de avisos**. Desde cualquiera de ellos se llegaba a Prometheus:

```
query 200
write 400
```

Son dos peticiones desde la API de probadores: una consulta y una escritura. El 400 de la escritura parece un error, pero no lo es: la petición iba vacía y Prometheus contestó que el formato no era válido. Es decir, **aceptaba escrituras**. Alguien que tomara el control de la web podría leer todas las métricas del servidor o meter datos falsos, por ejemplo una copia de seguridad «correcta» que tapara la alerta de copia antigua.

El arreglo es una red nueva solo para los dos que la necesitan:

```yaml
networks:
  # Solo motobrief-acierto y Prometheus
  metricas:
    internal: true
```

Después, lo mismo desde los tres contenedores:

```
api -> prometheus: bloqueado (TimeoutError)
web -> prometheus: bloqueado
avisos -> prometheus: bloqueado
```

Y Prometheus siguió leyendo sus 18 objetivos, también el de acierto.

## Una redirección que dejaba meter cabeceras

El [calendario de Navidad](/blog/calendario-de-navidad-minijuegos) se abre con un enlace familiar que lleva una clave: `/navidad?clave=...`. nginx guarda la clave en una cookie y redirige a la misma página sin ella:

```nginx
return 302 $uri;
```

El fallo está en `$uri`: nginx la **descodifica**. Un `%0d%0a` en la ruta se convierte en un salto de línea de verdad dentro de la respuesta, y lo que venga detrás se convierte en una cabecera nueva. Lo probé en un contenedor sin red, con una clave de prueba:

```
GET /navidad/x%0d%0aSet-Cookie:%20pwn=1?clave=prueba

HTTP/1.1 302 Moved Temporarily
Location: /navidad/x
Set-Cookie: pwn=1
```

Hacía falta conocer la clave, así que el riesgo era bajo. Pero se arregla en tres líneas: la ruta sale de `$request_uri`, que llega **sin descodificar**, y solo se aceptan caracteres normales. Cualquier otra cosa lleva a `/navidad`:

```nginx
map $request_uri $navidad_ruta {
    default /navidad;
    "~^(?<ruta>/navidad(/[A-Za-z0-9/._-]*)?)(\?|$)" $ruta;
}
```

La misma prueba de antes ahora devuelve `Location: /navidad` y ninguna cabecera de más. Los enlaces normales siguen igual: `/navidad/dia/3?clave=...` lleva a `/navidad/dia/3`.

## HSTS: lo que creía que estaba puesto

El `nginx.conf` de mis webs tenía este comentario:

```nginx
# Cabeceras de seguridad (HSTS y TLS los gestiona Cloudflare en el edge)
```

Pero bastaba un `curl` para ver que ninguna de las dos webs enviaba `Strict-Transport-Security`. Cloudflare redirigía de `http://` a `https://`, pero no lo tenía activado.

Sin HSTS, la primera petición a `http://motobrief.es` sale **sin cifrar**. En una Wi-Fi pública, quien controle la red puede responder él a esa petición y mantenerte en una versión sin cifrar de la web. Con HSTS, el navegador recuerda durante un tiempo que la web solo funciona por HTTPS, cambia `http://` por `https://` antes de enviar nada y no deja saltarse un certificado falso.

Lo activé en Cloudflare para los dos dominios:

```
strict-transport-security: max-age=15552000
```

Son 180 días. Dejé apagados `includeSubDomains`, para que un subdominio nuevo no deje de funcionar por sorpresa, y el *preload*, la lista que viene de serie en los navegadores, porque salir de ella tarda meses.

## Secretos en los logs

Loki guarda los logs de los contenedores 30 días, y las copias de seguridad los guardan más. Al buscar `clave=` en los logs del portfolio salieron **350 líneas** con la clave familiar entera, en la URL de cada primera visita.

En motobrief pasaba lo mismo con los enlaces de invitación de los probadores, `/i/<código>`, que valen como una contraseña. Y además el código aparecía otra vez en el *referer* de la petición con la que se acepta la invitación.

El arreglo es un formato de log propio que oculta el secreto en la URL y en el referer:

```
"GET /navidad?clave=[oculta] HTTP/1.1" 302 138 "-"
"GET /navidad/dia/2 HTTP/1.1" 302 138 "https://guillermojaume.dev/navidad?clave=[oculta]"
"GET /i/[oculto] HTTP/1.1" 200 4955 "-"
```

Con un detalle: los paneles de Grafana leen esos logs con un patrón fijo. El formato nuevo es **idéntico** al de nginx salvo por el secreto, y después del cambio comprobé que el patrón del panel seguía entendiendo las líneas. En motobrief añadí además un test que falla si algún bloque `server` de nginx usa otro formato.

## Una CSP que no rompa los juegos

motobrief tiene una *Content Security Policy* estricta: el navegador solo ejecuta scripts y estilos de la propia web. Mi web personal no tenía ninguna.

No podía copiar la de motobrief: esta web tiene **48 scripts incrustados** en el HTML, los que genera Astro, y atributos `style=` en 45 páginas. Con `script-src 'self'` el calendario de Navidad dejaría de funcionar. Así que la CSP permite lo incrustado (`'unsafe-inline'`), pero todo lo demás solo puede venir de la propia web, salvo Google Fonts:

```
default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:;
object-src 'none'; base-uri 'self'; frame-ancestors 'none'; ...
```

No frena un script inyectado en la página, pero sí que cargue nada de fuera o que **envíe datos a otro sitio**, que es lo que suele buscar quien inyecta uno.

Para comprobar que no rompía nada, Chromium recorrió las 45 páginas de la web y los 25 días del calendario, empezando cada juego en dos niveles. **0 bloqueos y 0 errores de JavaScript.** Y como 0 también podía significar que la prueba no detectaba nada, al final hice que pidiera algo a otro dominio:

```
CONTROL -> Connecting to 'https://example.com/' violates the following Content
Security Policy directive: "connect-src 'self'". The action has been blocked.
```

El detector funcionaba.

## Dependabot y las imágenes base

Hasta ahora me enteraba de las vulnerabilidades de los paquetes de npm cuando alguien ejecutaba `npm audit`. Ahora los tres repositorios tienen **Dependabot**: cada lunes abre una PR con las actualizaciones pequeñas juntas y una por cada versión mayor, y avisa en cuanto se publica un fallo de seguridad. Nada se despliega solo.

Al mirar las imágenes de Docker apareció otro problema. `docker compose up -d --build` construye con la imagen base que ya hay en el servidor y **nunca descarga la nueva**. Yo sospechaba de la de nginx, pero esa era la última. Las atrasadas eran las de Node, que usan las APIs:

| | Antes | Después |
|---|---|---|
| Node | 24.22.3 | 24.24.0 |
| Alpine | 3.24.4 | 3.25.0 |

Ahora cada servicio que se construye aquí lleva esto en su `compose.yml`, y el comando de despliegue de siempre descarga la base nueva:

```yaml
build:
  context: ./src
  pull: true
```

## Astro 7 sin que se mueva un píxel

`npm audit` marcaba una vulnerabilidad **crítica** en Astro: un XSS en cómo pinta ciertos atributos. En una web estática como las mías, donde todo el contenido lo escribo yo, no se puede aprovechar. Pero la versión corregida es Astro 7, una versión mayor, con cambios que pueden romper cosas:

- **Un compilador nuevo**, más estricto con el HTML mal formado.
- **Vite 8**, que minimiza el CSS con otra herramienta.
- **`compressHTML` cambia de valor por defecto** y quita los espacios entre elementos seguidos: `<b>Sol</b> <i>12 cm</i>` se vería «Sol12 cm». Lo dejé con el valor de Astro 6:

```js
compressHTML: true,
```

Lo probé primero en una web pequeña que todavía no es pública y después en motobrief. El método:

1. **Las dos versiones a la vez**, la de producción y la nueva, en contenedores temporales con la misma API de prueba.
2. **Los mismos datos para las dos**: cada previsión se pide una vez y se sirve igual a ambas.
3. **La hora congelada**, para que «Consultada a las 07:45» salga igual en las dos.
4. **Capturas de cada página**, también la zona de probadores con sesión, en móvil y ordenador y en modo claro y oscuro, comparadas píxel a píxel.

El primer intento dio diferencias en 12 capturas y 136 errores de JavaScript. No era Astro: congelé la hora el 15 de diciembre y la previsión solo llegaba hasta el 13. Las dos versiones mostraban el mismo error, pero no exactamente igual. Con una fecha dentro de la previsión:

```
Capturas comparadas: 100; con diferencias: 0
Errores de JavaScript: 0
```

En motobrief, los avisos de `npm audit` pasaron de 6 (uno crítico y uno alto) a 4 moderados de una pieza que Astro usa al construir y que todavía no tiene versión corregida.

Esta web, la del blog, se queda en Astro 6 **hasta el 7 de enero**. El calendario de Navidad empieza pasado mañana y la familia va a jugar todos los días: no es momento de cambiar el motor.

## Una falsa alarma provocada por mí

Al terminar, llegaron a Discord tres alertas de «contenedor eliminado». Eran mis contenedores de prueba, que había borrado a propósito.

La alerta solo vigila contenedores de Docker Compose, porque los temporales desaparecen a propósito. Pero Compose marca con su etiqueta **también las imágenes que construye**, y un `docker run` de esas imágenes la hereda. Mis pruebas parecían contenedores de Compose.

El arreglo fue usar una etiqueta que Compose pone en el contenedor y nunca en la imagen, `com.docker.compose.container-number`. Lo comprobé con un contenedor de prueba: deja de contar como de Compose, y los 14 de verdad siguen igual.

## Lo que aprendí por el camino

- **Un comentario no es una comprobación.** «HSTS lo gestiona Cloudflare» llevaba dos semanas en el `nginx.conf` sin ser verdad. Un `curl` lo desmintió en un segundo.
- **Unir un contenedor a una red le da acceso a todo lo que hay en ella.** Si un servicio necesita hablar con otro, mejor una red solo para los dos.
- **En nginx, `$uri` está descodificada.** No va en una cabecera ni en una redirección: para eso está `$request_uri`.
- **Lo que viaja en la URL acaba en los logs.** Y de ahí en el sistema de logs y en las copias de seguridad. Los secretos, mejor en el cuerpo de la petición o en una cookie, y si no hay más remedio, ocultos al registrarlos.
- **Antes de fiarte de un «0 errores», haz que la prueba falle a propósito.** El control de la CSP y la fecha mal elegida me lo recordaron dos veces en el mismo día.
- **`--build` no actualiza la imagen base.** Hay que pedirlo (`pull: true`), o los parches no llegan nunca.
- **Las imágenes heredan etiquetas de quien las construye.** Si una alerta depende de una etiqueta, que sea una que solo pueda tener lo que quieres vigilar.

## Cómo queda

| | Antes | Después |
|---|---|---|
| Quién llega a Prometheus desde motobrief | La web, la API, los avisos y acierto | Solo acierto, por su propia red |
| Redirección del enlace familiar | Con la clave, se podían meter cabeceras | Solo rutas limpias |
| HSTS | No | 180 días en los dos dominios |
| Clave familiar e invitaciones en los logs | Enteras (350 líneas en 30 días) | `[oculta]` y `[oculto]` |
| CSP de esta web | Ninguna | Sí, con 0 bloqueos en 45 páginas y 25 juegos |
| Avisos de dependencias | Cuando me acordaba de `npm audit` | Dependabot, cada semana y al publicarse un fallo |
| Imágenes base | Las que hubiera en el servidor (Node 24.22.3) | Se descargan al construir (Node 24.24.0) |
| Astro en motobrief | 6.4.8, con un aviso crítico | 7.5, sin avisos críticos ni altos |
| Tests de motobrief | 118 | 119 (logs sin invitaciones) |

Lo siguiente, en enero: Astro 7 en esta web, cuando la familia termine el calendario.
