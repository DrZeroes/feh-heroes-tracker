// fgo/js/ui/chaldea.mjs - onglet Ma Chaldéa : servants possédés, édition rapide en ligne.
import { h, portrait, numberInput, boundsOf, quickFill } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { filterServants, sortServants, parseSort, CHALDEA_SORTS, DEFAULT_DIR } from '../catalog-view.mjs';
import { setServantField, removeServant, maxLevel } from '../collection.mjs';

function dateInput(value, label, onChange) {
  const i = h('input', { type: 'date', class: 'date-in', value: value ?? '', 'aria-label': label });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

const INLINE = ['npLevel', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond'];

function row(s, ctx, sortHead) {
  const { t } = ctx;
  const id = String(s.id);
  const unit = ctx.state.collection.servants[id];
  return h('div', { class: 'row chaldea-row' },
    h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('span', { class: 'row-name', text: s.name })),
    h('div', { class: 'fields compact' }, INLINE.map((f) => {
      const [min, max, step] = boundsOf(f);
      const input = numberInput(unit[f], { min, max, step, label: t(`field.${f}`) }, (v, el) => {
        const next = setServantField(ctx.state.collection, id, f, v);
        ctx.save(next);
        el.value = next.servants[id][f];
      });
      const head = h('span', {}, sortHead(f, t(`short.${f}`)));
      if (f === 'level') {
        const top = maxLevel(s.rarity);
        head.append(' ', quickFill(t('detail.levelMax', { n: top }), top, (v) => {
          ctx.save(setServantField(ctx.state.collection, id, 'level', v));
          input.value = ctx.state.collection.servants[id].level;
        }));
      }
      return h('label', { class: 'field', title: t(`field.${f}`) }, head, input);
    }), h('label', { class: 'field', title: t('detail.date') }, h('span', {}, sortHead('date', t('short.date'))),
      dateInput(unit.date, t('detail.date'), (v) => ctx.save(setServantField(ctx.state.collection, id, 'date', v || null))))),
    h('button', {
      type: 'button', class: 'lang danger', text: t('chaldea.remove'),
      onclick: () => {
        if (!window.confirm(t('chaldea.confirmRemove', { name: s.name }))) return;
        ctx.save(removeServant(ctx.state.collection, id));
        ctx.rerender();
      },
    }));
}

export function render(root, ctx) {
  const prefs = ctx.state.prefs.chaldea;
  const results = h('div', { class: 'rows' });
  const draw = () => {
    const owned = new Set(Object.keys(ctx.state.collection.servants));
    const list = sortServants(filterServants(ctx.state.servants, { ...prefs, status: 'owned', owned }), prefs.sort, ctx.state.collection.servants);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('chaldea.empty') })); return; }
    results.append(...list.map((s) => row(s, ctx, sortHead)));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  // En-têtes de colonne cliquables : 1er clic = décroissant, 2e = croissant (flèche sur la colonne triée).
  const sortHead = (key, label) => {
    const cur = parseSort(prefs.sort);
    const on = cur.key === key;
    return h('button', {
      type: 'button', class: `col-sort${on ? ' is-on' : ''}`, title: ctx.t('filter.sort'),
      onclick: (e) => {
        e.preventDefault();
        prefs.sort = `${key}-${on ? (cur.dir === 'asc' ? 'desc' : 'asc') : DEFAULT_DIR[key]}`;
        ctx.rerender(); // la barre de tri en haut suit aussi
        ctx.savePrefs();
      },
    }, label, on ? (cur.dir === 'asc' ? ' ↑' : ' ↓') : '');
  };
  root.append(filterBar(ctx, prefs, ctx.state.servants, { showStatus: false, sorts: CHALDEA_SORTS }, onChange), results);
  draw();
}
