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

export function normalizeServant(s, naNames, obtains = new Map(), released = new Map()) {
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
    obtain: obtains.get(s.collectionNo) ?? [],
    releasedJP: released.get(s.collectionNo) ?? null,
    svtId: s.id ?? null,
    traits: traitsOf(s.traits),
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

export function buildServants(jp, na, overrides = {}, obtains = new Map(), released = new Map()) {
  const naNames = naNameMap(na);
  const list = jp.filter(isPlayableServant).map((s) => normalizeServant(s, naNames, obtains, released));
  return applyOverrides(list, overrides).sort(byId);
}

// CE du catalogue JP + CE exclusives au NA (ex. « English Version Nth Anniversary Celebration », n° 4020xx).
export function buildCes(jp, na) {
  const naNames = naNameMap(na);
  const list = jp.filter(isCe).map((e) => normalizeCe(e, naNames));
  const jpIds = new Set(list.map((c) => c.id));
  for (const e of (na || []).filter(isCe)) if (!jpIds.has(e.collectionNo)) list.push(normalizeCe(e, naNames));
  return list.sort(byId);
}

// Modes d'obtention (données de l'appli Chaldea, chaldea-center/chaldea-data, wiki/servants.json).
export const OBTAIN_ORDER = ['permanent', 'limited', 'story', 'friendPoint', 'eventReward', 'clearReward', 'heroine', 'unavailable'];
const obtainRank = (o) => { const i = OBTAIN_ORDER.indexOf(o); return i < 0 ? OBTAIN_ORDER.length : i; };

export function obtainMap(list) {
  const m = new Map();
  for (const s of list || []) {
    if (!(s.collectionNo > 0) || !Array.isArray(s.obtains)) continue;
    m.set(s.collectionNo, [...new Set(s.obtains)].sort((a, b) => obtainRank(a) - obtainRank(b) || a.localeCompare(b)));
  }
  return m;
}

// Date de sortie JP → 'YYYY-MM-DD' à l'heure du Japon (UTC+9). Source : Chaldea `releasedAt` ;
// à défaut, début de la première bannière JP qui met le servant en avant (puSvt), identique à releasedAt
// dans tous les cas vérifiés (210/210 au 2026-12-01).
const jstDate = (sec) => new Date((sec + 9 * 3600) * 1000).toISOString().slice(0, 10);

export function releaseMap(list, summons = []) {
  const firstBanner = new Map();
  for (const b of summons || []) {
    const start = b?.startTime?.JP;
    if (!Number.isFinite(start) || start <= 0) continue;
    for (const id of b.puSvt || []) if (!firstBanner.has(id) || start < firstBanner.get(id)) firstBanner.set(id, start);
  }
  const m = new Map();
  for (const s of list || []) {
    if (!(s.collectionNo > 0)) continue;
    const sec = Number.isFinite(s.releasedAt) && s.releasedAt > 0 ? s.releasedAt : firstBanner.get(s.collectionNo);
    if (sec) m.set(s.collectionNo, jstDate(sec));
  }
  return m;
}

// Décalage NA/JP (jours) = date de génération − sortie JP du servant NA le plus récent.
export function naLagDays(servants, nowIso) {
  const dates = servants.filter((s) => s.naAvailable && s.releasedJP).map((s) => s.releasedJP).sort();
  if (!dates.length) return null;
  return Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(dates.at(-1))) / 86400000));
}

// Traits Atlas utiles au filtre : on retire ceux déjà couverts par une facette (genre, classe, attribut,
// alignement, rareté) et les marqueurs techniques.
const TRAIT_SKIP = new Set(['servant', 'canBeInBattle', 'unknown']);
export function traitsOf(traits) {
  const names = (traits || []).map((t) => t?.name).filter((n) => typeof n === 'string'
    && !TRAIT_SKIP.has(n) && !/^(gender|class|attribute|alignment)[A-Z]/.test(n) && !/StarServant$/.test(n));
  return [...new Set(names)].sort();
}

// Bannières JP (Chaldea summons) récentes, pour l'onglet « Bannières à venir » : la date NA est estimée
// côté client (date JP + décalage NA). On ne garde que celles commencées après `sinceSec`.
export function bannerList(summons, sinceSec) {
  const out = [];
  for (const b of summons || []) {
    const start = b?.startTime?.JP;
    const end = b?.endTime?.JP;
    if (!Number.isFinite(start) || start < sinceSec) continue;
    const svts = (b.puSvt || []).filter((n) => Number.isInteger(n) && n > 0);
    if (!svts.length) continue;
    out.push({
      id: String(b.id ?? start),
      name: typeof b.name === 'string' ? b.name : '',
      type: b.type || 'limited',
      startJP: jstDate(start),
      endJP: Number.isFinite(end) && end > start ? jstDate(end) : jstDate(start),
      image: b.officialBanner?.JP || b.banner?.JP || null,
      imageAlt: b.officialBanner?.JP && b.banner?.JP ? b.banner.JP : null,
      link: b.noticeLink?.JP || null,
      servants: [...new Set(svts)],
    });
  }
  return out.sort((a, b) => a.startJP.localeCompare(b.startJP) || a.id.localeCompare(b.id));
}
