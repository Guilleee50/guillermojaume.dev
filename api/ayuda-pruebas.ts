// Ayudas para las pruebas de api/ (no se copia a la imagen)
import { createHash } from 'node:crypto';

/** Nonce válido de la prueba de trabajo, calculado con node:crypto (rápido) */
export function resolverNode(reto: string, bits: number): number {
  for (let n = 0; ; n++) {
    const h = createHash('sha256').update(`${reto}:${n}`).digest();
    if (h.readUInt32BE(0) >>> (32 - Math.min(bits, 32)) === 0) return n;
  }
}
