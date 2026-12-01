import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectFormat, planImport } from './io.mjs';
import { emptyCollection, addServant, setServantField, setWanted, setCe } from './collection.mjs';

const sample = JSON.parse(await readFile(new URL('./fixtures/fategc-sample.json', import.meta.url), 'utf8'));
const servantIds = new Set(['1', '16', '191', '413', '444']);
const ceIds = new Set(['1', '2']);

test('detectFormat', () => {
  assert.equal(detectFormat(sample), 'fategc');
  assert.equal(detectFormat({ version: 1, servants: {} }), 'native');
  assert.equal(detectFormat({ ces: {} }), 'native');
  assert.equal(detectFormat({}), null);
  assert.equal(detectFormat([]), null);
  assert.equal(detectFormat('x'), null);
  assert.equal(detectFormat(null), null);
});
test('planImport : format inconnu → erreur', () => {
  assert.throws(() => planImport({ foo: 1 }, emptyCollection()), /import\.error/);
});
test('natif remplacer : collection du fichier, ids inconnus comptés par espace', () => {
  const file = { servants: { 413: {}, 777: {} }, wanted: { 191: {} }, ces: { 191: {}, 1: {} } };
  const r = planImport(file, addServant(emptyCollection(), 1), { servantIds, ceIds });
  assert.equal(r.format, 'native');
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['413', '777']);
  assert.equal(r.unknown, 2, '777 (servant) + 191 (CE) — le 191 servant de la wishlist est connu');
  assert.deepEqual(r.warnings, []);
});
test('natif fusionner : sections fusionnées, bloc fategc conservé si le fichier n\'en a pas', () => {
  const base = { ...setWanted(addServant(emptyCollection(), 1), 444, true), fategc: { version: 'fategc-0.6.0' } };
  const r = planImport({ servants: { 413: { npLevel: 2 } }, ces: { 2: { mlb: true } } }, base, { merge: true, servantIds, ceIds });
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['1', '413']);
  assert.ok(r.collection.wanted['444']);
  assert.equal(r.collection.ces['2'].mlb, true);
  assert.deepEqual(r.collection.fategc, { version: 'fategc-0.6.0' });
  const r2 = planImport({ servants: {}, fategc: { version: 'fategc-9' } }, base, { merge: true });
  assert.deepEqual(r2.collection.fategc, { version: 'fategc-9' });
});
test('fategc remplacer : servants du fichier, wishlist et CE gardées', () => {
  let cur = setServantField(addServant(emptyCollection(), 999), 999, 'npLevel', 3);
  cur = setCe(setWanted(cur, 444, true), 1, {});
  const r = planImport(sample, cur, { servantIds, ceIds });
  assert.equal(r.format, 'fategc');
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['1', '413']);
  assert.ok(r.collection.wanted['444']);
  assert.ok(r.collection.ces['1']);
  assert.equal(r.collection.fategc.profile.name, 'Test Master');
  assert.equal(r.unknown, 0);
});
test('fategc fusionner : servants existants gardés, fichier prioritaire, bloc fategc du fichier', () => {
  let cur = setServantField(addServant(emptyCollection(), 999), 999, 'npLevel', 3);
  cur = setServantField(addServant(cur, 413), 413, 'npLevel', 1);
  cur = { ...cur, fategc: { version: 'old' } };
  const r = planImport(sample, cur, { merge: true, servantIds, ceIds });
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['1', '413', '999']);
  assert.equal(r.collection.servants['413'].npLevel, 3);
  assert.equal(r.collection.servants['999'].npLevel, 3);
  assert.equal(r.collection.fategc.version, 'fategc-0.6.0');
  assert.equal(r.unknown, 1);
});
test('fategc : avertissements transmis', () => {
  const j = JSON.parse(JSON.stringify(sample));
  j.profiles.push({ ...j.profiles[0], id: 2 });
  assert.deepEqual(planImport(j, emptyCollection()).warnings, ['fategc.multipleProfiles']);
});
