import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { mergeDicts } from '../../shared/i18n.mjs';
import { FACETS, ORDERS, CE_TYPES, SORTS } from '../js/catalog-view.mjs';
import { COUNTERS } from '../js/stats.mjs';
import { FATEGC_FIELDS } from '../js/collection.mjs';

const read = async (u) => JSON.parse(await readFile(u, 'utf8'));
const en = await read(new URL('./en.json', import.meta.url));
const fr = await read(new URL('./fr.json', import.meta.url));
const shared = {
  en: await read(new URL('../../shared/i18n/en.json', import.meta.url)),
  fr: await read(new URL('../../shared/i18n/fr.json', import.meta.url)),
};
const merged = mergeDicts(shared, { en, fr });
const servants = (await read(new URL('../data/servants.json', import.meta.url))).servants;
const ces = (await read(new URL('../data/ces.json', import.meta.url))).ces;
const missing = (keys) => ['en', 'fr'].flatMap((l) => keys.filter((k) => !(k in merged[l])).map((k) => `${l}:${k}`));

test('fr.json a exactement les clés de en.json, sans valeur vide', () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  for (const d of [en, fr]) for (const [k, v] of Object.entries(d)) assert.ok(v, `${k} vide`);
});
test('clés dynamiques : facettes, tris, CE, champs, paliers, avertissements', () => {
  const keys = [
    ...FACETS.map((f) => `facet.${f}`), 'facet.ceType',
    ...FACETS.flatMap((f) => ORDERS[f].map((v) => `${f}.${v}`)),
    ...CE_TYPES.map((c) => `ceType.${c}`),
    ...SORTS.map((s) => `sort.${s}`),
    ...[...FATEGC_FIELDS, 'ascension', 'grails'].map((f) => `field.${f}`),
    ...['npLevel', 'ascension', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond'].map((f) => `short.${f}`),
    ...COUNTERS.map((c) => `stats.${c}`),
    ...ORDERS.npTarget.map((v) => `npTargetShort.${v}`),
    'fategc.multipleProfiles', 'fategc.noProfile', 'priority.high', 'priority.normal',
    'status.all', 'status.owned', 'status.missing', 'status.wanted',
    ...['catalogue', 'chaldea', 'stats', 'wishlist', 'ces', 'about'].map((v) => `nav.${v}`),
  ];
  assert.deepEqual(missing(keys), []);
});
test('valeurs réelles du catalogue : toutes libellées', () => {
  const keys = new Set();
  for (const s of servants) {
    for (const f of FACETS) for (const v of (Array.isArray(s[f]) ? s[f] : [s[f]])) keys.add(`${f}.${v}`);
    for (const a of s.alignments) keys.add(`alignment.${a}`);
  }
  for (const c of ces) keys.add(`ceType.${c.ceType}`);
  assert.deepEqual(missing([...keys]), []);
});
test('scan du code : clés littérales de fgo/app.js et fgo/js/ui/*.mjs', async () => {
  const files = [new URL('../app.js', import.meta.url)];
  try {
    const uiDir = new URL('../js/ui/', import.meta.url);
    for (const f of await readdir(uiDir)) if (f.endsWith('.mjs')) files.push(new URL(f, uiDir));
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
