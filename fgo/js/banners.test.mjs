import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upcomingBanners, addDays } from './banners.mjs';

const byId = new Map([
  ['1', { id: 1, rarity: 5, naAvailable: true }],
  ['2', { id: 2, rarity: 3, naAvailable: true }],
  ['3', { id: 3, rarity: 5, naAvailable: false }],
]);
const banners = [
  { id: 'past', startJP: '2024-01-01', endJP: '2024-01-10', servants: [1] },
  { id: 'live', startJP: '2025-01-01', endJP: '2025-01-20', servants: [1, 2] },
  { id: 'next', startJP: '2025-02-01', endJP: '2025-02-10', servants: [3, 99] },
  { id: 'ghost', startJP: '2025-03-01', endJP: '2025-03-10', servants: [99] },
];
const col = { servants: { 1: {} }, wanted: { 3: {} } };

test('addDays', () => {
  assert.equal(addDays('2025-01-01', 700), '2026-12-02');
});

test('upcomingBanners : fenêtre, dates NA estimées, en cours, intérêt', () => {
  const list = upcomingBanners(banners, 700, '2026-12-05T10:00:00Z', col, byId);
  assert.deepEqual(list.map((b) => b.id), ['live', 'next']);
  const [live, next] = list;
  assert.equal(live.naStart, '2026-12-02');
  assert.equal(live.naEnd, '2026-12-21');
  assert.equal(live.live, true);
  assert.equal(live.interesting, false, '5★ possédé, seul un 3★ manque');
  assert.deepEqual(live.servants.map((x) => [x.s.id, x.owned]), [[1, true], [2, false]]);
  assert.equal(next.live, false);
  assert.equal(next.wanted, true);
  assert.equal(next.interesting, true);
  assert.equal(next.servants.length, 1, 'servant inconnu ignoré');
  assert.equal(next.servants[0].newNa, true);
});

test('upcomingBanners : sans décalage connu → vide', () => {
  assert.deepEqual(upcomingBanners(banners, null, '2026-12-05', col, byId), []);
});
