// fgo/scripts/lib/ce-details.mjs - détails des Craft Essences : types d'effet (déduits des fonctions
// Atlas, toutes langues), textes d'effet anglais (export NA), niveau max, mode d'obtention (Chaldea).

// Ordre d'affichage des types d'effet (filtre et fiche).
export const CE_EFFECTS = [
  'npStart', 'npGain', 'npRegen', 'npDamage', 'overcharge',
  'quick', 'arts', 'buster', 'atk', 'damage',
  'critDamage', 'starGen', 'starRegen', 'starWeight',
  'defense', 'evade', 'guts', 'heal', 'debuffRes', 'debuffSuccess', 'pierce', 'taunt',
  'event', 'exp', 'mcExp', 'qp', 'bond', 'friendPoint', 'other',
];
export const CE_OBTAINS = ['permanent', 'limited', 'eventReward', 'shop', 'drop', 'story', 'bond', 'valentine', 'campaign', 'exp'];

const BUFF_TAGS = {
  upDropnp: 'npGain', regainNp: 'npRegen', upNpdamage: 'npDamage', upChagetd: 'overcharge',
  upAtk: 'atk', downDefence: 'atk',
  upDamage: 'damage', addDamage: 'damage', upDamageIndividuality: 'damage', upDamageIndividualityActiveonly: 'damage', pierceDefence: 'damage',
  upCriticaldamage: 'critDamage', upCriticalpoint: 'starGen', regainStar: 'starRegen', upStarweight: 'starWeight',
  upDefence: 'defense', subSelfdamage: 'defense', downCriticalRateDamageTaken: 'defense',
  invincible: 'evade', avoidance: 'evade',
  guts: 'guts', gutsRatio: 'guts', gutsFunction: 'guts',
  regainHp: 'heal', upGainHp: 'heal', addMaxhp: 'heal', upGivegainHp: 'heal',
  upTolerance: 'debuffRes', avoidState: 'debuffRes', upToleranceSubstate: 'debuffRes', upResistInstantdeath: 'debuffRes', avoidInstantdeath: 'debuffRes',
  upGrantstate: 'debuffSuccess', downTolerance: 'debuffSuccess', upGrantInstantdeath: 'debuffSuccess',
  pierceInvincible: 'pierce', breakAvoidance: 'pierce', upHate: 'taunt',
  upDamageEventPoint: 'event',
};
const FUNC_TAGS = {
  gainNp: 'npStart',
  eventDropUp: 'event', eventDropRateUp: 'event', eventPointUp: 'event', eventFortificationPointUp: 'event',
  enemyEncountCopyRateUp: 'event', enemyEncountRateUp: 'event', classDropUp: 'event', addBattlePoint: 'event',
  expUp: 'exp', userEquipExpUp: 'mcExp', qpDropUp: 'qp', qpUp: 'qp', servantFriendshipUp: 'bond',
  friendPointUp: 'friendPoint', friendPointUpDuplicate: 'friendPoint',
};
const CARD_TAGS = { cardQuick: 'quick', cardArts: 'arts', cardBuster: 'buster' };
const order = (tags) => CE_EFFECTS.filter((e) => tags.has(e));

// Types d'effet d'une CE (toutes ses compétences, MLB comprise).
export function effectTags(skills) {
  const tags = new Set();
  let any = false;
  for (const s of skills || []) {
    for (const f of s.functions || []) {
      if (f.funcType === 'none') continue;
      any = true;
      const b = f.buffs?.[0];
      if (b) {
        if (b.type === 'upCommandall' || b.type === 'upCommandatk') {
          const cards = (b.ckSelfIndv || []).map((x) => CARD_TAGS[x?.name]).filter(Boolean);
          for (const c of cards.length ? cards : ['damage']) tags.add(c);
        } else if (BUFF_TAGS[b.type]) tags.add(BUFF_TAGS[b.type]);
        else if (FUNC_TAGS[f.funcType]) tags.add(FUNC_TAGS[f.funcType]);
      } else if (FUNC_TAGS[f.funcType]) tags.add(FUNC_TAGS[f.funcType]);
    }
  }
  if (any && !tags.size) tags.add('other');
  return order(tags);
}

// Textes d'effet (export NA, anglais) : compétences de base (condLimitCount 0) et MLB (4).
export function effectText(skills) {
  const clean = (d) => String(d || '').replace(/\s*\[MAX\]/g, '').trim();
  const pick = (lb) => (skills || []).filter((s) => (s.condLimitCount ?? 0) === lb)
    .sort((a, b) => (a.num - b.num) || (a.priority - b.priority)).map((s) => clean(s.detail)).filter(Boolean);
  const base = pick(0);
  const mlb = pick(4);
  return base.length || mlb.length ? { base, mlb } : null;
}

// Niveau max selon le limit break (0 à 4), ex. [20, 40, 60, 80, 100].
export function lvByLb(c) {
  const a = c?.ascensionAdd?.lvMax?.ascension;
  if (!a) return null;
  const v = [0, 1, 2, 3, 4].map((i) => Number(a[i]));
  return v.every(Number.isFinite) ? v : null;
}

// → Map(collectionNo → { lvMax, lvByLb, effects, text, obtain, imageFull, releasedJP, releasedJPApprox, releasedNA, releasedNAApprox })
// releases : résultat de releaseDates() (facultatif).
export function ceDetails(jpNice, naNice, chaldea, releases = new Map()) {
  const naById = new Map((naNice || []).filter((c) => c.collectionNo > 0).map((c) => [c.collectionNo, c]));
  const obtain = new Map((chaldea || []).filter((c) => c.collectionNo > 0 && c.obtain).map((c) => [c.collectionNo, c.obtain]));
  const out = new Map();
  const add = (c, na) => {
    const r = releases.get(c.collectionNo);
    out.set(c.collectionNo, {
      lvMax: Number.isFinite(c.lvMax) ? c.lvMax : null,
      lvByLb: lvByLb(c),
      releasedJP: r?.jp?.date ?? null,
      releasedJPApprox: r?.jp ? r.jp.approx : null,
      releasedNA: r?.na?.date ?? null,
      releasedNAApprox: r?.na ? r.na.approx : null,
      effects: effectTags(c.skills),
      text: na ? effectText(na.skills) : null,
      obtain: obtain.get(c.collectionNo) ?? null,
      imageFull: c.extraAssets?.charaGraph?.equip?.[String(c.id)] ?? null,
    });
  };
  for (const c of jpNice || []) if (c.type === 'servantEquip' && c.collectionNo > 0) add(c, naById.get(c.collectionNo));
  for (const c of naNice || []) if (c.type === 'servantEquip' && c.collectionNo > 0 && !out.has(c.collectionNo)) add(c, c);
  return out;
}

// ---- Dates de sortie des CE (JP et NA) ----
// Sources : apparition dans les données du jeu (Chaldea svt_release_time, fiable depuis le 14/12/2019),
// et premier événement / boutique qui la donne (exports Atlas nice_event, nice_shop). Une CE peut
// réapparaître bien plus tard (récompense d'un événement de 2022 pour une CE de 2015) : les n° de
// collection suivant l'ordre de sortie, la date JP retenue est le plus petit repère parmi la CE et
// celles de n° supérieur (borné au lancement du jeu). Côté NA, l'ordre est moins strict (rattrapage
// 2017-2018) : on garde le repère NA de la CE s'il est plausible, sinon date JP + décalage observé
// sur les CE de la même époque.
export const JP_LAUNCH = '2015-07-30';
export const NA_LAUNCH = '2017-06-25';
const DAY = 86400;
const jst = (sec) => new Date((sec + 9 * 3600) * 1000).toISOString().slice(0, 10);
const secOf = (iso) => Date.parse(`${iso}T00:00:00+09:00`) / 1000;

// Map(id svt → n°) pour reconnaître les CE dans les exports.
export const svtIdMap = (...lists) => new Map(lists.flat().filter((c) => c?.type === 'servantEquip' && c.collectionNo > 0).map((c) => [c.id, c.collectionNo]));

const putMin = (m, no, sec) => { if (no && sec > 0 && (!m.has(no) || sec < m.get(no))) m.set(no, sec); };
// Premier événement (début) où chaque CE apparaît : boutique, récompenses, missions, loteries…
export function eventAnchors(events, svtToNo) {
  const m = new Map();
  const walk = (v, sec) => {
    if (typeof v === 'number') { putMin(m, svtToNo.get(v), sec); return; }
    if (Array.isArray(v)) { for (const x of v) walk(x, sec); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'id') walk(x, sec);
  };
  for (const e of events || []) {
    if (!(e?.startedAt > 0)) continue;
    const { shop, rewards, missions, lotteries, towers, treasureBoxes, pointGroups, recipes, randomMissions } = e;
    walk({ shop, rewards, missions, lotteries, towers, treasureBoxes, pointGroups, recipes, randomMissions }, e.startedAt);
  }
  return m;
}
// Première ouverture d'une boutique (mana / rare prism, événement) qui vend la CE.
export function shopAnchors(shops, svtToNo) {
  const m = new Map();
  for (const s of shops || []) if (s?.purchaseType === 'servant') for (const id of s.targetIds || []) putMin(m, svtToNo.get(id), s.openedAt);
  return m;
}
export const mergeMin = (...maps) => { const m = new Map(); for (const x of maps) for (const [k, v] of x) putMin(m, k, v); return m; };

// Dates d'apparition dans les données (Chaldea) ; l'import initial du 14/12/2019 n'est pas une date de sortie.
export function dataTimes(list) {
  const items = (list || []).filter((x) => x?.type === 6 && x.collectionNo > 0 && x.timestamp > 0);
  const counts = new Map();
  for (const x of items) counts.set(x.timestamp, (counts.get(x.timestamp) || 0) + 1);
  const initial = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  return new Map(items.filter((x) => x.timestamp > initial + DAY).map((x) => [x.collectionNo, x.timestamp]));
}

// → Map(n° → { jp: { date, approx }, na: { date, approx } | null })
// jpNos : n° des CE JP ; naNos : n° des CE sorties en NA ; anchors JP / NA : Map(n° → secondes).
export function releaseDates({ jpNos, naNos, data = new Map(), jpAnchors = new Map(), naAnchors = new Map() }) {
  const regular = (n) => n < 400000; // les CE exclusives NA (4020xx) ont leur propre numérotation
  const out = new Map();
  // JP : minimum suffixe des repères (données + événements/boutiques), borné au lancement.
  const jpAll = mergeMin(data, jpAnchors);
  const floorJP = secOf(JP_LAUNCH);
  let best = Infinity;
  for (const n of [...new Set(jpNos)].filter(regular).sort((a, b) => b - a)) {
    if (jpAll.has(n)) best = Math.min(best, jpAll.get(n));
    const exact = data.has(n) && data.get(n) <= best + 3 * DAY;
    const sec = exact ? data.get(n) : (Number.isFinite(best) ? Math.max(best, floorJP) : null);
    out.set(n, { jp: sec ? { date: jst(sec), approx: !exact } : null, na: null });
  }
  // NA : repère propre s'il est plausible (300 à 800 j après la sortie JP), sinon JP + décalage de l'époque.
  const floorNA = secOf(NA_LAUNCH);
  const pairs = [];
  const plausible = new Map();
  for (const n of naNos) {
    const jp = out.get(n)?.jp;
    const a = naAnchors.get(n);
    if (!jp || !a) continue;
    const lag = (a - secOf(jp.date)) / DAY;
    if (lag >= 300 && lag <= 800) { plausible.set(n, a); pairs.push({ jp: secOf(jp.date), lag }); }
  }
  pairs.sort((x, y) => x.jp - y.jp);
  const lagAt = (sec) => {
    if (!pairs.length) return null;
    let i = pairs.findIndex((p) => p.jp >= sec);
    if (i < 0) i = pairs.length - 1;
    const near = pairs.slice(Math.max(0, i - 4), i + 5).map((p) => p.lag).sort((a, b) => a - b);
    return near[Math.floor(near.length / 2)];
  };
  for (const n of naNos) {
    const cur = out.get(n) || { jp: null, na: null };
    if (plausible.has(n)) cur.na = { date: jst(Math.max(plausible.get(n), floorNA)), approx: false };
    else if (!regular(n) && naAnchors.has(n)) cur.na = { date: jst(naAnchors.get(n)), approx: false };
    else if (cur.jp) {
      const lag = lagAt(secOf(cur.jp.date));
      if (lag != null) cur.na = { date: jst(Math.max(secOf(cur.jp.date) + lag * DAY, floorNA)), approx: true };
    }
    out.set(n, cur);
  }
  return out;
}
