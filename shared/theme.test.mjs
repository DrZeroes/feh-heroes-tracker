import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDark, nextTheme, normalizeStoredTheme } from './theme.mjs';

test('isDark : attribut explicite prioritaire', () => {
  assert.equal(isDark('dark', false), true);
  assert.equal(isDark('light', true), false);
});
test('isDark : sans attribut, suit la préférence système', () => {
  assert.equal(isDark(undefined, true), true);
  assert.equal(isDark('', false), false);
});
test('nextTheme : inverse le thème effectif', () => {
  assert.equal(nextTheme('dark', false), 'light');
  assert.equal(nextTheme(undefined, false), 'dark');
  assert.equal(nextTheme(undefined, true), 'light');
});
test('normalizeStoredTheme : seulement light/dark', () => {
  assert.equal(normalizeStoredTheme('dark'), 'dark');
  assert.equal(normalizeStoredTheme('light'), 'light');
  assert.equal(normalizeStoredTheme('auto'), null);
  assert.equal(normalizeStoredTheme(null), null);
});
