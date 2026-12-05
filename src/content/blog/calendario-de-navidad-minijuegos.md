---
title: "Un calendario de Navidad con minijuegos para toda la familia"
description: "Cómo hice en dos días un calendario de adviento con 25 días de minijuegos para jugar en familia, desde los más pequeños hasta los abuelos: tres niveles, una voz que lee las instrucciones, acceso solo con un enlace familiar y un ranking con su propia API."
date: 2026-12-05T01:00:00Z
image: ../../assets/blog/calendario-de-navidad-minijuegos.png
imageAlt: "Terminal del servidor mostrando los 8 juegos programados, las 58 frases de voz generadas, /navidad respondiendo 403 sin la clave y el ranking esperando al primer día"
tags: [homelab, docker, astro, seguridad]
lang: es
draft: false
---

Este año quería hacer algo para mis sobrinos en Navidad. La idea era un **calendario de adviento**, pero en vez de chocolatinas, un **minijuego cada día**. Desde el 13 de diciembre hasta Reyes, 25 días.

El reto no era programar un juego, sino que sirviera para **toda la familia a la vez**: los sobrinos, tan pequeños que necesitan la ayuda de sus padres, y los adultos, que no se conforman con cualquier cosa. Todo en el móvil, sin instalar nada.

Igual que con [motobrief](/blog/motobrief-llueve-para-ir-en-moto), lo hice con Claude Code como copiloto: primero decidir entre los dos, luego el código, y un commit por cada cosa que funciona. Vive en mi web, en `guillermojaume.dev/navidad`, aunque solo puede entrar la familia.

## El planteamiento

Antes de escribir una línea, decidimos las reglas:

- **8 tipos de juego** que se repiten a lo largo de los 25 días, cada vez con otro tema: Navidad, invierno, Nochevieja y Reyes.
- **Tres niveles en cada juego**, y cada uno elige el suyo:
  - 🐢 **Muy fácil**: para los más pequeños, con ayuda. Pocas piezas, objetos grandes y sin perder nunca.
  - 🚲 **Fácil**: para los que ya cuentan y empiezan a leer.
  - 🚀 **Normal**: con cronómetro. Lo divertido es picarse con los tiempos de los demás.
- **Cada día se abre en su fecha**, como un calendario de verdad.
- **Solo para la familia**: un enlace que se comparte por WhatsApp, sin contraseñas.
- **Estrellas por cada juego superado**, y un ranking familiar si daba tiempo.

## Los 8 juegos

| Juego | Muy fácil | Fácil | Normal |
|---|---|---|---|
| 🃏 Memory | 2 parejas, viendo las cartas antes | 6 parejas | 12 parejas, cronómetro y movimientos |
| 🧺 Atrapa | Tocar 8 copos que caen despacio | 12, entre otros dibujos | 30 lo más rápido posible; tocar carbón suma 3 s |
| 🧩 Puzle | 4 piezas que vuelan solas a su sitio | 6 piezas que se arrastran | 16 piezas desordenadas que se intercambian |
| 🔍 Encuentra | Elegir entre 3 dibujos | Buscar en una escena de 16 | 6 objetivos entre 66, con dibujos casi iguales |
| 🔔 Campanas | Tocar la campana que brilla | Repetir melodías de 2 y 3 notas | Melodías de hasta 8 notas, cada vez más rápidas |
| 👤 Sombras | Un dibujo y dos sombras | 4 dibujos con sus sombras | 12 dibujos que se parecen, sombras giradas y trampas |
| 🌀 Laberinto | 3×4 con el camino marcado | 6×8 | 10×14 y tres estrellas escondidas que recoger antes |
| 🔤 Palabras | Colorear un dibujo | Ordenar las letras de una palabra | Sopa de letras de 12×12 en 8 direcciones |

Cada juego es un módulo de TypeScript con la misma forma: recibe dónde pintarse y los datos de la partida (nivel, día, dibujos del tema), y avisa cuando se gana. Así añadir uno nuevo era escribir el juego y registrarlo, sin tocar el resto.

Fui de uno en uno: programarlo, probarlo, enseñarlo y desplegarlo antes de pasar al siguiente. En dos días estaban los ocho.

### Los mayores querían más

Al probar los primeros juegos con el nivel Normal (el de los mayores), mi conclusión fue la misma dos veces: **demasiado fácil**. Lo que funcionó para hacerlo difícil sin hacerlo pesado fue:

- **Más cosas a la vez**: 66 dibujos en Encuentra en vez de 16.
- **Dibujos que se parecen**: un camello de una joroba y otro de dos, un abeto y un árbol de Navidad, una campana y un timbre.
- **Penalizar los fallos con tiempo** en vez de con «has perdido»: tocar a lo loco sale caro, pero nadie se queda a medias.
- **Trampas**: en Sombras, dos sombras no son de ningún dibujo.

A partir de ahí, los niveles Normal salieron difíciles desde el principio.

## Una voz que lea las instrucciones

Los peques no saben leer, así que cada juego explica en voz alta lo que hay que hacer. La primera versión usaba la voz del propio móvil, con la API `speechSynthesis` del navegador, y sonaba a robot.

La solución fue **generar las frases de antemano** con [Piper](https://github.com/OHF-Voice/piper1-gpl), un sintetizador de voz libre que funciona sin conexión. Probamos varias voces en castellano y me quedé con **sharvard**, una voz de mujer bastante natural. Un script lee las frases de un JSON y genera un MP3 por frase. En total son **58 audios**: las instrucciones de cada juego y nivel, el «¡muy bien!» del premio, el nombre de cada letra para el juego de Palabras y las palabras completas.

Hay dos detalles que hicieron falta:

- **En el iPhone no suena nada hasta que se toca la pantalla.** Por eso cada juego empieza con un botón grande de «▶️ ¡A jugar!»: ese toque desbloquea el audio.
- **No a todo el mundo le gusta que le hablen.** Hay un botón para quitar la voz y otro para quitar todos los sonidos, por separado.

Los sonidos de los juegos (campanas, aciertos, fallos y el *Jingle Bells* del premio) no son archivos: se generan en el momento con la Web Audio API.

## Solo para la familia

El calendario está en mi web pública, pero no quería que lo viera cualquiera. Sin cuentas ni contraseñas, que nadie de la familia iba a recordar:

- **Un enlace con una clave**: `/navidad?clave=...`. Al abrirlo, nginx guarda la clave en una cookie durante 60 días (`HttpOnly`, `Secure`, solo para `/navidad`) y la quita de la dirección. Después basta con entrar en `/navidad`.
- **Sin la cookie, un 403** con una página que dice «solo para la familia». Vale también para los audios y los archivos de los juegos.
- **La clave vive en el servidor**, fuera del repositorio de la web, que es público. Un script la crea, recarga nginx y genera **un QR** para quien prefiera no copiar enlaces.
- **`noindex`** en todas las páginas, para que no aparezca en buscadores.

### Cada día en su fecha

Que el calendario oculte las puertas futuras en el navegador no sirve de nada: cualquiera puede cambiar la fecha del móvil. Así que **lo decide nginx**. Un `map` sobre `$time_iso8601` calcula qué día del calendario es hoy, en hora de Madrid, y si pides un día que aún no ha llegado te devuelve al calendario.

La primera vez que lo probé desde el ordenador, **todas las puertas salían con candado**, aunque el servidor las dejaba abrir. El navegador pintaba las puertas con la fecha del ordenador, y el servidor decidía con la suya. Ahora nginx manda también una cookie con el día que toca, y la página pinta exactamente las puertas que el servidor deja abrir.

## Probarlo antes de que lo vea nadie

Cada juego pasaba por una **vista previa**: un script construye la rama de GitHub y la levanta en el servidor, solo en `127.0.0.1`, con **una fecha simulada** (para abrir todos los días) y una clave de prueba. Para verla desde el móvil, un túnel SSH desde el ordenador de casa.

Pero antes de enseñármela, Claude jugaba. Con **Chromium sin pantalla y Puppeteer** en un contenedor, cada nivel de cada juego se jugaba entero, simulando un móvil: arrastrar piezas, deslizar el dedo por el laberinto, buscar las palabras en la sopa de letras. Después comprobaba que salía el premio y miraba las capturas.

Así salieron fallos que no daban ningún error:

- **Los copos de Atrapa eran diminutos.** Una regla de CSS general para los botones les quitaba el tamaño.
- **La nieve del fondo se confundía con los copos** que había que atrapar. Ahora desaparece durante ese juego.
- **El tablero no cabía en la pantalla** en varios juegos. Ahora se calcula su tamaño con el alto que queda libre.
- **En los dibujos para colorear**, comprobó que **ninguna zona quedaba tapada por otra**. Si una zona no se puede tocar, un niño no gana nunca y nadie sabe por qué.

## Un ranking para picarse

Con los ocho juegos terminados, quedaba lo que más ilusión me hacía: un **ranking familiar**. Funciona así:

- **La primera vez que alguien gana**, la web pregunta **«¿Quién eres?»**: un nombre y un emoji. A partir de ahí, sus estrellas se apuntan solas.
- **Arriba de cada juego se ve quién juega**, y se cambia con un toque. Si los padres juegan con el peque en su móvil, la estrella puede ir a nombre del peque.
- **Una página con dos tablas**: quién tiene más estrellas (una por día y nivel, hasta 75) y el **mejor tiempo de cada día** en el nivel Normal.

Por dentro es lo mismo que ya funcionaba con los [probadores de motobrief](/blog/motobrief-probadores-ida-y-vuelta):

- **Un contenedor aparte con Node 24 y ninguna dependencia**: `node:http` y `node:sqlite`.
- **En una red Docker interna sin salida a Internet.** Solo la ve nginx.
- **nginx le pasa `/navidad/api/` solo con la clave familiar.** Sin la cookie, la API ni se entera.
- **El servidor valida lo que importa**: no acepta estrellas de días que aún no se han abierto, ni tiempos imposibles.

Para los tiempos imposibles, cada juego tiene un **mínimo** de lo que se tarda **jugando perfecto**. En Campanas, por ejemplo, las melodías suenan solas, y solo escucharlas ya son casi 20 segundos. Están muy por debajo de una partida rápida: no paran a nadie que juegue de verdad, solo a un error que deje un «0:00».

No hay contraseñas: cualquiera con el enlace podría apuntar una estrella a nombre de otro. Pero es un juego de familia y no merece más.

La base de datos entra en la [copia de seguridad diaria](/blog/copias-de-seguridad-homelab) igual que las demás. Y al añadirla salió un detalle: había activado el modo **WAL** de SQLite, y la copia abre las bases en solo lectura, algo que con WAL puede fallar. Las otras bases no lo usan, así que lo quité.

## Lo que aprendí por el camino

- **Lo que se comprueba en el navegador no protege nada.** El bloqueo de fechas y los tiempos mínimos tenían que estar en el servidor. Lo del navegador es solo para que se vea bonito.
- **Si dos sitios deciden lo mismo, que uno le diga al otro.** El servidor y el navegador calculaban la fecha cada uno por su lado, y no coincidían.
- **Un juego para niños de 2 años no puede tener forma de perder.** En los niveles Muy fácil no hay fallos ni tiempo: si tocas mal, no pasa nada.
- **«Más difícil» no es «más rápido».** Lo que hizo divertido el nivel Normal fue tener que fijarse: dibujos que se parecen y trampas.
- **Ver jugar al ordenador encuentra fallos que los tests no ven.** Las capturas descubrieron problemas de tamaño y de capas que no daban ningún error.
- **Las voces de los móviles suenan a robot.** Generar el audio de antemano con una voz buena cuesta un script y menos de 1 MB, y cambia mucho la experiencia.

## Cómo queda

| | |
|---|---|
| Días | 25, del 13 de diciembre al 6 de enero |
| Juegos | 8, cada uno en 3 niveles |
| Voz | 58 frases generadas con Piper |
| Acceso | Enlace familiar (cookie de 60 días) y cada día en su fecha, decidido por nginx |
| Ranking | API propia con SQLite, sin acceso a Internet, en la copia de seguridad diaria |
| Instalación | Ninguna: el móvil y el enlace |

El 13 de diciembre se abre la primera puerta. Ya os contaré quién gana el ranking.
