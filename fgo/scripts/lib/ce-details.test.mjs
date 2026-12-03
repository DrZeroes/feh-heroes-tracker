import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectTags, effectText, ceDetails } from './ce-details.mjs';

const buff = (type, extra = {}) => ({ funcType: 'addStateShort', buffs: [{ type, ...extra }] });
const skill = (cond, functions, detail = '', num = 1) => ({ num, priority: cond ? 2 : 1, condLimitCount: cond, functions, detail });

test('effectTags : cartes, NP, étoiles, événement ; « none » ignoré ; ordre stable', () => {
  assert.deepEqual(effectTags([skill(0, [
    buff('upCommandall', { ckSelfIndv: [{ name: 'cardBuster' }] }),
    { funcType: 'gainNp' },
    buff('regainStar'),
    { funcType: 'eventDropUp' },
  ])]), ['npStart', 'buster', 'starRegen', 'event']);
  assert.deepEqual(effectTags([skill(0, [buff('upCommandall', { ckSelfIndv: [{ name: 'cardQuick' }, { name: 'cardArts' }] })])]), ['quick', 'arts']);
  assert.deepEqual(effectTags([skill(0, [{ funcType: 'userEquipExpUp' }, { funcType: 'friendPointUpDuplicate' }])]), ['mcExp', 'friendPoint']);
  assert.deepEqual(effectTags([skill(0, [{ funcType: 'none' }])]), []);
  assert.deepEqual(effectTags([skill(0, [buff('somethingNew')])]), ['other']);
});

test('effectText : base / MLB, « [MAX] » retiré', () => {
  assert.deepEqual(effectText([
    skill(0, [], 'Begin battle with your NP charged at 80%'),
    skill(4, [], 'Begin battle with your NP charged at 100% [MAX]'),
  ]), { base: ['Begin battle with your NP charged at 80%'], mlb: ['Begin battle with your NP charged at 100%'] });
  assert.equal(effectText([]), null);
});

test('ceDetails : texte NA, obtention Chaldea, image, CE exclusive NA', () => {
  const jp = [{ id: 9400340, collectionNo: 34, type: 'servantEquip', lvMax: 100, skills: [skill(0, [{ funcType: 'gainNp' }], 'JP text')],
    extraAssets: { charaGraph: { equip: { 9400340: 'https://x/34.png' } } } }];
  const na = [
    { id: 9400340, collectionNo: 34, type: 'servantEquip', skills: [skill(0, [], 'NP 80%'), skill(4, [], 'NP 100% [MAX]')] },
    { id: 90084002, collectionNo: 402020, type: 'servantEquip', lvMax: 80, skills: [skill(0, [{ funcType: 'userEquipExpUp' }], 'MC EXP +50')] },
  ];
  const m = ceDetails(jp, na, [{ collectionNo: 34, obtain: 'permanent' }]);
  assert.deepEqual(m.get(34), { lvMax: 100, effects: ['npStart'], text: { base: ['NP 80%'], mlb: ['NP 100%'] }, obtain: 'permanent', imageFull: 'https://x/34.png' });
  assert.deepEqual(m.get(402020).effects, ['mcExp']);
  assert.deepEqual(m.get(402020).text, { base: ['MC EXP +50'], mlb: [] });
  assert.equal(m.get(402020).obtain, null);
});
