// Ranking familiar (lado del navegador): quién juega en este dispositivo, enviar estrellas a la
// API (/navidad/api/, detrás de la clave familiar) y la ventana "¿Quién eres?".
// Si no hay conexión, las estrellas se guardan como pendientes y se mandan en la siguiente visita.
// sincronizar() trae del servidor las estrellas del jugador, para verlas en cualquier dispositivo.
import type { Nivel } from './dias';
import { guardarProgreso } from './motor';

export interface Jugador {
  id: number;
  nombre: string;
  emoji: string;
}

/** Lo que da GET /navidad/api/ranking (ver api/db.ts) */
export interface Ranking {
  /** Último día abierto */
  hoy: number;
  /** Días que da puntos cada día (el suyo y los siguientes) */
  plazo: number;
  /** Solo nivel mayor: 100 puntos al mejor tiempo del día y 2 menos por cada 1 % más lento */
  clasificacion: Array<Jugador & { puesto: number; puntos: number; victorias: number; dias: number }>;
  dias: Array<{ dia: number; provisional: boolean; jugadores: number; top: Array<{ jugador: Jugador; ms: number; puntos: number }> }>;
  /** El mejor tiempo de cada día, también fuera de plazo */
  records: Array<{ dia: number; ms: number; jugador: Jugador }>;
  /** Progreso personal: no cuenta para la clasificación */
  estrellas: Array<Jugador & { estrellas: number; peque: number; mediano: number; mayor: number }>;
}

interface Pendiente {
  jugador: number;
  dia: number;
  nivel: Nivel;
  ms?: number;
}

const API = '/navidad/api';
const CLAVE_JUGADOR = 'navidad:jugador';
const CLAVE_PENDIENTES = 'navidad:pendientes';

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const v = localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

function guardar(clave: string, valor: unknown) {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Modo privado: se juega igual
  }
}

export const jugadorActual = () => leer<Jugador | null>(CLAVE_JUGADOR, null);
export const elegirJugador = (j: Jugador | null) => guardar(CLAVE_JUGADOR, j);

async function post(ruta: string, datos: unknown): Promise<Response> {
  return fetch(API + ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
    credentials: 'same-origin',
  });
}

export async function pedirJugadores(): Promise<{ jugadores: Jugador[]; emojis: string[] }> {
  const r = await fetch(`${API}/jugadores`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export async function pedirRanking(): Promise<Ranking> {
  const r = await fetch(`${API}/ranking`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export interface Regalo {
  total: number;
  lado: number;
  destapados: number[];
  foto: { version: string; ancho: number; alto: number; orden: number[] } | null;
}

/** Imagen sorpresa: qué días tienen su pieza destapada y la imagen (si ya está preparada) */
export async function pedirRegalo(): Promise<Regalo> {
  const r = await fetch(`${API}/regalo`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export const urlPieza = (dia: number, version: string) => `${API}/regalo/pieza/${dia}?v=${version}`;

/** Crea un jugador; si el nombre ya existe, devuelve ese (es la misma persona en otro móvil) */
export async function crearJugador(nombre: string, emoji: string): Promise<Jugador> {
  const r = await post('/jugadores', { nombre, emoji });
  if (r.status === 201 || r.status === 409) return (await r.json()).jugador;
  throw new Error(r.status === 400 ? 'nombre' : r.status === 403 ? 'lleno' : 'red');
}

export type Envio = { estado: 'apuntada'; record: boolean; pieza: boolean } | { estado: 'pendiente' } | { estado: 'rechazada' };

async function mandar(e: Pendiente): Promise<Envio> {
  try {
    const r = await post('/estrellas', e);
    if (r.ok) {
      const d = await r.json();
      return { estado: 'apuntada', record: d.record === true, pieza: d.pieza === true };
    }
    // 4xx: no vale (jugador borrado, día cerrado, tiempo imposible): no se reintenta
    if (r.status >= 400 && r.status < 500 && r.status !== 429) return { estado: 'rechazada' };
  } catch {
    // Sin conexión
  }
  return { estado: 'pendiente' };
}

/** Apunta una estrella al jugador; si no hay conexión queda pendiente */
export async function apuntarEstrella(jugador: Jugador, dia: number, nivel: Nivel, ms?: number): Promise<Envio> {
  const e: Pendiente = { jugador: jugador.id, dia, nivel, ...(ms !== undefined ? { ms } : {}) };
  const r = await mandar(e);
  if (r.estado === 'pendiente') guardar(CLAVE_PENDIENTES, [...leer<Pendiente[]>(CLAVE_PENDIENTES, []), e]);
  return r;
}

/** Manda las estrellas que se quedaron sin enviar */
export async function enviarPendientes() {
  const lista = leer<Pendiente[]>(CLAVE_PENDIENTES, []);
  if (!lista.length) return;
  const quedan: Pendiente[] = [];
  for (const e of lista) if ((await mandar(e)).estado === 'pendiente') quedan.push(e);
  guardar(CLAVE_PENDIENTES, quedan.length ? quedan : null);
}

/**
 * Manda lo pendiente y trae las estrellas y récords del jugador elegido. Lo que aún no se ha
 * podido mandar se suma, para no verlo desaparecer. Devuelve true si ha cambiado la copia;
 * sin conexión se queda la última. Si el jugador ya no existe (borrado), deja de estar elegido.
 */
export async function sincronizar(): Promise<boolean> {
  const j = jugadorActual();
  await enviarPendientes();
  if (!j) return false;
  let datos: { estrellas: Record<string, Nivel[]>; records: Record<string, number> };
  try {
    const r = await fetch(`${API}/estrellas?jugador=${j.id}`, { credentials: 'same-origin' });
    if (r.status === 404) {
      if (jugadorActual()?.id === j.id) elegirJugador(null);
      return true;
    }
    if (!r.ok) return false;
    datos = await r.json();
  } catch {
    return false;
  }
  if (jugadorActual()?.id !== j.id) return false; // Han cambiado de jugador mientras tanto
  const { estrellas, records } = datos;
  for (const p of leer<Pendiente[]>(CLAVE_PENDIENTES, [])) {
    if (p.jugador !== j.id) continue;
    const lista = (estrellas[p.dia] ??= []);
    if (!lista.includes(p.nivel)) lista.push(p.nivel);
    if (p.ms !== undefined && (records[p.dia] === undefined || p.ms < records[p.dia])) records[p.dia] = p.ms;
  }
  guardarProgreso(j.id, estrellas, records);
  return true;
}

// ---------- Ventana "¿Quién eres?" ----------

const EMOJIS_POR_DEFECTO = ['🦊', '🐧', '🐻', '🐰', '🦉', '🐱', '🐶', '🐥', '🐸', '🐼', '🦌', '🐯', '🎅', '🤶', '⛄', '🧝'];

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Pregunta quién juega. Devuelve el jugador elegido (y lo deja como actual) o null si cancelan */
export function preguntarJugador(): Promise<Jugador | null> {
  return new Promise((resolver) => {
    const d = document.createElement('dialog');
    d.className = 'premio jugadores';
    d.innerHTML = `
      <h2>¿Quién eres?</h2>
      <p class="jugadores__ayuda">Tus estrellas irán al ranking de la familia 🏆</p>
      <div class="jugadores__lista" role="group" aria-label="Jugadores"><p>Cargando…</p></div>
      <form class="jugadores__nuevo" hidden>
        <label>Tu nombre <input name="nombre" maxlength="20" autocomplete="given-name" required></label>
        <div class="jugadores__emojis" role="radiogroup" aria-label="Tu dibujo"></div>
        <p class="jugadores__error" hidden></p>
        <button type="submit" class="boton boton--grande">✅ ¡Listo!</button>
      </form>
      <div class="premio__botones">
        <button type="button" class="boton" data-accion="cancelar">Ahora no</button>
      </div>`;
    document.body.appendChild(d);
    const lista = d.querySelector<HTMLElement>('.jugadores__lista')!;
    const form = d.querySelector<HTMLFormElement>('.jugadores__nuevo')!;
    const cajaEmojis = d.querySelector<HTMLElement>('.jugadores__emojis')!;
    const error = d.querySelector<HTMLElement>('.jugadores__error')!;
    let emoji = '';

    const terminar = (j: Jugador | null) => {
      if (j) elegirJugador(j);
      d.close();
      d.remove();
      resolver(j);
    };
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      terminar(null);
    });
    d.querySelector('[data-accion="cancelar"]')!.addEventListener('click', () => terminar(null));

    const pintarEmojis = (emojis: string[], usados: Set<string>) => {
      const libres = emojis.filter((e) => !usados.has(e));
      const orden = [...libres, ...emojis.filter((e) => usados.has(e))];
      emoji = libres[0] ?? emojis[0];
      cajaEmojis.innerHTML = orden
        .map((e) => `<button type="button" class="jugadores__emoji" role="radio" aria-checked="${e === emoji}" data-emoji="${e}">${e}</button>`)
        .join('');
    };
    cajaEmojis.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-emoji]');
      if (!b) return;
      emoji = b.dataset.emoji!;
      cajaEmojis.querySelectorAll('[data-emoji]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    });

    const pintarLista = (jugadores: Jugador[]) => {
      const actual = jugadorActual();
      lista.innerHTML =
        jugadores
          .map(
            (j) =>
              `<button type="button" class="jugadores__jugador" data-id="${j.id}" aria-pressed="${j.id === actual?.id}">` +
              `<span aria-hidden="true">${escapar(j.emoji)}</span> ${escapar(j.nombre)}</button>`,
          )
          .join('') + '<button type="button" class="jugadores__jugador jugadores__jugador--nuevo" data-id="nuevo">➕ Soy nuevo</button>';
      lista.onclick = (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-id]');
        if (!b) return;
        if (b.dataset.id === 'nuevo') {
          lista.hidden = true;
          form.hidden = false;
          form.querySelector('input')!.focus();
          return;
        }
        terminar(jugadores.find((j) => j.id === Number(b.dataset.id))!);
      };
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nombre = (form.elements.namedItem('nombre') as HTMLInputElement).value.trim();
      if (!/^[\p{L}][\p{L} '’-]{0,19}$/u.test(nombre)) {
        error.textContent = 'Escribe solo tu nombre, con letras (hasta 20).';
        error.hidden = false;
        return;
      }
      try {
        terminar(await crearJugador(nombre, emoji));
      } catch (err) {
        const motivo = (err as Error).message;
        error.textContent =
          motivo === 'nombre'
            ? 'Ese nombre no vale, prueba con otro.'
            : motivo === 'lleno'
              ? 'Ya no caben más jugadores. Elige uno de la lista.'
              : 'No hay conexión. Prueba otra vez en un momento.';
        error.hidden = false;
      }
    });

    d.showModal();
    pedirJugadores()
      .then(({ jugadores, emojis }) => {
        pintarLista(jugadores);
        pintarEmojis(emojis, new Set(jugadores.map((j) => j.emoji)));
        // Nadie todavía: directamente al formulario
        if (!jugadores.length) {
          lista.hidden = true;
          form.hidden = false;
        }
      })
      .catch(() => {
        const actual = jugadorActual();
        pintarLista(actual ? [actual] : []);
        pintarEmojis(EMOJIS_POR_DEFECTO, new Set());
      });
  });
}
