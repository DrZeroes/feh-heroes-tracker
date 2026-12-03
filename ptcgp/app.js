// ptcgp/app.js - appli TCG Pocket : état, chargement, routeur par hash, topbar (thème, langue, export, imports).
import { askImportMode } from '../shared/import-dialog.mjs';
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
import { downloadJson, readJsonFile, withUpdated } from '../shared/collection-io.mjs';
import { emptyCollection, migratePtcgpCollection } from './js/collection.mjs';
import { planImport, applySheetImport } from './js/io.mjs';
import { importSheet } from './js/sheet-import.mjs';
import { printGroups, syncLinked } from './js/prints.mjs';

const LS_COLLECTION = 'ptcgp-collection-v1';
const LS_LANG = 'ptcgp-lang';
const LS_THEME = 'ptcgp-theme';
const LS_VIEW = 'ptcgp-view';
const LS_PREFS = 'ptcgp-prefs';
const SUPPORTED = ['en', 'fr'];
const VIEW_MODULES = {
  home: './js/ui/home.mjs',
  catalogue: './js/ui/catalogue.mjs',
  sets: './js/ui/sets-view.mjs',
  stats: './js/ui/stats-view.mjs',
  wishlist: './js/ui/wishlist.mjs',
  about: './js/ui/about.mjs',
};
const VIEWS = Object.keys(VIEW_MODULES);
const $ = (sel) => document.querySelector(sel);

const defaultPrefs = () => ({
  catalogue: { query: '', filters: {}, status: 'all', sort: 'id-asc', panelOpen: false },
  wishlist: { missingOnly: false },
});

const state = {
  cards: [], sets: [], groups: new Map(), byId: new Map(), setByCode: new Map(), rarities: {}, meta: {},
  collection: emptyCollection(), dicts: {}, lang: 'fr', t: (k) => k, view: 'home', prefs: defaultPrefs(),
};

const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* quota / navigation privée */ } };

function loadCollection() {
  const raw = readLs(LS_COLLECTION);
  if (!raw) return emptyCollection();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a collection');
    return migratePtcgpCollection(parsed);
  } catch {
    writeLs(`${LS_COLLECTION}.bak`, raw);
    return emptyCollection();
  }
}

function loadPrefs() {
  const p = defaultPrefs();
  try {
    const saved = JSON.parse(readLs(LS_PREFS) || '{}');
    for (const k of Object.keys(p)) if (saved[k] && typeof saved[k] === 'object') Object.assign(p[k], saved[k]);
  } catch { /* défauts */ }
  const f = p.catalogue.filters;
  if (!f || typeof f !== 'object' || Array.isArray(f)) p.catalogue.filters = {};
  return p;
}

const ctx = {
  state,
  get t() { return state.t; },
  save(collection) { state.collection = collection; writeLs(LS_COLLECTION, JSON.stringify(collection)); },
  savePrefs() { writeLs(LS_PREFS, JSON.stringify(state.prefs)); },
  rerender: () => renderView(),
  async openDetail(id) {
    try { (await import('./js/ui/detail.mjs')).openDetail(id, ctx); } catch (err) { console.error(err); }
  },
  async refreshDetail(id) {
    if ($('#detail').hidden) return;
    try { (await import('./js/ui/detail.mjs')).refreshDetail(ctx, id); } catch (err) { console.error(err); }
  },
  async closeDetail() {
    if ($('#detail').hidden) return;
    try { (await import('./js/ui/detail.mjs')).closeDetail(ctx); } catch (err) { console.error(err); }
  },
};

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  $('#sheet-btn').title = state.t('action.importSheet');
  syncThemeButton($('#theme-toggle'), state.t);
}

let renderToken = 0;
async function renderView() {
  const token = ++renderToken;
  for (const tab of document.querySelectorAll('.tab')) tab.setAttribute('aria-selected', tab.dataset.view === state.view ? 'true' : 'false');
  let mod = null;
  try { mod = await import(VIEW_MODULES[state.view]); } catch (err) { console.error(err); }
  if (token !== renderToken) return;
  const root = $('#view');
  root.replaceChildren();
  if (mod) mod.render(root, ctx);
  else {
    // Module introuvable ou incompatible : en général un mélange d'anciens et de nouveaux fichiers en cache.
    const p = document.createElement('p');
    p.className = 'load-error';
    p.textContent = state.t('error.view');
    root.append(p);
  }
}

function setView(v, { push = true } = {}) {
  state.view = VIEWS.includes(v) ? v : 'home';
  writeLs(LS_VIEW, state.view);
  if (push && location.hash !== `#/${state.view}`) history.replaceState(null, '', `#/${state.view}`);
  renderView();
}
const hashView = () => (location.hash.match(/^#\/(\w+)/) || [])[1] || null;

async function loadJson(url) {
  try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch { return null; }
}

function setLang(lang) {
  state.lang = lang;
  state.t = makeTranslator(state.dicts, lang);
  writeLs(LS_LANG, lang);
  applyStaticI18n();
  renderView();
  ctx.refreshDetail();
}

// 'merge' → true, 'replace' → false, annulé → null (on n'importe rien).
const askMerge = async (t) => { const m = await askImportMode(t); return m ? m === 'merge' : null; };

async function onImportFile(file) {
  const t = state.t;
  let json;
  try { json = await readJsonFile(file); } catch { alert(t('import.error')); return; }
  const merge = await askMerge(t);
  if (merge === null) return;
  let res;
  try { res = planImport(json, state.collection, { merge, cardIds: new Set(state.byId.keys()) }); } catch { alert(t('import.error')); return; }
  ctx.save(syncLinked(res.collection, state.groups));
  if (res.unknown) alert(t('import.unknown', { n: res.unknown }));
  renderView();
  ctx.refreshDetail();
}

async function onImportSheet() {
  const t = state.t;
  const url = window.prompt(t('sheet.prompt'));
  if (!url) return;
  const btn = $('#sheet-btn');
  btn.disabled = true;
  btn.textContent = t('sheet.reading');
  let res;
  try {
    res = await importSheet({ url, setCodes: state.sets.map((s) => s.code), catalogIds: new Set(state.byId.keys()) });
  } catch (err) {
    alert(t(['sheet.badUrl', 'sheet.private', 'sheet.network', 'sheet.unreachable', 'sheet.empty'].includes(err.message) ? err.message : 'sheet.network'));
    return;
  } finally {
    btn.disabled = false;
    btn.textContent = t('action.importSheetShort');
  }
  if (Object.keys(res.cards).length === 0) { alert(t('sheet.empty')); return; }
  const merge = await askMerge(t);
  if (merge === null) return;
  ctx.save(syncLinked(applySheetImport(state.collection, res.cards, merge), state.groups));
  const msgs = [t('sheet.done', { cards: Object.keys(res.cards).length, read: res.read })];
  if (res.missingTabs.length) msgs.push(t('sheet.missingTabs', { tabs: res.missingTabs.join(', ') }));
  if (res.unknown) msgs.push(t('import.unknown', { n: res.unknown }));
  alert(msgs.join('\n'));
  renderView();
  ctx.refreshDetail();
}

async function main() {
  restoreTheme(LS_THEME);
  state.collection = loadCollection();
  state.prefs = loadPrefs();
  $('#theme-toggle').addEventListener('click', () => { toggleTheme(LS_THEME); syncThemeButton($('#theme-toggle'), state.t); });
  $('#lang-toggle').addEventListener('click', () => setLang(state.lang === 'en' ? 'fr' : 'en'));
  for (const tab of document.querySelectorAll('.tab')) tab.addEventListener('click', () => setView(tab.dataset.view));
  window.addEventListener('hashchange', () => setView(hashView() || 'home', { push: false }));
  $('#detail-close').addEventListener('click', () => ctx.closeDetail());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ctx.closeDetail(); });
  $('#export-btn').addEventListener('click', () => downloadJson(withUpdated(state.collection), 'ma-collection-ptcgp.json'));
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onImportFile(file);
  });
  $('#sheet-btn').addEventListener('click', () => onImportSheet());

  const [cards, sets, en, fr, cEn, cFr] = await Promise.all([
    loadJson('data/cards.json'), loadJson('data/sets.json'),
    loadJson('i18n/en.json'), loadJson('i18n/fr.json'),
    loadJson('../shared/i18n/en.json'), loadJson('../shared/i18n/fr.json'),
  ]);
  state.dicts = mergeDicts({ en: cEn || {}, fr: cFr || {} }, { en: en || {}, fr: fr || {} });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  if (!cards || !sets) $('#load-error').hidden = false;
  state.cards = cards?.cards || [];
  state.sets = sets?.sets || [];
  state.rarities = sets?.rarities || {};
  state.byId = new Map(state.cards.map((c) => [c.id, c]));
  state.setByCode = new Map(state.sets.map((s) => [s.code, s]));
  state.groups = printGroups(state.cards);
  const synced = syncLinked(state.collection, state.groups); // collections d'avant les réimpressions liées
  if (synced !== state.collection) ctx.save(synced);
  state.meta = { generatedAt: cards?.generatedAt ?? null, cardsCount: state.cards.length, setsCount: state.sets.length };
  applyStaticI18n();
  setView(hashView() || readLs(LS_VIEW) || 'home', { push: false });
}

main();
