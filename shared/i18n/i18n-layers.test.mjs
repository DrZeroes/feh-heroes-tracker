// Toute clé data-i18n d'une page doit exister (EN et FR) dans mergeDicts(commun, jeu).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { mergeDicts } from '../i18n.mjs';

const root = new URL('../../', import.meta.url);
const readJson = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const exists = (p) => access(new URL(p, root)).then(() => true, () => false);
const shared = { en: await readJson('shared/i18n/en.json'), fr: await readJson('shared/i18n/fr.json') };

export function pageKeys(html) {
  const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
    for (const pair of m[1].split(';')) keys.push(pair.split(':')[1]);
  }
  return [...new Set(keys)];
}

const PAGES = [
  { html: 'index.html', dir: null },
  { html: 'feh/index.html', dir: 'feh/i18n/' },
  { html: 'fgo/index.html', dir: 'fgo/i18n/' },
  { html: 'ptcgp/index.html', dir: 'ptcgp/i18n/' },
];

for (const { html, dir } of PAGES) {
  test(`i18n inter-couches : ${html}`, { skip: !(await exists(html)) && `${html} absent` }, async () => {
    const game = dir ? { en: await readJson(`${dir}en.json`), fr: await readJson(`${dir}fr.json`) } : {};
    const merged = mergeDicts(shared, game);
    const keys = pageKeys(await readFile(new URL(html, root), 'utf8'));
    assert.ok(keys.length > 0, 'aucune clé trouvée');
    for (const lang of ['en', 'fr']) {
      assert.deepEqual(keys.filter((k) => !(k in merged[lang])), [], `${html} : clés absentes en ${lang}`);
    }
  });
}

test('pageKeys : data-i18n et data-i18n-attr', () => {
  assert.deepEqual(
    pageKeys('<a data-i18n="a.b">x</a><input data-i18n-attr="placeholder:c.d"><b data-i18n="a.b"></b>'),
    ['a.b', 'c.d'],
  );
});
