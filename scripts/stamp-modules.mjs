// scripts/stamp-modules.mjs - versionne les modules JS de chaque page (contre le cache des navigateurs).
// Pour chaque index.html : parcourt le graphe d'imports depuis le script module, calcule une empreinte du
// contenu de chaque fichier et écrit une table d'imports (`<script type="importmap">`) qui remplace
// « ./js/x.mjs » par « ./js/x.mjs?v=<empreinte> ». Un fichier modifié change d'adresse : le navigateur ne
// peut plus servir une ancienne version en cache.
// Usage : node scripts/stamp-modules.mjs          (réécrit les pages)
//         node scripts/stamp-modules.mjs --check  (code 1 si une page n'est pas à jour)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGES = ['index.html', 'feh/index.html', 'fgo/index.html', 'ptcgp/index.html'];
const SPEC_RE = /['"`](\.{1,2}\/[^'"`\s]+\.m?js)['"`]/g; // chaînes « ./x.mjs », « ../y.js » (imports statiques et dynamiques)
const MAP_RE = /\n?[ \t]*<script type="importmap" data-stamp>[\s\S]*?<\/script>/;
const ENTRY_RE = /<script type="module" src="([^"?]+)(?:\?v=[0-9a-f]+)?"><\/script>/;

export const hashOf = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);
const toPosix = (p) => p.split(path.sep).join('/');

export function specifiersIn(source) {
  return [...new Set([...source.matchAll(SPEC_RE)].map((m) => m[1]))];
}

export function moduleGraph(entryAbs, read = (f) => readFileSync(f, 'utf8'), exists = existsSync) {
  const seen = new Map();
  const stack = [entryAbs];
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file) || !exists(file)) continue;
    const src = read(file);
    seen.set(file, src);
    for (const spec of specifiersIn(src)) stack.push(path.resolve(path.dirname(file), spec));
  }
  return seen; // Map<chemin absolu, contenu>
}

export function buildImportMap(pageDirAbs, graph, entryAbs) {
  const imports = {};
  for (const [file, src] of [...graph].sort(([a], [b]) => a.localeCompare(b))) {
    if (file === entryAbs) continue;
    let rel = toPosix(path.relative(pageDirAbs, file));
    if (!rel.startsWith('.')) rel = `./${rel}`;
    imports[rel] = `${rel}?v=${hashOf(src)}`;
  }
  return { imports };
}

export function stampHtml(html, map, entrySrc, entryHash) {
  const block = `  <script type="importmap" data-stamp>${JSON.stringify(map)}</script>`;
  const withoutMap = html.replace(MAP_RE, '');
  return withoutMap.replace(ENTRY_RE, `${block}\n  <script type="module" src="${entrySrc}?v=${entryHash}"></script>`);
}

export function stampPage(page, root = ROOT) {
  const htmlPath = path.join(root, page);
  const html = readFileSync(htmlPath, 'utf8');
  const m = ENTRY_RE.exec(html);
  if (!m) throw new Error(`[stamp] ${page} : pas de <script type="module" src="…">`);
  const pageDir = path.dirname(htmlPath);
  const entryAbs = path.resolve(pageDir, m[1]);
  const graph = moduleGraph(entryAbs);
  const out = stampHtml(html, buildImportMap(pageDir, graph, entryAbs), m[1], hashOf(graph.get(entryAbs) ?? ''));
  return { htmlPath, before: html, after: out, modules: graph.size };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const page of PAGES) {
    const r = stampPage(page);
    if (r.before === r.after) { console.log(`[stamp] ${page} : à jour (${r.modules} modules)`); continue; }
    stale += 1;
    if (check) console.log(`[stamp] ${page} : PAS à jour — lancer node scripts/stamp-modules.mjs`);
    else { writeFileSync(r.htmlPath, r.after, 'utf8'); console.log(`[stamp] ${page} : réécrit (${r.modules} modules)`); }
  }
  if (check && stale) process.exitCode = 1;
}
