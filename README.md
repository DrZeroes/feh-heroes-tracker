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
