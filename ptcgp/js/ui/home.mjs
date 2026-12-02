// ptcgp/js/ui/home.mjs - onglet Accueil : un tableau par série (C, B, A…), une colonne par booster :
// extension, image, nom, % possédé, chance d'au moins une carte nouvelle (meilleure chance mise en avant).
import { h } from './dom.mjs';
import { seriesBoosters, sortPacks, HOME_SORTS, HOME_DEFAULT_DIR } from '../boosters.mjs';
import { ownedIds } from '../collection.mjs';
import { collapseReprints } from '../prints.mjs';

const PACK_IMG = 'https://cdn.jsdelivr.net/gh/flibustier/pokemon-tcg-pocket-database@main/dist/images/packs/';
const SORT_KEY = 'ptcgp.homeSort';
function loadSort() {
  try {
    const [key, dir] = String(localStorage.getItem(SORT_KEY) || '').split('-');
    if (HOME_SORTS.includes(key) && (dir === 'asc' || dir === 'desc')) return { key, dir };
  } catch { /* stockage indisponible */ }
  return { key: 'date', dir: HOME_DEFAULT_DIR.date };
}
function saveSort(sort) { try { localStorage.setItem(SORT_KEY, `${sort.key}-${sort.dir}`); } catch { /* ignoré */ } }

function sortBar(t, sort, onChange) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': t('home.sortLabel') });
  for (const k of HOME_SORTS) {
    const on = k === sort.key;
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(on) },
      h('span', { text: t(`home.sort.${k}`) }),
      h('span', { class: 'sort-dir', 'aria-hidden': 'true', text: on ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : '' }));
    b.addEventListener('click', () => onChange(on ? { key: k, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: HOME_DEFAULT_DIR[k] }));
    group.append(b);
  }
  return h('section', { class: 'controls' }, h('span', { class: 'home-sort-label', text: `${t('home.sortLabel')} :` }), group);
}

const FOLD_KEY = 'ptcgp.homeFolded';
function loadFolded() {
  try { const v = JSON.parse(localStorage.getItem(FOLD_KEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); }
}
function saveFolded(set) { try { localStorage.setItem(FOLD_KEY, JSON.stringify([...set])); } catch { /* ignoré */ } }

const pct = (x, digits = 1) => `${(x * 100).toFixed(digits)} %`;

// Teinte stable par extension (les données ne fournissent pas la couleur des boosters).
export function setHue(code) {
  let n = 0;
  for (const ch of String(code)) n = (n * 31 + ch.charCodeAt(0)) % 360;
  return n;
}

function packImage(pack) {
  const fallback = () => h('div', { class: 'pack-fallback', text: pack });
  const img = h('img', { class: 'pack-img', loading: 'lazy', alt: pack, src: `${PACK_IMG}${encodeURIComponent(pack)}.webp` });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  const distinct = collapseReprints(state.cards, state.groups);
  const have = distinct.filter((c) => owned.has(c.id)).length;
  const sort = loadSort();
  const folded = loadFolded();

  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: have, total: distinct.length, pct: distinct.length ? Math.round((have * 100) / distinct.length) : 0 }) }),
    h('p', { class: 'home-intro', text: t('home.intro') }),
    sortBar(t, sort, (next) => { saveSort(next); ctx.rerender(); }),
  );

  for (const s0 of seriesBoosters(state.cards, state.sets, owned)) {
    const s = { ...s0, packs: sortPacks(s0.packs, sort.key, sort.dir) };
    const title = t('home.series', { series: s.series === 'Special' ? t('home.special') : s.series });
    const isBest = (p) => !!s.best && p.set === s.best.set && p.pack === s.best.pack;
    const cell = (tag, p, cls, ...children) => h(tag, {
      class: `${cls}${isBest(p) ? ' is-best' : ''}`, style: `--hue:${setHue(p.set)}`, title: `${p.pack} (${p.set})`,
    }, ...children);
    const band = (label) => h('tr', {}, h('td', { class: 'pk-band', colspan: s.packs.length }, h('span', { text: label })));
    const table = h('table', { class: 'pack-table' },
      h('thead', {}, h('tr', {}, ...s.packs.map((p) => cell('th', p, 'pk-head',
        h('span', { class: 'pk-code', text: p.set }),
        h('span', { class: 'pk-name', text: p.pack }),
        isBest(p) ? h('span', { class: 'pk-best', text: t('home.bestBadge') }) : null)))),
      h('tbody', {},
        h('tr', {}, ...s.packs.map((p) => cell('td', p, 'pk-img', packImage(p.pack)))),
        band(t('home.owned')),
        h('tr', {}, ...s.packs.map((p) => cell('td', p, 'pk-val', pct(p.pctOwned)))),
        band(t('home.chanceLabel')),
        h('tr', {}, ...s.packs.map((p) => cell('td', p, 'pk-val pk-chance pk-last', p.pAny == null ? '—' : pct(p.pAny, 3))))));

    const summary = h('summary', { class: 'series-summary' }, h('h3', { text: title }));
    const block = h('details', { class: 'set-block series-block', open: !folded.has(s.series) }, summary);
    block.addEventListener('toggle', () => {
      if (block.open) folded.delete(s.series); else folded.add(s.series);
      saveFolded(folded);
    });
    if (s.best) {
      summary.append(h('p', { class: 'sub series-best-line' },
        `${t('home.bestLabel')} : `,
        h('strong', { class: 'series-best-pct', text: pct(s.best.pAny, 3) }),
        ` — ${s.best.pack} (${s.best.set})`));
    }
    block.append(h('div', { class: 'pack-scroll' }, table));
    root.append(block);
  }
}
