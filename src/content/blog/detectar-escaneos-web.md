---
title: "26.000 peticiones buscando secretos en mis webs, y una sola alerta que importa"
description: "Un caso de detección en mi homelab, del log a la alerta: quién busca contraseñas en mis webs, por qué no quiero que me avisen de cada escaneo y qué encontré al mirar las 86 peticiones que recibieron un 200."
date: 2026-12-22T18:00:00Z
image: ../../assets/blog/detectar-escaneos-web.png
imageAlt: "Terminal con los resultados: 25.999 peticiones de escáner, unos 10 avisos al día con la regla ingenua, 86 respuestas 200 en /beta y la regla nueva avisando a los 26 segundos"
tags: [homelab, seguridad, docker]
lang: es
draft: false
---

En el [post anterior](/blog/secure-the-box) ataqué mi propio proyecto. Esta vez me pongo al otro lado: **qué hacen los demás con mis webs**, y si me enteraría de algo importante.

Desde que monté la [monitorización](/blog/vigilando-mi-homelab), cada login por SSH me llega a Discord. Es la alerta que más me gustaba. Pero al revisar 29 días de logs con Claude Code vi que estaba vigilando la puerta equivocada:

| | En 29 días |
|---|---|
| Intentos fallidos de SSH | 6, todos desde mis propias redes |
| Peticiones a mis webs buscando archivos sensibles | **25.999**, desde unas 480 IP |

Tiene sentido. SSH no está expuesto a Internet y las webs sí. Y sobre las webs no tenía **ninguna alerta de seguridad**.

## Qué buscan

Casi nadie ataca mis webs en concreto. Son programas que recorren Internet probando una lista de rutas, por si alguien se dejó algo publicado. En MITRE ATT&CK es la técnica [T1595.003, *Wordlist Scanning*](https://attack.mitre.org/techniques/T1595/003/).

En los logs de nginx, que ya llegaban a Loki, probaron 2.494 rutas distintas:

| Qué buscan | Peticiones |
|---|---|
| `.env` y sus variantes (`.env.bak`, `.env.old`, `/api/.env`...) | 10.430 |
| Archivos PHP (`phpinfo.php`, `info.php`...) | 6.435 |
| WordPress (`/wp-login.php`, `/xmlrpc.php`...) | 3.223 |
| Credenciales (AWS, SSH, npm, Docker...) | 2.360 |
| Repositorios `.git` | 1.000 |
| Otros | 2.551 |

Mis webs no usan PHP ni WordPress, así que todo eso acaba en un 404. Uno de los escáneres hizo 274 peticiones en 47 segundos. Y el 86 % decía ser un navegador normal, así que filtrar por el nombre del programa no sirve de mucho.

## La alerta que no quería

Lo primero que se le ocurre a uno es avisar cuando una IP pida varias rutas sospechosas. Antes de escribirla, la simulé con los 29 días de historial:

| Umbral (por IP, en 10 minutos) | Avisos al día |
|---|---|
| 1 petición | 34 |
| 3 peticiones | 10 |
| 10 peticiones | 7 |
| 100 peticiones | 2 |

Ninguno me sirve. Aunque suba el umbral a 100, serían dos avisos al día **sobre los que no puedo hacer nada**. Bloquear la IP no aporta mucho: mañana será otra. En dos semanas dejaría de leerlos, y el día que llegara uno importante estaría entre el ruido. En un SOC eso tiene nombre: fatiga de alertas.

Así que cambié la pregunta. No es «¿me están escaneando?», porque la respuesta es siempre sí. Es **«¿ha encontrado algo alguno?»**. Y eso también está en el log: es el código de respuesta.

```
"GET /.env HTTP/1.1" 404   →  no hay nada, siguiente
"GET /.env HTTP/1.1" 200   →  quiero saberlo ya
```

## 86 respuestas que no me gustaron

Esperaba cero resultados. Salieron 86 en diademoto:

```
"GET /beta/.env HTTP/1.1"          200
"GET /beta/config.json HTTP/1.1"   200
"GET /beta/phpinfo.php HTTP/1.1"   200
```

Un `200` a un `.env` puede ser una filtración de claves, así que toca investigarlo como si lo fuera:

1. **¿Qué recibieron?** Pedí la misma ruta desde fuera. Era una página web, «Solo con invitación», y no un archivo de configuración.
2. **¿Es siempre lo mismo?** Pedí `/beta/esto-no-existe`, una ruta inventada. La respuesta era **idéntica**, con el mismo hash SHA-256.
3. **¿Hay algo que filtrar?** Busqué archivos así dentro del contenedor. Ninguno.
4. **¿Consiguieron algo más?** Revisé el resto de peticiones de esas IP: páginas públicas y rechazos.

**Falsa alarma**, pero con una causa. `/beta` es la zona de probadores de [diademoto](https://diademoto.com). Sin invitación, nginx enseñaba el aviso con un código `200`, para cualquier cosa que empezara por `/beta`. Para una persona no cambia nada. Para un escáner, y para mi alerta, significaba «sí, ese archivo existe».

El culpable era un signo igual:

```nginx
error_page 401 = @solo_invitados;   # enseña la página y pierde el 401
error_page 401   @solo_invitados;   # enseña la misma página, con su 401
```

Podía añadir una excepción a la alerta. Preferí arreglar la web: una excepción en `/beta` es un punto ciego justo donde guardo lo que no es público.

## La regla

Con eso, la regla de Loki queda así (con la lista de rutas recortada):

```yaml
- alert: RutaSensibleServida
  expr: |
    sum by (container) (
      count_over_time({job="docker"}
        |~ `"(GET|HEAD|POST) /([^\s?]*/)?(\.(env|git|aws|ssh)|wp-login|phpinfo|...)\S* HTTP/[0-9.]+" 20[06] `
        [5m])
    ) > 0
  labels:
    severity: critical
```

Tiene dos detalles que salieron de probarla con datos reales:

- **Solo mira la ruta, no los parámetros.** Alguien pidió `/?file=../../../../var/www/html/.env` y recibió un `200`. Pero era la portada: una web estática ignora los parámetros. El `[^\s?]` corta en la interrogación.
- **El aviso no dice qué ruta se pidió.** La ruta la escribe el atacante. Si la copio en el mensaje, le estoy dejando escribir en mi Discord. Solo dice qué contenedor respondió y cuántas veces; el resto lo miro yo en Grafana.

## Probarla de verdad

Una alerta que nunca ha saltado es una suposición. Levanté un contenedor señuelo, sin red, con un `.env` falso dentro, y le hice tres peticiones:

```
GET /.git/config      404   no cuenta
GET /?file=../.env    200   no cuenta
GET /.env             200   cuenta
```

La regla contó una, la buena, y saltó a los **26 segundos**. Comprobé además que Alertmanager la había enviado y que el contador de fallos seguía a cero, porque eso ya me engañó una vez.

## Si algún día salta

Lo dejo escrito ahora, que es cuando se piensa bien:

1. **Confirmar** desde fuera qué devuelve esa ruta.
2. **Contener**: si es real, retirar el archivo y desplegar.
3. **Cambiar las claves** que tuviera, todas. Si se sirvió una vez, hay que darlas por robadas.
4. **Medir el alcance**: quién lo pidió, cuándo y desde cuándo estaba publicado.
5. **Arreglar la causa**, para que ese archivo no vuelva a acabar en la imagen.

## Lo que no ve

- **Rutas que no estén en la lista.** Un volcado llamado `clientes-2026.zip` no la haría saltar.
- **Lo que Cloudflare sirva desde su caché**, porque esa petición no llega a mi servidor. La primera sí llega.
- **Ataques que no buscan archivos**, como los que van contra las API. Para eso están sus propios límites.

## Lo que aprendí por el camino

- **Vigila lo que está expuesto.** Tenía la mejor alerta en la puerta que nadie puede tocar.
- **Una alerta tiene que pedir una acción.** Si al recibirla no voy a hacer nada, es una estadística.
- **Simular con el historial antes de activar.** En un minuto supe cuántos avisos daría cada umbral, sin sufrirlos.
- **Los códigos HTTP son datos de seguridad.** Un `200` que debería ser un `401` no rompe la web, pero deja ciego a quien la vigila.
- **Un falso positivo se investiga hasta el final.** El de `/beta` tenía un arreglo de un solo carácter.
- **El log lo escribe en parte el atacante.** Hay que tratarlo como entrada no fiable también en las alertas.

## Cómo queda

| | Antes | Ahora |
|---|---|---|
| Alertas de seguridad sobre las webs | Ninguna | 1, solo si se sirve algo sensible |
| Avisos con el historial de 29 días | — | 18 por culpa de `/beta`; con el arreglo, 0 |
| Tiempo hasta detectarlo | Nunca | 26 s en la prueba |
| `/beta` sin invitación | `200` a cualquier ruta | `401`, con la misma página |
| Escaneos | Sin mirar | Medidos, sin avisos |

Lo siguiente: Astro 7 en esta web, en enero, cuando la familia termine el calendario.
