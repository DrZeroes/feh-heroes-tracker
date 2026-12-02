// ptcgp/js/ui/filters.mjs - recherche + statut + tri (en haut) ; panneau « Filtres ⇅ » en boutons multi-sélection.
import { h } from './dom.mjs';
import {
  CHIP_FACETS, SORTS, DEFAULT_DIR, facetOptions, selectedValues, toggleValue, parseSort,
} from '../catalog-view.mjs';

const STATUSES = ['all', 'owned', 'missing', 'wanted'];

function segmented(items, current, onPick, label) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const it of items) {
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(it.value === current) },
      h('span', { text: it.label }), it.extra || null);
    b.addEventListener('click', () => onPick(it.value));
    group.append(b);
  }
  return group;
}

function setTitle(ctx, code) {
  const s = ctx.state.setByCode.get(code);
  return s ? (ctx.state.lang === 'en' ? s.name.en : s.name.fr) : code;
}

function chipLabel(ctx, facet, value) {
  const { t, state } = ctx;
  if (facet === 'set') { const s = state.setByCode.get(value); return value; }
  if (facet === 'pack') return value;
  return t(`${facet}.${value}`);
}

export function filterBar(ctx, prefs, onChange) {
  const { t, state } = ctx;
  const wrap = h('section', { class: 'controls' });
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });

  const status = segmented(STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })), prefs.status || 'all', (v) => {
    prefs.status = v;
    [...status.children].forEach((b, i) => b.setAttribute('aria-pressed', String(STATUSES[i] === v)));
    onChange(false);
  }, t('filter.status'));

  const arrows = new Map();
  const syncSort = () => {
    const { key, dir } = parseSort(prefs.sort);
    for (const k of SORTS) {
      arrows.get(k).textContent = k === key ? (dir === 'asc' ? ' ↑' : ' ↓') : '';
      arrows.get(k).parentNode?.setAttribute('aria-pressed', String(k === key));
    }
  };
  const sort = segmented(SORTS.map((k) => {
    const arrow = h('span', { class: 'sort-dir', 'aria-hidden': 'true' });
    arrows.set(k, arrow);
    return { value: k, label: t(`sort.${k}`), extra: arrow };
  }), parseSort(prefs.sort).key, (k) => {
    const cur = parseSort(prefs.sort);
    prefs.sort = `${k}-${cur.key === k ? (cur.dir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[k]}`;
    syncSort();
    onChange(false);
  }, t('filter.sort'));
  syncSort();
  wrap.append(search, status, sort);

  const panel = h('details', { class: 'filter-panel', open: prefs.panelOpen !== false });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }), h('span', { class: 'filter-arrows', 'aria-hidden': 'true', text: '⇅' })));
  const chosenSets = selectedValues(prefs.filters.set);
  for (const f of CHIP_FACETS) {
    if (f === 'pack' && !chosenSets.length) continue;
    const pool = f === 'pack' && chosenSets.length ? state.cards.filter((c) => chosenSets.includes(c.set)) : state.cards;
    const values = facetOptions(pool, f, state.sets);
    if (!values.length) continue;
    const group = h('div', { class: `chip-group chip-${f}` });
    for (const v of values) {
      const btn = h('button', { type: 'button', class: 'chip-btn', title: f === 'set' ? setTitle(ctx, v) : null, 'aria-pressed': String(selectedValues(prefs.filters[f]).includes(v)) },
        h('span', { text: chipLabel(ctx, f, v) }));
      btn.addEventListener('click', () => {
        prefs.filters[f] = toggleValue(prefs.filters[f], v);
        if (f === 'set') { // les boosters proposés dépendent des extensions : on purge les packs devenus invisibles
          const sel = selectedValues(prefs.filters.set);
          if (!sel.length) delete prefs.filters.pack;
          else {
            const offered = facetOptions(state.cards.filter((c) => sel.includes(c.set)), 'pack', state.sets);
            const kept = selectedValues(prefs.filters.pack).filter((p) => offered.includes(p));
            if (kept.length) prefs.filters.pack = kept; else delete prefs.filters.pack;
          }
          onChange(true);
          return;
        }
        btn.setAttribute('aria-pressed', String(selectedValues(prefs.filters[f]).includes(v)));
        onChange(false);
      });
      group.append(btn);
    }
    panel.append(h('p', { class: 'chip-legend', text: t(`facet.${f}`) }), group);
  }
  panel.append(h('div', { class: 'filter-selects' }, h('button', {
    type: 'button', class: 'reset', text: t('filter.reset'),
    onclick: () => { Object.assign(prefs, { query: '', filters: {}, status: 'all', sort: 'id-asc' }); onChange(true); },
  })));
  wrap.append(panel);
  return wrap;
}
