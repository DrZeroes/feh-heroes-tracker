// fgo/scripts/import-ces-sheet.mjs - tableau de Craft Essences (TSV/CSV) → fichier à importer dans le site.
// Usage : node fgo/scripts/import-ces-sheet.mjs <tableau.tsv> [sortie.json]
// Dans le site : Importer → choisir le fichier → OK (= fusionner avec la collection actuelle).
import { readFile, writeFile } from 'node:fs/promises';
import { parseCeSheet } from '../js/ce-sheet.mjs';

const [input, output = 'ces-import.json'] = process.argv.slice(2);
if (!input) {
  console.error('Usage : node fgo/scripts/import-ces-sheet.mjs <tableau.tsv> [sortie.json]');
  process.exit(1);
}
const catalog = JSON.parse(await readFile(new URL('../data/ces.json', import.meta.url), 'utf8')).ces;
const r = parseCeSheet(await readFile(input, 'utf8'), catalog);
await writeFile(output, `${JSON.stringify({ version: 1, ces: r.ces }, null, 2)}\n`, 'utf8');
const mlb = Object.values(r.ces).filter((c) => c.lb === 4).length;
console.log(`${r.imported} CE écrites dans ${output} (${mlb} MLB).`);
if (r.unknown.length) {
  console.log(`\n${r.unknown.length} n° absents du catalogue (ignorés) :`);
  for (const u of r.unknown) console.log(`  ${u.num}\t${u.name}`);
}
if (r.corrected.length) {
  console.log(`\n${r.corrected.length} n° corrigés d'après le nom :`);
  for (const x of r.corrected) console.log(`  ${x.num} → ${x.id}\t${x.sheet}  =  ${x.catalog}`);
}
if (r.mismatched.length) {
  console.log(`\n${r.mismatched.length} noms à vérifier (n° du tableur → nom du catalogue) :`);
  for (const m of r.mismatched) console.log(`  ${m.num}\t${m.sheet}  →  ${m.catalog}`);
}
