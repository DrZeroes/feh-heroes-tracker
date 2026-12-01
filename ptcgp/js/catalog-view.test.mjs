import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHIP_FACETS, ELEMENT_ORDER, TYPE_ORDER, SORTS, DEFAULT_DIR, raritySymbol, selectedValues, toggleValue,
  parseSort, facetOptions, filterCards, sortCards,
} from './catalog-view.mjs';

const SETS = [{ code: 'A1', packs: ['Charizard', 'Mewtwo', 'Pikachu'] }, { code: 'B4b', packs: ['Deluxe Pack Mega'] }];
const C = [
  { id: 'A1-001', set: 'A1', number: 1, name: { en: 'Bulbasaur', fr: 'Bulbizarre' }, rarity: 'C', packs: ['Mewtwo'], element: 'grass', type: 'pokemon' },
  { id: 'A1-033', set: 'A1', number: 33, name: { en: 'Charmander', fr: 'Salamèche' }, rarity: 'C', packs: ['Charizard'], element: 'fire', type: 'pokemon' },
  { id: 'A1-284', set: 'A1', number: 284, name: { en: 'Charizard ex', fr: 'Dracaufeu-ex' }, rarity: 'UR', packs: ['Charizard', 'Mewtwo', 'Pikachu'], element: 'fire', type: 'pokemon' },
  { id: 'A1-226', set: 'A1', number: 226, name: { en: 'Lt. Surge', fr: 'Major Bob' }, rarity: 'U', packs: ['Pikachu'], element: null, type: 'supporter' },
  { id: 'B4b-001', set: 'B4b', number: 1, name: { en: 'Bulbasaur', fr: 'Bulbizarre' }, rarity: 'C', packs: ['All'], element: 'grass', type: 'pokemon' },
];
const ids = (l) => l.map((c) => c.id);

test('constantes et symboles', () => {
  assert.deepEqual(CHIP_FACETS, ['set', 'pack', 'rarity', 'element', 'type']);
  assert.equal(ELEMENT_ORDER.length, 10);
  assert.equal(TYPE_ORDER[0], 'pokemon');
  assert.deepEqual(SORTS, ['id', 'name', 'rarity']);
  assert.deepEqual(DEFAULT_DIR, { id: 'asc', name: 'asc', rarity: 'desc' });
  assert.equal(raritySymbol('RR'), '◆◆◆◆');
  assert.equal(raritySymbol('SAR'), '★★');
  assert.equal(raritySymbol('UR'), '♛');
  assert.equal(raritySymbol('ZZ'), 'ZZ');
  assert.deepEqual(toggleValue(['A1'], 'B4b'), ['A1', 'B4b']);
  assert.deepEqual(selectedValues('A1'), ['A1']);
  assert.deepEqual(parseSort('rarity'), { key: 'rarity', dir: 'desc' });
  assert.deepEqual(parseSort('bad'), { key: 'id', dir: 'asc' });
});
test('facetOptions : ordre des extensions, boosters, raretés, éléments', () => {
  assert.deepEqual(facetOptions(C, 'set', SETS), ['A1', 'B4b']);
  assert.deepEqual(facetOptions(C, 'pack', SETS), ['Charizard', 'Mewtwo', 'Pikachu']);
  assert.deepEqual(facetOptions(C, 'rarity', SETS), ['C', 'U', 'UR']);
  assert.deepEqual(facetOptions(C, 'element', SETS), ['grass', 'fire']);
  assert.deepEqual(facetOptions(C, 'type', SETS), ['pokemon', 'supporter']);
});
test('filterCards : facettes, boosters (All), recherche FR/EN/id, statut', () => {
  assert.deepEqual(ids(filterCards(C, { filters: { set: ['A1'], element: ['fire'] } })), ['A1-033', 'A1-284']);
  assert.deepEqual(ids(filterCards(C, { filters: { pack: ['Pikachu'] } })), ['A1-284', 'A1-226', 'B4b-001']);
  assert.deepEqual(ids(filterCards(C, { filters: { rarity: ['UR', 'U'] } })), ['A1-284', 'A1-226']);
  assert.deepEqual(ids(filterCards(C, { query: 'salameche' })), ['A1-033']);
  assert.deepEqual(ids(filterCards(C, { query: 'charizard' })), ['A1-284']);
  assert.deepEqual(ids(filterCards(C, { query: 'b4b-0' })), ['B4b-001']);
  const owned = new Set(['A1-001']);
  assert.deepEqual(ids(filterCards(C, { status: 'owned', owned })), ['A1-001']);
  assert.equal(filterCards(C, { status: 'missing', owned }).length, 4);
  assert.deepEqual(ids(filterCards(C, { status: 'wanted', wanted: new Set(['A1-284']) })), ['A1-284']);
});
test('sortCards : n° (ordre des extensions), nom selon la langue, rareté', () => {
  assert.deepEqual(ids(sortCards(C, 'id-asc', SETS, 'fr')), ['A1-001', 'A1-033', 'A1-226', 'A1-284', 'B4b-001']);
  assert.deepEqual(ids(sortCards(C, 'id-desc', SETS, 'fr')).slice(0, 2), ['B4b-001', 'A1-284']);
  assert.deepEqual(ids(sortCards(C, 'name-asc', SETS, 'fr')), ['A1-001', 'B4b-001', 'A1-284', 'A1-226', 'A1-033']);
  assert.deepEqual(ids(sortCards(C, 'name-asc', SETS, 'en')).slice(0, 2), ['A1-001', 'B4b-001']);
  assert.deepEqual(ids(sortCards(C, 'rarity-desc', SETS, 'fr'))[0], 'A1-284');
});
