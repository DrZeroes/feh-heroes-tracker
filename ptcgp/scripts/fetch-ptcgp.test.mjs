import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, FLIB, SOURCES, probeImage } from './fetch-ptcgp.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/flibustier-sample.json', import.meta.url), 'utf8'));
const OK_IMAGES = new Set([
  'https://assets.tcgdex.net/fr/tcgp/A1/001/low.webp',
  'https://assets.tcgdex.net/fr/tcgp/P-A/001/low.webp',
  'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/B4b/B4b_001_EN_SM.webp',
  'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/C1/C1_001_EN_SM.webp',
]);
const byUrl = Object.fromEntries(Object.entries(SOURCES).map(([k, f]) => [FLIB + f, fx[k]]));
const fetchImpl = async (url) => {
  if (url in byUrl) return { ok: true, status: 200, json: async () => byUrl[url] };
  return { ok: OK_IMAGES.has(url), status: OK_IMAGES.has(url) ? 200 : 404, json: async () => ({}) };
};
const tmpDir = async () => pathToFileURL(`${await mkdtemp(path.join(os.tmpdir(), 'ptcgp-'))}${path.sep}`);
const base = (outDir, extra = {}) => ({
  fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-01T06:00:00Z'), minCards: 1, outDir,
  warn: () => {}, ...extra,
});

test('SOURCES / FLIB', () => {
  assert.equal(FLIB, 'https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/');
  assert.deepEqual(Object.keys(SOURCES), ['cardsExtra', 'cardsFr', 'sets', 'pullRates', 'rarities']);
});
test('probeImage : vrai si 200, faux sinon ou en cas d\'erreur', async () => {
  assert.equal(await probeImage('https://assets.tcgdex.net/fr/tcgp/A1/001/low.webp', fetchImpl), true);
  assert.equal(await probeImage('https://example.org/none', fetchImpl), false);
  assert.equal(await probeImage('x', async () => { throw new Error('boom'); }), false);
});
test('run : écrit cards.json et sets.json, sources d\'images par extension', async () => {
  const outDir = await tmpDir();
  const res = await run(base(outDir));
  const cards = JSON.parse(await readFile(new URL('cards.json', outDir), 'utf8'));
  const sets = JSON.parse(await readFile(new URL('sets.json', outDir), 'utf8'));
  assert.equal(cards.count, 16);
  assert.equal(cards.generatedAt, '2026-12-01T06:00:00.000Z');
  assert.match(cards.source, /flibustier/);
  assert.equal(cards.cards[0].id, 'A1-001');
  assert.deepEqual(sets.sets.map((s) => [s.code, s.image.source, s.image.set]), [
    ['A1', 'tcgdex', 'A1'], ['PROMO-A', 'tcgdex', 'P-A'], ['B4b', 'limitless', 'B4b'],
    ['C1', 'limitless', 'C1'], ['SP1', 'none', null],
  ]);
  assert.equal(sets.rarities.UR.label, 'Crown Rare');
  assert.equal(res.cards.count, 16);
});
test('run : plancher non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minCards: 100 })), /refusing to write.*16 cards/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : chute > 10 % → refus ; fichier précédent corrompu → refus', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('cards.json', outDir), `${JSON.stringify({ count: 100, cards: [] })}\n`);
  await assert.rejects(run(base(outDir)), /16 cards vs previous 100/);
  await writeFile(new URL('cards.json', outDir), '{oops');
  await assert.rejects(run(base(outDir)), /previous cards\.json is unreadable/);
});
test('run : une source en échec → rejet, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const broken = async (url) => (url.endsWith('pullRates.json') ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await assert.rejects(run(base(outDir, { fetchImpl: broken })), /HTTP 404.*pullRates\.json/);
  assert.deepEqual(await readdir(outDir), []);
});
