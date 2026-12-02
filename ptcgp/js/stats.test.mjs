import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completion, copiesSummary, wishlistSummary } from './stats.mjs';

test('completion : facette simple et multivaluée', () => {
  const cards = [{ id: 'a', set: 'A1', packs: ['P', 'Q'] }, { id: 'b', set: 'A1', packs: ['P'] }, { id: 'c', set: 'B1', packs: [] }];
  assert.deepEqual(completion(cards, new Set(['a']), 'set', ['A1', 'B1']), [
    { value: 'A1', owned: 1, total: 2 }, { value: 'B1', owned: 0, total: 1 },
  ]);
  assert.deepEqual(completion(cards, new Set(['a']), 'pack', ['Q', 'P']), [
    { value: 'Q', owned: 1, total: 1 }, { value: 'P', owned: 1, total: 2 },
  ]);
});
test('copiesSummary / wishlistSummary', () => {
  assert.deepEqual(copiesSummary({ cards: { a: 3, b: 1 } }), { distinct: 2, copies: 4, duplicates: 2 });
  const col = { cards: { a: 1 }, wanted: { a: { priority: 'high' }, z: { priority: 'normal' } } };
  assert.deepEqual(wishlistSummary(col, new Set(['a'])), { wanted: 2, missing: 1, high: 1, normal: 1 });
});
