import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  PROMO_TAB, RARITY_ORDER, pad3, cardId, flattenSets, normStage, buildCards, buildSets,
} from './normalize.mjs';

const fx = JSON.parse(await readFile(new URL('../fixtures/flibustier-sample.json', import.meta.url), 'utf8'));

test('constantes et ids', () => {
  assert.deepEqual(PROMO_TAB, { 'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C' });
  assert.equal(RARITY_ORDER.length, 13);
  assert.equal(RARITY_ORDER.at(-1), 'PROMO');
  assert.equal(pad3(7), '007');
  assert.equal(cardId('PROMO-A', 2), 'PROMO-A-002');
});
test('flattenSets : ordre du fichier, série, noms FR/EN', () => {
  const sets = flattenSets(fx.sets);
  assert.deepEqual(sets.map((s) => s.code), ['A1', 'PROMO-A', 'B4b', 'C1', 'SP1']);
  assert.deepEqual(sets.map((s) => s.series), ['A', 'A', 'B', 'C', 'Special']);
  const a1 = sets[0];
  assert.deepEqual(a1.name, { en: 'Genetic Apex', fr: 'Puissance Génétique' });
  assert.equal(a1.releaseDate, '2024-10-30');
  assert.deepEqual(a1.packs, ['Charizard', 'Mewtwo', 'Pikachu']);
  assert.deepEqual(flattenSets(undefined), []);
});
test('normStage', () => {
  assert.equal(normStage('basic'), 'basic');
  assert.equal(normStage(1), 'stage1');
  assert.equal(normStage('2'), 'stage2');
  assert.equal(normStage(''), null);
  assert.equal(normStage(undefined), null);
});
test('buildCards : ids, noms FR, tri par extension puis numéro, champs absents', () => {
  const cards = buildCards(fx.cardsExtra, fx.cardsFr, flattenSets(fx.sets));
  assert.equal(cards.length, 16);
  assert.deepEqual(cards.slice(0, 4).map((c) => c.id), ['A1-001', 'A1-002', 'A1-004', 'A1-033']);
  assert.deepEqual(cards.map((c) => c.set).filter((v, i, a) => a.indexOf(v) === i), ['A1', 'PROMO-A', 'B4b', 'C1', 'SP1']);
  const bulba = cards[0];
  assert.deepEqual(bulba, {
    id: 'A1-001', set: 'A1', number: 1, name: { en: 'Bulbasaur', fr: 'Bulbizarre' }, rarity: 'C',
    rarityCode: 'C', packs: ['Mewtwo'], element: 'grass', type: 'pokemon', stage: 'basic', health: 70, print: 'cPK_10_000010_00_FUSHIGIDANE_C',
  });
  assert.equal(cards.find((c) => c.id === 'A1-004').stage, 'stage2');
  const surge = cards.find((c) => c.id === 'A1-226');
  assert.equal(surge.element, null);
  assert.equal(surge.type, 'supporter');
  assert.equal(surge.stage, null);
  assert.equal(surge.health, null);
  assert.deepEqual(cards.find((c) => c.id === 'A1-283').packs, []);
  assert.equal(cards.find((c) => c.id === 'PROMO-A-002').name.fr, 'Vitesse +');
  assert.equal(buildCards([{ set: 'ZZ', number: 1, name: 'x' }], [], flattenSets(fx.sets)).length, 0);
});
test('buildSets : image et taux de tirage', () => {
  const images = new Map([['A1', { source: 'tcgdex', set: 'A1' }]]);
  const sets = buildSets(flattenSets(fx.sets), fx.pullRates, images);
  assert.deepEqual(sets[0].image, { source: 'tcgdex', set: 'A1' });
  assert.deepEqual(Object.keys(sets[0].pullRates), ['Regular Pack', 'Rare Pack']);
  assert.deepEqual(sets[3].image, { source: 'none', set: null });
  assert.equal(sets[3].pullRates, null);
});
test('promos : rareté « PROMO » (pas de losanges en jeu), code d\'origine conservé', () => {
  const cards = buildCards(fx.cardsExtra, fx.cardsFr, flattenSets(fx.sets));
  const p = cards.find((c) => c.id === 'PROMO-A-001');
  assert.equal(p.rarity, 'PROMO');
  assert.equal(p.rarityCode, 'C');
  assert.equal(cards.find((c) => c.id === 'A1-001').rarity, 'C');
});

test('mergePullRates : la source prime, le manuel comble les trous, les clés _ sont ignorées', async () => {
  const { mergePullRates } = await import('./normalize.mjs');
  const r = mergePullRates({ A1: { src: 1 } }, { _note: 'x', A1: { manual: 1 }, C1: { manual: 2 } });
  assert.deepEqual(r, { A1: { src: 1 }, C1: { manual: 2 } });
  assert.deepEqual(mergePullRates(null, null), {});
});
