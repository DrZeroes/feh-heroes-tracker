# Pokémon TCG Pocket companion (`ptcgp/`) — Design / Spec

> Date : 2026-12-01. 3ᵉ jeu du hub « Mes jeux mobile companion », après FEH (`feh/`) et FGO (`fgo/`).
> Même principe : catalogue auto-mis à jour (GitHub Action hebdo), collection dans le navigateur (`localStorage`) + export/import JSON, stats, wishlist, interface EN/FR, site statique sans build ni dépendance npm.
> Spec du hub et conventions communes : `docs/superpowers/specs/2026-12-01-mobile-companion-design.md`. Implémentation de référence la plus proche : `fgo/`.

---

## 1. Décisions

| Sujet | Décision |
|---|---|
| Dossier, clés | `ptcgp/` ; `localStorage` : `ptcgp-collection-v1` (+ `.bak`), `ptcgp-lang`, `ptcgp-theme`, `ptcgp-view`, `ptcgp-prefs` ; export `ma-collection-ptcgp.json` |
| Données cartes | **flibustier/pokemon-tcg-pocket-database** (MIT, à jour : toutes les extensions jusqu'à C1, SP1, PROMO-C au 2026-12-01, 4 577 cartes) |
| Images | **TCGdex** (FR/EN, libre) si l'extension y a des images → sinon **Limitless TCG** (EN, hotlink CDN) → sinon vignette de repli. Choix validé par Thomas. |
| Suivi par carte | **nombre d'exemplaires** (0 = manquante) ; wishlist (priorité + note) |
| Fonction clé | **booster le plus rentable** : cartes nouvelles attendues par booster ouvert, d'après les vrais taux de tirage |
| Import existant | **import unique depuis le Google Sheet** de Thomas (modèle communautaire « PTCGP Tracking », un onglet par extension), lu dans le navigateur via l'export CSV public de Google (CORS autorisé, vérifié) |
| Langue des cartes | nom et image suivent la langue de l'interface (FR/EN) |

### Hors v1 (YAGNI)
Échanges / poussière d'éclat, decks, simulateur d'ouverture, cartes spéciales hors extensions numérotées, synchro continue avec le Google Sheet.

---

## 2. Sources (vérifiées le 2026-12-01)

Base : `https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/`

| Fichier | Contenu utile |
|---|---|
| `cards.extra.json` | `set`, `number`, `name` (EN), `rarity`, `packs[]`, `element`, `type`, `stage`, `health`, `retreatCost`, `weakness` |
| `cards.fr.json` | même clé (`set`, `number`) avec `name` FR |
| `sets.json` | `{ A: [...], B: [...], C: [...], Special: [...] }` ; chaque set : `code`, `releaseDate`, `count`, `name: { en, fr, … }`, `packs[]` |
| `rarities.json` | code → `label`, `group` (Diamond / Star / Crown / Shiny / Anomaly), `count` (nombre de symboles) |
| `pullRates.json` | `{ <set>: { <"Regular Pack" \| "Rare Pack" \| …>: { appearance_rate, cards, slots: { "1": { <rareté>: % }, … } } } }` — présent jusqu'à **B4b** ; absent pour C1, SP1 et les promos |

Valeurs observées :
- Raretés cartes : `C U R RR` (◆1 à ◆4), `AR SR SAR IM` (★), `UR` (♛), `S SSR` (chromatiques), `AN`. Les taux contiennent aussi des codes « foil » (`CF UF RF`) qui ne correspondent à aucune carte : ignorés.
- Types : `pokemon, Fossil, supporter, item, tool, stadium` ; stades `basic, 1, 2` ; éléments `grass fire water lightning psychic fighting darkness metal dragon colorless`.
- 218 cartes sont dans plusieurs boosters, 98 dans aucun (promos, missions).

Images :
- TCGdex : `https://assets.tcgdex.net/<fr|en>/tcgp/<setTcgdex>/<nnn>/low.webp` (`setTcgdex` : `PROMO-A` → `P-A`, sinon identique ; `nnn` = numéro sur 3 chiffres). Disponible au 2026-12-01 pour A1 → A4a, B1, B1a, P-A ; **absent** pour B2 et suivantes.
- Limitless : `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/<setL>/<setL>_<nnn>_EN_SM.webp` (`setL` : `PROMO-A` → `P-A`, `PROMO-B` → `P-B`, `PROMO-C` → `P-C`). Vérifié 200 pour A1, C1, P-A, P-B ; 403 pour SP1.

À la génération, le script **sonde une seule carte par extension** et par source (≈ 60 requêtes) et écrit pour chaque extension la source d'image retenue : `tcgdex`, `limitless` ou `none`. L'appli construit alors l'URL sans essais en cascade.

---

## 3. Catalogue généré

### `ptcgp/data/cards.json`
```json
{ "generatedAt": "…", "source": "flibustier/pokemon-tcg-pocket-database (MIT) …", "count": 4577,
  "cards": [
    { "id": "A1-001", "set": "A1", "number": 1, "name": { "en": "Bulbasaur", "fr": "Bulbizarre" },
      "rarity": "C", "packs": ["Mewtwo"], "element": "grass", "type": "pokemon", "stage": "basic", "health": 70 }
  ] }
```
- `id` = `<set>-<nnn>` (numéro sur 3 chiffres) = clé de la collection. Tri : ordre des extensions (`sets.json`) puis `number`.

### `ptcgp/data/sets.json`
```json
{ "generatedAt": "…", "sets": [
  { "code": "A1", "series": "A", "releaseDate": "2024-10-30", "count": 286,
    "name": { "en": "Genetic Apex", "fr": "Puissance Génétique" }, "packs": ["Charizard", "Mewtwo", "Pikachu"],
    "image": { "source": "tcgdex", "set": "A1" },
    "pullRates": { "Regular Pack": { "appearance_rate": 99.95, "slots": { "1": { "C": 100 } } } } }
] }
```
- `image.source` ∈ `tcgdex | limitless | none` ; `image.set` = code chez cette source.
- `pullRates` recopié tel quel depuis `pullRates.json`, ou `null`.
- Les noms de boosters des cartes (`card.packs`) et des extensions (`set.packs`) doivent correspondre. **Première tâche du plan** : le vérifier sur les données réelles et normaliser si besoin (ex. `"Mewtwo"` côté carte contre `"Dual Fusion Mega Mewtwo X"` côté extension), avec un test qui garantit que chaque `card.packs[i]` existe dans `set.packs`, hors `"All"` (cartes de toutes les boosters d'une extension).

Garde-fous du script (comme FGO) : rien n'est écrit si une source échoue ; plancher de 4 000 cartes ; refus si baisse > 10 % par rapport au fichier précédent ; un fichier précédent illisible bloque l'écriture.

---

## 4. Collection

```json
{ "version": 1, "updated": "YYYY-MM-DD",
  "cards": { "A1-001": 3 },
  "wanted": { "A1-284": { "priority": "high", "note": "" } } }
```
- `cards[id]` = nombre d'exemplaires, entier 1–99. Une carte à 0 est **absente** de l'objet. Possédée = présente.
- `wanted` : même forme que FGO.
- Module pur `ptcgp/js/collection.mjs` : `emptyCollection`, `migratePtcgpCollection`, `setCount(col, id, n)`, `addCopy`, `removeCopy`, `setWanted`, `setWantedPriority`, `setWantedNote`, `ownedIds`. Mutations immuables.

### Import depuis le Google Sheet (« PTCGP Tracking »)
- L'utilisateur colle le lien de son tableur, partagé « toute personne disposant du lien ». L'appli en extrait l'id et lit chaque onglet d'extension via `https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv&sheet=<onglet>`.
- Onglets lus : les codes d'extension du catalogue, avec `PROMO-A/B/C` ↔ onglets `P-A/P-B/P-C`. Un onglet absent est ignoré et signalé.
- Lignes : la colonne B `"A1 001"` donne l'id `A1-001`. La colonne A `TRUE/FALSE` dit si la carte est possédée. Le nombre d'exemplaires est la colonne **juste après l'en-tête `Max`** (sa position varie selon l'onglet : P sur A1, plus loin sur B4b). Exemplaires = max(nombre lu, 1 si possédée), 0 sinon. Les lignes sans id valide (totaux, lignes vides) sont ignorées.
- Résultat : comme l'import natif, mode remplacer ou fusionner, avec un résumé (cartes importées, onglets manquants, ids inconnus du catalogue).
- Module pur `ptcgp/js/sheet-import.mjs` (`sheetIdFromUrl`, `tabNameFor`, `parseCsv`, `parseSetTab`) testé sur des extraits réels du tableur (fixture anonyme : uniquement ids, booléens, nombres).

---

## 5. Booster le plus rentable

Pour une extension et un booster `P`, et pour chaque type de pack (`Regular Pack`, `Rare Pack`, …) avec sa probabilité `appearance_rate` :
- la probabilité qu'un emplacement donne une carte précise `c` vaut `slot[rareté(c)] / 100 / n(P, rareté(c))`. Ici `n` est le nombre de cartes de cette rareté tirables dans le booster `P` (cartes dont `packs` contient `P` ou `"All"`) ;
- les **cartes nouvelles attendues par booster** = Σ sur les emplacements, Σ sur les cartes manquantes de `P`, de cette probabilité, pondérée par `appearance_rate`.

L'onglet Extensions classe les boosters par cartes nouvelles attendues, avec aussi la probabilité d'obtenir au moins une carte nouvelle. Une extension sans `pullRates` (C1, SP1) affiche « taux de tirage inconnus » et reste triée par nombre de cartes manquantes. Module pur `ptcgp/js/boosters.mjs`, testé avec des taux simples où le résultat se calcule à la main.

---

## 6. Interface (`ptcgp/`)

Même squelette que FGO (`ctx`, vues chargées à la demande, helpers DOM `h()` sans `innerHTML`).
- **Catalogue** :
  - grille de cartes avec image, n°, nom, symbole de rareté, et un compteur **− n +** directement sur la carte ;
  - ligne du haut : recherche, statut (Tous / Possédées / Manquantes / Voulues) et tri (N° / Nom / Rareté, sens inversable) ;
  - panneau « Filtres ⇅ » en boutons à sélection multiple : extension, booster (selon les extensions choisies), rareté, élément, type ;
  - fiche détail au clic : grande image, infos, exemplaires, wishlist.
- **Extensions** : une carte par extension (nom, date, complétion globale et par rareté, barre), puis la liste des boosters triés par cartes nouvelles attendues.
- **Stats** : total possédé / catalogue, jauges par extension, rareté, élément et type, exemplaires en double (copies > 1), ligne wishlist.
- **Wishlist** : comme FGO.
- **À propos** : sources (flibustier MIT, TCGdex, Limitless), date de génération, vie privée, mention « Fan site non officiel. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc. / The Pokémon Company ».
- Hub : nouvelle entrée `GAMES` `{ id: 'ptcgp', path: 'ptcgp/', lsKey: 'ptcgp-collection-v1', field: 'cards', ready: true }`, avec une icône et les clés `game.ptcgp`.

---

## 7. Tests

- `node --test` à la racine : modules purs (normalisation, collection, import du tableur, boosters, vue catalogue, stats) ; textes i18n EN/FR avec la même vérification inter-couches et le même scan du code que FGO.
- Fixtures réduites tirées des vraies sources (quelques cartes de A1, B4b, C1, PROMO-A, SP1 ; extraits CSV du tableur).
- Vérification navigateur par Thomas avant mise en ligne.
