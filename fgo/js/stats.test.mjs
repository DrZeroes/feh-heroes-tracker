import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_CAP, isGrailed, COUNTERS, counters, completion, timeline, wishlistSummary, ceSummary } from './stats.mjs';
import { emptyCollection, addServant, setServantField, setWanted, setWantedPriority, setCe } from './collection.mjs';

const byId = new Map([['1', { id: 1, rarity: 4 }], ['413', { id: 413, rarity: 5 }], ['107', { id: 107, rarity: 0 }]]);

test('LEVEL_CAP / isGrailed (grails ou niveau au-delà du plafond)', () => {
  assert.deepEqual(LEVEL_CAP, { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 });
  assert.equal(isGrailed({ grails: 0, level: 90 }, 5), false);
  assert.equal(isGrailed({ grails: 0, level: 91 }, 5), true);
  assert.equal(isGrailed({ grails: 0, level: 81 }, 4), true);
  assert.equal(isGrailed({ grails: 2, level: 1 }, 4), true);
  assert.equal(isGrailed({ grails: 0, level: 66 }, 0), true);
});
test('counters : chaque palier', () => {
  let c = addServant(addServant(addServant(emptyCollection(), 1), 413), 107);
  const set = (id, f, v) => { c = setServantField(c, id, f, v); };
  set(413, 'npLevel', 5);
  for (const f of ['skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3']) set(413, f, 10);
  set(413, 'append4', 1);
  for (let i = 1; i <= 5; i += 1) set(413, `card${i}`, 500);
  set(413, 'bond', 15);
  set(413, 'level', 120);
  set(1, 'level', 85);
  set(1, 'append5', 3);
  assert.deepEqual(COUNTERS, ['np5', 'skills10', 'appends10', 'append4', 'append5', 'cards500', 'bond15', 'grailed', 'lv120']);
  assert.deepEqual(counters(c, byId), {
    np5: 1, skills10: 1, appends10: 1, append4: 1, append5: 1, cards500: 1, bond15: 1, grailed: 2, lv120: 1,
  });
});
test('counters : servant hors catalogue ignoré pour grailed seulement', () => {
  const c = setServantField(addServant(emptyCollection(), 999), 999, 'npLevel', 5);
  assert.equal(counters(c, byId).np5, 1);
  assert.equal(counters(c, byId).grailed, 0);
});
test('completion : ordre imposé, valeurs inconnues en fin', () => {
  const servants = [
    { id: 1, classGroup: 'shielder' }, { id: 2, classGroup: 'saber' }, { id: 3, classGroup: 'saber' }, { id: 4, classGroup: 'zzz' },
  ];
  assert.deepEqual(completion(servants, new Set(['2', '4']), 'classGroup', ['saber', 'archer', 'shielder']), [
    { value: 'saber', owned: 1, total: 2 },
    { value: 'shielder', owned: 0, total: 1 },
    { value: 'zzz', owned: 1, total: 1 },
  ]);
});
test('timeline : par mois, croissant, sans date ignoré', () => {
  let c = addServant(addServant(addServant(emptyCollection(), 1), 2), 3);
  c = setServantField(c, 1, 'date', '2026-11-30');
  c = setServantField(c, 2, 'date', '2026-10-02');
  c = setServantField(c, 3, 'date', null);
  assert.deepEqual(timeline(c), [{ month: '2026-10', count: 1 }, { month: '2026-11', count: 1 }]);
});
test('wishlistSummary / ceSummary', () => {
  let c = setWanted(setWanted(emptyCollection(), 1, true), 444, true);
  c = setWantedPriority(c, 444, 'high');
  assert.deepEqual(wishlistSummary(c, new Set(['1'])), { wanted: 2, missing: 1, high: 1, normal: 1 });
  c = setCe(setCe(setCe(c, 1, {}), 191, { mlb: true }), 99999, {});
  assert.deepEqual(ceSummary(c, [{ id: 1 }, { id: 2 }, { id: 191 }]), { owned: 2, total: 3, mlb: 1 });
});
test('completion : facette multivaluée (un servant compte dans chacun de ses modes)', () => {
  const servants = [{ id: 1, obtain: ['permanent', 'friendPoint'] }, { id: 2, obtain: ['limited'] }, { id: 3, obtain: [] }];
  assert.deepEqual(completion(servants, new Set(['1']), 'obtain', ['permanent', 'limited', 'friendPoint']), [
    { value: 'permanent', owned: 1, total: 1 },
    { value: 'limited', owned: 0, total: 1 },
    { value: 'friendPoint', owned: 1, total: 1 },
  ]);
});
