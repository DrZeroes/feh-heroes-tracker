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
  assert.deepEqual(m.get(34), { lvMax: 100, lvByLb: null, releasedJP: null, releasedJPApprox: null, releasedNA: null, releasedNAApprox: null, effects: ['npStart'], text: { base: ['NP 80%'], mlb: ['NP 100%'] }, obtain: 'permanent', imageFull: 'https://x/34.png' });
  assert.deepEqual(m.get(402020).effects, ['mcExp']);
  assert.deepEqual(m.get(402020).text, { base: ['MC EXP +50'], mlb: [] });
  assert.equal(m.get(402020).obtain, null);
});

test('dates de sortie : repères événements / boutiques, import initial ignoré, minimum suffixe, NA plausible ou décalé', async () => {
  const { svtIdMap, eventAnchors, shopAnchors, dataTimes, releaseDates, mergeMin, lvByLb } = await import('./ce-details.mjs');
  const sec = (iso) => Date.parse(`${iso}T00:00:00+09:00`) / 1000;
  const ids = svtIdMap([{ type: 'servantEquip', id: 9400010, collectionNo: 1 }, { type: 'servantEquip', id: 9400340, collectionNo: 34 },
    { type: 'servantEquip', id: 9400500, collectionNo: 50 }, { type: 'servantEquip', id: 9401000, collectionNo: 100 }]);
  const ev = eventAnchors([
    { startedAt: sec('2016-01-10'), shop: [{ id: 9400500, targetIds: [9400500] }] },
    { startedAt: sec('2022-08-01'), rewards: [{ gifts: [{ objectId: 9400340 }] }] }, // rediffusion tardive de la 34
    { startedAt: 0, rewards: [{ gifts: [{ objectId: 9400010 }] }] },
  ], ids);
  assert.deepEqual([...ev].sort(), [[34, sec('2022-08-01')], [50, sec('2016-01-10')]]);
  const sh = shopAnchors([{ purchaseType: 'servant', targetIds: [9401000], openedAt: sec('2016-03-01') }, { purchaseType: 'item', targetIds: [9400010], openedAt: 1 }], ids);
  assert.deepEqual([...sh], [[100, sec('2016-03-01')]]);
  const data = dataTimes([
    ...Array.from({ length: 5 }, (_, i) => ({ type: 6, collectionNo: 10 + i, timestamp: 1576299577 })),
    { type: 6, collectionNo: 100, timestamp: sec('2020-03-02') }, { type: 1, collectionNo: 7, timestamp: 1800000000 },
  ]);
  assert.deepEqual([...data], [[100, sec('2020-03-02')]]);
  const r = releaseDates({ jpNos: [1, 34, 50, 100], naNos: [1, 50, 100], data, jpAnchors: mergeMin(ev, sh), naAnchors: new Map([[50, sec('2017-12-20')], [1, sec('2023-01-01')]]) });
  assert.deepEqual(r.get(34).jp, { date: '2016-01-10', approx: true }, 'borné par la CE 50, sortie avant');
  assert.deepEqual(r.get(1).jp, { date: '2016-01-10', approx: true });
  assert.deepEqual(r.get(100).jp, { date: '2016-03-01', approx: true }, 'boutique plus tôt que la date des données');
  assert.deepEqual(r.get(50).na, { date: '2017-12-20', approx: false }, 'repère NA plausible (709 j)');
  assert.equal(r.get(1).na.approx, true, 'repère NA de 2023 implausible → JP + décalage');
  assert.equal(r.get(1).na.date, '2017-12-20');
  assert.equal(r.get(34).na, null, 'pas sortie en NA');
  assert.deepEqual(lvByLb({ ascensionAdd: { lvMax: { ascension: { 0: 20, 1: 40, 2: 60, 3: 80, 4: 100 } } } }), [20, 40, 60, 80, 100]);
  assert.equal(lvByLb({}), null);
});
