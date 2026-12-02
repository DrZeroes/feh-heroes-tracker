// fgo/js/ui/detail.mjs - fiche détail d'un servant : infos catalogue + édition complète.
import { h, portrait, selectEl, fieldInput, quickFill, boundsOf, stars, formatDate } from './dom.mjs';
import {
  FATEGC_FIELDS, addServant, removeServant, setServantField, setGoal,
  setWanted, setWantedPriority, setWantedNote, setFields, SKILL_FIELDS, APPEND_FIELDS, maxLevel } from '../collection.mjs';
import { costumeOptions, naRelease, traitLabel } from '../catalog-view.mjs';
import { servantCard } from './cards.mjs';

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
    // Le catalogue garde sa pagination et son défilement : on ne remplace que la carte touchée.
    const s = ctx.state.byId.get(id);
    for (const el of document.getElementById('view').querySelectorAll(`.card[data-id="${id}"]`)) {
      if (s) el.replaceWith(servantCard(s, ctx)); else el.remove();
    }
    return;
  }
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
  const save = (next) => { dirty = true; ctx.save(next); };
  const redraw = (next) => { save(next); draw(ctx); };
  // Le servant a pu être retiré ailleurs (carte, import) pendant que la fiche est ouverte.
  const live = () => {
    const cur = col().servants[id];
    if (!cur) draw(ctx);
    return cur;
  };
  // Champs numériques : on enregistre sans redessiner (garde le focus) et on affiche la valeur bornée.
  const setField = (f) => (v, input) => {
    if (!live()) return;
    const next = setServantField(col(), id, f, v);
    save(next);
    if (next.servants[id]) input.value = next.servants[id][f];
  };
  const setGoalField = (f) => (v, input) => {
    const cur = live();
    if (!cur) return;
    const next = setGoal(col(), id, { ...cur.goal, [f]: v });
    save(next);
    if (next.servants[id]?.goal) input.value = next.servants[id].goal[f];
  };
  const deckLabel = (c) => (c ? t(`npCard.${c}`) : '?');

  const parts = [
    h('h2', { text: s.name }),
    h('p', { class: 'sub', text: `#${s.id}${s.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }),
    portrait(s.imageFull || s.image, s.name, s.name.slice(0, 2), 'big'),
    h('dl', { class: 'info' },
      h('dt', { text: t('detail.number') }), h('dd', { text: `#${s.id}` }),
      h('dt', { text: t('detail.svtId') }), h('dd', { text: s.svtId != null ? String(s.svtId) : '—' }),
      h('dt', { text: t('detail.class') }), h('dd', { text: `${t(`classGroup.${s.classGroup}`)} · ${stars(s.rarity)}` }),
      h('dt', { text: t('detail.attribute') }), h('dd', { text: t(`attribute.${s.attribute}`) }),
      h('dt', { text: t('detail.alignments') }), h('dd', { text: s.alignments.map((a) => t(`alignment.${a}`)).join(' · ') || '—' }),
      h('dt', { text: t('detail.np') }), h('dd', {
        text: s.npCard ? [t(`npCard.${s.npCard}`), s.npTarget ? t(`npTarget.${s.npTarget}`) : null].filter(Boolean).join(' · ') : '—',
      }),
      h('dt', { text: t('detail.deck') }), h('dd', {}, s.deck.map((c) => h('span', { class: `chip np-${c ?? 'none'}`, text: deckLabel(c).slice(0, 1) }))),
      h('dt', { text: t('detail.obtain') }), h('dd', { text: (s.obtain || []).map((o) => t(`obtain.${o}`)).join(' · ') || '—' }),
      h('dt', { text: t('detail.releaseJp') }), h('dd', { text: s.releasedJP ? formatDate(s.releasedJP, ctx.state.lang) : '—' }),
      h('dt', { text: t('detail.releaseNa') }), h('dd', { text: naText(s, ctx) }),
      h('dt', { text: t('detail.illustrator') }), h('dd', { text: s.illustrator || '—' }),
      h('dt', { text: t('detail.voice') }), h('dd', { text: s.voice || '—' }),
      h('dt', { text: t('detail.traits') }), h('dd', { class: 'traits', text: (s.traits || []).map(traitLabel).join(' · ') || '—' })),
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
    // « Tous à [N] ✓ » au bout d'une ligne : N modifiable, borné aux limites des champs (le modèle borne aussi).
    const withBulk = (row, fields, def = 10) => {
      const [min, max, step] = boundsOf(fields[0]);
      const n = h('input', { type: 'number', class: 'num-in bulk-in', min, max, step, value: def, 'aria-label': t('detail.setAll') });
      n.addEventListener('change', () => {
        const v = Math.floor(Number(n.value));
        n.value = Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
      });
      row.append(h('div', { class: 'bulk' }, h('span', { text: t('detail.setAll') }), h('div', { class: 'bulk-ctl' }, n,
        h('button', { type: 'button', class: 'lang', text: t('detail.apply'), onclick: () => { if (live()) redraw(setFields(col(), id, fields, n.value)); } }))));
      return row;
    };
    const withLevelMax = (row) => {
      const lab = row.children[1]?.querySelector('span');
      const top = maxLevel(s.rarity);
      lab?.append(' ', quickFill(t('detail.levelMax', { n: top }), top, (v) => { if (live()) redraw(setServantField(col(), id, 'level', v)); }));
      return row;
    };
    const options = costumeOptions(s);
    const validIds = new Set(options.map((o) => o.id));
    parts.push(
      withLevelMax(group(['npLevel', 'level', 'grails', 'bond'])),
      withBulk(group(['hpFou', 'atkFou']), ['hpFou', 'atkFou'], 1000),
      h('label', { class: 'field' }, h('span', { text: t('detail.date') }),
        textInput('date', own.date, (v) => { if (live()) save(setServantField(col(), id, 'date', v || null)); })),
      h('h3', { text: t('detail.skills') }),
      withBulk(group(SKILL_FIELDS), SKILL_FIELDS),
      withBulk(group(APPEND_FIELDS), APPEND_FIELDS),
      h('h3', { text: t('detail.cards') }),
      group(['card1', 'card2', 'card3', 'card4', 'card5'], (f) => `${t(`field.${f}`)} · ${deckLabel(s.deck[Number(f.slice(4)) - 1])}`),
    );
    if (options.length) {
      parts.push(h('h3', { text: t('detail.costumes') }), h('div', { class: 'costumes' }, options.map((o) => h('label', {},
        h('input', {
          type: 'checkbox', checked: own.costumes.includes(o.id),
          onchange: (e) => {
            const cur = live();
            if (!cur) return;
            const ids = new Set(cur.costumes);
            if (e.target.checked) ids.add(o.id); else ids.delete(o.id);
            save(setServantField(col(), id, 'costumes', [...ids].filter((c) => validIds.has(c))));
          },
        }),
        ` ${o.label}`))));
    }
    parts.push(h('h3', { text: t('detail.goal') }));
    if (own.goal) {
      parts.push(
        h('div', { class: 'fields' }, FATEGC_FIELDS.map((f) => fieldInput(f, own.goal[f], t(`field.${f}`), setGoalField(f)))),
        h('button', { type: 'button', class: 'lang', text: t('detail.goalClear'), onclick: () => { if (live()) redraw(setGoal(col(), id, null)); } }),
      );
    } else {
      // R4 : l'objectif part de l'état actuel du servant.
      parts.push(h('button', {
        type: 'button', class: 'lang', text: t('detail.goalSet'),
        onclick: () => {
          const cur = live();
          if (cur) redraw(setGoal(col(), id, Object.fromEntries(FATEGC_FIELDS.map((f) => [f, cur[f]]))));
        },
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
          (v) => save(setWantedPriority(col(), id, v)))),
      h('label', { class: 'field wide' }, h('span', { text: t('detail.note') }),
        textInput('text', want.note, (v) => save(setWantedNote(col(), id, v)))),
    );
  }
  body.replaceChildren(...parts);
}

function naText(s, ctx) {
  const { t, state } = ctx;
  const r = naRelease(s, state.meta.naLagDays, new Date().toISOString());
  if (r.status === 'out') return t('release.out');
  if (r.status === 'unknown') return t('release.unknown');
  const date = formatDate(r.date, state.lang, { month: 'long', year: 'numeric' });
  return r.status === 'soon' ? t('release.soon', { date }) : t('release.estimate', { date });
}
