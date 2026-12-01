// hub.js - page d'accueil : une tuile par jeu + compteur de collection locale.
import { resolveLang, makeTranslator, mergeDicts } from './shared/i18n.mjs';
import { restoreTheme, toggleTheme, syncThemeButton } from './shared/theme.mjs';
import { GAMES, ownedCount } from './shared/hub-counts.mjs';

const LS_LANG = 'mc-lang';
const LS_THEME = 'mc-theme';
const SUPPORTED = ['en', 'fr'];
const $ = (sel) => document.querySelector(sel);
const state = { dicts: {}, lang: 'fr', t: (k) => k };

function readLs(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function tile(game) {
  const el = document.createElement(game.ready ? 'a' : 'div');
  el.className = `game-tile${game.ready ? '' : ' is-soon'}`;
  if (game.ready) el.href = game.path;
  const img = document.createElement('img');
  img.src = `shared/icons/${game.id}.svg`;
  img.alt = '';
  const name = document.createElement('strong');
  name.textContent = state.t(`game.${game.id}`);
  const sub = document.createElement('span');
  sub.className = 'game-sub';
  const n = ownedCount(readLs(game.lsKey), game.field);
  if (!game.ready) sub.textContent = state.t('hub.soon');
  else sub.textContent = n == null ? state.t('hub.start') : state.t('hub.owned', { n });
  el.append(img, name, sub);
  return el;
}

function render() {
  document.documentElement.lang = state.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = state.t(el.dataset.i18n);
  document.title = state.t('hub.title');
  $('#lang-toggle').textContent = state.t(state.lang === 'en' ? 'lang.fr' : 'lang.en');
  syncThemeButton($('#theme-toggle'), state.t);
  $('#games').replaceChildren(...GAMES.map(tile));
}

async function main() {
  const [en, fr] = await Promise.all(
    ['en', 'fr'].map((l) => fetch(`shared/i18n/${l}.json`).then((r) => r.json())),
  );
  state.dicts = mergeDicts({ en, fr });
  state.lang = resolveLang(readLs(LS_LANG), navigator.languages || [navigator.language], SUPPORTED);
  state.t = makeTranslator(state.dicts, state.lang);
  restoreTheme(LS_THEME);
  render();

  $('#lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'fr' : 'en';
    state.t = makeTranslator(state.dicts, state.lang);
    try { localStorage.setItem(LS_LANG, state.lang); } catch { /* ignore */ }
    render();
  });
  $('#theme-toggle').addEventListener('click', () => {
    toggleTheme(LS_THEME);
    syncThemeButton($('#theme-toggle'), state.t);
  });
}

main();
