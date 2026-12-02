import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortPacks } from './boosters.mjs';

const P = [
  { pack: 'a', releaseDate: '2025-01-01', pctOwned: 0.9, pAny: 0.1 },
  { pack: 'b', releaseDate: '2025-06-01', pctOwned: 0.5, pAny: null },
  { pack: 'c', releaseDate: '2025-03-01', pctOwned: 0.7, pAny: 0.4 },
];
const names = (l) => l.map((p) => p.pack).join('');

test('sortPacks : date décroissante par défaut', () => assert.equal(names(sortPacks(P)), 'bca'));
test('sortPacks : % possédé croissant par défaut, puis inversé', () => {
  assert.equal(names(sortPacks(P, 'owned')), 'bca');
  assert.equal(names(sortPacks(P, 'owned', 'desc')), 'acb');
});
test('sortPacks : chance — sans taux toujours en dernier', () => {
  assert.equal(names(sortPacks(P, 'chance')), 'cab');
  assert.equal(names(sortPacks(P, 'chance', 'asc')), 'acb');
});
test('sortPacks : ne modifie pas la liste d’origine', () => { sortPacks(P, 'owned'); assert.equal(names(P), 'abc'); });
