// fgo/js/ui/catalogue.mjs - onglet Catalogue.
import { h, pagedGrid } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { servantCard } from './cards.mjs';
import { filterServants, sortServants } from '../catalog-view.mjs';

export function render(root, ctx) {
  const prefs = ctx.state.prefs.catalogue;
  const results = h('div');
  const draw = () => {
    const col = ctx.state.collection;
    const list = sortServants(filterServants(ctx.state.servants, {
      ...prefs, owned: new Set(Object.keys(col.servants)), wanted: new Set(Object.keys(col.wanted)),
    }), prefs.sort);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('grid.empty') })); return; }
    pagedGrid(results, list, (s) => servantCard(s, ctx), ctx.t('grid.more'));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, ctx.state.servants, {}, onChange), results);
  draw();
}
