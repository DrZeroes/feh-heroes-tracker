// ptcgp/js/prints.mjs - réimpressions : une même carte (même illustration) présente dans plusieurs extensions.
// Le nombre d'exemplaires est partagé entre toutes ses réimpressions. Pur, immuable.
import { setCount } from './collection.mjs';

export function printGroups(cards) {
  const byPrint = new Map();
  for (const c of cards) {
    if (!c.print) continue;
    if (!byPrint.has(c.print)) byPrint.set(c.print, []);
    byPrint.get(c.print).push(c.id);
  }
  const groups = new Map();
  for (const ids of byPrint.values()) {
    if (ids.length < 2) continue;
    for (const id of ids) groups.set(id, ids);
  }
  return groups;
}

export const linkedIds = (groups, id) => groups?.get(id) ?? [id];

export function setCountLinked(col, groups, id, n) {
  return linkedIds(groups, id).reduce((acc, x) => setCount(acc, x, n), col);
}

export function syncLinked(col, groups) {
  const seen = new Set();
  let out = col;
  for (const ids of groups.values()) {
    if (seen.has(ids)) continue;
    seen.add(ids);
    const max = Math.max(0, ...ids.map((x) => out.cards[x] || 0));
    out = ids.reduce((acc, x) => setCount(acc, x, max), out);
  }
  return out;
}

// Catalogue : une seule carte par groupe de réimpressions (la première rencontrée dans la liste triée/filtrée).
export function collapseReprints(list, groups) {
  const seen = new Set();
  return list.filter((c) => {
    const g = groups?.get(c.id);
    if (!g) return true;
    if (seen.has(g)) return false;
    seen.add(g);
    return true;
  });
}
