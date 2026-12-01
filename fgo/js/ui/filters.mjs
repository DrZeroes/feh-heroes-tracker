// fgo/js/ui/filters.mjs - barre recherche + facettes + statut + serveur + tri (servants).
import { h, selectEl } from './dom.mjs';
import { FACETS, SORTS, facetOptions, labelKey } from '../catalog-view.mjs';

// onChange(false) : relancer le filtrage ; onChange(true) : reconstruire toute la vue (réinitialisation).
export function filterBar(ctx, prefs, pool, { showStatus = true } = {}, onChange) {
  const { t } = ctx;
  const bar = h('section', { class: 'controls' });
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });
  bar.append(search);
  for (const f of FACETS) {
    const options = [
      { value: '', label: `${t(`facet.${f}`)} : ${t('filter.any')}` },
      ...facetOptions(pool, f).map((v) => ({ value: String(v), label: t(labelKey(f, v)) })),
    ];
    bar.append(selectEl(options, prefs.filters[f] ?? '', (v) => { prefs.filters[f] = v; onChange(false); }, { 'aria-label': t(`facet.${f}`) }));
  }
  if (showStatus) {
    bar.append(selectEl(['all', 'owned', 'missing', 'wanted'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => { prefs.status = v ?? 'all'; onChange(false); }, { 'aria-label': t('filter.status') }));
  }
  bar.append(
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => { prefs.naOnly = v !== 'all'; onChange(false); }, { 'aria-label': t('filter.server') }),
    selectEl(SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) })),
      prefs.sort, (v) => { prefs.sort = v ?? 'id-desc'; onChange(false); }, { 'aria-label': t('filter.sort') }),
    h('button', {
      type: 'button', class: 'reset', text: t('filter.reset'),
      onclick: () => {
        Object.assign(prefs, { query: '', filters: {}, naOnly: true, sort: 'id-desc' });
        if (showStatus) prefs.status = 'all';
        onChange(true);
      },
    }),
  );
  return bar;
}
