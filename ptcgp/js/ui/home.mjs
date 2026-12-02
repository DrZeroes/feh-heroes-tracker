// ptcgp/js/ui/home.mjs - onglet Accueil : quel booster ouvrir ? (chance d'avoir au moins une carte nouvelle).
import { h } from './dom.mjs';
import { allBoosters } from '../boosters.mjs';
import { ownedIds } from '../collection.mjs';
import { collapseReprints } from '../prints.mjs';

const TOP = 10;

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  const distinct = collapseReprints(state.cards, state.groups);
  const have = distinct.filter((c) => owned.has(c.id)).length;
  const pct = (x) => Math.round(x * 100);
  const setName = (code) => {
    const s = state.setByCode.get(code);
    return s ? `${code} · ${state.lang === 'en' ? s.name.en : s.name.fr}` : code;
  };

  const block = h('section', { class: 'set-block home' },
    h('h3', { text: t('home.title') }),
    h('p', { class: 'sub', text: t('home.intro') }));
  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: have, total: distinct.length, pct: distinct.length ? pct(have / distinct.length) : 0 }) }),
    block,
  );
  const list = allBoosters(state.cards, state.sets, owned);
  if (!list.length) { block.append(h('p', { text: t('home.none') })); return; }

  const rows = h('div', { class: 'home-rows' });
  const draw = (n) => {
    rows.replaceChildren(...list.slice(0, n).map((b, i) => h('div', { class: 'booster-row home-row' },
      h('span', { class: i === 0 ? 'best' : '', text: `${i + 1}. ${b.pack}` }),
      h('span', { class: 'chance', text: t('home.chance', { pct: pct(b.pAny) }) }),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${pct(b.pAny)}%` })),
      h('span', { class: 'muted', text: `${setName(b.set)} · ${t('sets.expected', { n: b.expectedNew.toFixed(2) })} · ${t('sets.missing', { n: b.missing })}` }))));
  };
  draw(TOP);
  block.append(rows);
  if (list.length > TOP) {
    const more = h('button', { type: 'button', class: 'more', text: t('home.showAll', { n: list.length }) });
    more.addEventListener('click', () => { draw(list.length); more.remove(); });
    block.append(more);
  }
}
