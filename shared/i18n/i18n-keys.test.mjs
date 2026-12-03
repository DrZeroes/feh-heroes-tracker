import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const en = JSON.parse(await readFile(new URL('./en.json', import.meta.url), 'utf8'));
const fr = JSON.parse(await readFile(new URL('./fr.json', import.meta.url), 'utf8'));

const REQUIRED = [
  'hub.title', 'hub.tagline', 'hub.start', 'hub.owned', 'hub.soon',
  'game.feh', 'game.fgo', 'game.ptcgp', 'nav.home',
  'lang.en', 'lang.fr', 'theme.toLight', 'theme.toDark',
  'action.export', 'action.import', 'import.mode', 'import.merge', 'import.replace',
  'import.cancel', 'import.title', 'import.mergeHelp', 'import.replaceAll', 'import.replaceHelp', 'import.error', 'import.unknown', 'status.all', 'status.owned',
  'status.missing', 'status.wanted', 'error.view',
];

test('shared en.json contient les clés communes', () => {
  assert.deepEqual(REQUIRED.filter((k) => !(k in en)), []);
});
test('shared fr.json a exactement les clés de en.json', () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
});
test('shared : aucune valeur vide, {n} conservé dans hub.owned', () => {
  for (const d of [en, fr]) {
    for (const [k, v] of Object.entries(d)) assert.ok(v, `${k} vide`);
    assert.match(d['hub.owned'], /\{n\}/);
  }
});
