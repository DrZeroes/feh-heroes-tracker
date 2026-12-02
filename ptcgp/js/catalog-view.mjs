// ptcgp/js/catalog-view.mjs - facettes, filtres et tri du catalogue TCG Pocket. Pur, sans DOM.
import { RARITY_ORDER } from '../scripts/lib/normalize.mjs';

export const CHIP_FACETS = ['set', 'pack', 'rarity', 'element', 'type'];
export const ELEMENT_ORDER = ['grass', 'fire', 'water', 'lightning', 'psychic', 'fighting', 'darkness', 'metal', 'dragon', 'colorless'];
export const TYPE_ORDER = ['pokemon', 'supporter', 'item', 'tool', 'stadium', 'Fossil'];
export const SORTS = ['id', 'name', 'rarity'];
export const DEFAULT_DIR = { id: 'asc', name: 'asc', rarity: 'desc' };

export const RARITY_SYMBOL = {
  C: '◆', U: '◆◆', R: '◆◆◆', RR: '◆◆◆◆', AR: '★', SR: '★★', SAR: '★★', IM: '★★★', UR: '♛', S: '✦', SSR: '✦✦', AN: '✧', PROMO: 'PROMO',
};
export const raritySymbol = (code) => RARITY_SYMBOL[code] ?? String(code ?? '');

export function selectedValues(v) {
  if (Array.isArray(v)) return v.filter((x) => x != null && x !== '').map(String);
  return v == null || v === '' ? [] : [String(v)];
}
export function toggleValue(v, value) {
  const cur = selectedValues(v);
  const s = String(value);
  return cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
}

export function parseSort(sort) {
  const [key, dir] = String(sort || '').split('-');
  if (!SORTS.includes(key)) return { key: 'id', dir: 'asc' };
  return { key, dir: dir === 'asc' || dir === 'desc' ? dir : DEFAULT_DIR[key] };
}

const valuesOf = (c, facet) => (facet === 'pack' ? c.packs : [c[facet]]).filter((v) => v != null && v !== 'All');

export function facetOptions(cards, facet, sets) {
  const present = new Set(cards.flatMap((c) => valuesOf(c, facet)));
  let order = [];
  if (facet === 'set') order = sets.map((s) => s.code);
  else if (facet === 'pack') order = [...new Set(sets.flatMap((s) => s.packs))];
  else if (facet === 'rarity') order = RARITY_ORDER;
  else if (facet === 'element') order = ELEMENT_ORDER;
  else if (facet === 'type') order = TYPE_ORDER;
  const extra = [...present].filter((v) => !order.includes(v)).sort((a, b) => String(a).localeCompare(String(b)));
  return [...order.filter((v) => present.has(v)), ...extra];
}

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterCards(cards, {
  filters = {}, query = '', status = 'all', owned = new Set(), wanted = new Set(),
} = {}) {
  const q = fold(query).trim();
  return cards.filter((c) => {
    for (const f of CHIP_FACETS) {
      const vals = selectedValues(filters[f]);
      if (!vals.length) continue;
      if (f === 'pack') {
        if (!c.packs.includes('All') && !vals.some((v) => c.packs.includes(v))) return false;
      } else if (!vals.includes(String(c[f]))) return false;
    }
    if (status === 'owned' && !owned.has(c.id)) return false;
    if (status === 'missing' && owned.has(c.id)) return false;
    if (status === 'wanted' && !wanted.has(c.id)) return false;
    if (q && ![c.name?.fr, c.name?.en, c.id].some((v) => fold(v).includes(q))) return false;
    return true;
  });
}

export function sortCards(cards, sort, sets, lang = 'fr') {
  const { key, dir } = parseSort(sort);
  const order = new Map(sets.map((s, i) => [s.code, i]));
  const pos = (c) => (order.get(c.set) ?? 999) * 10000 + c.number;
  const rank = (r) => { const i = RARITY_ORDER.indexOf(r); return i < 0 ? RARITY_ORDER.length : i; };
  const name = (c) => (lang === 'en' ? c.name.en : c.name.fr) ?? '';
  const cmp = {
    id: (a, b) => pos(a) - pos(b),
    name: (a, b) => name(a).localeCompare(name(b)),
    rarity: (a, b) => rank(a.rarity) - rank(b.rarity),
  }[key];
  const sign = dir === 'asc' ? 1 : -1;
  return cards.slice().sort((a, b) => sign * cmp(a, b) || pos(a) - pos(b));
}
