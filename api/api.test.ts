// Pruebas de la API del ranking: node --test api/  (en node:24-alpine)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { abrir, apuntar, crearJugador, diaHoy, NombreRepetido, progreso, ranking, renombrar, borrarJugador } from './db.ts';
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
