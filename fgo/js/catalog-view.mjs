// fgo/js/catalog-view.mjs - facettes, libellés, filtres et tri du catalogue FGO. Pur, sans DOM.
import { CLASS_ORDER, OBTAIN_ORDER } from '../scripts/lib/normalize.mjs';

export const FACETS = ['classGroup', 'rarity', 'attribute', 'npCard', 'npTarget', 'gender', 'obtain'];
export const ORDERS = {
  classGroup: CLASS_ORDER,
  rarity: [5, 4, 3, 2, 1, 0],
  attribute: ['human', 'sky', 'earth', 'star', 'beast'],
  npCard: ['buster', 'arts', 'quick'],
  npTarget: ['st', 'aoe', 'support'],
  gender: ['female', 'male', 'other'],
  obtain: OBTAIN_ORDER,
};
export const CE_TYPES = [
  'normal', 'svtEquipFriendShip', 'svtEquipEvent', 'svtEquipEventReward', 'svtEquipCampaign',
  'svtEquipChocolate', 'svtEquipExp', 'svtEquipManaExchange', 'unknown',
];
export const SORTS = ['id', 'name', 'rarity']; // clés de tri (sens : DEFAULT_DIR, inversable)
export const CHALDEA_SORTS = [...SORTS, 'date']; // + date d'invocation (servants possédés)

export const labelKey = (facet, value) => `${facet}.${value}`;

// Facettes affichées en boutons (sélection multiple) ; les autres restent en listes déroulantes.
export const CHIP_FACETS = ['classGroup', 'rarity', 'npCard', 'npTarget', 'obtain'];
export const SELECT_FACETS = FACETS.filter((f) => !CHIP_FACETS.includes(f));

// Icônes de classe Atlas Academy (classId du jeu, cadre doré « 3 »).
export const CLASS_ICON_IDS = {
  saber: 1, archer: 2, lancer: 3, rider: 4, caster: 5, assassin: 6, berserker: 7, shielder: 8,
  ruler: 9, alterEgo: 10, avenger: 11, moonCancer: 23, foreigner: 25, pretender: 28, beast: 33,
};
export const classIconUrl = (group) => (CLASS_ICON_IDS[group]
  ? `https://static.atlasacademy.io/JP/ClassIcons/class3_${CLASS_ICON_IDS[group]}.png` : null);

// Valeur de filtre → liste de chaînes (tableau = sélection multiple ; scalaire = ancien format).
export function selectedValues(v) {
  if (Array.isArray(v)) return v.filter((x) => x != null && x !== '').map(String);
  return v == null || v === '' ? [] : [String(v)];
}

export function toggleValue(v, value) {
  const cur = selectedValues(v);
  const s = String(value);
  return cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
}

export function facetOptions(list, facet) {
  const present = new Set(list.flatMap((s) => (Array.isArray(s[facet]) ? s[facet] : [s[facet]])).filter((v) => v != null));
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
  filters = {}, query = '', status = 'all', naOnly = true, owned = new Set(), wanted = new Set(), traits = [],
} = {}) {
  const wantTraits = (traits || []).filter(Boolean);
  return list.filter((s) => {
    if (naOnly && !s.naAvailable) return false;
    if (wantTraits.length && !wantTraits.every((tr) => (s.traits || []).includes(tr))) return false; // ET entre traits
    for (const f of FACETS) {
      const vals = selectedValues(filters[f]);
      const own = Array.isArray(s[f]) ? s[f].map(String) : [String(s[f])]; // facette multivaluée (obtain)
      if (vals.length && !vals.some((v) => own.includes(v))) return false;
    }
    if (!statusOk(String(s.id), status, owned, wanted)) return false;
    return matchesQuery(s, query, ['name', 'illustrator', 'voice']);
  });
}

// Tri « clé-sens » : id | name | rarity, asc | desc. Anciennes valeurs 'name' / 'rarity' acceptées.
const SORT_KEYS = {
  id: (a, b) => a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name),
  rarity: (a, b) => a.rarity - b.rarity,
};
// Tris sur les valeurs de la collection (colonnes de Ma Chaldéa + date d'invocation).
export const UNIT_SORTS = ['npLevel', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond', 'date'];
export const DEFAULT_DIR = { id: 'desc', name: 'asc', rarity: 'desc', ...Object.fromEntries(UNIT_SORTS.map((k) => [k, 'desc'])) };

export function parseSort(sort) {
  const [key, dir] = String(sort || '').split('-');
  if (!SORT_KEYS[key] && !UNIT_SORTS.includes(key)) return { key: 'id', dir: 'desc' };
  return { key, dir: dir === 'asc' || dir === 'desc' ? dir : DEFAULT_DIR[key] };
}

// units : { [id]: servant de la collection } pour les tris UNIT_SORTS ; valeur absente → toujours en fin de liste.
export function sortServants(list, sort = 'id-desc', units = {}) {
  const { key, dir } = parseSort(sort);
  const sign = dir === 'asc' ? 1 : -1;
  if (UNIT_SORTS.includes(key)) {
    const v = (s) => units[String(s.id)]?.[key] ?? null;
    return list.slice().sort((a, b) => {
      const x = v(a); const y = v(b);
      if (x == null || y == null) return (x == null) - (y == null) || b.id - a.id;
      const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
      return sign * c || b.id - a.id;
    });
  }
  return list.slice().sort((a, b) => sign * SORT_KEYS[key](a, b) || sign * (a.id - b.id));
}

// Libellé lisible d'un trait Atlas (camelCase → mots) et liste des traits présents, par fréquence.
export function traitLabel(name) {
  const words = String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function traitOptions(list) {
  const count = new Map();
  for (const s of list) for (const tr of s.traits || []) count.set(tr, (count.get(tr) || 0) + 1);
  return [...count].map(([name, n]) => ({ name, count: n }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// effects : types d'effet exigés (tous) ; obtain : mode d'obtention ; la recherche accepte aussi le n°.
export function filterCes(list, {
  rarity = null, ceType = null, query = '', status = 'all', naOnly = true, owned = new Set(),
  effects = [], obtain = null,
} = {}) {
  const need = Array.isArray(effects) ? effects : [];
  const q = String(query || '').trim().replace(/^#/, '');
  return list.filter((c) => {
    if (naOnly && !c.naAvailable) return false;
    if (rarity != null && rarity !== '' && String(c.rarity) !== String(rarity)) return false;
    if (ceType && c.ceType !== ceType) return false;
    if (obtain && c.obtain !== obtain) return false;
    if (need.length && !need.every((e) => (c.effects || []).includes(e))) return false;
    if (/^\d+$/.test(q)) return String(c.id) === q && statusOk(String(c.id), status, owned, new Set());
    if (!statusOk(String(c.id), status, owned, new Set())) return false;
    return matchesQuery(c, query, ['name']);
  });
}

// Sortie d'une CE : JP (exacte ou ≈) ; NA connue si sortie en NA, sinon estimation JP + décalage NA.
export function ceRelease(ce, lagDays, todayIso) {
  const jp = ce.releasedJP ? { date: ce.releasedJP, approx: ce.releasedJPApprox !== false } : null;
  if (ce.naAvailable) return { jp, na: ce.releasedNA ? { date: ce.releasedNA, approx: ce.releasedNAApprox !== false } : null };
  if (!jp || !Number.isFinite(lagDays)) return { jp, na: null };
  const est = new Date(Date.parse(jp.date) + lagDays * 86400000).toISOString().slice(0, 10);
  return { jp, na: { date: est, approx: true, estimate: true, passed: est < todayIso.slice(0, 10) } };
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

// Sortie NA : 'out' si déjà sortie ; sinon estimation = date JP + décalage NA actuel ('soon' si déjà dépassée).
export function naRelease(servant, lagDays, todayIso) {
  if (servant.naAvailable) return { status: 'out', date: null };
  if (!servant.releasedJP || !Number.isFinite(lagDays)) return { status: 'unknown', date: null };
  const est = new Date(Date.parse(servant.releasedJP) + lagDays * 86400000).toISOString().slice(0, 10);
  return { status: est < todayIso.slice(0, 10) ? 'soon' : 'estimate', date: est };
}
