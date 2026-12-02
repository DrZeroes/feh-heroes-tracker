import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COPIES, emptyCollection, clampCount, migratePtcgpCollection, setCount, addCopy, removeCopy,
  setWanted, setWantedPriority, setWantedNote, ownedIds,
} from './collection.mjs';

test('emptyCollection / clampCount', () => {
  assert.equal(MAX_COPIES, 99);
  assert.deepEqual(emptyCollection('2026-12-01'), { version: 1, updated: '2026-12-01', cards: {}, wanted: {} });
  assert.equal(clampCount(3.7), 3);
  assert.equal(clampCount(-2), 0);
  assert.equal(clampCount(500), 99);
  assert.equal(clampCount('x'), 0);
});
test('migratePtcgpCollection : tolère null, retire les 0, borne, normalise wanted', () => {
  assert.deepEqual(Object.keys(migratePtcgpCollection(null)), ['version', 'updated', 'cards', 'wanted']);
  const m = migratePtcgpCollection({ cards: { 'A1-001': 7, 'A1-002': 0, 'A1-004': 150, bad: 'x' }, wanted: { 'A1-284': true, x: { priority: 'urgent', note: 3 } } });
  assert.deepEqual(m.cards, { 'A1-001': 7, 'A1-004': 99 });
  assert.deepEqual(m.wanted['A1-284'], { priority: 'normal', note: '' });
  assert.deepEqual(m.wanted.x, { priority: 'normal', note: '' });
  assert.deepEqual(migratePtcgpCollection({ cards: [1, 2] }).cards, { 0: 1, 1: 2 });
});
test('setCount / addCopy / removeCopy : immuables', () => {
  const c0 = emptyCollection();
  const c1 = addCopy(c0, 'A1-001');
  assert.deepEqual(c0.cards, {});
  assert.equal(c1.cards['A1-001'], 1);
  const c2 = addCopy(addCopy(c1, 'A1-001'), 'A1-001');
  assert.equal(c2.cards['A1-001'], 3);
  assert.equal(removeCopy(c2, 'A1-001').cards['A1-001'], 2);
  assert.deepEqual(removeCopy(c1, 'A1-001').cards, {});
  assert.equal(removeCopy(c0, 'A1-001'), c0, 'rien à retirer → même objet');
  assert.equal(setCount(c1, 'A1-001', 1), c1, 'inchangé → même objet');
  assert.deepEqual(setCount(c1, 'A1-001', 0).cards, {});
  assert.equal(setCount(c0, 'A1-002', 120).cards['A1-002'], 99);
  assert.equal(addCopy(setCount(c0, 'A1-002', 99), 'A1-002').cards['A1-002'], 99);
});
test('wishlist et ownedIds', () => {
  let c = setWanted(emptyCollection(), 'A1-284', true);
  assert.deepEqual(c.wanted['A1-284'], { priority: 'normal', note: '' });
  assert.equal(setWanted(c, 'A1-284', true), c);
  c = setWantedNote(setWantedPriority(c, 'A1-284', 'high'), 'A1-284', 'couronne');
  assert.deepEqual(c.wanted['A1-284'], { priority: 'high', note: 'couronne' });
  assert.equal(setWantedPriority(c, 'A1-284', 'urgent'), c);
  assert.deepEqual(setWanted(c, 'A1-284', false).wanted, {});
  assert.deepEqual([...ownedIds(addCopy(addCopy(emptyCollection(), 'B'), 'A'))].sort(), ['A', 'B']);
});
