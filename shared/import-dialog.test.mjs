import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceOf } from './import-dialog.mjs';

test('choiceOf : fusionner / remplacer, tout le reste = annulé', () => {
  assert.equal(choiceOf('merge'), 'merge');
  assert.equal(choiceOf('replace'), 'replace');
  assert.equal(choiceOf('cancel'), null);
  assert.equal(choiceOf(''), null, 'Échap');
});
