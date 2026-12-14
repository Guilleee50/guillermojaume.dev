// Pruebas de la caja de contacto: node --test api/  (en node:24-alpine)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { abrir } from './db.ts';
import { manejador } from './server.ts';
import { abrirMensajes, enviarPendientes, guardar, inerte, MAX_POR_HORA, paraDiscord, ultimos, ENVIOS_POR_HORA } from './contacto.ts';
import { resolverNode } from './ayuda-pruebas.ts';

const WEBHOOK = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABC-123';
const valido = { nombre: 'Ana', email: 'ana@example.com', texto: 'Hola, me interesa tu perfil.', ms: 8000, web: '' };

test('guardar: datos válidos, email opcional y textos limpios', () => {
  const db = abrirMensajes(':memory:');
  assert.deepEqual(guardar(db, valido), { ok: true, guardado: true });
  assert.deepEqual(guardar(db, { ...valido, email: '' }), { ok: true, guardado: true });
  assert.deepEqual(guardar(db, { ...valido, email: undefined }), { ok: true, guardado: true });
  assert.deepEqual(guardar(db, { ...valido, nombre: '  Ana ​  María\u0007 ', texto: 'Línea 1\r\n\n\n\n\nLínea 2 larga' }), { ok: true, guardado: true });
  const [ultimo] = ultimos(db, 1);
  assert.equal(ultimo.nombre, 'Ana María');
  assert.equal(ultimo.texto, 'Línea 1\n\nLínea 2 larga');
  assert.equal(ultimos(db).length, 4);
  assert.equal(ultimos(db)[2].email, null);
});

test('guardar: rechaza lo que no vale', () => {
  const db = abrirMensajes(':memory:');
  assert.deepEqual(guardar(db, { ...valido, nombre: '   ' }), { ok: false, error: 'nombre' });
  assert.deepEqual(guardar(db, { ...valido, nombre: 'x'.repeat(81) }), { ok: false, error: 'nombre' });
  assert.deepEqual(guardar(db, { ...valido, email: 'no-es-un-email' }), { ok: false, error: 'email' });
  assert.deepEqual(guardar(db, { ...valido, texto: 'corto' }), { ok: false, error: 'texto' });
  assert.deepEqual(guardar(db, { ...valido, texto: 'x'.repeat(2001) }), { ok: false, error: 'texto' });
  assert.deepEqual(guardar(db, { ...valido, texto: '😀'.repeat(2000) }), { ok: true, guardado: true }); // cuenta caracteres, no bytes
  assert.deepEqual(guardar(db, { ...valido, nombre: 42 }), { ok: false, error: 'datos' });
  assert.deepEqual(guardar(db, { ...valido, email: ['a'] }), { ok: false, error: 'datos' });
});

test('guardar: bots (campo trampa o envío instantáneo) se descartan sin decirlo', () => {
  const db = abrirMensajes(':memory:');
  assert.deepEqual(guardar(db, { ...valido, web: 'http://spam.example' }), { ok: true, guardado: false });
  assert.deepEqual(guardar(db, { ...valido, ms: 500 }), { ok: true, guardado: false });
  assert.deepEqual(guardar(db, { ...valido, ms: undefined }), { ok: true, guardado: false });
  assert.equal(ultimos(db).length, 0);
});

test('guardar: tope de mensajes por hora entre todos', () => {
  const db = abrirMensajes(':memory:');
  const t = new Date('2026-12-13T10:00:00Z');
  for (let i = 0; i < MAX_POR_HORA; i++) assert.equal(guardar(db, valido, t).ok, true);
  assert.deepEqual(guardar(db, valido, t), { ok: false, error: 'lleno' });
  assert.equal(guardar(db, valido, new Date('2026-12-13T11:00:01Z')).ok, true);
});

test('mensajes: índice para el tope por hora', () => {
  const db = abrirMensajes(':memory:');
  const plan = db.prepare("EXPLAIN QUERY PLAN SELECT count(*) AS n FROM mensajes WHERE creado > ?").all('x') as { detail: string }[];
  assert.match(plan.map((p) => p.detail).join(' '), /mensajes_creado/);
});

test('Discord: sin formato, sin enlaces y sin menciones', () => {
  assert.equal(inerte('[gana](https://phish.example) **ya**'), '\\[gana\\]\\(hxxps://phish.example\\) \\*\\*ya\\*\\*');
  assert.equal(inerte('mira http://x.example'), 'mira hxxp://x.example');
  assert.equal(inerte('_https://evil.example'), '\\_hxxps://evil.example');
  assert.equal(inerte('xHTTP://a.example'), 'xhxxp://a.example');
  assert.equal(inerte('@everyone <@123>'), '\\@everyone \\<\\@123\\>');
  const cuerpo = paraDiscord({ id: 7, nombre: 'Ana_', email: null, texto: '# Hola', creado: '2026-12-13T10:00:00.000Z' });
  assert.deepEqual(cuerpo.allowed_mentions, { parse: [] });
  assert.equal(cuerpo.embeds[0].description, '\\# Hola');
  assert.equal(cuerpo.embeds[0].fields[0].value, 'Ana\\_');
  assert.equal(cuerpo.embeds[0].fields[1].value, '(no lo ha puesto)');
  // El texto más largo posible, todo escapado, cabe en la descripción de un embed (4096)
  const largo = paraDiscord({ id: 1, nombre: 'A', email: null, texto: '*'.repeat(2000), creado: '' });
  assert.ok(largo.embeds[0].description.length <= 4096);
});

/** fetch falso que responde lo que se le diga y apunta lo que recibe */
function discordFalso(respuestas: Array<number | Error>) {
  const recibidos: Array<{ url: string; cuerpo: any }> = [];
  const f = (async (url: string, init: RequestInit) => {
    recibidos.push({ url, cuerpo: JSON.parse(init.body as string) });
    const r = respuestas.shift() ?? 204;
    if (r instanceof Error) throw r;
    return new Response(r === 429 ? JSON.stringify({ retry_after: 120 }) : null, { status: r });
  }) as typeof fetch;
  return { f, recibidos };
}

test('envío: cola, reintentos sin perder mensajes y cupo por hora', async () => {
  const db = abrirMensajes(':memory:');
  let ahora = new Date('2026-12-13T10:00:00Z');
  const reloj = () => ahora;
  guardar(db, valido, ahora);
  guardar(db, { ...valido, nombre: 'Eva' }, ahora);

  // Discord caído: no se pierde nada y se espera antes de reintentar
  const caido = discordFalso([new Error('fetch failed')]);
  let r = await enviarPendientes(db, WEBHOOK, caido.f, reloj);
  assert.equal(r.enviados, 0);
  assert.equal(r.error, 'fetch failed');
  assert.equal(caido.recibidos.length, 1);
  // En la siguiente vuelta el nº 1 aún espera su turno; el nº 2 sí se prueba
  const segunda = discordFalso([204]);
  r = await enviarPendientes(db, WEBHOOK, segunda.f, reloj);
  assert.equal(r.enviados, 1);
  assert.deepEqual(segunda.recibidos.map((x) => x.cuerpo.embeds[0].fields[0].value), ['Eva']);

  // Un minuto después, sale el nº 1
  ahora = new Date('2026-12-13T10:01:30Z');
  const bien = discordFalso([200]);
  r = await enviarPendientes(db, WEBHOOK, bien.f, reloj);
  assert.equal(r.enviados, 1);
  assert.equal(r.esperaMin, 0);
  assert.deepEqual(bien.recibidos.map((x) => x.cuerpo.embeds[0].fields[0].value), ['Ana']);
  assert.ok([...caido.recibidos, ...segunda.recibidos, ...bien.recibidos].every((x) => x.url === WEBHOOK));

  // 429: se respeta el retry_after de Discord
  guardar(db, valido, ahora);
  r = await enviarPendientes(db, WEBHOOK, discordFalso([429]).f, reloj);
  assert.equal(r.error, 'HTTP 429');
  ahora = new Date('2026-12-13T10:03:00Z'); // 90 s: menos de los 120 que pidió
  assert.equal((await enviarPendientes(db, WEBHOOK, discordFalso([]).f, reloj)).enviados, 0);
  ahora = new Date('2026-12-13T10:04:00Z');
  assert.equal((await enviarPendientes(db, WEBHOOK, discordFalso([]).f, reloj)).enviados, 1);

  // Cupo por hora: el resto espera en la cola y la espera se cuenta
  for (let i = 0; i < ENVIOS_POR_HORA + 3; i++) guardar(db, valido, ahora);
  let total = 0;
  for (let i = 0; i < 20; i++) total += (await enviarPendientes(db, WEBHOOK, discordFalso([]).f, reloj)).enviados;
  assert.equal(total, ENVIOS_POR_HORA - 3);
  ahora = new Date('2026-12-13T10:30:00Z');
  r = await enviarPendientes(db, WEBHOOK, discordFalso([]).f, reloj);
  assert.equal(r.enviados, 0);
  assert.equal(r.esperaMin, 26);
});

test('envío: solo a webhooks de Discord, y borrado a los 90 días', async () => {
  const db = abrirMensajes(':memory:');
  for (const malo of ['https://evil.example/api/webhooks/1/x', 'http://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz', '']) {
    await assert.rejects(enviarPendientes(db, malo, discordFalso([]).f), /webhook no válido/);
  }
  guardar(db, valido, new Date('2026-09-01T10:00:00Z'));
  guardar(db, valido, new Date('2026-12-01T10:00:00Z'));
  await enviarPendientes(db, WEBHOOK, discordFalso([]).f, () => new Date('2026-12-13T10:00:00Z'));
  assert.equal(ultimos(db).length, 1);
});

test('HTTP: /api/contacto', async () => {
  const mensajes = abrirMensajes(':memory:');
  const srv = createServer(manejador(abrir(':memory:'), '/no-existe', mensajes)).listen(0);
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/api/contacto`;
  const post = (body: unknown, h: Record<string, string> = {}) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });
  /** Pide un reto y lo resuelve, como hace la web */
  const conReto = async (body: Record<string, unknown>) => {
    const r = await (await fetch(url + '/reto')).json();
    return { ...body, reto: r.reto, firma: r.firma, nonce: resolverNode(r.reto, r.bits) };
  };
  try {
    // Sin prueba de trabajo, o con una ya usada, no se guarda
    assert.deepEqual(await (await post(valido)).json(), { error: 'reto' });
    const bueno = await conReto(valido);
    assert.equal((await post({ ...bueno, email: 'mal' })).status, 400); // un campo mal no gasta el reto
    assert.equal((await post(bueno)).status, 201);
    assert.deepEqual(await (await post(bueno)).json(), { error: 'reto' });
    assert.equal((await post({ ...valido, web: 'x' })).status, 201); // el bot cree que ha ido bien
    assert.deepEqual(await (await post(await conReto({ ...valido, email: 'mal' }))).json(), { error: 'email' });
    assert.equal((await post(valido, { 'Sec-Fetch-Site': 'cross-site' })).status, 400);
    assert.equal((await fetch(url, { method: 'POST', body: JSON.stringify(valido) })).status, 400); // sin JSON
    assert.equal((await post({ ...valido, texto: 'x'.repeat(11_000) })).status, 400); // cuerpo demasiado grande
    assert.equal((await fetch(url)).status, 404);
    assert.equal(ultimos(mensajes).length, 1);
  } finally {
    srv.close();
  }
  // Sin base de mensajes (la API vieja de las pruebas del ranking): 503
  const sin = createServer(manejador(abrir(':memory:'))).listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${(sin.address() as AddressInfo).port}/api/contacto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(valido),
    });
    assert.equal(r.status, 503);
  } finally {
    sin.close();
  }
});
