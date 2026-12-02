// ptcgp/js/ui/home.mjs - onglet Accueil : un tableau par série (C, B, A…), une colonne par booster :
// extension, image, nom, % possédé, chance d'au moins une carte nouvelle (meilleure chance mise en avant).
import { h } from './dom.mjs';
import { seriesBoosters } from '../boosters.mjs';
import { ownedIds } from '../collection.mjs';
import { collapseReprints } from '../prints.mjs';

const PACK_IMG = 'https://cdn.jsdelivr.net/gh/flibustier/pokemon-tcg-pocket-database@main/dist/images/packs/';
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

  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: have, total: distinct.length, pct: distinct.length ? Math.round((have * 100) / distinct.length) : 0 }) }),
    h('p', { class: 'home-intro', text: t('home.intro') }),
  );

  for (const s of seriesBoosters(state.cards, state.sets, owned)) {
    const title = t('home.series', { series: s.series === 'Special' ? t('home.special') : s.series });
    const isBest = (p) => !!s.best && p.set === s.best.set && p.pack === s.best.pack;
    const col = (p, cls, ...children) => h('td', {
      class: `${cls}${isBest(p) ? ' is-best' : ''}`, style: `--hue:${setHue(p.set)}`, title: p.pack,
    }, ...children);
    const n = s.packs.length;
    const table = h('table', { class: 'pack-table' },
      h('tbody', {},
        h('tr', {}, h('th', { class: 'row-head', rowspan: 2, scope: 'row', text: title }),
          ...s.packs.map((p) => col(p, 'pk-head', h('span', { class: 'pk-code', text: p.set }), h('span', { class: 'pk-name', text: p.pack })))),
        h('tr', {}, ...s.packs.map((p) => col(p, 'pk-img', packImage(p.pack)))),
        h('tr', {}, h('th', { class: 'row-head', rowspan: 4, scope: 'row' }),
          h('td', { class: 'band', colspan: n, text: t('home.owned') })),
        h('tr', {}, ...s.packs.map((p) => col(p, 'pk-val', pct(p.pctOwned)))),
        h('tr', {}, h('td', { class: 'band', colspan: n, text: t('home.chanceLabel') })),
        h('tr', {}, ...s.packs.map((p) => col(p, 'pk-val pk-chance', p.pAny == null ? '—' : pct(p.pAny, 3))))));
    const block = h('section', { class: 'set-block series-block' });
    if (s.best) {
      block.append(h('p', { class: 'series-best-line' },
        h('strong', { text: `${title} · ${t('home.bestLabel')} : ` }),
        h('span', { class: 'series-best-pct', text: pct(s.best.pAny, 3) }),
        ` — ${s.best.pack} (${s.best.set})`));
    }
    block.append(h('div', { class: 'pack-scroll' }, table));
    root.append(block);
  }
}
