// fgo/js/fategc.mjs - conversion collection FGO <-> export fategc.com (Servant Progression Manager).
// Format déduit d'un export réel (fategc-0.6.0). Aller-retour sans perte : tout ce que l'appli
// n'édite pas (inventaire, autres goal sets, autres profils, clés racine) est gardé dans collection.fategc.
import { FATEGC_FIELDS, normServant, normGoal, emptyCollection, migrateFgoCollection } from './collection.mjs';

export const FATEGC_VERSION = 'fategc-0.6.0';
const DEFAULT_GOAL_SET_NAME = 'Default Goal Set';

export function isFategc(json) {
  return !!json && typeof json === 'object'
    && typeof json.version === 'string' && json.version.startsWith('fategc-')
    && Array.isArray(json.profiles);
}

const pickFields = (o) => Object.fromEntries(FATEGC_FIELDS.map((f) => [f, o[f]]));
const byId = (a, b) => a.id - b.id;

export function fromFategc(json, current = null) {
  const cur = migrateFgoCollection(current ?? emptyCollection());
  const [profile, ...otherProfiles] = json.profiles;
  if (!profile) return { collection: cur, warnings: ['fategc.noProfile'] };
  const warnings = otherProfiles.length ? ['fategc.multipleProfiles'] : [];

  const servants = {};
  for (const s of profile.servants || []) {
    const id = String(s.id);
    const prev = cur.servants[id] || {};
    servants[id] = normServant({
      ascension: prev.ascension, grails: prev.grails, costumes: prev.costumes, date: prev.date,
      ...pickFields(s), goal: null,
    });
  }

  const goalSets = profile.goalSets || [];
  const selectedId = profile.selectedGoalSetId ?? goalSets[0]?.id ?? 1;
  const selected = goalSets.find((g) => String(g.id) === String(selectedId));
  const orphanGoals = [];
  for (const g of selected?.goals || []) {
    const id = String(g.id);
    if (servants[id]) servants[id] = { ...servants[id], goal: normGoal(g) };
    else orphanGoals.push(g);
  }

  const { servants: _servants, ...profileRest } = profile;
  const { version, profiles: _profiles, ...root } = json;
  const fategc = {
    version,
    root,
    profile: { ...profileRest, goalSets: goalSets.filter((g) => g !== selected) },
    selectedGoalSetId: selectedId,
    selectedGoalSetName: selected?.name ?? DEFAULT_GOAL_SET_NAME,
    orphanGoals,
    otherProfiles,
  };
  return { collection: migrateFgoCollection({ ...cur, servants, fategc }), warnings };
}

export function toFategc(collection, now = Date.now()) {
  const keep = collection.fategc || {};
  const base = keep.profile || {};
  const selectedId = keep.selectedGoalSetId ?? 1;

  const entries = Object.entries(collection.servants);
  const servants = entries.map(([id, s]) => ({ id: Number(id), ...pickFields(s) })).sort(byId);
  const ownGoals = entries.filter(([, s]) => s.goal).map(([id, s]) => ({ id: Number(id), ...pickFields(s.goal) }));
  const ownGoalIds = new Set(ownGoals.map((g) => g.id));
  const orphans = (keep.orphanGoals || []).filter((g) => !ownGoalIds.has(g.id));
  const goals = [...orphans, ...ownGoals].sort(byId);
  const selectedSet = { id: selectedId, name: keep.selectedGoalSetName ?? DEFAULT_GOAL_SET_NAME, goals };
  const goalSets = [...(base.goalSets || []), selectedSet].sort(byId);

  const profile = {
    id: 1,
    name: 'Chaldea',
    friendCode: '',
    server: 'NA',
    servantSort: [],
    inventory: {},
    deductMaterialsOnUpdate: false,
    createdAt: now,
    ...base,
    servants,
    goalSets,
    selectedGoalSetId: selectedId,
    updatedAt: now,
  };
  return {
    version: keep.version ?? FATEGC_VERSION,
    profiles: [profile, ...(keep.otherProfiles || [])],
    ...(keep.root || {}),
  };
}
