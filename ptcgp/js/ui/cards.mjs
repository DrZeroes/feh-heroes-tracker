// ptcgp/js/ui/cards.mjs - carte du catalogue : image, n°, nom, rareté, compteur − n +, wishlist.
import { h } from './dom.mjs';
import { setWanted } from '../collection.mjs';
import { linkedIds, setCountLinked } from '../prints.mjs';
import { raritySymbol } from '../catalog-view.mjs';
import { cardImage } from '../images.mjs';

const label = (c, lang) => (lang === 'en' ? c.name.en : c.name.fr) || c.name.en;

export function cardPicture(c, ctx, cls = 'portrait') {
  const src = cardImage(c, ctx.state.setByCode.get(c.set)?.image, ctx.state.lang);
  const fallback = () => h('div', { class: `fallback ${cls}`, text: `${label(c, ctx.state.lang)}\n${raritySymbol(c.rarity)}` });
  if (!src) return fallback();
  const img = h('img', { class: cls, loading: 'lazy', alt: label(c, ctx.state.lang), src });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

function reprintBadge(c, ctx) {
  const others = linkedIds(ctx.state.groups, c.id).filter((x) => x !== c.id);
  if (!others.length) return null;
  return h('span', { class: 'reprints', title: ctx.t('card.reprints', { ids: others.join(', ') }), text: `+${others.length}` });
}

export function tcgCard(c, ctx) {
  const { t } = ctx;
  const n = ctx.state.collection.cards[c.id] || 0;
  const wanted = !!ctx.state.collection.wanted[c.id];
  const el = h('article', { class: `card tcg${n ? ' is-owned' : ''}${wanted ? ' is-wanted' : ''}`, tabindex: 0, dataset: { id: c.id } });
  el.setAttribute('aria-label', `${c.id} ${label(c, ctx.state.lang)}`);
  const refresh = () => { el.replaceWith(tcgCard(c, ctx)); refreshLinked(ctx, c.id); ctx.refreshDetail?.(c.id); };
  const bump = (d) => ctx.save(setCountLinked(ctx.state.collection, ctx.state.groups, c.id, (ctx.state.collection.cards[c.id] || 0) + d));
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  el.append(
    cardPicture(c, ctx),
    h('span', { class: 'meta' }, h('span', { text: c.id }),
      reprintBadge(c, ctx),
      h('span', { text: raritySymbol(c.rarity) })),
    h('span', { class: 'name', text: label(c, ctx.state.lang) }),
    h('div', { class: 'card-actions' },
      h('div', { class: 'counter' },
        h('button', { type: 'button', title: t('card.remove'), text: '−', onclick: stop(() => { bump(-1); refresh(); }) }),
        h('span', { class: 'n', text: String(n) }),
        h('button', { type: 'button', title: t('card.add'), text: '+', onclick: stop(() => { bump(1); refresh(); }) })),
      h('button', {
        type: 'button', class: `want${wanted ? ' on' : ''}`, 'aria-pressed': String(wanted), title: t('card.want'), text: '★',
        onclick: stop(() => { ctx.save(setWanted(ctx.state.collection, c.id, !ctx.state.collection.wanted[c.id])); refresh(); }),
      })),
  );
  el.addEventListener('click', () => ctx.openDetail(c.id));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) ctx.openDetail(c.id); });
  return el;
}

// Réimpressions : les autres cartes du même groupe affichées dans la vue suivent le nouveau nombre.
export function refreshLinked(ctx, id) {
  const view = document.getElementById('view');
  if (!view) return;
  for (const other of linkedIds(ctx.state.groups, id)) {
    if (other === id) continue;
    const card = ctx.state.byId.get(other);
    if (!card) continue;
    for (const el of view.querySelectorAll(`.card[data-id="${other}"]`)) el.replaceWith(tcgCard(card, ctx));
  }
}
