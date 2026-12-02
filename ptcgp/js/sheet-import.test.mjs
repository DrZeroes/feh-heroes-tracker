import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sheetIdFromUrl, tabNameFor, csvUrl, parseCsv, parseSetTab, importSheet } from './sheet-import.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/sheet-sample.json', import.meta.url), 'utf8'));
const ID = '13c45ZnCiL6Klq7Ds_oS13pjlsTMszsiHbfNJqOyw09s';

test('sheetIdFromUrl / tabNameFor / csvUrl', () => {
  assert.equal(sheetIdFromUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`), ID);
  assert.equal(sheetIdFromUrl('https://example.org/x'), null);
  assert.equal(sheetIdFromUrl(undefined), null);
  assert.equal(tabNameFor('PROMO-A'), 'P-A');
  assert.equal(tabNameFor('B4b'), 'B4b');
  assert.equal(csvUrl(ID, 'P-A'), `https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?tqx=out:csv&headers=0&sheet=P-A`);
});
test('parseCsv : guillemets échappés, virgules et retours à la ligne dans un champ', () => {
  assert.deepEqual(parseCsv('"a","b ""x"", y"\n"1","l1\nl2"\n'), [['a', 'b "x", y'], ['1', 'l1\nl2']]);
  assert.deepEqual(parseCsv('a,b\r\nc,d'), [['a', 'b'], ['c', 'd']]);
});
test('parseSetTab : onglet A1 (colonne après Max = P)', () => {
  const rows = parseSetTab(parseCsv(fx.A1), 'A1');
  assert.equal(rows.length, 10);
  assert.deepEqual(rows[0], { id: 'A1-001', count: 7 });
  assert.deepEqual(rows.find((r) => r.id === 'A1-004'), { id: 'A1-004', count: 1 });
});
test('parseSetTab : onglet B4b (exemplaires vides → 1 si possédée)', () => {
  const rows = parseSetTab(parseCsv(fx.B4b), 'B4b');
  assert.deepEqual(rows[0], { id: 'B4b-001', count: 1 });
  assert.ok(rows.every((r) => r.count === 1));
});
test('parseSetTab : onglet promo P-A → PROMO-A', () => {
  const rows = parseSetTab(parseCsv(fx['P-A']), 'PROMO-A');
  assert.deepEqual(rows.slice(0, 2), [{ id: 'PROMO-A-001', count: 2 }, { id: 'PROMO-A-002', count: 3 }]);
});
test('parseSetTab : non possédée → 0, autre extension ignorée', () => {
  const csv = '"","Card ID","","","","","","","","","","","","","Max",""\n"FALSE","A1 005","","","","","","","","","","","","","-","4"\n"TRUE","A2 001","","","","","","","","","","","","","-","2"\n';
  assert.deepEqual(parseSetTab(parseCsv(csv), 'A1'), [{ id: 'A1-005', count: 0 }]);
});
test('importSheet : plusieurs onglets, onglet absent, ids inconnus', async () => {
  const tabs = { A1: fx.A1, B4b: fx.B4b, 'P-A': fx['P-A'], C1: fx.A1 }; // C1 renvoie un autre onglet → aucune ligne C1
  const fetchImpl = async (url) => {
    const tab = decodeURIComponent(url.split('sheet=')[1]);
    return tabs[tab] ? { ok: true, status: 200, text: async () => tabs[tab] } : { ok: false, status: 400, text: async () => '' };
  };
  const res = await importSheet({
    url: `https://docs.google.com/spreadsheets/d/${ID}/edit`, setCodes: ['A1', 'B4b', 'PROMO-A', 'C1', 'SP1'],
    fetchImpl, catalogIds: new Set(['A1-001', 'B4b-001', 'PROMO-A-001']),
  });
  assert.equal(res.cards['A1-001'], 7);
  assert.equal(res.cards['B4b-001'], 1);
  assert.equal(res.cards['PROMO-A-002'], 3);
  assert.deepEqual(res.missingTabs, ['C1', 'SP1']);
  assert.equal(res.read, 10 + 6 + 5);
  assert.equal(res.unknown, Object.keys(res.cards).length - 3);
});
test('importSheet : erreurs', async () => {
  await assert.rejects(importSheet({ url: 'nope', setCodes: ['A1'] }), /sheet\.badUrl/);
  const html = async () => ({ ok: true, status: 200, text: async () => '<!DOCTYPE html><html>login</html>' });
  await assert.rejects(importSheet({ url: `https://docs.google.com/spreadsheets/d/${ID}/`, setCodes: ['A1'], fetchImpl: html }), /sheet\.private/);
  const down = async () => { throw new Error('offline'); };
  await assert.rejects(importSheet({ url: `https://docs.google.com/spreadsheets/d/${ID}/`, setCodes: ['A1'], fetchImpl: down }), /sheet\.unreachable/);
});
test('importSheet : échec réseau sur un onglet suivant → sheet.network', async () => {
  let n = 0;
  const f = async () => { n += 1; if (n > 1) throw new Error('offline'); return { ok: true, status: 200, text: async () => fx.A1 }; };
  await assert.rejects(importSheet({ url: `https://docs.google.com/spreadsheets/d/${ID}/`, setCodes: ['A1', 'B4b'], fetchImpl: f }), /sheet\.network/);
});
test('importSheet : aucun onglet lisible → sheet.empty', async () => {
  const f = async () => ({ ok: false, status: 400, text: async () => '' });
  await assert.rejects(importSheet({ url: `https://docs.google.com/spreadsheets/d/${ID}/`, setCodes: ['A1', 'B4b'], fetchImpl: f }), /sheet\.empty/);
});
