/**
 * Ranking familiar de la edición navidad, en SQLite (node:sqlite, sin dependencias).
 *
 * - Un jugador es un nombre y un emoji. Sin contraseñas: la única protección es la clave
 *   familiar, que nginx comprueba antes de dejar pasar nada a esta API. Cualquiera de la
 *   familia puede apuntar una estrella a cualquier nombre (p. ej. los padres al peque).
 * - Una estrella por jugador, día y nivel. En el nivel mayor se guarda además el mejor tiempo
 *   (ms) y el mejor hecho dentro del plazo del día (ms_plazo), que es el que da puntos.
 * - Clasificación (ranking): solo nivel mayor. Cada día, 100 puntos al mejor tiempo y
 *   PUNTOS_POR_CIENTO menos por cada 1 % más lento; un día da puntos en su fecha y los dos
 *   siguientes (DIAS_PLAZO). Después sigue dando estrella y récord, pero no puntos.
 * - El servidor decide qué días están abiertos (hora de Madrid) y descarta tiempos
 *   imposibles (TIEMPO_MINIMO): se puede hacer trampa a mano, pero no por error.
 * - Nada más: ni IP, ni navegador, ni dispositivo.
 */
import { DatabaseSync } from 'node:sqlite';
import { dias, type Juego, type Nivel } from '../src/navidad/dias.ts';

/** Nombre: letras (con tildes), espacios, guion y apóstrofo; de 1 a 20 */
export const NOMBRE_RE = /^[\p{L}][\p{L} '’-]{0,19}$/u;
export const EMOJIS = ['🦊', '🐧', '🐻', '🐰', '🦉', '🐱', '🐶', '🐥', '🐸', '🐼', '🦌', '🐯', '🎅', '🤶', '⛄', '🧝'];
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

/**
 * Jugadores como mucho: la familia es mucho menos. Con la clave filtrada, alguien podría crear
 * miles y cada petición del ranking tardaría segundos en el único proceso de la API, que también
 * atiende la caja de contacto. Pasado el tope, crearJugador lanza RangeError('lleno').
 */
export const MAX_JUGADORES = 50;

/** Un día da puntos en su fecha y los DIAS_PLAZO - 1 siguientes (hora de Madrid) */
export const DIAS_PLAZO = 3;
/** Puntos que se pierden por cada 1 % más lento que el mejor tiempo del día */
export const PUNTOS_POR_CIENTO = 2;
const PRIMER_DIA = Date.UTC(2026, 11, 13);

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

/** Fecha AAAA-MM-DD en Madrid de un instante */
export const fechaMadrid = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d);

/** Fecha AAAA-MM-DD en Madrid (o NAVIDAD_FECHA, para la vista previa) */
export function fechaHoy(ahora = new Date()): string {
  const fija = process.env.NAVIDAD_FECHA;
  if (fija && /^\d{4}-\d{2}-\d{2}$/.test(fija)) return fija;
  return fechaMadrid(ahora);
}

/** Día del calendario de una fecha, sin tope: 1 = 13 dic, 25 = 6 ene, 26 = 7 ene (0 = antes) */
export function diaCalendario(fecha = fechaHoy()): number {
  const [a, m, d] = fecha.split('-').map(Number);
  return Math.max(0, Math.floor((Date.UTC(a, m - 1, d) - PRIMER_DIA) / 86_400_000) + 1);
}

/** ¿El día `dia` da puntos el día del calendario `hoy`? */
export const enPlazo = (dia: number, hoy: number) => hoy >= dia && hoy < dia + DIAS_PLAZO;

/** Puntos de un tiempo: 100 el mejor del día, PUNTOS_POR_CIENTO menos por cada 1 % más lento */
export const puntosDelDia = (ms: number, mejor: number) =>
  Math.max(0, Math.round(100 - PUNTOS_POR_CIENTO * 100 * (ms / mejor - 1)));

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
  // Mejor tiempo dentro del plazo del día (añadida el 14 dic con la edición en marcha). Solo
  // añade la columna y la rellena con los tiempos ya guardados que se hicieron dentro de plazo
  // (fecha de "cuando" en Madrid): no borra ni cambia nada de lo que había.
  const columnas = db.prepare("SELECT name FROM pragma_table_info('estrellas')").all() as Array<{ name: string }>;
  if (!columnas.some((c) => c.name === 'ms_plazo')) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE estrellas ADD COLUMN ms_plazo INTEGER');
      const filas = db.prepare('SELECT rowid AS id, dia, ms, cuando FROM estrellas WHERE ms IS NOT NULL').all() as Array<{
        id: number;
        dia: number;
        ms: number;
        cuando: string;
      }>;
      const poner = db.prepare('UPDATE estrellas SET ms_plazo = ms WHERE rowid = ?');
      for (const f of filas) if (enPlazo(f.dia, diaCalendario(fechaMadrid(new Date(f.cuando))))) poner.run(f.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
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
  const { n } = db.prepare('SELECT count(*) AS n FROM jugadores').get() as { n: number };
  if (n >= MAX_JUGADORES) throw new RangeError('lleno');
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

/**
 * Apunta una estrella. En el nivel mayor, ms es obligatorio y se queda el mejor; si el día está
 * en plazo, también como ms_plazo (el que da puntos). hoy: día del calendario (diaCalendario)
 */
export function apuntar(db: DatabaseSync, idJugador: number, dia: number, nivel: string, ms?: number, hoy = diaCalendario()): Resultado {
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

  const antes = db.prepare('SELECT ms, ms_plazo FROM estrellas WHERE jugador = ? AND dia = ? AND nivel = ?').get(idJugador, dia, nivel) as
    | { ms: number | null; ms_plazo: number | null }
    | undefined;
  const plazo = ms !== undefined && enPlazo(dia, hoy) ? ms : null;
  const mejorDelDia = (
    db.prepare("SELECT min(ms) AS ms FROM estrellas WHERE dia = ? AND nivel = 'mayor'").get(dia) as { ms: number | null }
  ).ms;
  const diaVacio = !antes && !db.prepare('SELECT 1 FROM estrellas WHERE dia = ? LIMIT 1').get(dia);
  const ahora = new Date().toISOString();
  if (!antes) {
    db.prepare('INSERT INTO estrellas (jugador, dia, nivel, ms, ms_plazo, cuando) VALUES (?, ?, ?, ?, ?, ?)').run(
      idJugador, dia, nivel, ms ?? null, plazo, ahora,
    );
  } else if (ms !== undefined && (antes.ms === null || ms < antes.ms)) {
    // Un tiempo mejor dentro de plazo mejora los dos; fuera de plazo, solo el récord
    const nuevoPlazo = plazo !== null && (antes.ms_plazo === null || plazo < antes.ms_plazo) ? plazo : antes.ms_plazo;
    db.prepare('UPDATE estrellas SET ms = ?, ms_plazo = ?, cuando = ? WHERE jugador = ? AND dia = ? AND nivel = ?').run(
      ms, nuevoPlazo, ahora, idJugador, dia, nivel,
    );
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
  /** Último día abierto (0 = aún no ha empezado; 25 a partir de Reyes) */
  hoy: number;
  /** Días que da puntos cada día (el suyo y los siguientes) */
  plazo: number;
  /** Clasificación por puntos (solo nivel mayor, tiempos dentro de plazo) */
  clasificacion: Array<Jugador & { puesto: number; puntos: number; victorias: number; dias: number }>;
  /** Cada día abierto, del primero al último: si aún da puntos y los 3 mejores */
  dias: Array<{ dia: number; provisional: boolean; jugadores: number; top: Array<{ jugador: Jugador; ms: number; puntos: number }> }>;
  /** El mejor tiempo de cada día, también fuera de plazo */
  records: Array<{ dia: number; ms: number; jugador: Jugador }>;
  /** Estrellas de los tres niveles (progreso personal; no cuentan para la clasificación) */
  estrellas: Array<Jugador & { estrellas: number; peque: number; mediano: number; mayor: number }>;
}

type FilaTiempo = { dia: number; ms: number } & Jugador;
const jugadorDe = ({ id, nombre, emoji }: Jugador): Jugador => ({ id, nombre, emoji });

/** hoy: día del calendario (diaCalendario), sin tope */
export function ranking(db: DatabaseSync, hoy = diaCalendario()): Ranking {
  const abierto = Math.min(hoy, dias.length);
  const estrellas = db
    .prepare(
      `SELECT j.id, j.nombre, j.emoji,
              count(e.dia) AS estrellas,
              coalesce(sum(e.nivel = 'peque'), 0) AS peque,
              coalesce(sum(e.nivel = 'mediano'), 0) AS mediano,
              coalesce(sum(e.nivel = 'mayor'), 0) AS mayor
         FROM jugadores j LEFT JOIN estrellas e ON e.jugador = j.id AND e.dia <= ?
        GROUP BY j.id
       HAVING estrellas > 0
        ORDER BY estrellas DESC, mayor DESC, j.clave`,
    )
    .all(abierto) as unknown as Ranking['estrellas'];

  // Tiempos de un día ordenados (si empatan, el primero que lo hizo)
  const tiempos = (columna: 'ms' | 'ms_plazo') =>
    db
      .prepare(
        `SELECT e.dia, e.${columna} AS ms, j.id, j.nombre, j.emoji FROM estrellas e JOIN jugadores j ON j.id = e.jugador
          WHERE e.nivel = 'mayor' AND e.${columna} IS NOT NULL AND e.dia <= ?
          ORDER BY e.dia, e.${columna}, e.cuando`,
      )
      .all(abierto) as unknown as FilaTiempo[];

  const records = tiempos('ms')
    .filter((r, i, todos) => i === 0 || todos[i - 1].dia !== r.dia)
    .map((r) => ({ dia: r.dia, ms: r.ms, jugador: jugadorDe(r) }));

  // Puntos de cada día con los tiempos dentro de plazo
  const porDia = new Map<number, FilaTiempo[]>();
  for (const f of tiempos('ms_plazo')) {
    const filas = porDia.get(f.dia);
    if (filas) filas.push(f);
    else porDia.set(f.dia, [f]);
  }
  const total = new Map<number, Ranking['clasificacion'][number]>();
  const listaDias: Ranking['dias'] = [];
  for (let dia = 1; dia <= abierto; dia++) {
    const filas = porDia.get(dia) ?? [];
    const mejor = filas[0]?.ms;
    const top: Ranking['dias'][number]['top'] = [];
    for (const f of filas) {
      const puntos = puntosDelDia(f.ms, mejor);
      if (top.length < 3) top.push({ jugador: jugadorDe(f), ms: f.ms, puntos });
      const t = total.get(f.id) ?? { ...jugadorDe(f), puesto: 0, puntos: 0, victorias: 0, dias: 0 };
      t.puntos += puntos;
      t.dias++;
      if (f.ms === mejor) t.victorias++;
      total.set(f.id, t);
    }
    listaDias.push({ dia, provisional: enPlazo(dia, hoy), jugadores: filas.length, top });
  }
  // Más puntos; si empatan, más días ganados; si siguen empatados, comparten puesto
  const clasificacion = [...total.values()].sort(
    (a, b) => b.puntos - a.puntos || b.victorias - a.victorias || a.nombre.localeCompare(b.nombre, 'es'),
  );
  clasificacion.forEach((j, i) => {
    const prev = clasificacion[i - 1];
    j.puesto = prev && prev.puntos === j.puntos && prev.victorias === j.victorias ? prev.puesto : i + 1;
  });

  return { hoy: abierto, plazo: DIAS_PLAZO, clasificacion, dias: listaDias, records, estrellas: estrellas.map((f) => ({ ...f })) };
}
