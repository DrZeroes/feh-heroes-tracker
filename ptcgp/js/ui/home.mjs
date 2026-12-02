// ptcgp/js/ui/home.mjs - onglet Accueil : par série (C, B, A…), le booster qui donne la meilleure chance
// d'obtenir une carte nouvelle, puis tous les boosters avec leur % possédé et leur chance.
import { h } from './dom.mjs';
import { seriesBoosters } from '../boosters.mjs';
import { ownedIds } from '../collection.mjs';
import { collapseReprints } from '../prints.mjs';

const PACK_IMG = 'https://cdn.jsdelivr.net/gh/flibustier/pokemon-tcg-pocket-database@main/dist/images/packs/';
const pct = (x, digits = 0) => `${(x * 100).toFixed(digits)} %`;

function packImage(pack, cls) {
  const fallback = () => h('div', { class: `pack-fallback ${cls}`, text: pack });
  const img = h('img', { class: cls, loading: 'lazy', alt: pack, src: `${PACK_IMG}${encodeURIComponent(pack)}.webp` });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  const distinct = collapseReprints(state.cards, state.groups);
  const have = distinct.filter((c) => owned.has(c.id)).length;
  const setLabel = (code) => {
    const s = state.setByCode.get(code);
    return s ? `${code} · ${state.lang === 'en' ? s.name.en : s.name.fr}` : code;
  };

  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: have, total: distinct.length, pct: distinct.length ? Math.round((have * 100) / distinct.length) : 0 }) }),
    h('p', { class: 'home-intro', text: t('home.intro') }),
  );

  for (const s of seriesBoosters(state.cards, state.sets, owned)) {
    const block = h('section', { class: 'set-block series-block' });
    const title = t('home.series', { series: s.series === 'Special' ? t('home.special') : s.series });
    if (s.best) {
      block.append(h('div', { class: 'series-best' },
        h('div', { class: 'series-best-text' },
          h('h3', { text: title }),
          h('p', { class: 'sub', text: t('home.bestLabel') }),
          h('p', { class: 'series-best-pct', text: pct(s.best.pAny, 1) }),
          h('p', { class: 'sub', text: `${s.best.pack} · ${setLabel(s.best.set)}` })),
        packImage(s.best.pack, 'pack-big')));
    } else {
      block.append(h('h3', { text: title }), h('p', { class: 'sub', text: t('sets.noRates') }));
    }
    block.append(h('div', { class: 'pack-row' }, s.packs.map((p) => h('div', {
      class: `pack-col${s.best && p.set === s.best.set && p.pack === s.best.pack ? ' is-best' : ''}`,
      title: `${p.pack} · ${setLabel(p.set)}`,
    },
    packImage(p.pack, 'pack-img'),
    h('span', { class: 'pack-set', text: p.set }),
    h('span', { class: 'pack-name', text: p.pack }),
    h('span', { class: 'pack-label', text: t('home.owned') }),
    h('span', { class: 'pack-owned', text: pct(p.pctOwned, 1) }),
    h('span', { class: 'pack-label', text: t('home.chanceLabel') }),
    h('span', { class: 'pack-chance', text: p.pAny == null ? '—' : pct(p.pAny, 1) })))));
    root.append(block);
  }
}
