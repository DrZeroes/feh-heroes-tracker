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
