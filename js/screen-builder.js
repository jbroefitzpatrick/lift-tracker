// Plan builder: a few broad questions, each one tailoring the plan a bit more, with every finer
// option one tap away under Customize (and shown up front for lifters with 3+ years).
// Steps: experience, main goal, sport (only when picked), the week (with regular activities and
// Build my own week), time and equipment, then the plan. A plate loads onto the bar per answer.
// App state and the helpers this needs come from A: live getters, so db stays shared with app.js.
import { DAY_KEYS, DAY_NAMES, PROGRESSIONS, e1rm, recommendScheme, roundTo } from './engine.js';
import { GOALS, LIMITS, VOLUME_MUSCLES, WEIGHT_GOALS, DAY_FOCUS, defaultProfile, fmtSec, focusOfKey, generatePlan, goalWeights, MOVEMENTS, dayMovements, movementVersions, movementOf, equipGroup, prescription, splitOptions, suggestDays, suggestedWeightGoal, volumeTarget, weekTemplates } from './builder.js';
import { activeGym, applyPreset } from './gym.js';
import { REFS, refNum } from './science.js';
import { fromDisp, toDisp, wUnit } from './units.js';
import { safetySnapshot, stashPlan, weekOrder } from './store.js';
import { GROUPS } from './groups.js';
import { GOALS as MGOALS, applyGoals } from './goals.js';
import { VARIETY, applyVariety } from './variety.js';
import { CORE_PLACEMENTS, applyCore } from './core.js';
import { icon } from './icons.js';
import { MUSCLES } from './bank.js';
import { countManual, keepManual } from './ui-plantools.js';
import { blockInfo } from './blocks.js';
import { ACT_KINDS, EFFORTS, actName, actsOn, cardioSessions, coreSessions, newActivity, regulars } from './activities.js';
import { seg, chips } from './ui-kit.js';
import { SEASONS, SPORTS, sportOf, sportSummary, suggestedSportDays } from './sport.js';

// The main goal sets the slider mix; Customize fine-tunes it.
export const MAIN_GOALS = {
  strength: { label: 'Get stronger', short: 'strength', goals: { strength: 5, hypertrophy: 3, physique: 0, stamina: 0, endurance: 1, fatLoss: 0 } },
  muscle: { label: 'Build muscle', short: 'muscle', goals: { strength: 2, hypertrophy: 5, physique: 2, stamina: 0, endurance: 1, fatLoss: 0 } },
  fat: { label: 'Lose fat', short: 'fat loss', goals: { strength: 2, hypertrophy: 3, physique: 1, stamina: 1, endurance: 2, fatLoss: 5 }, weightGoal: 'lose' },
  endurance: { label: 'Endurance', short: 'endurance', goals: { strength: 2, hypertrophy: 0, physique: 0, stamina: 1, endurance: 5, fatLoss: 1 } },
  general: { label: 'General fitness', short: 'general fitness', goals: { strength: 3, hypertrophy: 3, physique: 0, stamina: 2, endurance: 3, fatLoss: 1 } },
  move: { label: 'Move better', short: 'moving better', goals: { strength: 2, hypertrophy: 1, physique: 0, stamina: 3, endurance: 2, fatLoss: 1 }, routines: ['warm', 'cool'] },
  sport: { label: 'Train for a sport', short: 'sport' },
};
const EXP_OPTS = {
  beginner: { label: 'New to it', sub: 'We pick the plan and the weights', short: 'New to lifting', r: 11, w: 5 },
  intermediate: { label: '1 to 3 years', sub: 'We suggest, you adjust', short: '1 to 3 years', r: 15, w: 7 },
  advanced: { label: '3+ years', sub: 'Every option, up front', short: '3+ years', r: 18, w: 7 },
};
// Where you train: each tile is a gym preset (PRESETS in gym.js), applied to the gym on save.
export const WHERE = {
  gym: { label: 'Gym', preset: 'full' },
  home: { label: 'Home', preset: 'home' },
  none: { label: 'No gear', preset: 'none' },
};
const PANELS = { focus: 'Customize goals', week: 'Build my own week', details: 'More options' };
const STEP_PANEL = { focus: 'focus', week: 'week', details: 'details' };
const FULL_DAY = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const BUILD_LABELS = { lean: 'Lean', average: 'Average', higher: 'Higher body fat' };

export function createBuilderScreens(A) {
  const stepsOf = (p) => ['exp', 'focus', ...(p.mainGoal === 'sport' ? ['sport'] : []), 'week', 'details', 'lifts', 'review'];
  const stepKey = () => { const s = stepsOf(A.ui.b.draft); return s[Math.min(A.ui.b.step, s.length - 1)]; };
  const lastStep = () => stepsOf(A.ui.b.draft).length - 1;
  const goTo = (key) => { A.ui.b.panel = null; A.ui.b.step = Math.max(0, stepsOf(A.ui.b.draft).indexOf(key)); window.scrollTo(0, 0); A.render(); };

  // Weekdays the builder will place lifting on.
  const liftDayKeys = (p) => weekTemplates(p).map((w) => w.day);

  function builderFocus(p, out) {
    const ids = [];
    for (const d of Object.values(out?.plan || {})) {
      for (const it of d.items) if (/Focus lift|Second focus lift/.test(it.note || '') && !ids.includes(it.exerciseId)) ids.push(it.exerciseId);
    }
    return ids;
  }

  // A best guess at the main goal for an existing profile, from its slider mix.
  function guessGoal(p) {
    if (p.mainGoal) return p.mainGoal;
    const same = Object.entries(MAIN_GOALS).find(([, g]) => g.goals && Object.keys(GOALS).every((k) => (+p.goals?.[k] || 0) === g.goals[k]));
    return same ? same[0] : null;
  }

  function openBuilder() {
    const base = defaultProfile(A.db);
    const draft = A.db.profile ? { ...base, ...JSON.parse(JSON.stringify(A.db.profile)) } : { ...base, age: A.db.about?.age || '', sex: A.db.about?.sex || '', heightIn: '', weightLb: A.latestBodyweight() || '', experience: A.db.about?.exp || 'intermediate' };
    delete draft.rx;
    draft.mainGoal = guessGoal(draft);
    draft.mixEdited = !!A.db.profile && !draft.mainGoal;
    draft.where = null;
    draft.regulars = JSON.parse(JSON.stringify(regulars(A.db)));
    A.ui.b = { step: 0, draft, panel: null, open: null, liftEdited: !!A.db.profile, cardioEdited: !!A.db.profile, splitEdited: !!A.db.profile };
    A.ui.tab = 'builder';
    window.scrollTo(0, 0);
    A.render();
  }

  function refLinks(ids) {
    return ids.map((id) => `<a class="ref" href="#ref-${id}" data-a="b-ref" data-id="${id}">${refNum(id)}</a>`).join('');
  }

  function builderState() {
    const p = A.ui.b.draft;
    const own = !!(p.customWeek && Object.keys(p.customWeek).length);
    const sp = sportOf(p);
    const rx = prescription(p);
    const sug = suggestDays(p, rx);
    if (sp) sug.lift = suggestedSportDays(sp, p.experience);
    // Classes, practice and runs already cover some of the week's cardio.
    const acts = (p.regulars || []).filter((a) => a.days?.length);
    sug.cardio = Math.max(0, sug.cardio - cardioSessions(acts));
    if (own) p.liftDays = Object.keys(p.customWeek).length;
    else if (!A.ui.b.liftEdited || !p.liftDays) p.liftDays = sug.lift;
    if (!A.ui.b.cardioEdited || p.cardioDays == null) p.cardioDays = sug.cardio;
    const opts = splitOptions(p.liftDays);
    if (!own && (!A.ui.b.splitEdited || !opts.some((o) => o.id === p.split))) p.split = (opts.find((o) => o.recommended) || opts[0])?.id || p.split;
    if (!A.ui.b.coreEdited && coreSessions(acts) >= 2 && !p.corePlacement) p.corePlacement = 'warmup'; // Pilates or yoga twice a week covers most core work
    return { p, rx, sug, opts, own };
  }

  function progressionList(cur, rec, action) {
    return `<div class="choice-list" role="radiogroup" aria-label="Progression">${Object.entries(PROGRESSIONS).map(([k, v]) => `<button class="choice ${cur === k ? 'on' : ''}" data-a="${action}" data-v="${k}" data-k="progression" role="radio" aria-checked="${cur === k}">
      <span class="grow"><b>${v.name}${rec === k ? ' <span class="tag">Suggested</span>' : ''}</b><span class="pick-sub">${v.short}. ${v.fit}</span></span><span class="radio-dot" aria-hidden="true"></span></button>`).join('')}</div>
      <p class="muted small">${PROGRESSIONS[cur].desc} ${A.refChips(PROGRESSIONS[cur].refs)}</p>`;
  }

  const helpBtn = () => '<button class="help-btn" data-a="help" aria-expanded="false" aria-label="What is this?">?</button>';

  const bChips = (key, options, current, multi = false) => chips('b-set', key, options, current, { multi });

  // ---------- The bar: a plate per answer ----------

  function barbell(done, full) {
    const L = [64, 55, 46, 37, 28];
    const R = [287, 296, 305, 314, 323];
    const n = Math.min(5, done);
    const plate = (x, i) => `<rect x="${x}" y="3" width="7" height="30" rx="2" class="${full || i === n - 1 ? 'pl-new' : 'pl-old'}"/>`;
    return `<svg class="bld-bar" viewBox="0 0 358 36" role="img" aria-label="${full ? 'All steps done' : `${done} of ${done + 1} steps done`}">
      <rect x="14" y="14" width="62" height="8" rx="2" class="pl-sleeve"/><rect x="282" y="14" width="62" height="8" rx="2" class="pl-sleeve"/>
      <rect x="76" y="16" width="206" height="4" class="pl-shaft"/>
      ${L.slice(0, n).map(plate).join('')}${R.slice(0, n).map(plate).join('')}
      <rect x="72" y="10" width="4" height="16" rx="1" class="pl-collar"/><rect x="282" y="10" width="4" height="16" rx="1" class="pl-collar"/></svg>`;
  }

  // The plan so far, one short line that grows with each answer.
  function soFar(p, key) {
    const steps = stepsOf(p);
    const i = steps.indexOf(key);
    if (key === 'exp') return 'Each answer loads a plate';
    if (key === 'review') return 'Loaded and ready';
    const parts = [];
    const sp = sportOf(p);
    const past = (k) => steps.indexOf(k) >= 0 && steps.indexOf(k) < i;
    if (past('focus')) parts.push(sp ? `${SPORTS[sp.cat].name.toLowerCase()} sport` : p.mainGoal ? MAIN_GOALS[p.mainGoal].short : 'your own mix');
    else parts.push(EXP_OPTS[p.experience]?.short || '');
    if (past('sport') && sp) parts.push((SEASONS[sp.season] || SEASONS.off).line);
    if (past('week')) parts.push(`${p.liftDays} lift${p.liftDays === 1 ? '' : 's'} a week`);
    const s = parts.filter(Boolean).join(', ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function describe(p) {
    const sp = sportOf(p);
    const n = `${p.liftDays} lift${p.liftDays === 1 ? '' : 's'} a week`;
    if (sp) return `${SPORTS[sp.cat].name} sport, ${(SEASONS[sp.season] || SEASONS.off).line}, ${n}`;
    return `${p.mainGoal ? MAIN_GOALS[p.mainGoal].label : 'Your own mix'}, ${n}`;
  }

  // ---------- Steps ----------

  function expStep(p) {
    return `<h1 class="bld-h1">How long have you been training?</h1><p class="bld-sub">We'll ask less if you're new.</p>
      <div class="bld-list">${Object.entries(EXP_OPTS).map(([k, v]) => `<button class="bld-opt ${p.experience === k ? 'on' : ''}" data-a="b-set" data-k="experience" data-v="${k}" aria-pressed="${p.experience === k}">
        <svg class="bld-plate" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="${v.r}" fill="none" stroke-width="${v.w}"/><circle cx="22" cy="22" r="3"/></svg>
        <span class="grow"><b>${v.label}</b><span class="bld-opt-sub">${v.sub}</span></span></button>`).join('')}</div>`;
  }

  function mixBar(p) {
    const w = Object.entries(goalWeights(p)).filter(([, v]) => v > 0.04).sort((a, b) => b[1] - a[1]);
    const names = w.slice(0, 3).map(([g]) => GOALS[g].label.toLowerCase());
    const line = names.length === 1 ? `All ${names[0]}` : `Mostly ${names[0]}, then ${names.slice(1).join(' and ')}`;
    return `<div class="bld-mix"><span class="muted small">${p.mixEdited ? 'Your own mix' : 'Your mix'}</span>
      <div class="bld-mixbar" aria-hidden="true">${w.map(([, v], i) => `<i class="mx${Math.min(i, 3)}" style="flex:${Math.round(v * 100)}"></i>`).join('')}</div>
      <span class="small">${line}</span></div>`;
  }

  function focusStep(p) {
    return `<h1 class="bld-h1">What's the main goal?</h1>
      <div class="bld-grid">${Object.entries(MAIN_GOALS).map(([k, v]) => `<button class="bld-tile ${p.mainGoal === k && !(k !== 'sport' && p.mixEdited) ? 'on' : ''} ${k === 'sport' ? 'wide' : ''}" data-a="b-goal" data-v="${k}" aria-pressed="${p.mainGoal === k}">${v.label}</button>`).join('')}</div>
      ${p.mainGoal && p.mainGoal !== 'sport' || p.mixEdited ? mixBar(p) : ''}`;
  }

  function focusPanel(p) {
    const wg = p.weightGoal || '';
    return `<p class="bld-sub">Set how much each one matters.</p>
      <div class="bld-sliders">${Object.entries(GOALS).map(([g, v]) => `<label class="bld-slider"><span class="row between"><b>${v.label}</b><span class="goal-val" id="gv-${g}">${p.goals[g]}</span></span>
        <input type="range" min="0" max="5" step="1" value="${p.goals[g]}" data-bgoal="${g}" aria-label="${v.label}"></label>`).join('')}</div>
      <h3 class="bld-h3">Body weight</h3>
      ${seg('b-set', 'weightGoal', { '': `Suggested`, gain: 'Gain', maintain: 'Maintain', lose: 'Lose' }, wg, { label: 'Body weight goal' })}
      <p class="muted small">${wg ? '' : `Suggested: ${WEIGHT_GOALS[suggestedWeightGoal(p)].toLowerCase()}. `}The Body tab tracks this.</p>
      <details class="pain-list"><summary>Different goals for different muscles</summary>
        <p class="muted small">For example size for arms and strength for legs.</p>
        ${GROUPS.filter((g) => g.id !== 'core' && g.id !== 'lower-back' && g.id !== 'forearms').map((g) => `<div class="mgoal-row"><span>${g.name}</span><select data-a="b-mgoal" data-g="${g.id}" aria-label="Goal for ${g.name}">${[['', 'Plan default'], ...Object.entries(MGOALS).map(([k, v]) => [k, v.name])].map(([k, l]) => `<option value="${k}" ${(p.muscleGoals?.[g.id] || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('')}
      </details>`;
  }

  function sportStep(p) {
    const sp = p.sport || {};
    const sum = SPORTS[sp.cat] ? sportSummary({ season: 'off', ...sp }, p.experience) : null;
    return `<h1 class="bld-h1">What kind of sport?</h1>
      <div class="bld-grid">${Object.entries(SPORTS).map(([k, v]) => `<button class="bld-tile tall ${sp.cat === k ? 'on' : ''}" data-a="b-sport" data-k="cat" data-v="${k}" aria-pressed="${sp.cat === k}"><b>${v.name}</b><span class="bld-opt-sub">${v.eg}</span></button>`).join('')}</div>
      <h3 class="bld-h3">Season</h3>
      ${seg('b-sport', 'season', Object.fromEntries(Object.entries(SEASONS).map(([k, v]) => [k, v.name])), sp.season || 'off', { label: 'Season' })}
      ${sp.season === 'in' ? `<label class="bld-field row between"><span>Season ends</span><input type="date" data-b="seasonEnd" value="${A.esc(sp.end || '')}" aria-label="Season ends"></label>` : ''}
      ${sum ? `<div class="bld-note"><b>${sum.head}</b><span>${sum.body}</span></div>` : ''}`;
  }

  // Which activity, lift or rest each weekday has.
  function weekDays(p) {
    const lifts = Object.fromEntries(weekTemplates(p).map((w) => [w.day, w.key]));
    const acts = (p.regulars || []).filter((a) => a.days?.length);
    return weekOrder().map((day) => ({ day, key: lifts[day] || null, acts: actsOn(acts, day) }));
  }

  function weekStep(p, own) {
    const acts = p.regulars || [];
    const days = weekDays(p);
    const comp = acts.filter((a) => a.kind === 'competition' && a.days?.length);
    const why = comp.length ? `Nothing heavy the 2 days before ${comp[0].days.map((d) => FULL_DAY[d]).join(' or ')}.` : acts.some((a) => a.days?.length) ? 'Lifts go on your lighter days where they fit.' : '';
    return `<h1 class="bld-h1">Your week</h1>
      ${own ? `<div class="bld-row card-like"><span class="grow"><b>Your own week</b><span class="bld-opt-sub">${p.liftDays} lifting day${p.liftDays === 1 ? '' : 's'}</span></span><button class="mini" data-a="b-own-clear">Use suggested</button></div>`
        : `<div class="bld-row card-like"><b class="grow">Lifting days</b>
        <button class="bld-step" data-a="b-days" data-k="liftDays" data-v="${p.liftDays - 1}" aria-label="Fewer days" ${p.liftDays <= 2 ? 'disabled' : ''}>${icon('minus')}</button>
        <span class="bld-count" aria-live="polite">${p.liftDays}</span>
        <button class="bld-step" data-a="b-days" data-k="liftDays" data-v="${p.liftDays + 1}" aria-label="More days" ${p.liftDays >= 6 ? 'disabled' : ''}>${icon('plus')}</button></div>`}
      <h3 class="bld-h3">Also in your week</h3>
      <div class="bld-acts">
        ${acts.map((a) => `<button class="bld-act" data-a="b-act" data-id="${a.id}"><span class="grow"><b>${A.esc(actName(a))}</b><span class="bld-opt-sub">${a.days?.length ? a.days.map((d) => DAY_NAMES[d]).join(', ') : 'No days yet'}</span></span><span class="muted small">${EFFORTS[a.effort] || ''}</span></button>`).join('')}
        <button class="bld-act add" data-a="b-act-add">${icon('plus')}<span>Add a class, run or sport</span></button>
      </div>
      <div class="bld-strip" role="group" aria-label="Lifting days">${days.map((d) => `<div class="bld-day">
          <span class="bld-dk" aria-hidden="true">${DAY_NAMES[d.day].charAt(0)}</span>
          <i class="bld-cell act ${d.acts.length ? 'on' : ''}" title="${A.esc(d.acts.map(actName).join(', '))}"></i>
          <button class="bld-cell lift ${d.key ? 'on' : ''}" data-a="b-weekday" data-v="${d.day}" aria-pressed="${!!d.key}" aria-label="Lift on ${FULL_DAY[d.day]}${d.acts.length ? ` (${A.esc(d.acts.map(actName).join(', '))})` : ''}"></button>
        </div>`).join('')}</div>
      <div class="bld-legend"><span><i class="bld-cell act on"></i>Your activities</span><span><i class="bld-cell lift on"></i>Lifts</span></div>
      ${why ? `<p class="bld-why">${why}</p>` : ''}`;
  }

  function weekPanel(p, opts, own) {
    const days = weekDays(p);
    const open = A.ui.b.open;
    const focusName = (d) => (d.key ? (own ? DAY_FOCUS[p.customWeek[d.day]]?.name : splitDayName(d.key)) : d.acts.length ? d.acts.map(actName).join(', ') : 'Rest');
    return `<p class="bld-sub">Pick a focus for each day. We add the exercises.</p>
      ${opts.length ? `<div class="chips wrap bld-start" role="group" aria-label="Start from a split">${opts.map((o) => `<button class="chip ${!own && p.split === o.id ? 'on' : ''}" data-a="b-split" data-v="${o.id}" aria-pressed="${!own && p.split === o.id}">${o.label}</button>`).join('')}</div>` : ''}
      <div class="bld-own">${days.map((d) => {
        const cur = d.key ? (own ? p.customWeek[d.day] : focusOfKey(d.key)) : 'rest';
        return `<div class="bld-ownday ${open === d.day ? 'open' : ''} ${d.key ? 'lift' : d.acts.length ? 'act' : 'rest'}">
          <button class="bld-ownrow" data-a="b-own-open" data-day="${d.day}" aria-expanded="${open === d.day}"><span class="bld-dk">${DAY_NAMES[d.day]}</span><span class="grow">${A.esc(focusName(d))}</span>${d.key && d.acts.length ? `<span class="muted small">${A.esc(d.acts.map(actName).join(', '))} too</span>` : ''}</button>
          ${open === d.day ? `<div class="bld-focusgrid">${[...Object.entries(DAY_FOCUS).map(([k, v]) => [k, v.name]), ['rest', d.acts.length ? 'No lift' : 'Rest']].map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-a="b-own" data-day="${d.day}" data-v="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>` : ''}
        </div>`;
      }).join('')}</div>
      <h3 class="bld-h3">Cardio sessions a week</h3>
      <div class="chips">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<button class="chip ${n === p.cardioDays ? 'on' : ''}" data-a="b-days" data-k="cardioDays" data-v="${n}" aria-pressed="${n === p.cardioDays}">${n}</button>`).join('')}</div>
      <p class="muted small">${A.esc(p.regulars?.some((a) => ACT_KINDS[a.kind]?.cardio && a.days?.length) ? 'Your activities count toward this.' : 'On days without lifting first.')}</p>`;
  }

  // ---------- Main lifts: one per day, a second if you want it ----------

  // Each lifting day's main lift (and second, if chosen) as the plan would build them now.
  function dayLifts(p, rx) {
    let out;
    try { out = generatePlan(A.db, p, rx, p.liftDays, p.cardioDays, p.split); } catch { return []; }
    return weekTemplates(p).map(({ day, key }) => {
      const items = out.plan[day]?.items || [];
      const find = (re) => A.db.exercises[items.find((it) => re.test(it.note || ''))?.exerciseId] || null;
      return { day, key, main: find(/^Focus lift/), second: find(/^Second focus lift/), chosen: !!p.mainLift?.[key] };
    });
  }

  function liftsStep(p, rx) {
    const note = A.ui.b.liftUndo; // the last change, said in its day's card with Undo
    const change = (r, w, what) => `<button class="mini" data-a="b-lift" data-k="${r.key}" data-day="${r.day}" data-w="${w}" aria-label="Change ${what} for ${FULL_DAY[r.day]}">Change</button>`;
    return `<h1 class="bld-h1">Main lifts</h1>
      <p class="bld-sub">Each day opens with one while you're fresh. These are our picks: change any, or add a second.</p>
      <div class="bld-lifts">${dayLifts(p, rx).map((r) => `<div class="bld-liftday">
        <div class="bld-lrow"><span class="bld-dk">${DAY_NAMES[r.day]}</span><span class="grow"><b>${A.esc(r.main?.name || 'None')}</b><span class="bld-opt-sub">${A.esc(splitDayName(r.key))}${r.chosen ? '' : ', our pick'}</span></span>${change(r, 'main', 'the main lift')}</div>
        ${r.second ? `<div class="bld-lrow second"><span class="bld-dk"></span><span class="grow"><b>${A.esc(r.second.name)}</b><span class="bld-opt-sub">Second main lift</span></span>${change(r, 'second', 'the second lift')}<button class="icon-btn subtle" data-a="b-lift-remove" data-k="${r.key}" aria-label="Remove the second lift for ${FULL_DAY[r.day]}">${icon('x')}</button></div>`
          : `<button class="bld-add2" data-a="b-lift" data-k="${r.key}" data-day="${r.day}" data-w="second">${icon('plus')}<span>Add a second lift</span></button>`}
        ${note?.k === r.key ? `<div class="bld-lnote" role="status"><span class="grow">${A.esc(note.text)}</span><button class="bld-undo" data-a="b-lift-undo">Undo</button></div>` : ''}
      </div>`).join('')}</div>
      <p class="muted small">Main lifts get extra sets and longer rest.</p>`;
  }

  // The picker: movement first (the day's own, then the rest), then the version.
  const EQ_SHORT = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', bodyweight: 'Bodyweight' };
  function liftSheet() {
    const pk = A.ui.b.pick;
    const p = A.ui.b.draft;
    const title = `${pk.w === 'main' ? 'Main lift' : 'Second lift'} for ${FULL_DAY[pk.day]}`;
    if (!pk.mv) {
      const { own, other } = dayMovements(pk.k);
      const curMv = movementOf(A.db.exercises[pk.curId]);
      const tile = (m) => `<button class="bld-mv ${m === curMv ? 'on' : ''}" data-a="b-lift-mv" data-v="${m}" aria-pressed="${m === curMv}"><b>${MOVEMENTS[m].name}</b><span>${MOVEMENTS[m].sub}</span></button>`;
      A.openSheet(`<h2>${title}</h2>
        ${pk.curName ? `<p class="bld-pk-now">Now: ${A.esc(pk.curName)}</p>` : ''}
        <div class="bld-mvgrid">${own.map(tile).join('')}</div>
        ${!other.length ? '' : pk.other ? `<h3 class="sheet-h">Other movements</h3><div class="bld-mvgrid">${other.map(tile).join('')}</div>`
          : `<div class="list-group bld-pk-more"><button class="list-row" data-a="b-lift-other"><span class="grow">Other movements<span class="pick-sub">${other.map((m) => MOVEMENTS[m].name).join(', ')}</span></span>${icon('right', 'chev')}</button></div>`}
        ${pk.w === 'main' && p.mainLift?.[pk.k] ? '<button class="btn plain block" data-a="b-lift-reset">Use our pick</button>' : ''}`);
      return;
    }
    let list = movementVersions(A.db, p, pk.mv).filter((e) => e.id !== pk.skip);
    const groups = [...new Set(list.map(equipGroup))].filter((g) => EQ_SHORT[g]);
    if (pk.eq !== 'all') list = list.filter((e) => equipGroup(e) === pk.eq);
    const shown = pk.all ? list : list.slice(0, 4);
    const sub = (e) => { const last = A.db.state[e.id]?.last; return last?.weights?.[0] ? `Last time ${A.fmtW(last.weights[0], e)} × ${last.reps[0]}` : EQ_SHORT[equipGroup(e)] || ''; };
    const row = (e, i) => `<button class="list-row" data-a="b-lift-use" data-id="${e.id}" aria-pressed="${e.id === pk.curId}"><span class="grow"><b>${A.esc(e.name)}</b>${i === 0 && pk.eq === 'all' ? ' <span class="tag pick">Our pick</span>' : ''}<span class="pick-sub">${A.esc(sub(e))}</span></span>${e.id === pk.curId ? icon('check', 'chev') : ''}</button>`;
    A.openSheet(`<h2>${title}</h2>
      <button class="bld-pk-back" data-a="b-lift-back">${icon('left')}<span>${MOVEMENTS[pk.mv].name}</span></button>
      ${groups.length > 1 ? chips('b-lift-eq', null, [['all', 'All'], ...groups.map((g) => [g, EQ_SHORT[g]])], pk.eq, { wrap: false }) : ''}
      <div class="list-group">${shown.map(row).join('') || '<p class="muted small pad">Nothing for this movement with your equipment.</p>'}
        ${!pk.all && list.length > 4 ? `<button class="list-row" data-a="b-lift-all"><span class="grow">All ${list.length}</span>${icon('right', 'chev')}</button>` : ''}</div>`);
  }

  const whereOf = (p) => { const pre = p.where || activeGym(A.db).preset; return Object.keys(WHERE).find((k) => WHERE[k].preset === pre) || null; };

  function detailsStep(p) {
    const where = whereOf(p);
    return `<h1 class="bld-h1">Time and equipment</h1>
      <h3 class="bld-h3">Time per lift</h3>
      ${seg('b-set', 'sessionMin', { 30: '30 min', 45: '45 min', 60: '60 min', 75: '75 min', 90: '90+' }, p.sessionMin >= 90 ? 90 : p.sessionMin, { label: 'Time per lift' })}
      <h3 class="bld-h3">Where you train</h3>
      <div class="bld-grid three">${Object.entries(WHERE).map(([k, v]) => `<button class="bld-tile ${where === k ? 'on' : ''}" data-a="b-where" data-v="${k}" aria-pressed="${where === k}">${v.label}</button>`).join('')}</div>
      <h3 class="bld-h3">About you</h3>
      <div class="grid2">
        <label class="field"><span>Age</span><input type="text" inputmode="numeric" data-b="age" value="${A.esc(p.age)}" placeholder="e.g. 30"></label>
        <label class="field"><span>Body weight (${wUnit()})</span><input type="text" inputmode="decimal" data-b="weightLb" value="${A.esc(p.weightLb === '' || p.weightLb == null ? '' : toDisp(p.weightLb))}" placeholder="${wUnit() === 'kg' ? 'e.g. 75' : 'e.g. 165'}"></label>
      </div>
      ${seg('b-set', 'sex', { '': 'Prefer not to say', female: 'Female', male: 'Male' }, p.sex || '', { label: 'Sex' })}
      <p class="muted small">Used for starting weights.</p>`;
  }

  function detailsPanel(p) {
    return `<div class="field"><span>Equipment</span><button class="btn block" data-a="gym-edit" data-id="${activeGym(A.db).id}">Edit ${A.esc(activeGym(A.db).name)}</button></div>
      <div class="field"><span>Go easy on</span>${bChips('limits', LIMITS, p.limits, true)}</div>
      <div class="grid2">
        <label class="field"><span>Height (ft)</span><input type="text" inputmode="numeric" data-b="heightFt" value="${p.heightIn ? Math.floor(p.heightIn / 12) : ''}" placeholder="e.g. 5"></label>
        <label class="field"><span>Height (in)</span><input type="text" inputmode="numeric" data-b="heightInch" value="${p.heightIn ? p.heightIn % 12 : ''}" placeholder="e.g. 9"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Body fat %</span><input type="text" inputmode="decimal" data-b="bodyFat" value="${A.esc(p.bodyFat)}" placeholder="Optional"></label>
        <div class="field"><span>Build</span>${bChips('build', BUILD_LABELS, p.build)}</div>
      </div>
      <p class="muted small">Height and body fat set calorie and protein targets if you track food.</p>
      <div class="field"><span>Variety ${helpBtn()}</span><p class="help-text" hidden>How often exercises change. Focus lifts always stay the same.</p>${bChips('variety', Object.fromEntries(Object.entries(VARIETY).map(([k, v]) => [k, v.name])), p.variety || 'low')}</div>
      <div class="field"><span>Focus lift progression</span>${progressionList(p.progression || recommendScheme(p), recommendScheme(p), 'b-set')}</div>
      <div class="field"><span>Routines</span>${bChips('routines', { warm: 'Warm-up', cool: 'Cool-down' }, p.routines || [], true)}</div>
      <div class="field"><span>Core ${helpBtn()}</span><p class="help-text" hidden>Where core work goes. Pilates or yoga twice a week moves it to the warm-up.</p>${bChips('corePlacement', Object.fromEntries(Object.entries(CORE_PLACEMENTS).map(([k, v]) => [k, v.name])), p.corePlacement || 'end')}</div>`;
  }

  function screenBuilder() {
    if (!A.ui.b) openBuilder();
    const { p, rx, opts, own } = builderState();
    const key = stepKey();
    const steps = stepsOf(p);
    const idx = steps.indexOf(key);
    const panelKey = STEP_PANEL[key];
    const inline = p.experience === 'advanced';
    const panel = A.ui.b.panel && A.ui.b.panel === panelKey && !inline ? panelKey : null;
    const panelHtml = (k) => (k === 'focus' ? focusPanel(p) : k === 'week' ? weekPanel(p, opts, own) : detailsPanel(p));
    let body;
    if (panel) body = `<h1 class="bld-h1">${PANELS[panel]}</h1>${panelHtml(panel)}`;
    else if (key === 'review') {
      let out;
      try { out = generatePlan(A.db, p, rx, p.liftDays, p.cardioDays, p.split); } catch (e) { out = null; body = `<p class="flag bad">${A.esc(e.message)}</p>`; }
      A.ui.b.out = out;
      if (out) body = reviewHtml(p, rx, out);
    } else {
      body = key === 'exp' ? expStep(p) : key === 'focus' ? focusStep(p) : key === 'sport' ? sportStep(p) : key === 'week' ? weekStep(p, own) : key === 'lifts' ? liftsStep(p, rx) : detailsStep(p);
      if (inline && panelKey) body += `<section class="bld-inline"><h2 class="bld-h2">${PANELS[panelKey]}</h2>${panelHtml(panelKey)}</section>`;
    }
    const back = panel ? 'b-panel' : idx === 0 ? 'b-exit' : 'b-back';
    const cust = !panel && panelKey && !inline ? `<button class="bld-cust" data-a="b-panel" data-v="${panelKey}">${icon('sliders')}<span>Customize</span></button>` : '';
    const cta = panel ? ['b-panel', 'Done'] : key === 'review' ? ['b-apply', 'Start this plan'] : key === 'lifts' ? ['b-next', 'See my plan'] : ['b-next', 'Continue'];
    return `<div class="bld">
      <header class="bld-top"><button class="icon-btn" data-a="${back}" aria-label="${back === 'b-exit' ? 'Close' : 'Back'}">${icon(back === 'b-exit' ? 'x' : 'left')}</button>${cust}</header>
      ${panel ? '' : `${barbell(idx, key === 'review')}<p class="bld-sofar">${A.esc(soFar(p, key))}</p>`}
      <div class="bld-body">${body}</div>
      <div class="b-nav bld-nav row"><button class="btn primary grow" data-a="${cta[0]}">${cta[1]}</button></div>
    </div>`;
  }

  const SPLIT_DAY_NAMES = {
    fbA: 'Full body A', fbB: 'Full body B', fbC: 'Full body C', fbA2: 'Full body D', upperA: 'Upper A', upperB: 'Upper B', upperA2: 'Upper C',
    lowerA: 'Lower A', lowerB: 'Lower B', lowerA2: 'Lower C', push: 'Push', pull: 'Pull', legs: 'Legs', push2: 'Push B', pull2: 'Pull B', legs2: 'Legs B',
    glutes: 'Glutes and hamstrings', glutes2: 'Glutes and hamstrings B', arms: 'Arms and shoulders', arms2: 'Arms and shoulders B',
  };
  const splitDayName = (t) => SPLIT_DAY_NAMES[t] || t;

  function reviewHtml(p, rx, out) {
    const acts = (p.regulars || []).filter((a) => a.days?.length);
    const rows = [
      ['Focus lifts', `${rx.mainSets} × ${rx.main[0]}–${rx.main[1]}, rest ${fmtSec(rx.restMain)}`],
      ['Other compounds', `${rx.sets} × ${rx.comp[0]}–${rx.comp[1]}, rest ${fmtSec(rx.rest)}`],
      ['Isolation', `${rx.isoSets} × ${rx.iso[0]}–${rx.iso[1]}, rest ${fmtSec(rx.restIso)}${rx.pairIso ? ', in supersets' : ''}`],
      ['Effort', `${rx.rir} reps in reserve`],
      ['Weekly sets per muscle', `${rx.weekly[0]}–${rx.weekly[1]}`],
      ['Cardio', `${rx.cardioMin} min a week, mostly easy${rx.preferLowImpact ? ', low impact' : ''}`],
      ['Deload', `every ${rx.deloadEvery} weeks`],
      ['Body weight', rx.weightGoal === 'gain' ? `+${rx.rate[0]}–${rx.rate[1]}% a week` : rx.weightGoal === 'lose' ? `−${rx.rate[0]}–${rx.rate[1]}% a week` : 'Maintain'],
    ];
    const week = weekOrder().map((d) => {
      const mode = out.dayModes[d];
      const day = out.plan[d];
      const on = actsOn(acts, d).map(actName);
      if (!day) {
        const what = [...on, mode === 'cardio' ? 'Cardio' : ''].filter(Boolean).join(', ') || 'Rest';
        return `<div class="bld-rday ${on.length || mode === 'cardio' ? 'act' : 'rest'}"><span class="bld-dk">${DAY_NAMES[d]}</span><span class="grow">${A.esc(what)}</span></div>`;
      }
      const main = day.items.filter((it) => A.db.exercises[it.exerciseId]?.category === 'compound').slice(0, 3).map((it) => A.db.exercises[it.exerciseId].name);
      return `<details class="bld-rlift"><summary><span class="bld-dk">${DAY_NAMES[d]}</span><span class="grow"><b>${A.esc(day.name)}</b><span class="bld-opt-sub">${A.esc(main.join(', '))}</span></span><span class="muted small">${out.minutes[d]} min${day.light ? ', lighter' : ''}${on.length ? `<span class="block">${A.esc(on.join(', '))}</span>` : ''}</span></summary>
        ${day.items.map((it) => `<div class="b-item"><span class="tag">${A.esc(it.group)}</span><span class="grow">${A.esc(A.db.exercises[it.exerciseId].name)}</span><span class="muted small">${it.sets} × ${it.repMin}–${it.repMax}</span></div>`).join('')}
      </details>`;
    }).join('');
    const vol = VOLUME_MUSCLES.map((m) => {
      const v = Math.round((out.weekly[m] || 0) * 2) / 2;
      const [lo, hi] = volumeTarget(rx, m);
      const st = v < lo - 1 ? 'low' : v > hi * 1.2 ? 'high' : 'ok'; // within a set of the range is on target
      return `<div class="vol-row"><span>${MUSCLES[m]}</span><span class="tnum">${v}</span><span class="muted tnum">${lo}–${hi}</span><span class="verdict ${st === 'ok' ? 'good' : 'ok'}">${st === 'ok' ? 'On target' : st === 'low' ? 'Low' : 'High'}</span></div>`;
    }).join('');
    const usedRefs = [...new Set(rx.why.flatMap((x) => x.refs).concat(['schoenfeld2016freq', 'pelland2026']))].sort((a, b) => refNum(a) - refNum(b));
    const manual = countManual(A.db.plan);
    return `<h1 class="bld-h1">Your plan</h1><p class="bld-sub">${A.esc(describe(p))}</p>
      <div class="bld-review">${week}</div>
      ${manual ? `<label class="toggle"><input type="checkbox" data-a="b-keep" ${p.keepManual !== false ? 'checked' : ''}><span>Keep ${manual} exercise${manual === 1 ? '' : 's'} I chose</span></label>` : ''}
      <details class="bld-more"><summary>How it's set up</summary>
        ${rows.map(([k, v]) => `<div class="rx-row"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}
        <p class="muted small">Your first workout sets the starting weights.</p>
        <h3 class="bld-h3">Focus lifts</h3><p class="small">${builderFocus(p, out).map((id) => A.esc(A.db.exercises[id]?.name || id)).join(', ') || 'None yet'}</p>
        <h3 class="bld-h3">Weekly sets per muscle</h3>
        <div class="vol-row head"><span>Muscle</span><span>Planned</span><span>Target</span><span></span></div>${vol}
        <h3 class="bld-h3">Why these numbers</h3>
        ${rx.why.map((x) => `<p class="why"><b>${x.k}.</b> ${A.esc(x.t)} ${refLinks(x.refs)}</p>`).join('')}
        <details class="refs"><summary>References (${usedRefs.length})</summary>
          <ol>${usedRefs.map((id) => `<li id="ref-${id}" value="${refNum(id)}"><a href="${REFS[id].url}" target="_blank" rel="noopener">${A.esc(REFS[id].cite)}</a><span class="muted small block">${A.esc(REFS[id].finding)}</span></li>`).join('')}</ol>
        </details>
        <p class="muted small">Evidence-based starting points, not medical advice.</p>
      </details>`;
  }

  function retargetWeights(plan) {
    for (const day of Object.values(plan)) {
      for (const it of day.items) {
        const st = A.db.state[it.exerciseId];
        const ex = A.db.exercises[it.exerciseId];
        if (!st?.last || !ex) continue;
        const reps = st.last.reps[0];
        const w = st.last.weights[0];
        if (!w || (reps >= it.repMin && reps <= it.repMax + 2)) continue;
        // New rep range: estimate 1RM (Epley), then aim for ~2 reps in reserve at the bottom of the range.
        const target = e1rm(w, reps) / (1 + (it.repMin + 2) / 30);
        const inc = Number(ex.increment) || 5;
        Object.assign(st, { targetWeight: Math.max(inc, roundTo(target, inc)), targetReps: it.repMin, targetTotal: null });
      }
    }
  }

  async function applyBuilt() {
    const { p, rx } = builderState();
    const out = A.ui.b.out;
    if (!out) return;
    if (!A.ui.b.quick && Object.keys(A.db.plan || {}).length && !(await A.ask('Replace your current plan with this one? Workout history and targets are kept, and you can undo from the Plan tab.', 'Replace plan'))) return;
    safetySnapshot(A.db, 'Before new plan');
    stashPlan(A.db);
    if (p.where) applyPreset(activeGym(A.db), p.where);
    delete A.ui.b.draft.where;
    const oldPlan = A.db.plan;
    A.db.plan = out.plan;
    for (const d of Object.values(A.db.plan)) delete d.light;
    if (p.keepManual !== false) keepManual(A.db, oldPlan, A.db.plan);
    A.db.muscleGoals = { ...(p.muscleGoals || {}) };
    applyGoals(A.db);
    A.db.settings.dayModes = out.dayModes;
    A.db.settings.deloadEvery = rx.deloadEvery;
    A.db.settings.welcomed = true;
    A.db.settings.planSince = A.todayStrNow();
    delete A.db.settings.seasonAskAfter;
    if (p.regulars) A.db.regulars = p.regulars.filter((a) => a.days?.length);
    const { regulars: _r, mixEdited: _m, ...keep } = p;
    A.db.profile = {
      ...keep, builtAt: Date.now(),
      rx: {
        cardioMin: rx.cardioMin, easyShare: rx.easyShare, preferLowImpact: rx.preferLowImpact, weightGoal: rx.weightGoal, rate: rx.rate,
        rir: rx.rir, rirLo: rx.rirLo, weekly: rx.weekly, includePhysique: rx.includePhysique, bodyClass: rx.bodyClass.cls,
      },
    };
    retargetWeights(out.plan);
    A.db.blocks.focus[blockInfo(A.db).index] = builderFocus(p, out);
    applyCore(A.db, p.corePlacement || 'end');
    A.db.settings.progression = p.progression || recommendScheme(p);
    A.db.settings.warmupRoutine = (p.routines || []).includes('warm');
    A.db.settings.cooldownRoutine = (p.routines || []).includes('cool');
    applyVariety(A.db, p.variety || 'low', A.db.blocks.focus[blockInfo(A.db).index] || []);
    A.persist();
    A.ui.b = null;
    A.ui.tab = 'plan';
    A.ui.planDay = Object.keys(out.plan)[0];
    window.scrollTo(0, 0);
    A.render();
    A.toast('New plan applied.');
  }

  function builderInput(el) {
    const p = A.ui.b.draft;
    const k = el.dataset.b;
    if (k === 'heightFt' || k === 'heightInch') {
      const ft = parseInt(A.$('[data-b="heightFt"]')?.value, 10) || 0;
      const inch = parseInt(A.$('[data-b="heightInch"]')?.value, 10) || 0;
      p.heightIn = ft * 12 + inch || '';
    } else if (k === 'bodyFat') p.bodyFat = el.value.trim();
    else if (k === 'seasonEnd') { p.sport = { ...(p.sport || {}), end: el.value || null }; }
    else {
      const v = parseFloat(el.value);
      p[k] = Number.isFinite(v) ? (k === 'weightLb' ? fromDisp(v) : v) : '';
    }
  }

  // ---------- Regular activities (a sheet) ----------

  function actSheet(id) {
    const p = A.ui.b.draft;
    const a = (p.regulars || []).find((x) => x.id === id);
    if (!a) {
      A.openSheet(`<h2>Add to your week</h2><div class="bld-kinds">${Object.entries(ACT_KINDS).map(([k, v]) => `<button class="pick-row" data-a="b-act-kind" data-v="${k}"><span class="grow">${v.name}</span>${icon('right', 'chev')}</button>`).join('')}</div>`);
      return;
    }
    A.openSheet(`<h2>${A.esc(ACT_KINDS[a.kind]?.name || 'Activity')}</h2>
      <label class="field"><span>Name</span><input type="text" data-ra="name" data-id="${a.id}" value="${A.esc(a.name || '')}" placeholder="${A.esc(ACT_KINDS[a.kind]?.name || 'Activity')}"></label>
      <div class="field"><span>Days</span><div class="chips wrap">${weekOrder().map((d) => `<button class="chip ${a.days.includes(d) ? 'on' : ''}" data-a="b-act-day" data-id="${a.id}" data-v="${d}" aria-pressed="${a.days.includes(d)}">${DAY_NAMES[d]}</button>`).join('')}</div></div>
      <div class="field"><span>How hard</span>${seg('b-act-set', 'effort', EFFORTS, a.effort, { label: 'How hard', data: { id: a.id } })}</div>
      <div class="field"><span>How long</span>${seg('b-act-set', 'minutes', { 30: '30 min', 45: '45', 60: '60', 90: '90', 120: '2 hr' }, a.minutes, { label: 'How long', data: { id: a.id } })}</div>
      <div class="row"><button class="btn grow" data-a="b-act-del" data-id="${a.id}">Remove</button><button class="btn primary grow" data-a="close-sheet">Done</button></div>`);
  }

  // Every builder action.
  const actions = {
    'b-exit': () => { A.ui.b = null; A.ui.tab = 'plan'; A.render(); },
    'b-next': () => {
      if (!stepOk()) return;
      A.ui.b.liftUndo = null;
      A.ui.b.panel = null; A.ui.b.step = Math.min(lastStep(), A.ui.b.step + 1); window.scrollTo(0, 0); A.render();
    },
    'b-back': () => { A.ui.b.liftUndo = null; A.ui.b.panel = null; A.ui.b.step = Math.max(0, A.ui.b.step - 1); window.scrollTo(0, 0); A.render(); },
    'b-set': (d) => {
      const p = A.ui.b.draft;
      if (d.multi) {
        const arr = new Set(p[d.k] || []);
        if (arr.has(d.v)) arr.delete(d.v); else arr.add(d.v);
        p[d.k] = [...arr];
      } else p[d.k] = d.k === 'sessionMin' ? +d.v : d.v || (d.k === 'weightGoal' ? null : '');
      if (d.k === 'corePlacement') A.ui.b.coreEdited = true;
      A.render();
    },
    'b-days': (d) => {
      A.ui.b.draft[d.k] = +d.v;
      if (d.k === 'liftDays') { A.ui.b.draft.liftDayKeys = null; A.ui.b.liftEdited = true; } else A.ui.b.cardioEdited = true;
      A.render();
    },
    'b-keep': (d, el) => { A.ui.b.draft.keepManual = el.checked; },
    'b-split': (d) => { Object.assign(A.ui.b.draft, { split: d.v, customWeek: null, dayOrder: null, mainLift: {} }); A.ui.b.splitEdited = true; A.render(); },
    'b-weekday': (d) => {
      const p = A.ui.b.draft;
      if (p.customWeek && Object.keys(p.customWeek).length) return actions['b-own']({ day: d.v, v: p.customWeek[d.v] ? 'rest' : 'full' });
      const set = new Set(liftDayKeys(p));
      if (set.has(d.v)) set.delete(d.v); else set.add(d.v);
      if (set.size < 2 || set.size > 6) return A.toast('Pick 2 to 6 lifting days.');
      p.liftDayKeys = DAY_KEYS.filter((k) => set.has(k));
      p.liftDays = set.size;
      A.ui.b.liftEdited = true;
      A.render();
    },
    'b-apply': () => applyBuilt(),
    'b-ref': (d) => {
      const det = A.$('details.refs');
      if (det) det.open = true;
      A.$(`#ref-${d.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    // Off-season: the builder opens on the sport step with the new season picked.
    'season-switch': () => {
      openBuilder();
      const p = A.ui.b.draft;
      p.sport = { ...(p.sport || {}), season: 'off' };
      delete p.sport.end;
      A.ui.b.liftEdited = false;
      goTo('sport');
    },
    'b-goal': (d) => {
      const p = A.ui.b.draft;
      p.mainGoal = d.v;
      p.mixEdited = false;
      const g = MAIN_GOALS[d.v];
      if (d.v === 'sport') { if (SPORTS[p.sport?.cat]) p.goals = { ...SPORTS[p.sport.cat].goals }; p.sport = { season: 'off', ...(p.sport || {}) }; }
      else { p.goals = { ...g.goals }; if (g.weightGoal) p.weightGoal = g.weightGoal; if (g.routines) p.routines = [...g.routines]; }
      A.ui.b.liftEdited = false;
      A.render();
    },
    'b-sport': (d) => {
      const p = A.ui.b.draft;
      p.sport = { season: 'off', ...(p.sport || {}), [d.k]: d.v };
      if (d.k === 'cat') p.goals = { ...SPORTS[d.v].goals };
      if (d.k === 'season' && d.v !== 'in') delete p.sport.end;
      if (d.k === 'season' && d.v === 'in') p.sessionMin = Math.min(+p.sessionMin || 60, 45);
      A.ui.b.liftEdited = false;
      A.render();
    },
    'b-panel': (d) => { A.ui.b.panel = A.ui.b.panel ? null : d.v; A.ui.b.open = null; window.scrollTo(0, 0); A.render(); },
    'b-where': (d) => { const pre = WHERE[d.v].preset; A.ui.b.draft.where = pre === activeGym(A.db).preset ? null : pre; A.render(); },
    'b-own-open': (d) => { A.ui.b.open = A.ui.b.open === d.day ? null : d.day; A.render(); },
    'b-own': (d) => {
      const p = A.ui.b.draft;
      const cw = p.customWeek && Object.keys(p.customWeek).length ? { ...p.customWeek } : Object.fromEntries(weekTemplates(p).map((w) => [w.day, focusOfKey(w.key)]));
      if (d.v === 'rest') delete cw[d.day]; else cw[d.day] = d.v;
      const n = Object.keys(cw).length;
      if (n < 1 || n > 6) return A.toast('Pick 1 to 6 lifting days.');
      p.customWeek = cw;
      p.liftDays = n;
      p.liftDayKeys = DAY_KEYS.filter((k) => cw[k]);
      p.mainLift = {}; p.secondLift = {};
      A.ui.b.open = null;
      A.render();
    },
    'b-own-clear': () => { const p = A.ui.b.draft; p.customWeek = null; p.liftDayKeys = null; A.ui.b.liftEdited = false; A.render(); },
    'b-act': (d) => actSheet(d.id),
    'b-act-add': () => actSheet(null),
    'b-act-kind': (d) => { const a = newActivity(d.v); (A.ui.b.draft.regulars ||= []).push(a); A.render(); actSheet(a.id); },
    'b-act-day': (d) => {
      const a = A.ui.b.draft.regulars.find((x) => x.id === d.id);
      if (!a) return;
      a.days = a.days.includes(d.v) ? a.days.filter((x) => x !== d.v) : DAY_KEYS.filter((k) => k === d.v || a.days.includes(k));
      A.ui.b.draft.liftDayKeys = A.ui.b.draft.customWeek ? A.ui.b.draft.liftDayKeys : null;
      A.render(); actSheet(a.id);
    },
    'b-act-set': (d) => {
      const a = A.ui.b.draft.regulars.find((x) => x.id === d.id);
      if (!a) return;
      a[d.k] = d.k === 'minutes' ? +d.v : d.v;
      A.render(); actSheet(a.id);
    },
    'b-act-del': (d) => { A.ui.b.draft.regulars = A.ui.b.draft.regulars.filter((x) => x.id !== d.id); A.ui.b.draft.liftDayKeys = A.ui.b.draft.customWeek ? A.ui.b.draft.liftDayKeys : null; A.closeSheet(); A.render(); },
    // Main lift picker (d.w is 'main' or 'second').
    'b-lift': (d) => {
      const { p, rx } = builderState();
      const r = dayLifts(p, rx).find((x) => x.key === d.k) || {};
      const cur = d.w === 'main' ? r.main : r.second;
      const other = d.w === 'main' ? r.second : r.main;
      A.ui.b.pick = { k: d.k, day: d.day || r.day, w: d.w, curId: cur?.id || null, curName: cur?.name || '', skip: other?.id || null, mv: null, other: false, eq: 'all', all: false };
      liftSheet();
    },
    'b-lift-mv': (d) => { Object.assign(A.ui.b.pick, { mv: d.v, eq: 'all', all: false }); liftSheet(); },
    'b-lift-back': () => { A.ui.b.pick.mv = null; liftSheet(); },
    'b-lift-other': () => { A.ui.b.pick.other = true; liftSheet(); },
    'b-lift-all': () => { A.ui.b.pick.all = true; liftSheet(); },
    'b-lift-eq': (d) => { Object.assign(A.ui.b.pick, { eq: d.v, all: false }); liftSheet(); },
    'b-lift-use': (d) => {
      const pk = A.ui.b.pick;
      const field = pk.w === 'main' ? 'mainLift' : 'secondLift';
      const map = (A.ui.b.draft[field] ||= {});
      A.ui.b.liftUndo = { field, k: pk.k, prev: map[pk.k] ?? null };
      map[pk.k] = d.id;
      const ex = A.db.exercises[d.id];
      const was = A.db.exercises[pk.curId];
      const moved = pk.w === 'main' && was && was.id !== ex.id && movementOf(was) !== movementOf(ex) ? ` ${was.name} moves second.` : '';
      A.ui.b.liftUndo.text = pk.w === 'main' ? `${ex.name} leads the day.${moved}` : `${ex.name} added.`;
      A.closeSheet();
      A.render();
    },
    'b-lift-reset': () => {
      const pk = A.ui.b.pick;
      const map = A.ui.b.draft.mainLift || {};
      A.ui.b.liftUndo = { field: 'mainLift', k: pk.k, prev: map[pk.k] ?? null, text: 'Back to our pick.' };
      delete map[pk.k];
      A.closeSheet();
      A.render();
    },
    'b-lift-remove': (d) => {
      const map = A.ui.b.draft.secondLift || {};
      A.ui.b.liftUndo = { field: 'secondLift', k: d.k, prev: map[d.k] ?? null, text: `${A.db.exercises[map[d.k]]?.name || 'Second lift'} removed.` };
      delete map[d.k];
      A.render();
    },
    'b-lift-undo': () => {
      const u = A.ui.b?.liftUndo;
      if (!u) return;
      const map = (A.ui.b.draft[u.field] ||= {});
      if (u.prev) map[u.k] = u.prev; else delete map[u.k];
      A.ui.b.liftUndo = null;
      A.render();
    },
  };
  // Typing in the builder: fields, activity names and the goal sliders.
  function builderOnInput(el) {
    if (!A.ui.b) return;
    const ds = el.dataset || {};
    if (ds.b) builderInput(el);
    if (ds.ra === 'name') { const a = A.ui.b.draft.regulars?.find((x) => x.id === ds.id); if (a) a.name = el.value.trim().slice(0, 40); }
    if (ds.bgoal) {
      A.ui.b.draft.goals[ds.bgoal] = +el.value;
      A.ui.b.draft.mixEdited = true;
      const lbl = A.$(`#gv-${ds.bgoal}`);
      if (lbl) lbl.textContent = el.value;
    }
  }
  // A select or slider let go in the builder. True when the change was the builder's.
  function builderChange(el) {
    if (!A.ui.b) return false;
    const p = A.ui.b.draft;
    const a = el.dataset?.a;
    if (el.dataset?.bgoal) { A.render(); return true; }
    if (a === 'b-mgoal') { const mg = (p.muscleGoals ||= {}); if (el.value) mg[el.dataset.g] = el.value; else delete mg[el.dataset.g]; return true; }
    return false;
  }
  // Quick build: three answers straight to a plan. q: { goal, days, equip, exp }, equip a WHERE key.
  function quickBuild(q) {
    const g = MAIN_GOALS[q.goal];
    const about = A.db.about || {};
    const draft = { ...defaultProfile(A.db), age: about.age || 30, sex: about.sex, weightLb: about.weightLb, mainGoal: q.goal, goals: { ...g.goals }, weightGoal: g.weightGoal || null, liftDays: q.days, where: WHERE[q.equip].preset === activeGym(A.db).preset ? null : WHERE[q.equip].preset, routines: ['warm'], experience: q.exp || 'beginner' };
    A.ui.b = { step: 0, draft, liftEdited: true, cardioEdited: false, splitEdited: false, quick: true };
    const { p, rx } = builderState();
    try { A.ui.b.out = generatePlan(A.db, p, rx, p.liftDays, p.cardioDays, p.split); } catch (e) { A.ui.b = null; A.toast(e.message || 'Could not build that plan.'); return false; }
    applyBuilt();
    return true;
  }
  // Leaving a step: the sport step needs a kind of sport; details need age and weight.
  function stepOk() {
    const p = A.ui.b.draft;
    const k = stepKey();
    if (k === 'focus' && !p.mainGoal && !p.mixEdited) { A.toast('Pick a main goal.'); return false; }
    if (k === 'sport' && !SPORTS[p.sport?.cat]) { A.toast('Pick a kind of sport.'); return false; }
    if (k === 'details') {
      const missing = [!(+p.age >= 13 && +p.age <= 100) && 'age', !(+p.weightLb > 60) && 'body weight'].filter(Boolean);
      if (missing.length) { A.toast(`Add your ${missing.join(' and ')} to continue.`); return false; }
    }
    return true;
  }

  return { openBuilder, screenBuilder, progressionList, helpBtn, applyBuilt, quickBuild, builderActions: actions, builderOnInput, builderChange };
}
