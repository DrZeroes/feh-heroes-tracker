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
  assert.equal(next.servants[0].debut, true, 'sans date JP : première bannière où il apparaît');
  assert.equal(next.debut, true);
  assert.equal(live.debut, false, 'servants déjà en NA');
});

test('upcomingBanners : sans décalage connu → vide', () => {
  assert.deepEqual(upcomingBanners(banners, null, '2026-12-05', col, byId), []);
});

test('matchEvent : fenêtre JP de l\'événement, le plus proche gagne', async () => {
  const { matchEvent } = await import('./banners.mjs');
  const events = [
    { name: 'Xmas', eta: '2026-12', startJP: '2024-12-11', endJP: '2024-12-24' },
    { name: 'Campaign', eta: '2026-12', startJP: '2024-12-01', endJP: '2024-12-31' },
    { name: 'NoDate', eta: '2026-12' },
  ];
  assert.equal(matchEvent({ startJP: '2024-12-11' }, events).name, 'Xmas');
  assert.equal(matchEvent({ startJP: '2024-12-10' }, events).name, 'Xmas', '1 jour de marge');
  assert.equal(matchEvent({ startJP: '2024-12-05' }, events).name, 'Campaign');
  assert.equal(matchEvent({ startJP: '2025-02-01' }, events), null);
});

test('clampToMonth : ramène le début dans le mois annoncé, durée conservée', async () => {
  const { clampToMonth } = await import('./banners.mjs');
  assert.deepEqual(clampToMonth('2026-11-25', '2026-12-05', '2026-12'), ['2026-12-01', '2026-12-11']);
  assert.deepEqual(clampToMonth('2027-01-03', '2027-01-10', '2026-12'), ['2026-12-31', '2027-01-07']);
  assert.deepEqual(clampToMonth('2026-12-10', '2026-12-20', '2026-12'), ['2026-12-10', '2026-12-20']);
});

test('upcomingBanners : bannière d\'un événement du wiki → mois du wiki et événement joint', () => {
  const events = [{ name: 'Next event', eta: '2027-01', startJP: '2025-02-01', endJP: '2025-02-10' }];
  const list = upcomingBanners(banners, 700, '2026-12-05T10:00:00Z', col, byId, events);
  const next = list.find((b) => b.id === 'next');
  assert.equal(next.event.name, 'Next event');
  assert.equal(next.naStart, '2027-01-02', '2025-02-01 + 700 j, déjà en janvier : inchangé');
  const late = upcomingBanners(banners, 700, '2026-12-05', col, byId, [{ ...events[0], eta: '2026-12' }]).find((b) => b.id === 'next');
  assert.equal(late.naStart, '2026-12-31', 'ramené dans le mois du wiki');
  assert.equal(list.find((b) => b.id === 'live').event, null);
});

test('upcomingEvents : mois courant inclus, passé exclu, tri', async () => {
  const { upcomingEvents } = await import('./banners.mjs');
  const ev = [{ name: 'B', eta: '2027-01' }, { name: 'old', eta: '2026-11' }, { name: 'A', eta: '2026-12' }, { name: 'x' }];
  assert.deepEqual(upcomingEvents(ev, '2026-12-05').map((e) => e.name), ['A', 'B']);
});

test('upcomingBanners : lancement repéré par la date de sortie JP, rediffusion exclue', () => {
  const ids = new Map([['7', { id: 7, rarity: 5, naAvailable: false, releasedJP: '2025-05-01' }]]);
  const list = upcomingBanners([
    { id: 'debut', startJP: '2025-05-01', endJP: '2025-05-10', servants: [7] },
    { id: 'rerun', startJP: '2025-08-01', endJP: '2025-08-10', servants: [7] },
  ], 700, '2026-12-05', { servants: {}, wanted: {} }, ids);
  assert.deepEqual(list.map((b) => [b.id, b.debut]), [['debut', true], ['rerun', false]]);
});
