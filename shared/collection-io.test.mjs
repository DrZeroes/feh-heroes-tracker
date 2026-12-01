import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSections, unknownIds, withUpdated } from './collection-io.mjs';

test('mergeSections : fusion par id, incoming gagne, autres champs conservés', () => {
  const base = { version: 2, owned: { a: { m: 1 }, b: { m: 2 } }, wanted: { x: 1 } };
  const incoming = { version: 2, owned: { b: { m: 9 }, c: { m: 3 } } };
  const out = mergeSections(base, incoming, ['owned', 'wanted']);
  assert.deepEqual(out, {
    version: 2,
    owned: { a: { m: 1 }, b: { m: 9 }, c: { m: 3 } },
    wanted: { x: 1 },
  });
  assert.deepEqual(base.owned.b, { m: 2 }, 'base non modifiée');
});
test('unknownIds : ids absents du catalogue, toutes sections, sans doublon', () => {
  const col = { owned: { a: {}, z: {} }, wanted: { z: {}, y: {} } };
  assert.deepEqual([...unknownIds(col, ['owned', 'wanted'], new Set(['a']))].sort(), ['y', 'z']);
});
test('unknownIds : section absente tolérée', () => {
  assert.equal(unknownIds({}, ['owned'], new Set()).size, 0);
});
test('withUpdated : date du jour au format ISO, copie', () => {
  const col = { owned: {} };
  const out = withUpdated(col, new Date('2026-12-01T10:00:00Z'));
  assert.equal(out.updated, '2026-12-01');
  assert.equal(col.updated, undefined);
});
