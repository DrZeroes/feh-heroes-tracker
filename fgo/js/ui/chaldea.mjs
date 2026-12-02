// fgo/js/ui/chaldea.mjs - onglet Ma Chaldéa : servants possédés, édition rapide en ligne.
import { h, portrait, numberInput, boundsOf, quickFill } from './dom.mjs';
import { filterBar } from './filters.mjs';
import { filterServants, sortServants, CHALDEA_SORTS } from '../catalog-view.mjs';
import { setServantField, removeServant, maxLevel } from '../collection.mjs';

function dateInput(value, label, onChange) {
  const i = h('input', { type: 'date', class: 'date-in', value: value ?? '', 'aria-label': label });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

const INLINE = ['npLevel', 'level', 'skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5', 'bond'];

function row(s, ctx) {
  const { t } = ctx;
  const id = String(s.id);
  const unit = ctx.state.collection.servants[id];
  return h('div', { class: 'row' },
    h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
      portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('span', { text: s.name })),
    h('div', { class: 'fields compact' }, INLINE.map((f) => {
      const [min, max, step] = boundsOf(f);
      const input = numberInput(unit[f], { min, max, step, label: t(`field.${f}`) }, (v, el) => {
        const next = setServantField(ctx.state.collection, id, f, v);
        ctx.save(next);
        el.value = next.servants[id][f];
      });
      const head = h('span', { text: t(`short.${f}`) });
      if (f === 'level') {
        const top = maxLevel(s.rarity);
        head.append(' ', quickFill(t('detail.levelMax', { n: top }), top, (v) => {
          ctx.save(setServantField(ctx.state.collection, id, 'level', v));
          input.value = ctx.state.collection.servants[id].level;
        }));
      }
      return h('label', { class: 'field', title: t(`field.${f}`) }, head, input);
    }), h('label', { class: 'field', title: t('detail.date') }, h('span', { text: t('short.date') }),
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
    const dates = Object.fromEntries(Object.entries(ctx.state.collection.servants).map(([k, u]) => [k, u.date]));
    const list = sortServants(filterServants(ctx.state.servants, { ...prefs, status: 'owned', owned }), prefs.sort, dates);
    results.replaceChildren(h('p', { class: 'grid-count', text: ctx.t('grid.count', { n: list.length }) }));
    if (!list.length) { results.append(h('p', { class: 'empty', text: ctx.t('chaldea.empty') })); return; }
    results.append(...list.map((s) => row(s, ctx)));
  };
  const onChange = (full) => { ctx.savePrefs(); if (full) ctx.rerender(); else draw(); };
  root.append(filterBar(ctx, prefs, ctx.state.servants, { showStatus: false, sorts: CHALDEA_SORTS }, onChange), results);
  draw();
}
