// ptcgp/js/ui/detail.mjs - fiche détail d'une carte.
import { h, numberInput, selectEl } from './dom.mjs';
import { setWanted, setWantedPriority, setWantedNote } from '../collection.mjs';
import { linkedIds, setCountLinked } from '../prints.mjs';
import { raritySymbol } from '../catalog-view.mjs';
import { tcgCard, cardPicture, refreshLinked } from './cards.mjs';

let currentId = null;
let dirty = false;

export function openDetail(id, ctx) {
  currentId = String(id);
  dirty = false;
  draw(ctx);
  document.getElementById('detail').hidden = false;
}

export function refreshDetail(ctx, id) {
  if (currentId == null || (id != null && String(id) !== currentId)) return;
  draw(ctx);
}

export function closeDetail(ctx) {
  const id = currentId;
  document.getElementById('detail').hidden = true;
  currentId = null;
  if (!dirty) return;
  dirty = false;
  if (ctx.state.view === 'catalogue' && id != null) {
    const c = ctx.state.byId.get(id);
    for (const el of document.getElementById('view').querySelectorAll(`.card[data-id="${id}"]`)) {
      if (c) el.replaceWith(tcgCard(c, ctx)); else el.remove();
    }
    refreshLinked(ctx, id); // réimpressions visibles dans la grille
    return;
  }
  ctx.rerender();
}

function draw(ctx) {
  const { t, state } = ctx;
  const body = document.getElementById('detail-body');
  const c = state.byId.get(currentId);
  if (!c) { body.replaceChildren(); return; }
  const id = currentId;
  const set = state.setByCode.get(c.set);
  const n = state.collection.cards[id] || 0;
  const want = state.collection.wanted[id];
  const save = (next) => { ctx.save(next); dirty = true; };
  const redraw = (next) => { save(next); draw(ctx); };
  const name = state.lang === 'en' ? c.name.en : c.name.fr;
  const row = (k, v) => [h('dt', { text: t(k) }), h('dd', { text: v })];
  body.replaceChildren(
    h('h2', { text: name }),
    h('p', { class: 'sub', text: `${c.id}${state.lang === 'fr' && c.name.fr !== c.name.en ? ` · ${c.name.en}` : ''}` }),
    cardPicture(c, ctx, 'big'),
    h('dl', { class: 'info' },
      ...row('detail.number', c.id),
      ...row('detail.set', set ? `${c.set} · ${state.lang === 'en' ? set.name.en : set.name.fr}` : c.set),
      ...row('detail.rarity', c.rarity ? t(`rarity.${c.rarity}`) : '—'),
      ...row('detail.packs', c.packs.length ? c.packs.join(' · ') : t('detail.noPack')),
      ...(linkedIds(state.groups, id).length > 1 ? row('detail.reprints', linkedIds(state.groups, id).filter((x) => x !== id).join(' · ')) : []),
      ...row('detail.element', c.element ? t(`element.${c.element}`) : '—'),
      ...row('detail.category', [c.type ? t(`type.${c.type}`) : null, c.stage ? t(`stage.${c.stage}`) : null].filter(Boolean).join(' · ') || '—'),
      ...row('detail.health', c.health != null ? String(c.health) : '—')),
    h('label', { class: 'field' }, h('span', { text: t('detail.copies') }),
      numberInput(n, { min: 0, max: 99, step: 1, label: t('detail.copies') }, (v, input) => {
        const next = setCountLinked(ctx.state.collection, ctx.state.groups, id, v);
        save(next);
        input.value = next.cards[id] || 0;
      })),
    h('h3', { text: t('detail.wishlist') }),
    h('label', { class: 'toggle' },
      h('input', { type: 'checkbox', checked: !!want, onchange: (e) => redraw(setWanted(ctx.state.collection, id, e.target.checked)) }),
      h('span', { text: t('card.want') })),
    ...(want ? [
      h('label', { class: 'field' }, h('span', { text: t('detail.priority') }),
        selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), want.priority,
          (v) => save(setWantedPriority(ctx.state.collection, id, v)))),
      (() => {
        const i = h('input', { type: 'text', value: want.note });
        i.addEventListener('change', () => save(setWantedNote(ctx.state.collection, id, i.value)));
        return h('label', { class: 'field wide' }, h('span', { text: t('detail.note') }), i);
      })(),
    ] : []),
    h('p', { class: 'sub', text: raritySymbol(c.rarity) }),
  );
}
