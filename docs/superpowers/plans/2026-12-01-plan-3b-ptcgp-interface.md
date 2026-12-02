# Plan 3b — Pokémon TCG Pocket : interface (`ptcgp/`) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer l'appli TCG Pocket sous `/ptcgp/`. Elle comprend :
- les onglets Catalogue (avec compteur − n + sur chaque carte), Extensions (complétion et booster le plus rentable), Stats, Wishlist et À propos ;
- une fiche détail ;
- l'export/import natif et l'import depuis le Google Sheet ;
- la tuile du jeu dans le hub.

**Architecture:** On reprend telle quelle la coquille FGO, déjà relue et corrigée : `app.js` (état, routeur par hash, vues chargées par `import()`), helpers `dom.mjs` et styles. On y branche les modules purs du Plan 3a. Une seule logique nouvelle, pure et testée : `ptcgp/js/io.mjs`, pour l'import natif et la fusion d'un import du tableur. Les vues DOM sont vérifiées par `node --check`, par le scan i18n et dans le navigateur par Thomas.

**Tech Stack:** HTML/CSS/JS vanilla, `node:test`, `shared/`, modules du Plan 3a.

Spec : `docs/superpowers/specs/2026-12-01-ptcgp-design.md` §4–§6.

## Global Constraints

- **Aucune dépendance npm, aucun build, jamais d'`innerHTML`.** Chemins relatifs (`../shared/…` depuis `ptcgp/`, `../../../shared/…` depuis `ptcgp/js/ui/`).
- Clés `localStorage` : `ptcgp-collection-v1` (+ `.bak`), `ptcgp-lang`, `ptcgp-theme`, `ptcgp-view`, `ptcgp-prefs`. Export : `ma-collection-ptcgp.json`.
- Toute chaîne visible passe par `t(key)` ; clés en EN **et** FR (`ptcgp/i18n/*` ou `shared/i18n/*`). Le test i18n de la Task 2 scanne `ptcgp/app.js` et `ptcgp/js/ui/*.mjs`.
- Modules du Plan 3a (signatures dans leurs fichiers) :
  - `collection.mjs` : `emptyCollection`, `migratePtcgpCollection`, `setCount`, `addCopy`, `removeCopy`, `setWanted`, `setWantedPriority`, `setWantedNote`, `ownedIds` ;
  - `catalog-view.mjs` : `CHIP_FACETS`, `ELEMENT_ORDER`, `TYPE_ORDER`, `SORTS`, `DEFAULT_DIR`, `raritySymbol`, `selectedValues`, `toggleValue`, `parseSort`, `facetOptions`, `filterCards`, `sortCards` ;
  - `boosters.mjs` : `boosterStats`, `setCompletion` ;
  - `stats.mjs` : `completion`, `copiesSummary`, `wishlistSummary` ;
  - `sheet-import.mjs` : `importSheet` ;
  - `images.mjs` : `cardImage` ;
  - `../scripts/lib/normalize.mjs` : `RARITY_ORDER`.
- Tests : `node --test` à la racine. Baseline : **302 pass**. Ne doit jamais baisser. Passer les fichiers explicitement à `node --test`.
- Commits `type(ptcgp|hub): …` en français + `Co-Authored-By: <modèle> <noreply@anthropic.com>`. Branche `feat/ptcgp`. Pas de push.

---

### Task 1: `ptcgp/js/io.mjs` (import natif + fusion du tableur)

**Files:** Create `ptcgp/js/io.mjs`, `ptcgp/js/io.test.mjs`

**Interfaces:**
- Produces :
  - `isNative(json) → boolean` : objet non tableau ayant `cards` ou `wanted`.
  - `planImport(json, current, { merge = false, cardIds: Set<string> }) → { collection, unknown }`. Lève `Error('import.error')` si le format n'est pas natif. En fusion, chaque section du fichier l'emporte par id.
  - `applySheetImport(current, cards, merge) → collection`. En remplacement, `cards` remplace `cards` et la wishlist est gardée. En fusion, les ids présents dans `cards` l'emportent.

- [ ] **Step 1: Tests (échec attendu)** — `ptcgp/js/io.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNative, planImport, applySheetImport } from './io.mjs';
import { emptyCollection, addCopy, setWanted } from './collection.mjs';

const base = setWanted(addCopy(addCopy(emptyCollection(), 'A1-001'), 'A1-002'), 'A1-284', true);

test('isNative', () => {
  assert.equal(isNative({ cards: {} }), true);
  assert.equal(isNative({ wanted: {} }), true);
  assert.equal(isNative({}), false);
  assert.equal(isNative([]), false);
  assert.equal(isNative(null), false);
});
test('planImport : remplacer, fusionner, ids inconnus, erreur', () => {
  const file = { cards: { 'A1-002': 3, 'ZZ-001': 1 }, wanted: {} };
  const rep = planImport(file, base, { cardIds: new Set(['A1-001', 'A1-002']) });
  assert.deepEqual(rep.collection.cards, { 'A1-002': 3, 'ZZ-001': 1 });
  assert.equal(rep.unknown, 1);
  const mer = planImport(file, base, { merge: true, cardIds: new Set(['A1-001', 'A1-002']) });
  assert.deepEqual(mer.collection.cards, { 'A1-001': 1, 'A1-002': 3, 'ZZ-001': 1 });
  assert.ok(mer.collection.wanted['A1-284']);
  assert.throws(() => planImport({ foo: 1 }, base), /import\.error/);
});
test('applySheetImport : remplacer garde la wishlist, fusionner garde le reste', () => {
  const rep = applySheetImport(base, { 'A1-003': 2 }, false);
  assert.deepEqual(rep.cards, { 'A1-003': 2 });
  assert.ok(rep.wanted['A1-284']);
  const mer = applySheetImport(base, { 'A1-002': 5 }, true);
  assert.deepEqual(mer.cards, { 'A1-001': 1, 'A1-002': 5 });
});
```
- [ ] **Step 2:** `node --test ptcgp/js/io.test.mjs` → FAIL.
- [ ] **Step 3: Implémenter** — `ptcgp/js/io.mjs` :
```js
// ptcgp/js/io.mjs - import d'un fichier natif et application d'un import du Google Sheet. Pur.
import { mergeSections, unknownIds } from '../../shared/collection-io.mjs';
import { migratePtcgpCollection } from './collection.mjs';

export const isNative = (json) => !!json && typeof json === 'object' && !Array.isArray(json) && ('cards' in json || 'wanted' in json);

export function planImport(json, current, { merge = false, cardIds = new Set() } = {}) {
  if (!isNative(json)) throw new Error('import.error');
  const cur = migratePtcgpCollection(current);
  const inc = migratePtcgpCollection(json);
  const collection = migratePtcgpCollection(merge ? mergeSections(cur, inc, ['cards', 'wanted']) : inc);
  return { collection, unknown: unknownIds(collection, ['cards', 'wanted'], cardIds).size };
}

export function applySheetImport(current, cards, merge) {
  const cur = migratePtcgpCollection(current);
  return migratePtcgpCollection({ ...cur, cards: merge ? { ...cur.cards, ...cards } : { ...cards } });
}
```
- [ ] **Step 4:** → PASS (3 tests). **Step 5:** `node --test` → `# pass 305`. Commit :
```bash
git add ptcgp/js/io.mjs ptcgp/js/io.test.mjs
git commit -m "feat(ptcgp): import natif et application de l'import du tableur

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 2: Textes `ptcgp/i18n/*` + test

**Files:** Create `ptcgp/i18n/en.json`, `ptcgp/i18n/fr.json`, `ptcgp/i18n/i18n-keys.test.mjs`

**Interfaces:** produit toutes les clés utilisées par les Tasks 3–5 ; le test vérifie la parité EN/FR, les clés dynamiques (`element.*`, `type.*`, `stage.*`, `rarity.*`, `facet.*`, `sort.*`, `nav.*`, `status.*`, `sheet.*`) et scanne le code.

- [ ] **Step 1: Test (échec attendu)** — `ptcgp/i18n/i18n-keys.test.mjs` :
```js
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
    ...['catalogue', 'sets', 'stats', 'wishlist', 'about'].map((v) => `nav.${v}`),
    'status.all', 'status.owned', 'status.missing', 'status.wanted',
    'sheet.badUrl', 'sheet.private', 'sheet.network', 'priority.high', 'priority.normal',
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
```
- [ ] **Step 2:** `node --test ptcgp/i18n/i18n-keys.test.mjs` → FAIL (`en.json` introuvable).
- [ ] **Step 3: Dictionnaires** — créer `ptcgp/i18n/en.json` et `ptcgp/i18n/fr.json` avec **exactement** ces clés (EN | FR) :

| clé | EN | FR |
|---|---|---|
| app.title | PTCGP Companion | PTCGP Companion |
| app.tagline | Pokémon TCG Pocket collection tracker | Suivi de collection Pokémon TCG Pocket |
| nav.catalogue | Cards | Cartes |
| nav.sets | Expansions | Extensions |
| nav.stats | Stats | Stats |
| nav.wishlist | Wishlist | Wishlist |
| nav.about | About | À propos |
| action.importSheet | Import my Google Sheet | Importer mon Google Sheet |
| sheet.prompt | Paste the link of your « PTCGP Tracking » Google Sheet (shared with « anyone with the link »): | Colle le lien de ton Google Sheet « PTCGP Tracking » (partagé « toute personne disposant du lien ») : |
| sheet.badUrl | That is not a Google Sheets link. | Ce n'est pas un lien Google Sheets. |
| sheet.private | The sheet is not shared: set « anyone with the link can view » and try again. | Le tableur n'est pas partagé : choisis « toute personne disposant du lien peut consulter » puis réessaie. |
| sheet.network | Could not reach Google Sheets. Check your connection. | Impossible de joindre Google Sheets. Vérifie ta connexion. |
| sheet.reading | Reading your sheet… | Lecture du tableur… |
| sheet.done | Imported {cards} cards ({read} rows read). | {cards} cartes importées ({read} lignes lues). |
| sheet.missingTabs | Tabs not found: {tabs}. | Onglets introuvables : {tabs}. |
| error.catalog | Could not load the card catalogue. Check your connection and reload the page. | Impossible de charger le catalogue de cartes. Vérifie ta connexion puis recharge la page. |
| search.placeholder | Search a card, a number (A1-001)… | Rechercher une carte, un n° (A1-001)… |
| filter.title | Filters | Filtres |
| filter.status | Status | Statut |
| filter.sort | Sort | Tri |
| filter.reset | Reset filters | Réinitialiser les filtres |
| facet.set | Expansion | Extension |
| facet.pack | Booster | Booster |
| facet.rarity | Rarity | Rareté |
| facet.element | Type | Type |
| facet.type | Category | Catégorie |
| sort.id | No. | N° |
| sort.name | Name | Nom |
| sort.rarity | Rarity | Rareté |
| element.grass | Grass | Plante |
| element.fire | Fire | Feu |
| element.water | Water | Eau |
| element.lightning | Lightning | Électrique |
| element.psychic | Psychic | Psy |
| element.fighting | Fighting | Combat |
| element.darkness | Darkness | Obscurité |
| element.metal | Metal | Métal |
| element.dragon | Dragon | Dragon |
| element.colorless | Colorless | Incolore |
| type.pokemon | Pokémon | Pokémon |
| type.supporter | Supporter | Supporter |
| type.item | Item | Objet |
| type.tool | Tool | Outil |
| type.stadium | Stadium | Stade |
| type.Fossil | Fossil | Fossile |
| stage.basic | Basic | De base |
| stage.stage1 | Stage 1 | Niveau 1 |
| stage.stage2 | Stage 2 | Niveau 2 |
| rarity.C | ◆ Common | ◆ Commune |
| rarity.U | ◆◆ Uncommon | ◆◆ Peu commune |
| rarity.R | ◆◆◆ Rare | ◆◆◆ Rare |
| rarity.RR | ◆◆◆◆ Double rare | ◆◆◆◆ Double rare |
| rarity.AR | ★ Art rare | ★ Illustration rare |
| rarity.SR | ★★ Super rare | ★★ Ultra rare |
| rarity.SAR | ★★ Special art rare | ★★ Illustration spéciale rare |
| rarity.IM | ★★★ Immersive | ★★★ Immersive |
| rarity.UR | ♛ Crown rare | ♛ Couronne |
| rarity.S | ✦ Shiny | ✦ Chromatique |
| rarity.SSR | ✦✦ Shiny super rare | ✦✦ Chromatique super rare |
| rarity.AN | ✧ Anomaly | ✧ Anomalie |
| grid.count | {n} cards | {n} cartes |
| grid.more | Show more | Voir plus |
| grid.empty | Nothing matches these filters. | Aucun résultat pour ces filtres. |
| card.add | Add a copy | Ajouter un exemplaire |
| card.remove | Remove a copy | Retirer un exemplaire |
| card.want | Wishlist | Wishlist |
| detail.close | Close | Fermer |
| detail.number | No. | N° |
| detail.set | Expansion | Extension |
| detail.rarity | Rarity | Rareté |
| detail.packs | Boosters | Boosters |
| detail.noPack | Not in boosters (promo, mission…) | Hors booster (promo, mission…) |
| detail.element | Type | Type |
| detail.category | Category | Catégorie |
| detail.health | HP | PV |
| detail.copies | Copies | Exemplaires |
| detail.wishlist | Wishlist | Wishlist |
| detail.priority | Priority | Priorité |
| detail.note | Note | Note |
| priority.high | High | Haute |
| priority.normal | Normal | Normale |
| sets.completion | {owned} / {total} cards ({pct} %) | {owned} / {total} cartes ({pct} %) |
| sets.boosters | Best booster to open | Booster le plus rentable |
| sets.expected | ≈ {n} new cards per booster | ≈ {n} nouvelles cartes par booster |
| sets.chance | {pct} % chance of at least one | {pct} % de chances d'en avoir au moins une |
| sets.missing | {n} missing | {n} manquantes |
| sets.noRates | Pull rates unknown for this expansion. | Taux de tirage inconnus pour cette extension. |
| sets.complete | Complete! | Complète ! |
| stats.total | {owned} / {total} cards ({pct} %) | {owned} / {total} cartes ({pct} %) |
| stats.bySet | By expansion | Par extension |
| stats.byRarity | By rarity | Par rareté |
| stats.byElement | By type | Par type |
| stats.byType | By category | Par catégorie |
| stats.copiesLine | {copies} copies in total, {duplicates} duplicates. | {copies} exemplaires au total, dont {duplicates} en double. |
| stats.wishlistLine | Wishlist: {wanted} wanted, {missing} still missing ({high} high priority). | Wishlist : {wanted} voulues, dont {missing} encore manquantes ({high} en priorité haute). |
| wishlist.empty | Your wishlist is empty: use ★ on a card. | Ta wishlist est vide : utilise ★ sur une carte. |
| wishlist.missingOnly | Missing only | Manquantes seulement |
| wishlist.owned | Owned | Possédée |
| wishlist.missing | Missing | Manquante |
| wishlist.remove | Remove | Retirer |
| about.source | Data source | Source des données |
| about.sourceBody | {cards} cards in {sets} expansions (generated {date}), from flibustier/pokemon-tcg-pocket-database (MIT). Images: TCGdex, or Limitless TCG when TCGdex does not have them. | {cards} cartes dans {sets} extensions (généré le {date}), issues de flibustier/pokemon-tcg-pocket-database (MIT). Images : TCGdex, ou Limitless TCG quand TCGdex ne les a pas. |
| about.sheet | Google Sheet import | Import du Google Sheet |
| about.sheetBody | « Import my Google Sheet » reads your « PTCGP Tracking » sheet once (each expansion tab, the owned box and the copies column). After that, track your collection here. | « Importer mon Google Sheet » lit une fois ton tableur « PTCGP Tracking » (chaque onglet d'extension, la case possédée et la colonne d'exemplaires). Ensuite, suis ta collection ici. |
| about.privacy | Privacy | Vie privée |
| about.privacyBody | Your collection stays in this browser (localStorage). Nothing is sent anywhere; use Export to back it up. | Ta collection reste dans ce navigateur (localStorage). Rien n'est envoyé nulle part ; utilise Exporter pour la sauvegarder. |
| about.legal | Legal | Mentions légales |
| about.fanSite | Unofficial fan site. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. / The Pokémon Company. | Site de fan non officiel. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. / The Pokémon Company. |

Écrire les deux fichiers en JSON (2 espaces, une clé par ligne, dans cet ordre).

- [ ] **Step 4:** `node --test ptcgp/i18n/i18n-keys.test.mjs` → PASS (4 tests). **Step 5:** `node --test` → `# pass 309`. Commit :
```bash
git add ptcgp/i18n/en.json ptcgp/i18n/fr.json ptcgp/i18n/i18n-keys.test.mjs
git commit -m "feat(ptcgp): textes EN/FR + test des clés

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 3: Coquille — page, styles, `app.js`, helpers, À propos

**Files:** Create `ptcgp/index.html`, `ptcgp/styles.css`, `ptcgp/app.js`, `ptcgp/js/ui/dom.mjs`, `ptcgp/js/ui/about.mjs`

**Interfaces:**
- Produces le **contrat de vue** `render(root, ctx)` pour `catalogue`, `sets` (`sets-view.mjs`), `stats` (`stats-view.mjs`), `wishlist` et `about`.
  - `ctx = { state, t, save(collection), savePrefs(), rerender(), openDetail(id), refreshDetail(id?), closeDetail() }`.
  - `state = { cards, sets, byId: Map<string, card>, setByCode: Map<string, set>, rarities, meta: { generatedAt, cardsCount, setsCount }, collection, lang, view, prefs }`.
  - `prefs.catalogue = { query, filters: {}, status: 'all', sort: 'id-asc', panelOpen }` ; `prefs.wishlist = { missingOnly: false }`.
- `ptcgp/js/ui/dom.mjs` = **copie exacte** de `fgo/js/ui/dom.mjs` (mêmes exports : `h`, `portrait`, `selectEl`, `numberInput`, `boundsOf`, `fieldInput`, `pagedGrid`, `stars`, `formatDate`).

- [ ] **Step 1: Copier les helpers et la base des styles**
```bash
mkdir -p ptcgp/js/ui
cp fgo/js/ui/dom.mjs ptcgp/js/ui/dom.mjs
cp fgo/styles.css ptcgp/styles.css
```
Remplacer la 1ʳᵉ ligne de `ptcgp/js/ui/dom.mjs` par `// ptcgp/js/ui/dom.mjs - helpers DOM (copie de fgo/js/ui/dom.mjs ; jamais d'innerHTML).`
Ajouter à la fin de `ptcgp/styles.css` :
```css
/* ---- spécifique TCG Pocket ---- */
.card.tcg { padding: .4rem; }
.card.tcg .portrait, .card.tcg .fallback { aspect-ratio: 367 / 512; object-fit: contain; background: var(--bg); }
.card.tcg .fallback { display: grid; place-items: center; font-size: .75rem; padding: .3rem; text-align: center; }
.card.tcg .meta { display: flex; justify-content: space-between; gap: .3rem; }
.counter { display: inline-flex; align-items: center; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
.counter button { border: 0; background: var(--bg); color: var(--fg); width: 1.9rem; height: 1.7rem; cursor: pointer; font-weight: 700; }
.counter .n { min-width: 1.6rem; text-align: center; font-variant-numeric: tabular-nums; font-weight: 600; }
.card.tcg:not(.is-owned) .portrait { filter: grayscale(.85) opacity(.65); }
.set-block { margin: 1rem; padding: .8rem 1rem; background: var(--card); border: 1px solid var(--border); border-radius: 12px; }
.set-block h3 { margin: 0 0 .2rem; }
.set-block .sub { color: var(--muted); font-size: .85rem; margin: 0 0 .5rem; }
.booster-row { display: grid; grid-template-columns: 1fr auto; gap: .2rem .8rem; padding: .35rem 0; border-top: 1px solid var(--border); font-size: .88rem; }
.booster-row:first-of-type { border-top: 0; }
.booster-row .best { color: var(--owned); font-weight: 700; }
.booster-row .muted { color: var(--muted); grid-column: 1 / -1; font-size: .8rem; }
```

- [ ] **Step 2: `ptcgp/index.html`**
```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PTCGP Companion</title>
  <link rel="stylesheet" href="../shared/base.css">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <strong data-i18n="app.title">PTCGP Companion</strong>
      <span class="tagline" data-i18n="app.tagline">Suivi de collection Pokémon TCG Pocket</span>
    </div>
    <div class="topbar-right">
      <a href="../" class="lang" data-i18n="nav.home">← Jeux</a>
      <button id="export-btn" type="button" class="lang" data-i18n="action.export">Exporter</button>
      <button id="import-btn" type="button" class="lang" data-i18n="action.import">Importer</button>
      <button id="sheet-btn" type="button" class="lang" data-i18n="action.importSheet">Importer mon Google Sheet</button>
      <input id="import-file" type="file" accept="application/json,.json" hidden>
      <button id="theme-toggle" type="button" class="lang" aria-label="theme">🌓</button>
      <button id="lang-toggle" type="button" class="lang" aria-label="language">EN</button>
    </div>
  </header>

  <nav id="tabs" class="tabs" aria-label="views">
    <button type="button" class="tab" data-view="catalogue" data-i18n="nav.catalogue">Cartes</button>
    <button type="button" class="tab" data-view="sets" data-i18n="nav.sets">Extensions</button>
    <button type="button" class="tab" data-view="stats" data-i18n="nav.stats">Stats</button>
    <button type="button" class="tab" data-view="wishlist" data-i18n="nav.wishlist">Wishlist</button>
    <button type="button" class="tab" data-view="about" data-i18n="nav.about">À propos</button>
  </nav>

  <p id="load-error" class="load-error" data-i18n="error.catalog" hidden>Impossible de charger le catalogue de cartes.</p>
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

- [ ] **Step 3: `ptcgp/app.js`**
```js
// ptcgp/app.js - appli TCG Pocket : état, chargement, routeur par hash, topbar (thème, langue, export, imports).
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
import { downloadJson, readJsonFile, withUpdated } from '../shared/collection-io.mjs';
import { emptyCollection, migratePtcgpCollection } from './js/collection.mjs';
import { planImport, applySheetImport } from './js/io.mjs';
import { importSheet } from './js/sheet-import.mjs';

const LS_COLLECTION = 'ptcgp-collection-v1';
const LS_LANG = 'ptcgp-lang';
const LS_THEME = 'ptcgp-theme';
const LS_VIEW = 'ptcgp-view';
const LS_PREFS = 'ptcgp-prefs';
const SUPPORTED = ['en', 'fr'];
const VIEW_MODULES = {
  catalogue: './js/ui/catalogue.mjs',
  sets: './js/ui/sets-view.mjs',
  stats: './js/ui/stats-view.mjs',
  wishlist: './js/ui/wishlist.mjs',
  about: './js/ui/about.mjs',
};
const VIEWS = Object.keys(VIEW_MODULES);
const $ = (sel) => document.querySelector(sel);

const defaultPrefs = () => ({
  catalogue: { query: '', filters: {}, status: 'all', sort: 'id-asc', panelOpen: true },
  wishlist: { missingOnly: false },
});

const state = {
  cards: [], sets: [], byId: new Map(), setByCode: new Map(), rarities: {}, meta: {},
  collection: emptyCollection(), dicts: {}, lang: 'fr', t: (k) => k, view: 'catalogue', prefs: defaultPrefs(),
};

const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* quota / navigation privée */ } };

function loadCollection() {
  const raw = readLs(LS_COLLECTION);
  if (!raw) return emptyCollection();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a collection');
    return migratePtcgpCollection(parsed);
  } catch {
    writeLs(`${LS_COLLECTION}.bak`, raw);
    return emptyCollection();
  }
}

function loadPrefs() {
  const p = defaultPrefs();
  try {
    const saved = JSON.parse(readLs(LS_PREFS) || '{}');
    for (const k of Object.keys(p)) if (saved[k] && typeof saved[k] === 'object') Object.assign(p[k], saved[k]);
  } catch { /* défauts */ }
  const f = p.catalogue.filters;
  if (!f || typeof f !== 'object' || Array.isArray(f)) p.catalogue.filters = {};
  return p;
}

const ctx = {
  state,
  get t() { return state.t; },
  save(collection) { state.collection = collection; writeLs(LS_COLLECTION, JSON.stringify(collection)); },
  savePrefs() { writeLs(LS_PREFS, JSON.stringify(state.prefs)); },
  rerender: () => renderView(),
  async openDetail(id) {
    try { (await import('./js/ui/detail.mjs')).openDetail(id, ctx); } catch (err) { console.error(err); }
  },
  async refreshDetail(id) {
    if ($('#detail').hidden) return;
    try { (await import('./js/ui/detail.mjs')).refreshDetail(ctx, id); } catch (err) { console.error(err); }
  },
  async closeDetail() {
    if ($('#detail').hidden) return;
    try { (await import('./js/ui/detail.mjs')).closeDetail(ctx); } catch (err) { console.error(err); }
  },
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
  for (const tab of document.querySelectorAll('.tab')) tab.setAttribute('aria-selected', tab.dataset.view === state.view ? 'true' : 'false');
  let mod = null;
  try { mod = await import(VIEW_MODULES[state.view]); } catch (err) { console.error(err); }
  if (token !== renderToken) return;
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
  try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch { return null; }
}

function setLang(lang) {
  state.lang = lang;
  state.t = makeTranslator(state.dicts, lang);
  writeLs(LS_LANG, lang);
  applyStaticI18n();
  renderView();
  ctx.refreshDetail();
}

const askMerge = (t) => window.confirm(`${t('import.mode')}\n\nOK = ${t('import.merge')} / ${t('import.cancel')} = ${t('import.replace')}`);

async function onImportFile(file) {
  const t = state.t;
  let json;
  try { json = await readJsonFile(file); } catch { alert(t('import.error')); return; }
  const merge = askMerge(t);
  let res;
  try { res = planImport(json, state.collection, { merge, cardIds: new Set(state.byId.keys()) }); } catch { alert(t('import.error')); return; }
  ctx.save(res.collection);
  if (res.unknown) alert(t('import.unknown', { n: res.unknown }));
  renderView();
  ctx.refreshDetail();
}

async function onImportSheet() {
  const t = state.t;
  const url = window.prompt(t('sheet.prompt'));
  if (!url) return;
  const btn = $('#sheet-btn');
  btn.disabled = true;
  btn.textContent = t('sheet.reading');
  let res;
  try {
    res = await importSheet({ url, setCodes: state.sets.map((s) => s.code), catalogIds: new Set(state.byId.keys()) });
  } catch (err) {
    alert(t(['sheet.badUrl', 'sheet.private', 'sheet.network'].includes(err.message) ? err.message : 'sheet.network'));
    return;
  } finally {
    btn.disabled = false;
    btn.textContent = t('action.importSheet');
  }
  const merge = askMerge(t);
  ctx.save(applySheetImport(state.collection, res.cards, merge));
  const msgs = [t('sheet.done', { cards: Object.keys(res.cards).length, read: res.read })];
  if (res.missingTabs.length) msgs.push(t('sheet.missingTabs', { tabs: res.missingTabs.join(', ') }));
  if (res.unknown) msgs.push(t('import.unknown', { n: res.unknown }));
  alert(msgs.join('\n'));
  renderView();
  ctx.refreshDetail();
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
  $('#export-btn').addEventListener('click', () => downloadJson(withUpdated(state.collection), 'ma-collection-ptcgp.json'));
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onImportFile(file);
  });
  $('#sheet-btn').addEventListener('click', () => onImportSheet());

  const [cards, sets, en, fr, cEn, cFr] = await Promise.all([
    loadJson('data/cards.json'), loadJson('data/sets.json'),
    loadJson('i18n/en.json'), loadJson('i18n/fr.json'),
    loadJson('../shared/i18n/en.json'), loadJson('../shared/i18n/fr.json'),
  ]);
  state.dicts = mergeDicts({ en: cEn || {}, fr: cFr || {} }, { en: en || {}, fr: fr || {} });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  if (!cards || !sets) $('#load-error').hidden = false;
  state.cards = cards?.cards || [];
  state.sets = sets?.sets || [];
  state.rarities = sets?.rarities || {};
  state.byId = new Map(state.cards.map((c) => [c.id, c]));
  state.setByCode = new Map(state.sets.map((s) => [s.code, s]));
  state.meta = { generatedAt: cards?.generatedAt ?? null, cardsCount: state.cards.length, setsCount: state.sets.length };
  applyStaticI18n();
  setView(hashView() || readLs(LS_VIEW) || 'catalogue', { push: false });
}

main();
```

- [ ] **Step 4: `ptcgp/js/ui/about.mjs`**
```js
// ptcgp/js/ui/about.mjs - onglet À propos.
import { h } from './dom.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const date = state.meta.generatedAt ? state.meta.generatedAt.slice(0, 10) : '—';
  const sec = (title, body) => h('section', { class: 'about' }, h('h3', { text: title }), h('p', { text: body }));
  root.append(
    sec(t('about.source'), t('about.sourceBody', { cards: state.meta.cardsCount ?? 0, sets: state.meta.setsCount ?? 0, date })),
    h('p', { class: 'about' },
      h('a', { href: 'https://github.com/flibustier/pokemon-tcg-pocket-database', target: '_blank', rel: 'noopener', text: 'flibustier/pokemon-tcg-pocket-database' }),
      ' · ', h('a', { href: 'https://tcgdex.dev/', target: '_blank', rel: 'noopener', text: 'TCGdex' }),
      ' · ', h('a', { href: 'https://pocket.limitlesstcg.com/', target: '_blank', rel: 'noopener', text: 'Limitless TCG' })),
    sec(t('about.sheet'), t('about.sheetBody')),
    sec(t('about.privacy'), t('about.privacyBody')),
    sec(t('about.legal'), t('about.fanSite')),
  );
}
```

- [ ] **Step 5: Vérifier** — `node --check ptcgp/app.js ptcgp/js/ui/dom.mjs ptcgp/js/ui/about.mjs` ; `node --test` → `# pass 309` (inchangé : le test inter-couches couvrira `ptcgp/index.html` à la Task 6) ; `node scripts/serve.mjs 8099` puis `curl` 200 sur `/ptcgp/`, `/ptcgp/app.js`, `/ptcgp/data/cards.json`, `/ptcgp/i18n/fr.json`, `/ptcgp/js/ui/about.mjs`.

- [ ] **Step 6: Commit**
```bash
git add ptcgp/index.html ptcgp/styles.css ptcgp/app.js ptcgp/js/ui/dom.mjs ptcgp/js/ui/about.mjs
git commit -m "feat(ptcgp): coquille de l'appli (page, styles, routeur, imports, À propos)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 4: Catalogue + cartes + filtres + fiche détail

**Files:** Create `ptcgp/js/ui/cards.mjs`, `ptcgp/js/ui/filters.mjs`, `ptcgp/js/ui/catalogue.mjs`, `ptcgp/js/ui/detail.mjs`

**Interfaces:**
- Produces :
  - `tcgCard(card, ctx) → HTMLElement` : image ou vignette de repli, n°, nom dans la langue, symbole de rareté, compteur − n + qui ne déclenche pas l'ouverture de la fiche, ★ wishlist. La carte est grisée si elle n'est pas possédée, et un clic sur la carte ouvre la fiche.
  - `filterBar(ctx, prefs, onChange(full))` : recherche, statut segmenté, tri segmenté avec sens inversable, puis un panneau « Filtres ⇅ » avec des boutons multi-sélection pour `CHIP_FACETS`. Les boosters proposés sont limités aux extensions cochées, s'il y en a.
  - vue `catalogue` ;
  - `openDetail(id, ctx)`, `refreshDetail(ctx, id)`, `closeDetail(ctx)` : à la fermeture, si quelque chose a changé, seule la carte concernée est remplacée dans le catalogue ; dans les autres vues, la vue est redessinée.

- [ ] **Step 1: `ptcgp/js/ui/cards.mjs`**
```js
// ptcgp/js/ui/cards.mjs - carte du catalogue : image, n°, nom, rareté, compteur − n +, wishlist.
import { h } from './dom.mjs';
import { addCopy, removeCopy, setWanted } from '../collection.mjs';
import { raritySymbol } from '../catalog-view.mjs';
import { cardImage } from '../images.mjs';

const label = (c, lang) => (lang === 'en' ? c.name.en : c.name.fr) || c.name.en;

export function cardPicture(c, ctx, cls = 'portrait') {
  const src = cardImage(c, ctx.state.setByCode.get(c.set)?.image, ctx.state.lang);
  const fallback = () => h('div', { class: `fallback ${cls}`, text: `${label(c, ctx.state.lang)}\n${raritySymbol(c.rarity)}` });
  if (!src) return fallback();
  const img = h('img', { class: cls, loading: 'lazy', alt: label(c, ctx.state.lang), src });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

export function tcgCard(c, ctx) {
  const { t } = ctx;
  const n = ctx.state.collection.cards[c.id] || 0;
  const wanted = !!ctx.state.collection.wanted[c.id];
  const el = h('article', { class: `card tcg${n ? ' is-owned' : ''}${wanted ? ' is-wanted' : ''}`, tabindex: 0, dataset: { id: c.id } });
  el.setAttribute('aria-label', `${c.id} ${label(c, ctx.state.lang)}`);
  const refresh = () => { el.replaceWith(tcgCard(c, ctx)); ctx.refreshDetail?.(c.id); };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  el.append(
    cardPicture(c, ctx),
    h('span', { class: 'meta' }, h('span', { text: c.id }), h('span', { text: raritySymbol(c.rarity) })),
    h('span', { class: 'name', text: label(c, ctx.state.lang) }),
    h('div', { class: 'card-actions' },
      h('div', { class: 'counter' },
        h('button', { type: 'button', title: t('card.remove'), text: '−', onclick: stop(() => { ctx.save(removeCopy(ctx.state.collection, c.id)); refresh(); }) }),
        h('span', { class: 'n', text: String(n) }),
        h('button', { type: 'button', title: t('card.add'), text: '+', onclick: stop(() => { ctx.save(addCopy(ctx.state.collection, c.id)); refresh(); }) })),
      h('button', {
        type: 'button', class: `want${wanted ? ' on' : ''}`, 'aria-pressed': String(wanted), title: t('card.want'), text: '★',
        onclick: stop(() => { ctx.save(setWanted(ctx.state.collection, c.id, !ctx.state.collection.wanted[c.id])); refresh(); }),
      })),
  );
  el.addEventListener('click', () => ctx.openDetail(c.id));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) ctx.openDetail(c.id); });
  return el;
}
```

- [ ] **Step 2: `ptcgp/js/ui/filters.mjs`**
```js
// ptcgp/js/ui/filters.mjs - recherche + statut + tri (en haut) ; panneau « Filtres ⇅ » en boutons multi-sélection.
import { h } from './dom.mjs';
import {
  CHIP_FACETS, SORTS, DEFAULT_DIR, facetOptions, selectedValues, toggleValue, parseSort,
} from '../catalog-view.mjs';

const STATUSES = ['all', 'owned', 'missing', 'wanted'];

function segmented(items, current, onPick, label) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const it of items) {
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(it.value === current) },
      h('span', { text: it.label }), it.extra || null);
    b.addEventListener('click', () => onPick(it.value));
    group.append(b);
  }
  return group;
}

function chipLabel(ctx, facet, value) {
  const { t, state } = ctx;
  if (facet === 'set') { const s = state.setByCode.get(value); return s ? `${value} · ${state.lang === 'en' ? s.name.en : s.name.fr}` : value; }
  if (facet === 'pack') return value;
  return t(`${facet}.${value}`);
}

export function filterBar(ctx, prefs, onChange) {
  const { t, state } = ctx;
  const wrap = h('section', { class: 'controls' });
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });

  const status = segmented(STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })), prefs.status || 'all', (v) => {
    prefs.status = v;
    [...status.children].forEach((b, i) => b.setAttribute('aria-pressed', String(STATUSES[i] === v)));
    onChange(false);
  }, t('filter.status'));

  const arrows = new Map();
  const syncSort = () => {
    const { key, dir } = parseSort(prefs.sort);
    for (const k of SORTS) {
      arrows.get(k).textContent = k === key ? (dir === 'asc' ? ' ↑' : ' ↓') : '';
      arrows.get(k).parentNode?.setAttribute('aria-pressed', String(k === key));
    }
  };
  const sort = segmented(SORTS.map((k) => {
    const arrow = h('span', { class: 'sort-dir', 'aria-hidden': 'true' });
    arrows.set(k, arrow);
    return { value: k, label: t(`sort.${k}`), extra: arrow };
  }), parseSort(prefs.sort).key, (k) => {
    const cur = parseSort(prefs.sort);
    prefs.sort = `${k}-${cur.key === k ? (cur.dir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[k]}`;
    syncSort();
    onChange(false);
  }, t('filter.sort'));
  syncSort();
  wrap.append(search, status, sort);

  const panel = h('details', { class: 'filter-panel', open: prefs.panelOpen !== false });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }), h('span', { class: 'filter-arrows', 'aria-hidden': 'true', text: '⇅' })));
  const chosenSets = selectedValues(prefs.filters.set);
  for (const f of CHIP_FACETS) {
    const pool = f === 'pack' && chosenSets.length ? state.cards.filter((c) => chosenSets.includes(c.set)) : state.cards;
    const values = facetOptions(pool, f, state.sets);
    if (!values.length) continue;
    const group = h('div', { class: `chip-group chip-${f}` });
    for (const v of values) {
      const btn = h('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(selectedValues(prefs.filters[f]).includes(v)) },
        h('span', { text: chipLabel(ctx, f, v) }));
      btn.addEventListener('click', () => {
        prefs.filters[f] = toggleValue(prefs.filters[f], v);
        if (f === 'set') { onChange(true); return; } // les boosters proposés dépendent des extensions
        btn.setAttribute('aria-pressed', String(selectedValues(prefs.filters[f]).includes(v)));
        onChange(false);
      });
      group.append(btn);
    }
    panel.append(h('p', { class: 'chip-legend', text: t(`facet.${f}`) }), group);
  }
  panel.append(h('div', { class: 'filter-selects' }, h('button', {
    type: 'button', class: 'reset', text: t('filter.reset'),
    onclick: () => { Object.assign(prefs, { query: '', filters: {}, status: 'all', sort: 'id-asc' }); onChange(true); },
  })));
  wrap.append(panel);
  return wrap;
}
```

- [ ] **Step 3: `ptcgp/js/ui/catalogue.mjs`**
```js
// ptcgp/js/ui/catalogue.mjs - onglet Cartes.
import { h, pagedGrid } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { tcgCard } from './cards.mjs';
import { filterCards, sortCards } from '../catalog-view.mjs';
import { ownedIds } from '../collection.mjs';

export function render(root, ctx) {
  const prefs = ctx.state.prefs.catalogue;
  const results = h('div');
  const draw = () => {
    const col = ctx.state.collection;
    const list = sortCards(filterCards(ctx.state.cards, {
      ...prefs, owned: ownedIds(col), wanted: new Set(Object.keys(col.wanted)),
    }), prefs.sort, ctx.state.sets, ctx.state.lang);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('grid.empty') })); return; }
    pagedGrid(results, list, (c) => tcgCard(c, ctx), ctx.t('grid.more'));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, onChange), results);
  draw();
}
```

- [ ] **Step 4: `ptcgp/js/ui/detail.mjs`**
```js
// ptcgp/js/ui/detail.mjs - fiche détail d'une carte.
import { h, numberInput, selectEl } from './dom.mjs';
import { setCount, setWanted, setWantedPriority, setWantedNote } from '../collection.mjs';
import { raritySymbol } from '../catalog-view.mjs';
import { tcgCard, cardPicture } from './cards.mjs';

let currentId = null;
let dirty = false;

export function openDetail(id, ctx) {
  currentId = String(id);
  dirty = false;
  draw(ctx);
  document.getElementById('detail').hidden = false;
}

export function refreshDetail(ctx, id) {
  if (currentId == null || (id != null && String(id) !== currentId)) return;
  draw(ctx);
}

export function closeDetail(ctx) {
  const id = currentId;
  document.getElementById('detail').hidden = true;
  currentId = null;
  if (!dirty) return;
  dirty = false;
  if (ctx.state.view === 'catalogue' && id != null) {
    const c = ctx.state.byId.get(id);
    for (const el of document.getElementById('view').querySelectorAll(`.card[data-id="${id}"]`)) {
      if (c) el.replaceWith(tcgCard(c, ctx)); else el.remove();
    }
    return;
  }
  ctx.rerender();
}

function draw(ctx) {
  const { t, state } = ctx;
  const body = document.getElementById('detail-body');
  const c = state.byId.get(currentId);
  if (!c) { body.replaceChildren(); return; }
  const id = currentId;
  const set = state.setByCode.get(c.set);
  const n = state.collection.cards[id] || 0;
  const want = state.collection.wanted[id];
  const save = (next) => { ctx.save(next); dirty = true; };
  const redraw = (next) => { save(next); draw(ctx); };
  const name = state.lang === 'en' ? c.name.en : c.name.fr;
  const row = (k, v) => [h('dt', { text: t(k) }), h('dd', { text: v })];
  body.replaceChildren(
    h('h2', { text: name }),
    h('p', { class: 'sub', text: `${c.id}${state.lang === 'fr' && c.name.fr !== c.name.en ? ` · ${c.name.en}` : ''}` }),
    cardPicture(c, ctx, 'big'),
    h('dl', { class: 'info' },
      ...row('detail.number', c.id),
      ...row('detail.set', set ? `${c.set} · ${state.lang === 'en' ? set.name.en : set.name.fr}` : c.set),
      ...row('detail.rarity', c.rarity ? t(`rarity.${c.rarity}`) : '—'),
      ...row('detail.packs', c.packs.length ? c.packs.join(' · ') : t('detail.noPack')),
      ...row('detail.element', c.element ? t(`element.${c.element}`) : '—'),
      ...row('detail.category', [c.type ? t(`type.${c.type}`) : null, c.stage ? t(`stage.${c.stage}`) : null].filter(Boolean).join(' · ') || '—'),
      ...row('detail.health', c.health != null ? String(c.health) : '—')),
    h('label', { class: 'field' }, h('span', { text: t('detail.copies') }),
      numberInput(n, { min: 0, max: 99, step: 1, label: t('detail.copies') }, (v, input) => {
        const next = setCount(ctx.state.collection, id, v);
        save(next);
        input.value = next.cards[id] || 0;
      })),
    h('h3', { text: t('detail.wishlist') }),
    h('label', { class: 'toggle' },
      h('input', { type: 'checkbox', checked: !!want, onchange: (e) => redraw(setWanted(ctx.state.collection, id, e.target.checked)) }),
      h('span', { text: t('card.want') })),
    ...(want ? [
      h('label', { class: 'field' }, h('span', { text: t('detail.priority') }),
        selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), want.priority,
          (v) => save(setWantedPriority(ctx.state.collection, id, v)))),
      (() => {
        const i = h('input', { type: 'text', value: want.note });
        i.addEventListener('change', () => save(setWantedNote(ctx.state.collection, id, i.value)));
        return h('label', { class: 'field wide' }, h('span', { text: t('detail.note') }), i);
      })(),
    ] : []),
    h('p', { class: 'sub', text: raritySymbol(c.rarity) }),
  );
}
```

- [ ] **Step 5: Vérifier** — `node --check` sur les 4 fichiers. Ensuite `node --test` → `# pass 309`, puisque le scan i18n couvre ces fichiers. Enfin, `curl` (attendu : 200) sur les 4 fichiers avec le serveur 8099.
- [ ] **Step 6: Commit**
```bash
git add ptcgp/js/ui/cards.mjs ptcgp/js/ui/filters.mjs ptcgp/js/ui/catalogue.mjs ptcgp/js/ui/detail.mjs
git commit -m "feat(ptcgp): onglet Cartes (compteur, filtres en boutons, tri) + fiche détail

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 5: Extensions (booster le plus rentable), Stats, Wishlist

**Files:** Create `ptcgp/js/ui/sets-view.mjs`, `ptcgp/js/ui/stats-view.mjs`, `ptcgp/js/ui/wishlist.mjs`

- [ ] **Step 1: `ptcgp/js/ui/sets-view.mjs`**
```js
// ptcgp/js/ui/sets-view.mjs - onglet Extensions : complétion + booster le plus rentable.
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { boosterStats, setCompletion } from '../boosters.mjs';
import { ownedIds } from '../collection.mjs';

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  for (const set of [...state.sets].reverse()) { // les plus récentes en premier
    const comp = setCompletion(state.cards, set.code, owned);
    if (!comp.total) continue;
    const block = h('section', { class: 'set-block' },
      h('h3', { text: `${set.code} · ${state.lang === 'en' ? set.name.en : set.name.fr}` }),
      h('p', { class: 'sub', text: `${set.releaseDate ?? ''} · ${comp.owned === comp.total ? t('sets.complete') : t('sets.completion', { owned: comp.owned, total: comp.total, pct: pct(comp.owned, comp.total) })}` }));
    block.append(barBlock(t('stats.byRarity'), comp.byRarity.map((r) => ({ label: t(`rarity.${r.rarity}`), owned: r.owned, total: r.total })), { open: false }));
    const boosters = boosterStats(state.cards, set, owned);
    if (boosters.length > 1 || (boosters[0] && boosters[0].cards)) {
      block.append(h('h4', { text: t('sets.boosters') }));
      if (!set.pullRates) block.append(h('p', { class: 'sub', text: t('sets.noRates') }));
      boosters.forEach((b, i) => {
        const right = b.expectedNew == null ? t('sets.missing', { n: b.missing })
          : t('sets.expected', { n: b.expectedNew.toFixed(2) });
        block.append(h('div', { class: 'booster-row' },
          h('span', { class: i === 0 && b.missing ? 'best' : '', text: b.pack }),
          h('span', { text: right }),
          h('span', { class: 'muted', text: `${t('sets.missing', { n: b.missing })}${b.pAny == null ? '' : ` · ${t('sets.chance', { pct: Math.round(b.pAny * 100) })}`}` })));
      });
    }
    root.append(block);
  }
}
```

- [ ] **Step 2: `ptcgp/js/ui/stats-view.mjs`**
```js
// ptcgp/js/ui/stats-view.mjs - onglet Stats.
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { completion, copiesSummary, wishlistSummary } from '../stats.mjs';
import { ELEMENT_ORDER, TYPE_ORDER } from '../catalog-view.mjs';
import { RARITY_ORDER } from '../../scripts/lib/normalize.mjs';
import { ownedIds } from '../collection.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  const cards = state.cards;
  const total = cards.length;
  const have = cards.filter((c) => owned.has(c.id)).length;
  const gauge = (key, facet, order, label) => barBlock(t(key), completion(cards, owned, facet, order)
    .filter((r) => r.value != null).map((r) => ({ label: label(r.value), owned: r.owned, total: r.total })));
  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: have, total, pct: total ? Math.round((have * 100) / total) : 0 }) }),
    gauge('stats.bySet', 'set', state.sets.map((s) => s.code), (v) => {
      const s = state.setByCode.get(v);
      return s ? `${v} · ${state.lang === 'en' ? s.name.en : s.name.fr}` : v;
    }),
    gauge('stats.byRarity', 'rarity', RARITY_ORDER, (v) => t(`rarity.${v}`)),
    gauge('stats.byElement', 'element', ELEMENT_ORDER, (v) => t(`element.${v}`)),
    gauge('stats.byType', 'type', TYPE_ORDER, (v) => t(`type.${v}`)),
    h('p', { class: 'stats-line', text: t('stats.copiesLine', copiesSummary(state.collection)) }),
    h('p', { class: 'stats-line', text: t('stats.wishlistLine', wishlistSummary(state.collection, owned)) }),
  );
}
```

- [ ] **Step 3: `ptcgp/js/ui/wishlist.mjs`**
```js
// ptcgp/js/ui/wishlist.mjs - onglet Wishlist : priorité haute d'abord, puis ordre du catalogue.
import { h, selectEl } from './dom.mjs';
import { setWanted, setWantedPriority, setWantedNote } from '../collection.mjs';
import { cardPicture } from './cards.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  const col = state.collection;
  root.append(h('section', { class: 'controls' }, h('label', { class: 'toggle' },
    h('input', { type: 'checkbox', checked: prefs.missingOnly, onchange: (e) => { prefs.missingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); } }),
    h('span', { text: t('wishlist.missingOnly') }))));
  const pos = new Map(state.cards.map((c, i) => [c.id, i]));
  const items = Object.entries(col.wanted)
    .map(([id, w]) => ({ id, w, c: state.byId.get(id), owned: !!col.cards[id] }))
    .filter((x) => x.c && !(prefs.missingOnly && x.owned))
    .sort((a, b) => (a.w.priority === b.w.priority ? pos.get(a.id) - pos.get(b.id) : (a.w.priority === 'high' ? -1 : 1)));
  if (!items.length) { root.append(h('p', { class: 'empty', text: t('wishlist.empty') })); return; }
  root.append(h('div', { class: 'rows' }, items.map(({ id, w, c, owned }) => {
    const note = h('input', { type: 'text', class: 'note', value: w.note, placeholder: t('detail.note') });
    note.addEventListener('change', () => ctx.save(setWantedNote(ctx.state.collection, id, note.value)));
    return h('div', { class: 'row' },
      h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(id) },
        cardPicture(c, ctx, 'thumb'), h('span', { text: `${id} · ${state.lang === 'en' ? c.name.en : c.name.fr}` })),
      h('span', { class: `badge${owned ? ' ok' : ''}`, text: owned ? t('wishlist.owned') : t('wishlist.missing') }),
      selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), w.priority,
        (v) => { ctx.save(setWantedPriority(ctx.state.collection, id, v)); ctx.rerender(); }, { 'aria-label': t('detail.priority') }),
      note,
      h('button', { type: 'button', class: 'lang danger', text: t('wishlist.remove'), onclick: () => { ctx.save(setWanted(ctx.state.collection, id, false)); ctx.rerender(); } }));
  })));
}
```

- [ ] **Step 4: Vérifier** — `node --check` sur les 3 fichiers ; `node --test` → `# pass 309` ; `curl` 200 sur les 3 fichiers.
- [ ] **Step 5: Commit**
```bash
git add ptcgp/js/ui/sets-view.mjs ptcgp/js/ui/stats-view.mjs ptcgp/js/ui/wishlist.mjs
git commit -m "feat(ptcgp): onglets Extensions (booster le plus rentable), Stats, Wishlist

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 6: Hub, test inter-couches, README

**Files:** Modify `shared/hub-counts.mjs`, `shared/hub-counts.test.mjs`, `shared/i18n/en.json`, `shared/i18n/fr.json`, `shared/i18n/i18n-keys.test.mjs`, `shared/i18n/i18n-layers.test.mjs`, `README.md` ; Create `shared/icons/ptcgp.svg`

- [ ] **Step 1: Test du hub (échec attendu)** — dans `shared/hub-counts.test.mjs`, ajouter au premier test :
```js
  const ptcgp = GAMES.find((g) => g.id === 'ptcgp');
  assert.deepEqual(ptcgp, { id: 'ptcgp', path: 'ptcgp/', lsKey: 'ptcgp-collection-v1', field: 'cards', ready: true });
  assert.deepEqual(GAMES.map((g) => g.id), ['feh', 'fgo', 'ptcgp']);
```
Run `node --test shared/hub-counts.test.mjs` → FAIL.

- [ ] **Step 2: Implémenter**
  - Dans `shared/hub-counts.mjs`, ajouter à `GAMES` : `{ id: 'ptcgp', path: 'ptcgp/', lsKey: 'ptcgp-collection-v1', field: 'cards', ready: true },`.
  - Dans `shared/i18n/en.json`, ajouter `"game.ptcgp": "Pokémon TCG Pocket"` ; dans `fr.json`, ajouter `"game.ptcgp": "Pokémon TCG Pocket"`.
  - Dans `shared/i18n/i18n-keys.test.mjs`, ajouter `'game.ptcgp'` à `REQUIRED`.
  - Dans `shared/i18n/i18n-layers.test.mjs`, ajouter `{ html: 'ptcgp/index.html', dir: 'ptcgp/i18n/' },` à `PAGES`.
  - Créer `shared/icons/ptcgp.svg` :
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#f5f5f5" stroke="#222" stroke-width="3"/><path d="M2 32h60" stroke="#222" stroke-width="4"/><path d="M4 30a28 28 0 0 1 56 0z" fill="#e53935"/><circle cx="32" cy="32" r="9" fill="#fff" stroke="#222" stroke-width="4"/></svg>
```
  - Dans `README.md`, ajouter au tableau la ligne `| Pokémon TCG Pocket | \`ptcgp/\` | flibustier/pokemon-tcg-pocket-database (MIT), MAJ hebdo (\`update-ptcgp.yml\`) ; import du Google Sheet « PTCGP Tracking » |`, puis à la fin :
```markdown
## PTCGP

    node ptcgp/scripts/fetch-ptcgp.mjs   # régénère ptcgp/data/cards.json + sets.json
```

- [ ] **Step 3: Vérifier** — `node --test` → `# pass 310` : le test inter-couches gagne la page `ptcgp/index.html`, et le hub garde le même nombre de tests. Puis `curl` 200 sur `/` et `/shared/icons/ptcgp.svg`.
- [ ] **Step 4: Commit**
```bash
git add shared/hub-counts.mjs shared/hub-counts.test.mjs shared/i18n/en.json shared/i18n/fr.json shared/i18n/i18n-keys.test.mjs shared/i18n/i18n-layers.test.mjs shared/icons/ptcgp.svg README.md
git commit -m "feat(hub): Pokémon TCG Pocket disponible dans le hub

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```
