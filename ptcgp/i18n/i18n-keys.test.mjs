import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { mergeDicts } from '../../shared/i18n.mjs';
import { CHIP_FACETS, ELEMENT_ORDER, TYPE_ORDER, SORTS } from '../js/catalog-view.mjs';
import { RARITY_ORDER } from '../scripts/lib/normalize.mjs';

const read = async (u) => JSON.parse(await readFile(u, 'utf8'));
const en = await read(new URL('./en.json', import.meta.url));
const fr = await read(new URL('./fr.json', import.meta.url));
const shared = {
  en: await read(new URL('../../shared/i18n/en.json', import.meta.url)),
  fr: await read(new URL('../../shared/i18n/fr.json', import.meta.url)),
};
const merged = mergeDicts(shared, { en, fr });
const missing = (keys) => ['en', 'fr'].flatMap((l) => keys.filter((k) => !(k in merged[l])).map((k) => `${l}:${k}`));
const cards = (await read(new URL('../data/cards.json', import.meta.url))).cards;

test('parité EN/FR, pas de valeur vide', () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  for (const d of [en, fr]) for (const [k, v] of Object.entries(d)) assert.ok(v, `${k} vide`);
});
test('clés dynamiques', () => {
  assert.deepEqual(missing([
    ...CHIP_FACETS.map((f) => `facet.${f}`), ...ELEMENT_ORDER.map((e) => `element.${e}`),
    ...TYPE_ORDER.map((x) => `type.${x}`), ...RARITY_ORDER.map((r) => `rarity.${r}`),
    'stage.basic', 'stage.stage1', 'stage.stage2', ...SORTS.map((s) => `sort.${s}`),
    ...['catalogue', 'sets', 'stats', 'wishlist', 'about'].map((v) => `nav.${v}`), 'nav.dashboard',
    'status.all', 'status.owned', 'status.missing', 'status.wanted',
    'sheet.badUrl', 'sheet.private', 'sheet.network', 'sheet.unreachable', 'sheet.empty', 'priority.high', 'priority.normal',
  ]), []);
});
test('valeurs réelles du catalogue libellées', () => {
  const keys = new Set();
  for (const c of cards) {
    if (c.element) keys.add(`element.${c.element}`);
    if (c.type) keys.add(`type.${c.type}`);
    if (c.stage) keys.add(`stage.${c.stage}`);
    if (c.rarity) keys.add(`rarity.${c.rarity}`);
  }
  assert.deepEqual(missing([...keys]), []);
});
test('scan du code : clés littérales', async () => {
  const files = [new URL('../app.js', import.meta.url)];
  try {
    const dir = new URL('../js/ui/', import.meta.url);
    for (const f of await readdir(dir)) if (f.endsWith('.mjs')) files.push(new URL(f, dir));
  } catch { /* pas encore de vues */ }
  const keys = new Set();
  for (const u of files) {
    let src;
    try { src = await readFile(u, 'utf8'); } catch { continue; }
    for (const m of src.matchAll(/\bt\(\s*'([^']+)'/g)) keys.add(m[1]);
    for (const m of src.matchAll(/\bt\(\s*`([^`$]+)`/g)) keys.add(m[1]);
  }
  assert.deepEqual(missing([...keys]), []);
});
