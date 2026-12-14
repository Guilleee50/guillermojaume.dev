---
title: "Pasando Claude Security por mi web: cuatro hallazgos, tres arreglos"
description: "Probé Claude Security, el revisor de seguridad de Anthropic, sobre la API de mi web: cómo lanzarlo sin que lea los secretos del servidor, qué encontró, qué arreglé y qué decidí dejar como está."
date: 2026-12-15T12:00:00Z
image: ../../assets/blog/claude-security-portfolio.png
imageAlt: "Terminal del servidor con los resultados: 4 hallazgos verificados por un panel, el jugador 51 recibe 403, la cuenta de mensajes usa un índice y _https:// queda desactivado"
tags: [homelab, seguridad]
lang: es
draft: false
---

En el [post anterior](/blog/mi-web-renovada) añadí a esta web una caja de contacto que llega a Discord, protegida con una prueba de trabajo. Unos días antes había hecho una [revisión de seguridad](/blog/revision-de-seguridad-homelab) de todo el servidor. Pero esa revisión miró sobre todo la red, los contenedores y nginx. El código de las APIs, solo por encima.

Esta semana vi en la web de Anthropic **Claude Security**: un revisor que lee el código como lo haría un investigador de seguridad, comprueba cada hallazgo con un panel de agentes independientes y propone parches. Hay una versión en la nube para empresas y un **plugin de Claude Code**, que es el que uso a diario para este servidor. Así que lo probé sobre la API de esta web: la caja de contacto, la prueba de trabajo y el ranking del [calendario de Navidad](/blog/calendario-de-navidad-minijuegos).

## Dónde lanzarlo

Instalarlo es un comando dentro de Claude Code:

```
/plugin install claude-security@claude-plugins-official
```

El primer intento falló: el plugin reparte el trabajo entre muchos agentes y necesita los «Dynamic workflows», que se activan en `/config`. Después hay que abrir una sesión nueva.

Lo importante fue **desde dónde lanzarlo**. El plugin revisa la carpeta en la que arranca Claude Code, y mi sesión de siempre arranca en `~/homelab`, donde están los directorios `secrets/` con los tokens de cada servicio. La regla de siempre es que Claude no los lee, y no quería que un revisor nuevo se la saltara sin querer.

Así que preparé una copia aparte del repositorio de la web, tal como está en producción, fuera de `~/homelab`:

```bash
git worktree add --detach ~/seguridad/portfolio origin/main
```

Comprobé que no tenía `.env` ni `secrets/`, abrí ahí otra sesión de Claude Code y le pedí que se centrara en lo que recibe datos de fuera:

```
/claude-security scan the api/ folder, focus on the contact form, proof of work, ranking and the family key
```

## Qué hizo

Tardó **26 minutos** con el esfuerzo medio. Dividió el código en 7 componentes (la API y el formulario, la prueba de trabajo, el ranking, el regalo, el cliente del calendario, los juegos y el resto de la web) y le asignó un agente a cada uno. Otros leyeron los archivos enteros y siguieron las pistas que iban dejando los primeros: **23 agentes en total**. Cada posible fallo pasó después por un panel que intentaba demostrar que no lo era.

Encontró **4 hallazgos**, todos verificados: uno de gravedad media y tres bajos. Ninguno permitía leer ni cambiar datos. Los cuatro iban de lo mismo: que alguien pudiera dejar la API lenta, llenar el formulario o colar un enlace.

Dejó el informe en Markdown, JSONL y SARIF en una carpeta nueva, que es lo único que toca en la copia del repositorio. Los parches los propone en archivos aparte y **nunca los aplica solo**.

El propio informe avisaba de un límite: **no había visto la configuración de nginx**, porque está en el repositorio del servidor y no en el de la web. Y nginx es quien pide la clave familiar y limita las peticiones por IP. Así que antes de arreglar nada, contrasté cada hallazgo con esa configuración. Ninguno desaparecía por ella, pero sí cambiaba cuánto importaba cada uno.

## Un ranking que crecía al cuadrado

El hallazgo medio estaba en el ranking familiar. Para calcular los puntos de cada día, la API agrupaba los tiempos así:

```ts
for (const f of tiempos('ms_plazo')) porDia.set(f.dia, [...(porDia.get(f.dia) ?? []), f]);
```

Cada fila **copia la lista entera** del día para añadir un elemento. Con 10 jugadores da igual. Con decenas de miles, cada petición del ranking tarda segundos, y la API es un único proceso de Node que también atiende la caja de contacto: mientras calcula, la web pública tampoco recibe mensajes.

¿Quién podría crear decenas de miles de jugadores? Solo alguien con la clave familiar, porque nginx no deja pasar nada sin ella. Pero la clave va en un QR que he enseñado a media familia, y no había **ningún tope de jugadores**. Al ritmo que deja nginx, cabían decenas de miles en una hora.

El arreglo son dos cosas pequeñas. Añadir a la lista en vez de copiarla:

```ts
for (const f of tiempos('ms_plazo')) {
  const filas = porDia.get(f.dia);
  if (filas) filas.push(f);
  else porDia.set(f.dia, [f]);
}
```

Y un máximo de 50 jugadores, cinco veces los que hay. El siguiente recibe un `403` y la página dice «Ya no caben más jugadores. Elige uno de la lista.». Quien ya existe puede seguir entrando desde otro móvil, porque eso no crea ninguno nuevo.

En la vista previa creé jugadores de prueba hasta llegar a 50 y probé el siguiente a través de nginx:

```
{"error":"lleno"} 403
```

Lo comprobé a propósito: nginx tiene su propia página de error 403 para quien llega sin la clave, y quería ver que la respuesta de la API llegaba tal cual.

## Contar sin índice

El segundo hallazgo estaba en el tope de mensajes de la caja de contacto. Antes de aceptar uno, la API cuenta los de la última hora:

```sql
SELECT count(*) AS n FROM mensajes WHERE creado > ?
```

La columna `creado` no tenía índice, así que cada envío recorría la tabla entera. Y esa cuenta se hace **antes** de comprobar la prueba de trabajo, así que cualquiera puede provocarla gratis.

Aquí los números lo dejaban casi en teórico. Los mensajes se borran a los 90 días y entran como mucho 50 por hora: 50 × 24 × 90 = **108.000 filas** como máximo, y SQLite las cuenta en milisegundos. Pero el arreglo es una línea:

```sql
CREATE INDEX IF NOT EXISTS mensajes_creado ON mensajes (creado);
```

Se crea solo al arrancar la API, sin tocar los datos. El test no mira el tiempo, que en una base vacía siempre es bueno: pide a SQLite su plan (`EXPLAIN QUERY PLAN`) y comprueba que usa el índice.

## Un guion bajo delante del enlace

Los mensajes llegan a Discord con los enlaces desactivados, como se hace al compartir enlaces maliciosos: `https://` se convierte en `hxxps://`. Así nadie puede colarme un enlace para que lo pulse sin pensar.

```ts
s.replace(/\bhttp(s?):\/\//gi, 'hxxp$1://')
```

El `\b` exige que `http` empiece una palabra. Pero para las expresiones regulares el guion bajo **cuenta como letra**, así que en `_https://evil.example` no hay frontera de palabra y el enlace pasaba intacto. Si Discord lo convierte en enlace o no, el análisis no lo pudo comprobar. Pero quitar el `\b` no cuesta nada:

```
_https://evil.example  →  \_hxxps://evil.example
xHTTP://a.example      →  xhxxp://a.example
```

Los dos casos están ahora en los tests.

## El que dejé como está

El último hallazgo bajo era que **una sola persona puede llenar el formulario**. El tope de 50 mensajes por hora es común a todos, y la prueba de trabajo, que en un móvil tarda alrededor de un segundo, es casi gratis para un programa escrito para resolverla. Así que alguien con paciencia podría mandar 50 mensajes en una hora, inundar mi canal de Discord y dejar el formulario cerrado al resto.

Es verdad, y lo dejo así. Ese tope está justo para eso: que lo peor que pueda pasar sea una hora de formulario cerrado y 50 mensajes en Discord, no 50.000. Un tope por persona necesitaría guardar las IPs, y decidí no guardarlas. nginx ya limita por IP, pero quien cambie de IP se lo salta. Para una web personal, el equilibrio me parece bueno.

## Lo que aprendí por el camino

- **El revisor solo ve lo que le das.** La mitad de la seguridad de esta API está en nginx, que vive en otro repositorio. El informe lo decía claramente, y contrastarlo me tocó a mí.
- **Lánzalo desde una carpeta sin secretos.** Revisa todo lo que hay donde arranca. Una copia del repositorio aparte es lo más fácil.
- **Un hallazgo verificado no siempre hay que arreglarlo.** El del formulario era real, pero el remedio costaba más de lo que protegía. Lo importante es decidirlo con los números delante.
- **`[...lista, x]` dentro de un bucle es cuadrático.** Queda limpio, pero cada vuelta copia todo lo anterior.
- **`\b` y `_` no se llevan bien.** El guion bajo cuenta como letra en las expresiones regulares.
- **Un test de rendimiento con la base vacía no prueba nada.** Mejor comprobar el plan de la consulta.

## Cómo queda

| | Antes | Ahora |
|---|---|---|
| Jugadores del ranking | Sin tope | 50 como mucho (`403 lleno`) |
| Coste del ranking | Cuadrático (copia la lista en cada fila) | Lineal |
| Cuenta de mensajes por hora | Recorre la tabla | Con índice |
| `_https://` en Discord | Enlace vivo | `hxxps://` |
| Una persona llena el formulario | Posible | Igual, aceptado: una hora como mucho |
| Tests de la API | 27 | 29 |

Lo siguiente: el mismo análisis en [Día de moto](/blog/motobrief-medir-otra-vez), que tiene más que revisar: invitaciones, códigos para la app y avisos en el móvil.
