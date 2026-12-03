---
title: "Una copia fuera de casa: Backblaze B2 y una clave que no puede borrar"
description: "Cómo añadí a mis copias de seguridad una segunda copia cifrada en Backblaze B2, sin que el servicio que la sube pueda leer mis datos, y por qué tuve que crear una clave sin permiso de borrado."
date: 2026-12-03T01:15:00Z
image: ../../assets/blog/copia-fuera-de-casa-backblaze-b2.png
imageAlt: "Terminal del servidor mostrando la copia de restic subida a Backblaze B2, la comprobación sin errores y la clave nueva a la que B2 rechaza borrar un archivo para siempre"
tags: [homelab, seguridad, linux, debian]
lang: es
draft: false
---

En el [post anterior](/blog/copias-de-seguridad-homelab) monté una copia diaria cifrada con restic en un pendrive, con alertas y una restauración de prueba. Pero quedaba un hueco: el pendrive está enchufado al servidor. Un incendio, un robo o un pico de tensión se llevarían los dos a la vez.

La regla clásica de las copias es la **3-2-1**: tres copias de los datos, en dos soportes distintos y **una fuera de casa**. Me faltaba la última.

Como siempre, con Claude Code de copiloto y las mismas reglas: primero explicar, luego cambiar, sudo solo lo ejecuto yo y un commit por cada cosa que funciona.

## Por qué Backblaze B2

Mis copias ocupan **105 MB** comprimidas. [Backblaze B2](https://www.backblaze.com/cloud-storage) da **10 GB gratis**, tiene una región en Europa (Ámsterdam) y habla el mismo protocolo que Amazon S3, que restic entiende sin nada extra.

Y como restic cifra todo antes de que salga del servidor, Backblaze guarda datos que no puede leer. Elegir proveedor deja de ser una cuestión de confianza en lo que hacen con mis datos y pasa a ser solo de disponibilidad.

## Tropiezos con el panel

Montarlo me costó más clics de los que esperaba:

- **Tenía cuenta, pero no B2.** Mi cuenta de Backblaze era de su otro producto, Computer Backup, y el menú solo mostraba eso. B2 se activa aparte, en *My Settings → Enabled Products*.
- **La región es de la cuenta, no del bucket.** Se elige al registrarte y no se puede cambiar. Por suerte la mía ya estaba en `eu-central-003`.
- **Creé sin querer una Master Key.** Es la clave con acceso a toda la cuenta, y el botón está justo encima del de las claves normales. No se puede borrar: solo se puede generar otra, que invalida la anterior. Como no la había guardado en ningún sitio, no pasaba nada.

## Guardar la clave sin que pase por ningún sitio

La clave de B2 tiene que llegar al servidor sin quedar en el historial de la terminal, ni en el chat con Claude, ni en la pantalla. La solución es que el propio comando la pida con `read -s`, que no muestra lo que escribes:

```bash
sudo bash -c 'umask 077; read -r -p "keyID: " id; read -r -s -p "applicationKey: " k; echo;
  printf "AWS_ACCESS_KEY_ID=%s\nAWS_SECRET_ACCESS_KEY=%s\n" "$id" "$k" > /etc/restic/b2.env'
```

El archivo queda con permisos `600` y de root. El repositorio de B2 tiene además **su propia contraseña**, distinta de la del pendrive, guardada también fuera del servidor.

## "Access Denied", sin mirar la clave

El primer `restic init` falló:

```
Fatal: create key in repository at s3:https://s3.eu-central-003.backblazeb2.com/... failed: Stat: Access Denied.
```

"Access Denied", y no "clave inválida", significaba que B2 reconocía la clave pero no le daba permiso. Para averiguar qué pasaba había que mirar la clave, y la clave es justo lo que nadie debía ver. Así que miramos **su forma** en lugar de su contenido:

```
$ sudo awk -F= '{print $1, "longitud:", length($2)}' /etc/restic/b2.env
AWS_ACCESS_KEY_ID longitud: 25
AWS_SECRET_ACCESS_KEY longitud: 34
```

Las claves de B2 tienen 31 caracteres. Sobraban 3: algo se había colado al pegarla. La volví a guardar, salió 31, y el repositorio se creó a la primera.

## Copiar la copia, no los datos

La forma obvia sería ejecutar otro `restic backup` contra B2. Pero eso obliga a que el servicio que sube a Internet pueda leer todo el servidor: `/home`, los secretos y los volúmenes de Docker. Justo el servicio con red sería el que más ve.

Lo hice al revés, con `restic copy`, que copia las instantáneas **del repositorio del pendrive** al de B2:

```bash
restic copy --from-repo /mnt/backup/restic --from-password-file /etc/restic/password --tag diaria
```

Así quedan dos servicios con papeles separados:

| | Copia local | Copia a B2 |
|---|---|---|
| Lee | `/etc`, `/home`, volúmenes de Docker | Solo el pendrive |
| Red | Ninguna (`PrivateNetwork=yes`) | Sí, para subir |
| `/home` | Solo lectura | No existe para él (`ProtectHome=yes`) |
| Capacidades de root | Leer cualquier archivo y escribir métricas | Solo escribir métricas |

La copia a B2 no necesita temporizador propio. La copia local la lanza al terminar bien, con una línea en su unidad de systemd:

```ini
OnSuccess=homelab-backup-offsite.service
```

La primera subida tardó **13 segundos**. Después, `restic check` descarga un 5 % de los datos para comprobar que se pueden leer: unos pocos MB al día, que en B2 son gratis.

```
snapshot 7f89649e saved
...
read 5.0% of data packs
no errors were found
```

Y tres alertas más a Discord, como las del pendrive: si la subida falla, si la última correcta tiene más de 26 horas o si dejan de llegar sus métricas.

## La clave que podía borrarlo todo

Al crear el bucket activé una regla para que los archivos borrados se guarden **30 días** antes de eliminarse de verdad. La idea era que, si alguien entraba en el servidor y borraba las copias de B2, tuviera un mes para recuperarlas.

Pero al repasar la documentación de Backblaze vimos que hay dos formas de "borrar":

| Operación | Qué hace | Permiso que necesita |
|---|---|---|
| Ocultar (`b2_hide_file`, o `DeleteObject` sin versión en S3) | El archivo deja de verse, pero la regla de 30 días lo conserva | `writeFiles` |
| Borrar una versión (`b2_delete_file_version`) | Lo elimina para siempre, también lo ya oculto | `deleteFiles` |

restic, cuando borra copias antiguas o sus archivos de bloqueo, solo **oculta**. Pero si la clave del servidor tiene `deleteFiles`, un atacante con esa clave puede saltarse la regla de los 30 días.

Mi clave era de tipo "Read and Write", la que ofrece la web, y la documentación no dice qué permisos incluye. No llegué a comprobar si tenía `deleteFiles` antes de borrarla, así que no puedo asegurar que fuera vulnerable. Lo que sí podía hacer era sustituirla por una clave cuyos permisos **conozco exactamente**.

La web no permite elegir permisos sueltos, así que Claude escribió un script en Python que crea la clave por la API. Usa la Master Key una sola vez, sin mostrarla, y guarda la clave nueva en el servidor sin que pase por la pantalla. Después la prueba con un archivo de prueba:

```
Clave creada: homeserver-restic-sin-borrado, permisos: listBuckets, listFiles, readFiles, writeFiles
Guardada en /etc/restic/b2.env
Prueba: archivo prueba-borrado/prueba.txt subido
Prueba: borrar para siempre → rechazado (401 unauthorized). Bien
Prueba: ocultar (lo que hace restic al borrar) → permitido. Bien
```

Para cerrar, volví a generar la Master Key, que invalida la que había usado.

### Un "Access Denied" que no era de permisos

Hubo un tropiezo más. Al limpiar las claves en la web, borré la vieja **y también la nueva**, que tenían nombres casi iguales. La siguiente subida falló con el mismo error que al principio:

```
Fatal: unable to open config file: Stat: Access Denied.
```

Sospechamos que le faltaba algún permiso relacionado con el cifrado del bucket, pero la documentación no aclaraba nada. Antes de crear claves a ciegas, Claude escribió un diagnóstico que hacía a mano las mismas peticiones S3 que restic y mostraba la respuesta completa de B2:

```
- HEAD restic/config (lo que falla en restic): 403
- GET restic/config: 403 <Code>InvalidAccessKeyId</Code> <Message>The key '…' is not valid</Message>
```

La clave **no existía**. restic comprueba el repositorio con una petición `HEAD`, y las respuestas `HEAD` no llevan cuerpo, así que el motivo real del error se perdía y solo quedaba un "Access Denied" genérico. Con un `GET` al mismo archivo, B2 sí lo explicaba.

Creé la clave otra vez con el mismo script y la subida funcionó. `restic check` creó y quitó su bloqueo exclusivo sin permiso de borrado, lo que confirma que a restic le basta con ocultar:

```
create exclusive lock for repository
...
read 5.0% of data packs
no errors were found
```

## Lo que aprendí por el camino

- **Revisa los permisos de una clave antes de dar algo por protegido.** La regla de 30 días parecía suficiente, hasta que miramos qué podía hacer la clave que la usa.
- **Un secreto se puede diagnosticar sin verlo.** La longitud, el prefijo o si hay un retorno de carro dicen mucho sin revelar nada.
- **Un "Access Denied" de una petición `HEAD` no dice nada.** No lleva cuerpo, así que no explica el motivo. Repetir la petición como `GET` mostró que la clave ni siquiera existía.
- **Antes de borrar algo en un panel, lee el nombre dos veces.** Sobre todo si hay dos elementos con nombres casi iguales.
- **El servicio con red debería ser el que menos ve.** Con `restic copy`, el que habla con Internet no puede leer los datos originales.
- **Una página comercial no es la de entrar.** El formulario "Start building" de Backblaze crea una cuenta nueva aunque ya tengas una. Para entrar hay que usar *Sign In*.

## Cómo queda

| | Antes | Después |
|---|---|---|
| Copias | 1, en un pendrive junto al servidor | 2: pendrive y Backblaze B2 en Ámsterdam |
| Si se quema la casa | Se pierde todo | Queda la copia de B2, cifrada |
| Quién sube a Internet | — | Un servicio que solo lee el pendrive |
| Si alguien entra en el servidor | Podría borrar las copias | Solo puede ocultarlas, y B2 las guarda 30 días |
| Alertas | Copia local | Copia local y copia externa |
| Coste | 0 € | 0 € (105 MB de 10 GB gratis) |

Con esto, la regla 3-2-1 está completa: los datos originales en el NVMe, una copia en el pendrive y otra fuera de casa.
