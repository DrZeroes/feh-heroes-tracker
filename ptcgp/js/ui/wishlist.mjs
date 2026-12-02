// ptcgp/js/ui/wishlist.mjs - onglet Wishlist : priorité haute d'abord, puis ordre du catalogue.
import { h, selectEl } from './dom.mjs';
import { setWanted, setWantedPriority, setWantedNote } from '../collection.mjs';
import { cardPicture } from './cards.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.wishlist;
  const col = state.collection;
  root.append(h('section', { class: 'controls' }, h('label', { class: 'toggle' },
    h('input', { type: 'checkbox', checked: prefs.missingOnly, onchange: (e) => { prefs.missingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); } }),
    h('span', { text: t('wishlist.missingOnly') }))));
  const pos = new Map(state.cards.map((c, i) => [c.id, i]));
  const items = Object.entries(col.wanted)
    .map(([id, w]) => ({ id, w, c: state.byId.get(id), owned: !!col.cards[id] }))
    .filter((x) => x.c && !(prefs.missingOnly && x.owned))
    .sort((a, b) => (a.w.priority === b.w.priority ? pos.get(a.id) - pos.get(b.id) : (a.w.priority === 'high' ? -1 : 1)));
  if (!items.length) { root.append(h('p', { class: 'empty', text: t('wishlist.empty') })); return; }
  root.append(h('div', { class: 'rows' }, items.map(({ id, w, c, owned }) => {
    const note = h('input', { type: 'text', class: 'note', value: w.note, placeholder: t('detail.note') });
    note.addEventListener('change', () => ctx.save(setWantedNote(ctx.state.collection, id, note.value)));
    return h('div', { class: 'row' },
      h('button', { type: 'button', class: 'row-head', onclick: () => ctx.openDetail(id) },
        cardPicture(c, ctx, 'thumb'), h('span', { text: `${id} · ${state.lang === 'en' ? c.name.en : c.name.fr}` })),
      h('span', { class: `badge${owned ? ' ok' : ''}`, text: owned ? t('wishlist.owned') : t('wishlist.missing') }),
      selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), w.priority,
        (v) => { ctx.save(setWantedPriority(ctx.state.collection, id, v)); ctx.rerender(); }, { 'aria-label': t('detail.priority') }),
      note,
      h('button', { type: 'button', class: 'lang danger', text: t('wishlist.remove'), onclick: () => { ctx.save(setWanted(ctx.state.collection, id, false)); ctx.rerender(); } }));
  })));
}
