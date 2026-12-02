// ptcgp/js/ui/catalogue.mjs - onglet Cartes.
import { h, pagedGrid } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { tcgCard } from './cards.mjs';
import { filterCards, sortCards } from '../catalog-view.mjs';
import { ownedIds } from '../collection.mjs';
import { collapseReprints } from '../prints.mjs';

export function render(root, ctx) {
  const prefs = ctx.state.prefs.catalogue;
  const results = h('div');
  const draw = () => {
    const col = ctx.state.collection;
    const list = collapseReprints(sortCards(filterCards(ctx.state.cards, {
      ...prefs, owned: ownedIds(col), wanted: new Set(Object.keys(col.wanted)),
    }), prefs.sort, ctx.state.sets, ctx.state.lang), ctx.state.groups); // une carte par groupe de réimpressions
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('grid.empty') })); return; }
    pagedGrid(results, list, (c) => tcgCard(c, ctx), ctx.t('grid.more'));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, onChange), results);
  draw();
}
