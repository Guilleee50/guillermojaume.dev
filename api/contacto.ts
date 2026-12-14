/**
 * Mensajes de la caja de contacto de la web, en su propia base SQLite (mensajes.db).
 *
 * - La API (server.ts, sin Internet) comprueba y guarda cada mensaje.
 * - portfolio-mensajes (mensajes.ts, la única pieza con salida a Internet) los lee de la misma
 *   base y los envía a un webhook de Discord. Si Discord falla, el mensaje espera en la cola.
 * - Se guarda solo lo que escribe la persona (nombre, email opcional y mensaje) y cuándo.
 *   Ni IP ni navegador. Todo se borra a los DIAS_GUARDADO días.
 */
import { DatabaseSync } from 'node:sqlite';

export const LIMITES = { nombre: 80, email: 254, textoMin: 10, textoMax: 2000 } as const;
/** Más de esto en una hora (sumando a todo el mundo) y la API deja de aceptar: 429 */
export const MAX_POR_HORA = 50;
/** Envíos a Discord por hora como mucho; los demás esperan en la cola */
export const ENVIOS_POR_HORA = 30;
/** Menos de esto entre que se ve el formulario y se envía: es un bot (se descarta sin decirlo) */
export const MS_MINIMO = 3000;
export const DIAS_GUARDADO = 90;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Caracteres de control salvo salto de línea y tabulador */
const CONTROL_RE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩]/g;

export function abrirMensajes(ruta: string): DatabaseSync {
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA journal_mode = WAL;    -- la API escribe y portfolio-mensajes lee a la vez
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS mensajes (
      id       INTEGER PRIMARY KEY,
      nombre   TEXT NOT NULL,
      email    TEXT,
      texto    TEXT NOT NULL,
      creado   TEXT NOT NULL,
      enviado  TEXT,               -- cuándo llegó a Discord (NULL: en la cola)
      intentos INTEGER NOT NULL DEFAULT 0,
      proximo  TEXT,               -- no reintentar antes de esto
      error    TEXT                -- último error al enviar
    );
    CREATE INDEX IF NOT EXISTS mensajes_cola ON mensajes (enviado, id);
    CREATE INDEX IF NOT EXISTS mensajes_creado ON mensajes (creado);  -- tope por hora, antes del reto
  `);
  return db;
}

const limpiar = (s: string) => s.normalize('NFC').replace(CONTROL_RE, '').replace(/\r\n?/g, '\n').trim();
const largo = (s: string) => [...s].length;

export type Guardado =
  | { ok: true; guardado: boolean } // guardado false: trampa o demasiado rápido (no se dice al bot)
  | { ok: false; error: 'nombre' | 'email' | 'texto' | 'datos' | 'lleno' | 'reto' };

/**
 * `prueba`: comprueba la prueba de trabajo (reto.ts). Va después de validar los campos, para que
 * corregir un email mal escrito no obligue a resolver otro reto.
 */
export function guardar(db: DatabaseSync, d: Record<string, unknown>, ahora = new Date(), prueba?: () => boolean): Guardado {
  if (typeof d.nombre !== 'string' || typeof d.texto !== 'string') return { ok: false, error: 'datos' };
  if (d.email !== undefined && d.email !== null && typeof d.email !== 'string') return { ok: false, error: 'datos' };
  // Campo trampa (invisible para las personas) o enviado al instante: un bot
  if (typeof d.web === 'string' && d.web !== '') return { ok: true, guardado: false };
  if (typeof d.ms !== 'number' || !Number.isFinite(d.ms) || d.ms < MS_MINIMO) return { ok: true, guardado: false };

  const nombre = limpiar(d.nombre).replace(/\s+/g, ' ');
  const email = limpiar((d.email as string | undefined) ?? '');
  const texto = limpiar(d.texto).replace(/\n{3,}/g, '\n\n');
  if (largo(nombre) < 1 || largo(nombre) > LIMITES.nombre) return { ok: false, error: 'nombre' };
  if (email && (email.length > LIMITES.email || !EMAIL_RE.test(email))) return { ok: false, error: 'email' };
  if (largo(texto) < LIMITES.textoMin || largo(texto) > LIMITES.textoMax) return { ok: false, error: 'texto' };

  const haceUnaHora = new Date(ahora.getTime() - 3600_000).toISOString();
  const { n } = db.prepare('SELECT count(*) AS n FROM mensajes WHERE creado > ?').get(haceUnaHora) as { n: number };
  if (n >= MAX_POR_HORA) return { ok: false, error: 'lleno' };
  if (prueba && !prueba()) return { ok: false, error: 'reto' };

  db.prepare('INSERT INTO mensajes (nombre, email, texto, creado) VALUES (?, ?, ?, ?)').run(
    nombre,
    email || null,
    texto,
    ahora.toISOString(),
  );
  return { ok: true, guardado: true };
}

/**
 * Texto de quien escribe, listo para Discord: sin formato (se escapa el markdown, así un
 * [texto](enlace) no puede esconder adónde lleva) y con los enlaces desactivados (hxxp://),
 * como se hace al compartir indicadores de compromiso. Las menciones las anula allowed_mentions.
 */
export function inerte(s: string): string {
  // Sin \b: con _https:// (el _ cuenta como letra) el enlace se quedaba vivo
  return s.replace(/http(s?):\/\//gi, 'hxxp$1://').replace(/[\\`*_~|>[\]()#<@-]/g, (c) => '\\' + c);
}

export interface Mensaje {
  id: number;
  nombre: string;
  email: string | null;
  texto: string;
  creado: string;
}

/** Cuerpo del webhook de Discord para un mensaje */
export function paraDiscord(m: Mensaje) {
  return {
    username: 'guillermojaume.dev',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: 'Mensaje nuevo desde la web',
        description: inerte(m.texto),
        color: 0x22d3ee,
        fields: [
          { name: 'Nombre', value: inerte(m.nombre), inline: true },
          { name: 'Email', value: m.email ? inerte(m.email) : '(no lo ha puesto)', inline: true },
        ],
        footer: { text: `Mensaje nº ${m.id}` },
        timestamp: m.creado,
      },
    ],
  };
}

/** Solo webhooks de Discord: es el único sitio al que portfolio-mensajes envía nada */
export const WEBHOOK_RE = /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d{5,25}\/[\w-]{20,100}$/;

export interface Envio {
  enviados: number;
  /** Último fallo en esta vuelta, si lo hubo */
  error?: string;
  /** Minutos que lleva esperando el mensaje más antiguo de la cola (0 si está vacía) */
  esperaMin: number;
}

/**
 * Envía los mensajes pendientes (como mucho ENVIOS_POR_HORA por hora) y borra los que tienen
 * más de DIAS_GUARDADO días. Un fallo no pierde el mensaje: se reintenta más tarde.
 */
export async function enviarPendientes(
  db: DatabaseSync,
  webhook: string,
  enviar: typeof fetch = fetch,
  ahora = () => new Date(),
): Promise<Envio> {
  if (!WEBHOOK_RE.test(webhook)) throw new Error('webhook no válido: debe ser https://discord.com/api/webhooks/...');
  const t = ahora();
  db.prepare('DELETE FROM mensajes WHERE creado < ?').run(new Date(t.getTime() - DIAS_GUARDADO * 86400_000).toISOString());

  const haceUnaHora = new Date(t.getTime() - 3600_000).toISOString();
  const { n } = db.prepare('SELECT count(*) AS n FROM mensajes WHERE enviado > ?').get(haceUnaHora) as { n: number };
  const cupo = Math.max(0, Math.min(5, ENVIOS_POR_HORA - n));
  const pendientes = db
    .prepare(
      'SELECT id, nombre, email, texto, creado FROM mensajes WHERE enviado IS NULL AND (proximo IS NULL OR proximo <= ?) ORDER BY id LIMIT ?',
    )
    .all(t.toISOString(), cupo) as unknown as Mensaje[];

  let enviados = 0;
  let error: string | undefined;
  for (const m of pendientes) {
    let motivo: string;
    let esperaS: number;
    try {
      const r = await enviar(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(paraDiscord(m)),
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      });
      if (r.ok) {
        db.prepare('UPDATE mensajes SET enviado = ?, error = NULL, proximo = NULL WHERE id = ?').run(ahora().toISOString(), m.id);
        enviados++;
        continue;
      }
      motivo = `HTTP ${r.status}`;
      // 429: Discord dice cuántos segundos esperar
      const retry = r.status === 429 ? Number((await r.json().catch(() => ({})) as { retry_after?: number }).retry_after) : NaN;
      esperaS = Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : 0;
    } catch (e) {
      motivo = e instanceof Error ? e.message : String(e);
      esperaS = 0;
    }
    const { intentos } = db.prepare('UPDATE mensajes SET intentos = intentos + 1 WHERE id = ? RETURNING intentos').get(m.id) as {
      intentos: number;
    };
    // Espera creciente: 1, 2, 4... minutos, hasta 1 h
    const espera = Math.max(esperaS, Math.min(3600, 60 * 2 ** (intentos - 1)));
    db.prepare('UPDATE mensajes SET error = ?, proximo = ? WHERE id = ?').run(
      motivo,
      new Date(ahora().getTime() + espera * 1000).toISOString(),
      m.id,
    );
    error = motivo;
    break; // si Discord falla con uno, fallará con el resto: se prueba en la siguiente vuelta
  }

  const viejo = db.prepare('SELECT min(creado) AS c FROM mensajes WHERE enviado IS NULL').get() as { c: string | null };
  const esperaMin = viejo.c ? Math.floor((ahora().getTime() - Date.parse(viejo.c)) / 60_000) : 0;
  return { enviados, error, esperaMin };
}

export interface Fila extends Mensaje {
  enviado: string | null;
  intentos: number;
  error: string | null;
}

/** Últimos mensajes, para mensajes.sh (por si Discord no funciona) */
export function ultimos(db: DatabaseSync, cuantos = 20): Fila[] {
  return db
    .prepare('SELECT id, nombre, email, texto, creado, enviado, intentos, error FROM mensajes ORDER BY id DESC LIMIT ?')
    .all(cuantos) as unknown as Fila[];
}
