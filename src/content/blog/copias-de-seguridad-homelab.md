---
title: "Copias de seguridad de mi homelab: restic, un pendrive y una restauración de prueba"
description: "Cómo pasé de no tener ninguna copia a una copia diaria cifrada con restic, con alertas si falla y probada restaurándola, empezando por comprobar que el pendrive no era falso."
date: 2026-12-03T00:30:00Z
image: ../../assets/blog/copias-de-seguridad-homelab.png
imageAlt: "Terminal del servidor mostrando f3probe confirmando la capacidad real del pendrive, la primera copia de restic de 328 MB guardada en 105 MB, el servicio de copias con puntuación de seguridad 1.6 y la restauración de prueba verificada"
tags: [homelab, seguridad, linux, docker, debian]
lang: es
draft: false
---

Con el servidor [asegurado](/blog/asegurando-mi-homelab), las webs en marcha y la [monitorización](/blog/vigilando-mi-homelab) avisándome de todo, le pregunté a Claude Code qué más podía añadir al servidor para seguir aprendiendo. Esperaba una lista de servicios nuevos, y la hubo, pero lo primero que me señaló fue una carencia: **no tenía ninguna copia de seguridad**.

Si el NVMe fallaba, perdía el repositorio con toda la configuración del servidor, los secretos, 90 días de métricas y los logs de seguridad. Todo lo que he contado en los posts anteriores dependía de un único disco.

Las reglas, las de siempre: primero explicar, luego cambiar, sudo solo lo ejecuto yo y un commit por cada cosa que funciona.

## Qué hay que copiar (y qué no)

Antes de elegir dónde guardar las copias, medimos qué había que guardar:

| Qué | Tamaño |
|---|---|
| Repositorio `homelab` (configuración, compose, secretos) | Unos pocos MB |
| Métricas de Prometheus (90 días) | 258 MB |
| Grafana, Loki y Alertmanager | Unos 5 MB |

Menos de 1 GB. No hace falta copiar el código de las webs (está en GitHub), ni las imágenes de Docker (se reconstruyen), ni `node_modules`.

Lo que sí decidí es copiar **todos** los volúmenes de Docker y no solo los de ahora. Así, cualquier servicio que añada más adelante entra en la copia sin que tenga que acordarme.

## Un pendrive de 128 GB… ¿de verdad?

Con menos de 1 GB, un pendrive de 128 GB que tenía por casa sobraba. Al conectarlo, el sistema lo identificó así:

```
sda   125.5G disk usb   fafa
```

`fafa` como modelo es un nombre genérico, típico de los **pendrives falsificados**. Dicen tener 128 GB, pero en realidad tienen 8 o 16, y cuando se llenan sobrescriben los datos sin dar ningún error. Para unas copias de seguridad es lo peor que puede pasar: todo parece funcionar hasta el día que lo necesitas.

[f3probe](https://github.com/AltraMayor/f3) lo comprueba escribiendo y leyendo por todo el dispositivo:

```
$ sudo f3probe --destructive --time-ops /dev/disk/by-id/usb-fafa_fafa_...
Good news: The device `/dev/disk/by-id/usb-fafa_fafa_...' is the real thing

           *Usable* size: 125.55 GB (263290880 blocks)
          Announced size: 125.55 GB (263290880 blocks)
Probe time: 2'29"
```

Era de verdad. Lo formateé en ext4 y lo monté.

## Montarlo sin romper el arranque

El servidor se reinicia solo a las 04:00 cuando una actualización lo necesita. Si un día el pendrive no está conectado, el arranque no puede quedarse esperándolo. La unidad de montaje lo tiene en cuenta:

```ini
[Mount]
What=/dev/disk/by-uuid/...
Where=/mnt/backup
Type=ext4
Options=nofail,noatime,nodev,nosuid,noexec
```

- **Por UUID**, para que no importe si aparece como `sda` o `sdb`.
- **`nofail`**: si falta, el servidor arranca igual.
- **`noexec`, `nosuid` y `nodev`**: en el pendrive no se ejecuta nada, solo se guardan datos. Y con `noatime` no se escribe al leer, así que se desgasta menos.

## restic: cifrado, deduplicado y comprimido

Para hacer las copias usé [restic](https://restic.net). Frente a un `rsync` tiene varias ventajas:

- **Cifra siempre.** Si pierdo el pendrive, quien lo encuentre no puede leer nada. Eso me permite copiar también los secretos.
- **Deduplica.** Cada copia diaria solo añade lo que ha cambiado.
- **Guarda instantáneas.** Puedo volver a cómo estaba todo cualquier día de la última semana, cualquier semana del último mes o cualquier mes del último año.
- **Comprueba su propia integridad** con `restic check`.

La contraseña del repositorio la generé en el servidor con `openssl rand` y queda en un archivo que solo puede leer root. Claude no la ve. Pero hay un detalle importante: **la guardé también fuera del servidor**. Si el servidor muere y la contraseña solo estaba en él, la copia del pendrive no sirve de nada.

## Copiar bases de datos en uso

Copiar el archivo de una base de datos mientras alguien escribe en ella puede dar una copia rota. Grafana guarda usuarios, contraseñas y preferencias en un SQLite. En lugar de copiar el archivo, el script usa la API de backup de SQLite, que hace una copia coherente sin parar Grafana:

```python
origen = sqlite3.connect("file:" + sys.argv[1] + "?mode=ro", uri=True)
destino = sqlite3.connect(sys.argv[2])
with destino:
    origen.backup(destino)
```

Prometheus y Loki se copian en caliente. Están diseñados para sobrevivir a un corte de luz: al arrancar reproducen su WAL (el registro de escrituras pendientes), así que una copia restaurada pierde como mucho unos minutos. Y si algún día añado un servicio con PostgreSQL, el script lo avisa en un comentario: necesitará su propio volcado.

## Root, pero sin red

Los volúmenes de Docker solo los puede leer root, así que el servicio de copias tiene que ejecutarse como root. Igual que hice con Alloy, lo encerré con el sandbox de systemd:

```ini
CapabilityBoundingSet=CAP_DAC_READ_SEARCH CAP_DAC_OVERRIDE
ProtectSystem=strict
ReadWritePaths=/mnt/backup /var/lib/alloy/textfile
ProtectHome=read-only
PrivateNetwork=yes
```

- **Sin red.** La copia es local, así que no necesita conectarse a nada.
- **Todo el sistema en solo lectura**, salvo el pendrive y el directorio donde deja sus métricas.
- **Solo dos capacidades de root**: leer cualquier archivo y escribir en el directorio de métricas, que es de otro usuario.
- Además, prioridad mínima de CPU y de disco, para no molestar a las webs.

`systemd-analyze security` le da un **1.6 sobre 10**: un proceso de root más encerrado que el propio Alloy.

## Que me avise si deja de funcionar

El peor fallo de unas copias de seguridad es el silencioso: dejan de hacerse y no te enteras hasta que las necesitas. Al terminar, el script escribe sus métricas para Alloy:

```
homelab_backup_success 1
homelab_backup_last_success_timestamp_seconds 1796257403
homelab_backup_duration_seconds 22
homelab_backup_repo_size_bytes 109784989
```

Con ellas, cuatro alertas nuevas en Prometheus que llegan a Discord:

| Alerta | Cuándo salta |
|---|---|
| `CopiaSeguridadFallida` | La última copia ha fallado |
| `CopiaSeguridadAntigua` | La última copia correcta tiene más de 26 h |
| `CopiaSeguridadSinMetricas` | No hay métricas: no se puede saber si las copias funcionan |
| `PendriveCopiasDesconectado` | El pendrive lleva 15 min sin estar montado |

Las alertas que ya tenía cubren el resto: si el servicio falla, salta la de servicio de systemd caído, y si el pendrive se llena, la de disco casi lleno.

## La primera copia

La primera la lancé a mano, antes de activar el temporizador diario:

```
Files:        3913 new,     0 changed,     0 unmodified
Added to the repository: 326.189 MiB (104.473 MiB stored)
processed 3913 files, 327.704 MiB in 0:20
...
read 10.0% of data packs
no errors were found
```

**328 MB comprimidos en 105 MB, en 20 segundos.** A este ritmo, el pendrive aguanta muchísimos años. Cada noche a las 02:30, lejos del reinicio de las 04:00, se hace una copia nueva. Se conservan 7 diarias, 4 semanales y 12 mensuales, y se leen al azar un 10 % de los datos para detectar a tiempo si el pendrive empieza a fallar.

## Una copia que no se ha restaurado no es una copia

Hasta aquí todo decía que funcionaba, pero eso no demuestra que la copia sirva. Así que restauré una parte en una carpeta temporal y la comprobé:

```
$ sudo restic restore latest --target /var/tmp/prueba-restauracion \
    --include /home/guillermo/homelab --include /run/homelab-backup/grafana.db --verify
finished verifying 949 files

$ git log --oneline -1
a13f831 system: unidad de montaje del pendrive de copias de seguridad (/mnt/backup)

$ git status --short
?? system/backup/homelab-backup.service
?? system/backup/homelab-backup.sh
?? system/backup/homelab-backup.timer
```

Usé git como comprobación de integridad. Si `git status` en la copia restaurada no muestra archivos modificados, cada archivo coincide con lo que git tiene guardado. Los tres archivos sin seguimiento son correctos: cuando hice la copia todavía no les había hecho commit.

Con Grafana me llevé un susto. La base de datos pasaba `integrity_check`, pero mi consulta contaba **0 paneles**. Antes de dar la copia por mala, Claude miró la base de datos del Grafana en marcha: también tenía 0 en esa tabla. Grafana 13 ya no guarda los paneles en la tabla `dashboard` de siempre, sino en una nueva, `resource`. Contando ahí salían los 5 paneles, tanto en el original como en la copia.

## Lo que aprendí por el camino

- **Comprueba el pendrive antes de confiarle nada.** Un nombre de modelo genérico es motivo suficiente para pasar f3probe. Son dos minutos y medio.
- **Debian no trae `parted`.** Para crear la partición no hace falta instalarlo: `sfdisk` viene de serie.
- **Comprueba también la comprobación.** El "0 paneles" parecía una copia corrupta, y el fallo estaba en mi consulta. Comparar con el original antes de sacar conclusiones evitó perseguir un problema que no existía.
- **La contraseña es parte de la copia.** Una copia cifrada cuya contraseña solo está en el servidor que quieres proteger no protege nada.
- **Copiar un SQLite en caliente no es copiar el archivo.** La API de backup existe justamente para esto.

## Cómo queda

| | Antes | Después |
|---|---|---|
| Copias de seguridad | Ninguna | Diarias, cifradas, con 7 diarias, 4 semanales y 12 mensuales |
| Qué se copia | Nada | Configuración del sistema, repositorio con secretos y todos los volúmenes de Docker |
| Si falla | No me enteraría | Alerta en Discord si falla, si tiene más de 26 h o si falta el pendrive |
| ¿Funciona? | — | Restauración probada y verificada |

Queda un hueco. La regla clásica de las copias es la **3-2-1**: tres copias, en dos soportes distintos y **una fuera de casa**. El pendrive está al lado del servidor, así que un incendio, un robo o un pico de tensión se llevarían los dos. El siguiente paso es una segunda copia en [Backblaze B2](https://www.backblaze.com/cloud-storage): con 105 MB entra de sobra en sus 10 GB gratuitos.
