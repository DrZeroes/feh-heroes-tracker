import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, EXPORTS, OBTAIN_URL, SUMMONS_URL } from './fetch-fgo.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/atlas-sample.json', import.meta.url), 'utf8'));
const byPath = Object.fromEntries(Object.entries(EXPORTS).map(([k, p]) => [p, fx[k]]));
const fetchImpl = async (url) => {
  if (url === OBTAIN_URL) return { ok: true, status: 200, json: async () => fx.chaldeaServants };
  if (url === SUMMONS_URL) return { ok: true, status: 200, json: async () => [{ startTime: { JP: 1430000000 }, puSvt: [1] }] };
  const key = Object.keys(byPath).find((p) => url.endsWith(`/${p}`));
  if (!key) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => byPath[key] };
};
const tmpDir = async () => pathToFileURL(`${await mkdtemp(path.join(os.tmpdir(), 'fgo-'))}${path.sep}`);
const base = (outDir, extra = {}) => ({
  fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-01T06:00:00Z'),
  minServants: 1, minCes: 1, outDir, overridesPath: new URL('no-such-overrides.json', outDir), loadRoadmap: async () => null, loadCeDetails: async () => null, ...extra,
});

test('EXPORTS : les 4 exports Atlas', () => {
  assert.deepEqual(EXPORTS, {
    servantsJP: 'JP/nice_servant_lore_lang_en.json',
    servantsNA: 'NA/basic_servant.json',
    cesJP: 'JP/basic_equip_lang_en.json',
    cesNA: 'NA/basic_equip.json',
  });
});
test('run : écrit servants.json et ces.json', async () => {
  const outDir = await tmpDir();
  const res = await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  const c = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  assert.equal(s.generatedAt, '2026-12-01T06:00:00.000Z');
  assert.match(s.source, /Atlas Academy/);
  assert.equal(s.count, 6);
  assert.deepEqual(s.servants.map((x) => x.id), [1, 10, 11, 377, 413, 444]);
  assert.equal(c.count, 4);
  assert.deepEqual(c.ces.map((x) => x.id), [1, 2, 191, 2683]);
  assert.equal(res.servants.count, 6);
  assert.ok((await readFile(new URL('servants.json', outDir), 'utf8')).endsWith('}\n'));
});
test('run : applique les overrides', async () => {
  const outDir = await tmpDir();
  const overridesPath = new URL('ov.json', outDir);
  await writeFile(overridesPath, JSON.stringify({ patch: { 444: { name: 'Olga Marie (U)' } } }));
  await run(base(outDir, { overridesPath }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.servants.find((x) => x.id === 444).name, 'Olga Marie (U)');
});
test('run : plancher servants non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minServants: 100 })), /refusing to write.*6 servants/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : plancher CE non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minCes: 100 })), /refusing to write.*4 CEs/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : chute > 10 % vs fichier précédent → refus, fichier précédent intact', async () => {
  const outDir = await tmpDir();
  const prev = `${JSON.stringify({ count: 100, servants: [] })}\n`;
  await writeFile(new URL('servants.json', outDir), prev);
  await assert.rejects(run(base(outDir)), /refusing to write.*6 servants vs previous 100/);
  assert.equal(await readFile(new URL('servants.json', outDir), 'utf8'), prev);
});
test('run : un export en échec → rejet, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const broken = async (url) => (url.endsWith('NA/basic_equip.json')
    ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await assert.rejects(run(base(outDir, { fetchImpl: broken })), /HTTP 404.*NA\/basic_equip\.json/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : servants.json précédent corrompu → refus explicite, fichier intact', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('servants.json', outDir), '{oops');
  await assert.rejects(run(base(outDir)), /previous servants\.json is unreadable/);
  assert.equal(await readFile(new URL('servants.json', outDir), 'utf8'), '{oops');
});
test('run : chute > 10 % des CE vs fichier précédent → refus', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('ces.json', outDir), `${JSON.stringify({ count: 100, ces: [] })}\n`);
  await assert.rejects(run(base(outDir)), /refusing to write.*4 CEs vs previous 100/);
  assert.deepEqual(await readdir(outDir), ['ces.json']);
});
test('run : overrides JSON invalide → erreur nommée, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const overridesPath = new URL('servants.overrides.json', outDir);
  await writeFile(overridesPath, '{bad');
  await assert.rejects(run(base(outDir, { overridesPath })), /invalid JSON in servants\.overrides\.json/);
  assert.deepEqual(await readdir(outDir), ['servants.overrides.json']);
});
test('run : modes d\'obtention Chaldea intégrés', async () => {
  const outDir = await tmpDir();
  await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.deepEqual(s.servants.find((x) => x.id === 11).obtain, ['permanent', 'friendPoint']);
  assert.deepEqual(s.servants.find((x) => x.id === 413).obtain, ['limited']);
  assert.match(s.source, /Chaldea/);
});
test('run : Chaldea indisponible → obtention reprise du fichier précédent, avertissement, Atlas écrit', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('servants.json', outDir), `${JSON.stringify({ count: 6, servants: [{ id: 413, obtain: ['limited'] }] })}\n`);
  const warnings = [];
  const noChaldea = async (url) => (url === OBTAIN_URL ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await run(base(outDir, { fetchImpl: noChaldea, warn: (m) => warnings.push(m) }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.deepEqual(s.servants.find((x) => x.id === 413).obtain, ['limited']);
  assert.deepEqual(s.servants.find((x) => x.id === 1).obtain, []);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /obtention indisponibles/);
});
test('run : date de sortie JP et décalage NA', async () => {
  const outDir = await tmpDir();
  await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.servants.find((x) => x.id === 413).releasedJP, '2024-04-26');
  assert.equal(s.servants.find((x) => x.id === 1).releasedJP, '2015-04-26', 'repli bannière');
  assert.equal(s.naLagDays, 949, '2026-12-01 − 2024-04-26 (413, servant NA le plus récent avec date)');
});
test('run : banners.json écrit (bannières récentes seulement) ; Chaldea bannières KO → fichier précédent conservé', async () => {
  const recent = { id: 'r', startTime: { JP: 1795165200 }, endTime: { JP: 1796356740 }, puSvt: [413] };
  const withRecent = async (url) => (url === SUMMONS_URL
    ? { ok: true, status: 200, json: async () => [{ startTime: { JP: 1430000000 }, puSvt: [1] }, recent] } : fetchImpl(url));
  const outDir = await tmpDir();
  await run(base(outDir, { fetchImpl: withRecent }));
  const b = JSON.parse(await readFile(new URL('banners.json', outDir), 'utf8'));
  assert.equal(b.count, 1);
  assert.deepEqual(b.banners.map((x) => x.id), ['r']);

  const noSummons = async (url) => (url === SUMMONS_URL ? { ok: false, status: 500, json: async () => ({}) } : fetchImpl(url));
  await run(base(outDir, { fetchImpl: noSummons, warn: () => {}, sleepImpl: async () => {} }));
  assert.equal(JSON.parse(await readFile(new URL('banners.json', outDir), 'utf8')).count, 1);
});
test('run : calendrier du wiki → roadmap.json et décalage NA réel ; échec → avertissement, décalage simple', async () => {
  const outDir = await tmpDir();
  const roadmap = { lagDays: 727, anchors: [{ page: 'X', naStart: '2026-11-13', startJP: '2024-11-13', lag: 730 }], events: [{ page: 'E', name: 'E', eta: '2026-12' }] };
  await run(base(outDir, { loadRoadmap: async () => roadmap }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.naLagDays, 727);
  const r = JSON.parse(await readFile(new URL('roadmap.json', outDir), 'utf8'));
  assert.equal(r.lagDays, 727);
  assert.deepEqual(r.events, roadmap.events);
  assert.match(r.source, /fandom/);

  const warnings = [];
  await run(base(outDir, { loadRoadmap: async () => { throw new Error('HTTP 503'); }, warn: (m) => warnings.push(m) }));
  assert.equal(JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8')).naLagDays, 949);
  assert.equal(JSON.parse(await readFile(new URL('roadmap.json', outDir), 'utf8')).lagDays, 727, 'ancien calendrier conservé');
  assert.match(warnings.join(' '), /wiki indisponible/);
});
test('run : détails des CE fusionnés dans ces.json + ce-details.json ; échec → champs précédents repris', async () => {
  const outDir = await tmpDir();
  const details = new Map([[191, { lvMax: 100, effects: ['npStart'], obtain: 'permanent', text: { base: ['NP 50%'], mlb: ['NP 60%'] }, imageFull: 'https://x/191.png' }]]);
  await run(base(outDir, { loadCeDetails: async () => details }));
  const c = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  const ce = c.ces.find((x) => x.id === 191);
  assert.equal(ce.lvMax, 100);
  assert.deepEqual(ce.effects, ['npStart']);
  assert.equal(ce.obtain, 'permanent');
  assert.equal(ce.text, undefined, 'le texte reste dans ce-details.json');
  const d = JSON.parse(await readFile(new URL('ce-details.json', outDir), 'utf8'));
  assert.deepEqual(d.details[191], { text: { base: ['NP 50%'], mlb: ['NP 60%'] }, imageFull: 'https://x/191.png' });

  const warnings = [];
  await run(base(outDir, { loadCeDetails: async () => { throw new Error('HTTP 502'); }, warn: (m) => warnings.push(m) }));
  const c2 = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  assert.deepEqual(c2.ces.find((x) => x.id === 191).effects, ['npStart']);
  assert.match(warnings.join(' '), /détails des CE indisponibles/);
});
