// Pruebas de la prueba de trabajo: node --test api/*.test.ts  (en node:24-alpine)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { BITS, CADUCA_S, comprobarReto, crearReto } from './reto.ts';
import { cerosIniciales, resolver, sha256 } from '../src/lib/pow.ts';
import { resolverNode } from './ayuda-pruebas.ts';

test('SHA-256 del navegador (pow.ts) igual que node:crypto', () => {
  const textos = ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(200)];
  for (let i = 0; i < 200; i++) textos.push(`18.1797124083.${randomBytes(12).toString('hex')}:${i * 7919}`);
  for (const t of textos) {
    const js = Buffer.from(Array.from(sha256(t)).flatMap((w) => [w >>> 24, (w >>> 16) & 0xff, (w >>> 8) & 0xff, w & 0xff]));
    assert.equal(js.toString('hex'), createHash('sha256').update(t).digest('hex'), `texto de ${t.length}`);
  }
  assert.equal(cerosIniciales(new Uint32Array([0, 0x0000ffff, 0, 0, 0, 0, 0, 0])), 48);
});

test('reto: el nonce del navegador vale y solo una vez', async () => {
  const { reto, firma } = crearReto(Date.now(), 10);
  const nonce = await resolver(reto, 10);
  assert.equal(typeof nonce, 'number');
  assert.equal(comprobarReto({ reto, firma, nonce }), 'ok');
  assert.equal(comprobarReto({ reto, firma, nonce }), 'usado');
});

test('reto: firma, caducidad, trabajo y datos', () => {
  const t = Date.now();
  const r = crearReto(t);
  assert.equal(r.bits, BITS);
  const nonce = resolverNode(r.reto, BITS);
  // Bajar la dificultad cambiando el reto invalida la firma
  const facil = r.reto.replace(/^\d+\./, '1.');
  assert.equal(comprobarReto({ reto: facil, firma: r.firma, nonce: 0 }), 'firma');
  assert.equal(comprobarReto({ reto: r.reto, firma: r.firma.slice(0, -2) + 'AA', nonce }), 'firma');
  assert.equal(comprobarReto({ reto: r.reto, firma: 'corta', nonce }), 'firma');
  assert.equal(comprobarReto({ ...r, nonce }, t + (CADUCA_S + 1) * 1000), 'caducado');
  // Un nonce sin el trabajo hecho (casi seguro: 1 entre 262.144 de acertar)
  const malo = nonce === 0 ? 1 : 0;
  if (createHash('sha256').update(`${r.reto}:${malo}`).digest().readUInt32BE(0) >>> (32 - BITS) !== 0)
    assert.equal(comprobarReto({ ...r, nonce: malo }), 'trabajo');
  for (const d of [{}, { ...r, nonce: -1 }, { ...r, nonce: 1.5 }, { ...r, nonce: '3' }, { reto: 'x', firma: r.firma, nonce }])
    assert.equal(comprobarReto(d), 'datos');
  assert.equal(comprobarReto({ ...r, nonce }, t), 'ok');
});
