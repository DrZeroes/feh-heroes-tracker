// ptcgp/js/ui/cards.mjs - carte du catalogue : image, n°, nom, rareté, compteur − n +, wishlist.
import { h } from './dom.mjs';
import { addCopy, removeCopy, setWanted } from '../collection.mjs';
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

export function tcgCard(c, ctx) {
  const { t } = ctx;
  const n = ctx.state.collection.cards[c.id] || 0;
  const wanted = !!ctx.state.collection.wanted[c.id];
  const el = h('article', { class: `card tcg${n ? ' is-owned' : ''}${wanted ? ' is-wanted' : ''}`, tabindex: 0, dataset: { id: c.id } });
  el.setAttribute('aria-label', `${c.id} ${label(c, ctx.state.lang)}`);
  const refresh = () => { el.replaceWith(tcgCard(c, ctx)); ctx.refreshDetail?.(c.id); };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
  el.append(
    cardPicture(c, ctx),
    h('span', { class: 'meta' }, h('span', { text: c.id }), h('span', { text: raritySymbol(c.rarity) })),
    h('span', { class: 'name', text: label(c, ctx.state.lang) }),
    h('div', { class: 'card-actions' },
      h('div', { class: 'counter' },
        h('button', { type: 'button', title: t('card.remove'), text: '−', onclick: stop(() => { ctx.save(removeCopy(ctx.state.collection, c.id)); refresh(); }) }),
        h('span', { class: 'n', text: String(n) }),
        h('button', { type: 'button', title: t('card.add'), text: '+', onclick: stop(() => { ctx.save(addCopy(ctx.state.collection, c.id)); refresh(); }) })),
      h('button', {
        type: 'button', class: `want${wanted ? ' on' : ''}`, 'aria-pressed': String(wanted), title: t('card.want'), text: '★',
        onclick: stop(() => { ctx.save(setWanted(ctx.state.collection, c.id, !ctx.state.collection.wanted[c.id])); refresh(); }),
      })),
  );
  el.addEventListener('click', () => ctx.openDetail(c.id));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) ctx.openDetail(c.id); });
  return el;
}
