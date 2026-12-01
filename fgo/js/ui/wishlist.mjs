// fgo/js/ui/wishlist.mjs - onglet Wishlist : triée par priorité puis du plus récent au plus ancien.
import { h, portrait, selectEl } from './dom.mjs';
import { setWanted, setWantedPriority, setWantedNote } from '../collection.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  const col = state.collection;
  root.append(h('section', { class: 'controls' }, h('label', { class: 'toggle' },
    h('input', {
      type: 'checkbox', checked: prefs.missingOnly,
      onchange: (e) => { prefs.missingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
    }),
    h('span', { text: t('wishlist.missingOnly') }))));

  const items = Object.entries(col.wanted)
    .map(([id, w]) => ({ id, w, s: state.byId.get(id), owned: !!col.servants[id] }))
    .filter((x) => x.s && !(prefs.missingOnly && x.owned))
    .sort((a, b) => (a.w.priority === b.w.priority ? b.s.id - a.s.id : (a.w.priority === 'high' ? -1 : 1)));
  if (!items.length) { root.append(h('p', { class: 'empty', text: t('wishlist.empty') })); return; }

  root.append(h('div', { class: 'rows' }, items.map(({ id, w, s, owned }) => {
    const note = h('input', { type: 'text', class: 'note', value: w.note, placeholder: t('detail.note') });
    note.addEventListener('change', () => ctx.save(setWantedNote(ctx.state.collection, id, note.value)));
    return h('div', { class: 'row' },
      h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(s.id) },
        portrait(s.image, s.name, s.name.slice(0, 2), 'thumb'), h('span', { text: s.name })),
      h('span', { class: `badge${owned ? ' ok' : ''}`, text: owned ? t('wishlist.owned') : t('wishlist.missing') }),
      selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), w.priority,
        (v) => { ctx.save(setWantedPriority(ctx.state.collection, id, v)); ctx.rerender(); }, { 'aria-label': t('detail.priority') }),
      note,
      h('button', {
        type: 'button', class: 'lang danger', text: t('wishlist.remove'),
        onclick: () => { ctx.save(setWanted(ctx.state.collection, id, false)); ctx.rerender(); },
      }));
  })));
}
