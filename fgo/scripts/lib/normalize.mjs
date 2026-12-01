// fgo/scripts/lib/normalize.mjs - exports Atlas Academy → catalogue FGO. Pur.

export const CARD = { 1: 'arts', 2: 'buster', 3: 'quick' };
const NP_TARGET = { attackEnemyAll: 'aoe', attackEnemyOne: 'st', support: 'support' };

export const CLASS_ORDER = [
  'saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker', 'shielder',
  'ruler', 'avenger', 'alterEgo', 'moonCancer', 'foreigner', 'pretender', 'beast',
];

export function classGroup(className) {
  return /^(beast|unBeast|uOlgaMarie)/.test(className) ? 'beast' : className;
}

export function normGender(g) {
  return g === 'female' || g === 'male' ? g : 'other';
}

export function alignmentsOf(traits) {
  return (traits || [])
    .map((t) => t.name)
    .filter((n) => /^alignment[A-Z]/.test(n))
    .map((n) => n.slice('alignment'.length).toLowerCase());
}

export function isPlayableServant(s) {
  return (s.type === 'normal' || s.type === 'heroine') && s.collectionNo > 0;
}

export function isCe(e) {
  return e.type === 'servantEquip' && e.collectionNo > 0;
}

export function naNameMap(list) {
  return new Map((list || []).filter((x) => x.collectionNo > 0).map((x) => [x.collectionNo, x.name]));
}

export function normalizeServant(s, naNames) {
  const np = (s.noblePhantasms || [])[0] || {};
  return {
    id: s.collectionNo,
    name: naNames.get(s.collectionNo) ?? s.name,
    className: s.className,
    classGroup: classGroup(s.className),
    rarity: s.rarity,
    attribute: s.attribute,
    deck: (s.cards || []).map((c) => CARD[c] ?? null),
    npCard: CARD[np.card] ?? null,
    npTarget: NP_TARGET[(np.effectFlags || [])[0]] ?? null,
    alignments: alignmentsOf(s.traits),
    gender: normGender(s.gender),
    illustrator: s.profile?.illustrator || '',
    voice: s.profile?.cv || '',
    costumes: Object.entries(s.profile?.costume || {})
      .map(([id, c]) => ({ id: Number(id), name: c.shortName || '' })),
    image: s.extraAssets?.faces?.ascension?.['1'] ?? null,
    imageFull: s.extraAssets?.charaGraph?.ascension?.['1'] ?? null,
    naAvailable: naNames.has(s.collectionNo),
  };
}

export function normalizeCe(e, naNames) {
  return {
    id: e.collectionNo,
    name: naNames.get(e.collectionNo) ?? e.name,
    rarity: e.rarity,
    ceType: e.flag,
    image: e.face ?? null,
    naAvailable: naNames.has(e.collectionNo),
  };
}

export function applyOverrides(items, overrides) {
  const patch = overrides?.patch || {};
  const out = items.map((it) => (patch[String(it.id)] ? { ...it, ...patch[String(it.id)] } : it));
  for (const add of overrides?.add || []) {
    const i = out.findIndex((it) => it.id === add.id);
    if (i >= 0) out[i] = add; else out.push(add);
  }
  return out;
}

const byId = (a, b) => a.id - b.id;

export function buildServants(jp, na, overrides = {}) {
  const naNames = naNameMap(na);
  const list = jp.filter(isPlayableServant).map((s) => normalizeServant(s, naNames));
  return applyOverrides(list, overrides).sort(byId);
}

export function buildCes(jp, na) {
  const naNames = naNameMap(na);
  return jp.filter(isCe).map((e) => normalizeCe(e, naNames)).sort(byId);
}
