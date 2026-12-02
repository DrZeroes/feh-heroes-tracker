import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchExport, ATLAS_BASE, DEFAULT_UA } from './atlas.mjs';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const status = (code) => ({ ok: false, status: code, json: async () => ({}) });
const noSleep = async () => {};

test('fetchExport : URL complète, User-Agent, renvoie le tableau', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return ok([{ id: 1 }]); };
  const out = await fetchExport('NA/basic_servant.json', { fetchImpl, sleepImpl: noSleep });
  assert.deepEqual(out, [{ id: 1 }]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${ATLAS_BASE}/NA/basic_servant.json`);
  assert.equal(calls[0].init.headers['User-Agent'], DEFAULT_UA);
  assert.ok(calls[0].init.signal, 'signal de timeout présent');
});
test('fetchExport : retry sur 503 puis succès', async () => {
  const seq = [status(503), status(429), ok([1, 2])];
  let n = 0;
  const sleeps = [];
  const out = await fetchExport('x.json', {
    fetchImpl: async () => seq[n++], sleepImpl: async (ms) => { sleeps.push(ms); }, pauseMs: 10,
  });
  assert.deepEqual(out, [1, 2]);
  assert.equal(n, 3);
  assert.deepEqual(sleeps, [20, 40]);
});
test('fetchExport : 404 échoue sans retry', async () => {
  let n = 0;
  await assert.rejects(
    fetchExport('missing.json', { fetchImpl: async () => { n += 1; return status(404); }, sleepImpl: noSleep }),
    /HTTP 404.*missing\.json/,
  );
  assert.equal(n, 1);
});
test('fetchExport : erreurs réseau répétées → échec après maxRetries', async () => {
  let n = 0;
  await assert.rejects(
    fetchExport('x.json', {
      fetchImpl: async () => { n += 1; throw new Error('ECONNRESET'); }, sleepImpl: noSleep, maxRetries: 2,
    }),
    /network failure.*x\.json.*ECONNRESET/,
  );
  assert.equal(n, 3);
});
test('fetchExport : réponse non tableau → échec', async () => {
  await assert.rejects(
    fetchExport('x.json', { fetchImpl: async () => ok({ detail: 'oops' }), sleepImpl: noSleep }),
    /unexpected payload.*x\.json/,
  );
});
test('fetchExport : corps illisible (json() rejette) puis succès → retry', async () => {
  const seq = [
    { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected end of JSON input'); } },
    ok([1]),
  ];
  let n = 0;
  const sleeps = [];
  const out = await fetchExport('x.json', {
    fetchImpl: async () => seq[n++], sleepImpl: async (ms) => { sleeps.push(ms); }, pauseMs: 10,
  });
  assert.deepEqual(out, [1]);
  assert.equal(n, 2);
  assert.equal(sleeps.length, 1);
});
test('fetchExport : TimeoutError de fetch → retry puis échec', async () => {
  let n = 0;
  await assert.rejects(
    fetchExport('x.json', {
      fetchImpl: async () => { n += 1; throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); },
      sleepImpl: noSleep, maxRetries: 1,
    }),
    /network failure.*x\.json.*timeout/,
  );
  assert.equal(n, 2);
});
test('fetchExport : URL absolue utilisée telle quelle', async () => {
  let seen;
  const out = await fetchExport('https://example.org/data/servants.json', {
    fetchImpl: async (url) => { seen = url; return ok([1]); }, sleepImpl: noSleep,
  });
  assert.deepEqual(out, [1]);
  assert.equal(seen, 'https://example.org/data/servants.json');
});

test('fetchExport : expect any accepte un objet JSON', async () => {
  const out = await fetchExport('x.json', { fetchImpl: async () => ok({ a: 1 }), sleepImpl: noSleep, expect: 'any' });
  assert.deepEqual(out, { a: 1 });
  await assert.rejects(fetchExport('x.json', { fetchImpl: async () => ok({ a: 1 }), sleepImpl: noSleep }), /not an array/);
});
