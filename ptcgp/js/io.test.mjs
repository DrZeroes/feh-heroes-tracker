import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNative, planImport, applySheetImport } from './io.mjs';
import { emptyCollection, addCopy, setWanted } from './collection.mjs';

const base = setWanted(addCopy(addCopy(emptyCollection(), 'A1-001'), 'A1-002'), 'A1-284', true);

test('isNative', () => {
  assert.equal(isNative({ cards: {} }), true);
  assert.equal(isNative({ wanted: {} }), true);
  assert.equal(isNative({}), false);
  assert.equal(isNative([]), false);
  assert.equal(isNative(null), false);
});
test('planImport : remplacer, fusionner, ids inconnus, erreur', () => {
  const file = { cards: { 'A1-002': 3, 'ZZ-001': 1 }, wanted: {} };
  const rep = planImport(file, base, { cardIds: new Set(['A1-001', 'A1-002']) });
  assert.deepEqual(rep.collection.cards, { 'A1-002': 3, 'ZZ-001': 1 });
  assert.equal(rep.unknown, 1);
  const mer = planImport(file, base, { merge: true, cardIds: new Set(['A1-001', 'A1-002']) });
  assert.deepEqual(mer.collection.cards, { 'A1-001': 1, 'A1-002': 3, 'ZZ-001': 1 });
  assert.ok(mer.collection.wanted['A1-284']);
  assert.throws(() => planImport({ foo: 1 }, base), /import\.error/);
});
test('applySheetImport : remplacer garde la wishlist, fusionner garde le reste', () => {
  const rep = applySheetImport(base, { 'A1-003': 2 }, false);
  assert.deepEqual(rep.cards, { 'A1-003': 2 });
  assert.ok(rep.wanted['A1-284']);
  const mer = applySheetImport(base, { 'A1-002': 5 }, true);
  assert.deepEqual(mer.cards, { 'A1-001': 1, 'A1-002': 5 });
});
