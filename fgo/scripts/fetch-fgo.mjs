// fgo/scripts/fetch-fgo.mjs - régénère fgo/data/servants.json + ces.json depuis Atlas Academy.
// Usage : node fgo/scripts/fetch-fgo.mjs
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchExport } from './lib/atlas.mjs';
import { fetchRoadmap, WIKI } from './lib/fandom.mjs';
import { ceDetails, svtIdMap, eventAnchors, shopAnchors, dataTimes, releaseDates, mergeMin } from './lib/ce-details.mjs';
import { buildServants, buildCes, obtainMap, releaseMap, naLagDays, bannerList } from './lib/normalize.mjs';

export const EXPORTS = {
  servantsJP: 'JP/nice_servant_lore_lang_en.json',
  servantsNA: 'NA/basic_servant.json',
  cesJP: 'JP/basic_equip_lang_en.json',
  cesNA: 'NA/basic_equip.json',
};
const SOURCE_SERVANTS = 'Atlas Academy exports (JP nice_servant_lore_lang_en + NA basic_servant) + Chaldea (chaldea-center/chaldea-data, obtain)';
const SOURCE_CES = 'Atlas Academy exports (JP basic_equip_lang_en + NA basic_equip)';

async function readJsonOr(url, fallback) {
  let text;
  try {
    text = await readFile(url, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error(`[fetch-fgo] invalid JSON in ${path.basename(fileURLToPath(url))}: ${err.message}`);
    }
    throw err;
  }
}

async function previousCount(url, label) {
  let prev;
  try {
    prev = JSON.parse(await readFile(url, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`[fetch-fgo] refusing to write: previous ${label} is unreadable (${err.message}) — fix or delete it`);
  }
  if (typeof prev?.count !== 'number') {
    throw new Error(`[fetch-fgo] refusing to write: previous ${label} is unreadable (no numeric count) — fix or delete it`);
  }
  return prev.count;
}

function checkFloor(label, count, min) {
  if (count < min) {
    throw new Error(`[fetch-fgo] refusing to write: only ${count} ${label} (floor ${min}) — likely a partial export`);
  }
}

function checkDrop(label, count, prev, maxDropRatio) {
  if (prev !== null && count < prev * maxDropRatio) {
    throw new Error(`[fetch-fgo] refusing to write: ${count} ${label} vs previous ${prev} (> ${Math.round((1 - maxDropRatio) * 100)}% drop)`);
  }
}

// Modes d'obtention : source secondaire (Chaldea). En cas d'échec on garde ceux du catalogue précédent
// plutôt que de bloquer la mise à jour Atlas.
export const OBTAIN_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/servants.json';
export const BANNER_WINDOW_DAYS = 900;
export const SUMMONS_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/summons.json';

// Détails des CE (effets, niveau max, obtention) : exports Atlas complets + Chaldea. Facultatif.
export const CE_DETAIL_EXPORTS = {
  jp: 'JP/nice_equip_lang_en.json', na: 'NA/nice_equip.json',
  jpEvents: 'JP/nice_event.json', naEvents: 'NA/nice_event.json', jpShops: 'JP/nice_shop.json', naShops: 'NA/nice_shop.json',
};
export const CE_OBTAIN_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/craftEssences.json';
export const CE_RELEASE_URL = 'https://raw.githubusercontent.com/chaldea-center/chaldea-data/main/wiki/svt_release_time.json';
async function fetchCeDetails(opts) {
  const x = {};
  for (const [k, path] of Object.entries(CE_DETAIL_EXPORTS)) x[k] = await fetchExport(path, opts);
  const chaldea = await fetchExport(CE_OBTAIN_URL, opts).catch(() => []);
  const times = await fetchExport(CE_RELEASE_URL, opts).catch(() => []);
  const ids = svtIdMap(x.jp, x.na);
  const isCe = (c) => c.type === 'servantEquip' && c.collectionNo > 0;
  const releases = releaseDates({
    jpNos: x.jp.filter(isCe).map((c) => c.collectionNo),
    naNos: x.na.filter(isCe).map((c) => c.collectionNo),
    data: dataTimes(times),
    jpAnchors: mergeMin(eventAnchors(x.jpEvents, ids), shopAnchors(x.jpShops, ids)),
    naAnchors: mergeMin(eventAnchors(x.naEvents, ids), shopAnchors(x.naShops, ids)),
  });
  return ceDetails(x.jp, x.na, chaldea, releases);
}
const CE_LIST_FIELDS = ['lvMax', 'effects', 'obtain', 'releasedJP', 'releasedJPApprox', 'releasedNA', 'releasedNAApprox'];

// Données Chaldea : modes d'obtention + date de sortie JP (bannières en repli, facultatives).
async function loadChaldea(opts, servantsUrl, warn) {
  try {
    const list = await fetchExport(OBTAIN_URL, opts);
    const summons = await fetchExport(SUMMONS_URL, opts).catch((err) => {
      warn(`[fetch-fgo] bannières Chaldea indisponibles (${err.message}) — dates JP sans repli`);
      return null;
    });
    return { obtains: obtainMap(list), released: releaseMap(list, summons || []), summons };
  } catch (err) {
    warn(`[fetch-fgo] modes d'obtention indisponibles (${err.message}) — reprise du catalogue précédent`);
    const prev = (await readFile(servantsUrl, 'utf8').then(JSON.parse, () => null))?.servants || [];
    return {
      obtains: new Map(prev.filter((s) => Array.isArray(s.obtain)).map((s) => [s.id, s.obtain])),
      released: new Map(prev.filter((s) => s.releasedJP).map((s) => [s.id, s.releasedJP])),
      summons: null,
    };
  }
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  minServants = 400,
  minCes = 2000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
  overridesPath = new URL('../data/servants.overrides.json', import.meta.url),
  warn = (msg) => console.warn(msg),
  loadRoadmap = () => fetchRoadmap({ fetchImpl, now: now() }),
  loadCeDetails = null,
} = {}) {
  const opts = { fetchImpl };
  if (sleepImpl) opts.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) opts.pauseMs = pauseMs;
  const getCeDetails = loadCeDetails || (() => fetchCeDetails(opts));

  const raw = {};
  for (const [key, path] of Object.entries(EXPORTS)) raw[key] = await fetchExport(path, opts);

  const servantsUrl = new URL('servants.json', outDir);
  const cesUrl = new URL('ces.json', outDir);
  const { obtains, released, summons } = await loadChaldea(opts, servantsUrl, warn);

  const overrides = await readJsonOr(overridesPath, {});
  const servants = buildServants(raw.servantsJP, raw.servantsNA, overrides, obtains, released);
  const ces = buildCes(raw.cesJP, raw.cesNA);
  // Détails CE : en cas d'échec, on reprend ceux du catalogue précédent (et on garde ce-details.json).
  let details = null;
  try { details = await getCeDetails(); } catch (err) { warn(`[fetch-fgo] détails des CE indisponibles (${err.message}) — reprise du catalogue précédent`); }
  if (details) {
    for (const c of ces) {
      const d = details.get(c.id);
      if (d) for (const f of CE_LIST_FIELDS) c[f] = d[f];
    }
  } else {
    const prev = new Map(((await readFile(cesUrl, 'utf8').then(JSON.parse, () => null))?.ces || []).map((c) => [c.id, c]));
    for (const c of ces) {
      const o = prev.get(c.id);
      if (o) for (const f of CE_LIST_FIELDS) if (o[f] !== undefined) c[f] = o[f];
    }
  }
  checkFloor('servants', servants.length, minServants);
  checkFloor('CEs', ces.length, minCes);
  checkDrop('servants', servants.length, await previousCount(servantsUrl, 'servants.json'), maxDropRatio);
  checkDrop('CEs', ces.length, await previousCount(cesUrl, 'ces.json'), maxDropRatio);

  // Calendrier NA du wiki : décalage réel mesuré (remplace l'estimation par le dernier servant NA) ;
  // en cas d'échec on garde l'ancien roadmap.json et l'estimation simple.
  let roadmap = null;
  try { roadmap = await loadRoadmap(); } catch (err) { warn(`[fetch-fgo] calendrier du wiki indisponible (${err.message})`); }

  const generatedAt = now().toISOString();
  const servantsCatalog = {
    generatedAt, source: SOURCE_SERVANTS, count: servants.length, naLagDays: roadmap?.lagDays ?? naLagDays(servants, generatedAt), servants,
  };
  const cesCatalog = { generatedAt, source: SOURCE_CES, count: ces.length, ces };
  await writeFile(servantsUrl, `${JSON.stringify(servantsCatalog, null, 2)}\n`, 'utf8');
  await writeFile(cesUrl, `${JSON.stringify(cesCatalog, null, 2)}\n`, 'utf8');
  if (details) {
    const byId = {};
    for (const c of ces) {
      const d = details.get(c.id);
      if (d && (d.text || d.imageFull || d.lvByLb)) byId[c.id] = { text: d.text, imageFull: d.imageFull, lvByLb: d.lvByLb };
    }
    await writeFile(new URL('ce-details.json', outDir), `${JSON.stringify({ generatedAt, source: SOURCE_CES, details: byId })}\n`, 'utf8');
  }
  // Bannières JP récentes (couvre le décalage NA) ; si Chaldea est indisponible on garde l'ancien fichier.
  if (roadmap) {
    const out = { generatedAt, source: `${WIKI} (Event List (US), CC BY-SA)`, lagDays: roadmap.lagDays, anchors: roadmap.anchors, events: roadmap.events };
    await writeFile(new URL('roadmap.json', outDir), `${JSON.stringify(out, null, 2)}
`, 'utf8');
  }
  if (summons) {
    const since = Math.floor(Date.parse(generatedAt) / 1000) - BANNER_WINDOW_DAYS * 86400;
    const banners = bannerList(summons, since);
    await writeFile(new URL('banners.json', outDir), `${JSON.stringify({ generatedAt, source: SUMMONS_URL, count: banners.length, banners }, null, 2)}\n`, 'utf8');
  }
  return { servants: servantsCatalog, ces: cesCatalog };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    ({ servants, ces }) => console.log(`[fetch-fgo] ${servants.count} servants, ${ces.count} CEs écrits dans fgo/data/`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
