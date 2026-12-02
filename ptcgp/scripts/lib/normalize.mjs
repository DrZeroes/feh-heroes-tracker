// ptcgp/scripts/lib/normalize.mjs - données flibustier/pokemon-tcg-pocket-database → catalogue. Pur.

export const PROMO_TAB = { 'PROMO-A': 'P-A', 'PROMO-B': 'P-B', 'PROMO-C': 'P-C' };
export const RARITY_ORDER = ['C', 'U', 'R', 'RR', 'AR', 'SR', 'SAR', 'IM', 'UR', 'S', 'SSR', 'AN', 'PROMO'];
export const isPromoSet = (code) => /^PROMO-/.test(code); // en jeu, les promos n'affichent pas de rareté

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
        rarity: isPromoSet(c.set) ? 'PROMO' : (c.rarity ?? null),
        rarityCode: c.rarity ?? null, // code de la source (interne au jeu, aussi pour les promos)
        packs: c.packs || [],
        element: c.element ?? null,
        type: c.type ?? null,
        stage: normStage(c.stage),
        health: c.health ?? null,
        print: typeof c.image === 'string' ? c.image.replace(/\.webp$/, '') : null, // même illustration = même carte réimprimée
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

// Taux de la source d'abord ; les taux saisis à la main ne servent que pour les extensions qu'elle n'a pas encore.
export function mergePullRates(source, manual) {
  const out = { ...(source || {}) };
  for (const [code, rates] of Object.entries(manual || {})) {
    if (code.startsWith('_')) continue;
    if (!out[code]) out[code] = rates;
  }
  return out;
}
