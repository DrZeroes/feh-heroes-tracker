// fgo/js/ui/detail.mjs - fiche détail d'un servant : infos catalogue + édition complète.
import { h, portrait, selectEl, fieldInput, stars } from './dom.mjs';
import {
  FATEGC_FIELDS, addServant, removeServant, setServantField, setGoal,
  setWanted, setWantedPriority, setWantedNote,
} from '../collection.mjs';
import { costumeOptions } from '../catalog-view.mjs';

let currentId = null;

export function openDetail(id, ctx) {
  currentId = String(id);
  draw(ctx);
  document.getElementById('detail').hidden = false;
}

export function closeDetail(ctx) {
  document.getElementById('detail').hidden = true;
  currentId = null;
  ctx.rerender(); // la vue reflète les modifications faites dans la fiche
}

function textInput(type, value, onChange, attrs = {}) {
  const i = h('input', { type, value: value ?? '', ...attrs });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

function draw(ctx) {
  const { t } = ctx;
  const body = document.getElementById('detail-body');
  const s = ctx.state.byId.get(currentId);
  if (!s) { body.replaceChildren(); return; }
  const id = currentId;
  const col = () => ctx.state.collection;
  const own = col().servants[id];
  const want = col().wanted[id];
  const redraw = (next) => { ctx.save(next); draw(ctx); };
  // Champs numériques : on enregistre sans redessiner (garde le focus) et on affiche la valeur bornée.
  const setField = (f) => (v, input) => {
    const next = setServantField(col(), id, f, v);
    ctx.save(next);
    if (next.servants[id]) input.value = next.servants[id][f];
  };
  const setGoalField = (f) => (v, input) => {
    const next = setGoal(col(), id, { ...col().servants[id].goal, [f]: v });
    ctx.save(next);
    if (next.servants[id]?.goal) input.value = next.servants[id].goal[f];
  };
  const deckLabel = (c) => (c ? t(`npCard.${c}`) : '?');

  const parts = [
    h('h2', { text: s.name }),
    h('p', { class: 'sub', text: `#${s.id}${s.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }),
    portrait(s.imageFull || s.image, s.name, s.name.slice(0, 2), 'big'),
    h('dl', { class: 'info' },
      h('dt', { text: t('detail.class') }), h('dd', { text: `${t(`classGroup.${s.classGroup}`)} · ${stars(s.rarity)}` }),
      h('dt', { text: t('detail.attribute') }), h('dd', { text: t(`attribute.${s.attribute}`) }),
      h('dt', { text: t('detail.alignments') }), h('dd', { text: s.alignments.map((a) => t(`alignment.${a}`)).join(' · ') || '—' }),
      h('dt', { text: t('detail.np') }), h('dd', {
        text: s.npCard ? [t(`npCard.${s.npCard}`), s.npTarget ? t(`npTarget.${s.npTarget}`) : null].filter(Boolean).join(' · ') : '—',
      }),
      h('dt', { text: t('detail.deck') }), h('dd', {}, s.deck.map((c) => h('span', { class: `chip np-${c ?? 'none'}`, text: deckLabel(c).slice(0, 1) }))),
      h('dt', { text: t('detail.illustrator') }), h('dd', { text: s.illustrator || '—' }),
      h('dt', { text: t('detail.voice') }), h('dd', { text: s.voice || '—' })),
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: !!own,
        onchange: (e) => {
          if (!e.target.checked && !window.confirm(t('chaldea.confirmRemove', { name: s.name }))) { e.target.checked = true; return; }
          redraw(e.target.checked ? addServant(col(), id) : removeServant(col(), id));
        },
      }),
      h('span', { text: t('detail.owned') })),
  ];

  if (own) {
    const group = (fields, labelOf = (f) => t(`field.${f}`)) => h('div', { class: 'fields' },
      fields.map((f) => fieldInput(f, own[f], labelOf(f), setField(f))));
    const options = costumeOptions(s);
    const validIds = new Set(options.map((o) => o.id));
    parts.push(
      group(['npLevel', 'level', 'ascension', 'grails', 'bond', 'hpFou', 'atkFou']),
      h('label', { class: 'field' }, h('span', { text: t('detail.date') }),
        textInput('date', own.date, (v) => ctx.save(setServantField(col(), id, 'date', v || null)))),
      h('h3', { text: t('detail.skills') }),
      group(['skill1', 'skill2', 'skill3', 'append1', 'append2', 'append3', 'append4', 'append5']),
      h('h3', { text: t('detail.cards') }),
      group(['card1', 'card2', 'card3', 'card4', 'card5'], (f) => `${t(`field.${f}`)} · ${deckLabel(s.deck[Number(f.slice(4)) - 1])}`),
    );
    if (options.length) {
      parts.push(h('h3', { text: t('detail.costumes') }), h('div', { class: 'costumes' }, options.map((o) => h('label', {},
        h('input', {
          type: 'checkbox', checked: own.costumes.includes(o.id),
          onchange: (e) => {
            const ids = new Set(col().servants[id].costumes);
            if (e.target.checked) ids.add(o.id); else ids.delete(o.id);
            ctx.save(setServantField(col(), id, 'costumes', [...ids].filter((c) => validIds.has(c))));
          },
        }),
        ` ${o.label}`))));
    }
    parts.push(h('h3', { text: t('detail.goal') }));
    if (own.goal) {
      parts.push(
        h('div', { class: 'fields' }, FATEGC_FIELDS.map((f) => fieldInput(f, own.goal[f], t(`field.${f}`), setGoalField(f)))),
        h('button', { type: 'button', class: 'lang', text: t('detail.goalClear'), onclick: () => redraw(setGoal(col(), id, null)) }),
      );
    } else {
      // R4 : l'objectif part de l'état actuel du servant.
      parts.push(h('button', {
        type: 'button', class: 'lang', text: t('detail.goalSet'),
        onclick: () => redraw(setGoal(col(), id, Object.fromEntries(FATEGC_FIELDS.map((f) => [f, col().servants[id][f]])))),
      }));
    }
  }

  parts.push(
    h('h3', { text: t('detail.wishlist') }),
    h('label', { class: 'toggle' },
      h('input', { type: 'checkbox', checked: !!want, onchange: (e) => redraw(setWanted(col(), id, e.target.checked)) }),
      h('span', { text: t('card.want') })),
  );
  if (want) {
    parts.push(
      h('label', { class: 'field' }, h('span', { text: t('detail.priority') }),
        selectEl(['high', 'normal'].map((p) => ({ value: p, label: t(`priority.${p}`) })), want.priority,
          (v) => ctx.save(setWantedPriority(col(), id, v)))),
      h('label', { class: 'field wide' }, h('span', { text: t('detail.note') }),
        textInput('text', want.note, (v) => ctx.save(setWantedNote(col(), id, v)))),
    );
  }
  body.replaceChildren(...parts);
}
