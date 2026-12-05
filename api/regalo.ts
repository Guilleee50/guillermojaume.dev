/**
 * Imagen sorpresa de la edición navidad (en el código, "regalo"): un dibujo dividido en 25 piezas (5×5),
 * una por día del calendario. La pieza del día N se destapa cuando alguien de la familia gana
 * una estrella ese día (cualquier nivel); los días perdidos se recuperan jugándolos después.
 * Con las 25, la imagen está completa.
 *
 * La imagen nunca está en el repo (es público: sería destripar la sorpresa): la prepara regalo.sh del homelab en un directorio
 * montado en solo lectura (REGALO_DIR, /regalo):
 *   meta.json            {version, ancho, alto, orden}  orden[n-1] = posición (0-24) de la pieza del día n
 *   pieza-00.jpg … 24    las piezas, por posición (fila a fila)
 * Una pieza solo se entrega si su día está destapado: las demás no se pueden descargar.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { dias } from '../src/navidad/dias.ts';

export const LADO = 5;
if (dias.length !== LADO * LADO) throw new Error(`El regalo necesita ${LADO * LADO} días y hay ${dias.length}`);

export interface Meta {
  version: string;
  ancho: number;
  alto: number;
  orden: number[];
}

export interface EstadoRegalo {
  total: number;
  lado: number;
  /** Días con alguna estrella de la familia (su pieza está destapada) */
  destapados: number[];
  /** null si aún no hay foto preparada */
  foto: Meta | null;
}

/** meta.json válido, o null si no hay foto (o está mal) */
export function leerMeta(dir: string): Meta | null {
  try {
    const m = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    const entero = (x: unknown, max: number) => Number.isInteger(x) && (x as number) > 0 && (x as number) <= max;
    const orden = m?.orden;
    if (
      typeof m?.version !== 'string' ||
      !/^[a-z0-9]{1,32}$/.test(m.version) ||
      !entero(m.ancho, 10_000) ||
      !entero(m.alto, 10_000) ||
      !Array.isArray(orden) ||
      orden.length !== LADO * LADO ||
      [...orden].sort((a, b) => a - b).some((x, i) => x !== i)
    )
      return null;
    return { version: m.version, ancho: m.ancho, alto: m.alto, orden };
  } catch {
    return null;
  }
}

export function diasDestapados(db: DatabaseSync, hoy: number): number[] {
  return (db.prepare('SELECT DISTINCT dia FROM estrellas WHERE dia <= ? ORDER BY dia').all(hoy) as Array<{ dia: number }>).map(
    (f) => f.dia,
  );
}

export function estadoRegalo(db: DatabaseSync, dir: string, hoy: number): EstadoRegalo {
  return { total: LADO * LADO, lado: LADO, destapados: diasDestapados(db, hoy), foto: leerMeta(dir) };
}

/** La pieza del día (JPEG), 'cerrada' si su día no está destapado o 'sin-foto' */
export function pieza(db: DatabaseSync, dir: string, dia: number, hoy: number): Buffer | 'cerrada' | 'sin-foto' {
  if (!diasDestapados(db, hoy).includes(dia)) return 'cerrada';
  const meta = leerMeta(dir);
  if (!meta) return 'sin-foto';
  try {
    return readFileSync(join(dir, `pieza-${String(meta.orden[dia - 1]).padStart(2, '0')}.jpg`));
  } catch {
    return 'sin-foto';
  }
}
