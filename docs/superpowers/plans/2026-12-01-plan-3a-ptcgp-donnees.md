# Plan 3a — Pokémon TCG Pocket : données + logique — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produire le catalogue TCG Pocket (`ptcgp/data/cards.json`, `ptcgp/data/sets.json`) avec mise à jour hebdo, et les modules purs (collection, import du Google Sheet, booster le plus rentable, filtres/tri, stats) qu'utilisera l'interface (Plan 3b).

**Architecture:** Même découpage que FGO : `ptcgp/scripts/lib/normalize.mjs` (pur), `ptcgp/scripts/fetch-ptcgp.mjs` (orchestrateur à dépendances injectables + garde-fous), `ptcgp/js/*.mjs` (purs, utilisés par l'appli). Le client HTTP `fetchExport` de `fgo/scripts/lib/atlas.mjs` est réutilisé (il accepte déjà les URL absolues) avec une nouvelle option `expect: 'any'` pour les JSON objets.

**Tech Stack:** Node ≥ 20 (`fetch`, `node:test`), aucune dépendance npm, GitHub Actions.

Spec : `docs/superpowers/specs/2026-12-01-ptcgp-design.md`.

## Global Constraints

- **Aucune dépendance npm, aucun build.** Seulement `node:*`.
- Chemins des scripts via `new URL('../data/…', import.meta.url)`.
- Ids de carte : `<set>-<nnn>` (numéro sur 3 chiffres), ex. `A1-001`, `PROMO-A-002`. Clés de collection = ces chaînes.
- Codes promo : catalogue `PROMO-A/B/C` ↔ TCGdex, Limitless et onglets du tableur `P-A/P-B/P-C`.
- Fixtures **déjà commitées, ne pas les modifier** : `ptcgp/scripts/fixtures/flibustier-sample.json` (clés `cardsExtra`, `cardsFr`, `sets`, `pullRates`, `rarities`) et `ptcgp/js/fixtures/sheet-sample.json` (clés `A1`, `B4b`, `P-A` : texte CSV réel).
- Tests : `node --test` à la racine (sur Node 22, `node --test <dossier>/` ne marche pas : passer les fichiers). Baseline : **264 pass**. Ne doit jamais baisser.
- Commits `type(ptcgp): …` en français, terminés par `Co-Authored-By: <modèle> <noreply@anthropic.com>`. Fichiers stagés explicitement. Branche `feat/ptcgp`. Pas de push.

Contenu des fixtures (valeurs réelles) :

| id | nom EN / FR | rareté | boosters | élément, type, stade (brut), PV |
|---|---|---|---|---|
| A1-001 | Bulbasaur / Bulbizarre | C | Mewtwo | grass, pokemon, "basic", 70 |
| A1-002 | Ivysaur / Herbizarre | U | Mewtwo | grass, pokemon, 1, 90 |
| A1-004 | Venusaur ex / Florizarre-ex | RR | Mewtwo | grass, pokemon, 2, 190 |
| A1-033 | Charmander / Salamèche | C | Charizard | fire, pokemon, "basic", 60 |
| A1-226 | Lt. Surge / Major Bob | U | Pikachu | —, supporter, —, — |
| A1-227 | Bulbasaur / Bulbizarre | AR | Mewtwo | grass, pokemon, "basic", 70 |
| A1-283 | Mew / Mew | IM | *(aucun)* | psychic, pokemon, "basic", 60 |
| A1-284 | Charizard ex / Dracaufeu-ex | UR | Charizard, Mewtwo, Pikachu | fire, pokemon, 2, 180 |
| PROMO-A-001 / 002 | Potion / Potion ; X Speed / Vitesse + | C | *(aucun)* | —, item |
| B4b-001 / 002 / 003 | Bulbasaur, Ivysaur, Mega Venusaur ex | C, U, RR | Deluxe Pack Mega | grass, pokemon |
| SP1-001 | Bulbasaur | AR | First Partners | grass |
| C1-001 / 002 | Bulbasaur, Ivysaur | C, C | Dual Fusion Pikachu | grass |

Extensions de la fixture, dans l'ordre de `sets.json` : `A1` (série A, 2024-10-30, 3 boosters), `PROMO-A` (A, 13 « boosters » promo), `B4b` (B, 2026-09-30, `["Deluxe Pack Mega"]`), `C1` (C, 2026-10-29), `SP1` (Special, 2026-10-29). Taux de tirage : `A1` et `B4b` seulement (`Regular Pack`, `Rare Pack`, …).

---

### Task 1: Normalisation + URL d'images

**Files:**
- Create: `ptcgp/scripts/lib/normalize.mjs`, `ptcgp/scripts/lib/normalize.test.mjs`, `ptcgp/js/images.mjs`, `ptcgp/js/images.test.mjs`

**Interfaces:**
- Produces (`normalize.mjs`) :
  - `PROMO_TAB = { 'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C' }`
  - `RARITY_ORDER = ['C','U','R','RR','AR','SR','SAR','IM','UR','S','SSR','AN']`
  - `pad3(n) → string`, `cardId(set, number) → string`
  - `flattenSets(setsJson) → Set[]` (`{ code, series, releaseDate, count, name: { en, fr }, packs }`, ordre du fichier)
  - `normStage(raw) → 'basic' | 'stage1' | 'stage2' | null`
  - `buildCards(extra, fr, sets) → Card[]` (`{ id, set, number, name: { en, fr }, rarity, packs, element, type, stage, health }`, tri : ordre des extensions puis numéro ; cartes d'une extension inconnue écartées)
  - `buildSets(sets, pullRates, images: Map<code, { source, set }>) → Set[]` (+ `image`, `pullRates` ou `null`)
- Produces (`images.mjs`) : `TCGDEX`, `LIMITLESS`, `promoCode(code)`, `tcgdexUrl(set, number, lang)`, `limitlessUrl(set, number)`, `cardImage(card, setImage, lang) → string | null`, `probeCandidates(code) → [{ source, set, url }]` (TCGdex puis Limitless, carte n° 1).

- [ ] **Step 1: Tests (échec attendu)**

`ptcgp/scripts/lib/normalize.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  PROMO_TAB, RARITY_ORDER, pad3, cardId, flattenSets, normStage, buildCards, buildSets,
} from './normalize.mjs';

const fx = JSON.parse(await readFile(new URL('../fixtures/flibustier-sample.json', import.meta.url), 'utf8'));

test('constantes et ids', () => {
  assert.deepEqual(PROMO_TAB, { 'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C' });
  assert.equal(RARITY_ORDER.length, 12);
  assert.equal(pad3(7), '007');
  assert.equal(cardId('PROMO-A', 2), 'PROMO-A-002');
});
test('flattenSets : ordre du fichier, série, noms FR/EN', () => {
  const sets = flattenSets(fx.sets);
  assert.deepEqual(sets.map((s) => s.code), ['A1', 'PROMO-A', 'B4b', 'C1', 'SP1']);
  assert.deepEqual(sets.map((s) => s.series), ['A', 'A', 'B', 'C', 'Special']);
  const a1 = sets[0];
  assert.deepEqual(a1.name, { en: 'Genetic Apex', fr: 'Puissance Génétique' });
  assert.equal(a1.releaseDate, '2024-10-30');
  assert.deepEqual(a1.packs, ['Charizard', 'Mewtwo', 'Pikachu']);
  assert.deepEqual(flattenSets(undefined), []);
});
test('normStage', () => {
  assert.equal(normStage('basic'), 'basic');
  assert.equal(normStage(1), 'stage1');
  assert.equal(normStage('2'), 'stage2');
  assert.equal(normStage(''), null);
  assert.equal(normStage(undefined), null);
});
test('buildCards : ids, noms FR, tri par extension puis numéro, champs absents', () => {
  const cards = buildCards(fx.cardsExtra, fx.cardsFr, flattenSets(fx.sets));
  assert.equal(cards.length, 16);
  assert.deepEqual(cards.slice(0, 4).map((c) => c.id), ['A1-001', 'A1-002', 'A1-004', 'A1-033']);
  assert.deepEqual(cards.map((c) => c.set).filter((v, i, a) => a.indexOf(v) === i), ['A1', 'PROMO-A', 'B4b', 'C1', 'SP1']);
  const bulba = cards[0];
  assert.deepEqual(bulba, {
    id: 'A1-001', set: 'A1', number: 1, name: { en: 'Bulbasaur', fr: 'Bulbizarre' }, rarity: 'C',
    packs: ['Mewtwo'], element: 'grass', type: 'pokemon', stage: 'basic', health: 70,
  });
  assert.equal(cards.find((c) => c.id === 'A1-004').stage, 'stage2');
  const surge = cards.find((c) => c.id === 'A1-226');
  assert.equal(surge.element, null);
  assert.equal(surge.type, 'supporter');
  assert.equal(surge.stage, null);
  assert.equal(surge.health, null);
  assert.deepEqual(cards.find((c) => c.id === 'A1-283').packs, []);
  assert.equal(cards.find((c) => c.id === 'PROMO-A-002').name.fr, 'Vitesse +');
  assert.equal(buildCards([{ set: 'ZZ', number: 1, name: 'x' }], [], flattenSets(fx.sets)).length, 0);
});
test('buildSets : image et taux de tirage', () => {
  const images = new Map([['A1', { source: 'tcgdex', set: 'A1' }]]);
  const sets = buildSets(flattenSets(fx.sets), fx.pullRates, images);
  assert.deepEqual(sets[0].image, { source: 'tcgdex', set: 'A1' });
  assert.deepEqual(Object.keys(sets[0].pullRates), ['Regular Pack', 'Rare Pack']);
  assert.deepEqual(sets[3].image, { source: 'none', set: null });
  assert.equal(sets[3].pullRates, null);
});
```

`ptcgp/js/images.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TCGDEX, LIMITLESS, promoCode, tcgdexUrl, limitlessUrl, cardImage, probeCandidates } from './images.mjs';

test('URL TCGdex et Limitless', () => {
  assert.equal(TCGDEX, 'https://assets.tcgdex.net');
  assert.equal(LIMITLESS, 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket');
  assert.equal(promoCode('PROMO-B'), 'P-B');
  assert.equal(promoCode('A1'), 'A1');
  assert.equal(tcgdexUrl('A1', 1, 'fr'), 'https://assets.tcgdex.net/fr/tcgp/A1/001/low.webp');
  assert.equal(limitlessUrl('C1', 217), 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/C1/C1_217_EN_SM.webp');
});
test('cardImage : selon la source retenue pour l\'extension', () => {
  const card = { set: 'A1', number: 33 };
  assert.equal(cardImage(card, { source: 'tcgdex', set: 'A1' }, 'en'), 'https://assets.tcgdex.net/en/tcgp/A1/033/low.webp');
  assert.equal(cardImage(card, { source: 'tcgdex', set: 'A1' }, 'xx'), 'https://assets.tcgdex.net/en/tcgp/A1/033/low.webp');
  assert.equal(cardImage(card, { source: 'limitless', set: 'A1' }, 'fr'), 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_033_EN_SM.webp');
  assert.equal(cardImage(card, { source: 'none', set: null }, 'fr'), null);
  assert.equal(cardImage(card, undefined, 'fr'), null);
});
test('probeCandidates : TCGdex (FR) puis Limitless, carte n° 1, codes promo', () => {
  assert.deepEqual(probeCandidates('PROMO-A'), [
    { source: 'tcgdex', set: 'P-A', url: 'https://assets.tcgdex.net/fr/tcgp/P-A/001/low.webp' },
    { source: 'limitless', set: 'P-A', url: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/P-A/P-A_001_EN_SM.webp' },
  ]);
});
```

- [ ] **Step 2: Lancer** — `node --test ptcgp/scripts/lib/normalize.test.mjs ptcgp/js/images.test.mjs` → FAIL (modules introuvables).

- [ ] **Step 3: Implémenter**

`ptcgp/scripts/lib/normalize.mjs` :
```js
// ptcgp/scripts/lib/normalize.mjs - données flibustier/pokemon-tcg-pocket-database → catalogue. Pur.

export const PROMO_TAB = { 'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C' };
export const RARITY_ORDER = ['C', 'U', 'R', 'RR', 'AR', 'SR', 'SAR', 'IM', 'UR', 'S', 'SSR', 'AN'];

export const pad3 = (n) => String(n).padStart(3, '0');
export const cardId = (set, number) => `${set}-${pad3(number)}`;

export function flattenSets(setsJson) {
  const out = [];
  for (const [series, list] of Object.entries(setsJson || {})) {
    for (const s of list || []) {
      out.push({
        code: s.code,
        series,
        releaseDate: s.releaseDate ?? null,
        count: s.count ?? 0,
        name: { en: s.name?.en ?? s.code, fr: s.name?.fr ?? s.name?.en ?? s.code },
        packs: s.packs || [],
      });
    }
  }
  return out;
}

export function normStage(raw) {
  if (raw === 'basic') return 'basic';
  if (raw === 1 || raw === '1') return 'stage1';
  if (raw === 2 || raw === '2') return 'stage2';
  return null;
}

export function buildCards(extra, fr, sets) {
  const order = new Map(sets.map((s, i) => [s.code, i]));
  const frName = new Map((fr || []).map((c) => [cardId(c.set, c.number), c.name]));
  return (extra || [])
    .filter((c) => order.has(c.set) && Number.isInteger(c.number) && c.number > 0)
    .map((c) => {
      const id = cardId(c.set, c.number);
      return {
        id,
        set: c.set,
        number: c.number,
        name: { en: c.name, fr: frName.get(id) ?? c.name },
        rarity: c.rarity ?? null,
        packs: c.packs || [],
        element: c.element ?? null,
        type: c.type ?? null,
        stage: normStage(c.stage),
        health: c.health ?? null,
      };
    })
    .sort((a, b) => order.get(a.set) - order.get(b.set) || a.number - b.number);
}

export function buildSets(sets, pullRates, images) {
  return sets.map((s) => ({
    ...s,
    image: images.get(s.code) ?? { source: 'none', set: null },
    pullRates: pullRates?.[s.code] ?? null,
  }));
}
```

`ptcgp/js/images.mjs` :
```js
// ptcgp/js/images.mjs - URL des images de cartes : TCGdex (FR/EN) sinon Limitless (EN). Pur.
import { PROMO_TAB, pad3 } from '../scripts/lib/normalize.mjs';

export const TCGDEX = 'https://assets.tcgdex.net';
export const LIMITLESS = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket';

export const promoCode = (code) => PROMO_TAB[code] ?? code;
export const tcgdexUrl = (set, number, lang) => `${TCGDEX}/${lang === 'fr' ? 'fr' : 'en'}/tcgp/${set}/${pad3(number)}/low.webp`;
export const limitlessUrl = (set, number) => `${LIMITLESS}/${set}/${set}_${pad3(number)}_EN_SM.webp`;

export function cardImage(card, setImage, lang) {
  if (setImage?.source === 'tcgdex') return tcgdexUrl(setImage.set, card.number, lang);
  if (setImage?.source === 'limitless') return limitlessUrl(setImage.set, card.number);
  return null;
}

export function probeCandidates(code) {
  const set = promoCode(code);
  return [
    { source: 'tcgdex', set, url: tcgdexUrl(set, 1, 'fr') },
    { source: 'limitless', set, url: limitlessUrl(set, 1) },
  ];
}
```

- [ ] **Step 4: Lancer** — mêmes commandes → PASS (5 + 3 tests).
- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 272`, `# fail 0`.

```bash
git add ptcgp/scripts/lib/normalize.mjs ptcgp/scripts/lib/normalize.test.mjs ptcgp/js/images.mjs ptcgp/js/images.test.mjs
git commit -m "feat(ptcgp): normalisation flibustier + URL d'images TCGdex/Limitless

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 2: Script `fetch-ptcgp.mjs` + option `expect` du client HTTP + workflow

**Files:**
- Modify: `fgo/scripts/lib/atlas.mjs`, `fgo/scripts/lib/atlas.test.mjs`
- Create: `ptcgp/scripts/fetch-ptcgp.mjs`, `ptcgp/scripts/fetch-ptcgp.test.mjs`, `.github/workflows/update-ptcgp.yml`

**Interfaces:**
- Consumes: `fetchExport` (`fgo/scripts/lib/atlas.mjs`), Task 1.
- Produces:
  - `fetchExport(path, { …, expect = 'array' })` : avec `expect: 'any'`, n'importe quel JSON est accepté. Le défaut est inchangé.
  - `FLIB` (URL de base), `SOURCES = { cardsExtra: 'cards.extra.json', cardsFr: 'cards.fr.json', sets: 'sets.json', pullRates: 'pullRates.json', rarities: 'rarities.json' }`
  - `probeImage(url, fetchImpl) → Promise<boolean>`
  - `run({ fetchImpl, sleepImpl, pauseMs, now, minCards = 4000, maxDropRatio = 0.9, outDir, warn }) → { cards, sets }`. Le script écrit `cards.json` (`{ generatedAt, source, count, cards }`) et `sets.json` (`{ generatedAt, source, rarities, sets }`).

- [ ] **Step 1: Option `expect` (test d'abord)**

Ajouter à `fgo/scripts/lib/atlas.test.mjs` :
```js
test('fetchExport : expect any accepte un objet JSON', async () => {
  const out = await fetchExport('x.json', { fetchImpl: async () => ok({ a: 1 }), sleepImpl: noSleep, expect: 'any' });
  assert.deepEqual(out, { a: 1 });
  await assert.rejects(fetchExport('x.json', { fetchImpl: async () => ok({ a: 1 }), sleepImpl: noSleep }), /not an array/);
});
```
Run: `node --test fgo/scripts/lib/atlas.test.mjs` → FAIL.

Dans `fgo/scripts/lib/atlas.mjs` :
- ajouter `expect = 'array',` aux options déstructurées de `fetchExport` ;
- remplacer la ligne qui lève `unexpected payload` par :

```js
    if (expect === 'array' && !Array.isArray(body)) throw new Error(`Atlas unexpected payload on ${path} (not an array)`);
```
Run → PASS (9 tests).

- [ ] **Step 2: Tests du script (échec attendu)**

`ptcgp/scripts/fetch-ptcgp.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, FLIB, SOURCES, probeImage } from './fetch-ptcgp.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/flibustier-sample.json', import.meta.url), 'utf8'));
const OK_IMAGES = new Set([
  'https://assets.tcgdex.net/fr/tcgp/A1/001/low.webp',
  'https://assets.tcgdex.net/fr/tcgp/P-A/001/low.webp',
  'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/B4b/B4b_001_EN_SM.webp',
  'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/C1/C1_001_EN_SM.webp',
]);
const byUrl = Object.fromEntries(Object.entries(SOURCES).map(([k, f]) => [FLIB + f, fx[k]]));
const fetchImpl = async (url) => {
  if (url in byUrl) return { ok: true, status: 200, json: async () => byUrl[url] };
  return { ok: OK_IMAGES.has(url), status: OK_IMAGES.has(url) ? 200 : 404, json: async () => ({}) };
};
const tmpDir = async () => pathToFileURL(`${await mkdtemp(path.join(os.tmpdir(), 'ptcgp-'))}${path.sep}`);
const base = (outDir, extra = {}) => ({
  fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-01T06:00:00Z'), minCards: 1, outDir,
  warn: () => {}, ...extra,
});

test('SOURCES / FLIB', () => {
  assert.equal(FLIB, 'https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/');
  assert.deepEqual(Object.keys(SOURCES), ['cardsExtra', 'cardsFr', 'sets', 'pullRates', 'rarities']);
});
test('probeImage : vrai si 200, faux sinon ou en cas d\'erreur', async () => {
  assert.equal(await probeImage('https://assets.tcgdex.net/fr/tcgp/A1/001/low.webp', fetchImpl), true);
  assert.equal(await probeImage('https://example.org/none', fetchImpl), false);
  assert.equal(await probeImage('x', async () => { throw new Error('boom'); }), false);
});
test('run : écrit cards.json et sets.json, sources d\'images par extension', async () => {
  const outDir = await tmpDir();
  const res = await run(base(outDir));
  const cards = JSON.parse(await readFile(new URL('cards.json', outDir), 'utf8'));
  const sets = JSON.parse(await readFile(new URL('sets.json', outDir), 'utf8'));
  assert.equal(cards.count, 16);
  assert.equal(cards.generatedAt, '2026-12-01T06:00:00.000Z');
  assert.match(cards.source, /flibustier/);
  assert.equal(cards.cards[0].id, 'A1-001');
  assert.deepEqual(sets.sets.map((s) => [s.code, s.image.source, s.image.set]), [
    ['A1', 'tcgdex', 'A1'], ['PROMO-A', 'tcgdex', 'P-A'], ['B4b', 'limitless', 'B4b'],
    ['C1', 'limitless', 'C1'], ['SP1', 'none', null],
  ]);
  assert.equal(sets.rarities.UR.label, 'Crown Rare');
  assert.equal(res.cards.count, 16);
});
test('run : plancher non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minCards: 100 })), /refusing to write.*16 cards/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : chute > 10 % → refus ; fichier précédent corrompu → refus', async () => {
  const outDir = await tmpDir();
  await writeFile(new URL('cards.json', outDir), `${JSON.stringify({ count: 100, cards: [] })}\n`);
  await assert.rejects(run(base(outDir)), /16 cards vs previous 100/);
  await writeFile(new URL('cards.json', outDir), '{oops');
  await assert.rejects(run(base(outDir)), /previous cards\.json is unreadable/);
});
test('run : une source en échec → rejet, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const broken = async (url) => (url.endsWith('pullRates.json') ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await assert.rejects(run(base(outDir, { fetchImpl: broken })), /HTTP 404.*pullRates\.json/);
  assert.deepEqual(await readdir(outDir), []);
});
```

- [ ] **Step 3: Lancer** — `node --test ptcgp/scripts/fetch-ptcgp.test.mjs` → FAIL.

- [ ] **Step 4: Implémenter**

`ptcgp/scripts/fetch-ptcgp.mjs` :
```js
// ptcgp/scripts/fetch-ptcgp.mjs - régénère ptcgp/data/cards.json + sets.json.
// Données : flibustier/pokemon-tcg-pocket-database (MIT). Images : sonde TCGdex puis Limitless (1 carte par extension).
// Usage : node ptcgp/scripts/fetch-ptcgp.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchExport, DEFAULT_UA } from '../../fgo/scripts/lib/atlas.mjs';
import { flattenSets, buildCards, buildSets } from './lib/normalize.mjs';
import { probeCandidates } from '../js/images.mjs';

export const FLIB = 'https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/';
export const SOURCES = {
  cardsExtra: 'cards.extra.json', cardsFr: 'cards.fr.json', sets: 'sets.json', pullRates: 'pullRates.json', rarities: 'rarities.json',
};
const SOURCE_LABEL = 'flibustier/pokemon-tcg-pocket-database (MIT) ; images TCGdex / Limitless TCG';

export async function probeImage(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(20000) });
    return !!res.ok;
  } catch {
    return false;
  }
}

async function previousCount(url) {
  let text;
  try {
    text = await readFile(url, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  let prev;
  try {
    prev = JSON.parse(text);
  } catch (err) {
    throw new Error(`[fetch-ptcgp] refusing to write: previous cards.json is unreadable (${err.message}) — fix or delete it`);
  }
  if (typeof prev?.count !== 'number') {
    throw new Error('[fetch-ptcgp] refusing to write: previous cards.json is unreadable (no numeric count) — fix or delete it');
  }
  return prev.count;
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  minCards = 4000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
  warn = (msg) => console.warn(msg),
} = {}) {
  const opts = { fetchImpl, expect: 'any' };
  if (sleepImpl) opts.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) opts.pauseMs = pauseMs;

  const raw = {};
  for (const [key, file] of Object.entries(SOURCES)) raw[key] = await fetchExport(FLIB + file, opts);

  const flat = flattenSets(raw.sets);
  const cards = buildCards(raw.cardsExtra, raw.cardsFr, flat);
  const images = new Map();
  for (const s of flat) {
    for (const cand of probeCandidates(s.code)) {
      if (await probeImage(cand.url, fetchImpl)) { images.set(s.code, { source: cand.source, set: cand.set }); break; }
    }
    if (!images.has(s.code)) warn(`[fetch-ptcgp] aucune image trouvée pour ${s.code} — vignettes de repli`);
  }
  const sets = buildSets(flat, raw.pullRates, images);

  const cardsUrl = new URL('cards.json', outDir);
  const setsUrl = new URL('sets.json', outDir);
  if (cards.length < minCards) {
    throw new Error(`[fetch-ptcgp] refusing to write: only ${cards.length} cards (floor ${minCards}) — likely a partial source`);
  }
  const prev = await previousCount(cardsUrl);
  if (prev !== null && cards.length < prev * maxDropRatio) {
    throw new Error(`[fetch-ptcgp] refusing to write: ${cards.length} cards vs previous ${prev} (> ${Math.round((1 - maxDropRatio) * 100)}% drop)`);
  }

  const generatedAt = now().toISOString();
  const cardsCatalog = { generatedAt, source: SOURCE_LABEL, count: cards.length, cards };
  const setsCatalog = { generatedAt, source: SOURCE_LABEL, rarities: raw.rarities, sets };
  await writeFile(cardsUrl, `${JSON.stringify(cardsCatalog, null, 2)}\n`, 'utf8');
  await writeFile(setsUrl, `${JSON.stringify(setsCatalog, null, 2)}\n`, 'utf8');
  return { cards: cardsCatalog, sets: setsCatalog };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    ({ cards, sets }) => console.log(`[fetch-ptcgp] ${cards.count} cartes, ${sets.sets.length} extensions écrites dans ptcgp/data/`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
```

- [ ] **Step 5: Lancer** — `node --test ptcgp/scripts/fetch-ptcgp.test.mjs` → PASS (6 tests).

- [ ] **Step 6: Workflow**

`.github/workflows/update-ptcgp.yml` (copie de `update-fgo.yml` adaptée) :
```yaml
name: Update PTCGP catalog

on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 3"  # mercredis 06:00 UTC (FEH : lundi, FGO : mardi)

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
        run: node ptcgp/scripts/fetch-ptcgp.mjs

      - name: Commit if changed
        run: |
          if ! git diff --quiet -I'"generatedAt":' -- ptcgp/data/cards.json ptcgp/data/sets.json; then
            git config user.name "ptcgp-bot"
            git config user.email "ptcgp-bot@users.noreply.github.com"
            git add ptcgp/data/cards.json ptcgp/data/sets.json
            git commit -m "chore: update ptcgp catalog ($(date -u +%F))"
            git push
          else
            echo "No substantive catalog changes."
          fi
```

- [ ] **Step 7: Suite + commit** — `node --test` → `# pass 279`, `# fail 0`.

```bash
git add fgo/scripts/lib/atlas.mjs fgo/scripts/lib/atlas.test.mjs ptcgp/scripts/fetch-ptcgp.mjs ptcgp/scripts/fetch-ptcgp.test.mjs .github/workflows/update-ptcgp.yml
git commit -m "feat(ptcgp): script fetch-ptcgp (cartes, extensions, sondes d'images) + MAJ hebdo

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

(La génération réelle `node ptcgp/scripts/fetch-ptcgp.mjs` et le commit de `ptcgp/data/*.json` sont faits par le contrôleur après la revue.)

---

### Task 3: `ptcgp/js/collection.mjs`

**Files:**
- Create: `ptcgp/js/collection.mjs`, `ptcgp/js/collection.test.mjs`

**Interfaces:**
- Produces (pur, immuable) : `MAX_COPIES = 99`, `emptyCollection(today?)` → `{ version: 1, updated, cards: {}, wanted: {} }`, `clampCount(n) → 0..99`, `migratePtcgpCollection(raw)`, `setCount(col, id, n)` (n ≤ 0 → supprime), `addCopy(col, id)`, `removeCopy(col, id)`, `setWanted(col, id, on)`, `setWantedPriority(col, id, 'high'|'normal')`, `setWantedNote(col, id, note)`, `ownedIds(col) → Set<string>`. Toute fonction qui ne change rien renvoie le même objet.

- [ ] **Step 1: Tests (échec attendu)**

`ptcgp/js/collection.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COPIES, emptyCollection, clampCount, migratePtcgpCollection, setCount, addCopy, removeCopy,
  setWanted, setWantedPriority, setWantedNote, ownedIds,
} from './collection.mjs';

test('emptyCollection / clampCount', () => {
  assert.equal(MAX_COPIES, 99);
  assert.deepEqual(emptyCollection('2026-12-01'), { version: 1, updated: '2026-12-01', cards: {}, wanted: {} });
  assert.equal(clampCount(3.7), 3);
  assert.equal(clampCount(-2), 0);
  assert.equal(clampCount(500), 99);
  assert.equal(clampCount('x'), 0);
});
test('migratePtcgpCollection : tolère null, retire les 0, borne, normalise wanted', () => {
  assert.deepEqual(Object.keys(migratePtcgpCollection(null)), ['version', 'updated', 'cards', 'wanted']);
  const m = migratePtcgpCollection({ cards: { 'A1-001': 7, 'A1-002': 0, 'A1-004': 150, bad: 'x' }, wanted: { 'A1-284': true, x: { priority: 'urgent', note: 3 } } });
  assert.deepEqual(m.cards, { 'A1-001': 7, 'A1-004': 99 });
  assert.deepEqual(m.wanted['A1-284'], { priority: 'normal', note: '' });
  assert.deepEqual(m.wanted.x, { priority: 'normal', note: '' });
  assert.deepEqual(migratePtcgpCollection({ cards: [1, 2] }).cards, { 0: 1, 1: 2 });
});
test('setCount / addCopy / removeCopy : immuables', () => {
  const c0 = emptyCollection();
  const c1 = addCopy(c0, 'A1-001');
  assert.deepEqual(c0.cards, {});
  assert.equal(c1.cards['A1-001'], 1);
  const c2 = addCopy(addCopy(c1, 'A1-001'), 'A1-001');
  assert.equal(c2.cards['A1-001'], 3);
  assert.equal(removeCopy(c2, 'A1-001').cards['A1-001'], 2);
  assert.deepEqual(removeCopy(c1, 'A1-001').cards, {});
  assert.equal(removeCopy(c0, 'A1-001'), c0, 'rien à retirer → même objet');
  assert.equal(setCount(c1, 'A1-001', 1), c1, 'inchangé → même objet');
  assert.deepEqual(setCount(c1, 'A1-001', 0).cards, {});
  assert.equal(setCount(c0, 'A1-002', 120).cards['A1-002'], 99);
  assert.equal(addCopy(setCount(c0, 'A1-002', 99), 'A1-002').cards['A1-002'], 99);
});
test('wishlist et ownedIds', () => {
  let c = setWanted(emptyCollection(), 'A1-284', true);
  assert.deepEqual(c.wanted['A1-284'], { priority: 'normal', note: '' });
  assert.equal(setWanted(c, 'A1-284', true), c);
  c = setWantedNote(setWantedPriority(c, 'A1-284', 'high'), 'A1-284', 'couronne');
  assert.deepEqual(c.wanted['A1-284'], { priority: 'high', note: 'couronne' });
  assert.equal(setWantedPriority(c, 'A1-284', 'urgent'), c);
  assert.deepEqual(setWanted(c, 'A1-284', false).wanted, {});
  assert.deepEqual([...ownedIds(addCopy(addCopy(emptyCollection(), 'B'), 'A'))].sort(), ['A', 'B']);
});
```

- [ ] **Step 2: Lancer** — `node --test ptcgp/js/collection.test.mjs` → FAIL.

- [ ] **Step 3: Implémenter**

`ptcgp/js/collection.mjs` :
```js
// ptcgp/js/collection.mjs - collection TCG Pocket : nombre d'exemplaires par carte + wishlist. Pur, immuable.

export const MAX_COPIES = 99;
const PRIORITIES = new Set(['high', 'normal']);
const todayIso = () => new Date().toISOString().slice(0, 10);

export function emptyCollection(today = todayIso()) {
  return { version: 1, updated: today, cards: {}, wanted: {} };
}

export function clampCount(n) {
  const i = Math.floor(Number(n));
  if (!Number.isFinite(i) || i < 0) return 0;
  return Math.min(MAX_COPIES, i);
}

function normWanted(w) {
  const o = w && typeof w === 'object' ? w : {};
  return { priority: PRIORITIES.has(o.priority) ? o.priority : 'normal', note: typeof o.note === 'string' ? o.note : '' };
}

const asObject = (v) => (v && typeof v === 'object' ? v : {});

export function migratePtcgpCollection(raw) {
  const r = asObject(raw);
  const cards = {};
  for (const [id, n] of Object.entries(asObject(r.cards))) {
    const c = clampCount(n);
    if (c > 0) cards[id] = c;
  }
  return {
    version: 1,
    updated: typeof r.updated === 'string' ? r.updated : todayIso(),
    cards,
    wanted: Object.fromEntries(Object.entries(asObject(r.wanted)).map(([id, w]) => [id, normWanted(w)])),
  };
}

const without = (obj, k) => {
  const { [k]: _drop, ...rest } = obj;
  return rest;
};

export function setCount(col, id, n) {
  const c = clampCount(n);
  const cur = col.cards[id] || 0;
  if (c === cur) return col;
  return { ...col, cards: c > 0 ? { ...col.cards, [id]: c } : without(col.cards, id) };
}

export const addCopy = (col, id) => setCount(col, id, (col.cards[id] || 0) + 1);
export const removeCopy = (col, id) => setCount(col, id, (col.cards[id] || 0) - 1);

export function setWanted(col, id, on) {
  const has = !!col.wanted[id];
  if (on === has) return col;
  return { ...col, wanted: on ? { ...col.wanted, [id]: normWanted({}) } : without(col.wanted, id) };
}

export function setWantedPriority(col, id, priority) {
  const cur = col.wanted[id];
  if (!cur || !PRIORITIES.has(priority) || cur.priority === priority) return col;
  return { ...col, wanted: { ...col.wanted, [id]: { ...cur, priority } } };
}

export function setWantedNote(col, id, note) {
  const cur = col.wanted[id];
  if (!cur) return col;
  return { ...col, wanted: { ...col.wanted, [id]: { ...cur, note: String(note ?? '') } } };
}

export const ownedIds = (col) => new Set(Object.keys(col.cards));
```

- [ ] **Step 4: Lancer** — → PASS (4 tests).
- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 283`.

```bash
git add ptcgp/js/collection.mjs ptcgp/js/collection.test.mjs
git commit -m "feat(ptcgp): modèle de collection (exemplaires, wishlist, mutations immuables)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 4: `ptcgp/js/sheet-import.mjs` (import du Google Sheet)

**Files:**
- Create: `ptcgp/js/sheet-import.mjs`, `ptcgp/js/sheet-import.test.mjs`

**Interfaces:**
- Consumes: `PROMO_TAB` (Task 1).
- Produces :
  - `sheetIdFromUrl(url) → string | null`
  - `tabNameFor(code) → string` (`PROMO-A` → `P-A`)
  - `csvUrl(id, tab) → string` (gviz, `tqx=out:csv&headers=0&sheet=<tab encodé>`)
  - `parseCsv(text) → string[][]` (RFC 4180 : guillemets, `""`, virgules et retours à la ligne dans les champs)
  - `parseSetTab(rows, setCode) → [{ id, count }]`. Seules les lignes de l'extension `setCode` sont gardées. `count` = max(n, 1) si la colonne A vaut TRUE, 0 sinon. `n` est lu dans la colonne qui suit l'en-tête `Max`, cherché dans les 3 premières lignes.
  - `importSheet({ url, setCodes, fetchImpl, catalogIds }) → Promise<{ cards: {id: count}, missingTabs: string[], read: number, unknown: number }>`. Erreurs levées : `Error('sheet.badUrl')` (lien invalide), `Error('sheet.private')` (Google renvoie une page HTML, le tableur n'est pas partagé), `Error('sheet.network')` (échec réseau).

- [ ] **Step 1: Tests (échec attendu)**

`ptcgp/js/sheet-import.test.mjs` :
```js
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
  await assert.rejects(importSheet({ url: `https://docs.google.com/spreadsheets/d/${ID}/`, setCodes: ['A1'], fetchImpl: down }), /sheet\.network/);
});
```

- [ ] **Step 2: Lancer** — `node --test ptcgp/js/sheet-import.test.mjs` → FAIL.

- [ ] **Step 3: Implémenter**

`ptcgp/js/sheet-import.mjs` :
```js
// ptcgp/js/sheet-import.mjs - import unique depuis le Google Sheet « PTCGP Tracking » (un onglet par extension).
// Lecture via l'export CSV public de Google (gviz) : le tableur doit être partagé « toute personne disposant du lien ».
import { PROMO_TAB } from '../scripts/lib/normalize.mjs';

const TAB_TO_SET = Object.fromEntries(Object.entries(PROMO_TAB).map(([set, tab]) => [tab, set]));

export function sheetIdFromUrl(url) {
  const m = String(url ?? '').match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : null;
}

export const tabNameFor = (code) => PROMO_TAB[code] ?? code;
export const csvUrl = (id, tab) => `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}`;

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const ID_RE = /^([A-Za-z0-9-]+)\s+(\d{1,3})$/;

export function parseSetTab(rows, setCode) {
  const header = rows.slice(0, 3).find((r) => r.some((c) => c.trim() === 'Max'));
  const countCol = header ? header.findIndex((c) => c.trim() === 'Max') + 1 : -1;
  const out = [];
  for (const r of rows) {
    const m = ID_RE.exec((r[1] ?? '').trim());
    if (!m) continue;
    const set = TAB_TO_SET[m[1]] ?? m[1];
    if (set !== setCode) continue;
    const owned = (r[0] ?? '').trim().toUpperCase() === 'TRUE';
    const n = countCol >= 0 ? Number.parseInt(r[countCol] ?? '', 10) : Number.NaN;
    out.push({ id: `${set}-${m[2].padStart(3, '0')}`, count: owned ? Math.max(1, Number.isFinite(n) ? n : 0) : 0 });
  }
  return out;
}

export async function importSheet({ url, setCodes, fetchImpl = globalThis.fetch, catalogIds = new Set() }) {
  const id = sheetIdFromUrl(url);
  if (!id) throw new Error('sheet.badUrl');
  const cards = {};
  const missingTabs = [];
  let read = 0;
  for (const code of setCodes) {
    let res;
    try {
      res = await fetchImpl(csvUrl(id, tabNameFor(code)));
    } catch {
      throw new Error('sheet.network');
    }
    if (!res.ok) { missingTabs.push(code); continue; }
    const text = await res.text();
    if (/^\s*(<!doctype|<html)/i.test(text)) throw new Error('sheet.private');
    const rows = parseSetTab(parseCsv(text), code);
    if (!rows.length) { missingTabs.push(code); continue; }
    for (const row of rows) {
      read += 1;
      if (row.count > 0) cards[row.id] = Math.min(99, row.count);
    }
  }
  const unknown = Object.keys(cards).filter((k) => !catalogIds.has(k)).length;
  return { cards, missingTabs, read, unknown };
}
```

- [ ] **Step 4: Lancer** — → PASS (8 tests). Si un compte de lignes diffère, afficher les lignes de la fixture concernée avec `parseCsv` et le signaler. **Ne pas modifier la fixture.**
- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 291`.

```bash
git add ptcgp/js/sheet-import.mjs ptcgp/js/sheet-import.test.mjs
git commit -m "feat(ptcgp): import depuis le Google Sheet « PTCGP Tracking » (CSV public)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 5: `ptcgp/js/boosters.mjs` (booster le plus rentable)

**Files:**
- Create: `ptcgp/js/boosters.mjs`, `ptcgp/js/boosters.test.mjs`

**Interfaces:**
- Consumes: `RARITY_ORDER` (Task 1).
- Produces :
  - `boosterStats(cards, set, owned: Set<string>) → [{ pack, cards, missing, expectedNew: number|null, pAny: number|null }]`. Tri : `expectedNew` décroissant (null en dernier), puis `missing` décroissant, puis nom. Le calcul suit la spec §5. Les poids des types de pack sont `appearance_rate / Σ appearance_rate`. Les raretés absentes du booster et les codes « foil » sont ignorés.
  - `setCompletion(cards, code, owned) → { owned, total, byRarity: [{ rarity, owned, total }] }` (raretés dans l'ordre `RARITY_ORDER`, seulement celles présentes).

- [ ] **Step 1: Tests (échec attendu)**

`ptcgp/js/boosters.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boosterStats, setCompletion } from './boosters.mjs';

const card = (id, rarity, packs, set = 'X') => ({ id, set, rarity, packs });
const SET = {
  code: 'X', packs: ['P', 'Q'],
  pullRates: { Regular: { appearance_rate: 100, slots: { 1: { C: 100 }, 2: { U: 50, C: 50 } } } },
};
const CARDS = [card('c1', 'C', ['P']), card('c2', 'C', ['P']), card('u1', 'U', ['P']), card('c3', 'C', ['Q']), card('y1', 'C', ['P'], 'Y')];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≉ ${b}`);

test('boosterStats : cartes nouvelles attendues et probabilité d\'au moins une', () => {
  const [q, p] = boosterStats(CARDS, SET, new Set(['c1']));
  assert.equal(q.pack, 'Q');
  close(q.expectedNew, 1.5);
  close(q.pAny, 1);
  assert.deepEqual([q.cards, q.missing], [1, 1]);
  assert.equal(p.pack, 'P');
  close(p.expectedNew, 1.25);
  close(p.pAny, 0.875);
  assert.deepEqual([p.cards, p.missing], [3, 2]);
});
test('boosterStats : types de pack pondérés, cartes « All »', () => {
  const set = {
    code: 'X', packs: ['P'],
    pullRates: {
      Regular: { appearance_rate: 75, slots: { 1: { C: 100 } } },
      Rare: { appearance_rate: 25, slots: { 1: { UR: 100 } } },
    },
  };
  const cards = [card('c1', 'C', ['P']), card('ur', 'UR', ['All'])];
  const [p] = boosterStats(cards, set, new Set(['c1']));
  close(p.expectedNew, 0.25);
  close(p.pAny, 0.25);
  assert.equal(p.cards, 2);
});
test('boosterStats : sans taux de tirage → null, tri par cartes manquantes', () => {
  const res = boosterStats(CARDS, { code: 'X', packs: ['P', 'Q'], pullRates: null }, new Set());
  assert.deepEqual(res.map((r) => [r.pack, r.missing, r.expectedNew, r.pAny]), [['P', 3, null, null], ['Q', 1, null, null]]);
});
test('boosterStats : tout possédé → 0', () => {
  const [q] = boosterStats(CARDS, SET, new Set(['c3']));
  assert.equal(q.pack, 'P');
  const qq = boosterStats(CARDS, SET, new Set(['c3'])).find((r) => r.pack === 'Q');
  close(qq.expectedNew, 0);
  close(qq.pAny, 0);
});
test('setCompletion : total et par rareté dans l\'ordre', () => {
  assert.deepEqual(setCompletion(CARDS, 'X', new Set(['c1', 'u1'])), {
    owned: 2, total: 4,
    byRarity: [{ rarity: 'C', owned: 1, total: 3 }, { rarity: 'U', owned: 1, total: 1 }],
  });
});
```

- [ ] **Step 2: Lancer** — `node --test ptcgp/js/boosters.test.mjs` → FAIL.

- [ ] **Step 3: Implémenter**

`ptcgp/js/boosters.mjs` :
```js
// ptcgp/js/boosters.mjs - complétion d'une extension et « booster le plus rentable ». Pur.
// Pour chaque emplacement : P(carte nouvelle) = Σ_rareté taux% × (manquantes / cartes de cette rareté dans le booster).
import { RARITY_ORDER } from '../scripts/lib/normalize.mjs';

const inPack = (c, pack) => c.packs.includes(pack) || c.packs.includes('All');

export function boosterStats(cards, set, owned) {
  const inSet = cards.filter((c) => c.set === set.code);
  const types = Object.values(set.pullRates || {});
  const totalRate = types.reduce((a, t) => a + (t.appearance_rate || 0), 0);
  const stats = (set.packs || []).map((pack) => {
    const pool = inSet.filter((c) => inPack(c, pack));
    const n = {};
    const m = {};
    for (const c of pool) {
      n[c.rarity] = (n[c.rarity] || 0) + 1;
      if (!owned.has(c.id)) m[c.rarity] = (m[c.rarity] || 0) + 1;
    }
    const missing = Object.values(m).reduce((a, b) => a + b, 0);
    let expectedNew = null;
    let pAny = null;
    if (types.length && totalRate > 0) {
      expectedNew = 0;
      pAny = 0;
      for (const t of types) {
        const w = (t.appearance_rate || 0) / totalRate;
        let e = 0;
        let none = 1;
        for (const slot of Object.values(t.slots || {})) {
          let p = 0;
          for (const [r, pct] of Object.entries(slot)) if (n[r]) p += (pct / 100) * ((m[r] || 0) / n[r]);
          e += p;
          none *= 1 - p;
        }
        expectedNew += w * e;
        pAny += w * (1 - none);
      }
    }
    return { pack, cards: pool.length, missing, expectedNew, pAny };
  });
  return stats.sort((a, b) => (b.expectedNew ?? -1) - (a.expectedNew ?? -1)
    || b.missing - a.missing || a.pack.localeCompare(b.pack));
}

export function setCompletion(cards, code, owned) {
  const inSet = cards.filter((c) => c.set === code);
  const by = new Map();
  for (const c of inSet) {
    const e = by.get(c.rarity) || { rarity: c.rarity, owned: 0, total: 0 };
    e.total += 1;
    if (owned.has(c.id)) e.owned += 1;
    by.set(c.rarity, e);
  }
  const rank = (r) => { const i = RARITY_ORDER.indexOf(r); return i < 0 ? RARITY_ORDER.length : i; };
  return {
    owned: inSet.filter((c) => owned.has(c.id)).length,
    total: inSet.length,
    byRarity: [...by.values()].sort((a, b) => rank(a.rarity) - rank(b.rarity)),
  };
}
```

- [ ] **Step 4: Lancer** — → PASS (5 tests).
- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 296`.

```bash
git add ptcgp/js/boosters.mjs ptcgp/js/boosters.test.mjs
git commit -m "feat(ptcgp): booster le plus rentable + complétion par extension

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 6: `ptcgp/js/catalog-view.mjs` + `ptcgp/js/stats.mjs`

**Files:**
- Create: `ptcgp/js/catalog-view.mjs`, `ptcgp/js/catalog-view.test.mjs`, `ptcgp/js/stats.mjs`, `ptcgp/js/stats.test.mjs`

**Interfaces:**
- Consumes: `RARITY_ORDER` (Task 1).
- Produces (`catalog-view.mjs`) :
  - `CHIP_FACETS = ['set', 'pack', 'rarity', 'element', 'type']`
  - `ELEMENT_ORDER` (10 valeurs), `TYPE_ORDER = ['pokemon', 'supporter', 'item', 'tool', 'stadium', 'Fossil']`, `SORTS = ['id', 'name', 'rarity']`, `DEFAULT_DIR = { id: 'asc', name: 'asc', rarity: 'desc' }`
  - `RARITY_SYMBOL` (code → symboles), `raritySymbol(code) → string`
  - `selectedValues(v) → string[]`, `toggleValue(v, value) → string[]`, `parseSort(sort) → { key, dir }`
  - `facetOptions(cards, facet, sets) → string[]`
  - `filterCards(cards, { filters, query, status, owned, wanted }) → Card[]`. Facettes : OU à l'intérieur d'une facette, ET entre facettes. `pack` est multivalué, et une carte « All » correspond à tous les boosters. La recherche porte sur les noms FR et EN et sur l'id. Le statut vaut all, owned, missing ou wanted.
  - `sortCards(cards, sort, sets, lang) → Card[]` (copie).
- Produces (`stats.mjs`) : `completion(cards, owned, facet, order) → [{ value, owned, total }]` (multivalué), `copiesSummary(collection) → { distinct, copies, duplicates }`, `wishlistSummary(collection, owned) → { wanted, missing, high, normal }`.

- [ ] **Step 1: Tests (échec attendu)**

`ptcgp/js/catalog-view.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHIP_FACETS, ELEMENT_ORDER, TYPE_ORDER, SORTS, DEFAULT_DIR, raritySymbol, selectedValues, toggleValue,
  parseSort, facetOptions, filterCards, sortCards,
} from './catalog-view.mjs';

const SETS = [{ code: 'A1', packs: ['Charizard', 'Mewtwo', 'Pikachu'] }, { code: 'B4b', packs: ['Deluxe Pack Mega'] }];
const C = [
  { id: 'A1-001', set: 'A1', number: 1, name: { en: 'Bulbasaur', fr: 'Bulbizarre' }, rarity: 'C', packs: ['Mewtwo'], element: 'grass', type: 'pokemon' },
  { id: 'A1-033', set: 'A1', number: 33, name: { en: 'Charmander', fr: 'Salamèche' }, rarity: 'C', packs: ['Charizard'], element: 'fire', type: 'pokemon' },
  { id: 'A1-284', set: 'A1', number: 284, name: { en: 'Charizard ex', fr: 'Dracaufeu-ex' }, rarity: 'UR', packs: ['Charizard', 'Mewtwo', 'Pikachu'], element: 'fire', type: 'pokemon' },
  { id: 'A1-226', set: 'A1', number: 226, name: { en: 'Lt. Surge', fr: 'Major Bob' }, rarity: 'U', packs: ['Pikachu'], element: null, type: 'supporter' },
  { id: 'B4b-001', set: 'B4b', number: 1, name: { en: 'Bulbasaur', fr: 'Bulbizarre' }, rarity: 'C', packs: ['All'], element: 'grass', type: 'pokemon' },
];
const ids = (l) => l.map((c) => c.id);

test('constantes et symboles', () => {
  assert.deepEqual(CHIP_FACETS, ['set', 'pack', 'rarity', 'element', 'type']);
  assert.equal(ELEMENT_ORDER.length, 10);
  assert.equal(TYPE_ORDER[0], 'pokemon');
  assert.deepEqual(SORTS, ['id', 'name', 'rarity']);
  assert.deepEqual(DEFAULT_DIR, { id: 'asc', name: 'asc', rarity: 'desc' });
  assert.equal(raritySymbol('RR'), '◆◆◆◆');
  assert.equal(raritySymbol('SAR'), '★★');
  assert.equal(raritySymbol('UR'), '♛');
  assert.equal(raritySymbol('ZZ'), 'ZZ');
  assert.deepEqual(toggleValue(['A1'], 'B4b'), ['A1', 'B4b']);
  assert.deepEqual(selectedValues('A1'), ['A1']);
  assert.deepEqual(parseSort('rarity'), { key: 'rarity', dir: 'desc' });
  assert.deepEqual(parseSort('bad'), { key: 'id', dir: 'asc' });
});
test('facetOptions : ordre des extensions, boosters, raretés, éléments', () => {
  assert.deepEqual(facetOptions(C, 'set', SETS), ['A1', 'B4b']);
  assert.deepEqual(facetOptions(C, 'pack', SETS), ['Charizard', 'Mewtwo', 'Pikachu']);
  assert.deepEqual(facetOptions(C, 'rarity', SETS), ['C', 'U', 'UR']);
  assert.deepEqual(facetOptions(C, 'element', SETS), ['grass', 'fire']);
  assert.deepEqual(facetOptions(C, 'type', SETS), ['pokemon', 'supporter']);
});
test('filterCards : facettes, boosters (All), recherche FR/EN/id, statut', () => {
  assert.deepEqual(ids(filterCards(C, { filters: { set: ['A1'], element: ['fire'] } })), ['A1-033', 'A1-284']);
  assert.deepEqual(ids(filterCards(C, { filters: { pack: ['Pikachu'] } })), ['A1-284', 'A1-226', 'B4b-001']);
  assert.deepEqual(ids(filterCards(C, { filters: { rarity: ['UR', 'U'] } })), ['A1-284', 'A1-226']);
  assert.deepEqual(ids(filterCards(C, { query: 'salameche' })), ['A1-033']);
  assert.deepEqual(ids(filterCards(C, { query: 'charizard' })), ['A1-284']);
  assert.deepEqual(ids(filterCards(C, { query: 'b4b-0' })), ['B4b-001']);
  const owned = new Set(['A1-001']);
  assert.deepEqual(ids(filterCards(C, { status: 'owned', owned })), ['A1-001']);
  assert.equal(filterCards(C, { status: 'missing', owned }).length, 4);
  assert.deepEqual(ids(filterCards(C, { status: 'wanted', wanted: new Set(['A1-284']) })), ['A1-284']);
});
test('sortCards : n° (ordre des extensions), nom selon la langue, rareté', () => {
  assert.deepEqual(ids(sortCards(C, 'id-asc', SETS, 'fr')), ['A1-001', 'A1-033', 'A1-226', 'A1-284', 'B4b-001']);
  assert.deepEqual(ids(sortCards(C, 'id-desc', SETS, 'fr')).slice(0, 2), ['B4b-001', 'A1-284']);
  assert.deepEqual(ids(sortCards(C, 'name-asc', SETS, 'fr')), ['A1-001', 'B4b-001', 'A1-284', 'A1-226', 'A1-033']);
  assert.deepEqual(ids(sortCards(C, 'name-asc', SETS, 'en')).slice(0, 2), ['A1-001', 'B4b-001']);
  assert.deepEqual(ids(sortCards(C, 'rarity-desc', SETS, 'fr'))[0], 'A1-284');
});
```

`ptcgp/js/stats.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { completion, copiesSummary, wishlistSummary } from './stats.mjs';

test('completion : facette simple et multivaluée', () => {
  const cards = [{ id: 'a', set: 'A1', packs: ['P', 'Q'] }, { id: 'b', set: 'A1', packs: ['P'] }, { id: 'c', set: 'B1', packs: [] }];
  assert.deepEqual(completion(cards, new Set(['a']), 'set', ['A1', 'B1']), [
    { value: 'A1', owned: 1, total: 2 }, { value: 'B1', owned: 0, total: 1 },
  ]);
  assert.deepEqual(completion(cards, new Set(['a']), 'pack', ['Q', 'P']), [
    { value: 'Q', owned: 1, total: 1 }, { value: 'P', owned: 1, total: 2 },
  ]);
});
test('copiesSummary / wishlistSummary', () => {
  assert.deepEqual(copiesSummary({ cards: { a: 3, b: 1 } }), { distinct: 2, copies: 4, duplicates: 2 });
  const col = { cards: { a: 1 }, wanted: { a: { priority: 'high' }, z: { priority: 'normal' } } };
  assert.deepEqual(wishlistSummary(col, new Set(['a'])), { wanted: 2, missing: 1, high: 1, normal: 1 });
});
```

- [ ] **Step 2: Lancer** — `node --test ptcgp/js/catalog-view.test.mjs ptcgp/js/stats.test.mjs` → FAIL.

- [ ] **Step 3: Implémenter**

`ptcgp/js/catalog-view.mjs` :
```js
// ptcgp/js/catalog-view.mjs - facettes, filtres et tri du catalogue TCG Pocket. Pur, sans DOM.
import { RARITY_ORDER } from '../scripts/lib/normalize.mjs';

export const CHIP_FACETS = ['set', 'pack', 'rarity', 'element', 'type'];
export const ELEMENT_ORDER = ['grass', 'fire', 'water', 'lightning', 'psychic', 'fighting', 'darkness', 'metal', 'dragon', 'colorless'];
export const TYPE_ORDER = ['pokemon', 'supporter', 'item', 'tool', 'stadium', 'Fossil'];
export const SORTS = ['id', 'name', 'rarity'];
export const DEFAULT_DIR = { id: 'asc', name: 'asc', rarity: 'desc' };

export const RARITY_SYMBOL = {
  C: '◆', U: '◆◆', R: '◆◆◆', RR: '◆◆◆◆', AR: '★', SR: '★★', SAR: '★★', IM: '★★★', UR: '♛', S: '✦', SSR: '✦✦', AN: '✧',
};
export const raritySymbol = (code) => RARITY_SYMBOL[code] ?? String(code ?? '');

export function selectedValues(v) {
  if (Array.isArray(v)) return v.filter((x) => x != null && x !== '').map(String);
  return v == null || v === '' ? [] : [String(v)];
}
export function toggleValue(v, value) {
  const cur = selectedValues(v);
  const s = String(value);
  return cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
}

export function parseSort(sort) {
  const [key, dir] = String(sort || '').split('-');
  if (!SORTS.includes(key)) return { key: 'id', dir: 'asc' };
  return { key, dir: dir === 'asc' || dir === 'desc' ? dir : DEFAULT_DIR[key] };
}

const valuesOf = (c, facet) => (facet === 'pack' ? c.packs : [c[facet]]).filter((v) => v != null && v !== 'All');

export function facetOptions(cards, facet, sets) {
  const present = new Set(cards.flatMap((c) => valuesOf(c, facet)));
  let order = [];
  if (facet === 'set') order = sets.map((s) => s.code);
  else if (facet === 'pack') order = [...new Set(sets.flatMap((s) => s.packs))];
  else if (facet === 'rarity') order = RARITY_ORDER;
  else if (facet === 'element') order = ELEMENT_ORDER;
  else if (facet === 'type') order = TYPE_ORDER;
  const extra = [...present].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => present.has(v)), ...extra];
}

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterCards(cards, {
  filters = {}, query = '', status = 'all', owned = new Set(), wanted = new Set(),
} = {}) {
  const q = fold(query).trim();
  return cards.filter((c) => {
    for (const f of CHIP_FACETS) {
      const vals = selectedValues(filters[f]);
      if (!vals.length) continue;
      if (f === 'pack') {
        if (!c.packs.includes('All') && !vals.some((v) => c.packs.includes(v))) return false;
      } else if (!vals.includes(String(c[f]))) return false;
    }
    if (status === 'owned' && !owned.has(c.id)) return false;
    if (status === 'missing' && owned.has(c.id)) return false;
    if (status === 'wanted' && !wanted.has(c.id)) return false;
    if (q && ![c.name?.fr, c.name?.en, c.id].some((v) => fold(v).includes(q))) return false;
    return true;
  });
}

export function sortCards(cards, sort, sets, lang = 'fr') {
  const { key, dir } = parseSort(sort);
  const order = new Map(sets.map((s, i) => [s.code, i]));
  const pos = (c) => (order.get(c.set) ?? 999) * 10000 + c.number;
  const rank = (r) => { const i = RARITY_ORDER.indexOf(r); return i < 0 ? RARITY_ORDER.length : i; };
  const name = (c) => (lang === 'en' ? c.name.en : c.name.fr) ?? '';
  const cmp = {
    id: (a, b) => pos(a) - pos(b),
    name: (a, b) => name(a).localeCompare(name(b)),
    rarity: (a, b) => rank(a.rarity) - rank(b.rarity),
  }[key];
  const sign = dir === 'asc' ? 1 : -1;
  return cards.slice().sort((a, b) => sign * cmp(a, b) || pos(a) - pos(b));
}
```

`ptcgp/js/stats.mjs` :
```js
// ptcgp/js/stats.mjs - agrégats de l'onglet Stats TCG Pocket. Pur.

export function completion(cards, owned, facet, order = []) {
  const total = new Map();
  const own = new Map();
  for (const c of cards) {
    for (const v of Array.isArray(c[facet]) ? c[facet] : [c[facet]]) {
      total.set(v, (total.get(v) || 0) + 1);
      if (owned.has(c.id)) own.set(v, (own.get(v) || 0) + 1);
    }
  }
  const extra = [...total.keys()].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => total.has(v)), ...extra].map((v) => ({ value: v, owned: own.get(v) || 0, total: total.get(v) }));
}

export function copiesSummary(collection) {
  const counts = Object.values(collection.cards || {});
  const copies = counts.reduce((a, b) => a + b, 0);
  return { distinct: counts.length, copies, duplicates: counts.reduce((a, n) => a + Math.max(0, n - 1), 0) };
}

export function wishlistSummary(collection, owned) {
  const ws = Object.entries(collection.wanted || {});
  const high = ws.filter(([, w]) => w.priority === 'high').length;
  return { wanted: ws.length, missing: ws.filter(([id]) => !owned.has(id)).length, high, normal: ws.length - high };
}
```

- [ ] **Step 4: Lancer** — → PASS (4 + 2 tests).

Note de tri : `name-asc` en FR donne `Bulbizarre` (A1-001), `Bulbizarre` (B4b-001), `Dracaufeu-ex`, `Major Bob`, `Salamèche`. Les ex-æquo sont départagés par la position dans le catalogue. Si l'ordre `localeCompare` diffère sur la machine, recopier la sortie réelle dans le rapport, sans modifier l'attente en silence.

- [ ] **Step 5: Suite + commit** — `node --test` → `# pass 302`.

```bash
git add ptcgp/js/catalog-view.mjs ptcgp/js/catalog-view.test.mjs ptcgp/js/stats.mjs ptcgp/js/stats.test.mjs
git commit -m "feat(ptcgp): facettes, filtres, tri et agrégats de stats

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```
