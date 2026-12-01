# Plan 2a — FGO : données + collection + compatibilité fategc — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produire le catalogue FGO (`fgo/data/servants.json`, `fgo/data/ces.json`) depuis Atlas Academy avec mise à jour hebdo, et les modules purs de collection FGO + conversion fategc.com, sans aucune interface (l'UI est le Plan 2b).

**Architecture:** Même découpage que FEH : `fgo/scripts/lib/` (purs : client HTTP Atlas, normalisation), `fgo/scripts/fetch-fgo.mjs` (orchestrateur à dépendances injectables + garde-fous), `fgo/js/` (purs, utilisés plus tard par l'appli : `collection.mjs`, `fategc.mjs`). Tout est testé avec `node:test` sur des fixtures réelles réduites, déjà commitées.

**Tech Stack:** Node ≥ 20 (`fetch`, `node:fs/promises`, `node:test`), aucune dépendance npm, GitHub Actions.

Spec : `docs/superpowers/specs/2026-12-01-mobile-companion-design.md` §5 (données), §6 + §6.1 (collection, fategc), §8 (Action), §9 (erreurs), §10 (tests).

## Global Constraints

- **Aucune dépendance npm, aucun build.** Seulement `node:*` built-ins.
- Chemins de fichiers des scripts résolus via `new URL('../data/…', import.meta.url)` (comme FEH) → indépendants du répertoire courant.
- **Ids** : `id` du catalogue = `collectionNo` (nombre). Dans la collection, les clés d'objet sont des **chaînes** (`"413"`) ; toute fonction qui reçoit un id accepte nombre ou chaîne et le convertit avec `String(id)`.
- Clé `localStorage` FGO : `fgo-collection-v1` (utilisée au Plan 2b ; rien à écrire ici).
- Champs servants de la collection : **exactement** les 18 noms fategc `level, npLevel, bond, hpFou, atkFou, skill1, skill2, skill3, append1, append2, append3, append4, append5, card1, card2, card3, card4, card5` + `ascension, grails, costumes, date, goal`.
- Bornes : `npLevel` 1–5 · `level` 1–120 · `skill1..3` 1–10 · `append1..5` 0–10 · `card1..5` 0–500 par pas de 20 (arrondi vers le bas) · `bond` 0–15 · `hpFou`/`atkFou` 0–2000 · `ascension` 0–4 · `grails` 0–10. Valeur non numérique → défaut ; hors bornes → ramenée dans les bornes.
- Fixtures déjà commitées (ne pas les régénérer) : `fgo/scripts/fixtures/atlas-sample.json` (clés `servantsJP`, `servantsNA`, `cesJP`, `cesNA`) et `fgo/js/fixtures/fategc-sample.json`.
- Tests : `node --test` à la racine. Baseline au début de ce plan : **168 pass**. Ne doit jamais baisser.
- Commits `type(fgo): …` en français, terminés par `Co-Authored-By: <modèle> <noreply@anthropic.com>`. Stager les fichiers explicitement (pas `git add -A`).
- Branche : `feat/fgo-data`.

### Hors de ce plan (→ Plan 2b, interface)
`fgo/index.html` + `fgo/app.js` et les vues · `fgo/i18n/*` · `GAMES[fgo].ready = true` dans `shared/hub-counts.mjs` · décision sur les chaînes partagées (`action.export/import`, `import.*`, `status.*` → `shared/i18n`) · test i18n inter-couches (clés `data-i18n` de chaque `index.html` résolues par `mergeDicts(shared, jeu)`) · `unknownIds` avec ids numériques (passer `new Set(servants.map((s) => String(s.id)))`) · `shared/controls.mjs`.

## File Structure

```
fgo/scripts/lib/normalize.mjs (+ .test.mjs)   CREATE  Atlas → catalogue (servants, CE), overrides
fgo/scripts/lib/atlas.mjs (+ .test.mjs)       CREATE  téléchargement d'un export Atlas avec retry/timeout
fgo/scripts/fetch-fgo.mjs (+ .test.mjs)       CREATE  orchestrateur : 4 exports → servants.json + ces.json, garde-fous
fgo/data/servants.overrides.json              CREATE  { "add": [], "patch": {} }
fgo/data/servants.json, fgo/data/ces.json     CREATE  générés (Task 4)
fgo/js/collection.mjs (+ .test.mjs)           CREATE  collection FGO : forme, bornes, mutations immuables
fgo/js/fategc.mjs (+ .test.mjs)               CREATE  isFategc / fromFategc / toFategc
.github/workflows/update-fgo.yml              CREATE  MAJ hebdo
```

Valeurs réelles des fixtures utilisées par les tests (extraites des vrais exports du 2026-12-01) :

| collectionNo | type | className | gender | NP[0] | NA ? | costumes |
|---|---|---|---|---|---|---|
| 1 Mash Kyrielight | heroine | shielder | female | `"1"` support | oui | 9 (1er : `800130` « Swimsuit of Everlasting Summer ») |
| 10 Chevalier d'Eon | normal | saber | unknown | `"1"` support | oui | 0 |
| 11 Emiya | normal | archer | male | `"2"` attackEnemyAll | oui | 1 (`200130` « Summer Casual ») |
| 83 Solomon | **enemyCollectionDetail** | loreGrandCaster | male | — | (oui) | 0 → **exclu** |
| 377 Sodom's Beast/Draco | normal | beast | female | `"1"` attackEnemyOne | oui | 0 |
| 413 Aozaki Aoko | normal | foreigner | female | `"1"` support | oui | 0 |
| 444 U-Olga Marie | normal | unBeastOlgaMarie | female | `"2"` attackEnemyAll | **non** | 1 (`4000130` « 地球大統領 ») |

CE : 1 Tenacity (normal, 1★, NA), 2 Meditation (normal, 1★, NA), 191 Crown of the Star (svtEquipFriendShip, 4★, NA), 2683 人理の徒 (normal, 5★, **pas NA**).

---

### Task 1: `fgo/scripts/lib/normalize.mjs`

**Files:**
- Create: `fgo/scripts/lib/normalize.mjs`, `fgo/scripts/lib/normalize.test.mjs`

**Interfaces:**
- Produces:
  - `CARD: { '1': 'arts', '2': 'buster', '3': 'quick' }`
  - `CLASS_ORDER: string[]` (15 groupes, ordre de facette)
  - `classGroup(className: string) → string`
  - `normGender(g) → 'female'|'male'|'other'`
  - `alignmentsOf(traits: {name}[]) → string[]`
  - `isPlayableServant(s) → boolean`, `isCe(e) → boolean`
  - `naNameMap(list: {collectionNo, name}[]) → Map<number, string>`
  - `normalizeServant(s, naNames: Map) → Servant` (forme §5.2 de la spec, 18 clés listées dans le test)
  - `normalizeCe(e, naNames: Map) → Ce` (`{ id, name, rarity, ceType, image, naAvailable }`)
  - `applyOverrides(items, overrides) → items` (`patch` par `String(id)`, puis `add` qui remplace si l'id existe)
  - `buildServants(jp, na, overrides = {}) → Servant[]` trié par `id`
  - `buildCes(jp, na) → Ce[]` trié par `id`

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/scripts/lib/normalize.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  CARD, CLASS_ORDER, classGroup, normGender, alignmentsOf, isPlayableServant, isCe,
  naNameMap, normalizeServant, normalizeCe, applyOverrides, buildServants, buildCes,
} from './normalize.mjs';

const fx = JSON.parse(await readFile(new URL('../fixtures/atlas-sample.json', import.meta.url), 'utf8'));
const byNo = (n) => fx.servantsJP.find((s) => s.collectionNo === n);
const naS = naNameMap(fx.servantsNA);
const naE = naNameMap(fx.cesNA);

test('CARD : ids de cartes Atlas', () => {
  assert.deepEqual(CARD, { 1: 'arts', 2: 'buster', 3: 'quick' });
});
test('CLASS_ORDER : 15 groupes, beast en dernier', () => {
  assert.equal(CLASS_ORDER.length, 15);
  assert.equal(CLASS_ORDER[0], 'saber');
  assert.equal(CLASS_ORDER.at(-1), 'beast');
});
test('classGroup : variantes de bête regroupées', () => {
  assert.equal(classGroup('saber'), 'saber');
  assert.equal(classGroup('beast'), 'beast');
  assert.equal(classGroup('beastIIIR'), 'beast');
  assert.equal(classGroup('unBeastOlgaMarie'), 'beast');
  assert.equal(classGroup('uOlgaMarieAquaCollection'), 'beast');
  assert.equal(classGroup('alterEgo'), 'alterEgo');
});
test('normGender', () => {
  assert.equal(normGender('female'), 'female');
  assert.equal(normGender('male'), 'male');
  assert.equal(normGender('unknown'), 'other');
  assert.equal(normGender(undefined), 'other');
});
test('alignmentsOf : traits alignment* en minuscules', () => {
  assert.deepEqual(alignmentsOf(byNo(11).traits), ['neutral', 'balanced']);
  assert.deepEqual(alignmentsOf([{ name: 'genderMale' }]), []);
  assert.deepEqual(alignmentsOf(undefined), []);
});
test('isPlayableServant : exclut enemyCollectionDetail et collectionNo 0', () => {
  assert.equal(isPlayableServant(byNo(1)), true);   // heroine
  assert.equal(isPlayableServant(byNo(413)), true);  // normal
  assert.equal(isPlayableServant(byNo(83)), false);  // enemyCollectionDetail
  assert.equal(isPlayableServant({ type: 'normal', collectionNo: 0 }), false);
});
test('isCe : servantEquip avec collectionNo > 0', () => {
  assert.equal(isCe(fx.cesJP[0]), true);
  assert.equal(isCe({ type: 'servantEquip', collectionNo: 0 }), false);
  assert.equal(isCe({ type: 'other', collectionNo: 5 }), false);
});
test('normalizeServant : Mash (forme complète)', () => {
  const m = normalizeServant(byNo(1), naS);
  assert.deepEqual(Object.keys(m), [
    'id', 'name', 'className', 'classGroup', 'rarity', 'attribute', 'deck', 'npCard', 'npTarget',
    'alignments', 'gender', 'illustrator', 'voice', 'costumes', 'image', 'imageFull', 'naAvailable',
  ]);
  assert.equal(m.id, 1);
  assert.equal(m.name, 'Mash Kyrielight');
  assert.equal(m.className, 'shielder');
  assert.equal(m.classGroup, 'shielder');
  assert.equal(m.rarity, 4);
  assert.equal(m.attribute, 'earth');
  assert.deepEqual(m.deck, ['quick', 'arts', 'arts', 'buster', 'buster']);
  assert.equal(m.npCard, 'arts');
  assert.equal(m.npTarget, 'support');
  assert.deepEqual(m.alignments, ['lawful', 'good']);
  assert.equal(m.gender, 'female');
  assert.equal(m.illustrator, 'Takashi Takeuchi');
  assert.equal(m.voice, 'Rie Takahashi');
  assert.equal(m.costumes.length, 9);
  assert.deepEqual(m.costumes[0], { id: 800130, name: 'Swimsuit of Everlasting Summer' });
  assert.equal(m.image, 'https://static.atlasacademy.io/JP/Faces/f_8001000.png');
  assert.equal(m.imageFull, 'https://static.atlasacademy.io/JP/CharaGraph/800100/800100a@1.png');
  assert.equal(m.naAvailable, true);
});
test('normalizeServant : Emiya (buster AoE), d\'Eon (genre other), U-Olga Marie (JP only, bête)', () => {
  const e = normalizeServant(byNo(11), naS);
  assert.deepEqual(e.deck, ['quick', 'arts', 'arts', 'arts', 'buster']);
  assert.equal(e.npCard, 'buster');
  assert.equal(e.npTarget, 'aoe');
  assert.deepEqual(e.costumes, [{ id: 200130, name: 'Summer Casual' }]);
  assert.equal(normalizeServant(byNo(10), naS).gender, 'other');
  const o = normalizeServant(byNo(444), naS);
  assert.equal(o.classGroup, 'beast');
  assert.equal(o.naAvailable, false);
  assert.equal(o.name, 'U-Olga Marie');
  assert.equal(normalizeServant(byNo(377), naS).npTarget, 'st');
});
test('normalizeServant : nom NA prioritaire, champs absents tolérés', () => {
  const s = normalizeServant(
    { collectionNo: 7, name: 'JP name', type: 'normal', className: 'saber', rarity: 3, attribute: 'earth', gender: 'male' },
    new Map([[7, 'NA name']]),
  );
  assert.equal(s.name, 'NA name');
  assert.deepEqual(s.deck, []);
  assert.equal(s.npCard, null);
  assert.equal(s.npTarget, null);
  assert.deepEqual(s.alignments, []);
  assert.equal(s.illustrator, '');
  assert.equal(s.voice, '');
  assert.deepEqual(s.costumes, []);
  assert.equal(s.image, null);
  assert.equal(s.imageFull, null);
  assert.equal(s.naAvailable, true);
});
test('normalizeCe : NA et JP only', () => {
  assert.deepEqual(normalizeCe(fx.cesJP.find((e) => e.collectionNo === 191), naE), {
    id: 191, name: 'Crown of the Star', rarity: 4, ceType: 'svtEquipFriendShip',
    image: 'https://static.atlasacademy.io/JP/Faces/f_93000100.png', naAvailable: true,
  });
  const jp = normalizeCe(fx.cesJP.find((e) => e.collectionNo === 2683), naE);
  assert.equal(jp.naAvailable, false);
  assert.equal(jp.name, '人理の徒');
});
test('applyOverrides : patch par id puis add (remplace si existe)', () => {
  const items = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  const out = applyOverrides(items, {
    patch: { 1: { name: 'A2' }, 99: { name: 'ignored' } },
    add: [{ id: 2, name: 'B2' }, { id: 3, name: 'C' }],
  });
  assert.deepEqual(out, [{ id: 1, name: 'A2' }, { id: 2, name: 'B2' }, { id: 3, name: 'C' }]);
  assert.deepEqual(items[0], { id: 1, name: 'A' }, 'entrée non modifiée');
  assert.deepEqual(applyOverrides(items, undefined), items);
});
test('buildServants : jouables seulement, triés par id', () => {
  const list = buildServants(fx.servantsJP, fx.servantsNA);
  assert.deepEqual(list.map((s) => s.id), [1, 10, 11, 377, 413, 444]);
});
test('buildCes : triées par id', () => {
  assert.deepEqual(buildCes(fx.cesJP, fx.cesNA).map((e) => e.id), [1, 2, 191, 2683]);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test fgo/scripts/lib/normalize.test.mjs`
Expected: FAIL — `Cannot find module …/normalize.mjs`.

- [ ] **Step 3: Implémenter**

`fgo/scripts/lib/normalize.mjs` :
```js
// fgo/scripts/lib/normalize.mjs - exports Atlas Academy → catalogue FGO. Pur.

export const CARD = { 1: 'arts', 2: 'buster', 3: 'quick' };
const NP_TARGET = { attackEnemyAll: 'aoe', attackEnemyOne: 'st', support: 'support' };

export const CLASS_ORDER = [
  'saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker', 'shielder',
  'ruler', 'avenger', 'alterEgo', 'moonCancer', 'foreigner', 'pretender', 'beast',
];

export function classGroup(className) {
  return /^(beast|unBeast|uOlgaMarie)/.test(className) ? 'beast' : className;
}

export function normGender(g) {
  return g === 'female' || g === 'male' ? g : 'other';
}

export function alignmentsOf(traits) {
  return (traits || [])
    .map((t) => t.name)
    .filter((n) => /^alignment[A-Z]/.test(n))
    .map((n) => n.slice('alignment'.length).toLowerCase());
}

export function isPlayableServant(s) {
  return (s.type === 'normal' || s.type === 'heroine') && s.collectionNo > 0;
}

export function isCe(e) {
  return e.type === 'servantEquip' && e.collectionNo > 0;
}

export function naNameMap(list) {
  return new Map((list || []).filter((x) => x.collectionNo > 0).map((x) => [x.collectionNo, x.name]));
}

export function normalizeServant(s, naNames) {
  const np = (s.noblePhantasms || [])[0] || {};
  return {
    id: s.collectionNo,
    name: naNames.get(s.collectionNo) ?? s.name,
    className: s.className,
    classGroup: classGroup(s.className),
    rarity: s.rarity,
    attribute: s.attribute,
    deck: (s.cards || []).map((c) => CARD[c] ?? null),
    npCard: CARD[np.card] ?? null,
    npTarget: NP_TARGET[(np.effectFlags || [])[0]] ?? null,
    alignments: alignmentsOf(s.traits),
    gender: normGender(s.gender),
    illustrator: s.profile?.illustrator || '',
    voice: s.profile?.cv || '',
    costumes: Object.entries(s.profile?.costume || {})
      .map(([id, c]) => ({ id: Number(id), name: c.shortName || '' })),
    image: s.extraAssets?.faces?.ascension?.['1'] ?? null,
    imageFull: s.extraAssets?.charaGraph?.ascension?.['1'] ?? null,
    naAvailable: naNames.has(s.collectionNo),
  };
}

export function normalizeCe(e, naNames) {
  return {
    id: e.collectionNo,
    name: naNames.get(e.collectionNo) ?? e.name,
    rarity: e.rarity,
    ceType: e.flag,
    image: e.face ?? null,
    naAvailable: naNames.has(e.collectionNo),
  };
}

export function applyOverrides(items, overrides) {
  const patch = overrides?.patch || {};
  const out = items.map((it) => (patch[String(it.id)] ? { ...it, ...patch[String(it.id)] } : it));
  for (const add of overrides?.add || []) {
    const i = out.findIndex((it) => it.id === add.id);
    if (i >= 0) out[i] = add; else out.push(add);
  }
  return out;
}

const byId = (a, b) => a.id - b.id;

export function buildServants(jp, na, overrides = {}) {
  const naNames = naNameMap(na);
  const list = jp.filter(isPlayableServant).map((s) => normalizeServant(s, naNames));
  return applyOverrides(list, overrides).sort(byId);
}

export function buildCes(jp, na) {
  const naNames = naNameMap(na);
  return jp.filter(isCe).map((e) => normalizeCe(e, naNames)).sort(byId);
}
```

- [ ] **Step 4: Lancer**

Run: `node --test fgo/scripts/lib/normalize.test.mjs`
Expected: PASS (14 tests).

- [ ] **Step 5: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 182`, `# fail 0`.

```bash
git add fgo/scripts/lib/normalize.mjs fgo/scripts/lib/normalize.test.mjs
git commit -m "feat(fgo): normalisation Atlas → catalogue servants / CE

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 2: `fgo/scripts/lib/atlas.mjs`

**Files:**
- Create: `fgo/scripts/lib/atlas.mjs`, `fgo/scripts/lib/atlas.test.mjs`

**Interfaces:**
- Produces: `ATLAS_BASE = 'https://api.atlasacademy.io/export'` ; `DEFAULT_UA` ; `fetchExport(path: string, opts?) → Promise<any[]>` où `path` est relatif (`'JP/basic_equip_lang_en.json'`) et `opts = { fetchImpl, sleepImpl, pauseMs = 2000, maxRetries = 5, timeoutMs = 120000, userAgent = DEFAULT_UA }`. Retry (back-off `pauseMs * 2 ** attempt`) sur erreur réseau, HTTP 429 et ≥ 500 ; échec immédiat sur autre HTTP non-ok ; échec si la réponse n'est pas un tableau.

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/scripts/lib/atlas.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchExport, ATLAS_BASE, DEFAULT_UA } from './atlas.mjs';

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const status = (code) => ({ ok: false, status: code, json: async () => ({}) });
const noSleep = async () => {};

test('fetchExport : URL complète, User-Agent, renvoie le tableau', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return ok([{ id: 1 }]); };
  const out = await fetchExport('NA/basic_servant.json', { fetchImpl, sleepImpl: noSleep });
  assert.deepEqual(out, [{ id: 1 }]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${ATLAS_BASE}/NA/basic_servant.json`);
  assert.equal(calls[0].init.headers['User-Agent'], DEFAULT_UA);
  assert.ok(calls[0].init.signal, 'signal de timeout présent');
});
test('fetchExport : retry sur 503 puis succès', async () => {
  const seq = [status(503), status(429), ok([1, 2])];
  let n = 0;
  const sleeps = [];
  const out = await fetchExport('x.json', {
    fetchImpl: async () => seq[n++], sleepImpl: async (ms) => { sleeps.push(ms); }, pauseMs: 10,
  });
  assert.deepEqual(out, [1, 2]);
  assert.equal(n, 3);
  assert.deepEqual(sleeps, [20, 40]);
});
test('fetchExport : 404 échoue sans retry', async () => {
  let n = 0;
  await assert.rejects(
    fetchExport('missing.json', { fetchImpl: async () => { n += 1; return status(404); }, sleepImpl: noSleep }),
    /HTTP 404.*missing\.json/,
  );
  assert.equal(n, 1);
});
test('fetchExport : erreurs réseau répétées → échec après maxRetries', async () => {
  let n = 0;
  await assert.rejects(
    fetchExport('x.json', {
      fetchImpl: async () => { n += 1; throw new Error('ECONNRESET'); }, sleepImpl: noSleep, maxRetries: 2,
    }),
    /network failure.*x\.json.*ECONNRESET/,
  );
  assert.equal(n, 3);
});
test('fetchExport : réponse non tableau → échec', async () => {
  await assert.rejects(
    fetchExport('x.json', { fetchImpl: async () => ok({ detail: 'oops' }), sleepImpl: noSleep }),
    /unexpected payload.*x\.json/,
  );
});
```

- [ ] **Step 2: Lancer**

Run: `node --test fgo/scripts/lib/atlas.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`fgo/scripts/lib/atlas.mjs` :
```js
// fgo/scripts/lib/atlas.mjs - téléchargement d'un export statique Atlas Academy. fetch/sleep injectables.

export const ATLAS_BASE = 'https://api.atlasacademy.io/export';
export const DEFAULT_UA = 'mobile-companion/1.0 (+https://github.com/DrZeroes/mobile-companion) fgo catalog updater';
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchExport(path, {
  fetchImpl = globalThis.fetch,
  sleepImpl = defaultSleep,
  pauseMs = 2000,
  maxRetries = 5,
  timeoutMs = 120000,
  userAgent = DEFAULT_UA,
} = {}) {
  const url = `${ATLAS_BASE}/${path}`;
  let attempt = 0;
  for (;;) {
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      attempt += 1;
      if (attempt > maxRetries) {
        throw new Error(`Atlas network failure on ${path} after ${maxRetries} retries: ${err.message}`);
      }
      await sleepImpl(pauseMs * 2 ** attempt);
      continue;
    }
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        attempt += 1;
        if (attempt > maxRetries) throw new Error(`Atlas HTTP ${res.status} on ${path} after ${maxRetries} retries`);
        await sleepImpl(pauseMs * 2 ** attempt);
        continue;
      }
      throw new Error(`Atlas HTTP ${res.status} on ${path}`);
    }
    const body = await res.json();
    if (!Array.isArray(body)) throw new Error(`Atlas unexpected payload on ${path} (not an array)`);
    return body;
  }
}
```

- [ ] **Step 4: Lancer**

Run: `node --test fgo/scripts/lib/atlas.test.mjs`
Expected: PASS (5 tests).

- [ ] **Step 5: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 187`, `# fail 0`.

```bash
git add fgo/scripts/lib/atlas.mjs fgo/scripts/lib/atlas.test.mjs
git commit -m "feat(fgo): client exports Atlas Academy (retry, timeout)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 3: `fgo/scripts/fetch-fgo.mjs` (orchestrateur)

**Files:**
- Create: `fgo/scripts/fetch-fgo.mjs`, `fgo/scripts/fetch-fgo.test.mjs`, `fgo/data/servants.overrides.json`

**Interfaces:**
- Consumes: `fetchExport` (Task 2), `buildServants`, `buildCes` (Task 1).
- Produces: `EXPORTS = { servantsJP: 'JP/nice_servant_lore_lang_en.json', servantsNA: 'NA/basic_servant.json', cesJP: 'JP/basic_equip_lang_en.json', cesNA: 'NA/basic_equip.json' }` ; `run(opts) → Promise<{ servants: Catalog, ces: Catalog }>` avec `opts = { fetchImpl, sleepImpl, pauseMs, now = () => new Date(), minServants = 400, minCes = 2000, maxDropRatio = 0.9, outDir = new URL('../data/', import.meta.url), overridesPath = new URL('../data/servants.overrides.json', import.meta.url) }`. Écrit `<outDir>/servants.json` (`{ generatedAt, source, count, servants }`) et `<outDir>/ces.json` (`{ generatedAt, source, count, ces }`), JSON indenté 2 + saut de ligne final, **uniquement si** les 4 garde-fous passent (planchers + baisse ≤ 10 % vs fichiers précédents, pour les deux catalogues).

- [ ] **Step 1: Fichier d'overrides**

`fgo/data/servants.overrides.json` :
```json
{ "add": [], "patch": {} }
```

- [ ] **Step 2: Écrire les tests (échec attendu)**

`fgo/scripts/fetch-fgo.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run, EXPORTS } from './fetch-fgo.mjs';

const fx = JSON.parse(await readFile(new URL('./fixtures/atlas-sample.json', import.meta.url), 'utf8'));
const byPath = Object.fromEntries(Object.entries(EXPORTS).map(([k, p]) => [p, fx[k]]));
const fetchImpl = async (url) => {
  const key = Object.keys(byPath).find((p) => url.endsWith(`/${p}`));
  if (!key) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => byPath[key] };
};
const tmpDir = async () => pathToFileURL(`${await mkdtemp(path.join(os.tmpdir(), 'fgo-'))}${path.sep}`);
const base = (outDir, extra = {}) => ({
  fetchImpl, sleepImpl: async () => {}, now: () => new Date('2026-12-01T06:00:00Z'),
  minServants: 1, minCes: 1, outDir, overridesPath: new URL('no-such-overrides.json', outDir), ...extra,
});

test('EXPORTS : les 4 exports Atlas', () => {
  assert.deepEqual(EXPORTS, {
    servantsJP: 'JP/nice_servant_lore_lang_en.json',
    servantsNA: 'NA/basic_servant.json',
    cesJP: 'JP/basic_equip_lang_en.json',
    cesNA: 'NA/basic_equip.json',
  });
});
test('run : écrit servants.json et ces.json', async () => {
  const outDir = await tmpDir();
  const res = await run(base(outDir));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  const c = JSON.parse(await readFile(new URL('ces.json', outDir), 'utf8'));
  assert.equal(s.generatedAt, '2026-12-01T06:00:00.000Z');
  assert.match(s.source, /Atlas Academy/);
  assert.equal(s.count, 6);
  assert.deepEqual(s.servants.map((x) => x.id), [1, 10, 11, 377, 413, 444]);
  assert.equal(c.count, 4);
  assert.deepEqual(c.ces.map((x) => x.id), [1, 2, 191, 2683]);
  assert.equal(res.servants.count, 6);
  assert.ok((await readFile(new URL('servants.json', outDir), 'utf8')).endsWith('}\n'));
});
test('run : applique les overrides', async () => {
  const outDir = await tmpDir();
  const overridesPath = new URL('ov.json', outDir);
  await writeFile(overridesPath, JSON.stringify({ patch: { 444: { name: 'Olga Marie (U)' } } }));
  await run(base(outDir, { overridesPath }));
  const s = JSON.parse(await readFile(new URL('servants.json', outDir), 'utf8'));
  assert.equal(s.servants.find((x) => x.id === 444).name, 'Olga Marie (U)');
});
test('run : plancher servants non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minServants: 100 })), /refusing to write.*6 servants/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : plancher CE non atteint → rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  await assert.rejects(run(base(outDir, { minCes: 100 })), /refusing to write.*4 CEs/);
  assert.deepEqual(await readdir(outDir), []);
});
test('run : chute > 10 % vs fichier précédent → refus, fichier précédent intact', async () => {
  const outDir = await tmpDir();
  const prev = `${JSON.stringify({ count: 100, servants: [] })}\n`;
  await writeFile(new URL('servants.json', outDir), prev);
  await assert.rejects(run(base(outDir)), /refusing to write.*6 servants vs previous 100/);
  assert.equal(await readFile(new URL('servants.json', outDir), 'utf8'), prev);
});
test('run : un export en échec → rejet, rien n\'est écrit', async () => {
  const outDir = await tmpDir();
  const broken = async (url) => (url.endsWith('NA/basic_equip.json')
    ? { ok: false, status: 404, json: async () => ({}) } : fetchImpl(url));
  await assert.rejects(run(base(outDir, { fetchImpl: broken })), /HTTP 404.*NA\/basic_equip\.json/);
  assert.deepEqual(await readdir(outDir), []);
});
```

- [ ] **Step 3: Lancer**

Run: `node --test fgo/scripts/fetch-fgo.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 4: Implémenter**

`fgo/scripts/fetch-fgo.mjs` :
```js
// fgo/scripts/fetch-fgo.mjs - régénère fgo/data/servants.json + ces.json depuis Atlas Academy.
// Usage : node fgo/scripts/fetch-fgo.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchExport } from './lib/atlas.mjs';
import { buildServants, buildCes } from './lib/normalize.mjs';

export const EXPORTS = {
  servantsJP: 'JP/nice_servant_lore_lang_en.json',
  servantsNA: 'NA/basic_servant.json',
  cesJP: 'JP/basic_equip_lang_en.json',
  cesNA: 'NA/basic_equip.json',
};
const SOURCE_SERVANTS = 'Atlas Academy exports (JP nice_servant_lore_lang_en + NA basic_servant)';
const SOURCE_CES = 'Atlas Academy exports (JP basic_equip_lang_en + NA basic_equip)';

async function readJsonOr(url, fallback) {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

async function previousCount(url) {
  try {
    const prev = JSON.parse(await readFile(url, 'utf8'));
    return typeof prev.count === 'number' ? prev.count : null;
  } catch {
    return null;
  }
}

function checkFloor(label, count, min) {
  if (count < min) {
    throw new Error(`[fetch-fgo] refusing to write: only ${count} ${label} (floor ${min}) — likely a partial export`);
  }
}

function checkDrop(label, count, prev, maxDropRatio) {
  if (prev !== null && count < prev * maxDropRatio) {
    throw new Error(`[fetch-fgo] refusing to write: ${count} ${label} vs previous ${prev} (> ${Math.round((1 - maxDropRatio) * 100)}% drop)`);
  }
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  minServants = 400,
  minCes = 2000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
  overridesPath = new URL('../data/servants.overrides.json', import.meta.url),
} = {}) {
  const opts = { fetchImpl };
  if (sleepImpl) opts.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) opts.pauseMs = pauseMs;

  const raw = {};
  for (const [key, path] of Object.entries(EXPORTS)) raw[key] = await fetchExport(path, opts);

  const overrides = await readJsonOr(overridesPath, {});
  const servants = buildServants(raw.servantsJP, raw.servantsNA, overrides);
  const ces = buildCes(raw.cesJP, raw.cesNA);

  const servantsUrl = new URL('servants.json', outDir);
  const cesUrl = new URL('ces.json', outDir);
  checkFloor('servants', servants.length, minServants);
  checkFloor('CEs', ces.length, minCes);
  checkDrop('servants', servants.length, await previousCount(servantsUrl), maxDropRatio);
  checkDrop('CEs', ces.length, await previousCount(cesUrl), maxDropRatio);

  const generatedAt = now().toISOString();
  const servantsCatalog = { generatedAt, source: SOURCE_SERVANTS, count: servants.length, servants };
  const cesCatalog = { generatedAt, source: SOURCE_CES, count: ces.length, ces };
  await writeFile(servantsUrl, `${JSON.stringify(servantsCatalog, null, 2)}\n`, 'utf8');
  await writeFile(cesUrl, `${JSON.stringify(cesCatalog, null, 2)}\n`, 'utf8');
  return { servants: servantsCatalog, ces: cesCatalog };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    ({ servants, ces }) => console.log(`[fetch-fgo] ${servants.count} servants, ${ces.count} CEs écrits dans fgo/data/`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
```

- [ ] **Step 5: Lancer**

Run: `node --test fgo/scripts/fetch-fgo.test.mjs`
Expected: PASS (7 tests).

- [ ] **Step 6: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 194`, `# fail 0`.

```bash
git add fgo/scripts/fetch-fgo.mjs fgo/scripts/fetch-fgo.test.mjs fgo/data/servants.overrides.json
git commit -m "feat(fgo): script fetch-fgo (servants.json + ces.json, garde-fous)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 4: Première génération réelle du catalogue

**Files:**
- Create (générés): `fgo/data/servants.json`, `fgo/data/ces.json`

**Interfaces:**
- Consumes: `run()` (Task 3). Réseau requis (~100 Mo téléchargés).
- Produces: les deux catalogues réels commités, lus par l'appli au Plan 2b.

- [ ] **Step 1: Générer**

Run: `node --max-old-space-size=4096 fgo/scripts/fetch-fgo.mjs`
Expected: `[fetch-fgo] N servants, M CEs écrits dans fgo/data/` avec N entre 470 et 520 et M entre 2600 et 3000 (valeurs du 2026-12-01 : 475 et 2722).

- [ ] **Step 2: Vérifier le contenu**

```bash
node -e "
const s=require('./fgo/data/servants.json'), c=require('./fgo/data/ces.json');
const ids=s.servants.map(x=>x.id);
console.log('servants', s.count, s.servants.length, 'NA', s.servants.filter(x=>x.naAvailable).length);
console.log('sorted', ids.every((v,i)=>!i||ids[i-1]<v), 'unique', new Set(ids).size===ids.length);
console.log('mash', JSON.stringify(s.servants[0]).slice(0,200));
console.log('no image', s.servants.filter(x=>!x.image).map(x=>x.id));
console.log('npCard null', s.servants.filter(x=>!x.npCard).map(x=>x.id));
console.log('classGroups', [...new Set(s.servants.map(x=>x.classGroup))].join(','));
console.log('ces', c.count, 'NA', c.ces.filter(x=>x.naAvailable).length, 'types', [...new Set(c.ces.map(x=>x.ceType))].join(','));
"
```
Expected:
- `servants` count = length, `NA` ≈ 429 ;
- `sorted true unique true` ;
- `mash` commence par `{"id":1,"name":"Mash Kyrielight","className":"shielder"` ;
- `no image` et `npCard null` : listes vides (sinon, les recopier dans le rapport, ne pas corriger ici) ;
- `classGroups` ⊂ les 15 valeurs de `CLASS_ORDER` (toute autre valeur → la recopier dans le rapport) ;
- `ces` ≈ 2722, `NA` ≈ 2143.

- [ ] **Step 3: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 194`, `# fail 0`.

```bash
git add fgo/data/servants.json fgo/data/ces.json
git commit -m "data(fgo): premier catalogue servants + CE (Atlas Academy)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 5: `fgo/js/collection.mjs`

**Files:**
- Create: `fgo/js/collection.mjs`, `fgo/js/collection.test.mjs`

**Interfaces:**
- Produces (tout pur, **immuable** : chaque mutation renvoie un nouvel objet collection, l'entrée n'est jamais modifiée) :
  - `FATEGC_FIELDS: string[]` (les 18 noms, ordre de la Global Constraints)
  - `SERVANT_DEFAULTS` : `{ level: 1, npLevel: 1, bond: 0, hpFou: 0, atkFou: 0, skill1: 1, skill2: 1, skill3: 1, append1..5: 0, card1..5: 0, ascension: 0, grails: 0, costumes: [], date: null, goal: null }`
  - `emptyCollection(today?) → { version: 1, updated, servants: {}, wanted: {}, ces: {}, fategc: null }`
  - `clampField(field, value) → number` (bornes + pas de 20 pour `card*`)
  - `normGoal(g) → null | { 18 champs clampés }`
  - `normServant(raw) → servant` complet
  - `migrateFgoCollection(raw) → collection` (tolère `null`, non-objets, sections manquantes ; garde `fategc` si objet)
  - `addServant(col, id)`, `removeServant(col, id)`, `setServantField(col, id, field, value)` (champ inconnu ou servant absent → `col` inchangé), `setGoal(col, id, goal|null)`
  - `setWanted(col, id, on: boolean)`, `setWantedPriority(col, id, 'high'|'normal')`, `setWantedNote(col, id, note)`
  - `setCe(col, id, { mlb?, copies? })` (crée si absente : `{ mlb: false, copies: 1 }`), `removeCe(col, id)`
  - `ownedIds(col) → Set<string>`

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/js/collection.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FATEGC_FIELDS, SERVANT_DEFAULTS, emptyCollection, clampField, normGoal, normServant,
  migrateFgoCollection, addServant, removeServant, setServantField, setGoal,
  setWanted, setWantedPriority, setWantedNote, setCe, removeCe, ownedIds,
} from './collection.mjs';

test('FATEGC_FIELDS : 18 champs dans l\'ordre fategc', () => {
  assert.deepEqual(FATEGC_FIELDS, [
    'level', 'npLevel', 'bond', 'hpFou', 'atkFou', 'skill1', 'skill2', 'skill3',
    'append1', 'append2', 'append3', 'append4', 'append5', 'card1', 'card2', 'card3', 'card4', 'card5',
  ]);
});
test('emptyCollection', () => {
  assert.deepEqual(emptyCollection('2026-12-01'), {
    version: 1, updated: '2026-12-01', servants: {}, wanted: {}, ces: {}, fategc: null,
  });
});
test('clampField : bornes, défauts, pas de 20 pour les cartes', () => {
  assert.equal(clampField('npLevel', 9), 5);
  assert.equal(clampField('npLevel', 0), 1);
  assert.equal(clampField('level', 121), 120);
  assert.equal(clampField('skill2', 'abc'), 1);
  assert.equal(clampField('append4', -3), 0);
  assert.equal(clampField('bond', 15.7), 15);
  assert.equal(clampField('hpFou', 2500), 2000);
  assert.equal(clampField('card1', 250), 240);
  assert.equal(clampField('card3', 999), 500);
  assert.equal(clampField('ascension', 7), 4);
  assert.equal(clampField('grails', 3), 3);
});
test('normGoal : null ou 18 champs clampés', () => {
  assert.equal(normGoal(null), null);
  assert.equal(normGoal('x'), null);
  const g = normGoal({ level: 130, skill1: 10, card2: 230, extra: 1 });
  assert.deepEqual(Object.keys(g), FATEGC_FIELDS);
  assert.equal(g.level, 120);
  assert.equal(g.skill1, 10);
  assert.equal(g.skill3, 1);
  assert.equal(g.card2, 220);
});
test('normServant : défauts + champs propres', () => {
  assert.deepEqual(normServant({}), SERVANT_DEFAULTS);
  const s = normServant({ npLevel: 3, costumes: [800130, '800130', 'x', 800140], date: '2026-11-30', ascension: 4 });
  assert.equal(s.npLevel, 3);
  assert.deepEqual(s.costumes, [800130, 800140]);
  assert.equal(s.date, '2026-11-30');
  assert.equal(normServant({ date: '30/11/2026' }).date, null);
  assert.equal(s.ascension, 4);
});
test('migrateFgoCollection : tolère null et formes partielles', () => {
  const empty = migrateFgoCollection(null);
  assert.deepEqual(Object.keys(empty), ['version', 'updated', 'servants', 'wanted', 'ces', 'fategc']);
  const m = migrateFgoCollection({
    servants: { 413: { npLevel: 3, skill1: 12 } },
    wanted: { 444: { priority: 'urgent', note: 5 }, 10: true },
    ces: { 191: { mlb: 1, copies: 0 } },
    fategc: { version: 'fategc-0.6.0' },
  });
  assert.equal(m.version, 1);
  assert.equal(m.servants['413'].skill1, 10);
  assert.equal(m.servants['413'].level, 1);
  assert.deepEqual(m.wanted['444'], { priority: 'normal', note: '' });
  assert.deepEqual(m.wanted['10'], { priority: 'normal', note: '' });
  assert.deepEqual(m.ces['191'], { mlb: true, copies: 1 });
  assert.deepEqual(m.fategc, { version: 'fategc-0.6.0' });
  assert.equal(migrateFgoCollection({ fategc: 'x' }).fategc, null);
});
test('addServant / removeServant : immuables, ids nombre ou chaîne', () => {
  const c0 = emptyCollection('2026-12-01');
  const c1 = addServant(c0, 413);
  assert.deepEqual(c0.servants, {});
  assert.deepEqual(c1.servants['413'], SERVANT_DEFAULTS);
  assert.equal(addServant(c1, '413'), c1, 'déjà possédé → même objet');
  const c2 = removeServant(c1, '413');
  assert.deepEqual(c2.servants, {});
  assert.ok('413' in c1.servants);
});
test('setServantField : clampe, ignore champ inconnu / servant absent', () => {
  const c1 = addServant(emptyCollection(), 1);
  const c2 = setServantField(c1, 1, 'card1', 130);
  assert.equal(c2.servants['1'].card1, 120);
  assert.equal(c1.servants['1'].card1, 0);
  assert.equal(setServantField(c1, 1, 'hack', 5), c1);
  assert.equal(setServantField(c1, 99, 'level', 5), c1);
  assert.deepEqual(setServantField(c1, 1, 'costumes', [800130]).servants['1'].costumes, [800130]);
  assert.equal(setServantField(c1, 1, 'date', '2026-12-01').servants['1'].date, '2026-12-01');
});
test('setGoal : pose ou efface un objectif', () => {
  const c1 = addServant(emptyCollection(), 1);
  const c2 = setGoal(c1, 1, { skill1: 10, skill2: 10, skill3: 10 });
  assert.equal(c2.servants['1'].goal.skill2, 10);
  assert.equal(setGoal(c2, 1, null).servants['1'].goal, null);
  assert.equal(setGoal(c1, 99, {}), c1);
});
test('wishlist : setWanted / priorité / note', () => {
  let c = setWanted(emptyCollection(), 444, true);
  assert.deepEqual(c.wanted['444'], { priority: 'normal', note: '' });
  c = setWantedPriority(c, 444, 'high');
  c = setWantedNote(c, 444, 'banner du 20/12');
  assert.deepEqual(c.wanted['444'], { priority: 'high', note: 'banner du 20/12' });
  assert.equal(setWantedPriority(c, 444, 'urgent').wanted['444'].priority, 'high', 'valeur invalide ignorée');
  assert.equal(setWanted(c, 444, true), c, 'déjà voulu → même objet');
  assert.deepEqual(setWanted(c, 444, false).wanted, {});
});
test('CE : setCe crée puis fusionne, removeCe', () => {
  let c = setCe(emptyCollection(), 191, {});
  assert.deepEqual(c.ces['191'], { mlb: false, copies: 1 });
  c = setCe(c, 191, { mlb: true, copies: 3 });
  assert.deepEqual(c.ces['191'], { mlb: true, copies: 3 });
  assert.equal(setCe(c, 191, { copies: 0 }).ces['191'].copies, 1);
  assert.deepEqual(removeCe(c, 191).ces, {});
});
test('ownedIds : Set de chaînes', () => {
  const c = addServant(addServant(emptyCollection(), 1), 413);
  assert.deepEqual([...ownedIds(c)].sort(), ['1', '413']);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test fgo/js/collection.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`fgo/js/collection.mjs` :
```js
// fgo/js/collection.mjs - collection FGO : forme, bornes, mutations immuables. Pur, sans DOM.
// Les champs servants reprennent exactement ceux de fategc.com (cf. fategc.mjs).

export const FATEGC_FIELDS = [
  'level', 'npLevel', 'bond', 'hpFou', 'atkFou', 'skill1', 'skill2', 'skill3',
  'append1', 'append2', 'append3', 'append4', 'append5', 'card1', 'card2', 'card3', 'card4', 'card5',
];

// [min, max, défaut, pas]
const BOUNDS = {
  level: [1, 120, 1, 1], npLevel: [1, 5, 1, 1], bond: [0, 15, 0, 1],
  hpFou: [0, 2000, 0, 1], atkFou: [0, 2000, 0, 1],
  skill1: [1, 10, 1, 1], skill2: [1, 10, 1, 1], skill3: [1, 10, 1, 1],
  append1: [0, 10, 0, 1], append2: [0, 10, 0, 1], append3: [0, 10, 0, 1], append4: [0, 10, 0, 1], append5: [0, 10, 0, 1],
  card1: [0, 500, 0, 20], card2: [0, 500, 0, 20], card3: [0, 500, 0, 20], card4: [0, 500, 0, 20], card5: [0, 500, 0, 20],
  ascension: [0, 4, 0, 1], grails: [0, 10, 0, 1],
};

export const SERVANT_DEFAULTS = Object.freeze({
  ...Object.fromEntries(FATEGC_FIELDS.map((f) => [f, BOUNDS[f][2]])),
  ascension: 0, grails: 0, costumes: [], date: null, goal: null,
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PRIORITIES = new Set(['high', 'normal']);
const todayIso = () => new Date().toISOString().slice(0, 10);
const key = (id) => String(id);

export function emptyCollection(today = todayIso()) {
  return { version: 1, updated: today, servants: {}, wanted: {}, ces: {}, fategc: null };
}

export function clampField(field, value) {
  const [min, max, def, step] = BOUNDS[field];
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return def;
  const v = Math.min(max, Math.max(min, n));
  return step > 1 ? v - (v % step) : v;
}

export function normGoal(g) {
  if (!g || typeof g !== 'object') return null;
  return Object.fromEntries(FATEGC_FIELDS.map((f) => [f, clampField(f, g[f] ?? BOUNDS[f][2])]));
}

function normCostumes(list) {
  if (!Array.isArray(list)) return [];
  const ids = list.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)];
}

export function normServant(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const f of FATEGC_FIELDS) out[f] = clampField(f, r[f] ?? BOUNDS[f][2]);
  out.ascension = clampField('ascension', r.ascension ?? 0);
  out.grails = clampField('grails', r.grails ?? 0);
  out.costumes = normCostumes(r.costumes);
  out.date = typeof r.date === 'string' && DATE_RE.test(r.date) ? r.date : null;
  out.goal = normGoal(r.goal);
  return out;
}

function normWanted(w) {
  const o = w && typeof w === 'object' ? w : {};
  return {
    priority: PRIORITIES.has(o.priority) ? o.priority : 'normal',
    note: typeof o.note === 'string' ? o.note : '',
  };
}

function normCe(c) {
  const o = c && typeof c === 'object' ? c : {};
  const copies = Math.floor(Number(o.copies));
  return { mlb: !!o.mlb, copies: Number.isFinite(copies) && copies >= 1 ? copies : 1 };
}

const mapValues = (obj, fn) => Object.fromEntries(
  Object.entries(obj && typeof obj === 'object' ? obj : {}).map(([k, v]) => [k, fn(v)]),
);

export function migrateFgoCollection(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: 1,
    updated: typeof r.updated === 'string' ? r.updated : todayIso(),
    servants: mapValues(r.servants, normServant),
    wanted: mapValues(r.wanted, normWanted),
    ces: mapValues(r.ces, normCe),
    fategc: r.fategc && typeof r.fategc === 'object' ? r.fategc : null,
  };
}

const withSection = (col, section, value) => ({ ...col, [section]: value });
const without = (obj, k) => {
  const { [k]: _drop, ...rest } = obj;
  return rest;
};

export function addServant(col, id) {
  if (col.servants[key(id)]) return col;
  return withSection(col, 'servants', { ...col.servants, [key(id)]: normServant({}) });
}

export function removeServant(col, id) {
  return withSection(col, 'servants', without(col.servants, key(id)));
}

const EDITABLE = new Set([...FATEGC_FIELDS, 'ascension', 'grails', 'costumes', 'date']);

export function setServantField(col, id, field, value) {
  const cur = col.servants[key(id)];
  if (!cur || !EDITABLE.has(field)) return col;
  const next = normServant({ ...cur, [field]: value });
  return withSection(col, 'servants', { ...col.servants, [key(id)]: next });
}

export function setGoal(col, id, goal) {
  const cur = col.servants[key(id)];
  if (!cur) return col;
  return withSection(col, 'servants', { ...col.servants, [key(id)]: { ...cur, goal: normGoal(goal) } });
}

export function setWanted(col, id, on) {
  const has = !!col.wanted[key(id)];
  if (on && has) return col;
  if (on) return withSection(col, 'wanted', { ...col.wanted, [key(id)]: normWanted({}) });
  return withSection(col, 'wanted', without(col.wanted, key(id)));
}

export function setWantedPriority(col, id, priority) {
  const cur = col.wanted[key(id)];
  if (!cur || !PRIORITIES.has(priority)) return col;
  return withSection(col, 'wanted', { ...col.wanted, [key(id)]: { ...cur, priority } });
}

export function setWantedNote(col, id, note) {
  const cur = col.wanted[key(id)];
  if (!cur) return col;
  return withSection(col, 'wanted', { ...col.wanted, [key(id)]: { ...cur, note: String(note ?? '') } });
}

export function setCe(col, id, patch = {}) {
  const cur = col.ces[key(id)] || { mlb: false, copies: 1 };
  return withSection(col, 'ces', { ...col.ces, [key(id)]: normCe({ ...cur, ...patch }) });
}

export function removeCe(col, id) {
  return withSection(col, 'ces', without(col.ces, key(id)));
}

export function ownedIds(col) {
  return new Set(Object.keys(col.servants));
}
```

- [ ] **Step 4: Lancer**

Run: `node --test fgo/js/collection.test.mjs`
Expected: PASS (12 tests).

- [ ] **Step 5: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 206`, `# fail 0`.

```bash
git add fgo/js/collection.mjs fgo/js/collection.test.mjs
git commit -m "feat(fgo): modèle de collection (champs fategc, bornes, mutations immuables)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 6: `fgo/js/fategc.mjs`

**Files:**
- Create: `fgo/js/fategc.mjs`, `fgo/js/fategc.test.mjs`

**Interfaces:**
- Consumes: `FATEGC_FIELDS`, `normServant`, `normGoal`, `emptyCollection`, `migrateFgoCollection` (Task 5).
- Produces:
  - `FATEGC_VERSION = 'fategc-0.6.0'`
  - `isFategc(json) → boolean` (`version` chaîne commençant par `fategc-` **et** `profiles` tableau)
  - `fromFategc(json, current = null) → { collection, warnings: string[] }` — `warnings` contient des **clés i18n** : `'fategc.multipleProfiles'` si `profiles.length > 1`, `'fategc.noProfile'` si aucun profil (collection = `current` migrée, servants inchangés).
  - `toFategc(collection, now = Date.now()) → object` (format fategc complet).
  - Forme stockée dans `collection.fategc` : `{ version, root, profile, selectedGoalSetId, selectedGoalSetName, orphanGoals, otherProfiles }` où `root` = clés racine hors `version`/`profiles`, `profile` = 1er profil **sans** `servants`, avec `goalSets` **privé du set sélectionné**, `orphanGoals` = goals du set sélectionné dont le servant n'est pas dans `profile.servants`, `otherProfiles` = `profiles.slice(1)`.
  - Sémantique d'import : `collection.servants` = **uniquement** les servants du fichier fategc (mode « remplacer » ; la fusion se fait dans l'appli au Plan 2b avec `mergeSections`), en conservant `ascension`/`grails`/`costumes`/`date` d'un servant déjà présent dans `current` ; `wanted` et `ces` de `current` conservés.

- [ ] **Step 1: Écrire les tests (échec attendu)**

`fgo/js/fategc.test.mjs` :
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FATEGC_VERSION, isFategc, fromFategc, toFategc } from './fategc.mjs';
import { emptyCollection, addServant, setServantField, setGoal, setWanted } from './collection.mjs';

const sample = JSON.parse(await readFile(new URL('./fixtures/fategc-sample.json', import.meta.url), 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

test('isFategc', () => {
  assert.equal(isFategc(sample), true);
  assert.equal(isFategc(emptyCollection()), false);
  assert.equal(isFategc({ version: 'fategc-1', profiles: 'x' }), false);
  assert.equal(isFategc(null), false);
});
test('fromFategc : servants, goals, bloc fategc', () => {
  const { collection, warnings } = fromFategc(sample);
  assert.deepEqual(warnings, []);
  assert.deepEqual(Object.keys(collection.servants).sort(), ['1', '413']);
  const aoko = collection.servants['413'];
  assert.equal(aoko.level, 112);
  assert.equal(aoko.npLevel, 3);
  assert.equal(aoko.append3, 10);
  assert.equal(aoko.card2, 240);
  assert.equal(aoko.hpFou, 960);
  assert.equal(aoko.goal, null);
  assert.equal(collection.fategc.version, 'fategc-0.6.0');
  assert.equal(collection.fategc.profile.name, 'Test Master');
  assert.equal(collection.fategc.profile.servants, undefined);
  assert.deepEqual(collection.fategc.profile.inventory, sample.profiles[0].inventory);
  assert.deepEqual(collection.fategc.orphanGoals.map((g) => g.id), [16], 'goal du servant 16 non possédé gardé');
  assert.deepEqual(Object.keys(collection.fategc.root).sort(), ['gssr', 'whats-new']);
});
test('fromFategc : goal posé sur un servant possédé', () => {
  const j = clone(sample);
  j.profiles[0].goalSets[0].goals.push({ ...j.profiles[0].servants[1], skill1: 10 });
  const { collection } = fromFategc(j);
  assert.equal(collection.servants['413'].goal.skill1, 10);
  assert.deepEqual(collection.fategc.orphanGoals.map((g) => g.id), [16]);
});
test('fromFategc : conserve ascension/grails/costumes/date existants, wanted et ces', () => {
  let cur = addServant(emptyCollection(), 413);
  cur = setServantField(cur, 413, 'grails', 3);
  cur = setServantField(cur, 413, 'date', '2026-11-30');
  cur = addServant(cur, 999);
  cur = setWanted(cur, 444, true);
  const { collection } = fromFategc(sample, cur);
  assert.equal(collection.servants['413'].grails, 3);
  assert.equal(collection.servants['413'].date, '2026-11-30');
  assert.equal(collection.servants['999'], undefined, 'mode remplacer sur servants');
  assert.ok(collection.wanted['444']);
});
test('fromFategc : plusieurs profils → premier + avertissement ; aucun profil → avertissement', () => {
  const j = clone(sample);
  j.profiles.push({ ...clone(j.profiles[0]), id: 2, name: 'Alt', servants: [] });
  const r = fromFategc(j);
  assert.deepEqual(r.warnings, ['fategc.multipleProfiles']);
  assert.equal(r.collection.fategc.otherProfiles[0].name, 'Alt');
  const none = fromFategc({ version: 'fategc-0.6.0', profiles: [] }, addServant(emptyCollection(), 1));
  assert.deepEqual(none.warnings, ['fategc.noProfile']);
  assert.ok(none.collection.servants['1']);
});
test('aller-retour : toFategc(fromFategc(x)) === x (même updatedAt)', () => {
  const { collection } = fromFategc(sample);
  assert.deepEqual(toFategc(collection, sample.profiles[0].updatedAt), sample);
});
test('aller-retour avec plusieurs profils', () => {
  const j = clone(sample);
  j.profiles.push({ ...clone(j.profiles[0]), id: 2, name: 'Alt' });
  const { collection } = fromFategc(j);
  assert.deepEqual(toFategc(collection, j.profiles[0].updatedAt), j);
});
test('toFategc sans import préalable : valeurs neutres', () => {
  let c = addServant(emptyCollection(), 413);
  c = setServantField(c, 413, 'npLevel', 2);
  c = setGoal(c, 413, { skill1: 10 });
  const out = toFategc(c, 1800000000000);
  assert.equal(out.version, FATEGC_VERSION);
  assert.equal(out.profiles.length, 1);
  const p = out.profiles[0];
  assert.equal(p.name, 'Chaldea');
  assert.equal(p.friendCode, '');
  assert.equal(p.server, 'NA');
  assert.deepEqual(p.inventory, {});
  assert.deepEqual(p.servantSort, []);
  assert.equal(p.selectedGoalSetId, 1);
  assert.equal(p.deductMaterialsOnUpdate, false);
  assert.equal(p.createdAt, 1800000000000);
  assert.equal(p.updatedAt, 1800000000000);
  assert.deepEqual(Object.keys(p.servants[0]), ['id', 'level', 'npLevel', 'bond', 'hpFou', 'atkFou',
    'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5',
    'card1', 'card2', 'card3', 'card4', 'card5']);
  assert.equal(p.servants[0].id, 413);
  assert.equal(p.servants[0].npLevel, 2);
  assert.deepEqual(p.goalSets, [{ id: 1, name: 'Default Goal Set', goals: [{ ...p.servants[0], skill1: 10, npLevel: 1 }] }]);
  assert.equal('gssr' in out, false);
});
test('toFategc : goal orphelin remplacé si le servant est désormais possédé avec un goal', () => {
  let { collection } = fromFategc(sample);
  collection = addServant(collection, 16);
  collection = setGoal(collection, 16, { level: 90 });
  const goals = toFategc(collection, 1).profiles[0].goalSets[0].goals;
  assert.deepEqual(goals.map((g) => g.id), [16]);
  assert.equal(goals[0].level, 90);
});
```

- [ ] **Step 2: Lancer**

Run: `node --test fgo/js/fategc.test.mjs`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`fgo/js/fategc.mjs` :
```js
// fgo/js/fategc.mjs - conversion collection FGO <-> export fategc.com (Servant Progression Manager).
// Format déduit d'un export réel (fategc-0.6.0). Aller-retour sans perte : tout ce que l'appli
// n'édite pas (inventaire, autres goal sets, autres profils, clés racine) est gardé dans collection.fategc.
import { FATEGC_FIELDS, normServant, normGoal, emptyCollection, migrateFgoCollection } from './collection.mjs';

export const FATEGC_VERSION = 'fategc-0.6.0';
const DEFAULT_GOAL_SET_NAME = 'Default Goal Set';

export function isFategc(json) {
  return !!json && typeof json === 'object'
    && typeof json.version === 'string' && json.version.startsWith('fategc-')
    && Array.isArray(json.profiles);
}

const pickFields = (o) => Object.fromEntries(FATEGC_FIELDS.map((f) => [f, o[f]]));
const byId = (a, b) => a.id - b.id;

export function fromFategc(json, current = null) {
  const cur = migrateFgoCollection(current ?? emptyCollection());
  const [profile, ...otherProfiles] = json.profiles;
  if (!profile) return { collection: cur, warnings: ['fategc.noProfile'] };
  const warnings = otherProfiles.length ? ['fategc.multipleProfiles'] : [];

  const servants = {};
  for (const s of profile.servants || []) {
    const id = String(s.id);
    const prev = cur.servants[id] || {};
    servants[id] = normServant({
      ascension: prev.ascension, grails: prev.grails, costumes: prev.costumes, date: prev.date,
      ...pickFields(s), goal: null,
    });
  }

  const goalSets = profile.goalSets || [];
  const selectedId = profile.selectedGoalSetId ?? goalSets[0]?.id ?? 1;
  const selected = goalSets.find((g) => g.id === selectedId);
  const orphanGoals = [];
  for (const g of selected?.goals || []) {
    const id = String(g.id);
    if (servants[id]) servants[id] = { ...servants[id], goal: normGoal(g) };
    else orphanGoals.push(g);
  }

  const { servants: _servants, ...profileRest } = profile;
  const { version, profiles: _profiles, ...root } = json;
  const fategc = {
    version,
    root,
    profile: { ...profileRest, goalSets: goalSets.filter((g) => g !== selected) },
    selectedGoalSetId: selectedId,
    selectedGoalSetName: selected?.name ?? DEFAULT_GOAL_SET_NAME,
    orphanGoals,
    otherProfiles,
  };
  return { collection: migrateFgoCollection({ ...cur, servants, fategc }), warnings };
}

export function toFategc(collection, now = Date.now()) {
  const keep = collection.fategc || {};
  const base = keep.profile || {};
  const selectedId = keep.selectedGoalSetId ?? 1;

  const entries = Object.entries(collection.servants);
  const servants = entries.map(([id, s]) => ({ id: Number(id), ...pickFields(s) })).sort(byId);
  const ownGoals = entries.filter(([, s]) => s.goal).map(([id, s]) => ({ id: Number(id), ...pickFields(s.goal) }));
  const ownGoalIds = new Set(ownGoals.map((g) => g.id));
  const orphans = (keep.orphanGoals || []).filter((g) => !ownGoalIds.has(g.id));
  const goals = [...orphans, ...ownGoals].sort(byId);
  const selectedSet = { id: selectedId, name: keep.selectedGoalSetName ?? DEFAULT_GOAL_SET_NAME, goals };
  const goalSets = [...(base.goalSets || []), selectedSet].sort(byId);

  const profile = {
    id: 1,
    name: 'Chaldea',
    friendCode: '',
    server: 'NA',
    servantSort: [],
    inventory: {},
    deductMaterialsOnUpdate: false,
    createdAt: now,
    ...base,
    servants,
    goalSets,
    selectedGoalSetId: selectedId,
    updatedAt: now,
  };
  return {
    version: keep.version ?? FATEGC_VERSION,
    profiles: [profile, ...(keep.otherProfiles || [])],
    ...(keep.root || {}),
  };
}
```

- [ ] **Step 4: Lancer**

Run: `node --test fgo/js/fategc.test.mjs`
Expected: PASS (9 tests).

Si le test d'aller-retour échoue, comparer avec `assert.deepEqual` : l'ordre des clés d'objet n'intervient pas, seul l'ordre des tableaux compte (`servants` et `goals` triés par `id`, `goalSets` trié par `id`). Ne pas modifier la fixture.

- [ ] **Step 5: Suite complète + commit**

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 215`, `# fail 0`.

```bash
git add fgo/js/fategc.mjs fgo/js/fategc.test.mjs
git commit -m "feat(fgo): import/export compatible fategc.com (aller-retour sans perte)

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```

---

### Task 7: GitHub Action `update-fgo.yml`

**Files:**
- Create: `.github/workflows/update-fgo.yml`

**Interfaces:**
- Consumes: `node fgo/scripts/fetch-fgo.mjs` (Task 3).

- [ ] **Step 1: Écrire le workflow**

`.github/workflows/update-fgo.yml` :
```yaml
name: Update FGO catalog

on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 2"  # mardis 06:00 UTC (FEH : lundi)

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
        run: node --max-old-space-size=4096 fgo/scripts/fetch-fgo.mjs

      - name: Commit if changed
        run: |
          if ! git diff --quiet -I'"generatedAt":' -- fgo/data/servants.json fgo/data/ces.json; then
            git config user.name "fgo-bot"
            git config user.email "fgo-bot@users.noreply.github.com"
            git add fgo/data/servants.json fgo/data/ces.json
            git commit -m "chore: update fgo catalog ($(date -u +%F))"
            git push
          else
            echo "No substantive catalog changes."
          fi
```

- [ ] **Step 2: Vérifier**

Run: `node -e "const y=require('fs').readFileSync('.github/workflows/update-fgo.yml','utf8'); for (const s of ['fgo/scripts/fetch-fgo.mjs','fgo/data/servants.json','fgo/data/ces.json','0 6 * * 2','node --test']) console.log(s, y.includes(s));"`
Expected: les 5 lignes finissent par `true`.

Run: `node --test 2>&1 | grep -E "^# (tests|pass|fail)"` → `# pass 215`, `# fail 0`.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/update-fgo.yml
git commit -m "ci(fgo): mise à jour hebdo du catalogue FGO

Co-Authored-By: <modèle> <noreply@anthropic.com>"
```
