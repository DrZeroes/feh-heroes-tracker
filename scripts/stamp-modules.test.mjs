// Les pages doivent déclarer une table d'imports à jour (sinon : node scripts/stamp-modules.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { PAGES, specifiersIn, moduleGraph, buildImportMap, stampHtml, stampPage, hashOf } from './stamp-modules.mjs';

test('specifiersIn : imports statiques, dynamiques et chaînes de modules', () => {
  const src = "import { a } from './a.mjs';\nimport b from \"../shared/b.mjs\";\nconst m = { x: './js/ui/x.mjs' };\nawait import(`./y.mjs`);\nimport fs from 'node:fs';";
  assert.deepEqual(specifiersIn(src).sort(), ['../shared/b.mjs', './a.mjs', './js/ui/x.mjs', './y.mjs']);
});
test('moduleGraph / buildImportMap : graphe transitif, clés relatives à la page', () => {
  const files = {
    [path.resolve('/p/app.js')]: "import './js/a.mjs';",
    [path.resolve('/p/js/a.mjs')]: "import '../../shared/s.mjs';",
    [path.resolve('/shared/s.mjs')]: 'export const s = 1;',
  };
  const graph = moduleGraph(path.resolve('/p/app.js'), (f) => files[f], (f) => f in files);
  assert.equal(graph.size, 3);
  const map = buildImportMap(path.resolve('/p'), graph, path.resolve('/p/app.js'));
  assert.deepEqual(Object.keys(map.imports).sort(), ['../shared/s.mjs', './js/a.mjs']);
  assert.equal(map.imports['./js/a.mjs'], `./js/a.mjs?v=${hashOf("import '../../shared/s.mjs';")}`);
});
test('stampHtml : idempotent, table placée juste avant le script module', () => {
  const html = '<body>\n  <script type="module" src="app.js"></script>\n</body>';
  const map = { imports: { './js/a.mjs': './js/a.mjs?v=1' } };
  const once = stampHtml(html, map, 'app.js', 'abc');
  assert.match(once, /<script type="importmap" data-stamp>\{"imports":\{"\.\/js\/a\.mjs":"\.\/js\/a\.mjs\?v=1"\}\}<\/script>\n {2}<script type="module" src="app\.js\?v=abc"><\/script>/);
  assert.equal(stampHtml(once, map, 'app.js', 'abc'), once);
});
for (const page of PAGES) {
  test(`table d'imports à jour : ${page}`, () => {
    const r = stampPage(page);
    assert.ok(r.modules > 1, 'graphe vide');
    assert.equal(r.after, r.before, `${page} n'est pas à jour : lancer node scripts/stamp-modules.mjs`);
  });
}
