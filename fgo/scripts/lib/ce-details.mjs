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

// → Map(collectionNo → { lvMax, effects, text, obtain, imageFull })
export function ceDetails(jpNice, naNice, chaldea) {
  const naById = new Map((naNice || []).filter((c) => c.collectionNo > 0).map((c) => [c.collectionNo, c]));
  const obtain = new Map((chaldea || []).filter((c) => c.collectionNo > 0 && c.obtain).map((c) => [c.collectionNo, c.obtain]));
  const out = new Map();
  const add = (c, na) => {
    out.set(c.collectionNo, {
      lvMax: Number.isFinite(c.lvMax) ? c.lvMax : null,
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
