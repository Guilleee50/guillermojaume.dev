/**
 * API del ranking de la edición navidad. Solo la ve el nginx de la web (red Docker interna,
 * sin salida a Internet), y nginx solo le pasa /navidad/api/ con la clave familiar.
 *
 *   GET  /navidad/api/jugadores   [{id, nombre, emoji}]
 *   POST /navidad/api/jugadores   {nombre, emoji} -> 201 jugador; 409 {jugador} si el nombre existe
 *   POST /navidad/api/estrellas   {jugador, dia, nivel, ms?} -> 200 {nueva, record, pieza};
 *                                 403 día aún cerrado, 404 jugador, 400 lo demás
 *   GET  /navidad/api/estrellas?jugador=N  {estrellas: {dia: [niveles]}, records: {dia: ms}}; 404 jugador
 *   GET  /navidad/api/regalo      {total, lado, destapados: [días], foto: {version, ancho, alto, orden} | null}
 *   GET  /navidad/api/regalo/pieza/N  JPEG de la pieza del día N si está destapado; 403 si no, 404 sin foto
 *   GET  /navidad/api/ranking     {hoy, plazo, clasificacion, dias: [{dia, provisional, top}], records, estrellas}
 *   GET  /api/contacto/reto       {reto, firma, bits}: prueba de trabajo para enviar (reto.ts)
 *   POST /api/contacto            {nombre, email?, texto, ms, web, reto, firma, nonce} -> 201;
 *                                 400 {error} (error 'reto': pedir otro y resolverlo); 429 lleno
 *                                 (caja de contacto, pública: nginx la limita por IP; contacto.ts)
 *   GET  /salud                   healthcheck del contenedor
 *
 * Los POST solo se aceptan desde la propia web: JSON (otra web no puede mandarlo sin
 * permiso CORS, que no damos) y, si el navegador lo dice, Sec-Fetch-Site same-origin.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { abrir, apuntar, crearJugador, diaHoy, EMOJIS, jugadores, NombreRepetido, progreso, ranking } from './db.ts';
import { estadoRegalo, pieza } from './regalo.ts';
import { abrirMensajes, guardar } from './contacto.ts';
import { comprobarReto, crearReto } from './reto.ts';

const MAX_BODY = 1024;
/** La caja de contacto admite 2000 caracteres (hasta 4 bytes cada uno, más el JSON) */
const MAX_BODY_CONTACTO = 10 * 1024;

function enviar(res: ServerResponse, status: number, body?: unknown) {
  const json = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'Cache-Control': 'no-store', ...(json ? { 'Content-Type': 'application/json' } : {}) });
  res.end(json);
}

/** POST de la propia web con JSON; si no, null */
async function leerJson(req: IncomingMessage, max = MAX_BODY): Promise<Record<string, unknown> | null> {
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') return null;
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return null;
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > max) return null;
  }
  try {
    const data = JSON.parse(body || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export function manejador(db: DatabaseSync, dirRegalo = process.env.REGALO_DIR ?? '/regalo', mensajes?: DatabaseSync) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const [ruta, consulta = ''] = (req.url ?? '').split('?', 2);
    const metodo = req.method ?? '';
    try {
      if (ruta === '/salud') return enviar(res, 200, { ok: true });

      if (ruta === '/api/contacto/reto' && metodo === 'GET') return enviar(res, 200, crearReto());

      if (ruta === '/api/contacto' && metodo === 'POST') {
        if (!mensajes) return enviar(res, 503, { error: 'sin-base' });
        const d = await leerJson(req, MAX_BODY_CONTACTO);
        if (!d) return enviar(res, 400, { error: 'datos' });
        const r = guardar(mensajes, d, new Date(), () => comprobarReto(d) === 'ok');
        if (r.ok) return enviar(res, 201, { ok: true });
        return enviar(res, r.error === 'lleno' ? 429 : 400, { error: r.error });
      }

      if (ruta === '/navidad/api/jugadores' && metodo === 'GET') return enviar(res, 200, { jugadores: jugadores(db), emojis: EMOJIS });

      if (ruta === '/navidad/api/jugadores' && metodo === 'POST') {
        const d = await leerJson(req);
        if (!d || typeof d.nombre !== 'string' || typeof d.emoji !== 'string') return enviar(res, 400, { error: 'datos' });
        try {
          return enviar(res, 201, { jugador: crearJugador(db, d.nombre, d.emoji) });
        } catch (e) {
          if (e instanceof NombreRepetido) return enviar(res, 409, { error: 'repetido', jugador: e.jugador });
          if (e instanceof RangeError) return enviar(res, e.message === 'lleno' ? 403 : 400, { error: e.message });
          throw e;
        }
      }

      if (ruta === '/navidad/api/estrellas' && metodo === 'POST') {
        const d = await leerJson(req);
        if (!d || !Number.isInteger(d.jugador) || !Number.isInteger(d.dia) || typeof d.nivel !== 'string')
          return enviar(res, 400, { error: 'datos' });
        const ms = d.ms === undefined || d.ms === null ? undefined : Number(d.ms);
        const r = apuntar(db, d.jugador as number, d.dia as number, d.nivel, ms);
        if (r.ok) return enviar(res, 200, { nueva: r.nueva, record: r.record, pieza: r.pieza });
        return enviar(res, r.error === 'cerrado' ? 403 : r.error === 'jugador' ? 404 : 400, { error: r.error });
      }

      if (ruta === '/navidad/api/estrellas' && metodo === 'GET') {
        const id = new URLSearchParams(consulta).get('jugador') ?? '';
        if (!/^\d{1,9}$/.test(id)) return enviar(res, 400, { error: 'datos' });
        const p = progreso(db, Number(id));
        return p ? enviar(res, 200, p) : enviar(res, 404, { error: 'jugador' });
      }

      if (ruta === '/navidad/api/regalo' && metodo === 'GET') return enviar(res, 200, estadoRegalo(db, dirRegalo, diaHoy()));

      const p = /^\/navidad\/api\/regalo\/pieza\/([1-9]|1\d|2[0-5])$/.exec(ruta);
      if (p && metodo === 'GET') {
        const r = pieza(db, dirRegalo, Number(p[1]), diaHoy());
        if (r === 'cerrada') return enviar(res, 403, { error: 'cerrada' });
        if (r === 'sin-foto') return enviar(res, 404, { error: 'sin-foto' });
        // La URL lleva ?v=<versión de la foto>: el navegador puede guardarla (solo él, no Cloudflare)
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': r.length, 'Cache-Control': 'private, max-age=2592000' });
        return res.end(r);
      }

      if (ruta === '/navidad/api/ranking' && metodo === 'GET') return enviar(res, 200, ranking(db));

      return enviar(res, 404, { error: 'ruta' });
    } catch (e) {
      console.error(e);
      if (!res.headersSent) enviar(res, 500, { error: 'interno' });
    }
  };
}

if (import.meta.main) {
  const db = abrir(process.env.NAVIDAD_DB ?? '/data/navidad.db');
  // Sin base de mensajes (p. ej. disco de solo lectura), el ranking sigue y /api/contacto da 503
  let mensajes: DatabaseSync | undefined;
  try {
    mensajes = abrirMensajes(process.env.MENSAJES_DB ?? '/data/mensajes.db');
  } catch (e) {
    console.error('Caja de contacto desactivada: no se puede abrir mensajes.db:', e instanceof Error ? e.message : e);
  }
  const servidor = createServer(manejador(db, undefined, mensajes));
  servidor.listen(8082, () => console.log('Ranking de navidad en :8082'));
  const salir = () => servidor.close(() => (db.close(), mensajes?.close(), process.exit(0)));
  process.on('SIGTERM', salir);
  process.on('SIGINT', salir);
}
