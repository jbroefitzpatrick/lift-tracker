// Saved workouts: the list, the sheet that starts one (or repeats a past workout) with recommended
// weights or that day's, and the editor. The data side is in saved.js.
import { icon } from './icons.js';
import { seg } from './ui-kit.js';
import { dayKeyOf, dayPlan, targetsFor } from './engine.js';
import { mondayOf, parseDate, todayStr } from './store.js';
import { activeGym, roundToGym } from './gym.js';
import { METRICS } from './bank.js';
import { METRIC_FIELDS, fmtTarget } from './conditioning.js';
import { addItem, hasLogged, moveItem, newItem, removeItem, sessionToItems, setCount, startItems, swapItem } from './saved.js';

export const shortDate = (date) => parseDate(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function createSaved(A) {
  const find = (id) => (A.db.savedWorkouts || []).find((x) => x.id === id);
  const real = (w) => w.items.filter((i) => A.db.exercises[i.exerciseId]);
  const isCond = (it, ex) => (it.metric && it.metric !== 'reps') || ex.category === 'conditioning';
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  function openList() {
    const list = [...(A.db.savedWorkouts || [])].sort((a, b) => (b.used || b.created) - (a.used || a.created));
    A.openSheet(`<h2>Saved workouts</h2>
      ${list.length ? `<div class="list-group">${list.map((w) => `<button class="list-row" data-a="saved-use" data-id="${w.id}"><span class="grow"><b>${A.esc(w.name)}</b><span class="pick-sub">${count(real(w).length, 'exercise')}: ${A.esc(real(w).slice(0, 3).map((i) => A.db.exercises[i.exerciseId].name).join(', '))}</span></span>${icon('right', 'chev')}</button>`).join('')}</div>` : '<p class="muted small">None yet. Open a past workout and choose Save to my workouts.</p>'}`);
  }

  // ---------- Start one ----------
  // start: { w, saved, mode }. w is the saved workout, or a past session shaped like one.
  let start = null;

  function setsLine(it, ex) {
    const isDeload = A.isDeloadFor(dayKeyOf(todayStr()));
    const cond = isCond(it, ex);
    if (start.mode === 'day' && it.logged?.length) {
      if (cond) { const m = it.metric || ex.metric || 'reps'; return it.logged.map((x) => fmtTarget(m, x[METRIC_FIELDS[m][0][0]])).join(', '); }
      const runs = [];
      for (const x of it.logged) { const l = runs[runs.length - 1]; if (l && l.w === x.weight) l.r.push(x.reps); else runs.push({ w: x.weight, r: [x.reps] }); }
      return runs.map((r) => `${ex.noLoad ? '' : `${A.fmtW(r.w, ex)} for `}${r.r.join(', ')} reps`).join(', then ');
    }
    if (cond) return `${count(it.sets, 'round')}${it.target ? ` of ${fmtTarget(it.metric || ex.metric || 'reps', it.target)}` : ''}`;
    const { logged, ...plain } = it;
    const t = targetsFor(A.db, { ...plain, ex }, isDeload);
    const gym = activeGym(A.db);
    const reps = t.setReps ? [...new Set(t.setReps)].join(', ') : it.repMin === it.repMax ? it.repMin : `${it.repMin} to ${it.repMax}`;
    const ws = [...new Set((t.setWeights || [t.weight]).map((x) => (x == null ? null : roundToGym(ex, x, gym))))];
    const base = `${count(t.sets, 'set')} of ${reps}`;
    if (ex.noLoad) return base;
    return ws[0] == null ? `${base}. Pick a weight to start` : `${base} at ${ws.map((x) => A.fmtW(x, ex)).join(', ')}`;
  }

  function openStart() {
    const { w, saved, mode } = start;
    const can = hasLogged(w);
    const deload = A.isDeloadFor(dayKeyOf(todayStr()));
    const note = !can ? 'Saved before that day\'s weights were kept, so it uses your current targets.'
      : mode === 'day' ? `What you logged that day.${w.items.some((i) => !i.logged?.length) ? ' Lifts added since use your current targets.' : ''} Lighter weights won't lower your targets.${deload ? ' Today is a deload, so recommended weights are lighter.' : ''}`
        : `Your current target for each lift${deload ? ', lighter for today\'s deload' : ''}.`;
    A.openSheet(`<h2>${A.esc(w.name)}</h2>
      ${can ? `<div class="field sw-field"><span>Weights</span>${seg('start-mode', null, [['rec', 'Recommended'], ['day', w.date ? `From ${shortDate(w.date)}` : 'From that day']], mode, { label: 'Weights', cls: 'small-seg' })}</div>` : ''}
      <p class="muted small">${note}</p>
      <div class="vary-list sw-list">${real(w).map((i) => { const ex = A.db.exercises[i.exerciseId]; return `<div class="vary-row">${A.pickThumb(ex)}<span class="grow"><b>${A.esc(ex.name)}</b><span class="pick-sub">${A.esc(setsLine(i, ex))}</span></span></div>`; }).join('')}</div>
      <button class="btn primary block big" data-a="start-go">Make it today's workout</button>
      ${saved ? `<div class="list-group">
        <button class="list-row" data-a="saved-edit" data-id="${w.id}"><span class="grow">Edit workout</span>${icon('right', 'chev')}</button>
        <button class="list-row danger-row" data-a="saved-del" data-id="${w.id}"><span class="grow">Delete</span></button></div>` : ''}`);
  }

  async function go() {
    const { w, saved, mode } = start;
    const today = dayKeyOf(todayStr());
    if (A.db.activeSession) return A.toast('Finish or discard the current workout first.');
    if (!real(w).length) return A.toast('This workout has no exercises.');
    const planned = dayPlan(A.db, today)?.items?.some((i) => A.db.exercises[i.exerciseId]?.category !== 'conditioning');
    if (planned && !(await A.ask(`Replace today's workout with ${w.name}? This week only.`, 'Replace'))) return;
    const items = startItems(A.db, w, hasLogged(w) ? mode : 'rec', `${today}-${saved ? 's' : 'r'}`);
    const wk = mondayOf(todayStr());
    if (A.db.week?.start !== wk) A.db.week = { start: wk, avail: {}, days: {} };
    A.db.week.days[today] = { name: w.name, mode: 'lift', from: [], base: items.map((x) => ({ ...x })), items };
    if (saved) w.used = Date.now();
    A.persist(); A.closeSheet();
    Object.assign(A.ui, { summaryFresh: false, tab: 'today', day: today });
    window.scrollTo(0, 0); A.render(); A.toast(`${w.name} is today.`);
  }

  // ---------- Edit ----------
  let edit = null; // { id, i }: the saved workout, and the exercise open in it

  function openEdit(id = edit.id) {
    const w = find(id);
    if (!w) return;
    edit = { id };
    const linked = (it) => w.items.filter((x) => parseInt(x.group, 10) === parseInt(it.group, 10)).length > 1;
    A.openSheet(`<h2>Edit workout</h2>
      <div class="field"><span>Name</span><input id="sw-name" type="text" maxlength="40" value="${A.esc(w.name)}" data-a="sw-name" data-id="${w.id}"></div>
      <div class="vary-list">${w.items.map((it, i) => { const ex = A.db.exercises[it.exerciseId]; return ex ? `<button class="vary-row" data-a="sw-item" data-i="${i}">${A.pickThumb(ex)}<span class="grow"><b>${A.esc(ex.name)}</b><span class="pick-sub">${isCond(it, ex) ? `${count(it.sets, 'round')}${it.target ? ` of ${fmtTarget(it.metric || ex.metric || 'reps', it.target)}` : ''}` : `${count(it.sets, 'set')} of ${it.repMin} to ${it.repMax}`}${linked(it) ? ', superset' : ''}</span></span>${icon('right', 'chev')}</button>` : ''; }).join('')}
        <button class="vary-more" data-a="sw-add">Add exercise</button></div>
      <button class="btn primary block big" data-a="saved-use" data-id="${w.id}">Done</button>`);
  }

  const counter = (label, k, v, min, sub = '') => `<div class="row between sw-count"><span>${label}</span><div class="row"><button class="step" data-a="sw-step" data-k="${k}" data-v="-1" aria-label="Less: ${label}" ${v <= min ? 'disabled' : ''}>${icon('minus')}</button><b class="tnum">${v}${sub}</b><button class="step" data-a="sw-step" data-k="${k}" data-v="1" aria-label="More: ${label}">${icon('plus')}</button></div></div>`;

  function openItem() {
    const w = find(edit?.id);
    const it = w?.items[edit.i];
    const ex = it && A.db.exercises[it.exerciseId];
    if (!ex) return;
    const cond = isCond(it, ex);
    const row = (a, t, extra = '', cls = '') => `<button class="list-row ${cls}" data-a="${a}" ${extra}><span class="grow">${t}</span></button>`;
    A.openSheet(`<h2>${A.esc(ex.name)}</h2>
      ${counter(cond ? 'Rounds' : 'Sets', 'sets', it.sets, 1)}
      ${cond ? (it.target ? counter(`Target, ${(METRICS[it.metric || ex.metric || 'reps'] || 'reps').toLowerCase()}`, 'target', it.target, 1) : '') : `${counter('Fewest reps', 'repMin', it.repMin, 1)}${counter('Most reps', 'repMax', it.repMax, 1)}`}
      ${counter('Rest', 'restSec', it.restSec, 0, ' sec')}
      <div class="list-group">
        ${row('sw-swap', 'Swap exercise')}
        ${row('sw-move', 'Move up', `data-v="-1" ${edit.i === 0 ? 'disabled' : ''}`)}
        ${row('sw-move', 'Move down', `data-v="1" ${edit.i === w.items.length - 1 ? 'disabled' : ''}`)}
        ${row('sw-del', 'Remove', '', 'danger-row')}
      </div>
      <button class="btn primary block big" data-a="saved-edit" data-id="${w.id}">Done</button>`);
  }

  const change = (fn) => { const w = find(edit?.id); if (!w) return; fn(w); A.persist(); };

  const actions = {
    'saved-open': () => openList(),
    'saved-use': (d) => { const w = find(d.id); if (w) { start = { w, saved: true, mode: 'rec' }; openStart(); } },
    'start-mode': (d) => { start.mode = d.v; openStart(); },
    'start-go': () => go(),
    // Do a past workout again today (this week only; the plan stays as it is).
    'repeat-session': (d) => {
      const s = A.db.sessions.find((x) => x.id === d.id);
      if (!s) return;
      const items = sessionToItems(A.db, s, 'r');
      if (!items.length) return A.toast('Nothing to repeat in that workout.');
      start = { w: { name: A.sessionName(s), date: s.date, items }, saved: false, mode: 'rec' };
      openStart();
    },
    // Any past workout kept by name, to start again on any day.
    'save-session-saved': (d) => {
      const s = A.db.sessions.find((x) => x.id === d.id);
      if (!s) return;
      const items = sessionToItems(A.db, s, 'sv-');
      if (!items.length) return A.toast('Nothing to save in that workout.');
      const base = A.sessionName(s) === 'Workout' ? `Workout, ${shortDate(s.date)}` : A.sessionName(s);
      const names = new Set((A.db.savedWorkouts || []).map((w) => w.name));
      let name = base; for (let n = 2; names.has(name); n++) name = `${base} ${n}`;
      (A.db.savedWorkouts ||= []).push({ id: `sw${Date.now().toString(36)}`, name, date: s.date, items, created: Date.now() });
      A.persist(); A.closeSheet(); A.toast(`Saved as ${name}.`);
    },
    'saved-del': async (d) => {
      const w = find(d.id);
      if (!w || !(await A.ask(`Delete ${w.name} from your saved workouts?`, 'Delete', true))) return;
      A.db.savedWorkouts = A.db.savedWorkouts.filter((x) => x.id !== d.id); A.persist(); openList();
    },
    'saved-edit': (d) => openEdit(d.id),
    'sw-item': (d) => { edit.i = +d.i; openItem(); },
    'sw-step': (d) => {
      change((w) => {
        const it = w.items[edit.i];
        const by = +d.v;
        if (d.k === 'sets') setCount(it, it.sets + by);
        else if (d.k === 'restSec') it.restSec = Math.max(0, it.restSec + 15 * by);
        else if (d.k === 'target') { const size = it.metric === 'distance' ? 50 : it.metric === 'time' ? 5 : 1; it.target = Math.max(1, it.target + size * by); }
        else it[d.k] = Math.max(1, it[d.k] + by);
        if (d.k === 'repMin') it.repMax = Math.max(it.repMax, it.repMin);
        if (d.k === 'repMax') it.repMin = Math.min(it.repMin, it.repMax);
      });
      openItem();
    },
    'sw-move': (d) => { change((w) => { edit.i = moveItem(w, edit.i, +d.v); }); openEdit(); },
    'sw-del': () => {
      if (find(edit?.id)?.items.length < 2) return A.toast('A workout needs an exercise. You can delete the whole workout instead.');
      change((w) => removeItem(w, edit.i)); openEdit();
    },
    'sw-swap': () => { const it = find(edit?.id)?.items[edit.i]; if (it) A.openPicker({ mode: 'saved-swap', currentId: it.exerciseId }); },
    'sw-add': () => A.openPicker({ mode: 'saved-add' }),
  };

  return {
    actions,
    rename: (id, name) => { const w = find(id); if (w && name.trim()) { w.name = name.trim().slice(0, 40); A.persist(); } },
    // From the exercise picker.
    add: (ids) => { change((w) => ids.forEach((id, n) => { const it = newItem(A.db, id); it.uid += n; addItem(w, it); })); openEdit(); },
    swap: (exId) => { change((w) => swapItem(A.db, w, edit.i, exId)); openItem(); },
  };
}
