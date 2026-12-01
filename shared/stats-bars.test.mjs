import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockMax, barMetrics } from './stats-bars.mjs';

test('blockMax : max des count, au moins 1', () => {
  assert.equal(blockMax([{ count: 3 }, { count: 7 }]), 7);
  assert.equal(blockMax([{ owned: 1, total: 2 }]), 1);
  assert.equal(blockMax([]), 1);
});
test('barMetrics : jauge de complétion', () => {
  assert.deepEqual(barMetrics({ owned: 1, total: 4 }, 1), { pct: 25, done: false, text: '1 / 4' });
  assert.deepEqual(barMetrics({ owned: 4, total: 4 }, 1), { pct: 100, done: true, text: '4 / 4' });
  assert.deepEqual(barMetrics({ owned: 0, total: 0 }, 1), { pct: 0, done: false, text: '0 / 0' });
});
test('barMetrics : barre relative au max', () => {
  assert.deepEqual(barMetrics({ count: 5 }, 10), { pct: 50, done: false, text: '5' });
  assert.deepEqual(barMetrics({}, 10), { pct: 0, done: false, text: '0' });
});
