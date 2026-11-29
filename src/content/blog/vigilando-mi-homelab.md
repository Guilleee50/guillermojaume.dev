---
title: "Vigilando mi homelab: Tailscale, Prometheus, Loki y Grafana"
description: "Cómo monté una VPN para entrar al servidor desde fuera sin abrir puertos y una monitorización completa, con métricas, logs de seguridad y alertas a Discord, sin darle root a nada."
date: 2026-11-29T00:30:00Z
image: ../../assets/blog/vigilando-mi-homelab.png
imageAlt: "Terminal del servidor mostrando un login SSH por Tailscale avisado en Discord, Alloy con puntuación de seguridad 1.7, el proxy de Docker bloqueando la descarga del token con un 403 y la alerta de prueba enviada"
tags: [homelab, seguridad, linux, docker, debian]
lang: es
draft: false
---

Con el servidor [asegurado](/blog/asegurando-mi-homelab), [esta web de vuelta en casa](/blog/mi-web-de-vuelta-en-casa) y [motobrief.es](/blog/motobrief-llueve-para-ir-en-moto) en marcha, antes de seguir subiendo cosas quise resolver dos carencias:

1. **Solo podía entrar al servidor desde casa.** SSH solo está abierto a mi red local, y quería poder conectarme desde fuera sin exponerlo a Internet.
2. **No sabía qué pasaba dentro.** Si se llenaba el disco, se caía un contenedor o alguien intentaba entrar por SSH, me enteraría tarde o nunca.

Igual que en los posts anteriores, lo hice con Claude Code como copiloto y las mismas reglas: primero explicar, luego cambiar, sudo solo lo ejecuto yo, y un commit por cada cosa que funciona. Para la monitorización le pedí una cosa concreta: que eligiera **la opción más completa**, porque la seguridad es lo que más me importa y no me importaba dedicarle más tiempo.

## Tailscale: entrar sin abrir puertos

La alternativa clásica es WireGuard montado a mano. Pero exige abrir un puerto UDP en el router y en el firewall, tener IP pública (muchos proveedores usan CGNAT) y un DNS dinámico. [Tailscale](https://tailscale.com) usa WireGuard por debajo, pero es el servidor quien inicia la conexión, así que **no hay que abrir nada**.

Lo instalé en el host (no en Docker, para poder entrar al sistema y no solo a un contenedor) desde su repositorio oficial, y lo añadí a las actualizaciones automáticas junto a Debian y Docker.

Dos sorpresas nada más instalarlo:

- **Se quedó con el DNS del servidor.** `tailscale up` reescribe `/etc/resolv.conf` para usar su resolver (`100.100.100.100`). Funcionaba, pero si `tailscaled` fallaba, el servidor entero se quedaba sin DNS, incluida la consulta de motobrief a Open-Meteo. El servidor no necesita resolver nombres de mi red Tailscale, así que lo desactivé con `tailscale set --accept-dns=false`.
- **Había un iPhone antiguo en mi red.** Sin conexión desde hacía 207 días, pero con acceso. Un dispositivo olvidado en una VPN es una puerta abierta, así que lo borré.

## La monitorización: métricas y también logs

Para un servidor como el mío hay opciones más ligeras, como Beszel o Netdata. Elegí el stack de Grafana porque, además de métricas, recoge **logs**, y para la seguridad los logs importan tanto como las métricas: quién ha entrado por SSH, qué se ha ejecutado con sudo o qué ha bloqueado el firewall.

```
HOST (systemd)                                    DOCKER (sin puertos fuera de 127.0.0.1)
Grafana Alloy (usuario sin root) ──métricas──►  Prometheus (90 días)
  · CPU, RAM, disco, temperaturas  ──logs─────►  Loki (30 días)
  · journal: SSH, sudo, ufw...                    Alertmanager ──► Discord / Healthchecks.io
  · fail2ban y logs de contenedores               Blackbox ──► sondas a las webs
              ▲                                    Grafana ◄── Tailscale (HTTPS)
              └── API de Docker de solo lectura ── socket-proxy
```

Todo en contenedores con el mismo endurecimiento que las webs: sistema de archivos de solo lectura, sin capabilities, `no-new-privileges`, sin root y con límite de memoria. Ninguno está en la red del túnel de Cloudflare, así que no hay forma de publicarlos por error.

## Primero, sacar el token del entorno

Para ver los contenedores, el agente necesita la API de Docker. El problema es que la información de un contenedor incluye **sus variables de entorno**, y el token de Cloudflare Tunnel estaba ahí, en un `.env`. Cualquier cosa que pudiera consultar la API podía leerlo.

`cloudflared` permite leer el token de un archivo con `TUNNEL_TOKEN_FILE`, así que lo moví a un *secret* de Compose con permisos `400`. El token ya no aparece en `docker inspect`, para nada ni para nadie.

## Un proxy de Docker que no deja sacar archivos

Darle el socket de Docker a un servicio equivale a darle root. La solución habitual es [docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy), un haproxy que solo deja pasar ciertas peticiones. Lo configuras con variables como `CONTAINERS=1` y listo.

Al revisar su plantilla vi que `CONTAINERS=1` permite **cualquier GET** bajo `/containers/`. Eso incluye `/containers/<id>/archive`, que sirve para **descargar archivos de dentro de un contenedor**. Con eso se podía leer el token de `cloudflared` desde `/run/secrets`. Haber movido el token no bastaba.

Así que monté mi propia plantilla encima de la original, con una lista blanca estricta:

```
acl ro_api path,url_dec -m reg -i ^(/v[0-9.]+)?/(_ping|version|info|events|networks|containers/json|containers/[a-z0-9][a-z0-9_.-]*/(json|logs|stats))$

http-request deny unless METH_GET
http-request deny unless ro_api
```

Y la probé: pasan las siete peticiones que necesita el agente y las otras quince devuelven 403. Entre ellas están leer el token con `archive`, `export`, rutas con `..` codificado, imágenes, volúmenes y cualquier POST, PUT o DELETE.

## Alloy en el host, sin root

El agente que recoge todo es [Grafana Alloy](https://grafana.com/docs/alloy/). Meterlo en Docker obligaba a montar `/`, `/sys` y usar `pid: host`, que es justo lo que mis reglas prohíben. Así que lo instalé como servicio del sistema, con su propio usuario. Solo pertenece a los grupos `systemd-journal` y `adm`, para leer logs: ni root ni el grupo `docker`.

Además, del repositorio de Grafana solo se puede instalar `alloy`. Lo hice con una preferencia de apt:

```
Package: *
Pin: origin apt.grafana.com
Pin-Priority: -1

Package: alloy
Pin: origin apt.grafana.com
Pin-Priority: 500
```

Si alguien comprometiera ese repositorio, no podría colarme otros paquetes.

Y lo encerré con el sandbox de systemd: sin capabilities, el sistema de archivos en solo lectura salvo su directorio de datos, sin acceso a `/home` ni a dispositivos y con un filtro de llamadas al sistema. `systemd-analyze security` le da un **1.7 sobre 10**, cuando `ssh` y `tailscaled` están en 9.6.

El sandbox tuvo su precio. Alloy empezó a reiniciarse cada 30 segundos, matado con `SIGSYS`. Para averiguar qué colector era, lo ejecuté sin sandbox y comparé: el culpable era `timex`, que lee el estado del NTP con la llamada `adjtimex()`. Esa llamada está fuera del grupo `@system-service` y `ProtectClock=yes` la bloquea a propósito. Añadí `SystemCallErrorNumber=EPERM`, para que una llamada prohibida devuelva un error en vez de matar el proceso, y desactivé ese colector. La sincronización de la hora la vigilo por el estado de `systemd-timesyncd`.

## Contenedores sin nombre

Para las métricas de cada contenedor, Alloy trae cAdvisor. Funcionó a medias: solo me daba el total del sistema, sin contenedores. El log lo explicaba:

```
Registration of the docker container factory failed: unable to create containerd client:
dial unix /run/containerd/containerd.sock: connect: permission denied
```

Docker 29 usa el almacén de imágenes de containerd, y para poner nombre a los contenedores cAdvisor necesita **su socket, que también equivale a root**. No se lo iba a dar.

En modo *raw*, cAdvisor lee los cgroups directamente y sí da CPU, memoria y disco de cada contenedor, pero identificados solo por un ID. Así que escribí un mini-exportador: un script de Python de unas 80 líneas que cada 30 segundos pregunta al proxy qué contenedores hay. Con eso escribe un archivo de métricas que Alloy recoge:

```
docker_container_info{id="/system.slice/docker-30488e....scope",name="motobrief",...} 1
docker_container_state{name="motobrief",state="running"} 1
docker_container_restarts{name="motobrief"} 0
```

Con una unión en PromQL, cada métrica recupera su nombre:

```promql
container_memory_working_set_bytes * on (id) group_left (name) docker_container_info
```

Al final salió mejor que la opción estándar: cAdvisor nunca ve los contenedores **parados**, y este script sí. Esa es justo la alerta que más me interesa.

## Alertas que llegan a Discord

Las reglas de alerta están en dos sitios:

- **Prometheus** (30 reglas) vigila las métricas: disco al 80 % o a punto de llenarse, RAM, temperaturas de CPU y del NVMe, servicios caídos, contenedores parados o en bucle de reinicios, webs caídas o lentas, redirecciones `www` rotas, certificados a punto de caducar y la propia monitorización.
- **Loki** (6 reglas) vigila los logs: **cada login por SSH** (usuario, IP de origen y método), ráfagas de intentos fallidos, baneos de fail2ban, sudo con contraseña incorrecta, errores de disco del kernel y fallos de las actualizaciones automáticas.

Avisar de cada login puede parecer exagerado, pero SSH solo es accesible desde mi red y desde Tailscale. Un login que no reconozco es exactamente lo que quiero saber al momento.

Para probar el patrón de los intentos fallidos generé uno de verdad, con un usuario inexistente desde el propio servidor, y comprobé que la expresión sacaba bien la IP. Los mensajes llegan en castellano y con la hora de Madrid.

## Quién vigila al vigilante

El servidor no puede avisar de su propia caída: si se va la luz, no hay nadie que mande el mensaje. La solución es un *dead man's switch*. Una alerta llamada `Watchdog` está **siempre activa**, y Alertmanager la reenvía cada pocos minutos a [Healthchecks.io](https://healthchecks.io). Si esos avisos dejan de llegar, porque el servidor se apaga, se queda sin Internet o se cae la monitorización, Healthchecks me escribe en Discord desde fuera.

## Grafana, solo por Tailscale

Grafana escucha en `127.0.0.1` y la publico con `tailscale serve`, que la sirve por HTTPS **solo dentro de mi red Tailscale**, con un certificado de Let's Encrypt que Tailscale renueva solo. Un detalle: ese certificado queda en los registros públicos de Certificate Transparency, así que el nombre del servidor en Tailscale es público. Nadie puede conectarse desde fuera, pero conviene saberlo.

Monté cinco paneles: un resumen como página de inicio, el host completo (el [Node Exporter Full](https://grafana.com/grafana/dashboards/1860) de la comunidad), contenedores, webs y seguridad. Los cuatro propios los genera un script de Python, y su opción `--comprobar` ejecuta cada consulta contra Prometheus y Loki antes de darlos por buenos. Encontró dos consultas mías mal escritas, que en Grafana solo habrían salido como un panel vacío.

El panel de las webs ya me ha enseñado algo: bots que piden `/wp-admin/install.php` a una web que no tiene nada de WordPress. Es ruido de fondo de Internet, pero ahora lo veo.

## El firewall que no filtraba

Para dejar pasar SSH por la VPN, al principio añadí una regla en ufw para la interfaz `tailscale0`. Al publicar Grafana me extrañó que el puerto 443 funcionara sin ninguna regla, y miré las de iptables:

```
-P INPUT DROP
-A INPUT -j ts-input
-A INPUT -j ufw-before-logging-input
...
-A ts-input -i tailscale0 -j ACCEPT
```

Tailscale inserta su cadena **antes** que ufw y acepta todo lo que entra por la VPN. Es lo mismo que me pasó con Docker en el [primer post](/blog/asegurando-mi-homelab): otra herramienta que se salta ufw sin avisar.

El filtro real del tráfico de la VPN es la **política de acceso de Tailscale**. La dejé en lo mínimo: mis dispositivos solo pueden llegar al servidor por SSH y a Grafana.

```json
"acls": [
  {"action": "accept", "src": ["autogroup:member"], "dst": ["homeserver:22,443"]},
],
```

## Lo que aprendí por el camino

- **Un contador de notificaciones no es un contador de éxitos.** Tras la primera alerta de prueba, Claude me dijo que Discord la había aceptado porque `alertmanager_notifications_total` había subido. Pero ese contador cuenta **intentos**. Cuando le dije que no me había llegado nada, el log decía otra cosa. Los fallos van en `alertmanager_notifications_failed_total` y en el log, y desde entonces se comprueba ahí antes de dar nada por enviado.
- **El webhook de Discord me costó cuatro intentos.** Primero tenía un carácter de control pegado del portapapeles. Al limpiarlo con `mv`, el contenedor siguió viendo el archivo viejo, porque Docker monta los *secrets* por inodo y no por nombre. Después, el token no era válido. Y por último faltaba un `chmod`. Ahora el README dice cómo cambiarlo: escribir sobre el mismo archivo y comprobarlo con `curl` antes de nada.
- **`amtool` sin `--start` programa la alerta en el futuro.** Con solo `--end`, la alerta de prueba "empezaba" a la vez que terminaba, dos minutos más tarde, y Alertmanager no la enviaba.
- **La alerta de fallos de envío funcionó.** Mientras peleaba con el webhook saltó `NotificacionesFallando`. Llegó a Discord en cuanto el webhook estuvo bien, que es justo lo que tiene que hacer.
- **El ruler de Loki lee cualquier archivo de su carpeta.** Un `.gitkeep` vacío para que git guardara el directorio acabó en un error de "regla mal formada". Lo sustituí por un archivo de reglas vacío.
- **Prometheus tiene opiniones sobre los nombres.** `promtool check metrics` rechazó `docker_container_restart_count`: el sufijo `_count` está reservado para histogramas y resúmenes.
- **Revisar las webs desde fuera destapa cosas.** Al comprobar las redirecciones vi que `www.guillermojaume.dev` respondía 200 en vez de redirigir al dominio principal. Faltaba el bloque de `www` en nginx que sí tenía motobrief. Ya está arreglado, y ahora una sonda comprueba las dos redirecciones cada 5 minutos.

## Cómo queda

| Área | Antes | Después |
|---|---|---|
| Acceso desde fuera | Imposible | Tailscale, sin puertos abiertos, con política de acceso mínima |
| Token de Cloudflare | En una variable de entorno | En un archivo, invisible para `docker inspect` y para el proxy |
| Métricas | Ninguna | Host, contenedores (incluidos parados), servicios y webs, 90 días |
| Logs | Repartidos y sin mirar | SSH, sudo, ufw, fail2ban, actualizaciones y contenedores en Loki, 30 días |
| Alertas | Ninguna | 36 reglas a Discord, y Healthchecks.io si el servidor desaparece |
| Paneles | Ninguno | Cinco paneles de Grafana, solo accesibles por la VPN |

Lo que no he conseguido es leer la salud SMART del NVMe, porque necesita root. De momento vigilo su temperatura y los errores de disco que registra el kernel.

Ahora sí puedo seguir con lo que tenía a medias. Y si algo se rompe por el camino, me enteraré.
