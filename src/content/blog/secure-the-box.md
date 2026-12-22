---
title: "Secure the Box: una plataforma para entrenar la defensa, y cómo me la salté"
description: "Mi proyecto final de ciberseguridad: máquinas vulnerables que hay que asegurar, FLAGS firmadas con HMAC y un ranking. Siete meses después la he atacado yo mismo, he encontrado siete fallos y he arreglado seis."
date: 2026-12-22T12:00:00Z
image: ../../assets/blog/secure-the-box.png
imageAlt: "Terminal con las pruebas: una FLAG con la firma falsa recibe 400, una FLAG fácil cobrada como difícil da 300 puntos, la API antigua da 300 puntos sin FLAG y cinco fallos de login bloquean a todos"
tags: [seguridad, docker]
lang: es
draft: false
---

> **Actualización:** los arreglos ya están [en el repositorio](https://github.com/Guilleee50/secure-the-box-web/pull/54), con un test por cada ataque. Por el camino apareció [un séptimo fallo](#7-el-que-apareció-al-arreglar-los-demás).

La mayoría de plataformas de retos de ciberseguridad enseñan a atacar: entras en una máquina y te llevas la bandera. **Secure the Box** va al revés. Te da una máquina mal configurada y la bandera es tuya cuando la has **asegurado**.

Fue mi proyecto final del Curso de Especialización en Ciberseguridad, hecho en equipo de dos. Yo hice [la web, la API y la base de datos](https://github.com/Guilleee50/secure-the-box-web); mi compañero, [la aplicación de escritorio y las máquinas](https://github.com/ikermoro28/secure-the-box).

Lo entregamos en mayo. Ahora, siete meses después, he vuelto a leer mi código con una pregunta distinta: ya no «¿funciona?», sino **«¿cómo haría trampas?»**. Este post cuenta las dos cosas.

## Cómo se juega

Hay 9 retos en tres niveles: un SSH que deja entrar a root sin contraseña, un ProFTPD con una vulnerabilidad conocida, una web PHP con inyección de comandos, un router Cisco simulado...

1. Eliges un reto y la aplicación levanta un contenedor Docker vulnerable **en tu ordenador**.
2. Entras por terminal y corriges lo que está mal.
3. Pulsas «Comprobar» y un script audita la máquina por dentro.
4. Si está segura, recibes una **FLAG**. La pegas en la web y sumas puntos.

El script no se conforma con mirar el archivo de configuración. En el reto de SSH pide a `sshd -T` la configuración efectiva y comprueba que el servicio se ha reiniciado después del cambio. Es un error muy real: corregir el archivo y olvidarse de recargar el servicio.

![Portada de Secure the Box con el ranking de los usuarios con más puntos](../../assets/blog/secure-the-box-ranking.png)

## La web

Es Django con Django REST Framework, MariaDB, y nginx delante de Gunicorn. De la parte de seguridad, esto es lo que puse:

- **Registro con CAPTCHA** y **verificación en dos pasos** con una app de códigos (TOTP).
- **Bloqueo** de una hora tras 5 intentos fallidos de login, con `django-axes`.
- **Límite de 25 peticiones al día** en la API.
- **Documentación de la API** (Swagger) solo para administradores.
- **Cookies seguras y HTTPS obligatorio** en producción.

![Panel de usuario con las máquinas completadas, el canje de FLAGS y la verificación en dos pasos](../../assets/blog/secure-the-box-panel.png)

## Una FLAG que no se puede compartir

En muchas competiciones la bandera es un texto fijo. En cuanto alguien la publica, el reto se acaba. Las nuestras se generan en el momento y van firmadas:

```
FLAG  = STB-máquina-fecha-firma
firma = HMAC-SHA256(clave, "máquina-fecha")
```

La aplicación la genera y la registra en la API. El usuario la canjea desde su panel, con la sesión iniciada. El servidor recalcula la firma y la compara con `hmac.compare_digest`, que tarda lo mismo acierte o no y así no da pistas por el tiempo de respuesta. Además, caduca a los 30 minutos y vale una sola vez.

Para este post levanté la web en un contenedor sin red, con datos de prueba, y repetí los casos para los que la diseñé:

```
Firma cambiada:                400  FLAG inválida: firma incorrecta
Generada hace 31 minutos:      400  FLAG caducada
Canjearla:                     200  +50 puntos
Otra persona, la misma FLAG:   400  Esta FLAG ya ha sido canjeada
```

Todo bien. Y ahora, los casos en los que no pensé.

## Siete formas de romperla

### 1. La clave estaba en manos del jugador

HMAC usa **la misma clave para firmar y para comprobar**. Quien firma es la aplicación, que se ejecuta en el ordenador del jugador, así que la clave tiene que estar ahí. Y estaba: escrita en el código, en un repositorio público.

Con ella, cualquiera puede firmarse una FLAG de cualquier máquina sin haberla abierto. La criptografía era correcta. **El modelo de amenazas, no**: protegía contra alguien que no tuviera la aplicación, y los jugadores la tienen todos.

Esconder la clave mejor no lo arregla. Todo lo que está en el ordenador del jugador, el jugador lo puede leer.

### 2. La puerta antigua seguía abierta

Antes de las FLAGS había otro sistema: el script enviaba tu clave de API y el nombre de la máquina, y sumabas los puntos. Al hacer el nuevo, dejé el antiguo publicado:

```
POST /api/v1/validar/  {"api_key": "...", "maquina": "dificil"}
200  ¡Reto superado!  +300 puntos
```

Sin firma, sin caducidad y sin FLAG. Todo el sistema nuevo se saltaba con una petición al viejo.

### 3. Una FLAG fácil, cobrada como difícil

Al registrar una FLAG se envían dos cosas: la FLAG, que lleva dentro el nombre de la máquina, y el nombre de la máquina aparte. El servidor comprobaba la firma de la primera y **se fiaba del segundo**. Nadie miraba que coincidieran:

```
FLAG firmada para «facil», registrada como «dificil»:   201
Canjearla:                                              200  +300 puntos
```

La firma era auténtica. Solo que no firmaba lo que yo estaba usando.

### 4. Una FLAG olvidada bloquea la máquina para todos

Para evitar duplicados, la API no aceptaba una FLAG nueva si había otra pendiente de la misma máquina. Pero las caducadas también contaban como pendientes, y nada las borraba. Si alguien resolvía un reto y no canjeaba su FLAG, **nadie más podía completar esa máquina**. Ni un mes después:

```
409  Ya hay una FLAG pendiente de canjear para esta máquina
```

Este no necesita a nadie con malas intenciones. Basta con cerrar la ventana.

### 5. FLAGS del futuro

La caducidad comprobaba que la FLAG no tuviera más de 30 minutos. Una con fecha de dentro de diez días tiene menos de cero, así que pasaba, y valía durante diez días y media hora.

### 6. Cinco fallos dejan fuera a todo el mundo

`django-axes` bloquea por IP. Pero detrás de nginx, si no se configura, Django ve siempre **la misma IP: la del proxy**. Lo reproduje: 5 intentos fallidos desde una dirección y, después, otra persona desde otra dirección y con su contraseña correcta:

```
302 → /lockout/
```

La protección contra la fuerza bruta servía para dejar sin entrar a todos los usuarios durante una hora.

De paso vi que mi README decía que la verificación en dos pasos era obligatoria. No lo es: cada usuario decide si la activa. Eso no es un fallo del código, pero sí de la documentación, y en seguridad importa igual. Ya está corregido.

### 7. El que apareció al arreglar los demás

Al corregir el bloqueo del login miré qué otras partes dependían de la IP. El límite de 25 peticiones al día también, y con el problema contrario. Sin configurar cuántos proxies hay delante, Django REST Framework identifica a cada visitante por la cabecera `X-Forwarded-For` **entera**, y el principio de esa cabecera lo escribe quien hace la petición.

Bastaba con inventarse una IP distinta cada vez para que el contador no llegara nunca a 25.

## Cómo lo he arreglado

[Los arreglos](https://github.com/Guilleee50/secure-the-box-web/pull/54) vienen con 16 tests, y **7 de ellos reproducen ataques que funcionaban** contra el código original. Ahora pasan todos.

Retirar la API antigua fue borrarla, porque la aplicación ya no la usaba. Los fallos de las FLAGS eran pocas líneas:

```python
# 3. La máquina firmada tiene que ser la que se registra
if token.split('-')[1] != maquina_slug:
    return Response({'message': 'FLAG inválida: es de otra máquina'}, status=400)

# 5. Ni caducada ni del futuro (con un minuto de margen entre relojes)
edad = (timezone.now() - creada_en).total_seconds()
if not -60 <= edad <= Flag.FLAG_TTL_MINUTOS * 60:
    return Response({'message': 'FLAG caducada'}, status=400)

# 4. Solo bloquean las pendientes que aún valen
limite = timezone.now() - timedelta(minutes=Flag.FLAG_TTL_MINUTOS)
Flag.objects.filter(maquina=maquina, usada=False, creada_en__gte=limite)
```

El login y el límite de peticiones comparten solución: saber **cuántos proxies de confianza hay delante** y contar desde el final de `X-Forwarded-For`. Cada proxy añade una IP al final, así que esa parte no la puede falsear el cliente:

```python
ips = [ip.strip() for ip in cabecera.split(',')]
return ips[-min(settings.NUM_PROXIES, len(ips))]
```

Además, el login ahora cuenta los fallos por **usuario e IP juntos**, y la web no arranca si falta la clave de firma. Antes usaba una por defecto que estaba a la vista en el código.

### Lo que no he arreglado

La clave en el ordenador del jugador no es un error de una línea, sino de diseño. Mientras la comprobación se haga allí, el servidor se está fiando de él. Veo dos salidas:

- **Mover la comprobación al servidor**: las máquinas viven allí, el jugador entra por SSH y es el servidor quien audita y da los puntos. Es lo correcto, pero hay que alojar y aislar máquinas vulnerables ajenas.
- **Aceptarlo y decirlo**: para practicar en casa o en clase, un ranking basado en la confianza puede bastar. Lo que no vale es presentarlo como infalsificable.

De momento he elegido la segunda, y el README lo explica. También queda una molestia: mientras una FLAG está pendiente, nadie más puede registrar otra de la misma máquina. Antes era para siempre; ahora, 30 minutos como mucho.

## Lo que aprendí por el camino

- **Una firma dice quién firmó, no que sea verdad.** Si la clave la tiene el jugador, firma el jugador.
- **Hay que usar el dato firmado**, no una copia que llega al lado sin firmar.
- **Lo antiguo también es superficie de ataque.** Un sistema nuevo no protege nada si el viejo sigue respondiendo.
- **Una protección mal configurada puede ser el ataque.** El bloqueo por IP detrás de un proxy es el ejemplo perfecto.
- **Probé que funcionara, no que resistiera.** El proyecto no tenía tests automáticos. Los casos de este post son justo los que debería haber escrito, y ahora están en el repositorio.
- **Un fallo suele tener hermanos.** Buscar qué más dependía de la IP del cliente destapó el séptimo.
- **Volver a leer código propio meses después enseña mucho.** Es la revisión más barata que hay.

## Cómo queda

| | En la entrega | Ahora |
|---|---|---|
| Firma falsa, caducada o repetida | Rechazada | Igual, con tests |
| Clave de firma | En la aplicación del jugador | Igual: límite conocido y documentado |
| API antigua | Da puntos sin FLAG | Retirada |
| FLAG fácil registrada como difícil | +300 puntos | `400` |
| FLAG sin canjear | Bloquea la máquina para siempre | 30 minutos como mucho |
| FLAG con fecha futura | Aceptada | `400` |
| 5 fallos de login detrás del proxy | Bloquean a todos | Solo a ese usuario desde esa IP |
| Límite de peticiones | Se salta inventando la IP | `429` en la petición 26 |
| Tests | 0 | 16 |

Lo siguiente: un caso de detección en mi servidor, del log a la alerta.
