import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCeSheet, namesMatch, similarity } from './ce-sheet.mjs';
import { planImport } from './io.mjs';
import { emptyCollection } from './collection.mjs';

const catalog = [
  { id: 11, name: 'Azoth Blade' },
  { id: 93, name: 'Hermitage' },
  { id: 1306, name: 'CE EXP Card: Welcome to Yamataikoku!' },
  { id: 1339, name: 'A Perfect New Year' },
  { id: 1939, name: 'Pilgrimage Festival/Six' },
  { id: 17, name: 'Spell Tome' },
];
const TSV = [
  'num\tname\tobtenu?\trarity\tobtention\tfusion /4\tnb',
  '11.0\tazoth blade\tOUI\t3.0\tFP\t4.0\t',
  '17\tspell tome\toui\t3\tFP\t3\t2',
  '93\tHermittage\tOUI\t3\tFP\t4\t',
  '1306\tWelcome to Yamataikoku: CE XP CARD\tOUI\t4\tEvent\tX\t',
  '1306\tWelcome to Yamataikoku! : CE XP Card\tOUI\t4\tEvent\t\t',
  '1339\tPilgramage Festival/Six\tOUI\t4\tEvent\t4\t',
  '12\tfalse attendant\tNON\t3\tFP\t\t',
  '402099\tRegion locked\tOUI\t4\tRegion-Locked\t4\t',
  '\t\t\t\t\t\t',
].join('\n');

test('similarity / namesMatch : fautes de frappe tolérées, noms différents refusés', () => {
  assert.equal(similarity('Azoth Blade', 'azoth blade'), 1);
  assert.ok(namesMatch('Hermittage', 'Hermitage'));
  assert.ok(namesMatch('Haloween Party Knight', 'Halloween Party Night!'));
  assert.ok(!namesMatch('Pilgramage Festival/Six', 'A Perfect New Year'));
});

test('parseCeSheet : OUI seulement, fusions → MLB / exemplaires, doublons, n° corrigé par le nom, inconnus', () => {
  const r = parseCeSheet(TSV, catalog);
  assert.deepEqual(r.ces, {
    11: { lb: 4, copies: 1 },
    17: { lb: 3, copies: 2 },
    93: { lb: 4, copies: 1 },
    1306: { lb: 0, copies: 1 },
    1939: { lb: 4, copies: 1 },
  });
  assert.equal(r.imported, 5);
  assert.deepEqual(r.corrected, [{ num: 1339, sheet: 'Pilgramage Festival/Six', id: 1939, catalog: 'Pilgrimage Festival/Six' }]);
  assert.deepEqual(r.unknown, [{ num: 402099, name: 'Region locked' }]);
  assert.deepEqual(r.mismatched, []);
});

test('parseCeSheet : CSV avec guillemets, sans colonne « obtenu » ni fusions', () => {
  const r = parseCeSheet('num,name\n11,"Azoth Blade"\n17,"Spell, Tome"', catalog);
  assert.deepEqual(r.ces, { 11: { lb: 0, copies: 1 }, 17: { lb: 0, copies: 1 } });
});

test('parseCeSheet : sans en-tête « num » → erreur', () => {
  assert.throws(() => parseCeSheet('a\tb\n1\t2', catalog), /noHeader/);
});

test('fichier produit : importable en mode fusion sans toucher aux servants', () => {
  const file = { version: 1, ces: parseCeSheet(TSV, catalog).ces };
  const current = { ...emptyCollection(), servants: { 1: { level: 90 } }, ces: { 500: { mlb: true, copies: 2 } } };
  const res = planImport(file, current, { merge: true, servantIds: new Set(['1']), ceIds: new Set([...catalog.map((c) => String(c.id)), '500']) });
  assert.equal(res.format, 'native');
  assert.equal(res.unknown, 0);
  assert.ok(res.collection.servants[1]);
  assert.deepEqual(res.collection.ces[500], { mlb: true, lb: 4, level: null, copies: 2, date: null });
  assert.deepEqual(res.collection.ces[1939], { mlb: true, lb: 4, level: null, copies: 1, date: null });
});
