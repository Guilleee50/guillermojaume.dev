// Pruebas de la API del ranking: node --test api/  (en node:24-alpine)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { abrir, apuntar, crearJugador, diaHoy, NombreRepetido, progreso, ranking, renombrar, borrarJugador } from './db.ts';
import { manejador } from './server.ts';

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
  assert.deepEqual(apuntar(db, a, 5, 'mayor', 40_000, 25), { ok: true, nueva: true, record: true });
  assert.deepEqual(apuntar(db, b, 5, 'mayor', 45_000, 25), { ok: true, nueva: true, record: false });
  assert.deepEqual(apuntar(db, b, 5, 'mayor', 35_000, 25), { ok: true, nueva: false, record: true });
  assert.deepEqual(apuntar(db, a, 5, 'mayor', 50_000, 25), { ok: true, nueva: false, record: false });
  // Peque y mediano: el tiempo se ignora; repetir no suma
  assert.deepEqual(apuntar(db, a, 1, 'peque', 1, 25), { ok: true, nueva: true, record: false });
  assert.deepEqual(apuntar(db, a, 1, 'peque', undefined, 25), { ok: true, nueva: false, record: false });
  apuntar(db, a, 1, 'mediano', undefined, 25);

  const r = ranking(db, 25);
  assert.deepEqual(r.jugadores.map((j) => [j.nombre, j.estrellas, j.peque, j.mediano, j.mayor]), [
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
    assert.equal(rk.jugadores[0].estrellas, 2);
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
