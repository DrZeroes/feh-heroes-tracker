import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FATEGC_VERSION, isFategc, fromFategc, toFategc } from './fategc.mjs';
import { emptyCollection, addServant, setServantField, setGoal, setWanted } from './collection.mjs';

const sample = JSON.parse(await readFile(new URL('./fixtures/fategc-sample.json', import.meta.url), 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

test('isFategc', () => {
  assert.equal(isFategc(sample), true);
  assert.equal(isFategc(emptyCollection()), false);
  assert.equal(isFategc({ version: 'fategc-1', profiles: 'x' }), false);
  assert.equal(isFategc(null), false);
});
test('fromFategc : servants, goals, bloc fategc', () => {
  const { collection, warnings } = fromFategc(sample);
  assert.deepEqual(warnings, []);
  assert.deepEqual(Object.keys(collection.servants).sort(), ['1', '413']);
  const aoko = collection.servants['413'];
  assert.equal(aoko.level, 112);
  assert.equal(aoko.npLevel, 3);
  assert.equal(aoko.append3, 10);
  assert.equal(aoko.card2, 240);
  assert.equal(aoko.hpFou, 960);
  assert.equal(aoko.goal, null);
  assert.equal(collection.fategc.version, 'fategc-0.6.0');
  assert.equal(collection.fategc.profile.name, 'Test Master');
  assert.equal(collection.fategc.profile.servants, undefined);
  assert.deepEqual(collection.fategc.profile.inventory, sample.profiles[0].inventory);
  assert.deepEqual(collection.fategc.orphanGoals.map((g) => g.id), [16], 'goal du servant 16 non possédé gardé');
  assert.deepEqual(Object.keys(collection.fategc.root).sort(), ['gssr', 'whats-new']);
});
test('fromFategc : goal posé sur un servant possédé', () => {
  const j = clone(sample);
  j.profiles[0].goalSets[0].goals.push({ ...j.profiles[0].servants[1], skill1: 10 });
  const { collection } = fromFategc(j);
  assert.equal(collection.servants['413'].goal.skill1, 10);
  assert.deepEqual(collection.fategc.orphanGoals.map((g) => g.id), [16]);
});
test('fromFategc : conserve ascension/grails/costumes/date existants, wanted et ces', () => {
  let cur = addServant(emptyCollection(), 413);
  cur = setServantField(cur, 413, 'grails', 3);
  cur = setServantField(cur, 413, 'date', '2026-11-30');
  cur = addServant(cur, 999);
  cur = setWanted(cur, 444, true);
  const { collection } = fromFategc(sample, cur);
  assert.equal(collection.servants['413'].grails, 3);
  assert.equal(collection.servants['413'].date, '2026-11-30');
  assert.equal(collection.servants['999'], undefined, 'mode remplacer sur servants');
  assert.ok(collection.wanted['444']);
});
test('fromFategc : plusieurs profils → premier + avertissement ; aucun profil → avertissement', () => {
  const j = clone(sample);
  j.profiles.push({ ...clone(j.profiles[0]), id: 2, name: 'Alt', servants: [] });
  const r = fromFategc(j);
  assert.deepEqual(r.warnings, ['fategc.multipleProfiles']);
  assert.equal(r.collection.fategc.otherProfiles[0].name, 'Alt');
  const none = fromFategc({ version: 'fategc-0.6.0', profiles: [] }, addServant(emptyCollection(), 1));
  assert.deepEqual(none.warnings, ['fategc.noProfile']);
  assert.ok(none.collection.servants['1']);
});
test('aller-retour : toFategc(fromFategc(x)) === x (même updatedAt)', () => {
  const { collection } = fromFategc(sample);
  assert.deepEqual(toFategc(collection, sample.profiles[0].updatedAt), sample);
});
test('aller-retour avec plusieurs profils', () => {
  const j = clone(sample);
  j.profiles.push({ ...clone(j.profiles[0]), id: 2, name: 'Alt' });
  const { collection } = fromFategc(j);
  assert.deepEqual(toFategc(collection, j.profiles[0].updatedAt), j);
});
test('toFategc sans import préalable : valeurs neutres', () => {
  let c = addServant(emptyCollection(), 413);
  c = setServantField(c, 413, 'npLevel', 2);
  c = setGoal(c, 413, { skill1: 10 });
  const out = toFategc(c, 1800000000000);
  assert.equal(out.version, FATEGC_VERSION);
  assert.equal(out.profiles.length, 1);
  const p = out.profiles[0];
  assert.equal(p.name, 'Chaldea');
  assert.equal(p.friendCode, '');
  assert.equal(p.server, 'NA');
  assert.deepEqual(p.inventory, {});
  assert.deepEqual(p.servantSort, []);
  assert.equal(p.selectedGoalSetId, 1);
  assert.equal(p.deductMaterialsOnUpdate, false);
  assert.equal(p.createdAt, 1800000000000);
  assert.equal(p.updatedAt, 1800000000000);
  assert.deepEqual(Object.keys(p.servants[0]), ['id', 'level', 'npLevel', 'bond', 'hpFou', 'atkFou',
    'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5',
    'card1', 'card2', 'card3', 'card4', 'card5']);
  assert.equal(p.servants[0].id, 413);
  assert.equal(p.servants[0].npLevel, 2);
  assert.deepEqual(p.goalSets, [{ id: 1, name: 'Default Goal Set', goals: [{ ...p.servants[0], skill1: 10, npLevel: 1 }] }]);
  assert.equal('gssr' in out, false);
});
test('toFategc : goal orphelin remplacé si le servant est désormais possédé avec un goal', () => {
  let { collection } = fromFategc(sample);
  collection = addServant(collection, 16);
  collection = setGoal(collection, 16, { level: 90 });
  const goals = toFategc(collection, 1).profiles[0].goalSets[0].goals;
  assert.deepEqual(goals.map((g) => g.id), [16]);
  assert.equal(goals[0].level, 90);
});
test('fromFategc : selectedGoalSetId en chaîne → même set, pas de doublon à l\'export', () => {
  const j = clone(sample);
  j.profiles[0].selectedGoalSetId = '1';
  const { collection } = fromFategc(j);
  assert.deepEqual(collection.fategc.orphanGoals.map((g) => g.id), [16]);
  assert.equal(toFategc(collection, 1).profiles[0].goalSets.length, 1);
});
