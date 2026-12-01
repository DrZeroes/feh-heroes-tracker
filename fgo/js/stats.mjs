// fgo/js/stats.mjs - agrégats de l'onglet Stats FGO. Pur, sans DOM.

export const LEVEL_CAP = { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 };

// fategc ne transporte pas `grails` : un niveau au-delà du plafond de rareté prouve la palingenèse.
export function isGrailed(unit, rarity) {
  return unit.grails > 0 || unit.level > (LEVEL_CAP[rarity] ?? 90);
}

export const COUNTERS = ['np5', 'skills10', 'appends10', 'append4', 'append5', 'cards500', 'bond15', 'grailed', 'lv120'];
const all10 = (u, prefix) => [1, 2, 3].every((i) => u[`${prefix}${i}`] === 10);

export function counters(collection, byId) {
  const c = Object.fromEntries(COUNTERS.map((k) => [k, 0]));
  for (const [id, u] of Object.entries(collection.servants)) {
    if (u.npLevel === 5) c.np5 += 1;
    if (all10(u, 'skill')) c.skills10 += 1;
    if (all10(u, 'append')) c.appends10 += 1;
    if (u.append4 > 0) c.append4 += 1;
    if (u.append5 > 0) c.append5 += 1;
    if ([1, 2, 3, 4, 5].every((i) => u[`card${i}`] === 500)) c.cards500 += 1;
    if (u.bond === 15) c.bond15 += 1;
    const s = byId.get(id);
    if (s && isGrailed(u, s.rarity)) c.grailed += 1;
    if (u.level === 120) c.lv120 += 1;
  }
  return c;
}

export function completion(servants, owned, facet, order = []) {
  const total = new Map();
  const own = new Map();
  for (const s of servants) {
    for (const v of (Array.isArray(s[facet]) ? s[facet] : [s[facet]])) { // facette multivaluée (obtain)
      total.set(v, (total.get(v) || 0) + 1);
      if (owned.has(String(s.id))) own.set(v, (own.get(v) || 0) + 1);
    }
  }
  const extra = [...total.keys()].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => total.has(v)), ...extra]
    .map((v) => ({ value: v, owned: own.get(v) || 0, total: total.get(v) }));
}

export function timeline(collection) {
  const m = new Map();
  for (const u of Object.values(collection.servants)) {
    if (u.date) m.set(u.date.slice(0, 7), (m.get(u.date.slice(0, 7)) || 0) + 1);
  }
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([month, count]) => ({ month, count }));
}

export function wishlistSummary(collection, owned) {
  const ws = Object.entries(collection.wanted);
  const high = ws.filter(([, w]) => w.priority === 'high').length;
  return { wanted: ws.length, missing: ws.filter(([id]) => !owned.has(id)).length, high, normal: ws.length - high };
}

export function ceSummary(collection, ces) {
  const ids = new Set(ces.map((c) => String(c.id)));
  const own = Object.entries(collection.ces).filter(([id]) => ids.has(id));
  return { owned: own.length, total: ces.length, mlb: own.filter(([, c]) => c.mlb).length };
}
