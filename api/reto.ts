/**
 * Prueba de trabajo de la caja de contacto (lado de la API). El navegador la resuelve con
 * src/lib/pow.ts.
 *
 * - Reto: "<bits>.<caduca en s>.<24 hex al azar>", firmado con HMAC-SHA256 y una clave que se
 *   genera al arrancar (solo en memoria). Sin estado que guardar: al reiniciar, los retos viejos
 *   dejan de valer y el formulario pide otro sin que se note.
 * - Vale si la firma es buena, no ha caducado (CADUCA_S), no se ha usado antes y
 *   SHA-256(reto + ':' + nonce) empieza por <bits> ceros.
 * - BITS = 18: unos 262.000 intentos de media (0,3 s en un ordenador, 1-1,5 s en un móvil
 *   medido con el SHA-256 en JavaScript de la web), mientras se escribe el mensaje.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const BITS = 18;
export const CADUCA_S = 600;

const CLAVE = randomBytes(32);
/** Retos ya usados hasta que caducan (un reto, un mensaje) */
const usados = new Map<string, number>();

const firmar = (reto: string) => createHmac('sha256', CLAVE).update(reto).digest('base64url');

export function crearReto(ahora = Date.now(), bits = BITS) {
  const reto = `${bits}.${Math.floor(ahora / 1000) + CADUCA_S}.${randomBytes(12).toString('hex')}`;
  return { reto, firma: firmar(reto), bits };
}

function ceros(hash: Buffer): number {
  let n = 0;
  for (const byte of hash) {
    if (byte === 0) {
      n += 8;
      continue;
    }
    return n + Math.clz32(byte) - 24;
  }
  return n;
}

export type Comprobacion = 'ok' | 'datos' | 'firma' | 'caducado' | 'usado' | 'trabajo';

export function comprobarReto(d: { reto?: unknown; firma?: unknown; nonce?: unknown }, ahora = Date.now()): Comprobacion {
  const { reto, firma, nonce } = d;
  if (typeof reto !== 'string' || typeof firma !== 'string' || !Number.isSafeInteger(nonce) || (nonce as number) < 0) return 'datos';
  const m = /^(\d{1,2})\.(\d{10})\.[0-9a-f]{24}$/.exec(reto);
  if (!m) return 'datos';
  const esperada = Buffer.from(firmar(reto));
  const recibida = Buffer.from(firma);
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return 'firma';

  const caduca = Number(m[2]) * 1000;
  if (caduca <= ahora) return 'caducado';
  for (const [r, c] of usados) if (c <= ahora) usados.delete(r);
  if (usados.has(reto)) return 'usado';

  const hash = createHash('sha256').update(`${reto}:${nonce}`).digest();
  if (ceros(hash) < Number(m[1])) return 'trabajo';
  usados.set(reto, caduca);
  return 'ok';
}
