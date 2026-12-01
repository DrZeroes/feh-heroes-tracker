# Mes jeux mobile companion — Design / Spec

> Date : 2026-12-01. Évolution du projet `feh-comp` (FEH Collection Tracker) en hub multi-jeux.
> Jeux : **Fire Emblem Heroes** (existant) + **Fate/Grand Order** (nouveau).
> Spec FEH d'origine : `feh-collection-tracker-design.md` (reste valable pour FEH).

---

## 1. Objectif

Transformer le site en **« Mes jeux mobile companion »** : une page d'accueil qui mène à un compagnon par jeu, chacun suivant le même principe que FEH :

- catalogue de référence **mis à jour automatiquement** (GitHub Action hebdo),
- collection personnelle **dans le navigateur** (`localStorage`) + export / import JSON, pas de compte,
- stats, wishlist, interface **bilingue EN / FR**,
- site **100 % statique**, vanilla HTML/JS/CSS, aucun build, aucune dépendance npm.

## 2. Décisions

| Sujet | Décision |
|---|---|
| Organisation | **Un repo, hub + sous-dossiers** `/feh/` et `/fgo/`, code commun dans `/shared/` |
| Approche de partage | **Extraire un socle commun** ; FEH déménage avec un minimum de changements ; FGO s'écrit sur le socle (pas de moteur générique piloté par config) |
| Repo | Renommé `DrZeroes/feh-heroes-tracker` → **`DrZeroes/mobile-companion`** (action manuelle de Thomas sur GitHub) ; URL `https://drzeroes.github.io/mobile-companion/`. L'ancienne URL Pages n'est pas redirigée (accepté). |
| Collection FEH | Clés `localStorage` **inchangées** (`feh-collection-v1`, `feh-lang`, `feh-theme`, `feh-catalog-prefs`, `feh-view`) : le `localStorage` dépend de l'origine `drzeroes.github.io`, pas du chemin → aucune perte |
| Source FGO | **Atlas Academy** exports JSON (`https://api.atlasacademy.io/export/…`) |
| Serveur FGO | Catalogue **JP complet** (noms EN traduits par Atlas) + flag `naAvailable` ; filtre « NA seulement » **activé par défaut** |
| Langue FGO | Interface EN/FR ; noms de servants / CE en **anglais** (pas de version FR officielle du jeu) |
| Onglets FGO v1 | Catalogue · Chaldéa · Stats · Wishlist · Craft Essences · À propos |

### Hors périmètre v1 (YAGNI)
Calculateur de matériaux (ascension / skills) · Command Codes · Mystic Codes · bannières / simulateur d'invocation · synchro cloud · troisième jeu (la structure le permet, rien n'est préparé au-delà).

---

## 3. Structure du repo (cible)

```
/index.html                 → hub « Mes jeux mobile companion »
/hub.js  /hub.css           → tuiles jeux + compteur « X / Y » lu dans le localStorage de chaque jeu
/shared/
    i18n.mjs                → resolveLang / makeTranslator (ex-feh/js/i18n.mjs) + fusion dicts commun + jeu
    theme.mjs               → thème clair/sombre (clé passée en paramètre)
    collection-io.mjs       → export (download JSON), import (lecture fichier, choix remplacer/fusionner)
    stats-bars.mjs          → barres de complétion CSS génériques (distribution → DOM)
    controls.mjs            → barre recherche / tri / bouton reset réutilisable (créé au Plan 2, pour FGO ; FEH garde sa toolbar)
    base.css                → variables, topbar, onglets, cartes, barres (commun aux deux jeux)
    i18n/en.json  fr.json   → chaînes communes (export, import, thème, statuts, hub)
/feh/                       → TOUT l'existant FEH déplacé : index.html app.js styles.css js/ data/ assets/ i18n/ scripts/
/fgo/
    index.html app.js styles.css
    js/       catalog-view.mjs  collection.mjs  stats.mjs  ce-view.mjs   (purs, testés)
    data/     servants.json  ces.json  servants.overrides.json
    i18n/     en.json  fr.json
    scripts/  fetch-fgo.mjs  lib/atlas.mjs  lib/normalize.mjs           (+ tests)
/.github/workflows/
    update-feh.yml          → ex update-heroes.yml, chemins feh/
    update-fgo.yml          → hebdo, fetch-fgo.mjs, commit si diff
/docs/                      → inchangé
/README.md                  → présente le hub et les deux jeux
```

- Chemins **relatifs** partout (`../shared/…` depuis un jeu) → fonctionne sous le sous-dossier Pages.
- `node --test` à la racine trouve les tests de `shared/`, `feh/` et `fgo/`.
- Chaque jeu charge **ses** dicts i18n fusionnés par-dessus les dicts communs (clé de jeu prioritaire).

### Règles du déménagement FEH
- `git mv` (historique conservé). Ajuster uniquement : imports vers `../shared/`, chemins `data/` des scripts, workflow.
- Modules FEH déjà génériques déplacés dans `shared/` : `i18n.mjs` (+ test). Le reste de `feh/js/` reste FEH.
- Extraction vers `shared/` **seulement** du code que FGO réutilise réellement (export/import, thème, barres, i18n). Pas de refacto de `feh/app.js` au-delà.
- Critère d'acceptation : tous les tests FEH passent, et l'appli FEH sous `/feh/` se comporte comme avant (catalogue, caserne, stats, wishlist, manuels, export/import, ancienne collection relue).

---

## 4. Hub (`/index.html`)

- Titre « Mes jeux mobile companion », tuile par jeu : nom, visuel (icône locale), lien `feh/` / `fgo/`, et compteur **« N possédés »** lu dans `localStorage` (`feh-collection-v1` → nombre de clés `owned` ; `fgo-collection-v1` → nombre de clés `servants`). Clé absente → « Commencer ».
- Toggle langue + thème partagés : clés **`mc-lang`** / **`mc-theme`** pour le hub ; chaque jeu garde ses clés (FEH inchangé).
- Aucune donnée catalogue chargée sur le hub.

---

## 5. FGO — données

### 5.1 Source Atlas Academy

Endpoints (exports statiques, mis à jour par Atlas à chaque maintenance) :

| Fichier | Usage |
|---|---|
| `export/JP/nice_servant_lang_en.json` | catalogue servants complet, champs riches (classe, carte NP, attribut, alignement, genre, illustrateur, doubleur, costumes, images) |
| `export/NA/basic_servant.json` | ensemble des `collectionNo` sortis en NA → `naAvailable` |
| `export/JP/nice_equip_lang_en.json` | Craft Essences |
| `export/NA/basic_equip.json` | CE sortis en NA |

- `fetch-fgo.mjs` : `fetch` natif Node 20, `User-Agent` explicite, retry back-off (max 5), aucune pause nécessaire (fichiers statiques).
- Les exports `nice_*` sont volumineux (dizaines de Mo) : lecture en mémoire acceptable en Action ; on n'écrit que les champs retenus.
- **Première tâche du plan** : télécharger une fois les 4 fichiers, vérifier les noms de champs réels et figer le mapping de §5.2 dans `lib/normalize.mjs` + tests sur un échantillon fixe (fixtures réduites commitées dans `fgo/scripts/fixtures/`).
- Filtres d'entrée : garder `type ∈ {normal, heroine}` (exclut ennemis / servants de quête), `collectionNo > 0`. CE : `collectionNo > 0`, **toutes conservées** (y compris CE de bond / commémoratives) ; leur type Atlas est stocké brut dans `ceType` et sert de filtre UI.

### 5.2 `fgo/data/servants.json` (généré)

```json
{
  "generatedAt": "2026-12-01T00:00:00Z",
  "source": "Atlas Academy exports (JP nice_servant_lang_en + NA basic_servant)",
  "count": 400,
  "servants": [
    {
      "id": 1,
      "name": "Mash Kyrielight",
      "className": "shielder",
      "rarity": 4,
      "attribute": "earth",
      "npCard": "arts",
      "npTarget": "support",
      "alignments": ["lawful", "good"],
      "gender": "female",
      "illustrator": "…",
      "voice": "…",
      "costumes": [{ "id": 100130, "name": "…" }],
      "image": "https://static.atlasacademy.io/…/status/…",
      "imageFull": "https://static.atlasacademy.io/…/charagraph/…",
      "naAvailable": true
    }
  ]
}
```

- `id` = `collectionNo` (clé primaire, aussi clé de la collection). Ordre de sortie = `collectionNo` (monotone dans le jeu) → tri « récents » = `id` desc.
- `className` : valeur Atlas en minuscules (`saber, archer, lancer, rider, caster, assassin, berserker, shielder, ruler, avenger, alterEgo, moonCancer, foreigner, pretender, beast`, …). Classes rares regroupées sous « Extra » dans le filtre si besoin d'espace ; valeur brute conservée.
- `npCard` ∈ `buster|arts|quick` ; `npTarget` ∈ `st|aoe|support` (dérivé de la fonction du NP ; servants à NP changeant : valeur de base).
- `gender` normalisé `female|male|other`.
- Images en **hotlink** CDN Atlas (comme FEH) ; `<img loading="lazy">` + tuile de repli (pastille classe + rareté).
- `servants.overrides.json` : même mécanique `patch` / `add` que FEH.

### 5.3 `fgo/data/ces.json` (généré)

```json
{ "generatedAt": "…", "count": 1500,
  "ces": [ { "id": 1, "name": "Tenacity", "rarity": 1, "ceType": "…", "image": "…", "naAvailable": true } ] }
```

---

## 6. FGO — collection utilisateur

Clé `localStorage` : **`fgo-collection-v1`** (versionnage par le champ `version`). Fichier d'export : `ma-collection-fgo.json`.

```json
{
  "version": 1,
  "updated": "YYYY-MM-DD",
  "servants": {
    "<id>": {
      "level": 1, "npLevel": 1, "bond": 0, "hpFou": 0, "atkFou": 0,
      "skill1": 1, "skill2": 1, "skill3": 1,
      "append1": 0, "append2": 0, "append3": 0, "append4": 0, "append5": 0,
      "card1": 0, "card2": 0, "card3": 0, "card4": 0, "card5": 0,
      "ascension": 0, "grails": 0, "costumes": [], "date": null,
      "goal": null
    }
  },
  "wanted": { "<id>": { "priority": "high|normal", "note": "" } },
  "ces": { "<id>": { "mlb": false, "copies": 1 } },
  "fategc": null
}
```

Les noms de champs des servants reprennent **exactement** ceux de fategc.com (§6.1), pour que la conversion soit directe. `ascension`, `grails`, `costumes`, `date` sont propres à notre appli.

Bornes (validées par `fgo/js/collection.mjs`, valeurs hors bornes ramenées dans les bornes) :

| Champ | Bornes |
|---|---|
| `npLevel` | 1–5 |
| `level` | 1–120 |
| `skill1..3` | 1–10 |
| `append1..5` | 0–10 (0 = non débloqué) |
| `card1..5` | 0–500, par pas de 20 (amélioration des cartes de commande Buster/Arts/Quick… dans l'ordre du deck du servant) |
| `bond` | 0–15 |
| `hpFou` / `atkFou` | 0–2000 (fous dorés inclus) |
| `ascension` | 0–4 |
| `grails` | 0–10 (palingenèse) |
| `costumes` | ids présents dans `servant.costumes` |
| `goal` | `null` ou objet aux mêmes champs fategc (`level`, `npLevel`, `bond`, `hpFou`, `atkFou`, `skill1..3`, `append1..5`, `card1..5`) = objectif de progression |
| `ces[id].copies` | ≥ 1 ; `mlb` booléen |

- Ajout d'un servant possédé → valeurs par défaut ci-dessus.
- Import : remplacer ou fusionner (fusion = l'import gagne par id) ; ids inconnus du catalogue gardés + avertissement (comme FEH).
- Module pur, testé : `addServant`, `removeServant`, `setServantField`, `setGoal`, `setWanted`, `setWantedPriority`, `setWantedNote`, `setCe`, `removeCe`, `migrateFgoCollection`.

### 6.1 Compatibilité fategc.com (export / import)

Objectif : pouvoir exporter sa Chaldéa au format de **fategc.com** (Servant Progression Manager) et l'importer là-bas, et inversement importer un export fategc. Le format n'est pas documenté par le site ; il est déduit d'un export réel (`fategc-user-data.json`, version `fategc-0.6.0`) :

```json
{ "version": "fategc-0.6.0",
  "profiles": [ { "id": 1, "name": "…", "friendCode": "…", "server": "NA",
      "servants": [ { "id": 413, "level": 112, "npLevel": 3, "bond": 12, "hpFou": 960, "atkFou": 870,
                      "skill1": 3, "skill2": 4, "skill3": 6,
                      "append1": 6, "append2": 4, "append3": 10, "append4": 0, "append5": 0,
                      "card1": 80, "card2": 240, "card3": 0, "card4": 120, "card5": 120 } ],
      "servantSort": [],
      "goalSets": [ { "id": 1, "name": "Default Goal Set", "goals": [ { "id": 16, "level": 79, "…": "mêmes champs" } ] } ],
      "selectedGoalSetId": 1,
      "inventory": { "<itemId>": 30 },
      "deductMaterialsOnUpdate": false, "createdAt": 1796118967197, "updatedAt": 1796120447887 } ],
  "gssr": "{…json en chaîne…}",
  "whats-new": 2 }
```

- `servants[].id` = **`collectionNo` Atlas** (1 = Mash) = notre `id`.
- Source : fategc s'appuie lui-même sur Atlas Academy + FGO Fandom Wiki (page Credit du site), donc mêmes `id`.
- **Bouton « Exporter pour fategc »** (topbar FGO) → télécharge `fategc-user-data.json` :
  - `servants` ← chaque servant possédé, **uniquement** les 18 champs fategc (nos champs propres sont omis), triés par `id`.
  - `goalSets` ← un set `{ id: 1, name: "Default Goal Set", goals }` où `goals` = servants ayant un `goal` (`{ id, ...goal }`).
  - Le reste (`name`, `friendCode`, `server`, `inventory`, autres `goalSets`, `servantSort`, `gssr`, `whats-new`, `createdAt`…) vient du bloc **`fategc`** mémorisé lors du dernier import fategc ; à défaut, valeurs neutres : `name: "Chaldea"`, `friendCode: ""`, `server: "NA"`, `inventory: {}`, `servantSort: []`, `selectedGoalSetId: 1`, `deductMaterialsOnUpdate: false`, `createdAt`/`updatedAt` = maintenant, `gssr` absent, `whats-new` absent.
  - `version` = celle du dernier import fategc, sinon `"fategc-0.6.0"`.
- **Import** : le bouton Importer détecte le format (`typeof version === 'string' && version.startsWith('fategc-')`). Pour fategc :
  - profil utilisé = **toujours le premier** ; avertissement s'il y en a plusieurs.
  - chaque `servants[]` → notre servant (18 champs fategc bornés ; `ascension`/`grails`/`costumes`/`date` conservés s'il existait déjà, sinon défauts).
  - goals du set `selectedGoalSetId` → `goal` des servants correspondants (goal d'un servant non possédé → ignoré + compté dans l'avertissement).
  - tout le JSON importé, **sans** `servants` ni le goal set sélectionné, est stocké dans `collection.fategc` → l'inventaire, le nom, le code ami, les autres goal sets survivent à un aller-retour.
  - mêmes choix remplacer / fusionner que l'import natif (sur la section `servants`).
- Module pur, testé : `fgo/js/fategc.mjs` — `isFategc(json) → boolean`, `toFategc(collection, now = Date.now()) → object`, `fromFategc(json, current) → { collection, warnings: string[] }`. Test d'aller-retour sur l'export réel (anonymisé : `name`, `friendCode` remplacés) commité en fixture `fgo/js/fixtures/fategc-sample.json`.

---

## 7. FGO — l'appli (`/fgo/`)

Même squelette que FEH : topbar (export, import, thème, langue, retour hub), onglets, routeur par hash, onglet mémorisé (`fgo-view`).

### 7.1 Catalogue (`#/catalogue`)
- Grille de cartes : portrait, nom, icône classe, étoiles de rareté, badge carte NP, badge « JP only » si `!naAvailable`, état possédé (NP affiché), ★ wishlist, bouton **[+]**.
- Filtres : classe, rareté, attribut, carte NP, cible NP, genre, statut (tous / possédés / manquants / voulus), **serveur (NA seulement par défaut / tous)**.
- Recherche : nom + illustrateur + doubleur. Tri : récents (`id` desc), `id` asc, nom, rareté.
- Clic → **fiche détail** : grand portrait, infos catalogue, et si possédé tous les champs de §6 éditables (steppers / selects), costumes en cases à cocher, bouton wishlist + priorité + note.
- Pagination par lots de 60 (comme FEH).

### 7.2 Chaldéa (`#/chaldea`)
- Liste des servants possédés, mêmes filtres/tri, édition inline des champs principaux (`npLevel`, ascension, niveau, skills, appends, bond), bouton retirer (confirm).

### 7.3 Stats (`#/stats`)
- Total possédés / catalogue (respecte le filtre serveur) + %.
- Jauges de complétion par **classe**, **rareté**, **attribut**, **carte NP**.
- Compteurs : NP5, skills 10/10/10, appends 1–3 à 10/10/10, append 4 et 5 débloqués (compteurs séparés), cartes de commande à 500 sur les 5 cartes, bond 15, servants palingénésés (`grails > 0`), niveau 120.
- Timeline obtentions par mois (`date`).
- Wishlist : voulus, dont manquants, par priorité.
- CE : possédées / total, MLB.

### 7.4 Wishlist (`#/wishlist`)
- Comme FEH : triée priorité puis `id` desc ; priorité et note éditables ; filtre « manquants seulement » ; message vide.

### 7.5 Craft Essences (`#/ces`)
- Grille CE : portrait, nom, rareté, badge JP only ; filtres rareté, statut, serveur, `ceType` ; recherche nom.
- Tap = possédé / non ; toggle MLB ; stepper copies.

### 7.6 À propos (`#/about`)
- Source Atlas Academy (lien), date de génération, vie privée (tout est local), mention « fan site non officiel, Fate/Grand Order © TYPE-MOON / FGO PROJECT ».

---

## 8. GitHub Actions

- `update-feh.yml` : l'actuel `update-heroes.yml` renommé, `node feh/scripts/fetch-heroes.mjs`, diff sur `feh/data/heroes.json`.
- `update-fgo.yml` : même modèle, cron hebdo **mardi 06:00 UTC** (décalé de FEH), `node fgo/scripts/fetch-fgo.mjs`, diff sur `fgo/data/servants.json` + `fgo/data/ces.json` en ignorant `generatedAt`, commit `chore: update fgo catalog (date)` par `fgo-bot`.
- Les deux workflows lancent `node --test` avant de régénérer.

---

## 9. Gestion d'erreurs

- Script FGO : endpoint en échec après retries → exit ≠ 0, aucun fichier écrit (pas de catalogue partiel). Nombre de servants < 90 % du précédent → échec explicite (garde-fou contre un export tronqué).
- Appli : `servants.json` introuvable → message dans la vue, pas de crash ; image en 404 → tuile de repli ; `localStorage` corrompu → collection vide + collection brute sauvegardée sous `fgo-collection-v1.bak` avant écrasement.

## 10. Tests

- `node:test`, aucune dépendance. Modules purs testés : `shared/*.mjs` (hors DOM), `fgo/js/*.mjs`, `fgo/scripts/lib/*.mjs` (normalisation sur fixtures Atlas réduites).
- Tests i18n : toutes les clés utilisées par `fgo/` existent en EN et FR (même principe que `i18n-keys.test.mjs`).
- Vérification manuelle avant merge : `node feh/scripts/serve.mjs` (ou un serveur racine) → hub, FEH (collection existante relue), FGO (ajout servant, édition, export/import).

## 11. Ordre d'implémentation

**Plan 1 — Hub + déménagement FEH**
1. `git mv` de l'existant vers `feh/`, ajustement des chemins (scripts, workflow, serve). Tests verts.
2. Extraction `shared/` (i18n, thème, export/import, barres, base.css) + tests ; FEH l'utilise. Tests verts, FEH identique.
3. Hub `index.html` + `hub.js` + i18n commun.
4. README. Thomas renomme le repo sur GitHub, puis mise à jour de `GH_REPO` et du remote local.

**Plan 2 — FGO**
1. Exploration des exports Atlas → fixtures + `lib/normalize.mjs` + tests.
2. `fetch-fgo.mjs` → `servants.json` + `ces.json` générés et commités.
3. `fgo/js/collection.mjs`, `catalog-view.mjs`, `stats.mjs`, `ce-view.mjs` (TDD).
4. `fgo/app.js` : Catalogue + fiche détail → Chaldéa → Stats → Wishlist → CE → À propos.
5. `update-fgo.yml`.
