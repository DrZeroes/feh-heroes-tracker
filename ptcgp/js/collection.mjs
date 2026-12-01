// ptcgp/js/collection.mjs - collection TCG Pocket : nombre d'exemplaires par carte + wishlist. Pur, immuable.

export const MAX_COPIES = 99;
const PRIORITIES = new Set(['high', 'normal']);
const todayIso = () => new Date().toISOString().slice(0, 10);

export function emptyCollection(today = todayIso()) {
  return { version: 1, updated: today, cards: {}, wanted: {} };
}

export function clampCount(n) {
  const i = Math.floor(Number(n));
  if (!Number.isFinite(i) || i < 0) return 0;
  return Math.min(MAX_COPIES, i);
}

function normWanted(w) {
  const o = w && typeof w === 'object' ? w : {};
  return { priority: PRIORITIES.has(o.priority) ? o.priority : 'normal', note: typeof o.note === 'string' ? o.note : '' };
}

const asObject = (v) => (v && typeof v === 'object' ? v : {});

export function migratePtcgpCollection(raw) {
  const r = asObject(raw);
  const cards = {};
  for (const [id, n] of Object.entries(asObject(r.cards))) {
    const c = clampCount(n);
    if (c > 0) cards[id] = c;
  }
  return {
    version: 1,
    updated: typeof r.updated === 'string' ? r.updated : todayIso(),
    cards,
    wanted: Object.fromEntries(Object.entries(asObject(r.wanted)).map(([id, w]) => [id, normWanted(w)])),
  };
}

const without = (obj, k) => {
  const { [k]: _drop, ...rest } = obj;
  return rest;
};

export function setCount(col, id, n) {
  const c = clampCount(n);
  const cur = col.cards[id] || 0;
  if (c === cur) return col;
  return { ...col, cards: c > 0 ? { ...col.cards, [id]: c } : without(col.cards, id) };
}

export const addCopy = (col, id) => setCount(col, id, (col.cards[id] || 0) + 1);
export const removeCopy = (col, id) => setCount(col, id, (col.cards[id] || 0) - 1);

export function setWanted(col, id, on) {
  const has = !!col.wanted[id];
  if (on === has) return col;
  return { ...col, wanted: on ? { ...col.wanted, [id]: normWanted({}) } : without(col.wanted, id) };
}

export function setWantedPriority(col, id, priority) {
  const cur = col.wanted[id];
  if (!cur || !PRIORITIES.has(priority) || cur.priority === priority) return col;
  return { ...col, wanted: { ...col.wanted, [id]: { ...cur, priority } } };
}

export function setWantedNote(col, id, note) {
  const cur = col.wanted[id];
  if (!cur) return col;
  return { ...col, wanted: { ...col.wanted, [id]: { ...cur, note: String(note ?? '') } } };
}

export const ownedIds = (col) => new Set(Object.keys(col.cards));
