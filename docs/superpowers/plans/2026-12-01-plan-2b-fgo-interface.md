# Plan 2b — FGO : interface (`fgo/`) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer l'appli FGO sous `/fgo/` (Catalogue, Ma Chaldéa, Stats, Wishlist, Craft Essences, À propos, fiche détail, export/import natif + fategc) et activer sa tuile dans le hub.

**Architecture:** Page unique `fgo/index.html` + `fgo/app.js` (état, chargement, routeur par hash, topbar). Chaque onglet est un module DOM `fgo/js/ui/<vue>.mjs` exportant `render(root, ctx)`, chargé par `import()` dynamique (une vue absente n'empêche pas les autres de marcher). Toute la logique est dans des modules **purs testés** : `fgo/js/catalog-view.mjs` (facettes, filtres, tri), `fgo/js/stats.mjs` (compteurs), `fgo/js/io.mjs` (import natif / fategc, fusion). Les modules DOM ne contiennent que du câblage ; ils sont vérifiés par `node --check`, le scan i18n et la vérification navigateur finale.

**Tech Stack:** HTML/CSS/JS vanilla (modules ES), `node:test`, socle `shared/` du Plan 1, modules `fgo/js/collection.mjs` + `fgo/js/fategc.mjs` du Plan 2a.

Spec : `docs/superpowers/specs/2026-12-01-mobile-companion-design.md` §4, §6, §6.1, §7, §9, §10.

## Global Constraints

- **Aucune dépendance npm, aucun build.** Chemins **relatifs** partout (`../shared/…` depuis `fgo/`, `../../shared/…` depuis `fgo/js/`, `../../../shared/…` depuis `fgo/js/ui/`).
- Clés `localStorage` FGO : `fgo-collection-v1` (collection), `fgo-collection-v1.bak` (copie brute si illisible), `fgo-lang`, `fgo-theme`, `fgo-view`, `fgo-prefs`. **Ne jamais toucher** aux clés `feh-*` / `mc-*`.
- Fichiers d'export : `ma-collection-fgo.json` (natif) et `fategc-user-data.json` (fategc).
- Ids : catalogue = nombre ; clés de collection = chaîne. `state.byId` / `state.ceById` sont des `Map<string, …>`. Les espaces d'ids servants et CE **se chevauchent** (ex. 191) → ne jamais mélanger les deux ensembles.
- Toute chaîne visible passe par `t(key)` ; chaque clé existe dans `fgo/i18n/en.json` **et** `fr.json` (ou dans `shared/i18n/*` pour les clés communes). Le test i18n (Task 5) scanne le code : il doit rester vert après chaque tâche.
- Construction DOM uniquement via `textContent` / `createElement` (helper `h`) — **jamais `innerHTML`** avec des données.
- Tests : `node --test` à la racine. Baseline au début de ce plan : **222 pass**. Ne doit jamais baisser.
- Commits `type(fgo): …` (ou `type(shared): …`) en français, terminés par `Co-Authored-By: <modèle> <noreply@anthropic.com>`. Fichiers stagés explicitement. Branche `feat/fgo-data`. Pas de push.
- Pas de navigateur pour les sous-agents : chaque tâche UI vérifie avec `node --check <fichier>`, `node --test`, et `node scripts/serve.mjs 8099` + `curl` (HTTP 200 sur les fichiers créés). La vérification visuelle est faite par Thomas à la fin (Task 10).

## File Structure

```
shared/i18n/en.json, fr.json            MODIFY  + chaînes communes export/import/statuts
shared/i18n/i18n-keys.test.mjs          MODIFY  REQUIRED étendu
shared/i18n/i18n-layers.test.mjs        CREATE  clés data-i18n de chaque index.html résolues (commun + jeu)
scripts/serve.mjs                       MODIFY  301 vers « dossier/ » si dossier sans slash
fgo/js/catalog-view.mjs (+ test)        CREATE  facettes, libellés, filtres, tri, CE, costumes
fgo/js/stats.mjs (+ test)               CREATE  complétion, paliers, timeline, wishlist, CE
fgo/js/io.mjs (+ test)                  CREATE  détection de format + plan d'import (fusion, fategc, ids inconnus)
fgo/i18n/en.json, fr.json               CREATE  textes FGO
fgo/i18n/i18n-keys.test.mjs             CREATE  parité, clés dynamiques, scan du code
fgo/index.html, fgo/styles.css          CREATE  page + styles propres à FGO
fgo/app.js                              CREATE  état, chargement, routeur, topbar, export/import
fgo/js/ui/dom.mjs                       CREATE  helpers DOM (h, portrait, selectEl, numberInput, fieldInput, pagedGrid, stars, boundsOf)
fgo/js/ui/about.mjs                     CREATE  onglet À propos
fgo/js/ui/filters.mjs                   CREATE  barre de filtres servants
fgo/js/ui/cards.mjs                     CREATE  carte servant + carte CE
fgo/js/ui/catalogue.mjs                 CREATE  onglet Catalogue
fgo/js/ui/detail.mjs                    CREATE  fiche détail (édition complète)
fgo/js/ui/chaldea.mjs                   CREATE  onglet Ma Chaldéa
fgo/js/ui/wishlist.mjs                  CREATE  onglet Wishlist
fgo/js/ui/ces.mjs                       CREATE  onglet Craft Essences
fgo/js/ui/stats-view.mjs                CREATE  onglet Stats
shared/hub-counts.mjs (+ test)          MODIFY  GAMES fgo ready: true
README.md                               MODIFY  FGO disponible
```

Décisions reprises des relectures (Plans 1 et 2a) :
- **R1** ids inconnus : `unknownIds` appelé deux fois (servants+wanted vs ids servants ; ces vs ids CE).
- **R2** fusion : import natif fusionné → `fategc` = celui du fichier s'il est non nul, sinon celui d'avant ; import fategc fusionné → `mergeSections(cur, imported, ['servants'])` + `fategc` du fichier.
- **R3** « palingénésés » = `grails > 0` **ou** `level` > plafond de rareté (0★ 65, 1★ 60, 2★ 65, 3★ 70, 4★ 80, 5★ 90) — fategc ne transporte pas `grails`.
- **R4** un nouvel objectif est initialisé avec les 18 valeurs actuelles du servant.
- **R5** costumes cochés filtrés sur les ids du catalogue ; noms vides → `#N` ; doublons de nom → suffixe ` (2)` ; `isFategc` avant `fromFategc`, le tout dans `try/catch` ; avertissements fategc traduits.
- Chaînes communes `action.export`, `action.import`, `import.*`, `status.*` → `shared/i18n` (FEH garde ses propres valeurs, prioritaires).

---

### Task 1: Socle commun — chaînes partagées, test inter-couches, serveur

**Files:**
- Modify: `shared/i18n/en.json`, `shared/i18n/fr.json`, `shared/i18n/i18n-keys.test.mjs`, `scripts/serve.mjs`
- Create: `shared/i18n/i18n-layers.test.mjs`

**Interfaces:**
- Produces: clés communes `action.export`, `action.import`, `import.mode`, `import.merge`, `import.replace`, `import.cancel`, `import.error`, `import.unknown` (`{n}`), `status.all`, `status.owned`, `status.missing`, `status.wanted` ; test qui garantit que toute clé `data-i18n` / `data-i18n-attr` de `index.html`, `feh/index.html`, `fgo/index.html` (si présent) existe en EN et FR après `mergeDicts(shared, jeu)`.

- [ ] **Step 1: Ajouter les chaînes communes**

Ajouter à `shared/i18n/en.json` (avant l'accolade finale, virgules correctes) :
```json
  "action.export": "Export",
  "action.import": "Import",
  "import.mode": "Import: merge into your current collection?",
  "import.merge": "Merge",
  "import.replace": "Replace",
  "import.cancel": "Cancel",
  "import.error": "Could not read that file (unknown format).",
  "import.unknown": "{n} entries are not in the catalogue yet; they are kept.",
  "status.all": "All",
  "status.owned": "Owned",
  "status.missing": "Missing",
  "status.wanted": "Wanted"
```
Ajouter à `shared/i18n/fr.json` :
```json
  "action.export": "Exporter",
  "action.import": "Importer",
  "import.mode": "Import : fusionner avec ta collection actuelle ?",
  "import.merge": "Fusionner",
  "import.replace": "Remplacer",
  "import.cancel": "Annuler",
  "import.error": "Fichier illisible (format inconnu).",
  "import.unknown": "{n} entrées ne sont pas encore dans le catalogue ; elles sont conservées.",
  "status.all": "Tous",
  "status.owned": "Possédés",
  "status.missing": "Manquants",
  "status.wanted": "Voulus"
```
Dans `shared/i18n/i18n-keys.test.mjs`, ajouter ces 12 clés au tableau `REQUIRED`.

- [ ] **Step 2: Test inter-couches (échec attendu impossible ici : il doit passer d'emblée ; on vérifie qu'il détecte une clé manquante)**

`shared/i18n/i18n-layers.test.mjs` :
```js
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
```

- [ ] **Step 3: Lancer**

Run: `node --test shared/i18n/`
Expected: PASS — `i18n inter-couches : index.html` et `feh/index.html` passent, `fgo/index.html` est **skipped** (absent), `pageKeys` passe ; les 3 tests de `i18n-keys` passent.

Contre-épreuve (ne pas commiter) : remplacer temporairement `data-i18n="nav.home"` par `data-i18n="nav.homeX"` dans `feh/index.html`, relancer → FAIL citant `nav.homeX`, puis annuler la modification (`git checkout feh/index.html`).

- [ ] **Step 4: Redirection des dossiers dans le serveur local**

Dans `scripts/serve.mjs`, remplacer le bloc `try { … }` du handler par :
```js
  try {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/' || p.endsWith('/')) p += 'index.html';
    const full = join(ROOT, normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if ((await stat(full)).isDirectory()) {
      res.writeHead(301, { location: `${req.url.split('?')[0]}/` });
      res.end();
      return;
    }
    const body = await readFile(full);
    res.writeHead(200, { 'content-type': TYPES[extname(full)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
```
et l'import : `import { readFile, stat } from 'node:fs/promises';`.

Vérifier : `node scripts/serve.mjs 8099` en arrière-plan, puis
`curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:8099/feh` → `301 http://localhost:8099/feh/` ; `curl -s -o /dev/null -w "%{http_code}\n" localhost:8099/feh/` → `200` ; arrêter le serveur.

- [ ] **Step 5: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail|skipped)"` → `# pass 225`, `# fail 0`, `# skipped 1`.

```bash
git add shared/i18n/en.json shared/i18n/fr.json shared/i18n/i18n-keys.test.mjs shared/i18n/i18n-layers.test.mjs scripts/serve.mjs
git commit -m "feat(shared): chaînes communes export/import/statuts, test i18n inter-couches, 301 dossiers

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 2: `fgo/js/catalog-view.mjs`

**Files:**
- Create: `fgo/js/catalog-view.mjs`, `fgo/js/catalog-view.test.mjs`

**Interfaces:**
- Consumes: `CLASS_ORDER` de `fgo/scripts/lib/normalize.mjs`.
- Produces:
  - `FACETS = ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender']`
  - `ORDERS: { classGroup, rarity: [5,4,3,2,1,0], attribute: ['human','sky','earth','star','beast'], npCard: ['buster','arts','quick'], npTarget: ['st','aoe','support'], gender: ['female','male','other'] }`
  - `CE_TYPES` (9 valeurs, ordre d'affichage), `SORTS = ['id-desc','id-asc','name','rarity']`
  - `labelKey(facet, value) → \`${facet}.${value}\``
  - `facetOptions(list, facet) → value[]` (valeurs présentes, ordre `ORDERS`, inconnues ajoutées triées)
  - `matchesQuery(item, query, fields) → boolean` (insensible à la casse et aux accents)
  - `filterServants(list, { filters, query, status, naOnly, owned: Set<string>, wanted: Set<string> }) → list`
  - `sortServants(list, sort) → nouvelle liste`
  - `filterCes(list, { rarity, ceType, query, status, naOnly, owned: Set<string> }) → list`
  - `costumeOptions(servant) → [{ id, label }]`

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/js/catalog-view.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FACETS, ORDERS, CE_TYPES, SORTS, labelKey, facetOptions, matchesQuery,
  filterServants, sortServants, filterCes, costumeOptions,
} from './catalog-view.mjs';

const S = [
  { id: 1, name: 'Mash Kyrielight', classGroup: 'shielder', rarity: 4, attribute: 'earth', npCard: 'arts', npTarget: 'support', gender: 'female', illustrator: 'Takashi Takeuchi', voice: 'Rie Takahashi', naAvailable: true },
  { id: 11, name: 'Emiya', classGroup: 'archer', rarity: 4, attribute: 'human', npCard: 'buster', npTarget: 'aoe', gender: 'male', illustrator: 'Takashi Takeuchi', voice: 'Junichi Suwabe', naAvailable: true },
  { id: 413, name: 'Aozaki Aoko', classGroup: 'foreigner', rarity: 5, attribute: 'human', npCard: 'arts', npTarget: 'support', gender: 'female', illustrator: 'Koyama Hirokazu', voice: 'Haruka Tomatsu', naAvailable: true },
  { id: 444, name: 'U-Olga Marie', classGroup: 'beast', rarity: 5, attribute: 'star', npCard: 'buster', npTarget: 'aoe', gender: 'female', illustrator: 'Takashi Takeuchi', voice: 'Madoka Yonezawa', naAvailable: false },
  { id: 10, name: "Chevalier d'Éon", classGroup: 'saber', rarity: 4, attribute: 'human', npCard: 'arts', npTarget: 'support', gender: 'other', illustrator: 'Daisuke Moriyama', voice: 'Chiwa Saito', naAvailable: true },
];
const ids = (l) => l.map((s) => s.id);

test('constantes', () => {
  assert.deepEqual(FACETS, ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender']);
  assert.equal(ORDERS.classGroup.length, 15);
  assert.deepEqual(ORDERS.rarity, [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(SORTS, ['id-desc', 'id-asc', 'name', 'rarity']);
  assert.equal(CE_TYPES.length, 9);
  assert.ok(CE_TYPES.includes('unknown'));
  assert.equal(labelKey('classGroup', 'saber'), 'classGroup.saber');
  assert.equal(labelKey('rarity', 5), 'rarity.5');
});
test('facetOptions : valeurs présentes dans l\'ordre, inconnues en fin', () => {
  assert.deepEqual(facetOptions(S, 'classGroup'), ['saber', 'archer', 'shielder', 'foreigner', 'beast']);
  assert.deepEqual(facetOptions(S, 'rarity'), [5, 4]);
  assert.deepEqual(facetOptions([...S, { attribute: 'zeta' }, { attribute: 'alpha' }], 'attribute'), ['human', 'earth', 'star', 'alpha', 'zeta']);
});
test('matchesQuery : casse et accents ignorés, vide = vrai', () => {
  assert.equal(matchesQuery(S[4], 'eon', ['name']), true);
  assert.equal(matchesQuery(S[0], 'TAKEUCHI', ['name', 'illustrator']), true);
  assert.equal(matchesQuery(S[0], 'zzz', ['name']), false);
  assert.equal(matchesQuery(S[0], '  ', ['name']), true);
});
test('filterServants : NA par défaut, facettes, statut, recherche', () => {
  assert.deepEqual(ids(filterServants(S)), [1, 11, 413, 10]);
  assert.deepEqual(ids(filterServants(S, { naOnly: false })), [1, 11, 413, 444, 10]);
  assert.deepEqual(ids(filterServants(S, { filters: { npCard: 'arts', rarity: '4' } })), [1, 10]);
  assert.deepEqual(ids(filterServants(S, { filters: { gender: null, attribute: '' } })), [1, 11, 413, 10]);
  const owned = new Set(['1', '444']);
  assert.deepEqual(ids(filterServants(S, { status: 'owned', owned, naOnly: false })), [1, 444]);
  assert.deepEqual(ids(filterServants(S, { status: 'missing', owned })), [11, 413, 10]);
  assert.deepEqual(ids(filterServants(S, { status: 'wanted', wanted: new Set(['413']) })), [413]);
  assert.deepEqual(ids(filterServants(S, { query: 'suwabe' })), [11]);
});
test('sortServants : 4 tris, copie', () => {
  assert.deepEqual(ids(sortServants(S, 'id-desc')), [444, 413, 11, 10, 1]);
  assert.deepEqual(ids(sortServants(S, 'id-asc')), [1, 10, 11, 413, 444]);
  assert.deepEqual(ids(sortServants(S, 'name')), [413, 10, 11, 1, 444]);
  assert.deepEqual(ids(sortServants(S, 'rarity')), [444, 413, 11, 10, 1]);
  assert.deepEqual(ids(sortServants(S, 'nope')), [444, 413, 11, 10, 1]);
  assert.deepEqual(ids(S), [1, 11, 413, 444, 10], 'entrée non triée sur place');
});
test('filterCes', () => {
  const C = [
    { id: 1, name: 'Tenacity', rarity: 1, ceType: 'normal', naAvailable: true },
    { id: 191, name: 'Crown of the Star', rarity: 4, ceType: 'svtEquipFriendShip', naAvailable: true },
    { id: 2683, name: '人理の徒', rarity: 5, ceType: 'normal', naAvailable: false },
  ];
  assert.deepEqual(ids(filterCes(C)), [1, 191]);
  assert.deepEqual(ids(filterCes(C, { naOnly: false, rarity: '5' })), [2683]);
  assert.deepEqual(ids(filterCes(C, { ceType: 'svtEquipFriendShip' })), [191]);
  assert.deepEqual(ids(filterCes(C, { status: 'owned', owned: new Set(['191']) })), [191]);
  assert.deepEqual(ids(filterCes(C, { status: 'missing', owned: new Set(['191']) })), [1]);
  assert.deepEqual(ids(filterCes(C, { query: 'crown' })), [191]);
});
test('costumeOptions : doublons numérotés, nom vide → #N', () => {
  assert.deepEqual(costumeOptions({ costumes: [
    { id: 800130, name: 'Swimsuit' }, { id: 800140, name: 'Ortinax' },
    { id: 800150, name: 'Ortinax' }, { id: 800160, name: '' },
  ] }), [
    { id: 800130, label: 'Swimsuit' }, { id: 800140, label: 'Ortinax' },
    { id: 800150, label: 'Ortinax (2)' }, { id: 800160, label: '#4' },
  ]);
  assert.deepEqual(costumeOptions({}), []);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test fgo/js/catalog-view.test.mjs` → FAIL (module introuvable).

- [ ] **Step 3: Implémenter**

`fgo/js/catalog-view.mjs` :
```js
// fgo/js/catalog-view.mjs - facettes, libellés, filtres et tri du catalogue FGO. Pur, sans DOM.
import { CLASS_ORDER } from '../scripts/lib/normalize.mjs';

export const FACETS = ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender'];
export const ORDERS = {
  classGroup: CLASS_ORDER,
  rarity: [5, 4, 3, 2, 1, 0],
  attribute: ['human', 'sky', 'earth', 'star', 'beast'],
  npCard: ['buster', 'arts', 'quick'],
  npTarget: ['st', 'aoe', 'support'],
  gender: ['female', 'male', 'other'],
};
export const CE_TYPES = [
  'normal', 'svtEquipFriendShip', 'svtEquipEvent', 'svtEquipEventReward', 'svtEquipCampaign',
  'svtEquipChocolate', 'svtEquipExp', 'svtEquipManaExchange', 'unknown',
];
export const SORTS = ['id-desc', 'id-asc', 'name', 'rarity'];

export const labelKey = (facet, value) => `${facet}.${value}`;

export function facetOptions(list, facet) {
  const present = new Set(list.map((s) => s[facet]).filter((v) => v != null));
  const order = ORDERS[facet] || [];
  const extra = [...present].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => present.has(v)), ...extra];
}

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function matchesQuery(item, query, fields) {
  const q = fold(query).trim();
  if (!q) return true;
  return fields.some((f) => fold(item[f]).includes(q));
}

const statusOk = (id, status, owned, wanted) => {
  if (status === 'owned') return owned.has(id);
  if (status === 'missing') return !owned.has(id);
  if (status === 'wanted') return wanted.has(id);
  return true;
};

export function filterServants(list, {
  filters = {}, query = '', status = 'all', naOnly = true, owned = new Set(), wanted = new Set(),
} = {}) {
  return list.filter((s) => {
    if (naOnly && !s.naAvailable) return false;
    for (const f of FACETS) {
      const v = filters[f];
      if (v != null && v !== '' && String(s[f]) !== String(v)) return false;
    }
    if (!statusOk(String(s.id), status, owned, wanted)) return false;
    return matchesQuery(s, query, ['name', 'illustrator', 'voice']);
  });
}

const SORT_FNS = {
  'id-desc': (a, b) => b.id - a.id,
  'id-asc': (a, b) => a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name) || a.id - b.id,
  rarity: (a, b) => b.rarity - a.rarity || b.id - a.id,
};

export function sortServants(list, sort = 'id-desc') {
  return list.slice().sort(SORT_FNS[sort] || SORT_FNS['id-desc']);
}

export function filterCes(list, {
  rarity = null, ceType = null, query = '', status = 'all', naOnly = true, owned = new Set(),
} = {}) {
  return list.filter((c) => {
    if (naOnly && !c.naAvailable) return false;
    if (rarity != null && rarity !== '' && String(c.rarity) !== String(rarity)) return false;
    if (ceType && c.ceType !== ceType) return false;
    if (!statusOk(String(c.id), status, owned, new Set())) return false;
    return matchesQuery(c, query, ['name']);
  });
}

export function costumeOptions(servant) {
  const seen = new Map();
  return (servant.costumes || []).map((c, i) => {
    const base = c.name || `#${i + 1}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return { id: c.id, label: n > 1 ? `${base} (${n})` : base };
  });
}
```

- [ ] **Step 4: Lancer** — `node --test fgo/js/catalog-view.test.mjs` → PASS (7 tests).

- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 232`, `# fail 0`.

```bash
git add fgo/js/catalog-view.mjs fgo/js/catalog-view.test.mjs
git commit -m "feat(fgo): facettes, filtres et tri du catalogue

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 3: `fgo/js/stats.mjs`

**Files:**
- Create: `fgo/js/stats.mjs`, `fgo/js/stats.test.mjs`

**Interfaces:**
- Produces:
  - `LEVEL_CAP = { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 }`
  - `isGrailed(unit, rarity) → boolean` (R3)
  - `COUNTERS = ['np5','skills10','appends10','append4','append5','cards500','bond15','grailed','lv120']`
  - `counters(collection, byId: Map<string, servant>) → { [COUNTERS]: number }`
  - `completion(servants, owned: Set<string>, facet, order = []) → [{ value, owned, total }]`
  - `timeline(collection) → [{ month: 'YYYY-MM', count }]` (tri croissant)
  - `wishlistSummary(collection, owned: Set<string>) → { wanted, missing, high, normal }`
  - `ceSummary(collection, ces) → { owned, total, mlb }` (seules les CE du catalogue comptent)

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/js/stats.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_CAP, isGrailed, COUNTERS, counters, completion, timeline, wishlistSummary, ceSummary } from './stats.mjs';
import { emptyCollection, addServant, setServantField, setWanted, setWantedPriority, setCe } from './collection.mjs';

const byId = new Map([['1', { id: 1, rarity: 4 }], ['413', { id: 413, rarity: 5 }], ['107', { id: 107, rarity: 0 }]]);

test('LEVEL_CAP / isGrailed (grails ou niveau au-delà du plafond)', () => {
  assert.deepEqual(LEVEL_CAP, { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 });
  assert.equal(isGrailed({ grails: 0, level: 90 }, 5), false);
  assert.equal(isGrailed({ grails: 0, level: 91 }, 5), true);
  assert.equal(isGrailed({ grails: 0, level: 81 }, 4), true);
  assert.equal(isGrailed({ grails: 2, level: 1 }, 4), true);
  assert.equal(isGrailed({ grails: 0, level: 66 }, 0), true);
});
test('counters : chaque palier', () => {
  let c = addServant(addServant(addServant(emptyCollection(), 1), 413), 107);
  const set = (id, f, v) => { c = setServantField(c, id, f, v); };
  set(413, 'npLevel', 5);
  for (const f of ['skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3']) set(413, f, 10);
  set(413, 'append4', 1);
  for (let i = 1; i <= 5; i += 1) set(413, `card${i}`, 500);
  set(413, 'bond', 15);
  set(413, 'level', 120);
  set(1, 'level', 85);
  set(1, 'append5', 3);
  assert.deepEqual(COUNTERS, ['np5', 'skills10', 'appends10', 'append4', 'append5', 'cards500', 'bond15', 'grailed', 'lv120']);
  assert.deepEqual(counters(c, byId), {
    np5: 1, skills10: 1, appends10: 1, append4: 1, append5: 1, cards500: 1, bond15: 1, grailed: 2, lv120: 1,
  });
});
test('counters : servant hors catalogue ignoré pour grailed seulement', () => {
  const c = setServantField(addServant(emptyCollection(), 999), 999, 'npLevel', 5);
  assert.equal(counters(c, byId).np5, 1);
  assert.equal(counters(c, byId).grailed, 0);
});
test('completion : ordre imposé, valeurs inconnues en fin', () => {
  const servants = [
    { id: 1, classGroup: 'shielder' }, { id: 2, classGroup: 'saber' }, { id: 3, classGroup: 'saber' }, { id: 4, classGroup: 'zzz' },
  ];
  assert.deepEqual(completion(servants, new Set(['2', '4']), 'classGroup', ['saber', 'archer', 'shielder']), [
    { value: 'saber', owned: 1, total: 2 },
    { value: 'shielder', owned: 0, total: 1 },
    { value: 'zzz', owned: 1, total: 1 },
  ]);
});
test('timeline : par mois, croissant, sans date ignoré', () => {
  let c = addServant(addServant(addServant(emptyCollection(), 1), 2), 3);
  c = setServantField(c, 1, 'date', '2026-11-30');
  c = setServantField(c, 2, 'date', '2026-10-02');
  assert.deepEqual(timeline(c), [{ month: '2026-10', count: 1 }, { month: '2026-11', count: 1 }]);
});
test('wishlistSummary / ceSummary', () => {
  let c = setWanted(setWanted(emptyCollection(), 1, true), 444, true);
  c = setWantedPriority(c, 444, 'high');
  assert.deepEqual(wishlistSummary(c, new Set(['1'])), { wanted: 2, missing: 1, high: 1, normal: 1 });
  c = setCe(setCe(setCe(c, 1, {}), 191, { mlb: true }), 99999, {});
  assert.deepEqual(ceSummary(c, [{ id: 1 }, { id: 2 }, { id: 191 }]), { owned: 2, total: 3, mlb: 1 });
});
```

- [ ] **Step 2: Lancer** — `node --test fgo/js/stats.test.mjs` → FAIL (module introuvable).

- [ ] **Step 3: Implémenter**

`fgo/js/stats.mjs` :
```js
// fgo/js/stats.mjs - agrégats de l'onglet Stats FGO. Pur, sans DOM.

export const LEVEL_CAP = { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 };

// fategc ne transporte pas `grails` : un niveau au-delà du plafond de rareté prouve la palingenèse.
export function isGrailed(unit, rarity) {
  return unit.grails > 0 || unit.level > (LEVEL_CAP[rarity] ?? 90);
}

export const COUNTERS = ['np5', 'skills10', 'appends10', 'append4', 'append5', 'cards500', 'bond15', 'grailed', 'lv120'];
const all10 = (u, prefix) => [1, 2, 3].every((i) => u[`${prefix}${i}`] === 10);

export function counters(collection, byId) {
  const c = Object.fromEntries(COUNTERS.map((k) => [k, 0]));
  for (const [id, u] of Object.entries(collection.servants)) {
    if (u.npLevel === 5) c.np5 += 1;
    if (all10(u, 'skill')) c.skills10 += 1;
    if (all10(u, 'append')) c.appends10 += 1;
    if (u.append4 > 0) c.append4 += 1;
    if (u.append5 > 0) c.append5 += 1;
    if ([1, 2, 3, 4, 5].every((i) => u[`card${i}`] === 500)) c.cards500 += 1;
    if (u.bond === 15) c.bond15 += 1;
    const s = byId.get(id);
    if (s && isGrailed(u, s.rarity)) c.grailed += 1;
    if (u.level === 120) c.lv120 += 1;
  }
  return c;
}

export function completion(servants, owned, facet, order = []) {
  const total = new Map();
  const own = new Map();
  for (const s of servants) {
    const v = s[facet];
    total.set(v, (total.get(v) || 0) + 1);
    if (owned.has(String(s.id))) own.set(v, (own.get(v) || 0) + 1);
  }
  const extra = [...total.keys()].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => total.has(v)), ...extra]
    .map((v) => ({ value: v, owned: own.get(v) || 0, total: total.get(v) }));
}

export function timeline(collection) {
  const m = new Map();
  for (const u of Object.values(collection.servants)) {
    if (u.date) m.set(u.date.slice(0, 7), (m.get(u.date.slice(0, 7)) || 0) + 1);
  }
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([month, count]) => ({ month, count }));
}

export function wishlistSummary(collection, owned) {
  const ws = Object.entries(collection.wanted);
  const high = ws.filter(([, w]) => w.priority === 'high').length;
  return { wanted: ws.length, missing: ws.filter(([id]) => !owned.has(id)).length, high, normal: ws.length - high };
}

export function ceSummary(collection, ces) {
  const ids = new Set(ces.map((c) => String(c.id)));
  const own = Object.entries(collection.ces).filter(([id]) => ids.has(id));
  return { owned: own.length, total: ces.length, mlb: own.filter(([, c]) => c.mlb).length };
}
```

- [ ] **Step 4: Lancer** — `node --test fgo/js/stats.test.mjs` → PASS (6 tests).

- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 238`, `# fail 0`.

```bash
git add fgo/js/stats.mjs fgo/js/stats.test.mjs
git commit -m "feat(fgo): agrégats de l'onglet Stats (paliers, complétion, timeline)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 4: `fgo/js/io.mjs`

**Files:**
- Create: `fgo/js/io.mjs`, `fgo/js/io.test.mjs`

**Interfaces:**
- Consumes: `mergeSections`, `unknownIds` (`shared/collection-io.mjs`) ; `migrateFgoCollection` (`collection.mjs`) ; `isFategc`, `fromFategc` (`fategc.mjs`).
- Produces:
  - `detectFormat(json) → 'fategc' | 'native' | null` (natif = objet non tableau ayant `servants`, `wanted` ou `ces`)
  - `planImport(json, current, { merge = false, servantIds: Set<string>, ceIds: Set<string> }) → { collection, warnings: string[], unknown: number, format }` ; lève `Error('import.error')` si le format est inconnu. Règles R1/R2 (voir en-tête).

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/js/io.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectFormat, planImport } from './io.mjs';
import { emptyCollection, addServant, setServantField, setWanted, setCe } from './collection.mjs';

const sample = JSON.parse(await readFile(new URL('./fixtures/fategc-sample.json', import.meta.url), 'utf8'));
const servantIds = new Set(['1', '16', '191', '413', '444']);
const ceIds = new Set(['1', '2']);

test('detectFormat', () => {
  assert.equal(detectFormat(sample), 'fategc');
  assert.equal(detectFormat({ version: 1, servants: {} }), 'native');
  assert.equal(detectFormat({ ces: {} }), 'native');
  assert.equal(detectFormat({}), null);
  assert.equal(detectFormat([]), null);
  assert.equal(detectFormat('x'), null);
  assert.equal(detectFormat(null), null);
});
test('planImport : format inconnu → erreur', () => {
  assert.throws(() => planImport({ foo: 1 }, emptyCollection()), /import\.error/);
});
test('natif remplacer : collection du fichier, ids inconnus comptés par espace', () => {
  const file = { servants: { 413: {}, 777: {} }, wanted: { 191: {} }, ces: { 191: {}, 1: {} } };
  const r = planImport(file, addServant(emptyCollection(), 1), { servantIds, ceIds });
  assert.equal(r.format, 'native');
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['413', '777']);
  assert.equal(r.unknown, 2, '777 (servant) + 191 (CE) — le 191 servant de la wishlist est connu');
  assert.deepEqual(r.warnings, []);
});
test('natif fusionner : sections fusionnées, bloc fategc conservé si le fichier n\'en a pas', () => {
  const base = { ...setWanted(addServant(emptyCollection(), 1), 444, true), fategc: { version: 'fategc-0.6.0' } };
  const r = planImport({ servants: { 413: { npLevel: 2 } }, ces: { 2: { mlb: true } } }, base, { merge: true, servantIds, ceIds });
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['1', '413']);
  assert.ok(r.collection.wanted['444']);
  assert.equal(r.collection.ces['2'].mlb, true);
  assert.deepEqual(r.collection.fategc, { version: 'fategc-0.6.0' });
  const r2 = planImport({ servants: {}, fategc: { version: 'fategc-9' } }, base, { merge: true });
  assert.deepEqual(r2.collection.fategc, { version: 'fategc-9' });
});
test('fategc remplacer : servants du fichier, wishlist et CE gardées', () => {
  let cur = setServantField(addServant(emptyCollection(), 999), 999, 'npLevel', 3);
  cur = setCe(setWanted(cur, 444, true), 1, {});
  const r = planImport(sample, cur, { servantIds, ceIds });
  assert.equal(r.format, 'fategc');
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['1', '413']);
  assert.ok(r.collection.wanted['444']);
  assert.ok(r.collection.ces['1']);
  assert.equal(r.collection.fategc.profile.name, 'Test Master');
  assert.equal(r.unknown, 0);
});
test('fategc fusionner : servants existants gardés, fichier prioritaire, bloc fategc du fichier', () => {
  let cur = setServantField(addServant(emptyCollection(), 999), 999, 'npLevel', 3);
  cur = setServantField(addServant(cur, 413), 413, 'npLevel', 1);
  cur = { ...cur, fategc: { version: 'old' } };
  const r = planImport(sample, cur, { merge: true, servantIds, ceIds });
  assert.deepEqual(Object.keys(r.collection.servants).sort(), ['1', '413', '999']);
  assert.equal(r.collection.servants['413'].npLevel, 3);
  assert.equal(r.collection.servants['999'].npLevel, 3);
  assert.equal(r.collection.fategc.version, 'fategc-0.6.0');
  assert.equal(r.unknown, 1);
});
test('fategc : avertissements transmis', () => {
  const j = JSON.parse(JSON.stringify(sample));
  j.profiles.push({ ...j.profiles[0], id: 2 });
  assert.deepEqual(planImport(j, emptyCollection()).warnings, ['fategc.multipleProfiles']);
});
```

- [ ] **Step 2: Lancer** — `node --test fgo/js/io.test.mjs` → FAIL (module introuvable).

- [ ] **Step 3: Implémenter**

`fgo/js/io.mjs` :
```js
// fgo/js/io.mjs - import d'un fichier (natif ou fategc.com) dans la collection FGO. Pur, sans DOM.
import { mergeSections, unknownIds } from '../../shared/collection-io.mjs';
import { migrateFgoCollection } from './collection.mjs';
import { isFategc, fromFategc } from './fategc.mjs';

export function detectFormat(json) {
  if (isFategc(json)) return 'fategc';
  if (json && typeof json === 'object' && !Array.isArray(json)
    && ('servants' in json || 'wanted' in json || 'ces' in json)) return 'native';
  return null;
}

export function planImport(json, current, { merge = false, servantIds = new Set(), ceIds = new Set() } = {}) {
  const format = detectFormat(json);
  if (!format) throw new Error('import.error');
  const cur = migrateFgoCollection(current);
  let next;
  let warnings = [];
  if (format === 'fategc') {
    const r = fromFategc(json, cur);
    warnings = r.warnings;
    next = merge ? { ...mergeSections(cur, r.collection, ['servants']), fategc: r.collection.fategc } : r.collection;
  } else {
    const inc = migrateFgoCollection(json);
    next = merge
      ? { ...mergeSections(cur, inc, ['servants', 'wanted', 'ces']), fategc: inc.fategc ?? cur.fategc }
      : inc;
  }
  next = migrateFgoCollection(next);
  // Les ids servants et CE se chevauchent (ex. 191) : deux vérifications séparées.
  const unknown = unknownIds(next, ['servants', 'wanted'], servantIds).size + unknownIds(next, ['ces'], ceIds).size;
  return { collection: next, warnings, unknown, format };
}
```

- [ ] **Step 4: Lancer** — `node --test fgo/js/io.test.mjs` → PASS (7 tests).

- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 245`, `# fail 0`.

```bash
git add fgo/js/io.mjs fgo/js/io.test.mjs
git commit -m "feat(fgo): import natif / fategc avec fusion et ids inconnus

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 5: Textes FGO `fgo/i18n/*` + test

**Files:**
- Create: `fgo/i18n/en.json`, `fgo/i18n/fr.json`, `fgo/i18n/i18n-keys.test.mjs`

**Interfaces:**
- Consumes: `FACETS`, `ORDERS`, `CE_TYPES`, `SORTS` (Task 2) ; `COUNTERS` (Task 3) ; `FATEGC_FIELDS` (`collection.mjs`) ; `fgo/data/servants.json` (valeurs réelles).
- Produces: toutes les clés utilisées par les Tasks 6–9. Le test scanne `fgo/app.js` et `fgo/js/ui/*.mjs` : toute clé littérale `t('…')` / ``t(`…`)`` sans `${` doit exister (EN et FR) dans `mergeDicts(shared, fgo)`.

- [ ] **Step 1: Écrire le test (échec attendu)**

`fgo/i18n/i18n-keys.test.mjs` :
```js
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
    ...['npLevel', 'ascension', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'bond'].map((f) => `short.${f}`),
    ...COUNTERS.map((c) => `stats.${c}`),
    'fategc.multipleProfiles', 'fategc.noProfile', 'priority.high', 'priority.normal',
    'status.all', 'status.owned', 'status.missing', 'status.wanted',
    ...['catalogue', 'chaldea', 'stats', 'wishlist', 'ces', 'about'].map((v) => `nav.${v}`),
  ];
  assert.deepEqual(missing(keys), []);
});
test('valeurs réelles du catalogue : toutes libellées', () => {
  const keys = new Set();
  for (const s of servants) {
    for (const f of FACETS) keys.add(`${f}.${s[f]}`);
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
```

- [ ] **Step 2: Lancer** — `node --test fgo/i18n/` → FAIL (`en.json` introuvable).

- [ ] **Step 3: Écrire les dictionnaires**

`fgo/i18n/en.json` :
```json
{
  "app.title": "FGO Companion",
  "app.tagline": "Fate/Grand Order collection tracker",
  "nav.catalogue": "Catalogue",
  "nav.chaldea": "My Chaldea",
  "nav.stats": "Stats",
  "nav.wishlist": "Wishlist",
  "nav.ces": "Craft Essences",
  "nav.about": "About",
  "action.exportFategc": "Export for fategc",
  "error.catalog": "Could not load the FGO catalogue. Check your connection and reload the page.",
  "fategc.multipleProfiles": "This fategc file has several profiles: only the first one was imported.",
  "fategc.noProfile": "This fategc file has no profile: nothing was imported.",
  "search.placeholder": "Search name, illustrator, voice…",
  "search.placeholderCe": "Search a Craft Essence…",
  "filter.any": "all",
  "filter.reset": "Reset filters",
  "filter.status": "Status",
  "filter.server": "Server",
  "filter.sort": "Sort",
  "server.na": "NA only",
  "server.all": "NA + JP",
  "sort.id-desc": "Newest first",
  "sort.id-asc": "Oldest first",
  "sort.name": "Name A→Z",
  "sort.rarity": "Rarity",
  "facet.classGroup": "Class",
  "facet.rarity": "Rarity",
  "facet.attribute": "Attribute",
  "facet.npCard": "NP card",
  "facet.npTarget": "NP target",
  "facet.gender": "Gender",
  "facet.ceType": "Type",
  "classGroup.saber": "Saber",
  "classGroup.archer": "Archer",
  "classGroup.lancer": "Lancer",
  "classGroup.rider": "Rider",
  "classGroup.caster": "Caster",
  "classGroup.assassin": "Assassin",
  "classGroup.berserker": "Berserker",
  "classGroup.shielder": "Shielder",
  "classGroup.ruler": "Ruler",
  "classGroup.avenger": "Avenger",
  "classGroup.alterEgo": "Alter Ego",
  "classGroup.moonCancer": "Moon Cancer",
  "classGroup.foreigner": "Foreigner",
  "classGroup.pretender": "Pretender",
  "classGroup.beast": "Beast",
  "rarity.0": "0★",
  "rarity.1": "1★",
  "rarity.2": "2★",
  "rarity.3": "3★",
  "rarity.4": "4★",
  "rarity.5": "5★",
  "attribute.human": "Man",
  "attribute.sky": "Sky",
  "attribute.earth": "Earth",
  "attribute.star": "Star",
  "attribute.beast": "Beast",
  "npCard.buster": "Buster",
  "npCard.arts": "Arts",
  "npCard.quick": "Quick",
  "npTarget.st": "Single target",
  "npTarget.aoe": "Area (AoE)",
  "npTarget.support": "Support",
  "gender.female": "Female",
  "gender.male": "Male",
  "gender.other": "Other",
  "alignment.lawful": "Lawful",
  "alignment.chaotic": "Chaotic",
  "alignment.neutral": "Neutral",
  "alignment.good": "Good",
  "alignment.evil": "Evil",
  "alignment.balanced": "Balanced",
  "alignment.summer": "Summer",
  "alignment.madness": "Madness",
  "ceType.normal": "Standard",
  "ceType.svtEquipFriendShip": "Bond",
  "ceType.svtEquipEvent": "Event",
  "ceType.svtEquipEventReward": "Event reward",
  "ceType.svtEquipCampaign": "Campaign",
  "ceType.svtEquipChocolate": "Valentine",
  "ceType.svtEquipExp": "EXP card",
  "ceType.svtEquipManaExchange": "Mana Prism shop",
  "ceType.unknown": "Other",
  "grid.count": "{n} servants",
  "grid.more": "Show more",
  "grid.empty": "Nothing matches these filters.",
  "card.add": "Add to my Chaldea",
  "card.remove": "Remove from my Chaldea",
  "card.want": "Wishlist",
  "card.jpOnly": "JP only",
  "detail.close": "Close",
  "detail.owned": "Owned",
  "detail.class": "Class",
  "detail.attribute": "Attribute",
  "detail.alignments": "Alignment",
  "detail.np": "Noble Phantasm",
  "detail.deck": "Deck",
  "detail.illustrator": "Illustrator",
  "detail.voice": "Voice",
  "detail.skills": "Skills",
  "detail.cards": "Command cards",
  "detail.date": "Obtained on",
  "detail.costumes": "Costumes",
  "detail.goal": "Goal",
  "detail.goalSet": "Set a goal",
  "detail.goalClear": "Remove the goal",
  "detail.wishlist": "Wishlist",
  "detail.priority": "Priority",
  "detail.note": "Note",
  "field.level": "Level",
  "field.npLevel": "NP level",
  "field.bond": "Bond",
  "field.hpFou": "HP Fou",
  "field.atkFou": "ATK Fou",
  "field.skill1": "Skill 1",
  "field.skill2": "Skill 2",
  "field.skill3": "Skill 3",
  "field.append1": "Append 1",
  "field.append2": "Append 2",
  "field.append3": "Append 3",
  "field.append4": "Append 4",
  "field.append5": "Append 5",
  "field.card1": "Card 1",
  "field.card2": "Card 2",
  "field.card3": "Card 3",
  "field.card4": "Card 4",
  "field.card5": "Card 5",
  "field.ascension": "Ascension",
  "field.grails": "Grails",
  "short.npLevel": "NP",
  "short.ascension": "Asc",
  "short.level": "Lv",
  "short.skill1": "S1",
  "short.skill2": "S2",
  "short.skill3": "S3",
  "short.append1": "A1",
  "short.append2": "A2",
  "short.append3": "A3",
  "short.bond": "Bond",
  "priority.high": "High",
  "priority.normal": "Normal",
  "chaldea.empty": "No servant in your Chaldea yet: add some from the catalogue.",
  "chaldea.remove": "Remove",
  "chaldea.confirmRemove": "Remove {name} from your Chaldea? Its levels will be lost.",
  "stats.total": "{owned} / {total} servants ({pct} %)",
  "stats.byClass": "By class",
  "stats.byRarity": "By rarity",
  "stats.byAttribute": "By attribute",
  "stats.byNpCard": "By NP card",
  "stats.counters": "Milestones",
  "stats.np5": "NP5",
  "stats.skills10": "Skills 10/10/10",
  "stats.appends10": "Appends 10/10/10",
  "stats.append4": "Append 4 unlocked",
  "stats.append5": "Append 5 unlocked",
  "stats.cards500": "All 5 cards at +500",
  "stats.bond15": "Bond 15",
  "stats.grailed": "Grailed",
  "stats.lv120": "Level 120",
  "stats.timeline": "Obtained per month",
  "stats.wishlistLine": "Wishlist: {wanted} wanted, {missing} still missing ({high} high priority).",
  "stats.cesLine": "Craft Essences: {owned} / {total} owned, {mlb} MLB.",
  "wishlist.empty": "Your wishlist is empty: use ★ in the catalogue.",
  "wishlist.missingOnly": "Missing only",
  "wishlist.owned": "Owned",
  "wishlist.missing": "Missing",
  "wishlist.remove": "Remove",
  "ces.count": "{n} Craft Essences",
  "ces.mlb": "MLB",
  "ces.copies": "Copies",
  "about.source": "Data source",
  "about.sourceBody": "Catalogue from Atlas Academy, updated every week: {servants} servants and {ces} Craft Essences (generated {date}).",
  "about.fategc": "fategc.com",
  "about.fategcBody": "“Export for fategc” creates a file you can import on fategc.com (Servant Progression Manager). Importing a fategc export fills your Chaldea; inventory, friend code and other goal sets are kept for the next export.",
  "about.privacy": "Privacy",
  "about.privacyBody": "Your collection stays in this browser (localStorage). Nothing is sent anywhere; use Export to back it up.",
  "about.legal": "Legal",
  "about.fanSite": "Unofficial fan site. Fate/Grand Order © TYPE-MOON / FGO PROJECT."
}
```

`fgo/i18n/fr.json` — mêmes clés :
```json
{
  "app.title": "FGO Companion",
  "app.tagline": "Suivi de collection Fate/Grand Order",
  "nav.catalogue": "Catalogue",
  "nav.chaldea": "Ma Chaldéa",
  "nav.stats": "Stats",
  "nav.wishlist": "Wishlist",
  "nav.ces": "Craft Essences",
  "nav.about": "À propos",
  "action.exportFategc": "Exporter pour fategc",
  "error.catalog": "Impossible de charger le catalogue FGO. Vérifie ta connexion puis recharge la page.",
  "fategc.multipleProfiles": "Ce fichier fategc contient plusieurs profils : seul le premier a été importé.",
  "fategc.noProfile": "Ce fichier fategc ne contient aucun profil : rien n'a été importé.",
  "search.placeholder": "Rechercher nom, illustrateur, voix…",
  "search.placeholderCe": "Rechercher une Craft Essence…",
  "filter.any": "tous",
  "filter.reset": "Réinitialiser les filtres",
  "filter.status": "Statut",
  "filter.server": "Serveur",
  "filter.sort": "Tri",
  "server.na": "NA seulement",
  "server.all": "NA + JP",
  "sort.id-desc": "Plus récents",
  "sort.id-asc": "Plus anciens",
  "sort.name": "Nom A→Z",
  "sort.rarity": "Rareté",
  "facet.classGroup": "Classe",
  "facet.rarity": "Rareté",
  "facet.attribute": "Attribut",
  "facet.npCard": "Carte NP",
  "facet.npTarget": "Cible NP",
  "facet.gender": "Genre",
  "facet.ceType": "Type",
  "classGroup.saber": "Saber",
  "classGroup.archer": "Archer",
  "classGroup.lancer": "Lancer",
  "classGroup.rider": "Rider",
  "classGroup.caster": "Caster",
  "classGroup.assassin": "Assassin",
  "classGroup.berserker": "Berserker",
  "classGroup.shielder": "Shielder",
  "classGroup.ruler": "Ruler",
  "classGroup.avenger": "Avenger",
  "classGroup.alterEgo": "Alter Ego",
  "classGroup.moonCancer": "Moon Cancer",
  "classGroup.foreigner": "Foreigner",
  "classGroup.pretender": "Pretender",
  "classGroup.beast": "Beast",
  "rarity.0": "0★",
  "rarity.1": "1★",
  "rarity.2": "2★",
  "rarity.3": "3★",
  "rarity.4": "4★",
  "rarity.5": "5★",
  "attribute.human": "Homme",
  "attribute.sky": "Ciel",
  "attribute.earth": "Terre",
  "attribute.star": "Étoile",
  "attribute.beast": "Bête",
  "npCard.buster": "Buster",
  "npCard.arts": "Arts",
  "npCard.quick": "Quick",
  "npTarget.st": "Cible unique",
  "npTarget.aoe": "Zone (AoE)",
  "npTarget.support": "Soutien",
  "gender.female": "Féminin",
  "gender.male": "Masculin",
  "gender.other": "Autre",
  "alignment.lawful": "Loyal",
  "alignment.chaotic": "Chaotique",
  "alignment.neutral": "Neutre",
  "alignment.good": "Bon",
  "alignment.evil": "Mauvais",
  "alignment.balanced": "Équilibré",
  "alignment.summer": "Été",
  "alignment.madness": "Folie",
  "ceType.normal": "Standard",
  "ceType.svtEquipFriendShip": "Lien",
  "ceType.svtEquipEvent": "Événement",
  "ceType.svtEquipEventReward": "Récompense d'événement",
  "ceType.svtEquipCampaign": "Campagne",
  "ceType.svtEquipChocolate": "Saint-Valentin",
  "ceType.svtEquipExp": "Carte d'EXP",
  "ceType.svtEquipManaExchange": "Boutique Mana Prism",
  "ceType.unknown": "Autre",
  "grid.count": "{n} servants",
  "grid.more": "Voir plus",
  "grid.empty": "Aucun résultat pour ces filtres.",
  "card.add": "Ajouter à ma Chaldéa",
  "card.remove": "Retirer de ma Chaldéa",
  "card.want": "Wishlist",
  "card.jpOnly": "JP seulement",
  "detail.close": "Fermer",
  "detail.owned": "Possédé",
  "detail.class": "Classe",
  "detail.attribute": "Attribut",
  "detail.alignments": "Alignement",
  "detail.np": "Noble Phantasm",
  "detail.deck": "Deck",
  "detail.illustrator": "Illustrateur",
  "detail.voice": "Voix",
  "detail.skills": "Skills",
  "detail.cards": "Cartes de commande",
  "detail.date": "Obtenu le",
  "detail.costumes": "Costumes",
  "detail.goal": "Objectif",
  "detail.goalSet": "Définir un objectif",
  "detail.goalClear": "Retirer l'objectif",
  "detail.wishlist": "Wishlist",
  "detail.priority": "Priorité",
  "detail.note": "Note",
  "field.level": "Niveau",
  "field.npLevel": "Niveau de NP",
  "field.bond": "Lien",
  "field.hpFou": "Fou PV",
  "field.atkFou": "Fou ATK",
  "field.skill1": "Skill 1",
  "field.skill2": "Skill 2",
  "field.skill3": "Skill 3",
  "field.append1": "Append 1",
  "field.append2": "Append 2",
  "field.append3": "Append 3",
  "field.append4": "Append 4",
  "field.append5": "Append 5",
  "field.card1": "Carte 1",
  "field.card2": "Carte 2",
  "field.card3": "Carte 3",
  "field.card4": "Carte 4",
  "field.card5": "Carte 5",
  "field.ascension": "Ascension",
  "field.grails": "Graals",
  "short.npLevel": "NP",
  "short.ascension": "Asc",
  "short.level": "Nv",
  "short.skill1": "S1",
  "short.skill2": "S2",
  "short.skill3": "S3",
  "short.append1": "A1",
  "short.append2": "A2",
  "short.append3": "A3",
  "short.bond": "Lien",
  "priority.high": "Haute",
  "priority.normal": "Normale",
  "chaldea.empty": "Aucun servant dans ta Chaldéa : ajoute-en depuis le catalogue.",
  "chaldea.remove": "Retirer",
  "chaldea.confirmRemove": "Retirer {name} de ta Chaldéa ? Ses niveaux seront perdus.",
  "stats.total": "{owned} / {total} servants ({pct} %)",
  "stats.byClass": "Par classe",
  "stats.byRarity": "Par rareté",
  "stats.byAttribute": "Par attribut",
  "stats.byNpCard": "Par carte NP",
  "stats.counters": "Paliers",
  "stats.np5": "NP5",
  "stats.skills10": "Skills 10/10/10",
  "stats.appends10": "Appends 10/10/10",
  "stats.append4": "Append 4 débloqué",
  "stats.append5": "Append 5 débloqué",
  "stats.cards500": "Les 5 cartes à +500",
  "stats.bond15": "Lien 15",
  "stats.grailed": "Palingénésés",
  "stats.lv120": "Niveau 120",
  "stats.timeline": "Obtenus par mois",
  "stats.wishlistLine": "Wishlist : {wanted} voulus, dont {missing} encore manquants ({high} en priorité haute).",
  "stats.cesLine": "Craft Essences : {owned} / {total} possédées, {mlb} MLB.",
  "wishlist.empty": "Ta wishlist est vide : utilise ★ dans le catalogue.",
  "wishlist.missingOnly": "Manquants seulement",
  "wishlist.owned": "Possédé",
  "wishlist.missing": "Manquant",
  "wishlist.remove": "Retirer",
  "ces.count": "{n} Craft Essences",
  "ces.mlb": "MLB",
  "ces.copies": "Exemplaires",
  "about.source": "Source des données",
  "about.sourceBody": "Catalogue issu d'Atlas Academy, mis à jour chaque semaine : {servants} servants et {ces} Craft Essences (généré le {date}).",
  "about.fategc": "fategc.com",
  "about.fategcBody": "« Exporter pour fategc » crée un fichier à importer sur fategc.com (Servant Progression Manager). Importer un export fategc remplit ta Chaldéa ; l'inventaire, le code ami et les autres goal sets sont gardés pour le prochain export.",
  "about.privacy": "Vie privée",
  "about.privacyBody": "Ta collection reste dans ce navigateur (localStorage). Rien n'est envoyé nulle part ; utilise Exporter pour la sauvegarder.",
  "about.legal": "Mentions légales",
  "about.fanSite": "Site de fan non officiel. Fate/Grand Order © TYPE-MOON / FGO PROJECT."
}
```

- [ ] **Step 4: Lancer** — `node --test fgo/i18n/` → PASS (4 tests). Si « valeurs réelles » échoue, une valeur du vrai catalogue n'a pas de libellé : l'ajouter aux **deux** fichiers et le signaler dans le rapport.

- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 249`, `# fail 0`, `# skipped 1`.

```bash
git add fgo/i18n/en.json fgo/i18n/fr.json fgo/i18n/i18n-keys.test.mjs
git commit -m "feat(fgo): textes EN/FR + test des clés (dynamiques, catalogue réel, code)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 6: Coquille de l'appli — page, styles, `app.js`, helpers DOM, À propos

**Files:**
- Create: `fgo/index.html`, `fgo/styles.css`, `fgo/app.js`, `fgo/js/ui/dom.mjs`, `fgo/js/ui/about.mjs`

**Interfaces:**
- Consumes: `shared/i18n.mjs`, `shared/theme.mjs`, `shared/collection-io.mjs` (`downloadJson`, `readJsonFile`, `withUpdated`), `fgo/js/collection.mjs` (`emptyCollection`, `migrateFgoCollection`), `fgo/js/fategc.mjs` (`toFategc`), `fgo/js/io.mjs` (`planImport`).
- Produces:
  - **Contrat de vue** : chaque `fgo/js/ui/<vue>.mjs` exporte `render(root: HTMLElement, ctx)`. Vues : `catalogue`, `chaldea`, `stats` (`stats-view.mjs`), `wishlist`, `ces`, `about`. Une vue dont le module n'existe pas encore affiche un paragraphe vide (pas d'erreur bloquante).
  - **`ctx`** : `{ state, t (getter), save(collection), savePrefs(), rerender(), openDetail(id), closeDetail() }` où
    `state = { servants, ces, byId: Map<string,servant>, ceById: Map<string,ce>, meta: { generatedAt, servantsCount, cesCount }, collection, view, prefs: { catalogue, chaldea, ces, wishlist } }`.
    `prefs.catalogue` / `prefs.chaldea` = `{ query, filters: {}, status, naOnly, sort }` ; `prefs.ces` = `{ query, rarity, ceType, status, naOnly }` ; `prefs.wishlist` = `{ missingOnly }`.
  - `ctx.openDetail(id)` charge `./js/ui/detail.mjs` à la demande et appelle son `openDetail(id, ctx)` ; `ctx.closeDetail()` appelle son `closeDetail(ctx)`.
  - `dom.mjs` : `h(tag, attrs, ...children)`, `portrait(src, alt, fallbackText, cls = 'portrait')`, `selectEl(options, value, onChange, attrs)`, `numberInput(value, { min, max, step, label }, onChange(value, input))`, `boundsOf(field) → [min, max, step]`, `fieldInput(field, value, labelText, onChange)`, `pagedGrid(container, items, renderItem, moreLabel, page = 60)`, `stars(n)`.

- [ ] **Step 1: `fgo/index.html`**

```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>FGO Companion</title>
  <link rel="stylesheet" href="../shared/base.css">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <strong data-i18n="app.title">FGO Companion</strong>
      <span class="tagline" data-i18n="app.tagline">Suivi de collection Fate/Grand Order</span>
    </div>
    <div class="topbar-right">
      <a href="../" class="lang" data-i18n="nav.home">← Jeux</a>
      <button id="export-btn" type="button" class="lang" data-i18n="action.export">Exporter</button>
      <button id="export-fategc-btn" type="button" class="lang" data-i18n="action.exportFategc">Exporter pour fategc</button>
      <button id="import-btn" type="button" class="lang" data-i18n="action.import">Importer</button>
      <input id="import-file" type="file" accept="application/json,.json" hidden>
      <button id="theme-toggle" type="button" class="lang" aria-label="theme">🌓</button>
      <button id="lang-toggle" type="button" class="lang" aria-label="language">EN</button>
    </div>
  </header>

  <nav id="tabs" class="tabs" aria-label="views">
    <button type="button" class="tab" data-view="catalogue" data-i18n="nav.catalogue">Catalogue</button>
    <button type="button" class="tab" data-view="chaldea" data-i18n="nav.chaldea">Ma Chaldéa</button>
    <button type="button" class="tab" data-view="stats" data-i18n="nav.stats">Stats</button>
    <button type="button" class="tab" data-view="wishlist" data-i18n="nav.wishlist">Wishlist</button>
    <button type="button" class="tab" data-view="ces" data-i18n="nav.ces">Craft Essences</button>
    <button type="button" class="tab" data-view="about" data-i18n="nav.about">À propos</button>
  </nav>

  <p id="load-error" class="load-error" data-i18n="error.catalog" hidden>Impossible de charger le catalogue FGO.</p>
  <main id="view" class="view"></main>

  <aside id="detail" class="detail" hidden>
    <button id="detail-close" type="button" class="detail-close" data-i18n="detail.close">Fermer</button>
    <div id="detail-body"></div>
  </aside>

  <footer class="foot">
    <a href="https://github.com/DrZeroes/mobile-companion">github.com/DrZeroes/mobile-companion</a>
    · <span data-i18n="about.fanSite">Site de fan non officiel.</span>
  </footer>

  <script type="module" src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: `fgo/styles.css`**

```css
/* fgo/styles.css — styles propres à FGO (les variables, la topbar, les onglets et les jauges viennent de shared/base.css). */
:root { --buster: #d9483b; --arts: #3b74d9; --quick: #3fae52; }
.view { padding-bottom: 3rem; }
.load-error { margin: 1rem; padding: .75rem 1rem; border: 1px solid var(--buster); border-radius: 10px;
  color: var(--buster); background: color-mix(in srgb, var(--buster) 8%, var(--card)); }
.controls { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; padding: .75rem 1rem;
  border-bottom: 1px solid var(--border); }
.controls select, .controls input[type="search"], .note, .detail input[type="text"], .detail input[type="date"] {
  padding: .4rem .5rem; border: 1px solid var(--border); border-radius: 8px; background: var(--card); color: var(--fg); }
.ctl-search { flex: 1 1 14rem; min-width: 10rem; }
.reset { border: 1px solid var(--border); background: var(--card); color: var(--fg); border-radius: 8px;
  padding: .4rem .7rem; cursor: pointer; }
.grid-count { margin: .5rem 1rem 0; color: var(--muted); font-size: .85rem; }
.empty { margin: 1.5rem 1rem; color: var(--muted); }
.grid { display: grid; gap: .75rem; padding: .75rem 1rem 1rem; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); }
.more { display: block; margin: 0 auto 1rem; border: 1px solid var(--border); background: var(--card); color: var(--fg);
  border-radius: 8px; padding: .5rem 1.2rem; cursor: pointer; }
.card { position: relative; background: var(--card); border: 1px solid var(--border); border-left-width: 4px;
  border-radius: 12px; padding: .55rem; text-align: center; cursor: pointer; box-shadow: var(--shadow); }
.card.np-buster { border-left-color: var(--buster); }
.card.np-arts { border-left-color: var(--arts); }
.card.np-quick { border-left-color: var(--quick); }
.card.is-owned { outline: 2px solid var(--owned); outline-offset: -2px; }
.card .portrait, .card .fallback { width: 100%; aspect-ratio: 1/1; object-fit: cover; border-radius: 10px; }
.fallback { display: grid; place-items: center; background: var(--border); color: var(--muted); font-weight: 700; border-radius: 10px; }
.card .name { display: block; margin-top: .35rem; font-weight: 600; font-size: .82rem; }
.card .meta { display: block; font-size: .72rem; color: var(--muted); }
.card .badges { position: absolute; top: .4rem; right: .4rem; display: flex; flex-direction: column; gap: .2rem; align-items: flex-end; }
.badge { font-size: .62rem; background: var(--accent); color: #fff; border-radius: 6px; padding: .05rem .35rem; }
.badge-jp { background: #8a5cc7; }
.badge.ok { background: var(--owned); }
.card-actions { display: flex; justify-content: center; align-items: center; gap: .35rem; margin-top: .35rem; flex-wrap: wrap; }
.card-actions button { border: 1px solid var(--border); background: var(--bg); color: var(--fg); border-radius: 8px;
  min-width: 2rem; padding: .15rem .45rem; cursor: pointer; }
.card-actions .want.on { color: #e0a800; border-color: #e0a800; }
.mini { font-size: .72rem; }
.num-in { width: 4.2rem; padding: .25rem .3rem; border: 1px solid var(--border); border-radius: 6px; background: var(--card); color: var(--fg); }
.rows { display: flex; flex-direction: column; gap: .5rem; padding: .75rem 1rem; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; background: var(--card); border: 1px solid var(--border);
  border-radius: 12px; padding: .5rem .7rem; }
.row-head { display: flex; align-items: center; gap: .5rem; border: 0; background: none; color: var(--fg); cursor: pointer;
  font-weight: 600; min-width: 12rem; text-align: left; }
.thumb, .row .fallback { width: 2.6rem; height: 2.6rem; border-radius: 8px; object-fit: cover; }
.fields { display: flex; flex-wrap: wrap; gap: .5rem; margin: .4rem 0 .8rem; }
.fields.compact { margin: 0; gap: .35rem; }
.field { display: flex; flex-direction: column; font-size: .72rem; color: var(--muted); gap: .15rem; }
.field.wide { flex: 1 1 12rem; }
.toggle { display: inline-flex; align-items: center; gap: .4rem; margin: .5rem 0; font-weight: 600; }
.danger { color: var(--buster); }
.detail { position: fixed; inset: auto 0 0 0; max-height: 88vh; overflow: auto; background: var(--card);
  border-top: 1px solid var(--border); box-shadow: 0 -6px 24px rgba(0,0,0,.18); padding: 1rem; z-index: 20; }
@media (min-width: 900px) { .detail { inset: 0 0 0 auto; width: 30rem; max-height: none; border-top: 0; border-left: 1px solid var(--border); } }
.detail-close { float: right; border: 1px solid var(--border); background: var(--bg); color: var(--fg); border-radius: 8px;
  padding: .3rem .7rem; cursor: pointer; }
.detail h2 { margin: .2rem 0 0; }
.detail h3 { margin: 1rem 0 .3rem; font-size: .95rem; }
.detail .sub { color: var(--muted); margin: 0 0 .6rem; }
.detail .big { width: 100%; border-radius: 12px; background: var(--bg); }
.info { display: grid; grid-template-columns: auto 1fr; gap: .2rem .8rem; font-size: .85rem; }
.info dt { color: var(--muted); }
.info dd { margin: 0; }
.chip { display: inline-block; width: 1.4rem; text-align: center; border-radius: 5px; color: #fff; font-size: .72rem;
  font-weight: 700; margin-right: .2rem; background: var(--muted); }
.chip.np-buster { background: var(--buster); }
.chip.np-arts { background: var(--arts); }
.chip.np-quick { background: var(--quick); }
.costumes { display: flex; flex-direction: column; gap: .2rem; font-size: .85rem; }
.stats-total, .stats-line { margin: 1rem; font-weight: 600; }
.about { margin: 1rem; max-width: 46rem; }
.about h3 { margin: 0 0 .3rem; }
.foot { text-align: center; padding: 1rem; font-size: .8rem; color: var(--muted); }
.foot a { color: inherit; }
```

- [ ] **Step 3: `fgo/js/ui/dom.mjs`**

```js
// fgo/js/ui/dom.mjs - petits helpers DOM partagés par les vues FGO (jamais d'innerHTML).

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

export function portrait(src, alt, fallbackText, cls = 'portrait') {
  const fallback = () => h('div', { class: `fallback ${cls}`, text: fallbackText });
  if (!src) return fallback();
  const img = h('img', { class: cls, loading: 'lazy', alt, src });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

export function selectEl(options, value, onChange, attrs = {}) {
  const s = h('select', attrs, options.map((o) => h('option', { value: o.value, text: o.label })));
  s.value = value ?? '';
  s.addEventListener('change', () => onChange(s.value === '' ? null : s.value));
  return s;
}

export function numberInput(value, { min, max, step = 1, label }, onChange) {
  const i = h('input', { type: 'number', class: 'num-in', min, max, step, value, 'aria-label': label });
  i.addEventListener('change', () => onChange(i.value, i));
  return i;
}

const UI_BOUNDS = {
  level: [1, 120, 1], npLevel: [1, 5, 1], bond: [0, 15, 1], hpFou: [0, 2000, 10], atkFou: [0, 2000, 10],
  skill: [1, 10, 1], append: [0, 10, 1], card: [0, 500, 20], ascension: [0, 4, 1], grails: [0, 10, 1],
};
export const boundsOf = (field) => UI_BOUNDS[field] ?? UI_BOUNDS[field.replace(/\d+$/, '')];

export function fieldInput(field, value, labelText, onChange) {
  const [min, max, step] = boundsOf(field);
  return h('label', { class: 'field' }, h('span', { text: labelText }),
    numberInput(value, { min, max, step, label: labelText }, onChange));
}

export function pagedGrid(container, items, renderItem, moreLabel, page = 60) {
  const grid = h('div', { class: 'grid' });
  const more = h('button', { type: 'button', class: 'more', text: moreLabel });
  let shown = 0;
  const step = () => {
    const slice = items.slice(shown, shown + page);
    grid.append(...slice.map(renderItem));
    shown += slice.length;
    more.hidden = shown >= items.length;
  };
  more.addEventListener('click', step);
  container.append(grid, more);
  step();
  return grid;
}

export const stars = (n) => (n > 0 ? '★'.repeat(n) : '0★');
```

- [ ] **Step 4: `fgo/js/ui/about.mjs`**

```js
// fgo/js/ui/about.mjs - onglet À propos.
import { h } from './dom.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const date = state.meta.generatedAt ? state.meta.generatedAt.slice(0, 10) : '—';
  const sec = (title, body) => h('section', { class: 'about' }, h('h3', { text: title }), h('p', { text: body }));
  root.append(
    sec(t('about.source'), t('about.sourceBody', {
      servants: state.meta.servantsCount ?? 0, ces: state.meta.cesCount ?? 0, date,
    })),
    h('p', { class: 'about' }, h('a', { href: 'https://atlasacademy.io/', target: '_blank', rel: 'noopener', text: 'atlasacademy.io' })),
    sec(t('about.fategc'), t('about.fategcBody')),
    sec(t('about.privacy'), t('about.privacyBody')),
    sec(t('about.legal'), t('about.fanSite')),
  );
}
```

- [ ] **Step 5: `fgo/app.js`**

```js
// fgo/app.js - appli FGO : état, chargement, routeur par hash, topbar (thème, langue, export, import).
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
import { downloadJson, readJsonFile, withUpdated } from '../shared/collection-io.mjs';
import { emptyCollection, migrateFgoCollection } from './js/collection.mjs';
import { toFategc } from './js/fategc.mjs';
import { planImport } from './js/io.mjs';

const LS_COLLECTION = 'fgo-collection-v1';
const LS_LANG = 'fgo-lang';
const LS_THEME = 'fgo-theme';
const LS_VIEW = 'fgo-view';
const LS_PREFS = 'fgo-prefs';
const SUPPORTED = ['en', 'fr'];
const VIEW_MODULES = {
  catalogue: './js/ui/catalogue.mjs',
  chaldea: './js/ui/chaldea.mjs',
  stats: './js/ui/stats-view.mjs',
  wishlist: './js/ui/wishlist.mjs',
  ces: './js/ui/ces.mjs',
  about: './js/ui/about.mjs',
};
const VIEWS = Object.keys(VIEW_MODULES);
const $ = (sel) => document.querySelector(sel);

const listPrefs = (status = 'all') => ({ query: '', filters: {}, status, naOnly: true, sort: 'id-desc' });
const defaultPrefs = () => ({
  catalogue: listPrefs(),
  chaldea: listPrefs('owned'),
  ces: { query: '', rarity: null, ceType: null, status: 'all', naOnly: true },
  wishlist: { missingOnly: false },
});

const state = {
  servants: [], ces: [], byId: new Map(), ceById: new Map(), meta: {},
  collection: emptyCollection(), dicts: {}, lang: 'fr', t: (k) => k, view: 'catalogue', prefs: defaultPrefs(),
};

const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* quota / navigation privée */ } };

function loadCollection() {
  const raw = readLs(LS_COLLECTION);
  if (!raw) return emptyCollection();
  try {
    return migrateFgoCollection(JSON.parse(raw));
  } catch {
    writeLs(`${LS_COLLECTION}.bak`, raw); // §9 : on garde la copie illisible avant de repartir à vide
    return emptyCollection();
  }
}

function loadPrefs() {
  const p = defaultPrefs();
  try {
    const saved = JSON.parse(readLs(LS_PREFS) || '{}');
    for (const k of Object.keys(p)) if (saved[k] && typeof saved[k] === 'object') Object.assign(p[k], saved[k]);
  } catch { /* préférences par défaut */ }
  return p;
}

const ctx = {
  state,
  get t() { return state.t; },
  save(collection) {
    state.collection = collection;
    writeLs(LS_COLLECTION, JSON.stringify(collection));
  },
  savePrefs() { writeLs(LS_PREFS, JSON.stringify(state.prefs)); },
  rerender: () => renderView(),
  async openDetail(id) { (await import('./js/ui/detail.mjs')).openDetail(id, ctx); },
  async closeDetail() { if (!$('#detail').hidden) (await import('./js/ui/detail.mjs')).closeDetail(ctx); },
};

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  syncThemeButton($('#theme-toggle'), state.t);
}

let renderToken = 0;
async function renderView() {
  const token = ++renderToken;
  for (const tab of document.querySelectorAll('.tab')) {
    tab.setAttribute('aria-selected', tab.dataset.view === state.view ? 'true' : 'false');
  }
  let mod = null;
  try { mod = await import(VIEW_MODULES[state.view]); } catch (err) { console.error(err); }
  if (token !== renderToken) return; // un autre rendu a été demandé entre-temps
  const root = $('#view');
  root.replaceChildren();
  if (mod) mod.render(root, ctx);
}

function setView(v, { push = true } = {}) {
  state.view = VIEWS.includes(v) ? v : 'catalogue';
  writeLs(LS_VIEW, state.view);
  if (push && location.hash !== `#/${state.view}`) history.replaceState(null, '', `#/${state.view}`);
  renderView();
}
const hashView = () => (location.hash.match(/^#\/(\w+)/) || [])[1] || null;

async function loadJson(url) {
  try {
    const r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function setLang(lang) {
  state.lang = lang;
  state.t = makeTranslator(state.dicts, lang);
  writeLs(LS_LANG, lang);
  applyStaticI18n();
  renderView();
}

async function onImport(file) {
  const t = state.t;
  let json;
  try { json = await readJsonFile(file); } catch { alert(t('import.error')); return; }
  const merge = window.confirm(`${t('import.mode')}\n\nOK = ${t('import.merge')} / ${t('import.cancel')} = ${t('import.replace')}`);
  let res;
  try {
    res = planImport(json, state.collection, {
      merge,
      servantIds: new Set(state.servants.map((s) => String(s.id))),
      ceIds: new Set(state.ces.map((c) => String(c.id))),
    });
  } catch { alert(t('import.error')); return; }
  ctx.save(res.collection);
  const msgs = res.warnings.map((w) => t(w));
  if (res.unknown) msgs.push(t('import.unknown', { n: res.unknown }));
  if (msgs.length) alert(msgs.join('\n'));
  renderView();
}

async function main() {
  restoreTheme(LS_THEME);
  state.collection = loadCollection();
  state.prefs = loadPrefs();
  $('#theme-toggle').addEventListener('click', () => { toggleTheme(LS_THEME); syncThemeButton($('#theme-toggle'), state.t); });
  $('#lang-toggle').addEventListener('click', () => setLang(state.lang === 'en' ? 'fr' : 'en'));
  for (const tab of document.querySelectorAll('.tab')) tab.addEventListener('click', () => setView(tab.dataset.view));
  window.addEventListener('hashchange', () => setView(hashView() || 'catalogue', { push: false }));
  $('#detail-close').addEventListener('click', () => ctx.closeDetail());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ctx.closeDetail(); });
  $('#export-btn').addEventListener('click', () => downloadJson(withUpdated(state.collection), 'ma-collection-fgo.json'));
  $('#export-fategc-btn').addEventListener('click', () => downloadJson(toFategc(state.collection), 'fategc-user-data.json'));
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onImport(file);
  });

  const [servants, ces, en, fr, cEn, cFr] = await Promise.all([
    loadJson('data/servants.json'), loadJson('data/ces.json'),
    loadJson('i18n/en.json'), loadJson('i18n/fr.json'),
    loadJson('../shared/i18n/en.json'), loadJson('../shared/i18n/fr.json'),
  ]);
  state.dicts = mergeDicts({ en: cEn || {}, fr: cFr || {} }, { en: en || {}, fr: fr || {} });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  if (!servants || !ces) $('#load-error').hidden = false;
  state.servants = servants?.servants || [];
  state.ces = ces?.ces || [];
  state.byId = new Map(state.servants.map((s) => [String(s.id), s]));
  state.ceById = new Map(state.ces.map((c) => [String(c.id), c]));
  state.meta = { generatedAt: servants?.generatedAt ?? null, servantsCount: state.servants.length, cesCount: state.ces.length };
  applyStaticI18n();
  setView(hashView() || readLs(LS_VIEW) || 'catalogue', { push: false });
}

main();
```

- [ ] **Step 6: Vérifier**

```bash
for f in fgo/app.js fgo/js/ui/dom.mjs fgo/js/ui/about.mjs; do node --check "$f" && echo "ok $f"; done
node --test 2>&1 | grep -E "^# (tests|pass|fail|skipped)"
```
Expected: 3 × `ok`, puis `# pass 250`, `# fail 0`, `# skipped 0` (le test inter-couches de `fgo/index.html` n'est plus ignoré et passe).

`node scripts/serve.mjs 8099` en arrière-plan, puis :
```bash
for p in /fgo/ /fgo/app.js /fgo/styles.css /fgo/js/ui/dom.mjs /fgo/js/ui/about.mjs /fgo/data/servants.json /fgo/i18n/fr.json /fgo/scripts/lib/normalize.mjs; do printf "%s " "$p"; curl -s -o /dev/null -w "%{http_code}\n" "localhost:8099$p"; done
```
Expected: 8 × `200`. Arrêter le serveur.

- [ ] **Step 7: Commit**

```bash
git add fgo/index.html fgo/styles.css fgo/app.js fgo/js/ui/dom.mjs fgo/js/ui/about.mjs
git commit -m "feat(fgo): coquille de l'appli (page, styles, routeur, export/import, À propos)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 7: Catalogue + fiche détail

**Files:**
- Create: `fgo/js/ui/filters.mjs`, `fgo/js/ui/cards.mjs`, `fgo/js/ui/catalogue.mjs`, `fgo/js/ui/detail.mjs`

**Interfaces:**
- Consumes: `ctx` et `dom.mjs` (Task 6) ; `catalog-view.mjs` (Task 2) ; `collection.mjs` (`FATEGC_FIELDS`, `addServant`, `removeServant`, `setServantField`, `setGoal`, `setWanted`, `setWantedPriority`, `setWantedNote`, `setCe`, `removeCe`).
- Produces: `filterBar(ctx, prefs, pool, { showStatus = true }, onChange(full: boolean)) → HTMLElement` ; `servantCard(servant, ctx) → HTMLElement` ; `ceCard(ce, ctx) → HTMLElement` ; vue `catalogue` ; `openDetail(id, ctx)`, `closeDetail(ctx)`.

- [ ] **Step 1: `fgo/js/ui/filters.mjs`**

```js
// fgo/js/ui/filters.mjs - barre recherche + facettes + statut + serveur + tri (servants).
import { h, selectEl } from './dom.mjs';
import { FACETS, SORTS, facetOptions, labelKey } from '../catalog-view.mjs';

// onChange(false) : relancer le filtrage ; onChange(true) : reconstruire toute la vue (réinitialisation).
export function filterBar(ctx, prefs, pool, { showStatus = true } = {}, onChange) {
  const { t } = ctx;
  const bar = h('section', { class: 'controls' });
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });
  bar.append(search);
  for (const f of FACETS) {
    const options = [
      { value: '', label: `${t(`facet.${f}`)} : ${t('filter.any')}` },
      ...facetOptions(pool, f).map((v) => ({ value: String(v), label: t(labelKey(f, v)) })),
    ];
    bar.append(selectEl(options, prefs.filters[f] ?? '', (v) => { prefs.filters[f] = v; onChange(false); }, { 'aria-label': t(`facet.${f}`) }));
  }
  if (showStatus) {
    bar.append(selectEl(['all', 'owned', 'missing', 'wanted'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => { prefs.status = v ?? 'all'; onChange(false); }, { 'aria-label': t('filter.status') }));
  }
  bar.append(
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => { prefs.naOnly = v !== 'all'; onChange(false); }, { 'aria-label': t('filter.server') }),
    selectEl(SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) })),
      prefs.sort, (v) => { prefs.sort = v ?? 'id-desc'; onChange(false); }, { 'aria-label': t('filter.sort') }),
    h('button', {
      type: 'button', class: 'reset', text: t('filter.reset'),
      onclick: () => {
        Object.assign(prefs, { query: '', filters: {}, naOnly: true, sort: 'id-desc' });
        if (showStatus) prefs.status = 'all';
        onChange(true);
      },
    }),
  );
  return bar;
}
```

- [ ] **Step 2: `fgo/js/ui/cards.mjs`**

```js
// fgo/js/ui/cards.mjs - carte servant (catalogue) et carte Craft Essence.
import { h, portrait, stars, numberInput } from './dom.mjs';
import { addServant, removeServant, setWanted, setCe, removeCe } from '../collection.mjs';

export function servantCard(s, ctx) {
  const { t } = ctx;
  const id = String(s.id);
  const own = ctx.state.collection.servants[id];
  const wanted = !!ctx.state.collection.wanted[id];
  const cls = t(`classGroup.${s.classGroup}`);
  const el = h('article', {
    class: `card np-${s.npCard ?? 'none'}${own ? ' is-owned' : ''}${wanted ? ' is-wanted' : ''}`,
    tabindex: 0, dataset: { id },
  });
  const refresh = () => el.replaceWith(servantCard(s, ctx));
  el.append(
    portrait(s.image, s.name, cls.slice(0, 3)),
    h('span', { class: 'name', text: s.name }),
    h('span', { class: 'meta', text: `${stars(s.rarity)} · ${cls}` }),
    h('div', { class: 'badges' },
      own ? h('span', { class: 'badge', text: `NP${own.npLevel}` }) : null,
      s.naAvailable ? null : h('span', { class: 'badge badge-jp', text: t('card.jpOnly') })),
    h('div', { class: 'card-actions' },
      h('button', {
        type: 'button', class: `want${wanted ? ' on' : ''}`, 'aria-pressed': String(wanted), title: t('card.want'), text: '★',
        onclick: (e) => { e.stopPropagation(); ctx.save(setWanted(ctx.state.collection, id, !wanted)); refresh(); },
      }),
      h('button', {
        type: 'button', class: 'own', title: own ? t('card.remove') : t('card.add'), text: own ? '✓' : '+',
        onclick: (e) => {
          e.stopPropagation();
          if (own && !window.confirm(t('chaldea.confirmRemove', { name: s.name }))) return;
          ctx.save(own ? removeServant(ctx.state.collection, id) : addServant(ctx.state.collection, id));
          refresh();
        },
      })),
  );
  el.addEventListener('click', () => ctx.openDetail(s.id));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) ctx.openDetail(s.id); });
  return el;
}

export function ceCard(c, ctx) {
  const { t } = ctx;
  const id = String(c.id);
  const own = ctx.state.collection.ces[id];
  const el = h('article', { class: `card ce${own ? ' is-owned' : ''}`, dataset: { id } });
  const refresh = () => el.replaceWith(ceCard(c, ctx));
  const actions = h('div', { class: 'card-actions' },
    h('button', {
      type: 'button', class: 'own', title: own ? t('card.remove') : t('card.add'), text: own ? '✓' : '+',
      onclick: () => { ctx.save(own ? removeCe(ctx.state.collection, id) : setCe(ctx.state.collection, id, {})); refresh(); },
    }));
  if (own) {
    actions.append(
      h('label', { class: 'mini' },
        h('input', { type: 'checkbox', checked: own.mlb, onchange: (e) => ctx.save(setCe(ctx.state.collection, id, { mlb: e.target.checked })) }),
        ` ${t('ces.mlb')}`),
      numberInput(own.copies, { min: 1, max: 99, step: 1, label: t('ces.copies') }, (v, input) => {
        const next = setCe(ctx.state.collection, id, { copies: v });
        ctx.save(next);
        input.value = next.ces[id].copies;
      }),
    );
  }
  el.append(
    portrait(c.image, c.name, `${c.rarity}★`),
    h('span', { class: 'name', text: c.name }),
    h('span', { class: 'meta', text: `${stars(c.rarity)}${c.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }),
    actions,
  );
  return el;
}
```

- [ ] **Step 3: `fgo/js/ui/catalogue.mjs`**

```js
// fgo/js/ui/catalogue.mjs - onglet Catalogue.
import { h, pagedGrid } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { servantCard } from './cards.mjs';
import { filterServants, sortServants } from '../catalog-view.mjs';

export function render(root, ctx) {
  const prefs = ctx.state.prefs.catalogue;
  const results = h('div');
  const draw = () => {
    const col = ctx.state.collection;
    const list = sortServants(filterServants(ctx.state.servants, {
      ...prefs, owned: new Set(Object.keys(col.servants)), wanted: new Set(Object.keys(col.wanted)),
    }), prefs.sort);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('grid.empty') })); return; }
    pagedGrid(results, list, (s) => servantCard(s, ctx), ctx.t('grid.more'));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, ctx.state.servants, {}, onChange), results);
  draw();
}
```

- [ ] **Step 4: `fgo/js/ui/detail.mjs`**

```js
// fgo/js/ui/detail.mjs - fiche détail d'un servant : infos catalogue + édition complète.
import { h, portrait, selectEl, fieldInput, stars } from './dom.mjs';
import {
  FATEGC_FIELDS, addServant, removeServant, setServantField, setGoal,
  setWanted, setWantedPriority, setWantedNote,
} from '../collection.mjs';
import { costumeOptions } from '../catalog-view.mjs';

let currentId = null;

export function openDetail(id, ctx) {
  currentId = String(id);
  draw(ctx);
  document.getElementById('detail').hidden = false;
}

export function closeDetail(ctx) {
  document.getElementById('detail').hidden = true;
  currentId = null;
  ctx.rerender(); // la vue reflète les modifications faites dans la fiche
}

function textInput(type, value, onChange, attrs = {}) {
  const i = h('input', { type, value: value ?? '', ...attrs });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

function draw(ctx) {
  const { t } = ctx;
  const body = document.getElementById('detail-body');
  const s = ctx.state.byId.get(currentId);
  if (!s) { body.replaceChildren(); return; }
  const id = currentId;
  const col = () => ctx.state.collection;
  const own = col().servants[id];
  const want = col().wanted[id];
  const redraw = (next) => { ctx.save(next); draw(ctx); };
  // Champs numériques : on enregistre sans redessiner (garde le focus) et on affiche la valeur bornée.
  const setField = (f) => (v, input) => {
    const next = setServantField(col(), id, f, v);
    ctx.save(next);
    input.value = next.servants[id][f];
  };
  const setGoalField = (f) => (v, input) => {
    const next = setGoal(col(), id, { ...col().servants[id].goal, [f]: v });
    ctx.save(next);
    input.value = next.servants[id].goal[f];
  };
  const deckLabel = (c) => (c ? t(`npCard.${c}`) : '?');

  const parts = [
    h('h2', { text: s.name }),
    h('p', { class: 'sub', text: `#${s.id}${s.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }),
    portrait(s.imageFull || s.image, s.name, s.name.slice(0, 2), 'big'),
    h('dl', { class: 'info' },
      h('dt', { text: t('detail.class') }), h('dd', { text: `${t(`classGroup.${s.classGroup}`)} · ${stars(s.rarity)}` }),
      h('dt', { text: t('detail.attribute') }), h('dd', { text: t(`attribute.${s.attribute}`) }),
      h('dt', { text: t('detail.alignments') }), h('dd', { text: s.alignments.map((a) => t(`alignment.${a}`)).join(' · ') || '—' }),
      h('dt', { text: t('detail.np') }), h('dd', {
        text: s.npCard ? [t(`npCard.${s.npCard}`), s.npTarget ? t(`npTarget.${s.npTarget}`) : null].filter(Boolean).join(' · ') : '—',
      }),
      h('dt', { text: t('detail.deck') }), h('dd', {}, s.deck.map((c) => h('span', { class: `chip np-${c ?? 'none'}`, text: deckLabel(c).slice(0, 1) }))),
      h('dt', { text: t('detail.illustrator') }), h('dd', { text: s.illustrator || '—' }),
      h('dt', { text: t('detail.voice') }), h('dd', { text: s.voice || '—' })),
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: !!own,
        onchange: (e) => {
          if (!e.target.checked && !window.confirm(t('chaldea.confirmRemove', { name: s.name }))) { e.target.checked = true; return; }
          redraw(e.target.checked ? addServant(col(), id) : removeServant(col(), id));
        },
      }),
      h('span', { text: t('detail.owned') })),
  ];

  if (own) {
    const group = (fields, labelOf = (f) => t(`field.${f}`)) => h('div', { class: 'fields' },
      fields.map((f) => fieldInput(f, own[f], labelOf(f), setField(f))));
    const options = costumeOptions(s);
    const validIds = new Set(options.map((o) => o.id));
    parts.push(
      group(['npLevel', 'level', 'ascension', 'grails', 'bond', 'hpFou', 'atkFou']),
      h('label', { class: 'field' }, h('span', { text: t('detail.date') }),
        textInput('date', own.date, (v) => ctx.save(setServantField(col(), id, 'date', v || null)))),
      h('h3', { text: t('detail.skills') }),
      group(['skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5']),
      h('h3', { text: t('detail.cards') }),
      group(['card1', 'card2', 'card3', 'card4', 'card5'], (f) => `${t(`field.${f}`)} · ${deckLabel(s.deck[Number(f.slice(4)) - 1])}`),
    );
    if (options.length) {
      parts.push(h('h3', { text: t('detail.costumes') }), h('div', { class: 'costumes' }, options.map((o) => h('label', {},
        h('input', {
          type: 'checkbox', checked: own.costumes.includes(o.id),
          onchange: (e) => {
            const ids = new Set(col().servants[id].costumes);
            if (e.target.checked) ids.add(o.id); else ids.delete(o.id);
            ctx.save(setServantField(col(), id, 'costumes', [...ids].filter((c) => validIds.has(c))));
          },
        }),
        ` ${o.label}`))));
    }
    parts.push(h('h3', { text: t('detail.goal') }));
    if (own.goal) {
      parts.push(
        h('div', { class: 'fields' }, FATEGC_FIELDS.map((f) => fieldInput(f, own.goal[f], t(`field.${f}`), setGoalField(f)))),
        h('button', { type: 'button', class: 'lang', text: t('detail.goalClear'), onclick: () => redraw(setGoal(col(), id, null)) }),
      );
    } else {
      // R4 : l'objectif part de l'état actuel du servant.
      parts.push(h('button', {
        type: 'button', class: 'lang', text: t('detail.goalSet'),
        onclick: () => redraw(setGoal(col(), id, Object.fromEntries(FATEGC_FIELDS.map((f) => [f, own[f]])))),
      }));
    }
  }

  parts.push(
    h('h3', { text: t('detail.wishlist') }),
    h('label', { class: 'toggle' },
      h('input', { type: 'checkbox', checked: !!want, onchange: (e) => redraw(setWanted(col(), id, e.target.checked)) }),
      h('span', { text: t('card.want') })),
  );
  if (want) {
    parts.push(
      h('label', { class: 'field' }, h('span', { text: t('detail.priority') }),
        selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), want.priority,
          (v) => ctx.save(setWantedPriority(col(), id, v)))),
      h('label', { class: 'field wide' }, h('span', { text: t('detail.note') }),
        textInput('text', want.note, (v) => ctx.save(setWantedNote(col(), id, v)))),
    );
  }
  body.replaceChildren(...parts);
}
```

- [ ] **Step 5: Vérifier**

```bash
for f in fgo/js/ui/filters.mjs fgo/js/ui/cards.mjs fgo/js/ui/catalogue.mjs fgo/js/ui/detail.mjs; do node --check "$f" && echo "ok $f"; done
node --test 2>&1 | grep -E "^# (tests|pass|fail)"
```
Expected: 4 × `ok`, `# pass 250`, `# fail 0` (le scan i18n couvre maintenant ces fichiers).

`node scripts/serve.mjs 8099` en arrière-plan ; `curl` → `200` pour `/fgo/js/ui/filters.mjs`, `/fgo/js/ui/cards.mjs`, `/fgo/js/ui/catalogue.mjs`, `/fgo/js/ui/detail.mjs` ; arrêter.

- [ ] **Step 6: Commit**

```bash
git add fgo/js/ui/filters.mjs fgo/js/ui/cards.mjs fgo/js/ui/catalogue.mjs fgo/js/ui/detail.mjs
git commit -m "feat(fgo): onglet Catalogue + fiche détail (édition, objectif, costumes, wishlist)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 8: Ma Chaldéa + Wishlist

**Files:**
- Create: `fgo/js/ui/chaldea.mjs`, `fgo/js/ui/wishlist.mjs`

**Interfaces:**
- Consumes: `ctx`, `dom.mjs` (Task 6) ; `filterBar` (Task 7) ; `filterServants`, `sortServants` (Task 2) ; `setServantField`, `removeServant`, `setWanted`, `setWantedPriority`, `setWantedNote` (`collection.mjs`).
- Produces: vues `chaldea` et `wishlist`.

- [ ] **Step 1: `fgo/js/ui/chaldea.mjs`**

```js
// fgo/js/ui/chaldea.mjs - onglet Ma Chaldéa : servants possédés, édition rapide en ligne.
import { h, portrait, numberInput, boundsOf } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { filterServants, sortServants } from '../catalog-view.mjs';
import { setServantField, removeServant } from '../collection.mjs';

const INLINE = ['npLevel', 'ascension', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'bond'];

function row(s, ctx) {
  const { t } = ctx;
  const id = String(s.id);
  const unit = ctx.state.collection.servants[id];
  return h('div', { class: 'row' },
    h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('span', { text: s.name })),
    h('div', { class: 'fields compact' }, INLINE.map((f) => {
      const [min, max, step] = boundsOf(f);
      return h('label', { class: 'field' }, h('span', { text: t(`short.${f}`) }),
        numberInput(unit[f], { min, max, step, label: t(`field.${f}`) }, (v, input) => {
          const next = setServantField(ctx.state.collection, id, f, v);
          ctx.save(next);
          input.value = next.servants[id][f];
        }));
    })),
    h('button', {
      type: 'button', class: 'lang danger', text: t('chaldea.remove'),
      onclick: () => {
        if (!window.confirm(t('chaldea.confirmRemove', { name: s.name }))) return;
        ctx.save(removeServant(ctx.state.collection, id));
        ctx.rerender();
      },
    }));
}

export function render(root, ctx) {
  const prefs = ctx.state.prefs.chaldea;
  const results = h('div', { class: 'rows' });
  const draw = () => {
    const owned = new Set(Object.keys(ctx.state.collection.servants));
    const list = sortServants(filterServants(ctx.state.servants, { ...prefs, status: 'owned', owned }), prefs.sort);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('chaldea.empty') })); return; }
    results.append(...list.map((s) => row(s, ctx)));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, ctx.state.servants, { showStatus: false }, onChange), results);
  draw();
}
```

- [ ] **Step 2: `fgo/js/ui/wishlist.mjs`**

```js
// fgo/js/ui/wishlist.mjs - onglet Wishlist : triée par priorité puis du plus récent au plus ancien.
import { h, portrait, selectEl } from './dom.mjs';
import { setWanted, setWantedPriority, setWantedNote } from '../collection.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  const col = state.collection;
  root.append(h('section', { class: 'controls' }, h('label', { class: 'toggle' },
    h('input', {
      type: 'checkbox', checked: prefs.missingOnly,
      onchange: (e) => { prefs.missingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
    }),
    h('span', { text: t('wishlist.missingOnly') }))));

  const items = Object.entries(col.wanted)
    .map(([id, w]) => ({ id, w, s: state.byId.get(id), owned: !!col.servants[id] }))
    .filter((x) => x.s && !(prefs.missingOnly && x.owned))
    .sort((a, b) => (a.w.priority === b.w.priority ? b.s.id - a.s.id : (a.w.priority === 'high' ? -1 : 1)));
  if (!items.length) { root.append(h('p', { class: 'empty', text: t('wishlist.empty') })); return; }

  root.append(h('div', { class: 'rows' }, items.map(({ id, w, s, owned }) => {
    const note = h('input', { type: 'text', class: 'note', value: w.note, placeholder: t('detail.note') });
    note.addEventListener('change', () => ctx.save(setWantedNote(ctx.state.collection, id, note.value)));
    return h('div', { class: 'row' },
      h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
        portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('span', { text: s.name })),
      h('span', { class: `badge${owned ? ' ok' : ''}`, text: owned ? t('wishlist.owned') : t('wishlist.missing') }),
      selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), w.priority,
        (v) => { ctx.save(setWantedPriority(ctx.state.collection, id, v)); ctx.rerender(); }, { 'aria-label': t('detail.priority') }),
      note,
      h('button', {
        type: 'button', class: 'lang danger', text: t('wishlist.remove'),
        onclick: () => { ctx.save(setWanted(ctx.state.collection, id, false)); ctx.rerender(); },
      }));
  })));
}
```

- [ ] **Step 3: Vérifier**

```bash
for f in fgo/js/ui/chaldea.mjs fgo/js/ui/wishlist.mjs; do node --check "$f" && echo "ok $f"; done
node --test 2>&1 | grep -E "^# (tests|pass|fail)"
```
Expected: 2 × `ok`, `# pass 250`, `# fail 0`. `curl` → `200` sur les deux fichiers (serveur 8099, puis l'arrêter).

- [ ] **Step 4: Commit**

```bash
git add fgo/js/ui/chaldea.mjs fgo/js/ui/wishlist.mjs
git commit -m "feat(fgo): onglets Ma Chaldéa (édition en ligne) et Wishlist

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 9: Craft Essences + Stats

**Files:**
- Create: `fgo/js/ui/ces.mjs`, `fgo/js/ui/stats-view.mjs`

**Interfaces:**
- Consumes: `ctx`, `dom.mjs` ; `ceCard` (Task 7) ; `filterCes`, `CE_TYPES`, `ORDERS`, `labelKey` (Task 2) ; `counters`, `COUNTERS`, `completion`, `timeline`, `wishlistSummary`, `ceSummary` (Task 3) ; `barBlock` (`shared/stats-bars.mjs`).
- Produces: vues `ces` et `stats`.

- [ ] **Step 1: `fgo/js/ui/ces.mjs`**

```js
// fgo/js/ui/ces.mjs - onglet Craft Essences.
import { h, selectEl, pagedGrid } from './dom.mjs';
import { ceCard } from './cards.mjs';
import { filterCes, CE_TYPES } from '../catalog-view.mjs';

export function render(root, ctx) {
  const { t } = ctx;
  const prefs = ctx.state.prefs.ces;
  const results = h('div');
  const draw = () => {
    const owned = new Set(Object.keys(ctx.state.collection.ces));
    const list = filterCes(ctx.state.ces, { ...prefs, owned }).sort((a, b) => b.id - a.id);
    results.replaceChildren(h('p', { class: 'grid-count', text: t('ces.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: t('grid.empty') })); return; }
    pagedGrid(results, list, (c) => ceCard(c, ctx), t('grid.more'));
  };
  const update = (key) => (v) => { prefs[key] = v; ctx.savePrefs(); draw(); };
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholderCe'), value: prefs.query });
  search.addEventListener('input', () => update('query')(search.value));
  root.append(h('section', { class: 'controls' },
    search,
    selectEl([{ value: '', label: `${t('facet.rarity')} : ${t('filter.any')}` },
      ...[5, 4, 3, 2, 1].map((r) => ({ value: String(r), label: t(`rarity.${r}`) }))],
    prefs.rarity ?? '', update('rarity'), { 'aria-label': t('facet.rarity') }),
    selectEl([{ value: '', label: `${t('facet.ceType')} : ${t('filter.any')}` },
      ...CE_TYPES.map((c) => ({ value: c, label: t(`ceType.${c}`) }))],
    prefs.ceType ?? '', update('ceType'), { 'aria-label': t('facet.ceType') }),
    selectEl(['all', 'owned', 'missing'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => update('status')(v ?? 'all'), { 'aria-label': t('filter.status') }),
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => update('naOnly')(v !== 'all'), { 'aria-label': t('filter.server') })),
  results);
  draw();
}
```

- [ ] **Step 2: `fgo/js/ui/stats-view.mjs`**

```js
// fgo/js/ui/stats-view.mjs - onglet Stats (respecte le filtre serveur du catalogue).
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { ORDERS, labelKey } from '../catalog-view.mjs';
import { COUNTERS, counters, completion, timeline, wishlistSummary, ceSummary } from '../stats.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const col = state.collection;
  const pool = state.prefs.catalogue.naOnly ? state.servants.filter((s) => s.naAvailable) : state.servants;
  const owned = new Set(Object.keys(col.servants));
  const ownedInPool = pool.filter((s) => owned.has(String(s.id))).length;
  const pct = pool.length ? Math.round((ownedInPool * 100) / pool.length) : 0;
  const gauge = (titleKey, facet) => barBlock(t(titleKey), completion(pool, owned, facet, ORDERS[facet])
    .map((r) => ({ label: t(labelKey(facet, r.value)), owned: r.owned, total: r.total })));
  const c = counters(col, state.byId);
  const tl = timeline(col);
  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: ownedInPool, total: pool.length, pct }) }),
    gauge('stats.byClass', 'classGroup'),
    gauge('stats.byRarity', 'rarity'),
    gauge('stats.byAttribute', 'attribute'),
    gauge('stats.byNpCard', 'npCard'),
    barBlock(t('stats.counters'), COUNTERS.map((k) => ({ label: t(`stats.${k}`), count: c[k] }))),
  );
  if (tl.length) root.append(barBlock(t('stats.timeline'), tl.map((r) => ({ label: r.month, count: r.count }))));
  root.append(
    h('p', { class: 'stats-line', text: t('stats.wishlistLine', wishlistSummary(col, owned)) }),
    h('p', { class: 'stats-line', text: t('stats.cesLine', ceSummary(col, state.ces)) }),
  );
}
```

- [ ] **Step 3: Vérifier**

```bash
for f in fgo/js/ui/ces.mjs fgo/js/ui/stats-view.mjs; do node --check "$f" && echo "ok $f"; done
node --test 2>&1 | grep -E "^# (tests|pass|fail)"
```
Expected: 2 × `ok`, `# pass 250`, `# fail 0`. `curl` → `200` sur les deux fichiers (serveur 8099, puis l'arrêter).

- [ ] **Step 4: Commit**

```bash
git add fgo/js/ui/ces.mjs fgo/js/ui/stats-view.mjs
git commit -m "feat(fgo): onglets Craft Essences et Stats

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 10: Activer FGO dans le hub + README

**Files:**
- Modify: `shared/hub-counts.mjs`, `shared/hub-counts.test.mjs`, `README.md`

**Interfaces:**
- Produces: tuile FGO cliquable dans le hub (`ready: true`), compteur lu dans `fgo-collection-v1` → clés de `servants`.

- [ ] **Step 1: Test (échec attendu)**

Dans `shared/hub-counts.test.mjs`, remplacer dans le premier test le titre par `'GAMES : FEH et FGO prêts'` et l'attente FGO par :
```js
  assert.deepEqual(fgo, { id: 'fgo', path: 'fgo/', lsKey: 'fgo-collection-v1', field: 'servants', ready: true });
```
Run: `node --test shared/hub-counts.test.mjs` → FAIL (`ready: false`).

- [ ] **Step 2: Implémenter**

Dans `shared/hub-counts.mjs`, passer l'entrée `fgo` à `ready: true`.

Run: `node --test shared/hub-counts.test.mjs` → PASS.

- [ ] **Step 3: README**

Dans `README.md`, remplacer la ligne FGO du tableau par :
```markdown
| Fate/Grand Order | `fgo/` | Atlas Academy, MAJ hebdo (`update-fgo.yml`) ; export/import compatible fategc.com |
```
et ajouter à la fin :
```markdown
## FGO

    node --max-old-space-size=4096 fgo/scripts/fetch-fgo.mjs   # régénère fgo/data/servants.json + ces.json

Ouvrir `http://localhost:8080/fgo/` après `node scripts/serve.mjs 8080`.
```

- [ ] **Step 4: Suite + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 250`, `# fail 0`.

```bash
git add shared/hub-counts.mjs shared/hub-counts.test.mjs README.md
git commit -m "feat(hub): FGO disponible dans le hub

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

- [ ] **Step 5: Vérification navigateur (Thomas)**

`node scripts/serve.mjs 8080` → `http://localhost:8080/` puis la tuile FGO :
1. Catalogue : portraits, filtres (classe, rareté…, serveur NA par défaut), recherche, tri, « Voir plus » ; ★ et + sur une carte.
2. Fiche détail (clic sur une carte) : toutes les valeurs éditables, costumes, objectif, wishlist ; Échap / Fermer.
3. Ma Chaldéa : édition en ligne, retrait (confirmation).
4. Stats, Wishlist, Craft Essences (+, MLB, exemplaires), À propos.
5. Exporter → `ma-collection-fgo.json` ; Exporter pour fategc → `fategc-user-data.json` à importer sur fategc.com ; Importer ton vrai export fategc (fusion puis remplacement).
6. EN/FR, thème clair/sombre, « ← Jeux », compteur FGO dans le hub.
