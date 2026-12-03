// fgo/js/ui/ces.mjs - onglet Craft Essences.
import { h, selectEl, pagedGrid } from './dom.mjs';
import { ceCard } from './cards.mjs';
import { filterCes, CE_TYPES } from '../catalog-view.mjs';
import { CE_EFFECTS, CE_OBTAINS } from '../../scripts/lib/ce-details.mjs';

// Panneau « Effets » : boutons à sélection multiple (une CE doit avoir tous les effets choisis).
function effectPanel(ctx, prefs, pool, onChange) {
  const { t } = ctx;
  const counts = new Map();
  for (const c of pool) for (const e of c.effects || []) counts.set(e, (counts.get(e) || 0) + 1);
  const panel = h('details', { class: 'filter-panel', open: !!prefs.effectsOpen });
  panel.addEventListener('toggle', () => { prefs.effectsOpen = panel.open; ctx.savePrefs(); });
  const badge = h('span', { class: 'filter-count', text: String(prefs.effects.length), hidden: !prefs.effects.length });
  panel.append(h('summary', {}, h('span', { text: t('ceFilter.effects') }), badge));
  const group = h('div', { class: 'chip-group' });
  for (const e of CE_EFFECTS.filter((x) => counts.has(x))) {
    const on = () => prefs.effects.includes(e);
    const btn = h('button', { type: 'button', class: 'chip-btn', 'aria-pressed': String(on()) },
      h('span', { text: t(`ceEffect.${e}`) }), h('span', { class: 'chip-n', text: String(counts.get(e)) }));
    btn.addEventListener('click', () => {
      prefs.effects = on() ? prefs.effects.filter((x) => x !== e) : [...prefs.effects, e];
      btn.setAttribute('aria-pressed', String(on()));
      badge.textContent = String(prefs.effects.length);
      badge.hidden = !prefs.effects.length;
      onChange();
    });
    group.append(btn);
  }
  const clear = h('button', { type: 'button', class: 'lang', text: t('ceFilter.clear'), onclick: () => { prefs.effects = []; ctx.savePrefs(); ctx.rerender(); } });
  panel.append(h('p', { class: 'chip-legend', text: t('ceFilter.effectsHint') }), group, h('p', {}, clear));
  return panel;
}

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
  const pool = ctx.state.ces.filter((c) => !prefs.naOnly || c.naAvailable);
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
    selectEl([{ value: '', label: `${t('detail.obtain')} : ${t('filter.any')}` },
      ...CE_OBTAINS.map((o) => ({ value: o, label: t(`ceObtain.${o}`) }))],
    prefs.obtain ?? '', update('obtain'), { 'aria-label': t('detail.obtain') }),
    selectEl(['all', 'owned', 'missing'].map((s) => ({ value: s, label: t(`status.${s}`) })),
      prefs.status, (v) => update('status')(v ?? 'all'), { 'aria-label': t('filter.status') }),
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => update('naOnly')(v !== 'all'), { 'aria-label': t('filter.server') }),
    effectPanel(ctx, prefs, pool, () => { ctx.savePrefs(); draw(); })),
  results);
  draw();
}
