// fgo/js/ui/ces.mjs - onglet Craft Essences.
import { h, selectEl, pagedGrid } from './dom.mjs';
import { ceCard } from './cards.mjs';
import { filterCes, CE_TYPES } from '../catalog-view.mjs';

export function render(root, ctx) {
  const { t } = ctx;
  const prefs = ctx.state.prefs.ces;
  const results = h('div');
  const draw = () => {
    const owned = new Set(Object.keys(ctx.state.collection.ces));
    const list = filterCes(ctx.state.ces, { ...prefs, owned }).sort((a, b) => b.id - a.id);
    results.replaceChildren(h('p', { class: 'grid-count', text: t('ces.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: t('grid.empty') })); return; }
    pagedGrid(results, list, (c) => ceCard(c, ctx), t('grid.more'));
  };
  const update = (key) => (v) => { prefs[key] = v; ctx.savePrefs(); draw(); };
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholderCe'), value: prefs.query });
  search.addEventListener('input', () => update('query')(search.value));
  root.append(h('section', { class: 'controls' },
    search,
    selectEl([{ value: '', label: `${t('facet.rarity')} : ${t('filter.any')}` },
      ...[5, 4, 3, 2, 1].map((r) => ({ value: String(r), label: t(`rarity.${r}`) }))],
    prefs.rarity ?? '', update('rarity'), { 'aria-label': t('facet.rarity') }),
    selectEl([{ value: '', label: `${t('facet.ceType')} : ${t('filter.any')}` },
      ...CE_TYPES.map((c) => ({ value: c, label: t(`ceType.${c}`) }))],
    prefs.ceType ?? '', update('ceType'), { 'aria-label': t('facet.ceType') }),
    selectEl(['all', 'owned', 'missing'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => update('status')(v ?? 'all'), { 'aria-label': t('filter.status') }),
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => update('naOnly')(v !== 'all'), { 'aria-label': t('filter.server') })),
  results);
  draw();
}
