// fgo/js/ui/filters.mjs - barre des listes de servants :
//   ligne du haut : recherche + statut (Tous / Possédés / Manquants / Voulus) + boutons de tri (sens inversable) ;
//   panneau « Filtres ⇅ » : boutons (classe, rareté, carte, cible, obtention), attribut, genre, serveur, traits.
import { h, selectEl } from './dom.mjs';
import {
  CHIP_FACETS, SELECT_FACETS, SORTS, DEFAULT_DIR, facetOptions, labelKey, classIconUrl, selectedValues, toggleValue,
  parseSort, traitLabel, traitOptions,
} from '../catalog-view.mjs';

const STATUSES = ['all', 'owned', 'missing', 'wanted'];

function chipIcon(facet, value) {
  if (facet === 'classGroup') {
    const src = classIconUrl(value);
    return src ? h('img', { src, alt: '', loading: 'lazy' }) : null;
  }
  if (facet === 'npCard') return h('span', { class: `card-dot np-${value}`, 'aria-hidden': 'true' });
  return null;
}

// Groupe de boutons exclusifs (un seul actif) ; renvoie l'élément et met à jour aria-pressed au clic.
function segmented(items, current, onPick, label) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const it of items) {
    const b = h('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(it.value === current) },
      h('span', { text: it.label }), it.extra || null);
    b.addEventListener('click', () => onPick(it.value, b));
    group.append(b);
  }
  return group;
}

function statusControl(ctx, prefs, onChange) {
  const { t } = ctx;
  const group = segmented(STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })), prefs.status || 'all', (v) => {
    prefs.status = v;
    for (const b of group.children) b.setAttribute('aria-pressed', 'false');
    group.children[STATUSES.indexOf(v)].setAttribute('aria-pressed', 'true');
    onChange(false);
  }, t('filter.status'));
  return group;
}

function sortControl(ctx, prefs, onChange, sorts = SORTS) {
  const { t } = ctx;
  const arrows = new Map();
  const sync = () => {
    const { key, dir } = parseSort(prefs.sort);
    for (const k of sorts) {
      const arrow = arrows.get(k); // la flèche est dans son bouton
      arrow.textContent = k === key ? (dir === 'asc' ? ' ↑' : ' ↓') : '';
      arrow.parentNode?.setAttribute('aria-pressed', String(k === key));
    }
  };
  const items = sorts.map((k) => {
    const arrow = h('span', { class: 'sort-dir', 'aria-hidden': 'true' });
    arrows.set(k, arrow);
    return { value: k, label: t(`sort.${k}`), extra: arrow };
  });
  const group = segmented(items, parseSort(prefs.sort).key, (k) => {
    const cur = parseSort(prefs.sort);
    const dir = cur.key === k ? (cur.dir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[k];
    prefs.sort = `${k}-${dir}`;
    sync();
    onChange(false);
  }, t('filter.sort'));
  group.classList.add('sort-group');
  sync();
  return group;
}

function traitPicker(ctx, prefs, pool, onChange) {
  const { t } = ctx;
  const box = h('div', { class: 'trait-picker' });
  const tags = h('div', { class: 'trait-tags' });
  const options = traitOptions(pool);
  const draw = () => {
    const chosen = prefs.traits || [];
    tags.replaceChildren(...chosen.map((tr) => h('button', {
      type: 'button', class: 'trait-tag', title: t('filter.traitRemove', { trait: traitLabel(tr) }),
      onclick: () => { prefs.traits = chosen.filter((x) => x !== tr); draw(); onChange(false); },
    }, h('span', { text: traitLabel(tr) }), h('span', { 'aria-hidden': 'true', text: ' ×' }))));
    const select = selectEl(
      [{ value: '', label: t('filter.traitAdd') },
        ...options.filter((o) => !chosen.includes(o.name)).map((o) => ({ value: o.name, label: `${traitLabel(o.name)} (${o.count})` }))],
      '', (v) => { if (!v) return; prefs.traits = [...chosen, v]; draw(); onChange(false); },
      { 'aria-label': t('filter.trait') },
    );
    box.replaceChildren(select, tags);
  };
  draw();
  return box;
}

// onChange(false) : relancer le filtrage ; onChange(true) : reconstruire toute la vue (réinitialisation).
export function filterBar(ctx, prefs, pool, { showStatus = true, sorts = SORTS } = {}, onChange) {
  const { t } = ctx;
  const wrap = h('section', { class: 'controls' });
  const search = h('input', { type: 'search', class: 'ctl-search', placeholder: t('search.placeholder'), value: prefs.query });
  search.addEventListener('input', () => { prefs.query = search.value; onChange(false); });
  wrap.append(search);
  if (showStatus) wrap.append(statusControl(ctx, prefs, onChange));
  wrap.append(sortControl(ctx, prefs, onChange, sorts));

  const panel = h('details', { class: 'filter-panel', open: prefs.panelOpen !== false });
  panel.addEventListener('toggle', () => { prefs.panelOpen = panel.open; ctx.savePrefs(); });
  panel.append(h('summary', {}, h('span', { text: t('filter.title') }),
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
        onChange(false);
      });
      group.append(btn);
    }
    panel.append(h('p', { class: 'chip-legend', text: t(`facet.${f}`) }), group);
  }

  panel.append(h('p', { class: 'chip-legend', text: t('filter.trait') }), traitPicker(ctx, prefs, pool, onChange));

  const selects = h('div', { class: 'filter-selects' });
  for (const f of SELECT_FACETS) {
    const options = [
      { value: '', label: `${t(`facet.${f}`)} : ${t('filter.any')}` },
      ...facetOptions(pool, f).map((v) => ({ value: String(v), label: t(labelKey(f, v)) })),
    ];
    selects.append(selectEl(options, selectedValues(prefs.filters[f])[0] ?? '',
      (v) => { prefs.filters[f] = v; onChange(false); }, { 'aria-label': t(`facet.${f}`) }));
  }
  selects.append(
    selectEl([{ value: 'na', label: t('server.na') }, { value: 'all', label: t('server.all') }],
      prefs.naOnly ? 'na' : 'all', (v) => { prefs.naOnly = v !== 'all'; onChange(false); }, { 'aria-label': t('filter.server') }),
    h('button', {
      type: 'button', class: 'reset', text: t('filter.reset'),
      onclick: () => {
        Object.assign(prefs, { query: '', filters: {}, traits: [], naOnly: true, sort: 'id-desc' });
        if (showStatus) prefs.status = 'all';
        onChange(true);
      },
    }),
  );
  panel.append(selects);
  wrap.append(panel);
  return wrap;
}
