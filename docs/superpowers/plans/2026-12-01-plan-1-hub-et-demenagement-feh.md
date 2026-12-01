# Plan 1 — Hub « Mes jeux mobile companion » + déménagement FEH — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Déplacer l'appli FEH dans `feh/`, extraire le code réutilisable par FGO dans `shared/`, et ajouter un hub à la racine qui mène aux jeux.

**Architecture:** Site statique sans build. `git mv` de tout le code FEH dans `feh/` (tous les chemins internes sont déjà relatifs à `import.meta.url` ou à la page, donc rien ne casse). Les modules génériques (i18n, thème, export/import, barres de stats, CSS de base) passent dans `shared/` sous forme de modules ES purs + petits helpers DOM ; FEH les importe via `../shared/`. Le hub (`/index.html`) lit seulement le `localStorage` pour afficher un compteur par jeu.

**Tech Stack:** HTML/CSS/JS vanilla (modules ES), Node ≥ 20 pour les scripts et `node --test`, GitHub Pages, GitHub Actions.

Spec : `docs/superpowers/specs/2026-12-01-mobile-companion-design.md` (§3, §4, §8, §11 Plan 1).

## Global Constraints

- **Aucune dépendance npm, aucun build.** Seulement `node:*` built-ins dans les scripts/tests.
- **Chemins relatifs partout** (`../shared/…` depuis `feh/`), jamais `/…` absolu (sous-dossier GitHub Pages).
- **Clés `localStorage` FEH inchangées** : `feh-collection-v1`, `feh-lang`, `feh-theme`, `feh-catalog-prefs`, `feh-view`.
- Hub : clés **`mc-lang`** / **`mc-theme`**.
- Tests : `node --test` à la racine du repo. Baseline avant le plan : **149 tests, 149 pass**. Le nombre ne doit jamais baisser.
- Interface bilingue EN/FR : toute chaîne visible passe par une clé i18n présente dans `en.json` **et** `fr.json`.
- N'extraire dans `shared/` que ce que FGO réutilisera (i18n, thème, export/import, barres, CSS de base). Pas d'autre refacto de `feh/app.js`.
- Commits fréquents, messages `type: …` en français comme l'historique, terminés par la ligne `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Pas d'action sur GitHub (renommage du repo) : c'est Thomas qui le fait (Task 8).

## File Structure

```
/index.html                         CREATE  hub
/hub.js                             CREATE  câblage DOM du hub
/hub.css                            CREATE  styles propres au hub (tuiles)
/scripts/serve.mjs                  MOVE    (depuis la racine actuelle) serveur local, sert la racine du repo
/shared/i18n.mjs (+ .test.mjs)      MOVE    ex js/i18n.mjs, + mergeDicts
/shared/i18n/en.json, fr.json       CREATE  chaînes communes (hub, nav.home, thème, langue)
/shared/i18n/i18n-keys.test.mjs     CREATE  parité EN/FR des chaînes communes
/shared/theme.mjs (+ .test.mjs)     CREATE  thème clair/sombre
/shared/collection-io.mjs (+ test)  CREATE  export/import JSON génériques
/shared/stats-bars.mjs (+ test)     CREATE  jauges de stats
/shared/hub-counts.mjs (+ test)     CREATE  liste des jeux + compteur depuis le localStorage
/shared/base.css                    CREATE  variables, thème, topbar, onglets, barres (coupé de styles.css)
/feh/…                              MOVE    app.js index.html styles.css js/ data/ assets/ i18n/ scripts/
/.github/workflows/update-feh.yml   MOVE    ex update-heroes.yml, chemins feh/
/README.md                          MODIFY
```

---

### Task 1: Déplacer FEH dans `feh/`

**Files:**
- Move: `app.js index.html styles.css js/ data/ assets/ i18n/ scripts/` → `feh/`
- Move: `feh/scripts/serve.mjs` → `scripts/serve.mjs`
- Move: `.github/workflows/update-heroes.yml` → `.github/workflows/update-feh.yml`

**Interfaces:**
- Produces: arborescence `feh/…` ; `node scripts/serve.mjs [port]` sert la racine du repo (FEH sur `http://localhost:8080/feh/`).

- [ ] **Step 1: Vérifier la baseline**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 149` / `# pass 149` / `# fail 0`

- [ ] **Step 2: Déplacer les fichiers**

```bash
mkdir -p feh
git mv app.js index.html styles.css js data assets i18n scripts feh/
git mv feh/scripts/serve.mjs scripts/serve.mjs
git mv .github/workflows/update-heroes.yml .github/workflows/update-feh.yml
```

`scripts/serve.mjs` n'a pas besoin d'être modifié : `ROOT = new URL('..', import.meta.url)` pointe maintenant sur la racine du repo. Mettre à jour son commentaire de tête :

```js
// scripts/serve.mjs — serveur statique local (racine du repo : hub + jeux). Usage: node scripts/serve.mjs [port]
```

- [ ] **Step 3: Adapter le workflow FEH**

Remplacer le contenu de `.github/workflows/update-feh.yml` par :

```yaml
name: Update FEH catalog

on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 1"  # lundis 06:00 UTC

permissions:
  contents: write

jobs:
  update:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "20"

      - name: Run tests
        run: node --test

      - name: Regenerate catalog
        run: node feh/scripts/fetch-heroes.mjs

      - name: Commit if changed
        run: |
          if ! git diff --quiet -I'"generatedAt":' -- feh/data/heroes.json; then
            git config user.name "feh-bot"
            git config user.email "feh-bot@users.noreply.github.com"
            git add feh/data/heroes.json
            git commit -m "chore: update heroes catalog ($(date -u +%F))"
            git push
          else
            echo "No substantive catalog changes."
          fi
```

- [ ] **Step 4: Vérifier que tout passe**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 149` / `# pass 149` / `# fail 0`

Run: `grep -rn "'\.\./\.\./\|\"/data\|\"/js\|'/data\|'/js" feh/*.js feh/js feh/scripts feh/index.html`
Expected: aucune sortie (aucun chemin absolu).

- [ ] **Step 5: Vérification manuelle**

Run: `node scripts/serve.mjs 8080` puis ouvrir `http://localhost:8080/feh/`.
Expected: catalogue affiché avec portraits et icônes de classe ; onglets Caserne / Stats / Wishlist fonctionnent ; la collection existante (même origine `localhost:8080`) est relue.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "refactor: déplacer l'appli FEH dans feh/

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `shared/i18n.mjs` + chaînes communes

**Files:**
- Move: `feh/js/i18n.mjs` → `shared/i18n.mjs`, `feh/js/i18n.test.mjs` → `shared/i18n.test.mjs`
- Create: `shared/i18n/en.json`, `shared/i18n/fr.json`, `shared/i18n/i18n-keys.test.mjs`
- Modify: `feh/app.js` (import ligne 2, `main()` ligne ~1850), `feh/index.html` (topbar)

**Interfaces:**
- Produces: `resolveLang(stored, navigatorLanguages, supported) → string`, `makeTranslator(dicts, lang, fallbackLang='en') → t(key, params)` (inchangés) ; **nouveau** `mergeDicts(...layers: {[lang]: {[key]: string}}) → {[lang]: {...}}` (couches suivantes prioritaires). Clés communes : `hub.title`, `hub.tagline`, `hub.start`, `hub.owned`, `hub.soon`, `game.feh`, `game.fgo`, `nav.home`, `lang.en`, `lang.fr`, `theme.toLight`, `theme.toDark`.

- [ ] **Step 1: Déplacer le module**

```bash
mkdir -p shared/i18n
git mv feh/js/i18n.mjs shared/i18n.mjs
git mv feh/js/i18n.test.mjs shared/i18n.test.mjs
```

Dans `shared/i18n.mjs`, remplacer la première ligne par :
```js
// shared/i18n.mjs - résolution de langue, traducteur, fusion de dictionnaires. Pur, sans DOM.
```

- [ ] **Step 2: Écrire le test de `mergeDicts` (échec attendu)**

Ajouter à la fin de `shared/i18n.test.mjs`, et changer l'import en `import { resolveLang, makeTranslator, mergeDicts } from './i18n.mjs';` :

```js
test('mergeDicts : la couche suivante écrase, les autres clés restent', () => {
  const common = { en: { a: 'A', b: 'B' }, fr: { a: 'A-fr' } };
  const game = { en: { b: 'B2', c: 'C' } };
  assert.deepEqual(mergeDicts(common, game), {
    en: { a: 'A', b: 'B2', c: 'C' },
    fr: { a: 'A-fr' },
  });
});
test('mergeDicts : couches absentes ignorées, entrées non modifiées', () => {
  const common = { en: { a: 'A' } };
  const out = mergeDicts(common, null, undefined);
  assert.deepEqual(out, { en: { a: 'A' } });
  out.en.a = 'X';
  assert.equal(common.en.a, 'A');
});
```

- [ ] **Step 3: Lancer le test**

Run: `node --test shared/i18n.test.mjs`
Expected: FAIL — `mergeDicts` n'est pas exporté (`SyntaxError: The requested module './i18n.mjs' does not provide an export named 'mergeDicts'`).

- [ ] **Step 4: Implémenter**

Ajouter à la fin de `shared/i18n.mjs` :

```js
// Fusionne des couches { lang: { key: string } } ; les couches suivantes l'emportent.
export function mergeDicts(...layers) {
  const out = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [lang, dict] of Object.entries(layer)) {
      out[lang] = { ...(out[lang] || {}), ...dict };
    }
  }
  return out;
}
```

- [ ] **Step 5: Lancer le test**

Run: `node --test shared/i18n.test.mjs`
Expected: PASS (7 tests).

- [ ] **Step 6: Créer les chaînes communes**

`shared/i18n/en.json` :
```json
{
  "hub.title": "My mobile games companion",
  "hub.tagline": "Collection trackers for my mobile games",
  "hub.start": "Start",
  "hub.owned": "{n} owned",
  "hub.soon": "Coming soon",
  "game.feh": "Fire Emblem Heroes",
  "game.fgo": "Fate/Grand Order",
  "nav.home": "← Games",
  "lang.en": "EN",
  "lang.fr": "FR",
  "theme.toLight": "Switch to light theme",
  "theme.toDark": "Switch to dark theme"
}
```

`shared/i18n/fr.json` :
```json
{
  "hub.title": "Mes jeux mobile companion",
  "hub.tagline": "Suivi de collection de mes jeux mobile",
  "hub.start": "Commencer",
  "hub.owned": "{n} possédés",
  "hub.soon": "Bientôt",
  "game.feh": "Fire Emblem Heroes",
  "game.fgo": "Fate/Grand Order",
  "nav.home": "← Jeux",
  "lang.en": "EN",
  "lang.fr": "FR",
  "theme.toLight": "Passer au thème clair",
  "theme.toDark": "Passer au thème sombre"
}
```

Avant d'écrire, vérifier les valeurs FEH existantes de `lang.*` / `theme.*` : `grep -n '"lang\.\|"theme\.' feh/i18n/*.json`. Si elles diffèrent, reprendre exactement les valeurs FEH dans les fichiers communs (FEH les écrase de toute façon, mais le hub doit être cohérent).

`shared/i18n/i18n-keys.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const en = JSON.parse(await readFile(new URL('./en.json', import.meta.url), 'utf8'));
const fr = JSON.parse(await readFile(new URL('./fr.json', import.meta.url), 'utf8'));

const REQUIRED = [
  'hub.title', 'hub.tagline', 'hub.start', 'hub.owned', 'hub.soon',
  'game.feh', 'game.fgo', 'nav.home',
  'lang.en', 'lang.fr', 'theme.toLight', 'theme.toDark',
];

test('shared en.json contient les clés communes', () => {
  assert.deepEqual(REQUIRED.filter((k) => !(k in en)), []);
});
test('shared fr.json a exactement les clés de en.json', () => {
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
});
test('shared : aucune valeur vide, {n} conservé dans hub.owned', () => {
  for (const d of [en, fr]) {
    for (const [k, v] of Object.entries(d)) assert.ok(v, `${k} vide`);
    assert.match(d['hub.owned'], /\{n\}/);
  }
});
```

- [ ] **Step 7: Brancher FEH sur le module et les chaînes communes**

`feh/app.js` ligne 2 :
```js
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
```

Vérifier qu'aucun autre fichier n'importe l'ancien chemin : `grep -rn "i18n.mjs" feh/` → seule la ligne ci-dessus.

Dans `main()` (`feh/app.js` ~ligne 1850), remplacer le `Promise.all` et la ligne `state.dicts = …` par :

```js
  const [heroesRes, enRes, frRes, manRes, dexRes, cEnRes, cFrRes] = await Promise.all([
    fetch('data/heroes.json'), fetch('i18n/en.json'), fetch('i18n/fr.json'),
    fetch('data/locale-fr.manual.json').catch(() => null),
    fetch('data/hero-dex.json').catch(() => null),
    fetch('../shared/i18n/en.json').catch(() => null),
    fetch('../shared/i18n/fr.json').catch(() => null),
  ]);
  const catalog = await heroesRes.json();
  state.heroes = catalog.heroes || [];
  const common = { en: {}, fr: {} };
  try { if (cEnRes && cEnRes.ok) common.en = await cEnRes.json(); } catch { /* ignore */ }
  try { if (cFrRes && cFrRes.ok) common.fr = await cFrRes.json(); } catch { /* ignore */ }
  state.dicts = mergeDicts(common, { en: await enRes.json(), fr: await frRes.json() });
```

Dans `feh/index.html`, ajouter le lien retour en premier enfant de `<div class="topbar-right">` :
```html
      <a href="../" class="lang" data-i18n="nav.home">← Jeux</a>
```

Ajouter `.lang` aux liens : dans `feh/styles.css`, à la suite de la règle `.lang { … }`, ajouter :
```css
a.lang { text-decoration: none; display: inline-block; }
```

- [ ] **Step 8: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 154` / `# pass 154` / `# fail 0` (149 + 2 mergeDicts + 3 shared keys).

- [ ] **Step 9: Vérification manuelle**

`node scripts/serve.mjs 8080` → `http://localhost:8080/feh/` : le bouton « ← Jeux » apparaît (FR) / « ← Games » (EN après bascule langue) ; le reste de l'interface est inchangé.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "refactor: i18n partagé (shared/) + chaînes communes, lien retour au hub

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `shared/theme.mjs`

**Files:**
- Create: `shared/theme.mjs`, `shared/theme.test.mjs`
- Modify: `feh/app.js` (fonctions `effectiveDark` / `applyThemeButton` lignes ~164-176, `main()` lignes ~1876-1898)

**Interfaces:**
- Produces (purs) : `isDark(attr: string|undefined, prefersDark: boolean) → boolean`, `nextTheme(attr, prefersDark) → 'light'|'dark'`, `normalizeStoredTheme(v) → 'light'|'dark'|null`.
- Produces (DOM) : `restoreTheme(lsKey: string) → void`, `effectiveDark() → boolean`, `toggleTheme(lsKey: string) → 'light'|'dark'`, `syncThemeButton(btn: HTMLElement, t: (key) => string) → void`.

- [ ] **Step 1: Écrire les tests (échec attendu)**

`shared/theme.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDark, nextTheme, normalizeStoredTheme } from './theme.mjs';

test('isDark : attribut explicite prioritaire', () => {
  assert.equal(isDark('dark', false), true);
  assert.equal(isDark('light', true), false);
});
test('isDark : sans attribut, suit la préférence système', () => {
  assert.equal(isDark(undefined, true), true);
  assert.equal(isDark('', false), false);
});
test('nextTheme : inverse le thème effectif', () => {
  assert.equal(nextTheme('dark', false), 'light');
  assert.equal(nextTheme(undefined, false), 'dark');
  assert.equal(nextTheme(undefined, true), 'light');
});
test('normalizeStoredTheme : seulement light/dark', () => {
  assert.equal(normalizeStoredTheme('dark'), 'dark');
  assert.equal(normalizeStoredTheme('light'), 'light');
  assert.equal(normalizeStoredTheme('auto'), null);
  assert.equal(normalizeStoredTheme(null), null);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test shared/theme.test.mjs`
Expected: FAIL — `Cannot find module …/shared/theme.mjs`.

- [ ] **Step 3: Implémenter**

`shared/theme.mjs` :
```js
// shared/theme.mjs - thème clair/sombre. Fonctions pures + helpers DOM (navigateur seulement).

export function isDark(attr, prefersDark) {
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return !!prefersDark;
}
export function nextTheme(attr, prefersDark) {
  return isDark(attr, prefersDark) ? 'light' : 'dark';
}
export function normalizeStoredTheme(v) {
  return v === 'dark' || v === 'light' ? v : null;
}

// --- DOM ---
function systemPrefersDark() {
  return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-color-scheme: dark)').matches);
}
export function restoreTheme(lsKey) {
  let v = null;
  try { v = localStorage.getItem(lsKey); } catch { /* ignore */ }
  v = normalizeStoredTheme(v);
  if (v) document.documentElement.dataset.theme = v;
}
export function effectiveDark() {
  return isDark(document.documentElement.dataset.theme, systemPrefersDark());
}
export function toggleTheme(lsKey) {
  const next = nextTheme(document.documentElement.dataset.theme, systemPrefersDark());
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(lsKey, next); } catch { /* ignore */ }
  return next;
}
export function syncThemeButton(btn, t) {
  const dark = effectiveDark();
  btn.textContent = dark ? '☀️' : '🌙';
  const label = t(dark ? 'theme.toLight' : 'theme.toDark');
  btn.setAttribute('aria-label', label);
  btn.title = label;
}
```

- [ ] **Step 4: Lancer**

Run: `node --test shared/theme.test.mjs`
Expected: PASS (4 tests).

- [ ] **Step 5: Brancher FEH**

`feh/app.js` — ajouter aux imports :
```js
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
```

Supprimer les fonctions `effectiveDark()` et `applyThemeButton()` (lignes ~164-176) et les remplacer par :
```js
function applyThemeButton() { syncThemeButton($('#theme-toggle'), state.t); }
```

Dans `main()`, remplacer :
```js
  let storedTheme = null;
  try { storedTheme = localStorage.getItem(LS_THEME); } catch { /* ignore */ }
  if (storedTheme === 'dark' || storedTheme === 'light') document.documentElement.dataset.theme = storedTheme;
```
par :
```js
  restoreTheme(LS_THEME);
```

et le handler du bouton thème par :
```js
  $('#theme-toggle').addEventListener('click', () => {
    toggleTheme(LS_THEME);
    applyThemeButton();
  });
```

Vérifier : `grep -n "effectiveDark" feh/app.js` → aucune sortie.

- [ ] **Step 6: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 158` / `# pass 158` / `# fail 0`.

- [ ] **Step 7: Vérification manuelle**

`http://localhost:8080/feh/` : le bouton thème bascule clair ↔ sombre, l'icône et l'infobulle suivent, le choix survit à un rechargement.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor: thème clair/sombre partagé (shared/theme.mjs)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `shared/collection-io.mjs`

**Files:**
- Create: `shared/collection-io.mjs`, `shared/collection-io.test.mjs`
- Modify: `feh/app.js` (handlers `#export-btn` / `#import-file` dans `main()`, lignes ~1938-1985)

**Interfaces:**
- Produces (purs) : `mergeSections(base: object, incoming: object, sections: string[]) → object` (pour chaque section, fusion par id, `incoming` gagne ; autres champs de `base` conservés) ; `unknownIds(collection, sections: string[], catalogIds: Set<string>) → Set<string>` (les ids sont les clés JSON, donc des **chaînes**) ; `withUpdated(collection, date = new Date()) → object` (copie avec `updated: 'YYYY-MM-DD'`).
- Produces (DOM) : `downloadJson(obj, filename: string) → void` ; `readJsonFile(file: File) → Promise<any>` (rejette si JSON invalide).

- [ ] **Step 1: Écrire les tests (échec attendu)**

`shared/collection-io.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSections, unknownIds, withUpdated } from './collection-io.mjs';

test('mergeSections : fusion par id, incoming gagne, autres champs conservés', () => {
  const base = { version: 2, owned: { a: { m: 1 }, b: { m: 2 } }, wanted: { x: 1 } };
  const incoming = { version: 2, owned: { b: { m: 9 }, c: { m: 3 } } };
  const out = mergeSections(base, incoming, ['owned', 'wanted']);
  assert.deepEqual(out, {
    version: 2,
    owned: { a: { m: 1 }, b: { m: 9 }, c: { m: 3 } },
    wanted: { x: 1 },
  });
  assert.deepEqual(base.owned.b, { m: 2 }, 'base non modifiée');
});
test('unknownIds : ids absents du catalogue, toutes sections, sans doublon', () => {
  const col = { owned: { a: {}, z: {} }, wanted: { z: {}, y: {} } };
  assert.deepEqual([...unknownIds(col, ['owned', 'wanted'], new Set(['a']))].sort(), ['y', 'z']);
});
test('unknownIds : section absente tolérée', () => {
  assert.equal(unknownIds({}, ['owned'], new Set()).size, 0);
});
test('withUpdated : date du jour au format ISO, copie', () => {
  const col = { owned: {} };
  const out = withUpdated(col, new Date('2026-12-01T10:00:00Z'));
  assert.equal(out.updated, '2026-12-01');
  assert.equal(col.updated, undefined);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test shared/collection-io.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`shared/collection-io.mjs` :
```js
// shared/collection-io.mjs - export / import de collection JSON. Pur + helpers DOM.

export function mergeSections(base, incoming, sections) {
  const out = { ...base };
  for (const s of sections) out[s] = { ...(base[s] || {}), ...(incoming[s] || {}) };
  return out;
}

// Les ids sont des clés JSON → chaînes. catalogIds doit contenir des chaînes.
export function unknownIds(collection, sections, catalogIds) {
  const out = new Set();
  for (const s of sections) {
    for (const id of Object.keys(collection[s] || {})) if (!catalogIds.has(id)) out.add(id);
  }
  return out;
}

export function withUpdated(collection, date = new Date()) {
  return { ...collection, updated: date.toISOString().slice(0, 10) };
}

// --- DOM ---
export function downloadJson(obj, filename) {
  const blob = new Blob([`${JSON.stringify(obj, null, 2)}\n`], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}
export async function readJsonFile(file) {
  return JSON.parse(await file.text());
}
```

- [ ] **Step 4: Lancer**

Run: `node --test shared/collection-io.test.mjs`
Expected: PASS (4 tests).

- [ ] **Step 5: Brancher FEH**

`feh/app.js` — ajouter aux imports :
```js
import { mergeSections, unknownIds, withUpdated, downloadJson, readJsonFile } from '../shared/collection-io.mjs';
```
et aux constantes (près de `LS_COLLECTION`) :
```js
const COLLECTION_SECTIONS = ['owned', 'wanted', 'manuals'];
```

Remplacer le handler `#export-btn` par :
```js
  $('#export-btn').addEventListener('click', () => {
    downloadJson(withUpdated(state.collection), 'ma-collection.json');
  });
```

Remplacer le corps du handler `#import-file` (`change`) par :
```js
  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let incoming;
    try {
      incoming = migrateCollection(await readJsonFile(file));
    } catch { alert(state.t('import.error')); return; }
    const merge = window.confirm(`${state.t('import.mode')}\n\nOK = ${state.t('import.merge')} / Annuler = ${state.t('import.replace')}`);
    state.collection = merge
      ? migrateCollection(mergeSections(state.collection, incoming, COLLECTION_SECTIONS))
      : incoming;
    saveCollection();
    const catalogIds = new Set(state.heroes.map((h) => h.id));
    const unknown = unknownIds(state.collection, COLLECTION_SECTIONS, catalogIds);
    if (unknown.size) alert(state.t('import.unknown', { n: unknown.size }));
    updateCollectionCount();
    renderView();
  });
```

- [ ] **Step 6: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 162` / `# pass 162` / `# fail 0`.

- [ ] **Step 7: Vérification manuelle**

`http://localhost:8080/feh/` : Exporter → télécharge `ma-collection.json` avec `updated` du jour ; Importer ce fichier en mode fusion puis en mode remplacer → compteur identique, aucune alerte d'id inconnu ; importer un fichier texte invalide → alerte `import.error`.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor: export/import de collection partagés (shared/collection-io.mjs)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: `shared/stats-bars.mjs`

**Files:**
- Create: `shared/stats-bars.mjs`, `shared/stats-bars.test.mjs`
- Modify: `feh/app.js` (fonction `barBlock`, lignes ~901-939)

**Interfaces:**
- Produces (purs) : `blockMax(rows) → number` (≥ 1) ; `barMetrics(row, max) → { pct: 0..100, done: boolean, text: string }`. `row` = `{ label, owned, total }` (jauge de complétion) ou `{ label, count }` (relatif au max du bloc).
- Produces (DOM) : `barBlock(title: string, rows, { open = true, onToggle } = {}) → HTMLDetailsElement` ; `onToggle(isOpen: boolean)` appelé sur l'événement `toggle`. Mêmes classes CSS que FEH : `stat-block`, `bar-row`, `bar`, `num`, `done`.

- [ ] **Step 1: Écrire les tests (échec attendu)**

`shared/stats-bars.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockMax, barMetrics } from './stats-bars.mjs';

test('blockMax : max des count, au moins 1', () => {
  assert.equal(blockMax([{ count: 3 }, { count: 7 }]), 7);
  assert.equal(blockMax([{ owned: 1, total: 2 }]), 1);
  assert.equal(blockMax([]), 1);
});
test('barMetrics : jauge de complétion', () => {
  assert.deepEqual(barMetrics({ owned: 1, total: 4 }, 1), { pct: 25, done: false, text: '1 / 4' });
  assert.deepEqual(barMetrics({ owned: 4, total: 4 }, 1), { pct: 100, done: true, text: '4 / 4' });
  assert.deepEqual(barMetrics({ owned: 0, total: 0 }, 1), { pct: 0, done: false, text: '0 / 0' });
});
test('barMetrics : barre relative au max', () => {
  assert.deepEqual(barMetrics({ count: 5 }, 10), { pct: 50, done: false, text: '5' });
  assert.deepEqual(barMetrics({}, 10), { pct: 0, done: false, text: '0' });
});
```

- [ ] **Step 2: Lancer**

Run: `node --test shared/stats-bars.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`shared/stats-bars.mjs` :
```js
// shared/stats-bars.mjs - jauges de stats en barres CSS.
// rows: { label, owned, total } -> complétion (pleine quand owned >= total)
//       { label, count }        -> barre relative au max du bloc

export function blockMax(rows) {
  return Math.max(1, ...rows.map((r) => r.count ?? 0));
}

export function barMetrics(row, max) {
  const isGauge = row.owned != null;
  const ratio = isGauge ? (row.total ? row.owned / row.total : 0) : (row.count ?? 0) / max;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const done = isGauge && !!row.total && row.owned >= row.total;
  const text = isGauge ? `${row.owned} / ${row.total}` : String(row.count ?? 0);
  return { pct, done, text };
}

// --- DOM ---
export function barBlock(title, rows, { open = true, onToggle } = {}) {
  const b = document.createElement('details');
  b.className = 'stat-block';
  b.open = open;
  if (onToggle) b.addEventListener('toggle', () => onToggle(b.open));
  const h = document.createElement('summary');
  h.textContent = title;
  b.appendChild(h);
  const max = blockMax(rows);
  for (const r of rows) {
    const { pct, done, text } = barMetrics(r, max);
    const row = document.createElement('div');
    row.className = 'bar-row';
    const label = document.createElement('span');
    label.textContent = r.label;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    if (done) fill.classList.add('done');
    bar.appendChild(fill);
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = text;
    row.append(label, bar, num);
    b.appendChild(row);
  }
  return b;
}
```

- [ ] **Step 4: Lancer**

Run: `node --test shared/stats-bars.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Brancher FEH**

`feh/app.js` — ajouter aux imports :
```js
import { barBlock as sharedBarBlock } from '../shared/stats-bars.mjs';
```

Remplacer toute la fonction `barBlock(titleKey, rows)` (et son commentaire de tête) par :
```js
// Jauges de stats (shared/stats-bars.mjs) ; l'état ouvert/fermé est mémorisé par titre.
function barBlock(titleKey, rows) {
  return sharedBarBlock(state.t(titleKey), rows, {
    open: !state.statsClosed.includes(titleKey),
    onToggle: (isOpen) => {
      const set = new Set(state.statsClosed);
      if (isOpen) set.delete(titleKey); else set.add(titleKey);
      state.statsClosed = [...set];
      writePrefs();
    },
  });
}
```

Les appels existants (`barBlock('stats.byGame', …)` etc.) ne changent pas.

- [ ] **Step 6: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 165` / `# pass 165` / `# fail 0`.

- [ ] **Step 7: Vérification manuelle**

`http://localhost:8080/feh/#/stats` : toutes les jauges s'affichent comme avant (pleines en vert à 100 %), replier un bloc puis recharger → il reste replié.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "refactor: jauges de stats partagées (shared/stats-bars.mjs)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: `shared/base.css`

**Files:**
- Create: `shared/base.css`
- Modify: `feh/styles.css`, `feh/index.html` (`<head>`)

**Interfaces:**
- Produces: variables CSS `--bg --fg --muted --card --border --accent --shadow --owned --star-3 --star-4 --star-5` (clair, sombre auto, `[data-theme]`), et les classes `.topbar .brand .tagline .topbar-right .lang a.lang .tabs .tab .stat-block .bar-row .bar .num .done`.

- [ ] **Step 1: Couper les règles communes**

Déplacer **tels quels** (copier-coller, pas de réécriture) de `feh/styles.css` vers `shared/base.css`, dans cet ordre, puis les supprimer de `feh/styles.css` :

1. le bloc `:root { … }`, le bloc `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` et le bloc `:root[data-theme="dark"] { … }` (début du fichier) ;
2. `* { box-sizing: border-box; }` et la règle `body { … }` ;
3. `.topbar { … }`, `.brand strong { … }`, `.brand .tagline { … }`, `.lang { … }`, `a.lang { … }` (ajoutée en Task 2) ;
4. la règle `.topbar-right { … }` (~ligne 370) ;
5. les règles `.tabs { … }`, `.tab { … }`, `.tab[aria-selected="true"] { … }` et toute autre règle commençant par `.tab` dans ce même groupe (~lignes 201-207) ;
6. les règles `.stat-block …`, `.bar-row …`, `.bar …`, `.bar > i …`, `.bar-row .num …` (~lignes 209-222) et `.bar > i.done { … }` (~ligne 405).

En tête de `shared/base.css` :
```css
/* shared/base.css — variables de thème + chrome commun (topbar, onglets, jauges) au hub et aux jeux. */
```

Ne pas toucher aux règles `.star-3/4/5` et autres règles propres à FEH : elles restent dans `feh/styles.css` (elles utilisent les variables de `base.css`).

- [ ] **Step 2: Lier la feuille commune**

`feh/index.html`, dans `<head>`, avant `<link rel="stylesheet" href="styles.css">` :
```html
  <link rel="stylesheet" href="../shared/base.css">
```

- [ ] **Step 3: Vérifier qu'aucune règle n'est en double ou perdue**

Run (bash) :
```bash
for s in '^:root {' '^\* { box-sizing' '^body {' '^\.topbar {' '^\.lang {' '^\.topbar-right' '^\.tabs {' '^\.tab {' '^\.stat-block {' '^\.bar-row {' '^\.bar {' '^\.bar > i\.done'; do
  printf '%s  shared=%s feh=%s\n' "$s" "$(grep -c "$s" shared/base.css)" "$(grep -c "$s" feh/styles.css)"
done
```
Expected: chaque ligne `shared=1 feh=0`.

- [ ] **Step 4: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 165` / `# pass 165` / `# fail 0`.

- [ ] **Step 5: Vérification manuelle**

`http://localhost:8080/feh/` en clair **et** en sombre : topbar, onglets, cartes, fiche détail, jauges de stats identiques à avant (comparer avec `git stash` si doute).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "refactor: CSS de base partagé (shared/base.css)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Hub à la racine

**Files:**
- Create: `shared/hub-counts.mjs`, `shared/hub-counts.test.mjs`, `index.html`, `hub.js`, `hub.css`, `shared/icons/feh.svg`, `shared/icons/fgo.svg`

**Interfaces:**
- Consumes: `resolveLang`, `makeTranslator`, `mergeDicts` (Task 2) ; `restoreTheme`, `toggleTheme`, `syncThemeButton` (Task 3) ; `shared/base.css` (Task 6) ; clés `hub.*`, `game.*` (Task 2).
- Produces: `GAMES: Array<{ id: 'feh'|'fgo', path: string, lsKey: string, field: string, ready: boolean }>` ; `ownedCount(raw: string|null, field: string) → number|null` (`null` = pas de collection ou JSON illisible). Le Plan 2 passera `GAMES[fgo].ready` à `true`.

- [ ] **Step 1: Écrire les tests (échec attendu)**

`shared/hub-counts.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, ownedCount } from './hub-counts.mjs';

test('GAMES : FEH prêt, FGO pas encore', () => {
  const feh = GAMES.find((g) => g.id === 'feh');
  const fgo = GAMES.find((g) => g.id === 'fgo');
  assert.deepEqual(feh, { id: 'feh', path: 'feh/', lsKey: 'feh-collection-v1', field: 'owned', ready: true });
  assert.deepEqual(fgo, { id: 'fgo', path: 'fgo/', lsKey: 'fgo-collection-v1', field: 'servants', ready: false });
});
test('ownedCount : nombre de clés du champ', () => {
  assert.equal(ownedCount('{"owned":{"a":{},"b":{}}}', 'owned'), 2);
  assert.equal(ownedCount('{"owned":{}}', 'owned'), 0);
  assert.equal(ownedCount('{"version":2}', 'owned'), 0);
});
test('ownedCount : pas de collection ou JSON invalide → null', () => {
  assert.equal(ownedCount(null, 'owned'), null);
  assert.equal(ownedCount('{oops', 'owned'), null);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test shared/hub-counts.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`shared/hub-counts.mjs` :
```js
// shared/hub-counts.mjs - jeux du hub + compteur lu dans le localStorage de chaque jeu. Pur.

export const GAMES = [
  { id: 'feh', path: 'feh/', lsKey: 'feh-collection-v1', field: 'owned', ready: true },
  { id: 'fgo', path: 'fgo/', lsKey: 'fgo-collection-v1', field: 'servants', ready: false },
];

export function ownedCount(raw, field) {
  if (!raw) return null;
  try {
    const section = JSON.parse(raw)?.[field];
    return section && typeof section === 'object' ? Object.keys(section).length : 0;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Lancer**

Run: `node --test shared/hub-counts.test.mjs`
Expected: PASS (3 tests).

- [ ] **Step 5: Page du hub**

`index.html` :
```html
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mes jeux mobile companion</title>
  <link rel="stylesheet" href="shared/base.css">
  <link rel="stylesheet" href="hub.css">
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <strong data-i18n="hub.title">Mes jeux mobile companion</strong>
      <span class="tagline" data-i18n="hub.tagline">Suivi de collection de mes jeux mobile</span>
    </div>
    <div class="topbar-right">
      <button id="theme-toggle" type="button" class="lang" aria-label="theme">🌓</button>
      <button id="lang-toggle" type="button" class="lang" aria-label="language">EN</button>
    </div>
  </header>

  <main id="games" class="games"></main>

  <footer class="foot">
    <a href="https://github.com/DrZeroes/mobile-companion">github.com/DrZeroes/mobile-companion</a>
  </footer>

  <script type="module" src="hub.js"></script>
</body>
</html>
```

`hub.js` :
```js
// hub.js - page d'accueil : une tuile par jeu + compteur de collection locale.
import { resolveLang, makeTranslator, mergeDicts } from './shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from './shared/theme.mjs';
import { GAMES, ownedCount } from './shared/hub-counts.mjs';

const LS_LANG = 'mc-lang';
const LS_THEME = 'mc-theme';
const SUPPORTED = ['en', 'fr'];
const $ = (sel) => document.querySelector(sel);
const state = { dicts: {}, lang: 'fr', t: (k) => k };

function readLs(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function tile(game) {
  const el = document.createElement(game.ready ? 'a' : 'div');
  el.className = `game-tile${game.ready ? '' : ' is-soon'}`;
  if (game.ready) el.href = game.path;
  const img = document.createElement('img');
  img.src = `shared/icons/${game.id}.svg`;
  img.alt = '';
  const name = document.createElement('strong');
  name.textContent = state.t(`game.${game.id}`);
  const sub = document.createElement('span');
  sub.className = 'game-sub';
  const n = ownedCount(readLs(game.lsKey), game.field);
  if (!game.ready) sub.textContent = state.t('hub.soon');
  else sub.textContent = n == null ? state.t('hub.start') : state.t('hub.owned', { n });
  el.append(img, name, sub);
  return el;
}

function render() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  document.title = state.t('hub.title');
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  syncThemeButton($('#theme-toggle'), state.t);
  $('#games').replaceChildren(...GAMES.map(tile));
}

async function main() {
  const [en, fr] = await Promise.all(
    ['en', 'fr'].map((l) => fetch(`shared/i18n/${l}.json`).then((r) => r.json())),
  );
  state.dicts = mergeDicts({ en, fr });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  restoreTheme(LS_THEME);
  render();

  $('#lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'fr' : 'en';
    state.t = makeTranslator(state.dicts, state.lang);
    try { localStorage.setItem(LS_LANG, state.lang); } catch { /* ignore */ }
    render();
  });
  $('#theme-toggle').addEventListener('click', () => {
    toggleTheme(LS_THEME);
    syncThemeButton($('#theme-toggle'), state.t);
  });
}

main();
```

`hub.css` :
```css
/* hub.css — page d'accueil : grille de tuiles de jeux. */
.games { display: grid; gap: 1rem; padding: 1.5rem 1rem 3rem; max-width: 48rem; margin: 0 auto;
  grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); }
.game-tile { display: flex; flex-direction: column; align-items: center; gap: .5rem; padding: 1.25rem 1rem;
  background: var(--card); border: 1px solid var(--border); border-radius: 14px; box-shadow: var(--shadow);
  color: var(--fg); text-decoration: none; text-align: center; }
a.game-tile:hover, a.game-tile:focus-visible { border-color: var(--accent); }
.game-tile img { width: 4rem; height: 4rem; }
.game-tile strong { font-size: 1.05rem; }
.game-sub { color: var(--muted); font-size: .85rem; }
.game-tile.is-soon { opacity: .55; cursor: default; }
.foot { text-align: center; padding: 1rem; font-size: .8rem; color: var(--muted); }
.foot a { color: inherit; }
```

`shared/icons/feh.svg` (emblème simple, remplaçable) :
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#3b6fd4"/><path d="M32 10l6 16h17l-14 10 5 17-14-10-14 10 5-17L9 26h17z" fill="#f4d27a"/></svg>
```

`shared/icons/fgo.svg` (emblème simple, remplaçable) :
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#1d2440"/><circle cx="32" cy="32" r="18" fill="none" stroke="#c9b37e" stroke-width="4"/><path d="M32 8v48M8 32h48" stroke="#c9b37e" stroke-width="3"/></svg>
```

- [ ] **Step 6: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 168` / `# pass 168` / `# fail 0`.

- [ ] **Step 7: Vérification manuelle**

`node scripts/serve.mjs 8080` → `http://localhost:8080/` :
- deux tuiles ; FEH cliquable, affiche « N possédés » si une collection FEH existe sur `localhost:8080`, sinon « Commencer » ; FGO grisé « Bientôt » ;
- bascule EN/FR et thème fonctionnent et survivent au rechargement ;
- clic FEH → `/feh/` ; « ← Jeux » ramène au hub.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: hub « Mes jeux mobile companion » à la racine

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: README, liens du repo, renommage

**Files:**
- Modify: `README.md`, `feh/app.js:34` (`GH_REPO`), `feh/index.html` (footer)

**Interfaces:**
- Consumes: rien. Produit l'état final du Plan 1.

- [ ] **Step 1: Mettre à jour les liens**

`feh/app.js` ligne 34 :
```js
const GH_REPO = 'DrZeroes/mobile-companion';
```

`feh/index.html`, footer :
```html
    <a href="https://github.com/DrZeroes/mobile-companion">github.com/DrZeroes/mobile-companion</a>
```

Vérifier : `grep -rn "feh-heroes-tracker" --include=*.js --include=*.mjs --include=*.html --include=*.json .` → aucune sortie (les docs historiques dans `docs/` et `feh-collection-tracker-design.md` peuvent garder l'ancien nom).

- [ ] **Step 2: README**

Remplacer `README.md` par :
```markdown
# Mes jeux mobile companion

Suivi de collection de mes jeux mobile — site statique (GitHub Pages), sans compte :
la collection reste dans le navigateur, export / import JSON.

| Jeu | Dossier | Catalogue |
|---|---|---|
| Fire Emblem Heroes | `feh/` | wiki Fandom (Cargo API), MAJ hebdo (`update-feh.yml`) |
| Fate/Grand Order | `fgo/` | Atlas Academy — à venir (Plan 2) |

Code commun : `shared/` (i18n, thème, export/import, jauges de stats, CSS de base).

## Développement

    node scripts/serve.mjs 8080     # http://localhost:8080/ (hub), /feh/
    node --test                      # tous les tests

## FEH

    node feh/scripts/fetch-heroes.mjs   # régénère feh/data/heroes.json

Spec FEH : `feh-collection-tracker-design.md`. Spec du hub : `docs/superpowers/specs/2026-12-01-mobile-companion-design.md`.
```

- [ ] **Step 3: Lancer tous les tests**

Run: `node --test 2>&1 | tail -8`
Expected: `# tests 168` / `# pass 168` / `# fail 0`.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "docs: README du hub + liens vers DrZeroes/mobile-companion

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Renommage (Thomas, hors agent)**

Thomas : GitHub → repo `feh-heroes-tracker` → Settings → General → Repository name = `mobile-companion` → Rename. Vérifier Settings → Pages (source `main`, `/`).

Puis, en local :
```bash
git remote set-url origin https://github.com/DrZeroes/mobile-companion.git
git remote -v
```
Expected: les deux lignes pointent sur `DrZeroes/mobile-companion.git`.

Push seulement sur demande explicite de Thomas. Après déploiement : `https://drzeroes.github.io/mobile-companion/` affiche le hub, `/feh/` l'appli FEH avec la collection existante.
