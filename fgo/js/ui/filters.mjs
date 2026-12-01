// fgo/js/ui/filters.mjs - recherche + panneau de filtres en boutons (classe, rareté, carte, cible)
// + listes déroulantes (attribut, genre, statut, serveur, tri).
import { h, selectEl } from './dom.mjs';
import {
  CHIP_FACETS, SELECT_FACETS, SORTS, facetOptions, labelKey, classIconUrl, selectedValues, toggleValue,
} from '../catalog-view.mjs';

const activeCount = (prefs) => CHIP_FACETS.reduce((n, f) => n + selectedValues(prefs.filters[f]).length, 0)
  + SELECT_FACETS.filter((f) => selectedValues(prefs.filters[f]).length).length;

function chipIcon(facet, value) {
  if (facet === 'classGroup') {
    const src = classIconUrl(value);
    return src ? h('img', { src, alt: '', loading: 'lazy' }) : null;
  }
  if (facet === 'npCard') return h('span', { class: `card-dot np-${value}`, 'aria-hidden': 'true' });
  return null;
}

// onChange(false) : relancer le filtrage ; onChange(true) : reconstruire toute la vue (réinitialisation).
export function filterBar(ctx, prefs, pool, { showStatus = true } = {}, onChange) {
  const { t } = ctx;
  const wrap = h('section', { class: 'controls' });
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });

  const count = h('span', { class: 'filter-count' });
  const syncCount = () => { const n = activeCount(prefs); count.textContent = n ? String(n) : ''; count.hidden = !n; };

  const panel = h('details', { class: 'filter-panel', open: prefs.panelOpen !== false });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }), count,
    h('span', { class: 'filter-arrows', 'aria-hidden': 'true', text: '⇅' })));

  for (const f of CHIP_FACETS) {
    const values = facetOptions(pool, f);
    if (!values.length) continue;
    const group = h('div', { class: `chip-group chip-${f}` });
    for (const v of values) {
      const on = selectedValues(prefs.filters[f]).includes(String(v));
      const btn = h('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(on) },
        chipIcon(f, v), h('span', { text: t(labelKey(f, v)) }));
      btn.addEventListener('click', () => {
        prefs.filters[f] = toggleValue(prefs.filters[f], v);
        btn.setAttribute('aria-pressed', String(selectedValues(prefs.filters[f]).includes(String(v))));
        syncCount();
        onChange(false);
      });
      group.append(btn);
    }
    panel.append(h('p', { class: 'chip-legend', text: t(`facet.${f}`) }), group);
  }

  const selects = h('div', { class: 'filter-selects' });
  for (const f of SELECT_FACETS) {
    const options = [
      { value: '', label: `${t(`facet.${f}`)} : ${t('filter.any')}` },
      ...facetOptions(pool, f).map((v) => ({ value: String(v), label: t(labelKey(f, v)) })),
    ];
    selects.append(selectEl(options, selectedValues(prefs.filters[f])[0] ?? '',
      (v) => { prefs.filters[f] = v; syncCount(); onChange(false); }, { 'aria-label': t(`facet.${f}`) }));
  }
  if (showStatus) {
    selects.append(selectEl(['all', 'owned', 'missing', 'wanted'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => { prefs.status = v ?? 'all'; onChange(false); }, { 'aria-label': t('filter.status') }));
  }
  selects.append(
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
  panel.append(selects);
  syncCount();
  wrap.append(search, panel);
  return wrap;
}
