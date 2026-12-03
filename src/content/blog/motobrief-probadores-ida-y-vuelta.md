---
title: "motobrief.es: versiones, probadores e «Ida y vuelta»"
description: "Cómo pasé motobrief.es a versiones 0.X, añadí una zona solo con invitación servida por una API sin acceso a Internet, rediseñé la web para el ordenador y estrené la primera función para probadores: saber si te mojas en el trayecto."
date: 2026-12-03T03:30:00Z
image: ../../assets/blog/motobrief-probadores-ida-y-vuelta.png
imageAlt: "Terminal del servidor mostrando la invitación nº 1 creada, los 63 tests pasando, /beta respondiendo «Solo con invitación» sin sesión y el contenedor de motobrief arrancado"
tags: [homelab, docker, astro, seguridad]
lang: es
draft: false
---

Con la lluvia [medida](/blog/motobrief-medir-antes-de-cambiar) y las [rachas de viento](/blog/motobrief-rachas-de-viento) funcionando, motobrief.es ya hacía lo que prometía. Faltaba lo difícil: que la usara alguien más que yo.

Tenía dos ideas para eso. La primera, numerar las versiones, para que se vea que la web está viva y que cambia. La segunda, que las funciones nuevas fueran **por invitación**: elegir yo quién las prueba primero y que esa persona se sienta parte de algo, no un usuario más.

Igual que siempre, con Claude Code como copiloto: primero decidir entre los dos, luego el código, y un commit por cada cosa que funciona. Este post junta un día largo de trabajo, de la 0.5.0 a la 0.8.0.

## Versiones y una página de novedades

Lo primero fue ponerle número. Empecé en la **0.5.0**: la web ya tenía bastante hecho como para no ser una 0.1, y quedaba lejos de la 1.0, que llegará cuando deje de estar en pruebas. La regla es sencilla:

- **0.X.0**: algo nuevo que se nota, como una función o un cambio de diseño.
- **0.X.Y**: arreglos y retoques.

Las versiones viven en un `CHANGELOG.md` en el repositorio, escrito para quien usa la web, no para programadores. De ese archivo se genera **motobrief.es/logs**, la página de «Novedades», y el pie de cada página enseña la versión que está en marcha. Un test comprueba que la versión de `package.json` es la primera del changelog: si se me olvida apuntar un cambio, el build no pasa.

Al desplegar cada versión, una etiqueta `v0.X.Y` en el commit de fusión deja marcado qué código corresponde a cada una.

## Probadores: solo con invitación

Antes de escribir código decidimos el planteamiento:

- **La previsión sigue siendo pública.** Cerrarla espantaría a cualquiera que llegue por primera vez.
- **Las invitaciones abren `/beta`**, la zona de probadores, donde aparecen las funciones nuevas antes que en la portada.
- **Cada invitación lleva un nombre de pila y un número**, y vale para **hasta tres dispositivos**: el móvil, el ordenador y poco más.
- **Las creo yo desde el servidor**, con un comando. Sin panel de administración, que sería una puerta más que proteger.

```bash
./invitar.sh crear Laura     # muestra el enlace una sola vez
./invitar.sh lista
./invitar.sh revocar 3
```

Al entrar con el enlace, el probador ve una tarjeta con su número, como una entrada: «Probador nº 1».

## Una API que no sale a Internet

Hasta ahora motobrief era una web estática: nginx sirviendo archivos y reenviando una única consulta a Open-Meteo. Las invitaciones necesitan recordar quién es quién, así que hacía falta algo con estado. Lo mantuve lo más pequeño posible:

- **Un contenedor aparte, `motobrief-api`**, con Node 24 y **ninguna dependencia**: `node:http` para el servidor y `node:sqlite` para la base de datos, que vive en un volumen de Docker.
- **En una red Docker interna sin salida a Internet.** Solo la ve nginx. Si alguien encontrara un fallo en la API, no podría usarla para llegar a ningún otro sitio.
- **nginx decide quién entra en `/beta`** con `auth_request`: antes de servir la página, pregunta a la API si la cookie es válida. Si no lo es, sirve la página «Solo con invitación» en la misma URL. Si la API no responde, una página de «no disponible»: el resto de la web sigue funcionando igual.
- **nginx solo le pasa cuatro rutas concretas.** Todo lo demás ni le llega.

Y algunas precauciones más:

- **En la base de datos no hay ningún código ni enlace**, solo su hash SHA-256. Si alguien se la llevara, no podría entrar con lo que hay dentro.
- **La cookie es `__Host-`, `HttpOnly`, `Secure` y `SameSite=Lax`**: solo para este dominio, por HTTPS e invisible para el JavaScript de la página.
- **Límite de 10 intentos por minuto** para aceptar invitaciones y peticiones de como mucho 1 KB.
- **La API rechaza peticiones de otras webs** mirando la cabecera `Sec-Fetch-Site`.

La base de datos entra en la [copia de seguridad diaria](/blog/copias-de-seguridad-homelab) con la API de backup de SQLite, como la de Grafana: copiar el archivo a mano con la web en marcha podría dar una copia a medias.

## WhatsApp gastaba invitaciones

La primera versión aceptaba la invitación al abrir el enlace. Al pasar el enlace por WhatsApp, la invitación gastó **uno de los tres dispositivos** antes de que nadie la abriera.

WhatsApp abre los enlaces por su cuenta para generar la vista previa, y ese «visitante» se llevaba una sesión. Telegram, Slack o el correo hacen lo mismo. La solución fue que abrir el enlace no haga nada: muestra la invitación y se acepta con un **botón**. Ningún generador de vistas previas pulsa botones.

## El iPhone no comparte cookies

El siguiente fallo me lo encontré como usuario. motobrief se puede instalar en la pantalla de inicio del iPhone, y desde ahí no había manera de entrar en Probadores, aunque en Safari sí.

En iOS, una web instalada en la pantalla de inicio **no comparte cookies con Safari**. Para la app, yo era un desconocido.

La solución es un **código de ocho caracteres**: desde Probadores en Safari pides uno, y lo escribes en la app. Dura 15 minutos y sirve una sola vez. Las letras que se confunden (O y 0, I y 1) no salen. Después lo limité a **una app por invitación**, para que un código no se pueda ir pasando: si cambias de móvil, la libero yo desde el servidor.

## Más color

Mientras lo probaba me di cuenta de que todo lo que no era la previsión se veía gris y triste. La portada cambia de color según el tiempo: menta si está seco, naranja si puede llover y azul si llueve. Las demás páginas pasaron a usar el **menta** de motobrief, y Probadores, un **azul pastel** propio para que se note que es otra zona.

## Un diseño para el ordenador

motobrief está pensada para el móvil, y en el ordenador se veía mal: la previsión estirada a lo ancho de toda la pantalla. Probamos dos arreglos rápidos que no me convencieron:

1. **La web del móvil en el centro, con franjas grises a los lados.** Se veía forzado.
2. **Una columna como la de X.** Mejor, pero tampoco.

Así que en vez de seguir parcheando le pedí un diseño para el ordenador de verdad. Claude preparó tres propuestas en un lienzo de diseño, con colores de ejemplo para cada estado del tiempo:

- **A, panel**: la respuesta a la izquierda, a toda la altura, y los días a la derecha.
- **B, cartel**: una banda de color a todo lo ancho con la respuesta enorme, y debajo cada día en una fila.
- **C, tarjeta**: todo dentro de una tarjeta centrada.

Me quedé con la **B**. En el ordenador, la respuesta se lee de lejos, como un cartel, y cada día ocupa una fila: el nombre, la barra de horas y la leyenda al lado. En el móvil no cambió nada.

Para elegir con calma, hizo falta ver cada cambio **antes de fusionarlo**. Ahora hay un script, `vista-previa.sh <rama>`, que construye la rama de GitHub y la levanta en el servidor en `127.0.0.1:18080`, con una API de usar y tirar y una invitación de prueba. Desde el Mac la abro con un túnel SSH. No hay que abrir ningún puerto y no toca la web real.

De paso, el botón «Probadores» pasó a estar siempre arriba a la derecha, también en el móvil. Como el fondo cambia con el tiempo, usa los colores de la página al revés: oscuro sobre menta o naranja, blanco sobre el azul de la lluvia. Se ve sobre cualquier fondo.

## Ida y vuelta

Y por fin, la primera función para probadores. Lo que de verdad quiero saber por la mañana no es si llueve en Barcelona, sino **si me mojo yendo a trabajar o volviendo**.

Pones a qué hora sales, a qué hora vuelves y cuánto tardas, y para hoy y mañana te dice:

- **Una frase**: «No te mojas», «Te mojas a la vuelta» o «Puede que te mojes a la ida».
- **Cada trayecto**: seco, puede llover (con el %), llueve (con los mm) o suelo mojado, y si hay rachas fuertes.

Un trayecto mira **todas las horas que toca**: salir a las 8:45 y tardar 30 minutos mira las 8 y las 9, y se queda con la peor. Las reglas son las mismas de la portada, así que nunca se contradicen. De hoy solo enseña los trayectos que aún no han terminado.

Al probarla, enseguida eché algo en falta: ¿y si quiero saber qué tiempo hará **de 8:00 a 16:00**? Así salió el modo **Franja**: pones desde y hasta, y te dice qué tiempo hace en cada tramo, por ejemplo «Llueve de 12 a 14 h», seguido de un tramo de suelo mojado. Si «hasta» es antes que «desde», la franja acaba al día siguiente. Las dos cosas viven en su propia página dentro de Probadores.

Las horas se guardan **solo en el navegador**, con `localStorage`. motobrief no sabe a qué hora vas a trabajar, y no necesita saberlo.

## Lo que aprendí por el camino

- **Los enlaces que mandas por chat los abre alguien más.** Cualquier enlace que haga algo al abrirlo lo hará también la vista previa de WhatsApp. Las acciones, con un botón.
- **Una web instalada en el iPhone es otro navegador.** No comparte cookies con Safari, así que cualquier sesión hay que traerla de alguna forma.
- **Si la página de error vive en la misma URL, que no se guarde en caché.** El navegador guardó «Solo con invitación» como si fuera `/beta`, y después de aceptar la invitación seguía enseñándola. Las páginas de error se sirven ahora con `Cache-Control: no-store`.
- **La CSP también vigila lo que escribe el framework.** La web no permite scripts dentro del HTML, y Astro metía dentro los que eran pequeños. Ahora el build lo impide, y el `Dockerfile` falla si encuentra uno.
- **Un comentario fuera de sitio se convierte en texto.** Un comentario de Astro escrito fuera del `<body>` salía en la página como texto y rompía el diseño entero.
- **Un rediseño se elige mirando, no leyendo.** Con descripciones no me decidía. Con tres propuestas delante, sí.

## Cómo queda

| | Antes | Ahora |
|---|---|---|
| Versión | Sin número | 0.8.0, con página de novedades |
| Funciones nuevas | Para todos a la vez | Primero para probadores, por invitación |
| Estado | Ninguno: web estática | API propia con SQLite, sin acceso a Internet |
| Ordenador | La web del móvil estirada | Diseño propio, tipo cartel |
| Trayectos | Mirar la barra de horas a ojo | Ida y vuelta, y Franja |
| Tests | 27 | 63 |

Lo siguiente: mandar las primeras invitaciones y ver qué echan en falta los probadores. Si quieres una, ya sabes a quién pedírsela.
