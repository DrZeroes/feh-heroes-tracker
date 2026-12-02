// ptcgp/scripts/fetch-ptcgp.mjs - régénère ptcgp/data/cards.json + sets.json.
// Données : flibustier/pokemon-tcg-pocket-database (MIT). Images : sonde TCGdex puis Limitless (1 carte par extension).
// Usage : node ptcgp/scripts/fetch-ptcgp.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchExport, DEFAULT_UA } from '../../fgo/scripts/lib/atlas.mjs';
import { flattenSets, buildCards, buildSets, mergePullRates } from './lib/normalize.mjs';
import { probeCandidates } from '../js/images.mjs';

export const FLIB = 'https://raw.githubusercontent.com/flibustier/pokemon-tcg-pocket-database/main/dist/';
export const SOURCES = {
  cardsExtra: 'cards.extra.json', cardsFr: 'cards.fr.json', sets: 'sets.json', pullRates: 'pullRates.json', rarities: 'rarities.json',
};
const SOURCE_LABEL = 'flibustier/pokemon-tcg-pocket-database (MIT) ; images TCGdex / Limitless TCG';

export async function probeImage(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(20000) });
    return !!res.ok;
  } catch {
    return false;
  }
}

async function readManualRates(url) {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw err;
  }
}

async function previousCount(url) {
  let text;
  try {
    text = await readFile(url, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  let prev;
  try {
    prev = JSON.parse(text);
  } catch (err) {
    throw new Error(`[fetch-ptcgp] refusing to write: previous cards.json is unreadable (${err.message}) — fix or delete it`);
  }
  if (typeof prev?.count !== 'number') {
    throw new Error('[fetch-ptcgp] refusing to write: previous cards.json is unreadable (no numeric count) — fix or delete it');
  }
  return prev.count;
}

export async function run({
  fetchImpl = globalThis.fetch,
  sleepImpl,
  pauseMs,
  now = () => new Date(),
  minCards = 4000,
  maxDropRatio = 0.9,
  outDir = new URL('../data/', import.meta.url),
  warn = (msg) => console.warn(msg),
} = {}) {
  const opts = { fetchImpl, expect: 'any' };
  if (sleepImpl) opts.sleepImpl = sleepImpl;
  if (pauseMs !== undefined) opts.pauseMs = pauseMs;

  const raw = {};
  for (const [key, file] of Object.entries(SOURCES)) raw[key] = await fetchExport(FLIB + file, opts);

  const flat = flattenSets(raw.sets);
  const cards = buildCards(raw.cardsExtra, raw.cardsFr, flat);
  const images = new Map();
  for (const s of flat) {
    for (const cand of probeCandidates(s.code)) {
      if (await probeImage(cand.url, fetchImpl)) { images.set(s.code, { source: cand.source, set: cand.set }); break; }
    }
    if (!images.has(s.code)) warn(`[fetch-ptcgp] aucune image trouvée pour ${s.code} — vignettes de repli`);
  }
  const manual = await readManualRates(new URL('pullRates.manual.json', outDir));
  const sets = buildSets(flat, mergePullRates(raw.pullRates, manual), images);

  const cardsUrl = new URL('cards.json', outDir);
  const setsUrl = new URL('sets.json', outDir);
  if (cards.length < minCards) {
    throw new Error(`[fetch-ptcgp] refusing to write: only ${cards.length} cards (floor ${minCards}) — likely a partial source`);
  }
  const prev = await previousCount(cardsUrl);
  if (prev !== null && cards.length < prev * maxDropRatio) {
    throw new Error(`[fetch-ptcgp] refusing to write: ${cards.length} cards vs previous ${prev} (> ${Math.round((1 - maxDropRatio) * 100)}% drop)`);
  }

  const generatedAt = now().toISOString();
  const cardsCatalog = { generatedAt, source: SOURCE_LABEL, count: cards.length, cards };
  const setsCatalog = { generatedAt, source: SOURCE_LABEL, rarities: raw.rarities, sets };
  await writeFile(cardsUrl, `${JSON.stringify(cardsCatalog, null, 2)}\n`, 'utf8');
  await writeFile(setsUrl, `${JSON.stringify(setsCatalog, null, 2)}\n`, 'utf8');
  return { cards: cardsCatalog, sets: setsCatalog };
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  run().then(
    ({ cards, sets }) => console.log(`[fetch-ptcgp] ${cards.count} cartes, ${sets.sets.length} extensions écrites dans ptcgp/data/`),
    (err) => { console.error(err); process.exitCode = 1; },
  );
}
