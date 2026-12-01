// fgo/js/catalog-view.mjs - facettes, libellés, filtres et tri du catalogue FGO. Pur, sans DOM.
import { CLASS_ORDER } from '../scripts/lib/normalize.mjs';

export const FACETS = ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender'];
export const ORDERS = {
  classGroup: CLASS_ORDER,
  rarity: [5, 4, 3, 2, 1, 0],
  attribute: ['human', 'sky', 'earth', 'star', 'beast'],
  npCard: ['buster', 'arts', 'quick'],
  npTarget: ['st', 'aoe', 'support'],
  gender: ['female', 'male', 'other'],
};
export const CE_TYPES = [
  'normal', 'svtEquipFriendShip', 'svtEquipEvent', 'svtEquipEventReward', 'svtEquipCampaign',
  'svtEquipChocolate', 'svtEquipExp', 'svtEquipManaExchange', 'unknown',
];
export const SORTS = ['id-desc', 'id-asc', 'name', 'rarity'];

export const labelKey = (facet, value) => `${facet}.${value}`;

export function facetOptions(list, facet) {
  const present = new Set(list.map((s) => s[facet]).filter((v) => v != null));
  const order = ORDERS[facet] || [];
  const extra = [...present].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => present.has(v)), ...extra];
}

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function matchesQuery(item, query, fields) {
  const q = fold(query).trim();
  if (!q) return true;
  return fields.some((f) => fold(item[f]).includes(q));
}

const statusOk = (id, status, owned, wanted) => {
  if (status === 'owned') return owned.has(id);
  if (status === 'missing') return !owned.has(id);
  if (status === 'wanted') return wanted.has(id);
  return true;
};

export function filterServants(list, {
  filters = {}, query = '', status = 'all', naOnly = true, owned = new Set(), wanted = new Set(),
} = {}) {
  return list.filter((s) => {
    if (naOnly && !s.naAvailable) return false;
    for (const f of FACETS) {
      const v = filters[f];
      if (v != null && v !== '' && String(s[f]) !== String(v)) return false;
    }
    if (!statusOk(String(s.id), status, owned, wanted)) return false;
    return matchesQuery(s, query, ['name', 'illustrator', 'voice']);
  });
}

const SORT_FNS = {
  'id-desc': (a, b) => b.id - a.id,
  'id-asc': (a, b) => a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name) || a.id - b.id,
  rarity: (a, b) => b.rarity - a.rarity || b.id - a.id,
};

export function sortServants(list, sort = 'id-desc') {
  return list.slice().sort(SORT_FNS[sort] || SORT_FNS['id-desc']);
}

export function filterCes(list, {
  rarity = null, ceType = null, query = '', status = 'all', naOnly = true, owned = new Set(),
} = {}) {
  return list.filter((c) => {
    if (naOnly && !c.naAvailable) return false;
    if (rarity != null && rarity !== '' && String(c.rarity) !== String(rarity)) return false;
    if (ceType && c.ceType !== ceType) return false;
    if (!statusOk(String(c.id), status, owned, new Set())) return false;
    return matchesQuery(c, query, ['name']);
  });
}

export function costumeOptions(servant) {
  const seen = new Map();
  return (servant.costumes || []).map((c, i) => {
    const base = c.name || `#${i + 1}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return { id: c.id, label: n > 1 ? `${base} (${n})` : base };
  });
}
