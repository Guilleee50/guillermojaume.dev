/**
 * portfolio-mensajes: envía a Discord los mensajes de la caja de contacto.
 *
 * Es la única pieza del portfolio con salida a Internet, y solo habla con el webhook de Discord
 * (WEBHOOK_RE). No recibe peticiones: lee la cola de mensajes.db cada VUELTA_MS.
 *
 *   node api/mensajes.ts           bucle de envío
 *   node api/mensajes.ts --salud   healthcheck: falla si no hay webhook, si Discord rechaza los
 *                                  envíos, si un mensaje lleva más de 15 min esperando o si el
 *                                  bucle se ha parado (la alerta ContenedorUnhealthy avisa)
 *   node api/mensajes.ts --lista   últimos 20 mensajes (mensajes.sh del homelab)
 *
 * El webhook es un secreto: se lee de un archivo (WEBHOOK_FILE), nunca del entorno.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { abrirMensajes, enviarPendientes, ultimos } from './contacto.ts';

const VUELTA_MS = 15_000;
const ESTADO = process.env.ESTADO_FILE ?? '/tmp/estado.json';
const MAX_ESPERA_MIN = 15;

interface Estado {
  ok: boolean;
  motivo: string;
  cuando: number;
}

function salud(): never {
  try {
    const e = JSON.parse(readFileSync(ESTADO, 'utf8')) as Estado;
    if (Date.now() - e.cuando > 4 * VUELTA_MS) throw new Error('el bucle no da vueltas');
    if (!e.ok) throw new Error(e.motivo);
    process.exit(0);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}

if (import.meta.main) {
  if (process.argv.includes('--salud')) salud();

  const db = abrirMensajes(process.env.MENSAJES_DB ?? '/data/mensajes.db');
  if (process.argv.includes('--lista')) {
    const filas = ultimos(db);
    if (!filas.length) console.log('No hay mensajes.');
    for (const m of filas.reverse()) {
      const estado = m.enviado ? 'enviado' : `EN COLA (${m.intentos} intentos${m.error ? ', ' + m.error : ''})`;
      console.log(`#${m.id}  ${m.creado}  ${m.nombre}${m.email ? ' <' + m.email + '>' : ''}  [${estado}]`);
      console.log('    ' + m.texto.replace(/\n/g, '\n    ') + '\n');
    }
    process.exit(0);
  }
  const archivo = process.env.WEBHOOK_FILE ?? '/run/secrets/discord_mensajes';
  const estado = (ok: boolean, motivo = '') => writeFileSync(ESTADO, JSON.stringify({ ok, motivo, cuando: Date.now() } satisfies Estado));
  let ultimoError = '';
  let parar = false;

  const vuelta = async () => {
    let webhook: string;
    try {
      webhook = readFileSync(archivo, 'utf8').trim(); // se relee: cambiarlo no exige reiniciar
    } catch {
      return estado(false, `sin webhook en ${archivo}`);
    }
    try {
      const r = await enviarPendientes(db, webhook);
      if (r.enviados) console.log(`Enviados a Discord: ${r.enviados}`);
      if (r.error && r.error !== ultimoError) console.error(`Discord no acepta el envío: ${r.error} (se reintentará)`);
      ultimoError = r.error ?? '';
      if (r.esperaMin > MAX_ESPERA_MIN) return estado(false, `un mensaje lleva ${r.esperaMin} min sin enviarse (${ultimoError || 'cupo por hora'})`);
      estado(!r.error, r.error ? `último envío fallido: ${r.error}` : '');
    } catch (e) {
      // Sin el webhook en el mensaje: si se cuela en un error, no debe acabar en los logs
      const motivo = (e instanceof Error ? e.message : String(e)).replace(/https:\/\/\S+/g, '[webhook]');
      console.error(motivo);
      estado(false, motivo);
    }
  };

  console.log('portfolio-mensajes: enviando la caja de contacto a Discord');
  process.on('SIGTERM', () => (parar = true));
  process.on('SIGINT', () => (parar = true));
  while (!parar) {
    await vuelta();
    for (let i = 0; i < VUELTA_MS / 500 && !parar; i++) await new Promise((r) => setTimeout(r, 500));
  }
  db.close();
}
