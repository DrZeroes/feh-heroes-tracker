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

// Accueil : tous les boosters (extensions avec taux de tirage) où il reste des cartes à obtenir,
// classés par chance d'avoir au moins une carte nouvelle, puis par cartes nouvelles attendues.
export function allBoosters(cards, sets, owned) {
  const out = [];
  for (const set of sets) {
    if (!set.pullRates) continue;
    for (const b of boosterStats(cards, set, owned)) {
      if (b.missing > 0 && b.pAny != null) out.push({ set: set.code, ...b });
    }
  }
  return out.sort((a, b) => b.pAny - a.pAny || b.expectedNew - a.expectedNew || a.set.localeCompare(b.set));
}

// Accueil par série (comme le tableur « PTCGP Tracking ») : pour chaque booster, % possédé de ses cartes
// et chance d'au moins une carte nouvelle ; meilleur booster de la série. Les promos sont exclues.
export function seriesBoosters(cards, sets, owned) {
  const bySeries = new Map();
  for (const set of sets) {
    if (/^PROMO-/.test(set.code)) continue;
    const inSet = cards.filter((c) => c.set === set.code);
    const stats = new Map(boosterStats(cards, set, owned).map((b) => [b.pack, b]));
    for (const pack of set.packs || []) {
      const pool = inSet.filter((c) => c.packs.includes(pack) || c.packs.includes('All'));
      if (!pool.length) continue;
      const b = stats.get(pack);
      const entry = {
        set: set.code, pack, releaseDate: set.releaseDate ?? '', total: pool.length, missing: b.missing,
        pctOwned: (pool.length - b.missing) / pool.length, pAny: b.pAny, expectedNew: b.expectedNew,
      };
      if (!bySeries.has(set.series)) bySeries.set(set.series, []);
      bySeries.get(set.series).push(entry);
    }
  }
  const out = [...bySeries].map(([series, packs]) => {
    packs.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)); // tri stable : ordre des boosters gardé
    const rated = packs.filter((p) => p.pAny != null && p.missing > 0);
    const best = rated.length ? rated.reduce((m, p) => (p.pAny > m.pAny ? p : m)) : null;
    return { series, latest: packs[0]?.releaseDate ?? '', packs, best };
  });
  return out.sort((a, b) => b.latest.localeCompare(a.latest));
}

// Tri des boosters d'une série : 'date' (sortie), 'owned' (% possédé) ou 'chance' (carte nouvelle).
// Les boosters sans taux connu (chance null) restent toujours en fin de liste.
export const HOME_SORTS = ['date', 'owned', 'chance'];
export const HOME_DEFAULT_DIR = { date: 'desc', owned: 'asc', chance: 'desc' };
export function sortPacks(packs, key = 'date', dir = HOME_DEFAULT_DIR[key] ?? 'desc') {
  const val = { date: (p) => p.releaseDate, owned: (p) => p.pctOwned, chance: (p) => p.pAny }[key] ?? ((p) => p.releaseDate);
  const sign = dir === 'asc' ? 1 : -1;
  return packs.map((p, i) => [p, i]).sort(([a, i], [b, j]) => {
    const x = val(a); const y = val(b);
    if (x == null || y == null) return (x == null) - (y == null) || i - j;
    const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return sign * c || i - j;
  }).map(([p]) => p);
}
