import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  CARD, CLASS_ORDER, classGroup, normGender, alignmentsOf, isPlayableServant, isCe,
  naNameMap, normalizeServant, normalizeCe, applyOverrides, buildServants, buildCes,
} from './normalize.mjs';

const fx = JSON.parse(await readFile(new URL('../fixtures/atlas-sample.json', import.meta.url), 'utf8'));
const byNo = (n) => fx.servantsJP.find((s) => s.collectionNo === n);
const naS = naNameMap(fx.servantsNA);
const naE = naNameMap(fx.cesNA);

test('CARD : ids de cartes Atlas', () => {
  assert.deepEqual(CARD, { 1: 'arts', 2: 'buster', 3: 'quick' });
});
test('CLASS_ORDER : 15 groupes, beast en dernier', () => {
  assert.equal(CLASS_ORDER.length, 15);
  assert.equal(CLASS_ORDER[0], 'saber');
  assert.equal(CLASS_ORDER.at(-1), 'beast');
});
test('classGroup : variantes de bête regroupées', () => {
  assert.equal(classGroup('saber'), 'saber');
  assert.equal(classGroup('beast'), 'beast');
  assert.equal(classGroup('beastIIIR'), 'beast');
  assert.equal(classGroup('unBeastOlgaMarie'), 'beast');
  assert.equal(classGroup('uOlgaMarieAquaCollection'), 'beast');
  assert.equal(classGroup('alterEgo'), 'alterEgo');
});
test('normGender', () => {
  assert.equal(normGender('female'), 'female');
  assert.equal(normGender('male'), 'male');
  assert.equal(normGender('unknown'), 'other');
  assert.equal(normGender(undefined), 'other');
});
test('alignmentsOf : traits alignment* en minuscules', () => {
  assert.deepEqual(alignmentsOf(byNo(11).traits), ['neutral', 'balanced']);
  assert.deepEqual(alignmentsOf([{ name: 'genderMale' }]), []);
  assert.deepEqual(alignmentsOf(undefined), []);
});
test('isPlayableServant : exclut enemyCollectionDetail et collectionNo 0', () => {
  assert.equal(isPlayableServant(byNo(1)), true);   // heroine
  assert.equal(isPlayableServant(byNo(413)), true);  // normal
  assert.equal(isPlayableServant(byNo(83)), false);  // enemyCollectionDetail
  assert.equal(isPlayableServant({ type: 'normal', collectionNo: 0 }), false);
});
test('isCe : servantEquip avec collectionNo > 0', () => {
  assert.equal(isCe(fx.cesJP[0]), true);
  assert.equal(isCe({ type: 'servantEquip', collectionNo: 0 }), false);
  assert.equal(isCe({ type: 'other', collectionNo: 5 }), false);
});
test('normalizeServant : Mash (forme complète)', () => {
  const m = normalizeServant(byNo(1), naS);
  assert.deepEqual(Object.keys(m), [
    'id', 'name', 'className', 'classGroup', 'rarity', 'attribute', 'deck', 'npCard', 'npTarget',
    'alignments', 'gender', 'illustrator', 'voice', 'costumes', 'image', 'imageFull', 'naAvailable', 'obtain', 'releasedJP', 'svtId', 'traits',
  ]);
  assert.equal(m.id, 1);
  assert.equal(m.name, 'Mash Kyrielight');
  assert.equal(m.className, 'shielder');
  assert.equal(m.classGroup, 'shielder');
  assert.equal(m.rarity, 4);
  assert.equal(m.attribute, 'earth');
  assert.deepEqual(m.deck, ['quick', 'arts', 'arts', 'buster', 'buster']);
  assert.equal(m.npCard, 'arts');
  assert.equal(m.npTarget, 'support');
  assert.deepEqual(m.alignments, ['lawful', 'good']);
  assert.equal(m.gender, 'female');
  assert.equal(m.illustrator, 'Takashi Takeuchi');
  assert.equal(m.voice, 'Rie Takahashi');
  assert.equal(m.costumes.length, 9);
  assert.deepEqual(m.costumes[0], { id: 800130, name: 'Swimsuit of Everlasting Summer' });
  assert.equal(m.image, 'https://static.atlasacademy.io/JP/Faces/f_8001000.png');
  assert.equal(m.imageFull, 'https://static.atlasacademy.io/JP/CharaGraph/800100/800100a@1.png');
  assert.equal(m.naAvailable, true);
});
test('normalizeServant : Emiya (buster AoE), d\'Eon (genre other), U-Olga Marie (JP only, bête)', () => {
  const e = normalizeServant(byNo(11), naS);
  assert.deepEqual(e.deck, ['quick', 'arts', 'arts', 'arts', 'buster']);
  assert.equal(e.npCard, 'buster');
  assert.equal(e.npTarget, 'aoe');
  assert.deepEqual(e.costumes, [{ id: 200130, name: 'Summer Casual' }]);
  assert.equal(normalizeServant(byNo(10), naS).gender, 'other');
  const o = normalizeServant(byNo(444), naS);
  assert.equal(o.classGroup, 'beast');
  assert.equal(o.naAvailable, false);
  assert.equal(o.name, 'U-Olga Marie');
  assert.equal(normalizeServant(byNo(377), naS).npTarget, 'st');
});
test('normalizeServant : nom NA prioritaire, champs absents tolérés', () => {
  const s = normalizeServant(
    { collectionNo: 7, name: 'JP name', type: 'normal', className: 'saber', rarity: 3, attribute: 'earth', gender: 'male' },
    new Map([[7, 'NA name']]),
  );
  assert.equal(s.name, 'NA name');
  assert.deepEqual(s.deck, []);
  assert.equal(s.npCard, null);
  assert.equal(s.npTarget, null);
  assert.deepEqual(s.alignments, []);
  assert.equal(s.illustrator, '');
  assert.equal(s.voice, '');
  assert.deepEqual(s.costumes, []);
  assert.equal(s.image, null);
  assert.equal(s.imageFull, null);
  assert.equal(s.naAvailable, true);
});
test('normalizeCe : NA et JP only', () => {
  assert.deepEqual(normalizeCe(fx.cesJP.find((e) => e.collectionNo === 191), naE), {
    id: 191, name: 'Crown of the Star', rarity: 4, ceType: 'svtEquipFriendShip',
    image: 'https://static.atlasacademy.io/JP/Faces/f_93000100.png', naAvailable: true,
  });
  const jp = normalizeCe(fx.cesJP.find((e) => e.collectionNo === 2683), naE);
  assert.equal(jp.naAvailable, false);
  assert.equal(jp.name, '人理の徒');
});
test('applyOverrides : patch par id puis add (remplace si existe)', () => {
  const items = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  const out = applyOverrides(items, {
    patch: { 1: { name: 'A2' }, 99: { name: 'ignored' } },
    add: [{ id: 2, name: 'B2' }, { id: 3, name: 'C' }],
  });
  assert.deepEqual(out, [{ id: 1, name: 'A2' }, { id: 2, name: 'B2' }, { id: 3, name: 'C' }]);
  assert.deepEqual(items[0], { id: 1, name: 'A' }, 'entrée non modifiée');
  assert.deepEqual(applyOverrides(items, undefined), items);
});
test('buildServants : jouables seulement, triés par id', () => {
  const list = buildServants(fx.servantsJP, fx.servantsNA);
  assert.deepEqual(list.map((s) => s.id), [1, 10, 11, 377, 413, 444]);
});
test('buildCes : triées par id', () => {
  assert.deepEqual(buildCes(fx.cesJP, fx.cesNA).map((e) => e.id), [1, 2, 191, 2683]);
});
test('obtainMap / obtain : modes d\'obtention Chaldea, ordre stable, absent → []', async () => {
  const { obtainMap, OBTAIN_ORDER } = await import('./normalize.mjs');
  assert.deepEqual(OBTAIN_ORDER, ['permanent', 'limited', 'story', 'friendPoint', 'eventReward', 'clearReward', 'heroine', 'unavailable']);
  const m = obtainMap(fx.chaldeaServants);
  assert.deepEqual(m.get(11), ['permanent', 'friendPoint'], 'trié selon OBTAIN_ORDER');
  const list = buildServants(fx.servantsJP, fx.servantsNA, {}, m);
  assert.deepEqual(list.find((s) => s.id === 1).obtain, ['heroine']);
  assert.deepEqual(list.find((s) => s.id === 413).obtain, ['limited']);
  assert.deepEqual(normalizeServant(byNo(10), naS).obtain, [], 'sans carte → []');
  assert.deepEqual(obtainMap([{ collectionNo: 5, obtains: ['weird', 'limited'] }, { collectionNo: 0 }]).get(5), ['limited', 'weird']);
});
test('releaseMap / naLagDays : date JP (heure du Japon) et décalage NA', async () => {
  const { releaseMap, naLagDays } = await import('./normalize.mjs');
  const m = releaseMap([{ collectionNo: 413, releasedAt: 1714129200 }, { collectionNo: 1 }, { collectionNo: 2, releasedAt: 0 }]);
  assert.deepEqual([...m], [[413, '2024-04-26']]);
  const list = buildServants(fx.servantsJP, fx.servantsNA, {}, new Map(), m);
  assert.equal(list.find((s) => s.id === 413).releasedJP, '2024-04-26');
  assert.equal(list.find((s) => s.id === 1).releasedJP, null);
  const lag = naLagDays([
    { naAvailable: true, releasedJP: '2024-12-31' }, { naAvailable: true, releasedJP: '2024-01-01' },
    { naAvailable: false, releasedJP: '2025-06-01' }, { naAvailable: true, releasedJP: null },
  ], '2026-12-01T06:00:00.000Z');
  assert.equal(lag, 700);
  assert.equal(naLagDays([{ naAvailable: false, releasedJP: '2025-01-01' }], '2026-12-01T00:00:00Z'), null);
});
test('releaseMap : repli sur la première bannière JP (puSvt)', async () => {
  const { releaseMap } = await import('./normalize.mjs');
  const m = releaseMap(
    [{ collectionNo: 470 }, { collectionNo: 413, releasedAt: 1714129200 }, { collectionNo: 472 }],
    [
      { startTime: { JP: 1780455600 }, puSvt: [470, 413] },
      { startTime: { JP: 1780000000 }, puSvt: [470] },
      { startTime: {}, puSvt: [472] },
    ],
  );
  assert.equal(m.get(413), '2024-04-26', 'releasedAt prioritaire');
  assert.equal(m.get(470), '2026-05-29', 'première bannière (la plus ancienne)');
  assert.equal(m.has(472), false);
});
test('traitsOf / svtId : traits utiles (sans genre, classe, attribut, alignement, rareté), triés', async () => {
  const { traitsOf } = await import('./normalize.mjs');
  assert.deepEqual(traitsOf([
    { name: 'genderFemale' }, { name: 'classSaber' }, { name: 'attributeEarth' }, { name: 'alignmentGood' },
    { name: 'fiveStarServant' }, { name: 'servant' }, { name: 'canBeInBattle' }, { name: 'unknown' },
    { name: 'king' }, { name: 'dragon' }, { name: 'king' },
  ]), ['dragon', 'king']);
  assert.deepEqual(traitsOf(undefined), []);
  const m = normalizeServant(byNo(1), naS);
  assert.equal(m.svtId, 800100);
  assert.ok(m.traits.includes('humanoid'));
  assert.ok(!m.traits.some((x) => /^(gender|class|attribute|alignment)[A-Z]/.test(x)));
});

test('bannerList : filtre par date, sans servant ignoré, dates JST, image officielle prioritaire', async () => {
  const { bannerList } = await import('./normalize.mjs');
  const list = bannerList([
    { id: 'old', startTime: { JP: 100 }, puSvt: [1] },
    { id: 'b', name: 'B', startTime: { JP: 1795165200 }, endTime: { JP: 1796356740 }, puSvt: [413, 415, 413],
      officialBanner: { JP: 'https://o/b.png' }, banner: { JP: 'https://w/b.png' }, noticeLink: { JP: 'https://n/b' } },
    { id: 'a', startTime: { JP: 1794992400 }, puSvt: [362], banner: { JP: 'https://w/a.png' } },
    { id: 'none', startTime: { JP: 1794992400 }, puSvt: [] },
  ], 1000);
  assert.deepEqual(list.map((b) => b.id), ['a', 'b']);
  assert.deepEqual(list[1], {
    id: 'b', name: 'B', type: 'limited', startJP: '2026-11-20', endJP: '2026-12-04',
    image: 'https://o/b.png', imageAlt: 'https://w/b.png', link: 'https://n/b', servants: [413, 415],
  });
  assert.equal(list[0].image, 'https://w/a.png');
  assert.equal(list[0].imageAlt, null);
});

test('buildCes : CE exclusives au NA ajoutées', async () => {
  const { buildCes } = await import('./normalize.mjs');
  const jp = [{ type: 'servantEquip', collectionNo: 5, name: 'JP five', rarity: 3, flag: 'normal', face: 'f5' }];
  const na = [
    { type: 'servantEquip', collectionNo: 5, name: 'NA five' },
    { type: 'servantEquip', collectionNo: 402020, name: 'English Version 3rd Anniversary Celebration', rarity: 4, flag: 'normal', face: 'fna' },
  ];
  assert.deepEqual(buildCes(jp, na).map((c) => [c.id, c.name, c.naAvailable, c.image]), [
    [5, 'NA five', true, 'f5'],
    [402020, 'English Version 3rd Anniversary Celebration', true, 'fna'],
  ]);
});
