/**
 * Ranking familiar de la edición navidad, en SQLite (node:sqlite, sin dependencias).
 *
 * - Un jugador es un nombre y un emoji. Sin contraseñas: la única protección es la clave
 *   familiar, que nginx comprueba antes de dejar pasar nada a esta API. Cualquiera de la
 *   familia puede apuntar una estrella a cualquier nombre (p. ej. los padres al peque).
 * - Una estrella por jugador, día y nivel. En el nivel mayor se guarda además el mejor tiempo.
 * - El servidor decide qué días están abiertos (hora de Madrid) y descarta tiempos
 *   imposibles (TIEMPO_MINIMO): se puede hacer trampa a mano, pero no por error.
 * - Nada más: ni IP, ni navegador, ni dispositivo.
 */
import { DatabaseSync } from 'node:sqlite';
import { dias, type Juego, type Nivel } from '../src/navidad/dias.ts';

/** Nombre: letras (con tildes), espacios, guion y apóstrofo; de 1 a 20 */
export const NOMBRE_RE = /^[\p{L}][\p{L} '’-]{0,19}$/u;
export const EMOJIS = ['🦊', '🐧', '🐻', '🐰', '🦉', '🐱', '🐶', '🦄', '🐸', '🐼', '🦌', '🐯', '🎅', '🤶', '⛄', '🧝'];
export const NIVELES: readonly Nivel[] = ['peque', 'mediano', 'mayor'];

/**
 * Tiempo mínimo (ms) del nivel mayor por juego: por debajo es imposible jugando de verdad.
 * Muy por debajo de una partida rápida; solo para que un fallo o un 0:00 no ensucie el ranking.
 *   simon     la melodía suena sola: 3+4+…+8 notas y pausas = 19,8 s antes de tocar nada
 *   atrapa    30 dibujos que caen como mucho uno cada ~0,34 s
 *   memory    24 cartas y la pausa de cada pareja, con una suerte imposible
 *   el resto  sin esperas obligadas: lo que se tarda en tocar o deslizar lo justo
 */
export const TIEMPO_MINIMO: Record<Juego, number> = {
  simon: 19_000,
  atrapa: 10_000,
  memory: 8_000,
  puzle: 5_000,
  sombras: 4_000,
  encuentra: 3_000,
  laberinto: 3_000,
  palabras: 3_000,
};
const TIEMPO_MAXIMO = 2 * 3600_000;

export interface Jugador {
  id: number;
  nombre: string;
  emoji: string;
}

export class NombreRepetido extends Error {
  jugador: Jugador;
  constructor(jugador: Jugador) {
    super('nombre repetido');
    this.jugador = jugador;
  }
}

export type Resultado =
  /** pieza: es la primera estrella de la familia ese día (destapa su pieza del regalo) */
  | { ok: true; nueva: boolean; record: boolean; pieza: boolean }
  | { ok: false; error: 'jugador' | 'dia' | 'cerrado' | 'nivel' | 'tiempo' };

/** Nombre sin tildes ni mayúsculas ni espacios de más, para no repetir "Ana" y "ana " */
export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Fecha AAAA-MM-DD en Madrid (o NAVIDAD_FECHA, para la vista previa) */
export function fechaHoy(ahora = new Date()): string {
  const fija = process.env.NAVIDAD_FECHA;
  if (fija && /^\d{4}-\d{2}-\d{2}$/.test(fija)) return fija;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(ahora);
}

/** Último día abierto (0 = aún no ha empezado), igual que $navidad_hoy en nginx */
export function diaHoy(fecha = fechaHoy()): number {
  return dias.filter((d) => d.fecha <= fecha).length;
}

export function abrir(ruta: string): DatabaseSync {
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS jugadores (
      id      INTEGER PRIMARY KEY,
      nombre  TEXT NOT NULL,
      clave   TEXT NOT NULL UNIQUE,  -- nombre normalizado
      emoji   TEXT NOT NULL,
      creado  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS estrellas (
      jugador INTEGER NOT NULL REFERENCES jugadores(id) ON DELETE CASCADE,
      dia     INTEGER NOT NULL,
      nivel   TEXT NOT NULL,
      ms      INTEGER,               -- mejor tiempo (solo nivel mayor)
      cuando  TEXT NOT NULL,         -- cuándo se ganó o se mejoró el tiempo
      PRIMARY KEY (jugador, dia, nivel)
    );
  `);
  return db;
}

export function jugadores(db: DatabaseSync): Jugador[] {
  return db.prepare('SELECT id, nombre, emoji FROM jugadores ORDER BY clave').all() as unknown as Jugador[];
}

export function jugador(db: DatabaseSync, id: number): Jugador | undefined {
  return db.prepare('SELECT id, nombre, emoji FROM jugadores WHERE id = ?').get(id) as Jugador | undefined;
}

/** Crea un jugador. Lanza NombreRepetido (con el que ya existe) si el nombre está cogido */
export function crearJugador(db: DatabaseSync, nombre: string, emoji: string): Jugador {
  nombre = nombre.replace(/\s+/g, ' ').trim();
  if (!NOMBRE_RE.test(nombre)) throw new RangeError('nombre');
  if (!EMOJIS.includes(emoji)) throw new RangeError('emoji');
  const clave = normalizar(nombre);
  const existe = db.prepare('SELECT id, nombre, emoji FROM jugadores WHERE clave = ?').get(clave) as Jugador | undefined;
  if (existe) throw new NombreRepetido(existe);
  const r = db
    .prepare('INSERT INTO jugadores (nombre, clave, emoji, creado) VALUES (?, ?, ?, ?)')
    .run(nombre, clave, emoji, new Date().toISOString());
  return { id: Number(r.lastInsertRowid), nombre, emoji };
}

export function renombrar(db: DatabaseSync, id: number, nombre: string, emoji?: string): boolean {
  nombre = nombre.replace(/\s+/g, ' ').trim();
  if (!NOMBRE_RE.test(nombre)) throw new RangeError('nombre');
  if (emoji !== undefined && !EMOJIS.includes(emoji)) throw new RangeError('emoji');
  const otro = db.prepare('SELECT id, nombre, emoji FROM jugadores WHERE clave = ? AND id != ?').get(normalizar(nombre), id) as
    | Jugador
    | undefined;
  if (otro) throw new NombreRepetido(otro);
  const r = db
    .prepare('UPDATE jugadores SET nombre = ?, clave = ?, emoji = coalesce(?, emoji) WHERE id = ?')
    .run(nombre, normalizar(nombre), emoji ?? null, id);
  return r.changes > 0;
}

export function borrarJugador(db: DatabaseSync, id: number): boolean {
  return db.prepare('DELETE FROM jugadores WHERE id = ?').run(id).changes > 0;
}

/** Apunta una estrella. En el nivel mayor, ms es obligatorio y se queda el mejor */
export function apuntar(db: DatabaseSync, idJugador: number, dia: number, nivel: string, ms?: number, hoy = diaHoy()): Resultado {
  if (!jugador(db, idJugador)) return { ok: false, error: 'jugador' };
  const d = dias.find((x) => x.n === dia);
  if (!d) return { ok: false, error: 'dia' };
  if (dia > hoy) return { ok: false, error: 'cerrado' };
  if (!NIVELES.includes(nivel as Nivel)) return { ok: false, error: 'nivel' };
  if (nivel === 'mayor') {
    if (!Number.isInteger(ms) || ms! < TIEMPO_MINIMO[d.juego] || ms! > TIEMPO_MAXIMO) return { ok: false, error: 'tiempo' };
  } else {
    ms = undefined;
  }

  const antes = db.prepare('SELECT ms FROM estrellas WHERE jugador = ? AND dia = ? AND nivel = ?').get(idJugador, dia, nivel) as
    | { ms: number | null }
    | undefined;
  const mejorDelDia = (
    db.prepare("SELECT min(ms) AS ms FROM estrellas WHERE dia = ? AND nivel = 'mayor'").get(dia) as { ms: number | null }
  ).ms;
  const diaVacio = !antes && !db.prepare('SELECT 1 FROM estrellas WHERE dia = ? LIMIT 1').get(dia);
  const ahora = new Date().toISOString();
  if (!antes) {
    db.prepare('INSERT INTO estrellas (jugador, dia, nivel, ms, cuando) VALUES (?, ?, ?, ?, ?)').run(idJugador, dia, nivel, ms ?? null, ahora);
  } else if (ms !== undefined && (antes.ms === null || ms < antes.ms)) {
    db.prepare('UPDATE estrellas SET ms = ?, cuando = ? WHERE jugador = ? AND dia = ? AND nivel = ?').run(ms, ahora, idJugador, dia, nivel);
  }
  const record = ms !== undefined && (mejorDelDia === null || ms < mejorDelDia);
  return { ok: true, nueva: !antes, record, pieza: diaVacio };
}

/** Estrellas (día -> niveles) y mejores tiempos (día -> ms) de un jugador, para verlas en cualquier dispositivo */
export interface Progreso {
  estrellas: Record<string, Nivel[]>;
  records: Record<string, number>;
}

export function progreso(db: DatabaseSync, idJugador: number): Progreso | undefined {
  if (!jugador(db, idJugador)) return undefined;
  const filas = db
    .prepare(`SELECT dia, nivel, ms FROM estrellas WHERE jugador = ?
        ORDER BY dia, CASE nivel WHEN 'peque' THEN 0 WHEN 'mediano' THEN 1 ELSE 2 END`)
    .all(idJugador) as unknown as Array<{ dia: number; nivel: Nivel; ms: number | null }>;
  const p: Progreso = { estrellas: {}, records: {} };
  for (const f of filas) {
    (p.estrellas[f.dia] ??= []).push(f.nivel);
    if (f.ms !== null) p.records[f.dia] = f.ms;
  }
  return p;
}

export interface Ranking {
  hoy: number;
  jugadores: Array<Jugador & { estrellas: number; peque: number; mediano: number; mayor: number }>;
  records: Array<{ dia: number; ms: number; jugador: Jugador }>;
}

export function ranking(db: DatabaseSync, hoy = diaHoy()): Ranking {
  const filas = db
    .prepare(
      `SELECT j.id, j.nombre, j.emoji,
              count(e.dia) AS estrellas,
              coalesce(sum(e.nivel = 'peque'), 0) AS peque,
              coalesce(sum(e.nivel = 'mediano'), 0) AS mediano,
              coalesce(sum(e.nivel = 'mayor'), 0) AS mayor
         FROM jugadores j LEFT JOIN estrellas e ON e.jugador = j.id
        GROUP BY j.id
       HAVING estrellas > 0
        ORDER BY estrellas DESC, mayor DESC, j.clave`,
    )
    .all() as unknown as Ranking['jugadores'];
  // El mejor tiempo de cada día (si empatan, el primero que lo hizo)
  const records = (
    db
      .prepare(
        `SELECT e.dia, e.ms, j.id, j.nombre, j.emoji FROM estrellas e JOIN jugadores j ON j.id = e.jugador
          WHERE e.nivel = 'mayor' AND e.ms IS NOT NULL
          ORDER BY e.dia, e.ms, e.cuando`,
      )
      .all() as unknown as Array<{ dia: number; ms: number } & Jugador>
  )
    .filter((r, i, todos) => i === 0 || todos[i - 1].dia !== r.dia)
    .map(({ dia, ms, id, nombre, emoji }) => ({ dia, ms, jugador: { id, nombre, emoji } }));
  return { hoy, jugadores: filas.map((f) => ({ ...f })), records };
}
