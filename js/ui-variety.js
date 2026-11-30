// How an exercise slot varies: follow the app's variety setting, always the same lift, or switch
// between close variations. One control for the plan editor and the exercise sheet.
// Markup only: the screens keep the state and handle the actions.
import { icon } from './icons.js';
import { seg } from './ui-kit.js';
import { TYPES } from './plan.js';
import { VARIETY, variationsFor } from './variety.js';

const FIRST = 4; // variations shown before "Show more"

// The slot's choice as the control shows it. Rotations the app picked itself count as Auto.
export function varietyOf(it) {
  const base = it.variants?.[0] || it.exerciseId;
  const own = !it.lock && !it.autoVar && it.variants?.length > 0;
  return { base, mode: it.lock ? 'lock' : own ? 'rotate' : 'auto', every: (own && it.rotate) || 'week', sel: own ? [...it.variants] : [base] };
}

// Writes a choice back to a plan slot.
export function setVariety(it, v) {
  Object.assign(it, { lock: undefined, rotate: undefined, variants: undefined, autoVar: undefined });
  if (v.mode === 'lock') it.lock = true;
  else if (v.mode === 'rotate') Object.assign(it, { rotate: v.every, variants: [v.base, ...v.sel.filter((x) => x !== v.base)] });
}

// act: the prefix of the actions (pev, xv). v: see varietyOf, plus more (the whole list is open).
// it: the saved slot, to say what Auto is doing now. uid goes on every button.
export function varietyField({ db, esc, helpBtn, thumb, act, v, it, uid = '' }) {
  const opts = variationsFor(db, v.base, v.sel);
  if (!opts.length) return '';
  const data = uid ? { uid } : {};
  const uidAttr = uid ? ` data-uid="${uid}"` : '';
  const autoNow = it?.autoVar && it.variants?.length > 1
    ? ` Each ${it.rotate === 'week' ? 'week' : 'block'} it switches between ${it.variants.map((x) => esc(db.exercises[x]?.name || x)).join(', ')}.` : '';
  const note = v.mode === 'lock' ? 'This exact lift every week.'
    : `Follows your variety setting (${VARIETY[db.settings.variety || 'low'].name.toLowerCase()}).${autoNow}`;
  const row = (e) => {
    const main = e.id === v.base;
    const on = main || v.sel.includes(e.id);
    return `<button class="vary-row${on ? ' on' : ''}" data-a="${act}-pick"${uidAttr} data-id="${e.id}" role="checkbox" aria-checked="${on}"${main ? ' disabled' : ''}>
      ${thumb(e)}<span class="grow"><b>${esc(e.name)}</b><span class="pick-sub">${main ? 'Main lift' : esc(TYPES[e.type] || 'Other')}</span></span>
      <span class="vary-box" aria-hidden="true">${on ? icon('check') : ''}</span></button>`;
  };
  // Picked ones always show. The rest of the list opens on request.
  const list = v.more ? opts : opts.filter((e, i) => i < FIRST || v.sel.includes(e.id));
  const hidden = opts.length - list.length;
  const n = v.sel.length;
  return `<div class="field vary"><span>Variety ${helpBtn()}</span><p class="help-text" hidden>Auto follows your variety setting. Same lift never changes. Switch moves between the variations you pick. Each one keeps its own weights and progress.</p>
    ${seg(`${act}-mode`, null, [['auto', 'Auto'], ['lock', 'Same lift'], ['rotate', 'Switch']], v.mode, { label: 'Variety', cls: 'small-seg', data })}
    ${v.mode !== 'rotate' ? `<p class="vary-note">${note}</p>` : `
    <div class="vary-sub">Switch every</div>
    ${seg(`${act}-every`, null, [['workout', 'Workout'], ['week', 'Week'], ['block', 'Block']], v.every, { label: 'Switch every', cls: 'small-seg', data })}
    <div class="vary-sub">Switch between <b>${n > 1 ? `${n} lifts` : 'Pick at least one more'}</b></div>
    <div class="vary-list">${[db.exercises[v.base], ...list].filter(Boolean).map(row).join('')}
      ${hidden > 0 ? `<button class="vary-more" data-a="${act}-more"${uidAttr}>Show ${hidden} more</button>` : ''}</div>`}
  </div>`;
}
