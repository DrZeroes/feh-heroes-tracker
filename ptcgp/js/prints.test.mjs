import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printGroups, linkedIds, setCountLinked, syncLinked } from './prints.mjs';
import { emptyCollection, setCount } from './collection.mjs';

// Vieil Ambre : A1-218, A1a-063 et A4b-312 partagent l'illustration ; A4b-313 est une variante distincte.
const CARDS = [
  { id: 'A1-218', print: 'cTR_10_000100_00_HIMITSUNOKOHAKU_C' },
  { id: 'A1a-063', print: 'cTR_10_000100_00_HIMITSUNOKOHAKU_C' },
  { id: 'A4b-312', print: 'cTR_10_000100_00_HIMITSUNOKOHAKU_C' },
  { id: 'A4b-313', print: 'cTR_10_000100_01_HIMITSUNOKOHAKU_C' },
  { id: 'X-001', print: null },
  { id: 'X-002', print: null },
];

test('printGroups : seules les illustrations partagées forment un groupe, ordre du catalogue', () => {
  const g = printGroups(CARDS);
  assert.deepEqual(g.get('A1a-063'), ['A1-218', 'A1a-063', 'A4b-312']);
  assert.equal(g.get('A1-218'), g.get('A4b-312'));
  assert.equal(g.has('A4b-313'), false);
  assert.equal(g.has('X-001'), false, 'print absent → jamais lié');
});
test('linkedIds : groupe ou la carte seule', () => {
  const g = printGroups(CARDS);
  assert.deepEqual(linkedIds(g, 'A4b-312'), ['A1-218', 'A1a-063', 'A4b-312']);
  assert.deepEqual(linkedIds(g, 'A4b-313'), ['A4b-313']);
});
test('setCountLinked : même nombre sur toutes les réimpressions, variantes non touchées', () => {
  const g = printGroups(CARDS);
  let c = setCountLinked(emptyCollection(), g, 'A1-218', 23);
  c = setCountLinked(c, g, 'A4b-313', 1);
  assert.deepEqual(c.cards, { 'A1-218': 23, 'A1a-063': 23, 'A4b-312': 23, 'A4b-313': 1 });
  assert.deepEqual(setCountLinked(c, g, 'A1a-063', 0).cards, { 'A4b-313': 1 });
  assert.equal(setCountLinked(c, g, 'A1-218', 23), c, 'inchangé → même objet');
});
test('syncLinked : aligne chaque groupe sur le plus grand nombre', () => {
  const g = printGroups(CARDS);
  let c = setCount(setCount(emptyCollection(), 'A1-218', 2), 'A4b-312', 5);
  c = setCount(c, 'A4b-313', 1);
  assert.deepEqual(syncLinked(c, g).cards, { 'A1-218': 5, 'A1a-063': 5, 'A4b-312': 5, 'A4b-313': 1 });
  const done = syncLinked(c, g);
  assert.equal(syncLinked(done, g), done, 'déjà aligné → même objet');
});
test('collapseReprints : une carte par groupe, la première dans l\'ordre de la liste', async () => {
  const { collapseReprints } = await import('./prints.mjs');
  const g = printGroups(CARDS);
  assert.deepEqual(collapseReprints(CARDS, g).map((c) => c.id), ['A1-218', 'A4b-313', 'X-001', 'X-002']);
  const onlyA1a = CARDS.filter((c) => c.id !== 'A1-218');
  assert.deepEqual(collapseReprints(onlyA1a, g).map((c) => c.id), ['A1a-063', 'A4b-313', 'X-001', 'X-002']);
  assert.deepEqual(collapseReprints([...CARDS].reverse(), g).map((c) => c.id), ['X-002', 'X-001', 'A4b-313', 'A4b-312']);
});
