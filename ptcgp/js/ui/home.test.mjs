import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setHue } from './home.mjs';

test('setHue : teinte stable par extension, dans 0–359', () => {
  assert.equal(setHue('B4'), setHue('B4'));
  assert.notEqual(setHue('B4'), setHue('B4a'));
  for (const c of ['A1', 'B1', 'C1', 'SP1']) assert.ok(setHue(c) >= 0 && setHue(c) < 360);
});
