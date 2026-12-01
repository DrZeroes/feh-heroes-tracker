import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, ownedCount } from './hub-counts.mjs';

test('GAMES : FEH et FGO prêts', () => {
  const feh = GAMES.find((g) => g.id === 'feh');
  const fgo = GAMES.find((g) => g.id === 'fgo');
  assert.deepEqual(feh, { id: 'feh', path: 'feh/', lsKey: 'feh-collection-v1', field: 'owned', ready: true });
  assert.deepEqual(fgo, { id: 'fgo', path: 'fgo/', lsKey: 'fgo-collection-v1', field: 'servants', ready: true });
  const ptcgp = GAMES.find((g) => g.id === 'ptcgp');
  assert.deepEqual(ptcgp, { id: 'ptcgp', path: 'ptcgp/', lsKey: 'ptcgp-collection-v1', field: 'cards', ready: true });
  assert.deepEqual(GAMES.map((g) => g.id), ['feh', 'fgo', 'ptcgp']);
});
test('ownedCount : nombre de clés du champ', () => {
  assert.equal(ownedCount('{"owned":{"a":{},"b":{}}}', 'owned'), 2);
  assert.equal(ownedCount('{"owned":{}}', 'owned'), 0);
  assert.equal(ownedCount('{"version":2}', 'owned'), 0);
});
test('ownedCount : pas de collection ou JSON invalide → null', () => {
  assert.equal(ownedCount(null, 'owned'), null);
  assert.equal(ownedCount('{oops', 'owned'), null);
});
