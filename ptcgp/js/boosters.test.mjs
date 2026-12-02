import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boosterStats, setCompletion } from './boosters.mjs';

const card = (id, rarity, packs, set = 'X') => ({ id, set, rarity, packs });
const SET = {
  code: 'X', packs: ['P', 'Q'],
  pullRates: { Regular: { appearance_rate: 100, slots: { 1: { C: 100 }, 2: { U: 50, C: 50 } } } },
};
const CARDS = [card('c1', 'C', ['P']), card('c2', 'C', ['P']), card('u1', 'U', ['P']), card('c3', 'C', ['Q']), card('y1', 'C', ['P'], 'Y')];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≉ ${b}`);

test('boosterStats : cartes nouvelles attendues et probabilité d\'au moins une', () => {
  const [q, p] = boosterStats(CARDS, SET, new Set(['c1']));
  assert.equal(q.pack, 'Q');
  close(q.expectedNew, 1.5);
  close(q.pAny, 1);
  assert.deepEqual([q.cards, q.missing], [1, 1]);
  assert.equal(p.pack, 'P');
  close(p.expectedNew, 1.25);
  close(p.pAny, 0.875);
  assert.deepEqual([p.cards, p.missing], [3, 2]);
});
test('boosterStats : types de pack pondérés, cartes « All »', () => {
  const set = {
    code: 'X', packs: ['P'],
    pullRates: {
      Regular: { appearance_rate: 75, slots: { 1: { C: 100 } } },
      Rare: { appearance_rate: 25, slots: { 1: { UR: 100 } } },
    },
  };
  const cards = [card('c1', 'C', ['P']), card('ur', 'UR', ['All'])];
  const [p] = boosterStats(cards, set, new Set(['c1']));
  close(p.expectedNew, 0.25);
  close(p.pAny, 0.25);
  assert.equal(p.cards, 2);
});
test('boosterStats : sans taux de tirage → null, tri par cartes manquantes', () => {
  const res = boosterStats(CARDS, { code: 'X', packs: ['P', 'Q'], pullRates: null }, new Set());
  assert.deepEqual(res.map((r) => [r.pack, r.missing, r.expectedNew, r.pAny]), [['P', 3, null, null], ['Q', 1, null, null]]);
});
test('boosterStats : tout possédé → 0', () => {
  const [q] = boosterStats(CARDS, SET, new Set(['c3']));
  assert.equal(q.pack, 'P');
  const qq = boosterStats(CARDS, SET, new Set(['c3'])).find((r) => r.pack === 'Q');
  close(qq.expectedNew, 0);
  close(qq.pAny, 0);
});
test('setCompletion : total et par rareté dans l\'ordre', () => {
  assert.deepEqual(setCompletion(CARDS, 'X', new Set(['c1', 'u1'])), {
    owned: 2, total: 4,
    byRarity: [{ rarity: 'C', owned: 1, total: 3 }, { rarity: 'U', owned: 1, total: 1 }],
  });
});
test('allBoosters : tous les boosters avec taux, classés par chance d\'une carte nouvelle', async () => {
  const { allBoosters } = await import('./boosters.mjs');
  const sets = [SET, { code: 'Y', packs: ['R'], pullRates: null }];
  const res = allBoosters(CARDS, sets, new Set(['c1']));
  assert.deepEqual(res.map((r) => [r.set, r.pack]), [['X', 'Q'], ['X', 'P']], 'sans taux exclus, pAny décroissant');
  close(res[0].pAny, 1);
  close(res[1].pAny, 0.875);
  assert.equal(res[1].missing, 2);
  const none = allBoosters(CARDS, sets, new Set(['c1', 'c2', 'u1', 'c3']));
  assert.deepEqual(none, [], 'tout possédé → plus rien à conseiller');
});
test('seriesBoosters : par série (récente d\'abord), % possédé et chance par booster, meilleur booster', async () => {
  const { seriesBoosters } = await import('./boosters.mjs');
  const sets = [
    { code: 'X', series: 'A', releaseDate: '2024-01-01', packs: ['P', 'Q'], pullRates: SET.pullRates },
    { code: 'Z', series: 'B', releaseDate: '2025-01-01', packs: ['R'], pullRates: null },
    { code: 'PROMO-A', series: 'A', releaseDate: '2024-01-01', packs: ['Vol. 1'], pullRates: null },
  ];
  const cards = [...CARDS, card('z1', 'C', ['R'], 'Z'), card('pr', 'C', ['Vol. 1'], 'PROMO-A')];
  const res = seriesBoosters(cards, sets, new Set(['c1']));
  assert.deepEqual(res.map((s) => s.series), ['B', 'A'], 'série la plus récente d\'abord, promos exclues');
  const a = res[1];
  assert.deepEqual(a.packs.map((p) => [p.set, p.pack]), [['X', 'P'], ['X', 'Q']]);
  const p = a.packs[0];
  close(p.pctOwned, 1 / 3);
  close(p.pAny, 0.875);
  assert.equal(a.best.pack, 'Q', 'meilleure chance de la série');
  assert.equal(res[0].best, null, 'pas de taux → pas de meilleur booster');
  assert.equal(res[0].packs[0].pAny, null);
});
