// ptcgp/js/stats.mjs - agrégats de l'onglet Stats TCG Pocket. Pur.

export function completion(cards, owned, facet, order = []) {
  const total = new Map();
  const own = new Map();
  for (const c of cards) {
    const vals = facet === 'pack' ? (c.packs || []).filter((p) => p !== 'All') : (Array.isArray(c[facet]) ? c[facet] : [c[facet]]);
    for (const v of vals) { // 'pack' lit le champ multivalué packs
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
