/**
 * Gestión del ranking desde el servidor (lo usa ranking.sh del homelab con docker exec):
 *
 *   node api/cli.ts lista
 *   node api/cli.ts renombrar <id> <nombre> [emoji]
 *   node api/cli.ts borrar <id>          (borra el jugador y sus estrellas)
 */
import { abrir, borrarJugador, jugadores, NombreRepetido, ranking, renombrar } from './db.ts';

const db = abrir(process.env.NAVIDAD_DB ?? '/data/navidad.db');
const [orden, ...args] = process.argv.slice(2);
const id = Number(args[0]);

try {
  if (orden === 'lista') {
    const r = ranking(db);
    const estrellas = new Map(r.estrellas.map((j) => [j.id, j]));
    const puntos = new Map(r.clasificacion.map((j) => [j.id, j]));
    console.log(`Día abierto: ${r.hoy}`);
    for (const j of jugadores(db)) {
      const e = estrellas.get(j.id);
      const p = puntos.get(j.id);
      console.log(
        `${String(j.id).padStart(3)}  ${j.emoji} ${j.nombre.padEnd(20)} ${e ? `${e.estrellas} ⭐ (${e.peque}/${e.mediano}/${e.mayor})` : 'sin estrellas'}` +
          (p ? `  ·  ${p.puesto}º con ${p.puntos} puntos` : ''),
      );
    }
  } else if (orden === 'renombrar' && Number.isInteger(id) && args[1]) {
    console.log(renombrar(db, id, args[1], args[2]) ? 'Hecho.' : `No existe el jugador ${id}.`);
  } else if (orden === 'borrar' && Number.isInteger(id)) {
    console.log(borrarJugador(db, id) ? 'Borrado (con sus estrellas).' : `No existe el jugador ${id}.`);
  } else {
    console.error('Uso: cli.ts lista | renombrar <id> <nombre> [emoji] | borrar <id>');
    process.exitCode = 2;
  }
} catch (e) {
  if (e instanceof NombreRepetido) console.error(`Ese nombre ya lo tiene el jugador ${e.jugador.id}.`);
  else if (e instanceof RangeError) console.error(`No vale: ${e.message}`);
  else throw e;
  process.exitCode = 1;
} finally {
  db.close();
}
