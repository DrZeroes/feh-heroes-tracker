// fgo/js/ui/cards.mjs - carte servant (catalogue) et carte Craft Essence.
import { h, portrait, stars, numberInput, lbSelect } from './dom.mjs';
import { addServant, removeServant, setWanted, setCe, addCe, removeCe } from '../collection.mjs';
import { classIconUrl } from '../catalog-view.mjs';

export function servantCard(s, ctx) {
  const { t } = ctx;
  const id = String(s.id);
  const own = ctx.state.collection.servants[id];
  const wanted = !!ctx.state.collection.wanted[id];
  const cls = t(`classGroup.${s.classGroup}`);
  const el = h('article', {
    class: `card np-${s.npCard ?? 'none'}${own ? ' is-owned' : ''}${wanted ? ' is-wanted' : ''}`,
    tabindex: 0, dataset: { id },
  });
  const refresh = () => { el.replaceWith(servantCard(s, ctx)); ctx.refreshDetail?.(id); };
  const icon = classIconUrl(s.classGroup);
  el.setAttribute('aria-label', `${s.name} · ${cls} · ${stars(s.rarity)}`);
  el.append(
    h('div', { class: 'portrait-wrap' },
      portrait(s.image, s.name, cls.slice(0, 3)),
      icon ? h('img', { class: 'class-icon', src: icon, alt: cls, title: cls, loading: 'lazy' }) : null),
    h('span', { class: 'stars', text: stars(s.rarity) }),
    s.npTarget ? h('span', { class: 'np-target', text: t(`npTargetShort.${s.npTarget}`) }) : null,
    s.obtain?.length ? h('span', { class: 'obtain', text: s.obtain.map((o) => t(`obtain.${o}`)).join(' · ') }) : null,
    h('span', { class: 'name', text: s.name }),
    h('div', { class: 'badges' },
      own ? h('span', { class: 'badge', text: `NP${own.npLevel}` }) : null,
      s.naAvailable ? null : h('span', { class: 'badge badge-jp', text: t('card.jpOnly') })),
    h('div', { class: 'card-actions' },
      h('button', {
        type: 'button', class: `want${wanted ? ' on' : ''}`, 'aria-pressed': String(wanted), title: t('card.want'), text: '★',
        onclick: (e) => {
          e.stopPropagation();
          ctx.save(setWanted(ctx.state.collection, id, !ctx.state.collection.wanted[id]));
          refresh();
        },
      }),
      h('button', {
        type: 'button', class: 'own', title: own ? t('card.remove') : t('card.add'), text: own ? '✓' : '+',
        onclick: (e) => {
          e.stopPropagation();
          const owned = !!ctx.state.collection.servants[id];
          if (owned && !window.confirm(t('chaldea.confirmRemove', { name: s.name }))) return;
          ctx.save(owned ? removeServant(ctx.state.collection, id) : addServant(ctx.state.collection, id));
          refresh();
        },
      })),
  );
  el.addEventListener('click', () => ctx.openDetail(s.id));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) ctx.openDetail(s.id); });
  return el;
}

export function ceCard(c, ctx) {
  const { t } = ctx;
  const id = String(c.id);
  const own = ctx.state.collection.ces[id];
  const el = h('article', { class: `card ce${own ? ' is-owned' : ''}`, dataset: { id } });
  const refresh = () => el.replaceWith(ceCard(c, ctx));
  const actions = h('div', { class: 'card-actions' },
    h('button', {
      type: 'button', class: 'own', title: own ? t('card.remove') : t('card.add'), text: own ? '✓' : '+',
      onclick: () => {
        const c = ctx.state.collection;
        ctx.save(c.ces[id] ? removeCe(c, id) : addCe(c, id));
        refresh();
      },
    }));
  if (own) {
    actions.append(
      lbSelect(own.lb, t, (n) => { if (ctx.state.collection.ces[id]) ctx.save(setCe(ctx.state.collection, id, { lb: n })); }),
      numberInput(own.copies, { min: 1, max: 99, step: 1, label: t('ces.copies') }, (v, input) => {
        if (!ctx.state.collection.ces[id]) { refresh(); return; }
        const next = setCe(ctx.state.collection, id, { copies: v });
        ctx.save(next);
        input.value = next.ces[id].copies;
      }),
    );
  }
  const open = h('button', { type: 'button', class: 'ce-open', title: t('ceDetail.open'), onclick: () => ctx.openCeDetail(c.id) },
    portrait(c.image, c.name, `${c.rarity}★`),
    h('span', { class: 'name', text: c.name }),
    h('span', { class: 'meta', text: `#${c.id} · ${stars(c.rarity)}${c.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }));
  el.append(open, actions);
  return el;
}
