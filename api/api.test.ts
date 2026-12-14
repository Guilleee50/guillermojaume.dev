// Pruebas de la API del ranking: node --test api/  (en node:24-alpine)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { abrir, apuntar, crearJugador, MAX_JUGADORES, diaCalendario, diaHoy, enPlazo, NombreRepetido, progreso, puntosDelDia, ranking, renombrar, borrarJugador } from './db.ts';
import { manejador } from './server.ts';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { estadoRegalo, leerMeta, pieza } from './regalo.ts';

/** Directorio con una foto de prueba: la pieza de la posición i contiene el texto "pieza i" */
function fotoDePrueba(orden = Array.from({ length: 25 }, (_, i) => 24 - i)) {
  const dir = mkdtempSync(join(tmpdir(), 'regalo-'));
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ version: 'abc123', ancho: 1000, alto: 750, orden }));
  for (let i = 0; i < 25; i++) writeFileSync(join(dir, `pieza-${String(i).padStart(2, '0')}.jpg`), `pieza ${i}`);
  return dir;
}

test('días abiertos según la fecha de Madrid', () => {
  assert.equal(diaHoy('2026-12-12'), 0);
  assert.equal(diaHoy('2026-12-13'), 1);
  assert.equal(diaHoy('2026-12-31'), 19);
  assert.equal(diaHoy('2027-01-06'), 25);
  assert.equal(diaHoy('2027-02-01'), 25);
});

test('jugadores: nombres válidos y sin repetir', () => {
  const db = abrir(':memory:');
  const ana = crearJugador(db, '  Ana  María ', '🦊');
  assert.equal(ana.nombre, 'Ana María');
  assert.throws(() => crearJugador(db, 'ana maria', '🐧'), NombreRepetido);
  assert.throws(() => crearJugador(db, '', '🐧'), RangeError);
  assert.throws(() => crearJugador(db, '<script>', '🐧'), RangeError);
  assert.throws(() => crearJugador(db, 'Pepe', '💩'), RangeError);
  assert.throws(() => crearJugador(db, 'Un nombre larguísimo de verdad', '🐧'), RangeError);
  const pepe = crearJugador(db, 'Pepe', '🐧');
  assert.throws(() => renombrar(db, pepe.id, 'ANA MARÍA'), NombreRepetido);
  assert.ok(renombrar(db, pepe.id, 'José', '🎅'));
});

test('estrellas: días cerrados, niveles, tiempos mínimos y récords', () => {
  const db = abrir(':memory:');
  const a = crearJugador(db, 'Ana', '🦊').id;
  const b = crearJugador(db, 'Bea', '🐧').id;
  assert.deepEqual(apuntar(db, a, 3, 'peque', undefined, 2), { ok: false, error: 'cerrado' });
  assert.deepEqual(apuntar(db, a, 26, 'peque', undefined, 25), { ok: false, error: 'dia' });
  assert.deepEqual(apuntar(db, 999, 1, 'peque', undefined, 25), { ok: false, error: 'jugador' });
  assert.deepEqual(apuntar(db, a, 1, 'facil', undefined, 25), { ok: false, error: 'nivel' });
  // Día 5 es Campanas: menos de 19 s es imposible
  assert.deepEqual(apuntar(db, a, 5, 'mayor', 12_000, 25), { ok: false, error: 'tiempo' });
  assert.deepEqual(apuntar(db, a, 5, 'mayor', undefined, 25), { ok: false, error: 'tiempo' });
  assert.deepEqual(apuntar(db, a, 5, 'mayor', 40_000, 25), { ok: true, nueva: true, record: true, pieza: true });
  assert.deepEqual(apuntar(db, b, 5, 'mayor', 45_000, 25), { ok: true, nueva: true, record: false, pieza: false });
  assert.deepEqual(apuntar(db, b, 5, 'mayor', 35_000, 25), { ok: true, nueva: false, record: true, pieza: false });
  assert.deepEqual(apuntar(db, a, 5, 'mayor', 50_000, 25), { ok: true, nueva: false, record: false, pieza: false });
  // Peque y mediano: el tiempo se ignora; repetir no suma
  assert.deepEqual(apuntar(db, a, 1, 'peque', 1, 25), { ok: true, nueva: true, record: false, pieza: true });
  assert.deepEqual(apuntar(db, a, 1, 'peque', undefined, 25), { ok: true, nueva: false, record: false, pieza: false });
  apuntar(db, a, 1, 'mediano', undefined, 25);

  const r = ranking(db, 25);
  assert.deepEqual(r.estrellas.map((j) => [j.nombre, j.estrellas, j.peque, j.mediano, j.mayor]), [
    ['Ana', 3, 1, 1, 1],
    ['Bea', 1, 0, 0, 1],
  ]);
  assert.deepEqual(r.records, [{ dia: 5, ms: 35_000, jugador: { id: b, nombre: 'Bea', emoji: '🐧' } }]);
  // Ana sigue con su mejor tiempo (40 s), no el de 50 s
  assert.equal((db.prepare('SELECT ms FROM estrellas WHERE jugador = ? AND dia = 5').get(a) as { ms: number }).ms, 40_000);
  // Progreso de cada jugador (para verlo en cualquier dispositivo)
  assert.deepEqual(progreso(db, a), { estrellas: { 1: ['peque', 'mediano'], 5: ['mayor'] }, records: { 5: 40_000 } });
  assert.deepEqual(progreso(db, b), { estrellas: { 5: ['mayor'] }, records: { 5: 35_000 } });
  // Borrar un jugador borra sus estrellas
  assert.ok(borrarJugador(db, b));
  assert.equal(progreso(db, b), undefined);
  assert.deepEqual(ranking(db, 25).records[0].jugador.nombre, 'Ana');
});

test('jugadores: tope de MAX_JUGADORES (403 por HTTP)', async () => {
  const db = abrir(':memory:');
  const letras = 'abcdefghijklmnopqrstuvwxyz';
  for (let i = 1; i < MAX_JUGADORES; i++) crearJugador(db, 'Jugador ' + letras[Math.floor(i / 26)] + letras[i % 26], '🐧');
  const srv = createServer(manejador(db)).listen(0);
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/navidad/api/jugadores`;
  const post = (nombre: string) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre, emoji: '🦊' }) });
  try {
    assert.equal((await post('Ultimo')).status, 201);
    const r = await post('Otro');
    assert.equal(r.status, 403);
    assert.deepEqual(await r.json(), { error: 'lleno' });
    assert.equal((await post('ULTIMO')).status, 409); // el que ya existe sigue valiendo en otro móvil
  } finally {
    srv.close();
  }
});

test('HTTP: rutas, JSON y origen', async () => {
  process.env.NAVIDAD_FECHA = '2026-12-20';
  const db = abrir(':memory:');
  const srv = createServer(manejador(db)).listen(0);
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const post = (ruta: string, body: unknown, h: Record<string, string> = {}) =>
    fetch(url + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(url + '/salud')).status, 200);
    const r1 = await post('/navidad/api/jugadores', { nombre: 'Ana', emoji: '🦊' });
    assert.equal(r1.status, 201);
    const { jugador } = await r1.json();
    const r2 = await post('/navidad/api/jugadores', { nombre: 'ANA', emoji: '🐧' });
    assert.equal(r2.status, 409);
    assert.equal((await r2.json()).jugador.id, jugador.id);
    assert.equal((await post('/navidad/api/jugadores', { nombre: 'Eva', emoji: '🐧' }, { 'Sec-Fetch-Site': 'cross-site' })).status, 400);
    assert.equal((await fetch(url + '/navidad/api/jugadores', { method: 'POST', body: '{"nombre":"Eva","emoji":"🐧"}' })).status, 400);
    assert.equal((await post('/navidad/api/estrellas', { jugador: jugador.id, dia: 8, nivel: 'peque' })).status, 200);
    assert.equal((await post('/navidad/api/estrellas', { jugador: jugador.id, dia: 9, nivel: 'peque' })).status, 403);
    assert.equal((await post('/navidad/api/estrellas', { jugador: 77, dia: 8, nivel: 'peque' })).status, 404);
    assert.equal((await post('/navidad/api/estrellas', { jugador: jugador.id, dia: 8, nivel: 'mayor', ms: 31_000 })).status, 200);
    const rk = await (await fetch(url + '/navidad/api/ranking')).json();
    assert.equal(rk.hoy, 8);
    assert.equal(rk.estrellas[0].estrellas, 2);
    assert.equal(rk.plazo, 3);
    assert.deepEqual(rk.clasificacion.map((j: { nombre: string; puntos: number; puesto: number }) => [j.nombre, j.puntos, j.puesto]), [['Ana', 100, 1]]);
    assert.deepEqual(rk.dias.at(-1), { dia: 8, provisional: true, jugadores: 1, top: [{ jugador, ms: 31_000, puntos: 100 }] });
    assert.equal(rk.records[0].ms, 31_000);
    const pr = await fetch(`${url}/navidad/api/estrellas?jugador=${jugador.id}`);
    assert.equal(pr.status, 200);
    assert.deepEqual(await pr.json(), { estrellas: { 8: ['peque', 'mayor'] }, records: { 8: 31_000 } });
    assert.equal((await fetch(url + '/navidad/api/estrellas?jugador=77')).status, 404);
    assert.equal((await fetch(url + '/navidad/api/estrellas?jugador=abc')).status, 400);
    assert.equal((await fetch(url + '/navidad/api/estrellas')).status, 400);
    assert.equal((await fetch(url + '/otra')).status, 404);
  } finally {
    srv.close();
  }
});

test('regalo: una pieza por día con alguna estrella de la familia', () => {
  const db = abrir(':memory:');
  const dir = fotoDePrueba();
  const vacio = mkdtempSync(join(tmpdir(), 'regalo-'));
  try {
    const a = crearJugador(db, 'Ana', '🦊').id;
    const b = crearJugador(db, 'Bea', '🐧').id;
    // Sin estrellas: nada destapado
    assert.deepEqual(estadoRegalo(db, dir, 25).destapados, []);
    assert.equal(pieza(db, dir, 3, 25), 'cerrada');
    // La primera estrella del día destapa; las siguientes (otro nivel, otro jugador) no
    assert.equal((apuntar(db, a, 3, 'peque', undefined, 25) as { pieza: boolean }).pieza, true);
    assert.equal((apuntar(db, a, 3, 'mediano', undefined, 25) as { pieza: boolean }).pieza, false);
    assert.equal((apuntar(db, b, 3, 'peque', undefined, 25) as { pieza: boolean }).pieza, false);
    apuntar(db, b, 10, 'mayor', 60_000, 25);
    const e = estadoRegalo(db, dir, 25);
    assert.deepEqual(e.destapados, [3, 10]);
    assert.equal(e.total, 25);
    assert.deepEqual(e.foto?.version, 'abc123');
    // Día 3 -> posición orden[2] = 22
    assert.equal(String(pieza(db, dir, 3, 25)), 'pieza 22');
    assert.equal(pieza(db, dir, 4, 25), 'cerrada');
    // Un día que ya no cuenta como abierto (fecha simulada anterior) no se entrega
    assert.equal(pieza(db, dir, 10, 9), 'cerrada');
    assert.deepEqual(estadoRegalo(db, dir, 9).destapados, [3]);
    // Sin foto preparada: el progreso se ve igual, las piezas no
    assert.equal(estadoRegalo(db, vacio, 25).foto, null);
    assert.deepEqual(estadoRegalo(db, vacio, 25).destapados, [3, 10]);
    assert.equal(pieza(db, vacio, 3, 25), 'sin-foto');
  } finally {
    rmSync(dir, { recursive: true });
    rmSync(vacio, { recursive: true });
  }
});

test('regalo: meta.json mal hecho no se usa', () => {
  const malos = [
    { version: 'abc', ancho: 1000, alto: 750, orden: Array.from({ length: 25 }, () => 0) },
    { version: 'abc', ancho: 1000, alto: 750, orden: Array.from({ length: 24 }, (_, i) => i) },
    { version: '../x', ancho: 1000, alto: 750, orden: Array.from({ length: 25 }, (_, i) => i) },
    { version: 'abc', ancho: 0, alto: 750, orden: Array.from({ length: 25 }, (_, i) => i) },
  ];
  for (const m of malos) {
    const dir = mkdtempSync(join(tmpdir(), 'regalo-'));
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(m));
    assert.equal(leerMeta(dir), null, JSON.stringify(m));
    rmSync(dir, { recursive: true });
  }
});

test('HTTP: regalo', async () => {
  process.env.NAVIDAD_FECHA = '2026-12-20';
  const db = abrir(':memory:');
  const dir = fotoDePrueba();
  const srv = createServer(manejador(db, dir)).listen(0);
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const post = (ruta: string, body: unknown) =>
    fetch(url + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const { jugador } = await (await post('/navidad/api/jugadores', { nombre: 'Ana', emoji: '🦊' })).json();
    assert.deepEqual(await (await post('/navidad/api/estrellas', { jugador: jugador.id, dia: 2, nivel: 'peque' })).json(), {
      nueva: true,
      record: false,
      pieza: true,
    });
    const e = await (await fetch(url + '/navidad/api/regalo')).json();
    assert.deepEqual(e.destapados, [2]);
    assert.equal(e.foto.ancho, 1000);
    const r = await fetch(url + '/navidad/api/regalo/pieza/2?v=abc123');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'image/jpeg');
    assert.match(r.headers.get('cache-control') ?? '', /^private/);
    assert.equal(await r.text(), 'pieza 23');
    assert.equal((await fetch(url + '/navidad/api/regalo/pieza/3')).status, 403);
    for (const malo of ['0', '26', '02', '1a', '..%2Fmeta.json', '-1'])
      assert.equal((await fetch(url + '/navidad/api/regalo/pieza/' + malo)).status, 404, malo);
  } finally {
    srv.close();
    rmSync(dir, { recursive: true });
  }
});

// ---------- Clasificación por tiempo (nivel mayor) ----------

/** Base con jugadores A, B, C, D (días 1 y 9 son Memory: mínimo 8 s) */
function conJugadores(n = 4) {
  const db = abrir(':memory:');
  const ids = ['Ana', 'Bea', 'Carlos', 'Dani'].slice(0, n).map((x, i) => crearJugador(db, x, ['🦊', '🐧', '🐻', '🐰'][i]).id);
  return { db, ids };
}
const tabla = (db: DatabaseSync, hoy: number) =>
  ranking(db, hoy).clasificacion.map((j) => [j.nombre, j.puesto, j.puntos, j.victorias, j.dias]);

test('fechas: día del calendario sin tope y plazo de 3 días', () => {
  assert.equal(diaCalendario('2026-12-12'), 0);
  assert.equal(diaCalendario('2026-12-13'), 1);
  assert.equal(diaCalendario('2027-01-06'), 25);
  assert.equal(diaCalendario('2027-01-08'), 27);
  // El día 1 da puntos el 13, 14 y 15 de diciembre
  assert.deepEqual([0, 1, 2, 3, 4].map((h) => enPlazo(1, h)), [false, true, true, true, false]);
  // El día 25 (Reyes) da puntos hasta el 8 de enero
  assert.equal(enPlazo(25, 27), true);
  assert.equal(enPlazo(25, 28), false);
});

test('puntos: 100 al mejor y 2 menos por cada 1 % más lento', () => {
  assert.equal(puntosDelDia(50_000, 50_000), 100);
  assert.equal(puntosDelDia(55_000, 50_000), 80); // +10 %
  assert.equal(puntosDelDia(62_500, 50_000), 50); // +25 %
  assert.equal(puntosDelDia(74_000, 50_000), 4); // +48 %
  assert.equal(puntosDelDia(75_000, 50_000), 0); // +50 %
  assert.equal(puntosDelDia(200_000, 50_000), 0); // nunca negativos
  assert.equal(puntosDelDia(50_100, 50_000), 100); // +0,2 % = 99,6: se redondea
  // Los tiempos reales del 13 dic
  assert.deepEqual([46_831, 54_413, 58_375, 65_138, 82_718].map((ms) => puntosDelDia(ms, 46_831)), [100, 68, 51, 22, 0]);
});

test('clasificación: suma de puntos de varios días', () => {
  const { db, ids: [a, b, c] } = conJugadores(3);
  apuntar(db, a, 1, 'mayor', 50_000, 1);
  apuntar(db, b, 1, 'mayor', 55_000, 1);
  apuntar(db, c, 1, 'mayor', 60_000, 1);
  apuntar(db, b, 2, 'mayor', 20_000, 2);
  apuntar(db, a, 2, 'mayor', 22_000, 2);
  // Las estrellas de otros niveles no dan puntos
  apuntar(db, c, 2, 'peque', undefined, 2);
  apuntar(db, c, 2, 'mediano', undefined, 2);
  // Ana 100 + 80, Bea 80 + 100: mismos puntos y victorias, comparten puesto (por nombre)
  assert.deepEqual(tabla(db, 2), [
    ['Ana', 1, 180, 1, 2],
    ['Bea', 1, 180, 1, 2],
    ['Carlos', 3, 60, 0, 1],
  ]);
  // Top 3 de cada día con sus puntos
  const d1 = ranking(db, 2).dias[0];
  assert.deepEqual(d1.top.map((t) => [t.jugador.nombre, t.ms, t.puntos]), [['Ana', 50_000, 100], ['Bea', 55_000, 80], ['Carlos', 60_000, 60]]);
});

test('clasificación: desempate por días ganados', () => {
  const { db, ids: [a, b, c] } = conJugadores(3);
  // Ana: 100 + 50; Bea: 75 + 75, mismos puntos sin ganar ningún día
  apuntar(db, a, 1, 'mayor', 40_000, 1);
  apuntar(db, b, 1, 'mayor', 45_000, 1); // 75
  apuntar(db, c, 2, 'mayor', 20_000, 2);
  apuntar(db, a, 2, 'mayor', 25_000, 2); // 50
  apuntar(db, b, 2, 'mayor', 22_500, 2); // 75
  assert.deepEqual(tabla(db, 2), [
    ['Ana', 1, 150, 1, 2],
    ['Bea', 2, 150, 0, 2],
    ['Carlos', 3, 100, 1, 1],
  ]);
});

test('empate exacto en un día: los dos se llevan 100 y la victoria; en el top, primero quien lo hizo antes', () => {
  const { db, ids: [a, b, c] } = conJugadores(3);
  apuntar(db, b, 1, 'mayor', 30_000, 1);
  apuntar(db, a, 1, 'mayor', 30_000, 1);
  apuntar(db, c, 1, 'mayor', 33_000, 1);
  const r = ranking(db, 1);
  assert.deepEqual(r.dias[0].top.map((t) => [t.jugador.nombre, t.puntos]), [['Bea', 100], ['Ana', 100], ['Carlos', 80]]);
  assert.deepEqual(r.clasificacion.map((j) => [j.nombre, j.puesto, j.victorias]), [['Ana', 1, 1], ['Bea', 1, 1], ['Carlos', 3, 0]]);
});

test('días sin jugadores y quien no juega un día', () => {
  const { db, ids: [a, b] } = conJugadores(2);
  // Nadie ha jugado aún: lista de días abiertos vacía de tiempos, sin clasificación
  let r = ranking(db, 3);
  assert.deepEqual(r.clasificacion, []);
  assert.deepEqual(r.dias.map((d) => [d.dia, d.jugadores, d.top.length]), [[1, 0, 0], [2, 0, 0], [3, 0, 0]]);
  // Solo estrellas de otros niveles: siguen sin clasificación, pero salen en estrellas
  apuntar(db, b, 1, 'peque', undefined, 3);
  r = ranking(db, 3);
  assert.deepEqual(r.clasificacion, []);
  assert.deepEqual(r.estrellas.map((j) => j.nombre), ['Bea']);
  // Ana juega el día 2 sola: 100. El día 1 y el 3 siguen sin tiempos
  apuntar(db, a, 2, 'mayor', 30_000, 3);
  r = ranking(db, 3);
  assert.deepEqual(r.dias.map((d) => d.jugadores), [0, 1, 0]);
  assert.deepEqual(tabla(db, 3), [['Ana', 1, 100, 1, 1]]);
  // Antes de empezar: ni días ni nada
  assert.deepEqual(ranking(db, 0).dias, []);
  assert.equal(ranking(db, 0).hoy, 0);
});

test('plazo: un día da puntos 3 días; después solo estrella y récord', () => {
  const { db, ids: [a, b, c] } = conJugadores(3);
  apuntar(db, a, 1, 'mayor', 40_000, 1);
  apuntar(db, b, 1, 'mayor', 44_000, 3); // último día de plazo: cuenta
  // Fuera de plazo (día 4 del calendario): estrella nueva sin puntos
  assert.deepEqual(apuntar(db, c, 1, 'mayor', 30_000, 4), { ok: true, nueva: true, record: true, pieza: false });
  // Ana mejora fuera de plazo: récord sí, puntos no
  apuntar(db, a, 1, 'mayor', 35_000, 4);
  const r = ranking(db, 4);
  assert.deepEqual(r.dias[0], {
    dia: 1,
    provisional: false,
    jugadores: 2,
    top: [
      { jugador: { id: a, nombre: 'Ana', emoji: '🦊' }, ms: 40_000, puntos: 100 },
      { jugador: { id: b, nombre: 'Bea', emoji: '🐧' }, ms: 44_000, puntos: 80 },
    ],
  });
  assert.deepEqual(tabla(db, 4), [['Ana', 1, 100, 1, 1], ['Bea', 2, 80, 0, 1]]);
  // El récord del día y el progreso de cada uno cuentan todos los tiempos
  assert.deepEqual(r.records, [{ dia: 1, ms: 30_000, jugador: { id: c, nombre: 'Carlos', emoji: '🐻' } }]);
  assert.deepEqual(progreso(db, a)?.records, { 1: 35_000 });
  assert.deepEqual(r.estrellas.map((j) => [j.nombre, j.mayor]), [['Ana', 1], ['Bea', 1], ['Carlos', 1]]);
});

test('día abierto: provisional mientras da puntos y los puntos cambian según juega la gente', () => {
  const { db, ids: [a, b] } = conJugadores(2);
  apuntar(db, a, 1, 'mayor', 50_000, 1);
  let r = ranking(db, 1);
  assert.deepEqual(r.dias.map((d) => [d.dia, d.provisional]), [[1, true]]);
  assert.deepEqual(tabla(db, 1), [['Ana', 1, 100, 1, 1]]);
  // Bea lo hace mejor al día siguiente: Ana baja de 100 a 80 (+10 %)
  assert.equal((apuntar(db, b, 1, 'mayor', 45_455, 2) as { record: boolean }).record, true);
  assert.deepEqual(tabla(db, 2), [['Bea', 1, 100, 1, 1], ['Ana', 2, 80, 0, 1]]);
  // El 4.º día del calendario el día 1 ya no es provisional; el 2, 3 y 4 sí
  r = ranking(db, 4);
  assert.deepEqual(r.dias.map((d) => [d.dia, d.provisional]), [[1, false], [2, true], [3, true], [4, true]]);
  // Tras Reyes: los días se quedan en 25 y el 25 da puntos hasta el 8 de enero
  r = ranking(db, 27);
  assert.equal(r.hoy, 25);
  assert.equal(r.dias.length, 25);
  assert.deepEqual(r.dias.filter((d) => d.provisional).map((d) => d.dia), [25]);
  assert.deepEqual(ranking(db, 28).dias.filter((d) => d.provisional), []);
});

test('migración: añade ms_plazo sin tocar nada y la rellena con los tiempos dentro de plazo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'navidad-'));
  const ruta = join(dir, 'navidad.db');
  try {
    // Base como la de antes del cambio
    const vieja = new DatabaseSync(ruta);
    vieja.exec(`
      CREATE TABLE jugadores (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, clave TEXT NOT NULL UNIQUE, emoji TEXT NOT NULL, creado TEXT NOT NULL);
      CREATE TABLE estrellas (jugador INTEGER NOT NULL REFERENCES jugadores(id) ON DELETE CASCADE, dia INTEGER NOT NULL,
        nivel TEXT NOT NULL, ms INTEGER, cuando TEXT NOT NULL, PRIMARY KEY (jugador, dia, nivel));
      INSERT INTO jugadores VALUES (1, 'Ana', 'ana', '🦊', '2026-12-13T08:00:00Z'), (2, 'Bea', 'bea', '🐧', '2026-12-13T08:00:00Z');
      -- 23:30 en Madrid del 15 dic (22:30 UTC): último día de plazo del día 1
      INSERT INTO estrellas VALUES (1, 1, 'mayor', 46831, '2026-12-15T22:30:00.000Z');
      -- 00:30 en Madrid del 16 dic: fuera de plazo
      INSERT INTO estrellas VALUES (2, 1, 'mayor', 40000, '2026-12-15T23:30:00.000Z');
      INSERT INTO estrellas VALUES (2, 1, 'peque', NULL, '2026-12-13T10:00:00.000Z');
    `);
    const antes = vieja.prepare('SELECT * FROM estrellas ORDER BY jugador, nivel').all();
    vieja.close();

    const db = abrir(ruta);
    const despues = db.prepare('SELECT * FROM estrellas ORDER BY jugador, nivel').all() as Array<Record<string, unknown>>;
    // Lo que había sigue igual
    assert.deepEqual(despues.map(({ ms_plazo, ...resto }) => resto), antes.map((f) => ({ ...f })));
    assert.deepEqual(despues.map((f) => f.ms_plazo), [46831, null, null]);
    assert.deepEqual(tabla(db, 5), [['Ana', 1, 100, 1, 1]]);
    assert.equal(ranking(db, 5).records[0].ms, 40_000);
    db.close();
    // Abrirla otra vez no cambia nada
    const otra = abrir(ruta);
    assert.deepEqual(otra.prepare('SELECT * FROM estrellas ORDER BY jugador, nivel').all(), despues);
    otra.close();
  } finally {
    rmSync(dir, { recursive: true });
  }
});
