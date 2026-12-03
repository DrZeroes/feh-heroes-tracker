// fgo/js/collection.mjs - collection FGO : forme, bornes, mutations immuables. Pur, sans DOM.
// Les champs servants reprennent exactement ceux de fategc.com (cf. fategc.mjs).

export const FATEGC_FIELDS = [
  'level', 'npLevel', 'bond', 'hpFou', 'atkFou', 'skill1', 'skill2', 'skill3',
  'append1', 'append2', 'append3', 'append4', 'append5', 'card1', 'card2', 'card3', 'card4', 'card5',
];

// [min, max, défaut, pas]
const BOUNDS = {
  level: [1, 120, 1, 1], npLevel: [1, 5, 1, 1], bond: [0, 15, 0, 1],
  hpFou: [0, 3000, 0, 1], atkFou: [0, 3000, 0, 1],
  skill1: [1, 10, 1, 1], skill2: [1, 10, 1, 1], skill3: [1, 10, 1, 1],
  append1: [0, 10, 0, 1], append2: [0, 10, 0, 1], append3: [0, 10, 0, 1], append4: [0, 10, 0, 1], append5: [0, 10, 0, 1],
  card1: [0, 500, 0, 20], card2: [0, 500, 0, 20], card3: [0, 500, 0, 20], card4: [0, 500, 0, 20], card5: [0, 500, 0, 20],
  ascension: [0, 4, 0, 1], grails: [0, 10, 0, 1],
};

export const SERVANT_DEFAULTS = Object.freeze({
  ...Object.fromEntries(FATEGC_FIELDS.map((f) => [f, BOUNDS[f][2]])),
  ascension: 0, grails: 0, costumes: Object.freeze([]), date: null, goal: null,
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PRIORITIES = new Set(['high', 'normal']);
const todayIso = () => new Date().toISOString().slice(0, 10);
const key = (id) => String(id);

export function emptyCollection(today = todayIso()) {
  return { version: 1, updated: today, servants: {}, wanted: {}, ces: {}, fategc: null };
}

export function clampField(field, value) {
  const [min, max, def, step] = BOUNDS[field];
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return def;
  const v = Math.min(max, Math.max(min, n));
  return step > 1 ? v - (v % step) : v;
}

export function normGoal(g) {
  if (!g || typeof g !== 'object') return null;
  return Object.fromEntries(FATEGC_FIELDS.map((f) => [f, clampField(f, g[f] ?? BOUNDS[f][2])]));
}

function normCostumes(list) {
  if (!Array.isArray(list)) return [];
  const ids = list.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return [...new Set(ids)];
}

export function normServant(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const f of FATEGC_FIELDS) out[f] = clampField(f, r[f] ?? BOUNDS[f][2]);
  out.ascension = clampField('ascension', r.ascension ?? 0);
  out.grails = clampField('grails', r.grails ?? 0);
  out.costumes = normCostumes(r.costumes);
  out.date = typeof r.date === 'string' && DATE_RE.test(r.date) ? r.date : null;
  out.goal = normGoal(r.goal);
  return out;
}

function normWanted(w) {
  const o = w && typeof w === 'object' ? w : {};
  return {
    priority: PRIORITIES.has(o.priority) ? o.priority : 'normal',
    note: typeof o.note === 'string' ? o.note : '',
  };
}

// CE possédée : lb = limit break 0-4 (4 = MLB, « mlb » en est déduit et gardé pour compatibilité),
// niveau (1-100, null = non renseigné), exemplaires (1-99), date d'ajout ('YYYY-MM-DD' ou null).
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const CE_MAX_LEVEL = 100;
function normCe(c) {
  const o = c && typeof c === 'object' ? c : {};
  const int = (v) => (v === null || v === '' || v === undefined ? NaN : Math.round(Number(v)));
  const lbRaw = int(o.lb);
  const lb = Number.isFinite(lbRaw) ? Math.max(0, Math.min(4, lbRaw)) : (o.mlb ? 4 : 0);
  const lv = int(o.level);
  const copies = Math.floor(Number(o.copies));
  return {
    mlb: lb === 4,
    lb,
    level: Number.isFinite(lv) ? Math.max(1, Math.min(CE_MAX_LEVEL, lv)) : null,
    copies: Number.isFinite(copies) && copies >= 1 ? Math.min(99, copies) : 1,
    date: typeof o.date === 'string' && ISO_DAY.test(o.date) ? o.date : null,
  };
}

const mapValues = (obj, fn) => Object.fromEntries(
  Object.entries(obj && typeof obj === 'object' ? obj : {}).map(([k, v]) => [k, fn(v)]),
);

export function migrateFgoCollection(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: 1,
    updated: typeof r.updated === 'string' ? r.updated : todayIso(),
    servants: mapValues(r.servants, normServant),
    wanted: mapValues(r.wanted, normWanted),
    ces: mapValues(r.ces, normCe),
    fategc: r.fategc && typeof r.fategc === 'object' ? r.fategc : null,
  };
}

const withSection = (col, section, value) => ({ ...col, [section]: value });
const without = (obj, k) => {
  const { [k]: _drop, ...rest } = obj;
  return rest;
};

// Nouveau servant : date d'invocation = aujourd'hui (modifiable ensuite).
export function addServant(col, id, today = todayIso()) {
  if (col.servants[key(id)]) return col;
  return withSection(col, 'servants', { ...col.servants, [key(id)]: normServant({ date: today }) });
}

export function removeServant(col, id) {
  return withSection(col, 'servants', without(col.servants, key(id)));
}

const EDITABLE = new Set([...FATEGC_FIELDS, 'ascension', 'grails', 'costumes', 'date']);

export function setServantField(col, id, field, value) {
  const cur = col.servants[key(id)];
  if (!cur || !EDITABLE.has(field)) return col;
  const next = normServant({ ...cur, [field]: value });
  return withSection(col, 'servants', { ...col.servants, [key(id)]: next });
}

export function setGoal(col, id, goal) {
  const cur = col.servants[key(id)];
  if (!cur) return col;
  return withSection(col, 'servants', { ...col.servants, [key(id)]: { ...cur, goal: normGoal(goal) } });
}

export function setWanted(col, id, on) {
  const has = !!col.wanted[key(id)];
  if (on && has) return col;
  if (on) return withSection(col, 'wanted', { ...col.wanted, [key(id)]: normWanted({}) });
  return withSection(col, 'wanted', without(col.wanted, key(id)));
}

export function setWantedPriority(col, id, priority) {
  const cur = col.wanted[key(id)];
  if (!cur || !PRIORITIES.has(priority)) return col;
  return withSection(col, 'wanted', { ...col.wanted, [key(id)]: { ...cur, priority } });
}

export function setWantedNote(col, id, note) {
  const cur = col.wanted[key(id)];
  if (!cur) return col;
  return withSection(col, 'wanted', { ...col.wanted, [key(id)]: { ...cur, note: String(note ?? '') } });
}

export function setCe(col, id, patch = {}) {
  const cur = col.ces[key(id)] || { lb: 0, copies: 1 };
  const p = { ...patch };
  // Ancien réglage « MLB oui/non » : il pilote le limit break.
  if ('mlb' in p && !('lb' in p)) p.lb = p.mlb ? 4 : (cur.lb === 4 ? 0 : cur.lb);
  delete p.mlb;
  return withSection(col, 'ces', { ...col.ces, [key(id)]: normCe({ ...cur, ...p }) });
}

// Ajout d'une CE à la collection, datée du jour.
export function addCe(col, id, today = todayIso()) {
  return setCe(col, id, { date: today });
}

export function removeCe(col, id) {
  return withSection(col, 'ces', without(col.ces, key(id)));
}

export function ownedIds(col) {
  return new Set(Object.keys(col.servants));
}

export const SKILL_FIELDS = ['skill1', 'skill2', 'skill3'];
export const APPEND_FIELDS = ['append1', 'append2', 'append3', 'append4', 'append5'];

// « Tous à N » : met plusieurs champs d'un servant à la même valeur (bornée champ par champ).
export function setFields(col, id, fields, value) {
  const cur = col.servants[key(id)];
  if (!cur) return col;
  const patch = Object.fromEntries(fields.filter((f) => EDITABLE.has(f)).map((f) => [f, value]));
  return withSection(col, 'servants', { ...col.servants, [key(id)]: normServant({ ...cur, ...patch }) });
}

// Niveau max sans graal selon la rareté (0★ 65, 1★ 60, 2★ 65, 3★ 70, 4★ 80, 5★ 90).
const MAX_LEVEL = { 0: 65, 1: 60, 2: 65, 3: 70, 4: 80, 5: 90 };
export const maxLevel = (rarity) => MAX_LEVEL[rarity] ?? 90;
