// fgo/app.js - appli FGO : état, chargement, routeur par hash, topbar (thème, langue, export, import).
import { resolveLang, makeTranslator, mergeDicts } from '../shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from '../shared/theme.mjs';
import { downloadJson, readJsonFile, withUpdated } from '../shared/collection-io.mjs';
import { emptyCollection, migrateFgoCollection } from './js/collection.mjs';
import { toFategc } from './js/fategc.mjs';
import { planImport } from './js/io.mjs';
import { askImportMode } from '../shared/import-dialog.mjs';

const LS_COLLECTION = 'fgo-collection-v1';
const LS_LANG = 'fgo-lang';
const LS_THEME = 'fgo-theme';
const LS_VIEW = 'fgo-view';
const LS_PREFS = 'fgo-prefs';
const SUPPORTED = ['en', 'fr'];
const VIEW_MODULES = {
  catalogue: './js/ui/catalogue.mjs',
  chaldea: './js/ui/chaldea.mjs',
  stats: './js/ui/stats-view.mjs',
  wishlist: './js/ui/wishlist.mjs',
  banners: './js/ui/banners.mjs',
  ces: './js/ui/ces.mjs',
  about: './js/ui/about.mjs',
};
const VIEWS = Object.keys(VIEW_MODULES);
const $ = (sel) => document.querySelector(sel);

const listPrefs = (status = 'all') => ({ query: '', filters: {}, traits: [], status, naOnly: true, sort: 'id-desc' });
const defaultPrefs = () => ({
  catalogue: listPrefs(),
  chaldea: listPrefs('owned'),
  ces: { query: '', rarity: null, ceType: null, status: 'all', naOnly: true, effects: [], obtain: null, effectsOpen: false },
  wishlist: { missingOnly: false },
  banners: { interestingOnly: false, newOnly: false },
});

const state = {
  servants: [], ces: [], byId: new Map(), ceById: new Map(), meta: {},
  collection: emptyCollection(), dicts: {}, lang: 'fr', t: (k) => k, view: 'catalogue', prefs: defaultPrefs(),
};

const readLs = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k, v) => { try { localStorage.setItem(k, v); } catch { /* quota / navigation privée */ } };

function loadCollection() {
  const raw = readLs(LS_COLLECTION);
  if (!raw) return emptyCollection();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a collection');
    return migrateFgoCollection(parsed);
  } catch {
    writeLs(`${LS_COLLECTION}.bak`, raw); // §9 : on garde la copie illisible avant de repartir à vide
    return emptyCollection();
  }
}

function loadPrefs() {
  const p = defaultPrefs();
  try {
    const saved = JSON.parse(readLs(LS_PREFS) || '{}');
    for (const k of Object.keys(p)) if (saved[k] && typeof saved[k] === 'object') Object.assign(p[k], saved[k]);
  } catch { /* préférences par défaut */ }
  if (!Array.isArray(p.ces.effects)) p.ces.effects = [];
  for (const k of ['catalogue', 'chaldea']) {
    const f = p[k].filters;
    if (!f || typeof f !== 'object' || Array.isArray(f)) p[k].filters = {};
  }
  return p;
}

const ctx = {
  state,
  get t() { return state.t; },
  save(collection) {
    state.collection = collection;
    writeLs(LS_COLLECTION, JSON.stringify(collection));
  },
  savePrefs() { writeLs(LS_PREFS, JSON.stringify(state.prefs)); },
  rerender: () => renderView(),
  // Le panneau #detail sert aux fiches servant et CE : detailKind dit laquelle est ouverte.
  detailKind: 'servant',
  async openDetail(id) {
    try {
      if (ctx.detailKind === 'ce' && !$('#detail').hidden) (await import('./js/ui/ce-detail.mjs')).closeCeDetail(ctx, { quiet: true });
      ctx.detailKind = 'servant';
      (await import('./js/ui/detail.mjs')).openDetail(id, ctx);
    } catch (err) { console.error(err); }
  },
  async openCeDetail(id) {
    try {
      if (ctx.detailKind === 'servant' && !$('#detail').hidden) (await import('./js/ui/detail.mjs')).closeDetail(ctx);
      ctx.detailKind = 'ce';
      (await import('./js/ui/ce-detail.mjs')).openCeDetail(id, ctx);
    } catch (err) { console.error(err); }
  },
  async refreshDetail(id) {
    if ($('#detail').hidden) return;
    try {
      if (ctx.detailKind === 'ce') (await import('./js/ui/ce-detail.mjs')).refreshCeDetail(ctx);
      else (await import('./js/ui/detail.mjs')).refreshDetail(ctx, id);
    } catch (err) { console.error(err); }
  },
  async closeDetail() {
    if ($('#detail').hidden) return;
    try {
      if (ctx.detailKind === 'ce') (await import('./js/ui/ce-detail.mjs')).closeCeDetail(ctx);
      else (await import('./js/ui/detail.mjs')).closeDetail(ctx);
    } catch (err) { console.error(err); }
  },
};

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  syncThemeButton($('#theme-toggle'), state.t);
}

let renderToken = 0;
async function renderView() {
  const token = ++renderToken;
  for (const tab of document.querySelectorAll('.tab')) {
    tab.setAttribute('aria-selected', tab.dataset.view === state.view ? 'true' : 'false');
  }
  let mod = null;
  try { mod = await import(VIEW_MODULES[state.view]); } catch (err) { console.error(err); }
  if (token !== renderToken) return; // un autre rendu a été demandé entre-temps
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
  state.view = VIEWS.includes(v) ? v : 'catalogue';
  writeLs(LS_VIEW, state.view);
  if (push && location.hash !== `#/${state.view}`) history.replaceState(null, '', `#/${state.view}`);
  renderView();
}
const hashView = () => (location.hash.match(/^#\/(\w+)/) || [])[1] || null;

async function loadJson(url) {
  try {
    const r = await fetch(url);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

function setLang(lang) {
  state.lang = lang;
  state.t = makeTranslator(state.dicts, lang);
  writeLs(LS_LANG, lang);
  applyStaticI18n();
  renderView();
  ctx.refreshDetail();
}

async function onImport(file) {
  const t = state.t;
  let json;
  try { json = await readJsonFile(file); } catch { alert(t('import.error')); return; }
  const mode = await askImportMode(t);
  if (!mode) return; // annulé : rien n'est importé
  const merge = mode === 'merge';
  let res;
  try {
    res = planImport(json, state.collection, {
      merge,
      servantIds: new Set(state.servants.map((s) => String(s.id))),
      ceIds: new Set(state.ces.map((c) => String(c.id))),
    });
  } catch { alert(t('import.error')); return; }
  ctx.save(res.collection);
  const msgs = res.warnings.map((w) => t(w));
  if (res.unknown) msgs.push(t('import.unknown', { n: res.unknown }));
  if (msgs.length) alert(msgs.join('\n'));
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
  window.addEventListener('hashchange', () => setView(hashView() || 'catalogue', { push: false }));
  $('#detail-close').addEventListener('click', () => ctx.closeDetail());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ctx.closeDetail(); });
  $('#export-btn').addEventListener('click', () => downloadJson(withUpdated(state.collection), 'ma-collection-fgo.json'));
  $('#export-fategc-btn').addEventListener('click', () => downloadJson(toFategc(state.collection), 'fategc-user-data.json'));
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) onImport(file);
  });

  const [servants, ces, en, fr, cEn, cFr] = await Promise.all([
    loadJson('data/servants.json'), loadJson('data/ces.json'),
    loadJson('i18n/en.json'), loadJson('i18n/fr.json'),
    loadJson('../shared/i18n/en.json'), loadJson('../shared/i18n/fr.json'),
  ]);
  state.dicts = mergeDicts({ en: cEn || {}, fr: cFr || {} }, { en: en || {}, fr: fr || {} });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  if (!servants || !ces) $('#load-error').hidden = false;
  state.servants = servants?.servants || [];
  state.ces = ces?.ces || [];
  state.byId = new Map(state.servants.map((s) => [String(s.id), s]));
  state.ceById = new Map(state.ces.map((c) => [String(c.id), c]));
  state.meta = {
    generatedAt: servants?.generatedAt ?? null, servantsCount: state.servants.length, cesCount: state.ces.length,
    naLagDays: servants?.naLagDays ?? null,
  };
  applyStaticI18n();
  setView(hashView() || readLs(LS_VIEW) || 'catalogue', { push: false });
}

main();
