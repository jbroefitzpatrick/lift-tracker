import { loadDb, LoadError, allowReplace, download, save, onSaveError, dailySnapshot, safetySnapshot, requestPersistence, todayStr, mondayOf, parseDate, setWeekStart, weekOrder, weekPos, dateOfDay, daysBetween, addDays } from './store.js';
import { onReorder, setAnnouncer } from './drag.js';
import { icon } from './icons.js';
import { seasonDue, snoozeSeason } from './sport.js';
import { EX_INFO } from './exercise-info.js';
import { CUE_PRESETS, GENERAL_CUES } from './exercise-info-extra.js';
import { createEvent } from './ui-event.js';
import { blockInfo, focusFor, liftProgress, checkinDue, planCompounds, adherence } from './blocks.js';
import { TEMPLATES, TEMPLATE_KINDS, templateItems, fmtTarget, METRIC_FIELDS } from './conditioning.js';
import { METRICS, sideNote } from './bank.js';
import { rankOf } from './exercise-rank.js';
import { DELOAD_ACCESSORIES, DELOAD_STYLES, deloadDose, deloadOf, deloadText, seedFromHistory } from './engine.js';
import { weekPeek } from './screen-plan.js';
import { TYPES, ROW_ROTATION } from './plan.js';
import {
  DAY_KEYS, DAY_NAMES, dayKeyOf, weekInfo, needsRotationPrompt, nextRowCompound, resolveDay,
  targetsFor, getState, painWarning, evaluate, groupNum, e1rm, roundTo, dayPlan, weekOverride,
} from './engine.js';
import { lineChart } from './chart.js';
import { MUSCLES, CATEGORIES, PATTERNS, similarExercises, similarity } from './bank.js';
import { CARDIO, INTENSITY, MODALITIES } from './cardio-bank.js';
import { suggestCardio } from './cardio.js';
import { currentFatigue, freshness, dayMode, MUSCLE_GROUPS, liftLoads } from './fatigue.js';
import { bodyPair, bodySvg, muscleIcon } from './body.js';
import {
  GOALS, EXPERIENCE, EQUIPMENT, LIMITS, WEIGHT_GOALS, WEEK_LAYOUT, VOLUME_MUSCLES, defaultProfile, prescription, suggestDays,
  splitOptions, generatePlan, goalWeights, suggestedWeightGoal, volumeTarget, fmtSec,
} from './builder.js';
import { REFS } from './science.js';
import { activeGym, roundToGym, plateText, warmupSets, isAvailable, GEAR_NAMES } from './gym.js';
import { detectPRs, applyCheckins } from './records.js';
import { activePhase, PHASE_TYPES, cardioTargetFor, suggestYear } from './year.js';
import { goalFor } from './nutrition.js';
import { weeklySets, estimateMinutes } from './builder.js';
import { createFood } from './ui-food.js';
import { createYear } from './ui-year.js';
import { createExtras } from './ui-extra.js';
import { createCloud } from './ui-cloud.js';
import { createAccountUi } from './ui-account.js';
import { weightStep } from './gym.js';
import { createGoals } from './ui-goals.js';
import { createStreak } from './ui-streak.js';
import { syncStreak } from './streak.js';
import { goalProgress, goalHit, getGoal } from './big-goal.js';
import { recordCheck, liftMax, setMax } from './estimate.js';
import { onFinish as tuneOnFinish, unsent as tuneUnsent } from './tuning.js';
import { createPeople } from './ui-people.js';
import { moveDay, copyDayTo, catchUpDay, laggingMuscles, maxDayTo } from './week.js';
import { estimatedMax, testPlan, PEAKS, peakLength, peakWeek, startPeak, peakTestDate, TEST_REST, MAX_AIM } from './maxes.js';
import { PROGRAMS, QUICKSTARTS, programPlan } from './programs.js';
import { scheduleRest, cancelRest } from './push.js';
import { account, api } from './account.js';
import { cloudReady } from './cloud.js';
import { workoutBurn, cardioBurn, workoutMinutes } from './energy.js';
import { createPain } from './ui-pain.js';
import { LEVELS as PAIN_LEVELS, JOINTS, activePain, areaLabel } from './pain.js';
import { sideOf } from './body.js';
import { GROUPS, PARTS, groupById, groupOfMuscle, groupFreshness, weeklySets as setsByPart } from './groups.js';
import { hoursToReady } from './fatigue.js';
import { createTrain } from './ui-train.js';
import { condScore, condHistory } from './conditioning.js';
import { recordRun, vdotOf, eventDays, eventItemsFor } from './event-plan.js';
import { liftTemplates, doneTemplates } from './week.js';
import { targets as foodTargets, dayTotals } from './nutrition.js';
import { VARIETY, applyVariety } from './variety.js';
import { initSwipe, initPullDown, initSideSwipe } from './swipe.js';
import { createFocus } from './ui-focus.js';
import { createExerciseEditor } from './ui-exercise.js';
import { CORE_PLACEMENTS, applyCore, coreCircuit } from './core.js';
import { PROGRESSIONS, recommendScheme, schemeFor } from './engine.js';
import { dayExtras, setDayExtra, warmupItems, cooldownItems, shuffleWarmup, editExtraList, WARM_DRILLS } from './warmcool.js';
import { weekReview, applySuggestion, lastWeekStart, muscleWork, addOptions } from './review.js';
import { createTour } from './tour.js';
import { initGestures } from './gestures.js';
import { setUnit, wUnit, toDisp, fromDisp, wt, wtEst, KG_GYM, LB_GYM, weightStepper } from './units.js';
import { adjustDay } from './week.js';
import { splitTemplates, mainLiftOptions } from './builder.js';
import { createPlanTools, keepManual, countManual } from './ui-plantools.js';
import { GOALS as MGOALS, applyGoals } from './goals.js';
import { warmupMinutes } from './warmcool.js';
import { createHealth } from './health.js';
import { morph } from './morph.js';
import { createProgressScreens } from './screen-progress.js';
import { createWorkoutScreens } from './screen-workout.js';
import { createPlanScreens } from './screen-plan.js';
import { createBuilderScreens } from './screen-builder.js';

// ---------- Split modules: live access to app state ----------
const A = {
  get $() { return $; },
  get effort() { return effort; },
  get openSheet() { return openSheet; },
  get liftTemplatesFor() { return liftTemplates; },
  todayStrNow: () => todayStr(),
  get peopleOn() { return peopleOn; },
  get people() { return people; },
  latestBodyweight: () => { const l = [...(db.bodyweight || [])].sort((a, b) => a.date.localeCompare(b.date)); return l.length ? l[l.length - 1].weight : null; },
  get bodyRegion() { return bodyRegion; },
  get cardioHistory() { return cardioHistory; },
  get db() { return db; }, set db(v) { db = v; },
  get esc() { return esc; },
  get extras() { return extras; },
  get fmtDate() { return fmtDate; },
  get fmtW() { return fmtW; },
  get foodOn() { return foodOn; },
  get freshnessCard() { return freshnessCard; },
  get muscleLine() { return muscleLine; },
  get stepper() { return stepper; },
  get subHeader() { return subHeader; },
  get ui() { return ui; },
  get $() { return $; },
  get FULL_DAY() { return FULL_DAY; },
  get GRIP() { return GRIP; },
  get MODE_LABELS() { return MODE_LABELS; },
  get blockCheckinBanner() { return blockCheckinBanner; },
  get canReopen() { return canReopen; },
  get cardModel() { return cardModel; },
  get cardioSection() { return cardioSection; },
  get defaultDay() { return defaultDay; },
  get doneTodayCard() { return doneTodayCard; },
  get ensureSession() { return ensureSession; },
  get fmtRest() { return fmtRest; },
  get health() { return health; },
  get goals() { return goals; },
  get streak() { return streak; },
  get helpBtn() { return helpBtn; },
  get isDeloadFor() { return isDeloadFor; },
  get metricOf() { return metricOf; },
  get openSheet() { return openSheet; },
  get pain() { return pain; },
  get refChips() { return refChips; },
  get reviewCard() { return reviewCard; },
  get saveBlockedBanner() { return saveBlockedBanner; },
  get screenHistory() { return screenHistory; },
  get sessionFor() { return sessionFor; },
  eventNames: (d) => eventItemsFor(db, d).map((i) => ({ name: db.exercises[i.exerciseId]?.name || 'Session', moved: /^Moved from/.test(i.note || '') })),
  get eventUi() { return eventUi; },
  get openCues() { return openCues; },
  get draftWarm() { return draftWarm; },
  get sessionItems() { return sessionItems; },
  get skippedPrompt() { return skippedPrompt; },
  get seasonBanner() { return seasonBanner; },
  get syncSession() { return syncSession; },
  get targetOf() { return targetOf; },
  get train() { return train; },
  get $() { return $; },
  get blockCard() { return blockCard; },
  get closeSheet() { return closeSheet; },
  get num() { return num; },
  get persist() { return persist; },
  get regionOf() { return regionOf; },
  get render() { return render; },
  get toast() { return toast; },
  get year() { return year; },
  get $() { return $; },
  get ask() { return ask; },
};
const { liftDayKeys, builderCompounds, builderFocus, B_STEPS, BUILD_LABELS, openBuilder, refLinks, REF_ORDER, refNum, builderState, recommendProgression, progressionList, helpBtn, bChips, screenBuilder, SPLIT_DAY_NAMES, splitDayName, reviewHtml, retargetWeights, applyBuilt, builderInput, builderActions, actInput, stepOk, lastStep } = createBuilderScreens(A);
const { builderEntry, planViewTabs, subHeader, screenPlan, planWeek, planProgram, planDay, openPlanEdit, muscleChips, chosenMuscles, fillMeta, savePlanEdit } = createPlanScreens(A);
const { dayTabs, rirTarget, plannedFor, plannedRaw, rank, todayItems, groupsOf, linkLabel, thumb, screenToday, targetMuscles, exerciseRow, exerciseFull, setsLeft, comingUp, fmtElapsed, workoutBar, openWhyWorkout, screenExercise, warmBlock, warmFor, defaultWarm, SET_TYPES, setHead, liftRows, condRows, relabel, openMuscleWork, STATUS, screenSummary, isLatestFor, recomputeSession, screenEditSession, readEditInputs, openBackfill } = createWorkoutScreens(A);
const { openStrengthArea, ring, weekStats, weekStrip, weekStreak, bestStreak, calendarCard, weekRingsCard, KEY_SLOTS, liftStats, sparkSvg, pctText, keyLifts, keyTile, median, groupLifts, strengthPage, strengthGroupPage, latestBodyweight, exerciseHistory, screenHistory, progressPage, screenExerciseHistory, bwStats, screenBody } = createProgressScreens(A);

let db = null; // loaded asynchronously at startup (see bottom)
const ui = {
  tab: 'today',
  day: defaultDay(),
  deloadOverride: {}, // `${date}:${day}` -> bool, before a session starts
  historyEx: null,
  planDay: 'mon',
  planView: 'week', // week | year
  summaryId: null,
  editId: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// After each save, sync is scheduled (when signed in to an account).
let afterPersist = null;
const persist = () => { if (!save(db)) toast('Could not save. Storage may be full.'); afterPersist?.(); };
// iPhone ignores the vibration call; toggling a hidden switch control gives a light tap (iOS 18+).
let tapLabel = null;
// Fields that bring up the keyboard. Checkboxes, switches and radios don't, so they never count as
// typing (the iPhone haptic below works by clicking a hidden switch).
const TEXT_FIELD = 'textarea, input:not([type]), input[type="text"], input[type="number"], input[type="search"], input[type="email"], input[type="tel"], input[type="password"], input[type="url"], input[type="date"], input[type="time"]';
const isTextField = (el) => !!el?.matches?.(TEXT_FIELD);
function iosTap() {
  if (!tapLabel) {
    tapLabel = document.createElement('label');
    tapLabel.setAttribute('aria-hidden', 'true');
    tapLabel.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
    const sw = document.createElement('input');
    sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
    tapLabel.appendChild(sw);
    document.body.appendChild(tapLabel);
  }
  const before = document.activeElement;
  tapLabel.click();
  // The click focuses the hidden switch; give focus straight back so nothing thinks the page changed.
  tapLabel.firstChild.blur();
  if (before && before !== document.body && before !== tapLabel.firstChild && isTextField(before)) before.focus({ preventScroll: true });
}
const haptic = (ms = 15) => { try { if (navigator.vibrate) navigator.vibrate(ms); else iosTap(); } catch {} };

function defaultDay() {
  return dayKeyOf(todayStr());
}

// Effort, the way the person reads it: reps in reserve, RPE (10 − reps in reserve; same thing,
// counted from the top), or plain words for beginners. rir can be a number or a range like "1–2".
function effort(rir, form = 'aim') {
  if (rir == null || rir === '') return '';
  const scale = db.settings.effortScale || 'rir';
  const map = (fn) => String(rir).replace(/\d+(\.\d+)?/g, (n) => String(fn(+n)));
  if (scale === 'rpe') return form === 'aim' ? `about RPE ${map((x) => 10 - x)}` : `RPE ${map((x) => 10 - x)}`;
  if (db.profile?.experience === 'beginner') return form === 'aim' ? `stop about ${rir} ${String(rir) === '1' ? 'rep' : 'reps'} before failure` : `${rir} more ${String(rir) === '1' ? 'rep' : 'reps'} left`;
  return form === 'aim' ? `about ${rir} in reserve` : `${rir} reps in reserve`;
}

function fmtW(w, ex) {
  if (w == null) return 'TBD';
  if (ex?.type === 'bodyweight') return w === 0 ? 'Body weight' : `Body weight + ${toDisp(w)}`;
  return wt(w);
}

function fmtRest(sec) {
  if (!sec) return '';
  if (sec < 120) return `${sec} sec`;
  return sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min` : `${sec / 60} min`;
}

function fmtLast(last, ex) {
  if (!last) return '';
  const same = last.weights.every((w) => w === last.weights[0]);
  if (same) return `${last.reps.join(' · ')} @ ${fmtW(last.weights[0], ex)}`;
  return last.reps.map((r, i) => `${r}×${fmtW(last.weights[i], ex).replace(` ${wUnit()}`, '')}`).join(', ');
}

function fmtDate(s) {
  return parseDate(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function toast(msg, act = null) {
  const t = $('#toast');
  t.textContent = msg;
  if (act) {
    const b = document.createElement('button');
    b.className = 'toast-act'; b.dataset.a = act.a; b.textContent = act.label;
    t.append(' ', b);
  }
  t.classList.toggle('has-act', !!act);
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, act ? 5000 : 3200);
}

// ---------- Theme ----------

// Display styles: light = Chalk, steel = Steel, dark = Rubber. Auto follows the phone: Chalk in
// light mode, your dark style (Rubber or Steel) in dark mode.
const STYLE_BG = { light: '#d8d9d6', steel: '#4a5058', dark: '#1a1b1e' };
function resolvedTheme() {
  const t = db.settings.theme;
  if (t !== 'system') return t;
  return matchMedia('(prefers-color-scheme: dark)').matches ? db.settings.darkStyle || 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (db?.settings?.theme === 'system') applyTheme(); });
function applyTheme() {
  const t = resolvedTheme();
  const root = document.documentElement;
  root.setAttribute('data-theme', t);
  root.setAttribute('data-texture', db.settings.texture === false ? 'off' : 'on');
  root.setAttribute('data-motion', db.settings.motion === 'calm' ? 'calm' : 'full');
  $('meta[name="theme-color"]').setAttribute('content', STYLE_BG[t] || STYLE_BG.dark);
  // Color accents: ember for achievements and a glow on each screen's main card (default),
  // or settings.colorStyle with any of ember, wash, region, flow ('' for none).
  const style = String(db.settings.colorStyle ?? 'ember wash').split(/\s+/).filter(Boolean);
  for (const c of [...document.body.classList]) if (c.startsWith('c-')) document.body.classList.remove(c);
  for (const c of style) document.body.classList.add(`c-${c}`);
  if (style.includes('flow') && !document.getElementById('color-defs')) {
    document.body.insertAdjacentHTML('beforeend', `<svg id="color-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <linearGradient id="g-lift" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7aa2ff"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient>
      <linearGradient id="g-cardio" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset="1" stop-color="#facc15"/></linearGradient>
      <linearGradient id="g-protein" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient>
      <linearGradient id="g-line" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7aa2ff"/><stop offset="1" stop-color="#2dd4bf"/></linearGradient></defs></svg>`);
  }
}
// Body region of a muscle (push, pull, legs or core), for the region color accents.
const bodyRegion = (m) => REGION[m] || 'legs';

// ---------- Audio (rest timer) ----------

let audioCtx = null;
function unlockAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const b = audioCtx.createBuffer(1, 1, 22050);
    const s = audioCtx.createBufferSource();
    s.buffer = b;
    s.connect(audioCtx.destination);
    s.start(0);
  } catch {}
}
function beep() {
  if (!db.settings.sound || !audioCtx) return;
  try {
    audioCtx.resume();
    [0, 0.25, 0.5].forEach((t) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.18);
      o.connect(g).connect(audioCtx.destination);
      o.start(audioCtx.currentTime + t);
      o.stop(audioCtx.currentTime + t + 0.2);
    });
  } catch {}
}

// ---------- Rest timer ----------

const REST_KEY = 'lift.rest';
let rest = null; // { endAt, total, label }
try { rest = JSON.parse(localStorage.getItem(REST_KEY)); } catch {}
let restTick = null;

function startRest(sec, label) {
  if (!sec) return;
  rest = { endAt: Date.now() + sec * 1000, total: sec, label };
  try { localStorage.setItem(REST_KEY, JSON.stringify(rest)); } catch {}
  runRest();
}
// Work interval: counts down, then logs the set (which starts the rest automatically).
let workDone = null;
function startWork(sec, label, onDone) {
  workDone = onDone;
  rest = { endAt: Date.now() + sec * 1000, total: sec, label, work: true };
  runRest();
}
function stopRest() {
  workDone = null;
  rest = null;
  try { localStorage.removeItem(REST_KEY); } catch {}
  clearInterval(restTick);
  renderRest();
}
function adjustRest(sec) {
  if (!rest) return;
  if (rest.paused != null) rest.paused = Math.max(1000, rest.paused + sec * 1000);
  rest.endAt += sec * 1000;
  rest.total = Math.max(1, rest.total + sec);
  try { localStorage.setItem(REST_KEY, JSON.stringify(rest)); } catch {}
  renderRest();
}
// Pause keeps the time left; resume counts down from there.
function toggleRestPause() {
  if (!rest || rest.work) return;
  if (rest.paused != null) { rest.endAt = Date.now() + rest.paused; delete rest.paused; try { localStorage.setItem(REST_KEY, JSON.stringify(rest)); } catch {} runRest(); }
  else { rest.paused = Math.max(1000, rest.endAt - Date.now()); clearInterval(restTick); try { localStorage.setItem(REST_KEY, JSON.stringify(rest)); } catch {} renderRest(); }
  haptic();
}
function runRest() {
  clearInterval(restTick);
  renderRest();
  if (rest?.paused != null) return;
  restTick = setInterval(() => {
    if (!rest) return clearInterval(restTick);
    if (Date.now() >= rest.endAt) {
      if (rest.work && workDone) {
        const cb = workDone;
        workDone = null; rest = null; clearInterval(restTick);
        try { localStorage.removeItem(REST_KEY); } catch {}
        renderRest(); // clears the resting state, so Prev and Next come back
        beep(); haptic([200, 100, 200]);
        cb();
        return;
      }
      beep();
      haptic([200, 100, 200]);
      toast('Rest over. Next set.');
      stopRest();
    } else renderRest();
  }, 250);
}
function renderRest() {
  const el = $('#rest');
  const paused = rest?.paused != null;
  if (!rest || (!paused && Date.now() >= rest.endAt)) { el.hidden = true; document.body.classList.remove('resting'); return; }
  const left = Math.ceil((paused ? rest.paused : rest.endAt - Date.now()) / 1000);
  el.classList.toggle('paused', paused);
  $('#rest-pause').setAttribute('aria-label', paused ? 'Resume rest' : 'Pause rest');
  $('#rest-pause').hidden = false;
  $('#rest-glyph-pause').style.display = paused ? 'none' : '';
  $('#rest-glyph-play').style.display = paused ? '' : 'none';
  el.hidden = false;
  document.body.classList.add('resting');
  document.body.classList.toggle('rest-mini', !['today', 'exercise'].includes(ui.tab));
  $('#rest-time').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('#rest-label').textContent = paused ? 'Paused' : rest.label || 'Rest';
  $('#rest-bar').style.width = `${Math.max(0, Math.min(100, (left / rest.total) * 100))}%`;
  // The plate's ring drains: blue, then yellow, green, and red for the last ten seconds.
  const ring = $('#rest-ring');
  ring.setAttribute('stroke-dashoffset', String(144.51 * (1 - Math.max(0, Math.min(1, left / rest.total)))));
  ring.setAttribute('stroke', left > 60 ? '#1f5fbf' : left > 30 ? '#f2c21b' : left > 10 ? '#1d8a4e' : '#d3232e');
}

// ---------- Screen wake lock ----------
// Keeps the screen on during a workout so the rest timer stays visible and can beep.

let wakeLock = null;
async function keepAwake() {
  try {
    if (!db?.activeSession || document.hidden || wakeLock || !navigator.wakeLock) return;
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch { wakeLock = null; }
}
function releaseAwake() {
  try { wakeLock?.release(); } catch {}
  wakeLock = null;
}

// ---------- Session ----------

function sessionFor(day) {
  const s = db.activeSession;
  return s && s.day === day ? s : null;
}

function isDeloadFor(day) {
  const s = sessionFor(day);
  if (s) return s.isDeload;
  const k = `${todayStr()}:${day}`;
  if (k in ui.deloadOverride) return ui.deloadOverride[k];
  return weekInfo(db).isDeload;
}

function newSet(weight, reps) {
  return { weight: weight ?? null, reps, rir: null, done: false, pain: false };
}

// How a move is measured: your Reps/Time choice for it, then the plan's, as long as the
// exercise allows it (a swapped-in stretch is timed even if the drill it replaced counted reps).
function metricOf(item) {
  const ex = db.exercises[item.exerciseId];
  const allowed = ex?.modes?.length ? ex.modes : [ex?.metric || 'reps'];
  if (ex?.metricPref && allowed.includes(ex.metricPref)) return ex.metricPref;
  if (item.metric && allowed.includes(item.metric)) return item.metric;
  return allowed[0];
}
const DEFAULT_TARGET = { time: 30, reps: 10, distance: 200, cal: 10 };
// The planned target, unless it was set for a different measure.
const targetOf = (item, metric) => (item.metric === metric || (!item.metric && metric === (db.exercises[item.exerciseId]?.metric || 'reps')) ? item.target : null) ?? DEFAULT_TARGET[metric];

function makeEntry(item, isDeload) {
  const metric = metricOf(item);
  if (metric !== 'reps' || db.exercises[item.exerciseId]?.category === 'conditioning') {
    // Conditioning: sets are rounds measured in time, distance, calories or reps.
    const n = isDeload ? deloadDose(db, item).sets : item.sets;
    const key = METRIC_FIELDS[metric][0][0];
    const target = targetOf(item, metric);
    return {
      uid: item.uid, exerciseId: item.exerciseId, group: item.group, repMin: item.repMin, repMax: item.repMax,
      restSec: item.restSec, metric, target, phase: item.phase, dropSet: false, pain: false, painFree: false,
      sets: Array.from({ length: n }, () => ({ [key]: target ?? null, rir: null, done: false, pain: false })),
    };
  }
  const t = targetsFor(db, item, isDeload);
  // Prefill with a weight this gym can actually load.
  const weight = t.weight == null ? null : roundToGym(db.exercises[item.exerciseId], t.weight, activeGym(db));
  return {
    uid: item.uid,
    exerciseId: item.exerciseId,
    group: item.group,
    repMin: item.repMin,
    repMax: item.repMax,
    restSec: t.restSec ?? item.restSec,
    scheme: t.scheme !== 'double' ? t.scheme : undefined,
    ...(item.warm?.length ? { warm: item.warm.map((w) => ({ ...w, done: false })) } : {}),
    ...(t.maxTest ? { maxTest: true, warm: t.warm.map((w) => ({ ...w, done: false })) } : {}),
    ...(t.ratios ? { ratios: t.ratios } : {}),
    ...(t.fixedLadder ? { fixedLadder: true } : {}),
    dropSet: false,
    pain: false,
    painFree: false,
    // Percentage cycles, top sets and pyramids plan each set's weight; the other schemes repeat one weight.
    sets: t.setWeights
      ? t.setWeights.map((w, i) => newSet(roundToGym(db.exercises[item.exerciseId], w, activeGym(db)), t.setReps[i]))
      : Array.from({ length: t.sets }, () => newSet(weight, t.reps)),
  };
}

// Add entries for exercises added to the plan after the workout started.
function syncSession(session, items) {
  if (session.freestyle) return;
  let changed = false;
  for (const item of items) {
    if (session.entries[item.uid] || session.removed?.includes(item.uid)) continue;
    session.entries[item.uid] = makeEntry(item, session.isDeload);
    // A warm-up added mid-workout goes first (after any warm-up already there); the rest go last.
    if (item.phase === 'warmup') {
      let at = 0;
      while (at < session.order.length && session.entries[session.order[at]]?.phase === 'warmup') at++;
      session.order.splice(at, 0, item.uid);
    } else session.order.push(item.uid);
    changed = true;
  }
  if (changed) persist();
}

// A freestyle session starts empty (travel days, unplanned workouts); exercises are added as you go.
function startSession(day, freestyle = false) {
  const isDeload = freestyle ? false : isDeloadFor(day);
  const items = freestyle ? [] : plannedFor(day);
  const entries = {};
  for (const item of items) entries[item.uid] = makeEntry(item, isDeload);
  db.activeSession = {
    id: `s${Date.now()}`,
    date: todayStr(),
    day,
    startedAt: Date.now(),
    isDeload,
    freestyle,
    order: items.map((i) => i.uid),
    entries,
  };
  keepAwake();
  persist();
  return db.activeSession;
}

function ensureSession(day) {
  const s = sessionFor(day);
  if (s) return s;
  if (db.activeSession) {
    toast(`Finish or discard the ${DAY_NAMES[db.activeSession.day]} workout first.`);
    return null;
  }
  return startSession(day);
}

// Superset rest: start only once every member of the group has finished this round.
const nextGroupSize = (session, uid) => session.order.filter((u) => groupNum(session.entries[u].group) === groupNum(session.entries[uid].group)).length;

// Where to go after logging a set in a superset or circuit: the next exercise in this round,
// then (after the rest) the first exercise with a set left in the next round. Exercises with
// fewer sets drop out of later rounds. When the whole group is done: the next exercise after it.
function nextInCircuit(session, uid, idx) {
  const entry = session.entries[uid];
  const g = groupNum(entry.group);
  const members = session.order.filter((u) => groupNum(session.entries[u].group) === g && !session.entries[u].pain);
  if (members.length < 2) return null;
  const open = (u, r) => { const s = session.entries[u].sets[r]; return !!s && !s.done && !s.pain; };
  const pos = members.indexOf(uid);
  for (let k = pos + 1; k < members.length; k++) if (open(members[k], idx)) return { uid: members[k], round: idx, sameRound: true };
  const rounds = Math.max(...members.map((u) => session.entries[u].sets.length));
  for (let r = idx + 1; r < rounds; r++) for (const u of members) if (open(u, r)) return { uid: u, round: r };
  // Anything skipped earlier in the group.
  for (const u of members) { const r = session.entries[u].sets.findIndex((s) => !s.done && !s.pain); if (r >= 0) return { uid: u, round: r }; }
  // Group finished: the next exercise in the workout with sets left.
  const last = Math.max(...members.map((u) => session.order.indexOf(u)));
  const after = session.order.slice(last + 1).find((u) => { const e = session.entries[u]; return !e.pain && e.sets.some((s) => !s.done); });
  return after ? { uid: after, round: 0, groupDone: true } : { groupDone: true, end: true };
}

// When an exercise (or every exercise in its superset/circuit) is finished, it moves up to just
// before the first unfinished one in the same section, so what's left is always below what's done.
// Warm-up, workout and cool-down are reordered separately.
function settleDone(session, uid) {
  const e = session.entries[uid];
  if (!e) return;
  const phaseOf = (u) => session.entries[u]?.phase || 'main';
  const done = (u) => { const x = session.entries[u]; return !x || x.pain || x.sets.every((st) => st.done); };
  const g = groupNum(e.group);
  const members = session.order.filter((u) => groupNum(session.entries[u]?.group) === g && phaseOf(u) === phaseOf(uid));
  if (!members.every(done)) return;
  const firstOpen = session.order.find((u) => phaseOf(u) === phaseOf(uid) && !members.includes(u) && !done(u));
  if (!firstOpen || session.order.indexOf(members[0]) < session.order.indexOf(firstOpen)) return;
  session.order = session.order.filter((u) => !members.includes(u));
  session.order.splice(session.order.indexOf(firstOpen), 0, ...members);
}

function maybeRest(session, uid, setIndex) {
  const entry = session.entries[uid];
  const g = groupNum(entry.group);
  const members = session.order.map((u) => session.entries[u]).filter((e) => groupNum(e.group) === g);
  const roundDone = members.every((m) => m.pain || setIndex >= m.sets.length || m.sets[setIndex].done);
  if (!roundDone) return;
  // Exercise (or the whole superset/circuit) finished: no rest, straight on to the next thing.
  if (members.every((m) => m.pain || m.sets.every((x) => x.done))) { stopRest(); return; }
  const allDone = session.order.every((u) => {
    const e = session.entries[u];
    return e.pain || e.sets.every((s) => s.done);
  });
  if (allDone) { stopRest(); return; }
  const sec = Math.max(...members.map((m) => m.restSec || 0));
  const nx = members.length > 1 ? nextInCircuit(session, uid, setIndex) : null;
  const nextEx = nx?.uid ? db.exercises[session.entries[nx.uid].exerciseId] : null;
  const label = nextEx ? `Rest · next: ${nextEx.name}, set ${nx.round + 1}` : members.length > 1 ? `Rest · round ${setIndex + 1} done` : 'Rest';
  startRest(sec, label);
}

function prefillFollowing(entry, fromIdx) {
  if (entry.fixedLadder || entry.scheme === 'wave') return; // each set has its own planned weight
  const src = entry.sets[fromIdx];
  const ex = db.exercises[entry.exerciseId];
  const st = getState(db, entry.exerciseId);
  for (let j = fromIdx + 1; j < entry.sets.length; j++) {
    const s = entry.sets[j];
    if (s.done) continue;
    if (entry.dropSet) {
      s.weight = Math.max(0, src.weight - 10 * (j - fromIdx));
      if (st.last?.reps[j]) s.reps = st.last.reps[j];
    } else s.weight = followWeight(entry, ex, src.weight, fromIdx, j);
  }
}

// Weight for a later set when an earlier one changes: same weight, or the planned ratio
// for top-set and pyramid schemes (back-offs ~90%, each pyramid step ~10% lighter).
function followWeight(entry, ex, w, from, j) {
  if (!entry.ratios || entry.ratios[from] == null || entry.ratios[j] == null) return w;
  return roundToGym(ex, (w * entry.ratios[j]) / entry.ratios[from], activeGym(db));
}

function resumeSession(s = db.activeSession) {
  if (!s?.pausedAt) return;
  s.pausedMs = (s.pausedMs || 0) + (Date.now() - s.pausedAt);
  delete s.pausedAt;
  keepAwake();
}

function logSet(uid, idx, vals) {
  document.body.classList.remove('typing');
  const session = sessionFor(ui.day);
  resumeSession(session); // logging a set picks the workout back up
  const entry = session.entries[uid];
  Object.assign(entry.sets[idx], vals, { done: true });
  const set = entry.sets[idx];
  const lx = db.exercises[entry.exerciseId];
  const lifting = lx && !entry.metric && lx.category !== 'conditioning' && !lx.noLoad && set.type !== 'w' && set.weight > 0 && set.reps > 0 && set.reps <= 10;
  // A new best: this set's estimate beats the best before this workout (history only).
  if (lifting && !session.isDeload) {
    const before = liftMax(db, [entry.exerciseId], { factor: 1 })?.v || 0;
    const sessionBest = Math.max(0, ...entry.sets.filter((x, i) => i !== idx && x.best).map((x) => setMax(x.weight, x.reps, x.rir)));
    const now = setMax(set.weight, set.reps, set.rir);
    if (before > 0 && now > before + 0.5 && now > sessionBest) { entry.sets.forEach((x) => { delete x.best; }); set.best = true; }
  }
  // Ask how many reps were left, unless it's already set or turned off.
  ui.rirAsk = lifting && set.rir == null && db.settings.askRir !== false ? { uid, idx, at: Date.now() } : null;
  if (ui.rirAsk) setTimeout(() => { if (ui.rirAsk?.uid === uid && ui.rirAsk.idx === idx && Date.now() - ui.rirAsk.at >= 7900) { ui.rirAsk = null; render(); } }, 8000);
  prefillFollowing(entry, idx);
  persist();
  haptic();
  maybeRest(session, uid, idx);
  settleDone(session, uid);
  persist();
  render();
  const row = document.querySelector(`.set-row[data-uid="${uid}"][data-i="${idx}"]`);
  if (row) { const c = set.best ? 'flash-best' : 'flash'; row.classList.remove(c); void row.offsetWidth; row.classList.add(c); setTimeout(() => row.classList.remove(c), set.best ? 1600 : 800); }
  if (set.best) { haptic(); setTimeout(haptic, 120); }
  // On the exercise screen, move through the superset/circuit automatically, after a short beat
  // so the logged set registers before the next exercise slides in.
  if (ui.tab === 'exercise' && ui.exUid === uid && db.settings.autoAdvance !== false) {
    const nx = nextInCircuit(session, uid, idx);
    if (nx?.uid) {
      clearTimeout(logSet.adv);
      const go = () => {
        if (ui.tab !== 'exercise' || ui.exUid !== uid || db.activeSession !== session) return;
        ui.backUid = uid;
        ui.exUid = nx.uid;
        window.scrollTo(0, 0);
        const name = db.exercises[session.entries[nx.uid]?.exerciseId]?.name || 'next exercise';
        toast(nx.groupDone ? `${linkLabel(nextGroupSize(session, uid))} done. Next: ${name}` : `${nx.sameRound ? 'Next' : 'After the rest'}: ${name}, set ${nx.round + 1}`);
        render();
      };
      logSet.go = go;
      logSet.adv = setTimeout(() => { logSet.go = null; go(); }, ui.rirAsk ? 3000 : set.best ? 1500 : 550);
    }
  }
}

function saveEntrySets(e) {
  return e.sets.filter((x) => x.done || x.pain).map((x) => {
    const o = { weight: x.weight, reps: x.reps };
    for (const k of ['time', 'dist', 'cal']) if (x[k] != null) o[k] = x[k];
    if (x.rir != null) o.rir = x.rir;
    if (x.type) o.type = x.type;
    if (x.pain) o.pain = true;
    return o;
  });
}

// Whether a muscle this exercise mainly trains is already at the top of its weekly target.
function weeklyCapReached(exId) {
  const rx = db.profile?.rx;
  if (!rx?.weekly) return false;
  const ws = weeklySets(db, db.plan);
  return db.exercises[exId].primary.some((m) => (ws[m] || 0) >= volumeTarget({ weekly: rx.weekly, includePhysique: rx.includePhysique }, m)[1]);
}

// A workout finished today can be reopened (until midnight), unless another one is under way.
function canReopen(id) {
  const lf = db.lastFinish;
  return !!lf && lf.date === todayStr() && !db.activeSession && (!id || lf.id === id) && db.sessions.some((x) => x.id === lf.id);
}

function finishWorkout() {
  const s = db.activeSession;
  if (!s) return;
  resumeSession(s);
  const finishedAt = Date.now();
  // Everything finishing changes, so "Resume workout" can put it all back (same day only).
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const reopen = { active: clone(s), state: clone(db.state), plan: clone(db.plan), week: clone(db.week), event: clone(db.event), recoveryAdjust: clone(db.recoveryAdjust) };
  const results = [];
  const entries = [];
  const stateBefore = {}; // lets a later edit of this workout redo the progression math
  const prs = [];
  for (const uid of s.order) {
    const e = s.entries[uid];
    const ex = db.exercises[e.exerciseId];
    if (!(e.exerciseId in stateBefore)) stateBefore[e.exerciseId] = db.state[e.exerciseId] ? JSON.parse(JSON.stringify(db.state[e.exerciseId])) : null;
    if (!s.isDeload && !e.metric && ex.category !== 'conditioning') for (const pr of detectPRs(db, { ...e, sets: e.sets.filter((x) => x.done && x.type !== 'w') }, finishedAt)) prs.push({ exerciseId: e.exerciseId, name: ex.name, ...pr });
    if (e.metric || ex.category === 'conditioning') {
      const metric = e.metric || ex.metric || 'reps';
      const done = e.sets.filter((x) => x.done);
      const sc = condScore(metric, done);
      results.push({ exerciseId: e.exerciseId, name: ex.name, status: done.length ? 'logged' : 'skipped', group: e.group, message: `${done.length} ${done.length === 1 ? 'round' : 'rounds'}${sc && !sc.weak ? ` · ${sc.label}` : ''}` });
      // Conditioning records: best average time over the same distance, most calories or reps.
      if (sc && !sc.weak && ex.pattern !== 'mobility') {
        const hist = condHistory(db, e.exerciseId, metric, e.target, finishedAt);
        if (hist.length) {
          const best = hist.reduce((a, h) => (sc.lower ? Math.min(a, h.score.value) : Math.max(a, h.score.value)), hist[0].score.value);
          if (sc.lower ? sc.value < best - 0.05 : sc.value > best) prs.push({ exerciseId: e.exerciseId, name: ex.name, type: 'conditioning', text: `${sc.label}, best yet (was ${sc.lower ? `${best.toFixed(1)} s` : `${Math.round(best)} ${sc.unit}`})` });
        }
      }
    } else {
      const working = e.sets.filter((x) => x.type !== 'w');
      const { result, state } = evaluate(db, working.length ? { ...e, sets: working } : e, s);
      if (state) db.state[e.exerciseId] = state;
      results.push({ ...result, group: e.group });
    }
    const sets = saveEntrySets(e);
    if (sets.length) {
      entries.push({
        uid, exerciseId: e.exerciseId, name: ex.name, group: e.group, repMin: e.repMin, repMax: e.repMax,
        dropSet: e.dropSet || undefined, pain: e.pain || undefined, painFree: e.painFree || undefined,
        excluded: e.pain || (s.isDeload && !e.maxTest) || undefined, sets, metric: e.metric || undefined, target: e.target ?? undefined, rpe: e.rpe ?? undefined,
        feedback: e.feedback || undefined, joint: e.joint || undefined, note: e.note || undefined, maxTest: e.maxTest || undefined,
      });
    }
  }
  // A 5K time trial or race in an event plan updates its paces.
  const trial = recordRun(db, { date: s.date, entries: s.order.map((u) => s.entries[u]).filter(Boolean) });
  if (trial) setTimeout(() => toast(`Paces updated from your ${trial.m >= 5000 && trial.m <= 5001 ? '5K' : 'race'}: ${Math.floor(trial.sec / 60)}:${String(Math.round(trial.sec % 60)).padStart(2, '0')}.`), 1200);
  const saved = {
    id: s.id, date: s.date, day: s.day, isDeload: s.isDeload, freestyle: s.freestyle || undefined,
    startedAt: s.startedAt, finishedAt, pausedMs: s.pausedMs || undefined, entries, results, prs, stateBefore,
  };
  const o = !s.freestyle ? weekOverride(db, s.day) : null;
  if (o?.from) saved.templates = o.from;
  // Split day: the second half becomes the day's workout.
  if (o?.later?.length) { o.items = o.later; delete o.later; o.name = `${o.name} (part 2)`; }
  saved.adjustments = applyCheckins(db, saved, weeklyCapReached);
  // Conditioning work counts toward the week's cardio minutes.
  const isCond = (e) => db.exercises[e.exerciseId]?.category === 'conditioning';
  const light = (e) => ['mobility', 'prehab'].includes(db.exercises[e.exerciseId]?.pattern);
  // Warm-up and cool-down drills inside a lifting workout don't count as cardio.
  const condEntries = entries.filter((e) => isCond(e) && (!light(e) || entries.every(isCond)));
  if (condEntries.length) {
    const all = entries.reduce((a, e) => a + e.sets.length, 0);
    const cond = condEntries.reduce((a, e) => a + e.sets.length, 0);
    const minutes = Math.max(1, Math.round(((finishedAt - s.startedAt) / 60000) * (cond / Math.max(1, all))));
    // Label it by what it was: recovery work, easy running, or hard conditioning.
    const ids = condEntries.map((e) => e.exerciseId);
    const pats = condEntries.map((e) => db.exercises[e.exerciseId]?.pattern);
    const cardioId = pats.every((p) => p === 'mobility') ? 'mobility' : ids.every((id) => id === 'run-easy' || id === 'run-long') ? 'zone2-run' : 'conditioning';
    db.cardio.push({ id: `c${finishedAt}`, date: s.date, ts: finishedAt, cardioId, minutes, note: 'From workout', fromWorkout: true });
  }
  syncStreak(db);
  // A tested max checks the estimate it replaces (docs/ESTIMATES.md).
  for (const e of saved.entries || []) {
    if (!e.maxTest || e.pain) continue;
    const top = e.sets.filter((x) => x.done !== false && !x.pain && x.type !== 'w' && x.reps >= 1 && x.weight > 0).reduce((a, x) => (x.weight > (a?.weight || 0) ? x : a), null);
    if (top) recordCheck(db, e.exerciseId, top.weight, saved.date, saved.id);
  }
  // Tuning records (docs/TUNING.md), kept on the phone; sent only when sharing is on.
  try { tuneOnFinish(db, s, saved, stateBefore); } catch {}
  setTimeout(sendChecks, 1500);
  const goalBefore = getGoal(db).on ? goalProgress(db) : null;
  db.sessions.push(saved);
  if (goalBefore) { const hit = goalHit(goalBefore, goalProgress(db)); if (hit) saved.goalHit = hit; }
  db.lastFinish = { id: saved.id, date: s.date, finishedAt, reopen };
  db.activeSession = null;
  persist();
  stopRest();
  releaseAwake();
  ui.summaryId = saved.id;
  ui.summaryFresh = true;
  ui.tab = 'summary';
  render();
  cloud.auto('workout');
}


setInterval(() => { const el = document.getElementById('wb-time'); if (el && !el.dataset.paused) el.textContent = fmtElapsed(Date.now() - +el.dataset.start); }, 1000);



// ---------- Train: today's finished workout ----------
function doneTodayCard(day) {
  const done = db.sessions.filter((x) => x.date === todayStr() && x.day === day);
  if (!done.length) return '';
  const s = done[done.length - 1];
  const prs = s.prs?.length || 0;
  return `<button class="done-card" data-a="summary" data-id="${s.id}"><span class="done-check" aria-hidden="true">${icon('check')}</span><span class="grow"><b>Done today</b><span class="pick-sub">${Math.round(workoutMinutes(s))} min · ${s.entries.reduce((a, e) => a + e.sets.length, 0)} sets${prs ? ` · ${prs} record${prs === 1 ? '' : 's'}` : ''}</span></span>${icon('right', 'chev')}</button>`;
}

// ---------- Train: an exercise skipped three times running ----------
// The season's end date has passed: offer to move the plan to the off-season.
function seasonBanner() {
  if (!seasonDue(db)) return '';
  return `<div class="slim-banner review-card"><button class="grow banner-main" data-a="season-switch"><span class="dot" aria-hidden="true"></span><span><b>Season over?</b> Switch to off-season</span></button><button class="icon-btn subtle" data-a="season-later" aria-label="Not yet">${icon('x')}</button></div>`;
}

function skippedPrompt(day) {
  const plan = db.plan[day];
  if (!plan?.items?.length) return '';
  const recent = db.sessions.filter((x) => x.day === day && !x.freestyle).slice(-3);
  if (recent.length < 3) return '';
  const keep = db.settings.skipKeep || {};
  const it = plan.items.find((i) => !keep[i.uid] && db.exercises[i.exerciseId]?.category !== 'conditioning'
    && recent.every((x) => !x.entries.some((e) => e.uid === i.uid || e.exerciseId === i.exerciseId)));
  if (!it) return '';
  const name = db.exercises[it.exerciseId].name;
  return `<div class="slim-banner review-card stacked"><span class="grow banner-main"><span class="dot" aria-hidden="true"></span><span><b>Skipped ${esc(name)}</b> the last 3 times</span></span><button class="btn sm" data-a="swap" data-uid="${it.uid}">Swap</button><button class="btn sm" data-a="skip-remove" data-uid="${it.uid}">Remove</button><button class="icon-btn subtle" data-a="skip-keep" data-uid="${it.uid}" aria-label="Keep it">${icon('x')}</button></div>`;
}

// ---------- Quick start: three questions to a plan ----------
const QB_GOALS = {
  muscle: { label: 'Build muscle', goals: { strength: 2, hypertrophy: 5, physique: 2, stamina: 0, endurance: 1, fatLoss: 0 } },
  strength: { label: 'Get stronger', goals: { strength: 5, hypertrophy: 3, physique: 0, stamina: 0, endurance: 1, fatLoss: 0 } },
  fat: { label: 'Lose fat', goals: { strength: 2, hypertrophy: 3, physique: 1, stamina: 1, endurance: 2, fatLoss: 5 }, weightGoal: 'lose' },
  general: { label: 'Get fit overall', goals: { strength: 3, hypertrophy: 3, physique: 0, stamina: 2, endurance: 3, fatLoss: 1 } },
};
const QB_EQUIP = { gym: { label: 'Full gym', eq: ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'] }, db: { label: 'Dumbbells', eq: ['dumbbell', 'bodyweight'] }, bw: { label: 'Bodyweight', eq: ['bodyweight'] } };
// Plan builder, step 1: age, weight and height set the calorie and protein targets, so they're needed.
function aboutYouOk() {
  const p = ui.b.draft;
  const missing = [!(+p.age >= 13 && +p.age <= 100) && 'age', !(+p.weightLb > 60) && 'weight', !(+p.heightIn >= 48) && 'height'].filter(Boolean);
  if (missing.length) toast(`Add your ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} to continue.`);
  return !missing.length;
}

// About you, for starting weights (and calorie targets): body weight, with age and sex optional.
function aboutBlock() {
  const a = (ui.about ||= { weight: latestBodyweight(db) ? String(Math.round(toDisp(latestBodyweight(db)))) : '', age: db.about?.age || db.profile?.age || '', sex: db.about?.sex ?? db.profile?.sex ?? '' });
  return `<div class="field"><span>About you</span>
    <div class="grid2"><label class="field"><span class="small muted">Body weight (${wUnit()})</span><input id="ab-w" type="text" inputmode="decimal" value="${esc(a.weight)}" placeholder="${wUnit() === 'kg' ? 'e.g. 75' : 'e.g. 165'}"></label>
    <label class="field"><span class="small muted">Age (optional)</span><input id="ab-age" type="text" inputmode="numeric" value="${esc(String(a.age || ''))}" placeholder="e.g. 30"></label></div>
    <div class="segmented small-seg" role="radiogroup" aria-label="Sex">${[['', 'Prefer not to say'], ['female', 'Female'], ['male', 'Male']].map(([v, l]) => `<button class="${a.sex === v ? 'on' : ''}" data-a="about-sex" data-v="${v}" role="radio" aria-checked="${a.sex === v}">${l}</button>`).join('')}</div>
    <p class="muted small">Used to suggest starting weights for people like you. The app adjusts from what you lift.</p></div>`;
}
const readAbout = () => { const a = (ui.about ||= {}); const w = document.getElementById('ab-w'); if (w) a.weight = w.value.trim(); const g = document.getElementById('ab-age'); if (g) a.age = g.value.trim(); return a; };
// Saves the answers: body weight goes in the weight log; age, sex and experience in db.about.
function saveAbout(exp) {
  const a = readAbout();
  const lb = +fromDisp(a.weight);
  if (!(lb >= 60 && lb <= 700)) { toast('Add your body weight so starting weights fit you.'); document.getElementById('ab-w')?.focus(); return false; }
  const age = +a.age;
  db.about = { age: age >= 13 && age <= 100 ? age : null, sex: a.sex || '', exp: exp || 'beginner', weightLb: Math.round(lb) };
  const today = todayStr();
  db.bodyweight = (db.bodyweight || []).filter((b) => b.date !== today);
  db.bodyweight.push({ date: today, weight: Math.round(lb * 10) / 10 });
  return true;
}

// Ready-made plans for a quick start.
function openQuickStart() {
  const q = (ui.qb ||= { goal: 'muscle', exp: 'beginner', days: 3, equip: 'gym' });
  q.exp ||= 'beginner';
  openSheet(`<h2>Pick a plan</h2>
    <p class="muted small">Simple plans you can start today. Change days, exercises or time any time.</p>
    ${aboutBlock()}
    <div class="field"><span>Lifting experience</span><div class="segmented small-seg wrap-seg" role="radiogroup">${[['beginner', 'New to it'], ['intermediate', '1–3 years'], ['advanced', '3+ years']].map(([v, l]) => `<button class="${q.exp === v ? 'on' : ''}" data-a="qs-exp" data-v="${v}" role="radio" aria-checked="${q.exp === v}">${l}</button>`).join('')}</div></div>
    <div class="list-group">${Object.entries(QUICKSTARTS).map(([k, p]) => `<button class="list-row" data-a="qs-use" data-v="${k}"><span class="grow"><b>${esc(p.name)}</b><span class="pick-sub">${esc(p.where)} · ${esc(p.level)}</span><span class="pick-sub">${esc(p.desc)}</span></span>${icon('right', 'chev')}</button>`).join('')}</div>
    <button class="btn plain block" data-a="programs-open">Known programs: 5/3/1, GZCLP, Starting Strength…</button>`);
}

function openQuickBuild() {
  const q = (ui.qb ||= { goal: 'muscle', exp: 'beginner', days: 3, equip: 'gym' });
  q.exp ||= 'beginner';
  const seg = (k, opts) => `<div class="segmented small-seg wrap-seg" role="radiogroup">${opts.map(([v, l]) => `<button class="${String(q[k]) === String(v) ? 'on' : ''}" data-a="qb-set" data-k="${k}" data-v="${v}" role="radio" aria-checked="${String(q[k]) === String(v)}">${l}</button>`).join('')}</div>`;
  openSheet(`<h2>Build my plan</h2>
    <p class="muted small">A few quick questions. Everything can be fine-tuned later.</p>
    ${aboutBlock()}
    <div class="field"><span>Main goal</span>${seg('goal', Object.entries(QB_GOALS).map(([k, v]) => [k, v.label]))}</div>
    <div class="field"><span>Lifting experience</span>${seg('exp', [['beginner', 'New to it'], ['intermediate', '1–3 years'], ['advanced', '3+ years']])}</div>
    <div class="field"><span>Days a week</span>${seg('days', [2, 3, 4, 5, 6].map((n) => [n, n]))}</div>
    <div class="field"><span>Where you train</span>${seg('equip', Object.entries(QB_EQUIP).map(([k, v]) => [k, v.label]))}</div>
    <button class="btn primary block big" data-a="qb-go">Create my plan</button>
    <button class="btn plain block" data-a="qb-full">Answer more questions instead</button>`);
}

// Tested-max checks go to the pooled research (docs/ESTIMATES.md) unless turned off in Settings.
// No names: the server keeps a one-way code for the account, the exercise, the two numbers and context.
const shareChecks = () => db.settings.shareChecks !== false;
async function sendChecks() {
  if (account()?.token && db.settings.calibForget && navigator.onLine) { try { await api('/v2/calib/forget', {}, { auth: true }); delete db.settings.calibForget; persist(); } catch {} }
  if (!account()?.token || !shareChecks() || !navigator.onLine) return;
  const unsent = (db.calib || []).filter((k) => !k.sent && k.id);
  const recs = tuneUnsent(db);
  if (recs.length) {
    try {
      await api('/v2/tune', { records: recs.map(({ sent, ...r }) => r) }, { auth: true });
      recs.forEach((r) => { r.sent = true; });
      persist();
    } catch {}
  }
  if (!unsent.length) return;
  const sex = db.about?.sex || db.profile?.sex || null;
  const age = +(db.about?.age || db.profile?.age) || null;
  try {
    await api('/v2/calib', { checks: unsent.map((k) => ({ id: k.id, ex: k.exId, pred: k.pred, actual: k.actual, method: k.method, srcReps: k.srcReps, srcRir: k.srcRir, gapDays: k.gapDays, month: String(k.date).slice(0, 7) })), sex, ageBand: age ? Math.floor(age / 10) * 10 : null }, { auth: true });
    unsent.forEach((k) => { k.sent = true; });
    persist();
  } catch {}
}

// A program or quick start becomes the plan (the old one kept for "Switch back").
// Browser tests run on this computer: their fixture plan is fetched ahead so loading it is instant.
let testSample = null;
if (/^(127.0.0.1|localhost)$/.test(location.hostname)) import('./test-sample.js').then((m) => { testSample = m; }).catch(() => {});

function usePlanTemplate(id, p) {
  if (Object.keys(db.plan || {}).length) {
    safetySnapshot(db, `Before starting ${p.name}`);
    db.previousPlan = { plan: db.plan, dayModes: { ...db.settings.dayModes }, deloadEvery: db.settings.deloadEvery, savedAt: Date.now() };
  }
  const { plan, dayModes } = programPlan(id);
  for (const day of Object.values(plan)) day.items = day.items.filter((i) => db.exercises[i.exerciseId]);
  db.plan = plan; db.settings.dayModes = dayModes;
  if (p.progression) db.settings.progression = p.progression;
  if (p.focus) { db.blocks ||= {}; db.blocks.focus ||= {}; db.blocks.focus[blockInfo(db).index] = p.focus.filter((fid) => db.exercises[fid]); }
  db.settings.welcomed = true; db.settings.planSince = todayStr();
  persist();
}

// ---------- First time on a lift: find a working weight from one set ----------
function openBaseFind(uid) {
  const item = todayItems(ui.day).find((i) => i.uid === uid);
  if (!item) return;
  openSheet(`<h2>Find your weight</h2>
    <p class="small">Do one set of ${item.ex.name.toLowerCase()} at a weight you could lift about 10 times, stopping with a couple of reps left. Then enter it here.</p>
    <div class="grid2"><div class="field"><span>Weight (${wUnit()})</span><input id="bf-w" type="text" inputmode="decimal" placeholder="e.g. ${wUnit() === 'kg' ? '40' : '95'}"></div>
    <div class="field"><span>Reps you did</span><input id="bf-r" type="text" inputmode="numeric" placeholder="e.g. 10"></div></div>
    <button class="btn primary block big" data-a="base-set" data-uid="${uid}">Set my weights</button>
    <p class="muted small">The app estimates your max from that set and picks a weight for ${item.repMin} reps with about 2 in reserve.</p>`);
}

// ---------- Exercise photos ahead of time (they're cached when fetched) ----------
function prefetchImages() {
  try {
    const stamp = localStorage.getItem('lift.imgPrefetch');
    if (stamp === todayStr() || !navigator.onLine) return;
    localStorage.setItem('lift.imgPrefetch', todayStr());
  } catch { return; }
  const ids = new Set(Object.values(db.plan).flatMap((d) => (d?.items || []).flatMap((i) => [i.exerciseId, ...(i.variants || [])])));
  const urls = [...ids].flatMap((id) => (EX_INFO[id]?.images || []).slice(0, 2));
  let i = 0;
  const next = () => { if (i >= urls.length) return; fetch(urls[i++], { mode: 'no-cors' }).catch(() => {}).finally(() => setTimeout(next, 150)); };
  setTimeout(next, 4000);
}

// ---------- Numbers count up on a fresh summary ----------
// This week's rings fill from empty each time Progress opens.
function fillRings() {
  if (reduceMotion.matches || db.settings.motion === 'calm') return;
  const rings = [...document.querySelectorAll('.week-rings .ring-fg')];
  const to = rings.map((r) => r.getAttribute('stroke-dasharray'));
  rings.forEach((r) => { r.style.transition = 'none'; r.setAttribute('stroke-dasharray', `0 ${to[rings.indexOf(r)].split(' ')[1]}`); });
  void document.body.offsetWidth;
  requestAnimationFrame(() => rings.forEach((r, i) => { r.style.transition = 'stroke-dasharray 0.9s cubic-bezier(0.2, 0.8, 0.2, 1)'; r.setAttribute('stroke-dasharray', to[i]); }));
}

function countUp() {
  if (reduceMotion.matches) return;
  for (const el of document.querySelectorAll('[data-count]:not([data-counted])')) {
    el.dataset.counted = '1';
    const to = +el.dataset.count;
    if (!(to > 0)) continue;
    const from = +el.dataset.from || 0;
    const ms = el.dataset.from ? 1100 : 700;
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = 1 - (1 - k) ** 3; el.textContent = Math.round(from + (to - from) * e).toLocaleString(); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}

// ---------- Weekly review ----------
// Early in a new week (first three days), a card offers last week's review until it's opened.
function reviewCard() {
  const start = lastWeekStart();
  if (db.settings.reviewSeen === start || weekPos(dayKeyOf(todayStr())) > 2) return '';
  const r = weekReview(db, start);
  if (!r.sessions) return '';
  const n = r.items.filter((x) => x.action).length;
  return `<div class="slim-banner review-card"><button class="grow banner-main" data-a="rv-open"><span class="dot" aria-hidden="true"></span><b>Last week</b> · ${n ? `${n} suggestion${n === 1 ? '' : 's'}` : `${r.lifts ?? r.sessions} of ${r.planned || r.sessions} workouts`}</button><button class="icon-btn subtle" data-a="rv-dismiss" aria-label="Dismiss">${icon('x')}</button></div>`;
}

function openReview() {
  const r = weekReview(db);
  ui.rv = r;
  db.settings.reviewSeen = r.start; persist();
  const fmt = (d) => parseDate(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const max = Math.max(...r.bars.map((b) => Math.max(b.sets, b.hi)), 1);
  const bar = (b) => {
    const state = b.sets < b.lo ? 'under' : b.sets > b.hi * 1.15 ? 'over' : 'ok';
    return `<div class="vbar ${state}"><span class="vbar-name">${esc(b.name)}</span><span class="vbar-track"><i class="vbar-band" style="left:${(b.lo / max) * 100}%;width:${((b.hi - b.lo) / max) * 100}%"></i><i class="vbar-fill" style="width:${Math.min(100, (b.sets / max) * 100)}%"></i></span><b class="num">${b.sets}</b></div>`;
  };
  openSheet(`<h2>Last week</h2>
    <p class="muted small">${fmt(r.start)}–${fmt(r.end)} · ${r.sessions ? `${r.lifts ?? r.sessions} of ${r.planned || r.sessions} workouts` : 'No workouts logged'}</p>
    ${r.items.length ? (() => {
      // The three that matter most first; the rest one tap away.
      const item = (x, i) => `<div class="rv-item ${x.kind}"><b>${esc(x.title)}</b><p class="small muted">${esc(x.text)}</p>${x.action ? `<button class="btn sm" data-a="rv-apply" data-i="${i}">${esc(x.action.label)}</button>` : ''}</div>`;
      const all = r.items.map(item);
      return all.slice(0, 3).join('') + (all.length > 3 ? `<details class="more-hist"><summary>See all ${all.length} suggestions</summary>${all.slice(3).join('')}</details>` : '');
    })()
      : r.sessions ? '<p class="small">Nothing to change: every muscle was in its range.</p>' : ''}
    ${r.bars.length ? `<h3 class="sheet-h">Sets per muscle ${helpBtn()}</h3><p class="help-text" hidden>Hard sets logged last week; assisting muscles count half. The shaded band is your target range. ${refChips(['schoenfeld2017vol', 'pelland2026'])}</p><div class="vbars">${r.bars.map(bar).join('')}</div>` : ''}`);
}

// ---------- Switch it up: rotate a lift through close variations ----------
// The same fields the plan editor uses (variants + rotate, or lock), edited from an exercise's sheet.
function varyField(it) {
  const base = it.variants?.[0] || it.exerciseId;
  const opts = similarExercises(db.exercises, base, 16).filter((x) => x.samePattern && isAvailable(db, x.ex)).slice(0, 8).map((x) => x.ex);
  if (!opts.length) return '';
  const sel = new Set(it.variants || [base]);
  const mode = it.lock ? 'lock' : it.rotate || 'auto';
  return `<div class="field"><span>Switch it up ${helpBtn()}</span><p class="help-text" hidden>Rotate this lift through close variations you pick, for example hammer curls one week and cross-body hammer curls the next. Each variation keeps its own weights and progress. Keep holds this exact exercise. Auto follows your variety setting.</p>
    <div class="segmented small-seg" role="radiogroup" aria-label="How often to switch">${[['auto', 'Auto'], ['lock', 'Keep'], ['week', 'Weekly'], ['block', 'Each block'], ['workout', 'Each workout']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="xv-rot" data-uid="${it.uid}" data-v="${v}" role="radio" aria-checked="${mode === v}">${l}</button>`).join('')}</div>
    ${mode === 'lock' || mode === 'auto' ? '' : `<div class="chips wrap" aria-label="Variations">${[db.exercises[base], ...opts].map((e) => `<button class="chip ${sel.has(e.id) ? 'on' : ''}" data-a="xv-var" data-uid="${it.uid}" data-id="${e.id}" aria-pressed="${sel.has(e.id)}" ${e.id === base ? 'disabled' : ''}>${esc(e.name)}</button>`).join('')}</div>
    <p class="muted small">${sel.size > 1 ? `Rotating ${sel.size} variations.` : 'Pick at least one more to rotate with.'}</p>`}</div>`;
}

// ---------- Undo for list edits (move, link, unlink, remove) ----------
function listSnapshot() {
  const s = sessionFor(ui.day);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  if (s) return { day: ui.day, session: s.id, order: [...s.order], entries: clone(s.entries), removed: [...(s.removed || [])] };
  return { day: ui.day, plan: clone(db.plan[ui.day]), week: clone(db.week) };
}
function pushUndo() { (ui.undo ||= []).push(listSnapshot()); if (ui.undo.length > 30) ui.undo.shift(); }
function undoList() {
  const snap = ui.undo?.pop();
  if (!snap) return toast('Nothing to undo.');
  if (snap.session) {
    const s = sessionFor(snap.day);
    if (!s || s.id !== snap.session) return toast('That workout has ended, so it can\'t be undone.');
    // Order and links go back; sets logged since stay logged. Removed exercises come back.
    for (const [u, e] of Object.entries(snap.entries)) {
      if (s.entries[u]) { s.entries[u].group = e.group; s.entries[u].restSec = e.restSec; } else s.entries[u] = e;
    }
    s.order = [...snap.order, ...s.order.filter((u) => !snap.order.includes(u))];
    s.removed = snap.removed;
  } else {
    db.plan[snap.day] = snap.plan;
    if (snap.week === undefined) delete db.week; else db.week = snap.week;
  }
  persist(); render(); toast('Undone.');
}

// Where today's list lives: the workout once started, otherwise this week's version of the day
// (like every other edit before starting), so the weekly plan isn't changed. The week's version
// keeps a full list (base) beside the one trimmed to the time available: it follows the same
// order and links.
function editableList() {
  const session = sessionFor(ui.day);
  if (session) return { list: session.order.map((u) => session.entries[u]), save: (list) => { session.order = list.map((e) => e.uid); } };
  if (!db.plan[ui.day] && !weekOverride(db, ui.day)?.items) return { list: [], save: () => {} }; // nothing planned
  const o = draftDay(ui.day);
  return {
    list: o.items,
    save: (list) => {
      o.items = list;
      if (!o.base) return;
      const byUid = new Map(list.map((x) => [x.uid, x]));
      const kept = list.map((x) => o.base.find((b) => b.uid === x.uid)).filter(Boolean);
      kept.forEach((b) => { const x = byUid.get(b.uid); b.group = x.group; b.restSec = x.restSec; });
      // Ones left out for time go after, each on its own.
      let n = Math.max(0, ...list.map((x) => parseInt(groupNum(x.group), 10) || 0));
      const rest = o.base.filter((b) => !byUid.has(b.uid)).map((b) => { b.group = String(++n); return b; });
      o.base = [...kept, ...rest];
    },
  };
}

// The plan for the day open in Plan → Week.
function planDayList() {
  const plan = db.plan[ui.planDay];
  return { list: plan.items, save: (list) => { plan.items = list; } };
}

// Link the chosen exercises: they move together (to where the first one was) and share a slot.
function linkUids(uids, src = editableList()) {
  const { list, save } = src;
  const chosen = list.filter((x) => uids.includes(x.uid));
  if (chosen.length < 2) return;
  const prevKey = new Map(list.map((x) => [x, groupNum(x.group)]));
  const first = list.indexOf(chosen[0]);
  const rest = list.filter((x) => !uids.includes(x.uid));
  const before = list.slice(0, first).filter((x) => !uids.includes(x.uid)).length;
  const next = [...rest.slice(0, before), ...chosen, ...rest.slice(before)];
  relabel(next, (x) => (uids.includes(x.uid) ? 'link' : `g${prevKey.get(x)}`));
  save(next);
}

function unlinkUids(uids, src = editableList()) {
  const { list, save } = src;
  const prevKey = new Map(list.map((x) => [x, groupNum(x.group)]));
  relabel(list, (x) => (uids.includes(x.uid) ? `solo:${x.uid}` : `g${prevKey.get(x)}`));
  save(list);
}

// Day options: the less frequent controls live here instead of on the screen.
function openDayOptions() {
  const day = ui.day;
  const session = sessionFor(day);
  const isDeload = isDeloadFor(day);
  const isToday = day === dayKeyOf(todayStr());
  const go = (a, label, extra = '') => `<button class="list-row" data-a="${a}" ${extra}><span class="grow">${label}</span>${icon('right', 'chev')}</button>`;
  // Two groups: this workout, then everything else. Changing what a weekday is (lift, cardio,
  // rest) lives in Plan, since it applies every week.
  const today = [
    db.plan[day] && !session?.freestyle ? `<label class="list-row toggle"><span class="grow">Deload workout<span class="pick-sub">${esc(deloadText(db))}</span></span><input type="checkbox" data-a="deload-toggle" ${isDeload ? 'checked' : ''} ${session ? 'disabled' : ''}></label>` : '',
    canReopen() && db.lastFinish.reopen.active.day === day ? go('resume-finished', 'Resume finished workout') : '',
    !db.activeSession ? go('start-empty', 'Empty workout') : '',
    session ? go('leave-workout-view', 'Plan, food and progress') : '',
    !session && train.canTakeOff(day) ? go('day-off', `Can't make it ${isToday ? 'today' : `this ${FULL_DAY[day]}`}`, `data-day="${day}"`) : '',
    go('wk-open', 'Adjust week'),
    go('ev-choose', 'Race or meet'),
  ].filter(Boolean).join('');
  openSheet(`<h2>${FULL_DAY[day]}</h2>
    <h3 class="sheet-h">${isToday ? 'Today' : 'This workout'}</h3>
    <div class="list-group">${today}</div>
    <h3 class="sheet-h">More</h3>
    <div class="list-group">
      ${go('open-recovery', 'Muscle recovery')}
      ${go('pain-report', 'Log pain')}
      ${go('open-templates', 'Conditioning and recovery', `data-day="${day}"`)}
      ${go('goto-plan-day', `Change ${FULL_DAY[day]}s in Plan`, `data-day="${day}"`)}
      <button class="list-row" data-a="list-view-menu"><span class="grow">${db.settings.listView === 'full' ? 'Hide set tables in the list' : 'Show set tables in the list'}</span></button>
      ${go('open-settings', 'Settings')}
    </div>
    ${session ? '<div class="list-group"><button class="list-row danger-row" data-a="discard"><span class="grow">Discard this workout</span></button></div>' : ''}
    <button class="btn plain block" data-a="close-sheet">Done</button>`);
}

// Once a workout starts, the session's own order is the source of truth: swaps, added exercises
// and reordering all live there. Plan notes still show for exercises that match the plan.
function sessionItems(session, planItems) {
  const byUid = Object.fromEntries(planItems.map((i) => [i.uid, i]));
  return session.order.map((u) => {
    const e = session.entries[u];
    const ex = e && db.exercises[e.exerciseId];
    if (!ex) return null;
    const planned = byUid[u];
    let swappedFrom = null;
    if (e.parentUid) swappedFrom = db.exercises[e.swappedFrom]?.name || byUid[e.parentUid]?.ex.name || null;
    else if (planned && planned.exerciseId !== e.exerciseId) swappedFrom = planned.ex.name;
    return {
      uid: u, exerciseId: e.exerciseId, ex, group: e.group, repMin: e.repMin, repMax: e.repMax, restSec: e.restSec,
      sets: e.sets.length, note: planned && !swappedFrom ? planned.note : '', swappedFrom, extra: !!e.parentUid || !!e.added, swapChild: !!e.parentUid,
      metric: e.metric, target: e.target, phase: e.phase,
    };
  }).filter(Boolean);
}

// Reads as a sentence: 'Chest, front delts · also triceps'.
function muscleLine(ex) {
  const lower = (m) => (MUSCLES[m] || m).toLowerCase();
  const p = ex.primary.map(lower).join(', ');
  const s = ex.secondary.map(lower).join(', ');
  const line = p ? (s ? `${p} · also ${s}` : p) : 'no muscles set';
  return line[0].toUpperCase() + line.slice(1);
}

const REGION = {
  chest: 'push', 'front-delts': 'push', 'side-delts': 'push', triceps: 'push',
  lats: 'pull', 'upper-back': 'pull', 'rear-delts': 'pull', biceps: 'pull', traps: 'pull', forearms: 'pull',
  quads: 'legs', hamstrings: 'legs', glutes: 'legs', adductors: 'legs', abductors: 'legs', calves: 'legs',
  abs: 'core', obliques: 'core', 'lower-back': 'core', 'hip-flexors': 'core',
};
const regionOf = (ex) => REGION[ex.primary[0]] || 'core';
const GRIP = icon('grip');
const CHEVRON = icon('down');

// Everything a card needs, worked out once (also used by the details sheet).
// A short flag when an exercise loads a sore area (details and fixes are on the exercise screen).
function painNotice(ex, entry) {
  if (entry?.pain) return null;
  if (['mobility', 'prehab'].includes(ex.pattern)) return null; // warm-up and stretch drills are already the gentle option
  const p = pain.exercisePain(ex, pain.painMap());
  if (!p) return null;
  return [p.level === 3 ? 'bad' : 'warn', `${p.labels[0]}${p.labels.length > 1 ? ` and ${p.labels.length - 1} more` : ''}: ${p.verb}`, 'pain'];
}

const entry0MaxTest = (session, item) => !!session?.entries[item.uid]?.maxTest;
function cardModel(item, session, isDeload) {
  const ex = item.ex;
  const gym = activeGym(db);
  const metric = metricOf(item);
  if (metric !== 'reps' || ex.category === 'conditioning') {
    const entry = session?.entries[item.uid];
    const n = entry ? entry.sets.length : isDeload ? deloadDose(db, item).sets : item.sets;
    const key = METRIC_FIELDS[metric][0][0];
    const sets = entry ? entry.sets : Array.from({ length: n }, () => ({ [key]: item.target ?? null, done: false }));
    const notices = isAvailable(db, ex) ? [] : [['warn', `Not available at ${gym.name}. Swap it.`]];
    const pn = painNotice(ex, entry);
    if (pn) notices.push(pn);
    return { ex, gym, metric, t: { sets: n, weight: null, reps: item.target, st: getState(db, ex.id) }, target: null, entry, sets, notices, conditioning: true };
  }
  // A lift switched to a max test mid-workout keeps that label, whatever the plan says.
  const t0 = targetsFor(db, item, isDeload);
  const t = entry0MaxTest(session, item) ? { ...t0, aim: MAX_AIM, rir: null } : t0;
  const target = t.weight == null ? null : roundToGym(ex, t.weight, gym);
  const entry = session?.entries[item.uid];
  if (entry) t.sets = entry.sets.length;
  const sets = entry ? entry.sets : t.setWeights ? t.setWeights.map((w, i) => newSet(roundToGym(ex, w, gym), t.setReps[i])) : Array.from({ length: t.sets }, () => newSet(target, t.reps));
  const notices = [];
  if (!isAvailable(db, ex)) notices.push(['warn', db.exPrefs[ex.id] === 'never' ? 'Marked "never suggest". Swap it.' : `Not available at ${gym.name}. Swap it.`]);
  if (entry?.pain) notices.push(['bad', `Stopped for pain${ex.substitute ? ` · try ${ex.substitute}` : ''}`]);
  else if (t.painWarning) notices.push(['bad', 'Two pain flags in two weeks']);
  const pn = painNotice(ex, entry);
  if (pn) notices.push(pn);
  if (t.stalled) notices.push(['warn', 'No progress in 3 workouts']);
  return { ex, gym, t, target, entry, sets, notices };
}

// Details & options for one exercise: kept off the card so the card stays simple.
// The three-dot menu: a few plain actions. Details live one tap further in.
function openExMenu(uid) {
  const items = todayItems(ui.day);
  const item = items.find((x) => x.uid === uid);
  if (!item) return;
  const grp = groupsOf(items).find((g) => g.items.includes(item));
  const i = items.indexOf(item);
  const planIt = db.plan[ui.day]?.items.find((x) => x.uid === uid);
  const row = (a, ic, label, extra = '', cls = '') => `<button class="list-row ${cls}" data-a="${a}" data-uid="${uid}" ${extra}>${icon(ic)}<span class="grow">${label}</span></button>`;
  openSheet(`<h2>${esc(item.ex.name)}</h2>
    <div class="list-group menu">
      ${row('log-all', 'check', 'Complete all sets')}
      ${row('swap', 'swap', 'Swap exercise')}
      ${sessionFor(ui.day) && !sessionFor(ui.day).entries[uid]?.maxTest && item.ex.category !== 'conditioning' && item.ex.type !== 'bodyweight' && !item.ex.noLoad && (item.metric || item.ex.metric || 'reps') === 'reps' ? row('max-test', 'up', 'Test your max') : ''}
      ${grp?.linked ? row('unlink-one', 'x', 'Unlink') : i < items.length - 1 ? row('link-next', 'plus', 'Superset with next') : ''}
      ${planIt && item.ex.category !== 'conditioning' ? row('ex-lock', 'bookmark', planIt.lock ? 'Unlock exercise' : 'Lock exercise') : ''}
      ${row('ex-details', 'info', 'More info')}
      ${row('ex-remove', 'trash', 'Delete', '', 'danger-row')}
    </div>
    <button class="btn plain block" data-a="close-sheet">Cancel</button>`);
}

function openExerciseSheet(uid, focus) {
  const day = ui.day;
  const session = sessionFor(day);
  const isDeload = isDeloadFor(day);
  const items = todayItems(day);
  const item = items.find((i) => i.uid === uid);
  if (!item) return;
  const { ex, gym, t, target, entry, notices } = cardModel(item, session, isDeload);
  const info = EX_INFO[ex.id] || {};
  const barbell = ex.type?.startsWith('barbell');
  const firstCompound = items.find((i) => i.ex.category === 'compound' && i.ex.type !== 'bodyweight');
  const warm = t.warm || (db.settings.warmups && item === firstCompound && target ? warmupSets(ex, target, gym) : []);
  const rir = rirTarget(weekInfo(db));
  const i = session ? session.order.indexOf(uid) : items.indexOf(item);
  const count = session ? session.order.length : items.length;
  const aim = t.weight == null ? 'Pick a working weight to set your baseline'
    : t.aim ? t.aim : t.total ? `${t.reps}+ reps a set · beat ${t.total - 1} total` : `${t.reps} reps a set`;
  const row = (k, v) => (v ? `<div class="kv"><span>${k}</span><b>${v}</b></div>` : '');
  const lastUndone = entry && entry.sets.length > 1 && !entry.sets[entry.sets.length - 1].done;

  const planIt = db.plan[day]?.items.find((x) => x.uid === uid);
  const curGoal = planIt?.goal || '';
  const grpGoal = db.muscleGoals?.[groupOfMuscle(ex.primary[0])?.id];
  openSheet(`<h2>${esc(ex.name)}</h2>
    <p class="muted">${CATEGORIES[ex.category]} · ${TYPES[ex.type] || ex.type}${ex.needs?.length ? ` · needs ${ex.needs.map((k) => (GEAR_NAMES[k] || k).toLowerCase()).join(", ")}` : ""}</p>
    <p class="muted small">${esc(muscleLine(ex))}</p>
    ${planIt && ex.category !== 'conditioning' ? `<div class="field"><span>Goal ${helpBtn()}</span><p class="help-text" hidden>Strength: 3–6 reps on compounds, long rests. Size: 6–15 reps. Endurance: 15–25 reps, short rests. "Auto" follows ${grpGoal ? `your ${groupOfMuscle(ex.primary[0]).name.toLowerCase()} goal (${MGOALS[grpGoal].name.toLowerCase()})` : 'your plan'}.</p>
      <div class="segmented small-seg" role="radiogroup" aria-label="Goal for this exercise">${[['', 'Auto'], ...Object.entries(MGOALS).map(([k, v]) => [k, v.name])].map(([k, l]) => `<button class="${curGoal === k ? 'on' : ''}" data-a="set-exgoal" data-uid="${uid}" data-v="${k}" role="radio" aria-checked="${curGoal === k}">${l}</button>`).join('')}</div></div>` : ''}
    ${planIt && ex.category !== 'conditioning' ? varyField(planIt) : ''}
    ${ex.category !== 'conditioning' && (ex.metric || 'reps') === 'reps' ? `<div class="field"><span>Progression ${helpBtn()}</span><p class="help-text" hidden>How this lift moves forward. "Plan default" uses your plan's setting${ex.category === 'compound' ? ' (it applies to focus lifts)' : ''}; anything else here applies to this lift wherever it appears.</p>
      <select data-a="set-exprog" data-id="${ex.id}" aria-label="Progression for this exercise"><option value="">Plan default · ${esc(PROGRESSIONS[schemeFor(db, ex.id)]?.name && !ex.progression ? PROGRESSIONS[schemeFor(db, ex.id)].name : PROGRESSIONS[db.settings.progression || 'double'].name)}</option>${Object.entries(PROGRESSIONS).map(([k, v]) => `<option value="${k}" ${ex.progression === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select>
      ${ex.progression ? `<p class="muted small">${PROGRESSIONS[ex.progression].desc}</p>` : ''}</div>` : ''}
    ${notices.map(([c, m]) => `<p class="notice ${c}">${esc(m)}</p>`).join('')}

    <h3 class="sheet-h">Today</h3>
    <div class="kv-list">
      ${row('Target', `${t.sets} × ${item.repMin}–${item.repMax}${target != null ? ` at ${fmtW(target, ex)}` : ''}`)}
      ${row('Aim', aim)}
      ${row('Effort', t.rir || rir ? effort(t.rir || rir, 'done') : '')}
      ${row('Rest', item.restSec ? fmtRest(item.restSec) : '')}
      ${row('Plates', barbell && target ? plateText(target, gym) : '')}
      ${row('Last time', t.st.last ? fmtLast(t.st.last, ex) : '')}
    </div>
    ${[item.swappedFrom ? `Swapped in for ${esc(item.swappedFrom)} today.` : '', esc(item.note || ''), esc(ex.notes || '')].filter(Boolean).map((n) => `<p class="muted small">${n}</p>`).join('')}

    ${warm.length ? `<h3 class="sheet-h" id="warmup">Ramp-up sets</h3><div class="kv-list">${warm.map((w) => row(`${fmtW(w.weight, ex)} × ${w.reps}`, barbell ? plateText(w.weight, gym) : '&nbsp;')).join('')}</div>` : ''}

    ${info.cues ? `<h3 class="sheet-h">Form</h3><ul class="cues">${info.cues.split(' · ').map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
    <button class="list-row plain-row" data-a="ex-info" data-id="${ex.id}"><span class="grow">Photos, instructions and records</span>${icon('right', 'chev')}</button>

    <h3 class="sheet-h">Note for today</h3>
    <textarea id="ex-note" rows="2" placeholder="Seat height, grip, how it felt">${esc(entry?.note || '')}</textarea>
    <button class="btn block" data-a="ex-note-save" data-uid="${uid}">Save note</button>

    <div class="list-group">
      <button class="list-row" data-a="swap" data-uid="${uid}">${icon('swap')}<span class="grow">Swap exercise</span>${icon('right', 'chev')}</button>
      ${groupsOf(items).find((g) => g.items.includes(item))?.linked
        ? `<button class="list-row" data-a="unlink-one" data-uid="${uid}">${icon('x')}<span class="grow">Unlink</span></button>`
        : i < count - 1 ? `<button class="list-row" data-a="link-next" data-uid="${uid}">${icon('plus')}<span class="grow">Superset with next</span></button>` : ''}
      <button class="list-row" data-a="ex-move" data-uid="${uid}" data-v="-1" ${i <= 0 ? 'disabled' : ''}>${icon('up')}<span class="grow">Move up</span></button>
      <button class="list-row" data-a="ex-move" data-uid="${uid}" data-v="1" ${i >= count - 1 ? 'disabled' : ''}>${icon('arrowDown')}<span class="grow">Move down</span></button>
      ${lastUndone ? `<button class="list-row" data-a="remove-set" data-uid="${uid}">${icon('minus')}<span class="grow">Remove last set</span></button>` : ''}
      ${ex.rules?.dropSet ? `<label class="list-row toggle"><span class="grow">Drop sets<span class="pick-sub">Each set about ${wt(10)} lighter</span></span><input type="checkbox" data-a="dropset" data-uid="${uid}" ${entry?.dropSet ? 'checked' : ''}></label>` : ''}
      <button class="list-row danger-row" data-a="ex-remove" data-uid="${uid}">${icon('trash')}<span class="grow">Remove from today</span></button>
    </div>`);
  if (focus) requestAnimationFrame(() => document.getElementById(focus)?.scrollIntoView({ block: 'start' }));
}

// ---------- Conditioning templates ----------

function openTemplates(day, mode) {
  const groups = Object.entries(TEMPLATE_KINDS).map(([kind, label]) => {
    const list = TEMPLATES.filter((t) => t.kind === kind);
    return `<h3 class="sheet-h">${label}</h3>${list.map((t) => `<div class="tpl">
      <div class="row between"><b>${esc(t.name)}</b><span class="muted small nowrap">~${t.minutes} min</span></div>
      <p class="muted small">${esc(t.desc)} ${refChips(t.refs)}</p>
      <p class="small tpl-items">${t.items.map(([id, sets, metric, target]) => `${esc(db.exercises[id]?.name || id)} ${sets > 1 ? `${sets} × ` : ''}${fmtTarget(metric, target)}`).join(t.circuit ? ' → ' : ' · ')}</p>
      <div class="row">
        ${mode === 'today' ? `<button class="btn sm primary" data-a="tpl-start" data-id="${t.id}">Start now</button>` : ''}
        <button class="btn sm" data-a="tpl-add" data-id="${t.id}" data-day="${day}">Add to ${FULL_DAY[day]}s</button>
      </div>
    </div>`).join('')}`;
  }).join('');
  openSheet(`<h2>Conditioning workouts</h2>
    <input class="search list-filter" type="search" placeholder="Search workouts" data-filter="#tpl-list" autocomplete="off" enterkeyhint="search">
    <div id="tpl-list">${groups}</div>
    <button class="btn plain block" data-a="close-sheet">Close</button>`);
}

// ---------- Training blocks: focus lifts and check-ins ----------

function blockCheckinBanner() {
  const b = checkinDue(db);
  if (!b) return '';
  return `<div class="notice-card">
    <p><b>Block ${b.index} check-in.</b> It's your deload week. Review how your focus lifts moved and pick the next block's focus.</p>
    <div class="row"><button class="btn primary" data-a="block-review" data-i="${b.index}">Review block</button></div>
  </div>`;
}

function progressText(p) {
  if (!p.now) return 'Not trained yet this block';
  if (p.pct == null) return `Est. max ${wt(p.now)}`;
  const sign = p.pct >= 0 ? '+' : '';
  return `Est. max ${toDisp(p.base)} → ${wt(p.now)} (${sign}${p.pct.toFixed(1)}%)`;
}

// Plan → Week: where you are in the block and how the focus lifts are moving.
function blockCard() {
  const b = blockInfo(db);
  const focus = focusFor(db, b.index);
  return `<section class="card block-card">
    <div class="row between"><div><h3>Block ${b.index}</h3>
      <p class="muted small">${db.settings.deloadOff ? `Week ${b.weekInBlock} of ${b.n} · no scheduled deloads` : b.isDeload ? 'Deload week' : `Week ${b.weekInBlock} of ${b.n} · deload in ${b.weeksToDeload} week${b.weeksToDeload === 1 ? '' : 's'}`}</p></div>
      <button class="link-btn" data-a="block-focus" data-i="${b.index}">Edit focus</button></div>
    ${focus.length ? focus.map((id) => {
      const ex = db.exercises[id];
      if (!ex) return '';
      const p = liftProgress(db, id, b);
      return `<div class="list-row focus-row"><span class="thumb sm">${thumb(ex)}</span><span class="grow"><b>${esc(ex.name)}</b><span class="pick-sub">${focusUi.dayOf(b.index, id) ? `${FULL_DAY[focusUi.dayOf(b.index, id)]} · ` : ''}${progressText(p)}</span></span>
        ${p.pct != null ? `<span class="delta ${p.pct >= 0 ? 'up' : 'down'}">${p.pct >= 0 ? '+' : ''}${p.pct.toFixed(1)}%</span>` : ''}</div>`;
    }).join('') : '<p class="muted small">No focus lifts yet.</p>'}
    ${b.isDeload && !db.blocks.reviews[b.index] ? `<button class="btn primary block" data-a="block-review" data-i="${b.index}">Review block</button>` : ''}
  </section>`;
}

function focusChooser(selected) {
  const options = planCompounds(db);
  return `<div class="chips wrap" role="group" aria-label="Focus lifts">${options.map((ex) => {
    const on = selected.includes(ex.id);
    return `<button class="chip ${on ? 'on' : ''}" data-a="focus-toggle" data-id="${ex.id}" aria-pressed="${on}">${esc(ex.name)}</button>`;
  }).join('')}</div>`;
}

function openFocusPicker(index) { focusUi.open(index); }

function openBlockReview(index) {
  const b = blockInfo(db);
  const blk = b.index === index ? b : { ...b, index, start: addDays(db.settings.programStart, (index - 1) * b.n * 7), end: addDays(db.settings.programStart, index * b.n * 7 - 1) };
  const focus = focusFor(db, index);
  const adh = adherence(db, blk);
  const prs = db.sessions.filter((s) => s.date >= blk.start && s.date <= blk.end).reduce((a, s) => a + (s.prs?.length || 0), 0);
  ui.focusDraft = [...focus];
  ui.focusIndex = index + 1;
  openSheet(`<h2>Block ${index} check-in</h2>
    <div class="kv-list">
      <div class="kv"><span>Workouts</span><b>${adh.done} of ${adh.planned} planned</b></div>
      <div class="kv"><span>Personal records</span><b>${prs}</b></div>
    </div>
    <h3 class="sheet-h">Focus lifts</h3>
    ${focus.map((id) => { const ex = db.exercises[id]; const p = liftProgress(db, id, blk); return ex ? `<div class="list-row focus-row"><span class="thumb sm">${thumb(ex)}</span><span class="grow"><b>${esc(ex.name)}</b><span class="pick-sub">${progressText(p)} · ${p.sessions} sessions</span></span></div>` : ''; }).join('')}
    <h3 class="sheet-h">How did the block feel?</h3>
    <div class="seg-mini wide" role="group" aria-label="How did the block feel">${['Too easy', 'About right', 'Too much'].map((l, i) => `<button data-a="block-feel" data-v="${i}" class="${ui.blockFeel === i ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="muted small">Block ${index + 1} keeps the same focus lifts. To change them, use Edit focus on the Plan tab after saving.</p>
    <div class="field"><span>Notes</span><textarea id="block-note" rows="2" placeholder="What worked, what to change"></textarea></div>
    <button class="btn primary block big" data-a="block-save" data-i="${index}">Save check-in</button>
    <p class="muted small">Want different exercises or rep ranges next block? Rebuild your plan from Training goals, or edit days in Plan.</p>`);
}

// ---------- Cardio ----------

const MODE_LABELS = { lift: 'Lift', both: 'Lift + cardio', cardio: 'Cardio', rest: 'Rest' };
const FULL_DAY = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const VERDICT = { good: 'Good', ok: 'OK', skip: 'Skip' };

function weeklyCardioLine() {
  const target = cardioTargetFor(db);
  if (!target) return '';
  const weekAgo = Date.now() - 7 * 86400000;
  const recent = db.cardio.filter((c) => c.ts >= weekAgo);
  const mins = recent.reduce((a, c) => a + c.minutes, 0);
  const hard = recent.filter((c) => (INTENSITY[CARDIO[c.cardioId]?.intensity]?.factor || 0) >= 1.4).reduce((a, c) => a + c.minutes, 0);
  const pct = Math.min(100, Math.round((mins / target) * 100));
  return `<div class="cardio-week"><div class="row between small"><span>Last 7 days: <b>${mins}</b> of ${target} min</span><span class="muted">${mins ? `${Math.round(((mins - hard) / mins) * 100)}% easy` : ''}</span></div>
    <span class="fr-bar"><i style="width:${Math.max(pct, 2)}%"></i></span></div>`;
}

function cardioRow(r) {
  const c = r.c;
  return `<button class="pick-row" data-a="cardio-log" data-id="${c.id}">
    <span class="grow"><b>${esc(c.name)}</b>
      <span class="pick-sub">~${c.minutes} min · ${INTENSITY[c.intensity].label} · ${esc(r.reasons.join(' · '))}</span></span>
    <span class="verdict ${r.verdict}">${VERDICT[r.verdict]}</span>
  </button>`;
}

function fatigueSummary(fresh) {
  const tired = Object.entries(fresh).filter(([, v]) => v < 0.8).sort((a, b) => a[1] - b[1]).slice(0, 3);
  if (!tired.length) return 'All muscles fresh.';
  return `Most fatigued: ${tired.map(([m, v]) => `${MUSCLES[m]} ${Math.round(v * 100)}%`).join(', ')}.`;
}

function cardioSection(day, title, defaultOpen = true) {
  if (eventDays(db, dateOfDay(day)).includes(day)) return '';
  const open = ui.cardioOpen?.[day] ?? defaultOpen;
  const isToday = day === defaultDay();
  const { ctx, list } = suggestCardio(db, day, isToday);
  const top = list.filter((r) => r.verdict !== 'skip').slice(0, 4);
  const tomorrow = ctx.next[0];
  const nextLine = Object.keys(tomorrow.loads).length ? ` Tomorrow: ${esc(tomorrow.name || 'lifting')}.` : '';
  const logged = isToday ? db.cardio.filter((c) => c.date === todayStr()) : [];
  const head = `<button class="section-head" data-a="cardio-toggle" data-day="${day}" data-open="${open ? 1 : 0}" aria-expanded="${open}">
    <span class="grow"><b>${title}</b><span class="pick-sub">${logged.length ? `${logged.length} logged today` : top[0] ? `Suggested: ${esc(top[0].c.name)}` : ''}</span></span>${CHEVRON}</button>`;
  if (!open) return `<section class="card cardio collapsed">${head}</section>`;
  return `<section class="card cardio">
    ${head}
    <p class="muted small">${isToday ? '' : 'Projected from your plan. '}${ctx.mode === 'lift' || ctx.mode === 'both' ? 'After today\'s lifting: ' : ''}${fatigueSummary(ctx.fresh)}${nextLine}</p>
    ${logged.map((c) => `<div class="list-row logged"><span class="grow"><b>${esc(CARDIO[c.cardioId]?.name || String(c.cardioId || 'Cardio').replace(/[-_]+/g, ' ').replace(/^./, (x) => x.toUpperCase()))}</b> · ${c.minutes} min${c.distance ? ` · ${c.distance} mi` : ''}${c.cardioId !== 'conditioning' && !c.fromWorkout ? ` · ~${Math.round(cardioBurn(db, c, CARDIO[c.cardioId]).active)} kcal` : ''}</span>
      <button class="mini" data-a="cardio-del" data-id="${c.id}" aria-label="Delete">${icon('x')}</button></div>`).join('')}
    ${weeklyCardioLine()}
    ${top.slice(0, 3).map(cardioRow).join('') || '<p class="muted small">Everything is a stretch today. Consider resting.</p>'}
    <div class="row"><button class="btn grow" data-a="cardio-all" data-day="${day}">All options</button><button class="btn grow" data-a="open-templates" data-day="${day}">Conditioning</button></div>
  </section>`;
}

// A day without a workout: recommendations come first, but anything can be added.
function openAddWorkout(day) {
  const lifts = liftTemplates(db);
  const low = laggingMuscles(db).map((m) => (MUSCLES[m] || m).toLowerCase());
  const row = (a, title, sub, extra = '') => `<button class="list-row" data-a="${a}" data-day="${day}" ${extra}><span class="grow"><b>${title}</b><span class="pick-sub">${sub}</span></span>${icon('right', 'chev')}</button>`;
  openSheet(`<h2>Add a workout</h2>
    <div class="list-group">
      ${row('cardio-all', 'Cardio', 'Run, bike, row, swim and more, ranked by how your muscles feel')}
      ${row('open-templates', 'Mobility or recovery', 'Yoga, stretching, foam rolling, recovery routines')}
      ${row('add-catchup', 'Catch up', `Least trained this week: ${esc(low.join(', '))}`)}
      ${(db.savedWorkouts || []).length ? row('saved-open', 'Saved workouts', esc(db.savedWorkouts.slice(-3).reverse().map((w) => w.name).join(', '))) : ''}
      ${lifts.length ? row('add-double', 'Repeat a lifting day', `Do ${esc(lifts.slice(0, 3).map((t) => t.name).join(', '))} again today`) : ''}
      ${row('start-empty', 'Build your own', 'Pick exercises as you go')}
      ${maxCandidates().length ? row('maxday-open', 'Max-out day', 'Test your one-rep max on a few lifts') : ''}
    </div>`);
}

// Saved workouts, newest used first: start one as today's workout.
function openSaved() {
  const list = [...(db.savedWorkouts || [])].sort((a, b) => (b.used || b.created) - (a.used || a.created));
  openSheet(`<h2>Saved workouts</h2>
    ${list.length ? `<div class="list-group">${list.map((w) => `<div class="list-row"><button class="grow saved-go" data-a="saved-use" data-id="${w.id}"><b>${esc(w.name)}</b><span class="pick-sub">${w.items.length} exercises · ${esc(w.items.slice(0, 3).map((i) => db.exercises[i.exerciseId]?.name).filter(Boolean).join(', '))}</span></button><button class="icon-btn" data-a="saved-del" data-id="${w.id}" aria-label="Delete ${esc(w.name)}">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted small">None yet. Open a past workout and choose Save to my workouts.</p>'}
    <p class="muted small">Starting one makes it today's workout for this week. Weights come from your own history.</p>`);
}

// ---------- Max testing ----------
// Lifts worth testing: loaded compounds with a recent estimate, the big four first, then the rest
// by how often they're trained.
const MAIN_LIFTS = ['back-squat', 'bench-press', 'deadlift', 'ohp'];
function maxCandidates() {
  const seen = {};
  for (const s of db.sessions.slice(-60)) for (const e of s.entries) seen[e.exerciseId] = (seen[e.exerciseId] || 0) + 1;
  return Object.keys(seen).map((id) => ({ ex: db.exercises[id], est: estimatedMax(db, id), n: seen[id] }))
    .filter((x) => x.ex && x.est && x.ex.category === 'compound' && x.ex.type !== 'bodyweight' && !x.ex.noLoad && (x.ex.metric || 'reps') === 'reps')
    .sort((a, b) => ((MAIN_LIFTS.indexOf(a.ex.id) + 1 || 99) - (MAIN_LIFTS.indexOf(b.ex.id) + 1 || 99)) || b.n - a.n)
    .slice(0, 8);
}
function liftPicker(sel, act) {
  return `<div class="list-group">${maxCandidates().map(({ ex, est }) => { const on = sel.includes(ex.id); return `<button class="list-row pick-row ${on ? 'on' : ''}" data-a="${act}" data-id="${ex.id}" aria-pressed="${on}"><span class="grow"><b>${esc(ex.name)}</b><span class="pick-sub">Estimated max ${wtEst(est)}</span></span><span class="pick-check">${on ? icon('check') : ''}</span></button>`; }).join('')}</div>`;
}
function openMaxDay(day) {
  const st = (ui.maxDay ||= { sel: [] }); st.day = day;
  const n = st.sel.length;
  // The rest of this week, from today.
  const today = todayStr(); const order = weekOrder();
  const days = order.slice(Math.max(0, order.indexOf(dayKeyOf(today))));
  openSheet(`<h2>Max-out day</h2>
    <p class="muted small">Guided warm-ups, then three single attempts per lift. Best when rested; once every few months is plenty. ${refChips(['nsca2016'])}</p>
    ${days.length > 1 ? `<div class="field"><span>Day</span><div class="chips wrap">${days.map((k) => `<button class="chip ${st.day === k ? 'on' : ''}" data-a="maxday-day" data-v="${k}">${k === dayKeyOf(today) ? 'Today' : FULL_DAY[k]}</button>`).join('')}</div></div>` : ''}
    ${liftPicker(st.sel, 'maxday-pick')}
    <button class="btn primary block" data-a="maxday-go" ${n ? '' : 'disabled'}>${n ? `Test ${n} ${n === 1 ? 'lift' : 'lifts'} on ${FULL_DAY[day]}` : 'Pick the lifts to test'}</button>
    <button class="btn plain block" data-a="peak-open">Build up to it over 4–8 weeks</button>`);
}
function openPeak() {
  const pk = db.peak && peakWeek(db);
  if (pk) {
    const p = db.peak;
    openSheet(`<h2>${PEAKS[p.weeks].name}</h2>
      <p class="small">Week ${pk.idx + 1} of ${pk.total}. Test week starts ${fmtDate(peakTestDate(p))}.</p>
      <div class="kv-list">${p.lifts.map((id) => `<div class="kv"><span>${esc(db.exercises[id]?.name || id)}</span><b>${p.est[id] ? `from ${wtEst(p.est[id])}` : '—'}</b></div>`).join('')}</div>
      <h3 class="sheet-h">The block</h3>${peakTable(p.weeks, pk.idx)}
      <button class="btn plain block danger-text" data-a="peak-end">End the block</button>`);
    return;
  }
  const st = (ui.peak ||= { sel: [], weeks: 6 });
  openSheet(`<h2>Peak for a max test</h2>
    <p class="muted small">Heavier, lower-rep work on the lifts you pick, a lighter taper week, then a test week. They stay on the days they're already planned; everything else is unchanged. ${refChips(['travis2020', 'nsca2016'])}</p>
    <div class="segmented small-seg" role="radiogroup" aria-label="Length">${[4, 6, 8].map((w) => `<button class="${st.weeks === w ? 'on' : ''}" data-a="peak-weeks" data-v="${w}" role="radio" aria-checked="${st.weeks === w}">${w} weeks</button>`).join('')}</div>
    <p class="muted small">${PEAKS[st.weeks].desc}</p>
    ${peakTable(st.weeks)}
    <h3 class="sheet-h">Lifts</h3>
    ${maxCandidates().length ? liftPicker(st.sel, 'peak-pick') : '<p class="small">Log a few heavy sets on a lift first.</p>'}
    <button class="btn primary block" data-a="peak-go" ${st.sel.length ? '' : 'disabled'}>Start · test week ${fmtDate(addDays(mondayOf(todayStr()), (peakLength(st.weeks) - 1) * 7))}</button>`);
}
function peakTable(n, cur = -1) {
  const rows = PEAKS[n].weeks.map((sets, i) => {
    const [p, r] = sets[0];
    const text = i === PEAKS[n].weeks.length - 1 ? `Taper: 1 × 1 at ${Math.round(p * 100)}%, 2 × 2 light` : `${sets.length} × ${r} at ${Math.round(p * 100)}%`;
    return `<div class="kv ${i === cur ? 'std-here' : ''}"><span>Week ${i + 1}</span><b>${text}</b></div>`;
  });
  rows.push(`<div class="kv ${cur === PEAKS[n].weeks.length ? 'std-here' : ''}"><span>Week ${PEAKS[n].weeks.length + 1}</span><b>Test: warm-ups, then 3 attempts</b></div>`);
  return `<div class="kv-list">${rows.join('')}</div>`;
}
function openLogMax(exId) {
  const ex = db.exercises[exId];
  openSheet(`<h2>Log a max</h2>
    <p class="muted small">A max you tested somewhere else, for ${esc(ex.name)}. It counts toward your estimated max and strength standards.</p>
    <div class="row">
      <label class="field grow"><span>Weight (${wUnit()})</span><input id="lm-w" type="text" inputmode="decimal"></label>
      <label class="field"><span>Reps</span><input id="lm-r" type="text" inputmode="numeric" value="1" style="width:5em"></label>
    </div>
    <label class="field"><span>Date</span><input id="lm-d" type="date" value="${todayStr()}" max="${todayStr()}"></label>
    <button class="btn primary block" data-a="logmax-save" data-id="${exId}">Save</button>`);
}
function openDoubleUp(day) {
  openSheet(`<h2>Repeat a lifting day</h2>
    <p class="muted small">Adds that day's lifts to ${FULL_DAY[day]} this week. The original day stays as planned.</p>
    <div class="list-group">${liftTemplates(db).map((t) => `<button class="list-row" data-a="add-copy" data-from="${t.day}" data-day="${day}"><span class="grow"><b>${esc(t.name)}</b><span class="pick-sub">${FULL_DAY[t.day]} · ${t.items.length} exercises</span></span>${icon('right', 'chev')}</button>`).join('')}</div>`);
}

// A finished workout as plan items (lifts and conditioning; warm-up sets not counted).
function sessionToItems(s, prefix) {
  return s.entries.map((e, i) => {
    const ex = db.exercises[e.exerciseId];
    const work = e.sets.filter((x) => x.type !== 'w').length || e.sets.length || 3;
    const planned = Object.values(db.plan).flatMap((p) => p.items).find((x) => x.uid === e.uid);
    return {
      uid: `${prefix}${i + 1}`, exerciseId: e.exerciseId, group: e.group || String(i + 1), sets: work,
      repMin: e.repMin ?? planned?.repMin ?? 8, repMax: e.repMax ?? planned?.repMax ?? 12,
      restSec: planned?.restSec ?? (ex?.category === 'compound' ? 120 : 90),
      ...(e.metric ? { metric: e.metric, target: e.target } : {}), manual: true,
    };
  }).filter((it) => db.exercises[it.exerciseId]);
}
const sessionName = (s) => (s.freestyle ? 'Workout' : db.plan[s.day]?.name || 'Workout');
function openSaveToPlan(id) {
  const s = db.sessions.find((x) => x.id === id);
  if (!s) return;
  openSheet(`<h2>Save to plan</h2>
    <p class="muted small">Makes this workout a weekly day in your plan. Pick the day:</p>
    <div class="list-group">${weekOrder().map((d) => `<button class="list-row" data-a="save-session-plan-go" data-id="${id}" data-day="${d}"><span class="grow"><b>${FULL_DAY[d]}</b><span class="pick-sub">${db.plan[d] ? `Replaces ${esc(db.plan[d].name)}` : 'Free day'}</span></span>${icon('right', 'chev')}</button>`).join('')}</div>`);
}

function openCardioAll(day) {
  const { list } = suggestCardio(db, day, day === defaultDay());
  const sect = (v, label) => {
    const rows = list.filter((r) => r.verdict === v);
    return rows.length ? `<h3 class="sect">${label} <span class="muted small">${rows.length}</span></h3>${rows.map(cardioRow).join('')}` : '';
  };
  openSheet(`<h2>Cardio options</h2>
    <p class="muted small">Ranked by how recovered the muscles are, and by what you lift in the next two days.</p>
    <input class="search list-filter" type="search" placeholder="Search cardio" data-filter="#pk-list" autocomplete="off" enterkeyhint="search">
    <div id="pk-list">${sect('good', 'Good fits')}${sect('ok', 'OK')}${sect('skip', 'Better another day')}</div>
    <button class="btn block" data-a="close-sheet">Close</button>`);
}

function openCardioSheet(id) {
  const c = CARDIO[id];
  const r = suggestCardio(db, defaultDay(), true).list.find((x) => x.c.id === id);
  sheetState.rpe = null;
  openSheet(`
    <h2>${esc(c.name)}</h2>
    <p class="muted small">${MODALITIES[c.modality]} · ${INTENSITY[c.intensity].label} · ${c.impact === 'high' ? 'high impact' : c.impact === 'low' ? 'low impact' : 'no impact'}</p>
    <p class="small">${esc(c.how)}</p>
    ${r ? `<p class="small"><span class="verdict ${r.verdict}">${VERDICT[r.verdict]}</span> today: ${esc(r.reasons.join(' · '))}</p>` : ''}
    <div class="field"><span>Minutes</span>${stepper('c-min', c.minutes, 5)}</div>
    <div class="grid2"><div class="field"><span>Distance (mi, optional)</span><input id="c-dist" type="text" inputmode="decimal" placeholder="—"></div>
      <div class="field"><span>Avg heart rate (optional)</span><input id="c-hr" type="text" inputmode="numeric" placeholder="—"></div></div>
    <p class="muted small">Distance or heart rate makes the calorie estimate more accurate.</p>
    <div class="field"><span>Effort (RPE 1–10, optional)</span>
      <div class="chips rir">${['–', 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => `<button class="chip ${v === '–' ? 'on' : ''}" data-a="rpe" data-v="${v}">${v}</button>`).join('')}</div></div>
    <div class="field"><span>Note</span><input id="c-note" type="text" placeholder="optional"></div>
    <button class="btn primary block big" data-a="cardio-save" data-id="${id}">Log for today</button>
    <button class="btn block" data-a="close-sheet">Cancel</button>`);
}

// When each muscle was last trained (newest workout first), for the recovery list.
function lastTrainedMap() {
  const out = {};
  for (const s of [...db.sessions].sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))) {
    for (const e of s.entries) {
      const ex = db.exercises[e.exerciseId];
      if (!ex) continue;
      for (const m of ex.primary) if (!out[m]) out[m] = { name: ex.name, ts: s.finishedAt || s.startedAt };
    }
  }
  return out;
}

function ago(ts) {
  const d = Math.floor((Date.now() - ts) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

// ---------- Recovery: tap the body map ----------

function painFor(area, side) {
  return activePain(db).filter((r) => (r.area === area || JOINTS[r.area]?.muscles.includes(area)) && (!side || side === 'center' || r.side === 'center' || r.side === side));
}

// Details for the selected muscle or joint: how recovered it is, when it's ready, any pain logged.
function recoveryDetail(sel) {
  if (!sel) return '<p class="muted small center">Tap a muscle to see how recovered it is.</p>';
  if (sel.group) {
    const g = groupById(sel.group);
    const fat = currentFatigue(db);
    const fresh = freshness(fat);
    const pct = Math.round(groupFreshness(g, fresh) * 100);
    const h = Math.max(...g.muscles.map((m) => hoursToReady(m, fat[m] || 0)));
    const pains = g.muscles.flatMap((m) => painFor(m, null)).filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i);
    const pm = g.parts ? setsByPart(db, 7).parts[g.parts] : null; // recent fatigue: a rolling 7 days
    return `<div class="rec-detail-head"><h4>${g.name}</h4><button class="btn sm" data-a="pain-report" data-pre="${sel.focus || g.muscles[0]}">Log pain</button></div>
      <div class="rec-stat"><b class="num">${pct}%</b><span><b>${pct >= 80 ? 'Fresh' : pct >= 50 ? 'Recovering' : 'Fatigued'}</b><span class="pick-sub">${h > 0 ? `Ready in about ${h < 20 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? '' : 's'}`}` : 'Ready to train'}</span></span></div>
      <div class="field rec-goal"><span>Goal for ${g.name.toLowerCase()} ${helpBtn()}</span><p class="help-text" hidden>Changes the rep range and rest for every exercise that mainly works ${g.name.toLowerCase()}. Auto keeps your plan's settings.</p>
        <div class="segmented small-seg" role="radiogroup">${[['', 'Auto'], ...Object.entries(MGOALS).map(([k, v]) => [k, v.name])].map(([k, l]) => `<button class="${(db.muscleGoals?.[g.id] || '') === k ? 'on' : ''}" data-a="set-mgoal" data-g="${g.id}" data-v="${k}" role="radio">${l}</button>`).join('')}</div></div>
      ${g.muscles.length > 1 ? `<div class="rec-members">${g.muscles.map((m) => `<button class="rec-member" data-a="rec-pick" data-m="${m}"><span class="grow">${MUSCLES[m]}</span><b class="num">${Math.round(fresh[m] * 100)}%</b>${icon('right', 'chev')}</button>`).join('')}</div>` : ''}
      ${pm && Object.keys(pm).length ? `<div class="rec-members">${Object.entries(PARTS[g.parts]).map(([k, name]) => `<div class="rec-member"><span class="grow">${name}</span><b class="num">${Math.round((pm[k] || 0) * 2) / 2}</b><span class="muted small">sets this week</span></div>`).join('')}</div>` : ''}
      ${pains.map((r) => `<div class="pain-row"><span class="lv-dot lv-${r.level}" aria-hidden="true"></span><span class="grow"><b>${esc(areaLabel(r.area, r.side))}</b><span class="pick-sub">${PAIN_LEVELS[r.level].name} pain</span></span></div>`).join('')}`;
  }
  const { area, side } = sel;
  const joint = JOINTS[area];
  const name = side && side !== 'center' ? areaLabel(area, side) : (joint?.name || MUSCLES[area] || area);
  const pains = painFor(area, side);
  let status = '';
  if (!joint) {
    const fat = currentFatigue(db);
    const pct = Math.round(freshness(fat)[area] * 100);
    const h = hoursToReady(area, fat[area] || 0);
    const last = lastTrainedMap()[area];
    const word = pct >= 80 ? 'Fresh' : pct >= 50 ? 'Recovering' : 'Fatigued';
    status = `<div class="rec-stat"><b class="num">${pct}%</b><span><b>${word}</b><span class="pick-sub">${h > 0 ? `Ready in about ${h < 20 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(h / 24)} day${Math.round(h / 24) === 1 ? '' : 's'}`}` : 'Ready to train'}${last ? ` · last: ${esc(last.name)}, ${ago(last.ts)}` : ''}</span></span></div>`;
  }
  return `<div class="rec-detail-head"><h4>${esc(name)}</h4><button class="btn sm" data-a="pain-report" data-pre="${area}">Log pain</button></div>
    ${status}
    ${pains.map((r) => `<div class="pain-row"><span class="lv-dot lv-${r.level}" aria-hidden="true"></span><span class="grow"><b>${esc(areaLabel(r.area, r.side))}</b><span class="pick-sub">${PAIN_LEVELS[r.level].name} pain · ${ago(r.ts)}</span></span><button class="btn sm" data-a="pain-check" data-id="${r.id}" data-v="-9">Clear</button></div>`).join('')}`;
}

function markRecovery() {
  const sel = ui.recSel;
  document.querySelectorAll('.rec-map .picked').forEach((el) => el.classList.remove('picked'));
  if (!sel) return;
  if (sel.group) {
    for (const m of groupById(sel.group).muscles) document.querySelectorAll(`.rec-map [data-m="${m}"]`).forEach((el) => el.classList.add('picked'));
    return;
  }
  document.querySelectorAll('.rec-map svg').forEach((svg) => svg.querySelectorAll('[data-half]').forEach((g) => {
    const side = sideOf(svg.dataset.view, g.dataset.half);
    g.querySelectorAll(`[data-m="${sel.area}"],[data-j="${sel.area}"]`).forEach((el) => el.classList.add('picked'));
  }));
}

function refreshRecovery() {
  document.querySelectorAll('#rec-detail').forEach((d) => { d.innerHTML = recoveryDetail(ui.recSel); });
  markRecovery();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('.rec-map [data-m], .rec-map [data-j]');
  if (!el) return;
  const area = el.dataset.m || el.dataset.j;
  // A muscle opens its group (recovery, goal, members); a joint opens on its own.
  const grp = el.dataset.m ? groupOfMuscle(area) : null;
  ui.recSel = grp ? { group: grp.id, focus: area } : { area, side: null };
  haptic();
  refreshRecovery();
});

// Body map shaded by fatigue (redder = more tired); pain is outlined. Tap anything for details.
function freshnessCard() {
  const fresh = freshness(currentFatigue(db));
  const all = Object.values(MUSCLE_GROUPS).flat();
  const shade = Object.fromEntries(all.map((m) => [m, Math.min(1, (1 - fresh[m]) / 0.6)]));
  const hurt = new Set(activePain(db).map((r) => `${r.area}:${r.side}`));
  const recovering = all.filter((m) => fresh[m] < 0.8).sort((a, b) => fresh[a] - fresh[b]);
  const recGroups = GROUPS.map((g) => ({ g, f: groupFreshness(g, fresh) })).filter((x) => x.f < 0.8).sort((x, y) => x.f - y.f);
  if (!ui.recSel && recGroups.length) ui.recSel = { group: recGroups[0].g.id };
  const opts = { mark: hurt, joints: true };
  setTimeout(markRecovery);
  return `<section class="card recovery">
    <div class="row between"><h3>Recovery</h3><span class="muted small">${recGroups.length ? `${recGroups.length} recovering` : 'All fresh'}</span></div>
    <div class="body-pair rec-map">${bodySvg('front', shade, { ...opts, label: 'Front of body. Tap a muscle.' })}${bodySvg('back', shade, { ...opts, label: 'Back of body. Tap a muscle.' })}</div>
    <div class="scale" aria-hidden="true"><span>Fresh</span><i></i><span>Fatigued</span>${hurt.size ? '<span class="hurt-key">Pain</span>' : ''}</div>
    <div id="rec-detail" class="rec-detail" aria-live="polite">${recoveryDetail(ui.recSel)}</div>
    ${recGroups.length ? `<div class="chips wrap rec-chips">${recGroups.map(({ g, f }) => `<button class="chip sm" data-a="rec-pick" data-g="${g.id}">${g.name} <b class="num">${Math.round(f * 100)}%</b></button>`).join('')}</div>` : ''}
  </section>`;
}

function cardioHistory() {
  const recent = [...db.cardio].sort((a, b) => b.ts - a.ts).slice(0, 8);
  if (!recent.length) return '';
  return `<div class="card"><h3>Recent cardio</h3>${recent.map((c) => `
    <div class="list-row"><span class="grow"><b>${fmtDate(c.date)}</b> · ${esc(CARDIO[c.cardioId]?.name || c.cardioId)}</span>
    <span class="muted small">${c.minutes} min${c.distance ? ` · ${c.distance} mi` : ''}${c.cardioId !== 'conditioning' && !c.fromWorkout ? ` · ~${Math.round(cardioBurn(db, c, CARDIO[c.cardioId]).active)} kcal` : ''}</span></div>`).join('')}</div>`;
}

function stepper(id, value, step, opts = {}) {
  return `<div class="stepper">
    <button class="step" data-a="step" data-for="${id}" data-step="${-step}" aria-label="Decrease">−</button>
    <input id="${id}" type="text" inputmode="decimal" value="${value ?? ''}" ${opts.placeholder ? `placeholder="${opts.placeholder}"` : ''}>
    <button class="step" data-a="step" data-for="${id}" data-step="${step}" aria-label="Increase">+</button>
  </div>`;
}

// ---------- Set sheet ----------

function openSetSheet(uid, idx) {
  const existed = !!sessionFor(ui.day);
  const session = sessionFor(ui.day) || ensureSession(ui.day);
  if (!session) return;
  if (!existed) render();
  const entry = session.entries[uid];
  if (!entry) return;
  if (idx >= entry.sets.length) return;
  const ex = db.exercises[entry.exerciseId];
  const s = entry.sets[idx];
  if (entry.metric || ex.category === 'conditioning') {
    const metric = entry.metric || ex.metric || 'reps';
    const [[k1, l1], [k2, l2]] = METRIC_FIELDS[metric];
    openSheet(`
      <h2>${esc(ex.name)}</h2>
      <p class="muted small">Round ${idx + 1} of ${entry.sets.length}${entry.target ? ` · target ${fmtTarget(metric, entry.target)}` : ''}</p>
      <div class="field"><span>${l1}</span>${stepper('f-c1', s[k1], metric === 'distance' ? 10 : metric === 'time' ? 5 : 1)}</div>
      <div class="field"><span>${l2}</span>${stepper('f-c2', k2 === 'weight' ? toDisp(s[k2]) : s[k2], k2 === 'weight' ? weightStepper() : 1)}</div>
      <button class="btn primary block big" data-a="save-round" data-uid="${uid}" data-i="${idx}" data-k1="${k1}" data-k2="${k2}">${s.done ? 'Update round' : 'Log round'}</button>
      <div class="row">
        ${metric === 'time' && !s.done ? `<button class="btn grow" data-a="work-start" data-uid="${uid}" data-i="${idx}">Start timer</button>` : ''}
        ${s.done ? `<button class="btn grow" data-a="undo-set" data-uid="${uid}" data-i="${idx}">Mark not done</button>` : `<button class="btn grow" data-a="close-sheet">Cancel</button>`}
      </div>`);
    return;
  }
  const step = ex.type === 'dumbbell' || ex.increment >= 5 ? 5 : ex.increment || 5;
  const weightLabel = ex.type === 'bodyweight' ? `Added load (${wUnit()}, 0 = bodyweight)` : ex.type === 'dumbbell' ? `Weight per DB (${wUnit()})` : `Weight (${wUnit()})`;
  openSheet(`
    <h2>${esc(ex.name)}</h2>
    <p class="muted small">Set ${idx + 1} of ${entry.sets.length} · range ${entry.repMin}–${entry.repMax}</p>
    <div class="field" ${ex.noLoad ? 'hidden' : ''}><span>${weightLabel}</span>${stepper('f-weight', toDisp(s.weight), wUnit() === 'kg' ? 2.5 : step)}</div>
    <div class="field"><span>Reps</span>${stepper('f-reps', s.reps, 1)}</div>
    <div class="field"><span>Set type</span>
      <div class="chips" id="set-types">${[['', 'Normal'], ...Object.entries(SET_TYPES).map(([k, v]) => [k, v[1]])].map(([k, l]) => `<button class="chip ${(s.type || '') === k ? 'on' : ''}" data-a="set-type" data-uid="${uid}" data-i="${idx}" data-v="${k}">${l}</button>`).join('')}</div>
      <p class="muted small">Ramp-up sets don't count toward progression, volume or records.</p></div>
    ${db.settings.effortScale === 'rpe'
      ? `<div class="field"><span>RPE <span class="muted">(how hard, 10 = nothing left; optional)</span></span>
      <div class="chips rir">${['–', 10, 9, 8, 7, 6, 5].map((r) => `<button class="chip ${(r === '–' ? s.rir == null : s.rir === 10 - r) ? 'on' : ''}" data-a="rir" data-v="${r === '–' ? r : 10 - r}">${r}</button>`).join('')}</div>`
      : `<div class="field"><span>${db.profile?.experience === 'beginner' ? 'Reps left in the tank' : 'RIR'} <span class="muted">(${db.profile?.experience === 'beginner' ? 'how many more you could have done; optional' : 'reps in reserve, optional'})</span></span>
      <div class="chips rir">${['–', 0, 1, 2, 3, 4, 5].map((r) => `<button class="chip ${(r === '–' ? s.rir == null : s.rir === r) ? 'on' : ''}" data-a="rir" data-v="${r}">${r}</button>`).join('')}</div>`}
    </div>
    <button class="btn primary block big" data-a="save-set" data-uid="${uid}" data-i="${idx}">${s.done ? 'Update set' : 'Log set'}</button>
    <div class="row">
      <button class="btn danger grow" data-a="pain-report" data-uid="${uid}" data-i="${idx}">Log pain</button>
      ${s.done ? `<button class="btn grow" data-a="undo-set" data-uid="${uid}" data-i="${idx}">Mark not done</button>` : `<button class="btn grow" data-a="close-sheet">Cancel</button>`}
    </div>`);
  sheetState.rir = s.rir;
}

const sheetState = { rir: null };

// Bottom sheets: a grab handle, focus moves into the sheet (and back out when it closes),
// Escape or a tap on the backdrop closes it, and the page behind is hidden from screen readers.
let sheetReturnFocus = null;
// While a sheet is open the page behind it can't scroll or be dragged (iOS would otherwise move both).
let lockedAt = null;
function lockPage(on) {
  const b = document.body;
  if (on && lockedAt == null) {
    lockedAt = window.scrollY;
    Object.assign(b.style, { position: 'fixed', top: `-${lockedAt}px`, left: '0', right: '0', width: '100%' });
  } else if (!on && lockedAt != null) {
    Object.assign(b.style, { position: '', top: '', left: '', right: '', width: '' });
    window.scrollTo(0, lockedAt);
    lockedAt = null;
  }
}

// In-app confirmation in place of the browser's confirm box (which shows the web address on iPhone).
// Resolves true for the main button, false for Cancel or closing the sheet.
let askPending = null;
let askReturn = null; // the sheet that was open when asking, shown again on Cancel
let lastSheetHtml = null;
const AUTO_CONFIRM = /[?&]autoconfirm\b/.test(location.search); // automated tests only
function ask(message, ok = 'OK', danger = false) {
  if (AUTO_CONFIRM) return Promise.resolve(true);
  if (askPending) { const r = askPending; askPending = null; r(false); }
  askReturn = !$('#sheet').hidden ? lastSheetHtml : null;
  return new Promise((resolve) => {
    openSheet(`<p class="ask-text">${esc(message)}</p>
      <button class="btn ${danger ? 'danger-fill' : 'primary'} block big" data-a="ask-yes">${esc(ok)}</button>
      <button class="btn plain block" data-a="ask-no">Cancel</button>`);
    askPending = resolve;
  });
}
function answerAsk(v) {
  const r = askPending; const back = askReturn; askPending = null; askReturn = null;
  if (!v && back) openSheet(back); else closeSheet();
  r?.(v);
}

// Set while a sheet slides away; a sheet opened meanwhile cancels the close.
let sheetClosing = null;
function openSheet(html) {
  if (!html.includes('class="ask-text"')) lastSheetHtml = html;
  const sh = $('#sheet');
  const body = $('#sheet-body');
  if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; sh.hidden = true; }
  const wasOpen = !sh.hidden;
  if (!wasOpen) sheetReturnFocus = document.activeElement;
  const full = `<div class="sheet-top"><div class="grabber" aria-hidden="true"></div><button class="sheet-x" data-a="close-sheet" aria-label="Close">${icon('x')}</button></div>${html}`;
  // Re-showing the same sheet (e.g. after a change inside it): patch it so it doesn't jump.
  const newTitle = (html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [])[1];
  const sameSheet = wasOpen && newTitle != null && body.querySelector('h2')?.innerHTML === newTitle;
  if (sameSheet) { const top = body.scrollTop; morph(body, full); body.scrollTop = top; } else {
    body.innerHTML = full;
    if (wasOpen) { body.scrollTop = 0; if (!reduceMotion.matches) body.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); }
  }
  const title = body.querySelector('h2');
  if (title) { title.id = 'sheet-title'; body.setAttribute('aria-labelledby', 'sheet-title'); }
  if (sh.hidden) lockPage(true);
  sh.hidden = false;
  $('#main').setAttribute('aria-hidden', 'true');
  requestAnimationFrame(() => {
    sh.classList.add('open');
    // Focus the title (not a text field) so the iPhone keyboard doesn't pop up uninvited.
    if (title) title.setAttribute('tabindex', '-1');
    if (!wasOpen) (title || body).focus?.({ preventScroll: true });
  });
}
function closeSheet() {
  const sh = $('#sheet');
  if (askPending) { const r = askPending; askPending = null; askReturn = null; r(false); }
  if (sh.hidden || sheetClosing) return;
  sh.classList.remove('open');
  $('#main').removeAttribute('aria-hidden');
  lockPage(false);
  sheetClosing = setTimeout(() => {
    sheetClosing = null;
    sh.hidden = true;
    $('#sheet-body').innerHTML = '';
    if (sheetReturnFocus?.isConnected) sheetReturnFocus.focus?.({ preventScroll: true });
    sheetReturnFocus = null;
  }, 260);
}
let typingSave = null;
document.addEventListener('input', (e) => { if (e.target.id === 'photo-cmp-range') $('#photo-cmp')?.style.setProperty('--p', `${e.target.value}%`); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
  if (e.key === 'Enter' && e.target.id === 'cue-new') { e.preventDefault(); $('[data-a="cue-add"]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'ppl-find-q') { e.preventDefault(); actions['ppl-find-go']({}); }
});
document.addEventListener('toggle', (e) => { const d = e.target; if (d.matches?.('details.warmup')) (ui.warmOpen ||= {})[d.dataset.uid] = d.open; }, true);

const num = (id) => {
  const v = parseFloat(String($(`#${id}`)?.value ?? '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

// ---------- Exercise bank picker ----------

const picker = { mode: null, uid: null, currentId: null, scope: 'today', q: '', cat: 'all', muscle: 'all' };
const PICKER_TITLES = { 'es-add': 'Add exercise', swap: 'Swap exercise', 'plan-swap': 'Swap in plan', add: 'Add exercise', browse: 'Exercise library', 'session-add': 'Add to today', 'today-add': 'Add exercise' };

const MULTI = ['session-add', 'today-add', 'add', 'es-add'];
function pickerBar() {
  const bar = $('#pk-bar');
  if (!bar) return;
  const n = picker.sel.length;
  bar.hidden = !n;
  bar.querySelector('button').textContent = n === 1 ? 'Add 1 exercise' : `Add ${n} exercises`;
}

function openPicker(opts) {
  Object.assign(picker, { uid: null, currentId: null, scope: 'today', q: '', cat: 'all', muscle: 'all', showHidden: false, showRare: false, sel: [], browseAll: false, moreAll: false }, opts);
  const warmSwap = picker.mode === 'swap' && extraPhase(picker.uid);
  const addFirst = picker.mode === 'today-add' && !sessionFor(ui.day);
  const cur = picker.currentId ? db.exercises[picker.currentId] : null;
  openSheet(`
    <h2>${PICKER_TITLES[picker.mode]}</h2>
    ${cur ? `<p class="muted small">Swapping out <b>${esc(cur.name)}</b> · ${esc(muscleLine(cur))}</p>` : ''}
    ${addFirst ? `<div class="chips seg">
      <button class="chip on" data-a="pk-scope" data-v="today">This ${FULL_DAY[ui.day]} only</button>
      <button class="chip" data-a="pk-scope" data-v="plan">Every ${FULL_DAY[ui.day]}</button>
    </div>` : ''}
    ${picker.mode === 'swap' && !warmSwap ? `<div class="chips seg">
      <button class="chip on" data-a="pk-scope" data-v="today">Today only</button>
      <button class="chip" data-a="pk-scope" data-v="plan">Swap in plan</button>
    </div>` : ''}
    <input id="pk-q" class="search" type="search" placeholder="Search name, muscle or movement" autocomplete="off" enterkeyhint="search">
    <details class="pk-filter-box"><summary>Filter<span class="pk-filter-on" id="pk-filter-on"></span></summary>
      <div class="chips pk-filters">${[['all', 'All'], ['compound', 'Compound'], ['accessory', 'Accessory']].map(([v, l]) =>
        `<button class="chip ${v === 'all' ? 'on' : ''}" data-a="pk-cat" data-v="${v}">${l}</button>`).join('')}</div>
      <select id="pk-muscle" class="pk-muscle" data-a="pk-muscle" aria-label="Muscle">
        <option value="all">All muscles</option>
        ${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select>
    </details>
    <div id="pk-list"></div>
    ${MULTI.includes(picker.mode) ? '<div class="pk-bar" id="pk-bar" hidden><button class="btn primary block big" data-a="pk-add-sel">Add</button></div>' : ''}`);
  renderPickerList();
}

// A small photo for recognition (a muscle icon when there's no photo).
const pickThumb = (ex) => {
  const img = EX_INFO[ex.id]?.images?.[0];
  const fb = muscleIcon(ex.primary?.[0] || 'chest');
  return `<span class="pk-thumb" aria-hidden="true">${img ? `<img src="${img}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fb='${fb.replace(/'/g, '&#39;')}'>` : fb}</span>`;
};
function pickRow(ex, why) {
  const multi = MULTI.includes(picker.mode);
  const on = multi && picker.sel.includes(ex.id);
  return `<button class="pick-row${on ? ' on' : ''}" data-a="${multi ? 'pk-toggle' : 'pick'}" data-id="${ex.id}"${multi ? ` aria-pressed="${on}"` : ''}>
    ${pickThumb(ex)}<span class="grow"><b>${esc(ex.name)}${db.exPrefs[ex.id] === 'prefer' ? ' <span class="fav-mark" aria-label="Preferred">' + icon('starFill') + '</span>' : ''}</b><span class="pick-sub">${isAvailable(db, ex) ? '' : '<em class="warn-t">Hidden</em> · '}${why ? `<em>${why}</em> · ` : ''}${esc(muscleLine(ex))}</span></span>
    <span class="cat ${ex.category}">${CATEGORIES[ex.category]}</span>${multi ? `<span class="pick-check" aria-hidden="true">${icon(on ? 'check' : 'plus')}</span>` : ''}
  </button>`;
}

// Sort key for exercise preferences: preferred first, avoided last.
const prefRank = (db, id) => ({ prefer: 0, avoid: 2 }[db.exPrefs?.[id]] ?? 1);

// The lifts most programs are built on, roughly in the order people learn them.
const COMMON_LIFTS = ['back-squat', 'bench-press', 'deadlift', 'ohp', 'bb-row', 'lat-pulldown', 'pullup', 'rdl', 'leg-press', 'db-bench', 'db-shoulder-press', 'db-row', 'goblet-squat', 'hip-thrust', 'walking-lunge', 'db-curl', 'cable-pushdown', 'db-lat-raise', 'leg-extension', 'lying-ham-curl', 'plank'];

function renderPickerList() {
  const el = $('#pk-list');
  if (!el) return;
  const q = picker.q.trim().toLowerCase();
  // Exercises marked 'never' or not available at this gym are hidden unless asked for.
  const hiddenCount = Object.values(db.exercises).filter((ex) => !isAvailable(db, ex)).length;
  const match = (ex) => (picker.showHidden || picker.mode === 'browse' || isAvailable(db, ex))
    && (picker.cat === 'all' || ex.category === picker.cat)
    && (picker.muscle === 'all' || ex.primary.includes(picker.muscle) || ex.secondary.includes(picker.muscle))
    && (!q || q.split(/\s+/).every((w) => ex.name.toLowerCase().includes(w)
      || [...ex.primary, ...ex.secondary].some((m) => (MUSCLES[m] || '').toLowerCase().includes(w))
      || (PATTERNS[ex.pattern] || '').toLowerCase().includes(w)));
  let html = '';
  const WARM = ['prehab', 'mobility'];
  const curEx = db.exercises[picker.currentId];
  const phase = picker.uid ? (sessionFor(ui.day)?.entries[picker.uid]?.phase || todayItems(ui.day).find((i) => i.uid === picker.uid)?.phase) : null;
  const warmMode = !!curEx && (WARM.includes(curEx.pattern) || phase === 'warmup' || phase === 'cooldown');
  const focused = !!curEx && !q && picker.cat === 'all' && picker.muscle === 'all' && !picker.browseAll;
  if (warmMode) {
    const drills = new Set(WARM_DRILLS());
    const want = phase === 'cooldown' || (!phase && curEx.pattern === 'mobility') ? ['mobility', 'prehab'] : ['prehab', 'mobility'];
    const inPool = (e) => (phase === 'warmup' ? drills.has(e.id) || WARM.includes(e.pattern) : phase === 'cooldown' ? e.pattern === 'mobility' && e.metric === 'time' : WARM.includes(e.pattern));
    const pool = Object.values(db.exercises).filter((e) => e.id !== curEx.id && inPool(e) && match(e));
    const score = (e) => similarity(curEx, e) + (phase === 'warmup' && drills.has(e.id) ? 3 : e.pattern === want[0] ? 2 : 0) - prefRank(db, e.id);
    pool.sort((a, b) => score(b) - score(a));
    const sugg = pool.slice(0, 8);
    const word = phase === 'cooldown' ? 'stretches' : phase === 'warmup' ? 'warm-up drills' : 'warm-up and mobility';
    if (sugg.length) html += `<h3 class="sect">Suggested</h3>${sugg.map((e) => pickRow(e, e.primary.some((m) => curEx.primary.includes(m)) ? 'Same area' : '')).join('')}`;
    if (focused) {
      const rest = pool.slice(8).sort((a, b) => a.name.localeCompare(b.name));
      if (rest.length) html += `<h3 class="sect">More ${word} <span class="muted small">${rest.length}</span></h3>${rest.map((e) => pickRow(e)).join('')}`;
      el.innerHTML = html + '<button class="btn ghost block" data-a="pk-browse">Show every exercise</button>';
      return;
    }
  } else if (picker.currentId) {
    const sugg = similarExercises(db.exercises, picker.currentId, 12).filter((x) => match(x.ex))
      .sort((a, b) => prefRank(db, a.ex.id) - prefRank(db, b.ex.id)).slice(0, 8);
    if (sugg.length) {
      html += `<h3 class="sect">Recommended</h3>${sugg.map((x) => pickRow(x.ex, x.samePattern ? 'Same movement' : 'Similar muscles')).join('')}`;
    }
    // Then more for the same muscle, compounds and accessories, and a way out to other muscles.
    if (focused) {
      const m = curEx.primary[0];
      const seen = new Set(sugg.map((x) => x.ex.id));
      const more = Object.values(db.exercises).filter((e) => e.id !== curEx.id && !seen.has(e.id) && e.primary.includes(m) && !WARM.includes(e.pattern) && match(e) && rankOf(db, e) < 4)
        .sort((a, b) => prefRank(db, a.id) - prefRank(db, b.id) || rankOf(db, a) - rankOf(db, b) || a.name.localeCompare(b.name));
      const cap = picker.moreAll ? 99 : 6;
      let hidden = 0;
      for (const [cat, l] of [['compound', 'Compound'], ['accessory', 'Accessory']]) {
        const list = more.filter((e) => e.category === cat);
        if (!list.length) continue;
        hidden += Math.max(0, list.length - cap);
        html += `<h3 class="sect">${l} · ${MUSCLES[m] || 'same muscle'} <span class="muted small">${list.length}</span></h3>${list.slice(0, cap).map((e) => pickRow(e)).join('')}`;
      }
      if (hidden || picker.moreAll) html += `<button class="btn ghost block" data-a="pk-more">${picker.moreAll ? 'Show fewer' : `Show ${hidden} more for ${(MUSCLES[m] || 'this muscle').toLowerCase()}`}</button>`;
      el.innerHTML = html + '<button class="btn block" data-a="pk-browse">Swap for a different muscle group</button>' + `<button class="btn ghost block new-ex-btn" data-a="pk-custom">${icon('plus')} Make a new exercise</button>`;
      return;
    }
  }
  // Browsing without a search: what you've done lately, then the lifts most people start with.
  const shown = new Set();
  if (!picker.currentId && !q && picker.cat === 'all' && picker.muscle === 'all') {
    const recent = [];
    for (const s2 of [...db.sessions].reverse()) for (const e of s2.entries) if (!recent.includes(e.exerciseId) && db.exercises[e.exerciseId] && !['mobility', 'prehab'].includes(db.exercises[e.exerciseId].pattern) && match(db.exercises[e.exerciseId])) recent.push(e.exerciseId);
    const r = recent.slice(0, 6);
    if (r.length) { html += `<h3 class="sect">Recent</h3>${r.map((id) => pickRow(db.exercises[id])).join('')}`; r.forEach((id) => shown.add(id)); }
    const common = COMMON_LIFTS.filter((id) => db.exercises[id] && !shown.has(id) && match(db.exercises[id])).slice(0, 12);
    if (common.length) { html += `<h3 class="sect">Common lifts</h3>${common.map((id) => pickRow(db.exercises[id])).join('')}`; }
  }
  // Group the full list by main (first) primary muscle; compounds first within each group.
  const groups = {};
  let rare = 0;
  for (const ex of Object.values(db.exercises)) {
    if (ex.id === picker.currentId || !match(ex)) continue;
    // On-request exercises wait for a search or "Show more".
    if (!q && !picker.showRare && rankOf(db, ex) === 4) { rare++; continue; }
    const key = picker.muscle !== 'all' ? (ex.primary.includes(picker.muscle) ? picker.muscle : '_secondary') : ex.primary[0] || '_other';
    (groups[key] ||= []).push(ex);
  }
  const label = (k) => MUSCLES[k] || (k === '_secondary' ? `${MUSCLES[picker.muscle]} as a secondary muscle` : 'Other');
  const keys = [...Object.keys(MUSCLES), '_secondary', '_other'].filter((k) => groups[k]);
  html += keys.map((k) => {
    const fav = (x) => prefRank(db, x.id);
    const list = groups[k].sort((a, b) => fav(a) - fav(b) || rankOf(db, a) - rankOf(db, b) || (a.category === b.category ? a.name.localeCompare(b.name) : a.category === 'compound' ? -1 : 1));
    return `<h3 class="sect">${label(k)} <span class="muted small">${list.length}</span></h3>${list.map((ex) => pickRow(ex)).join('')}`;
  }).join('');
  if (rare || picker.showRare) html += `<button class="btn ghost block" data-a="pk-rare">${picker.showRare ? 'Show fewer' : `Show ${rare} more exercises`}</button>`;
  if (hiddenCount && picker.mode !== 'browse') html += `<button class="btn ghost block" data-a="pk-hidden">${picker.showHidden ? 'Hide' : 'Show'} ${hiddenCount} hidden exercises (never / not at this gym)</button>`;
  queueMicrotask(pickerBar);
  const on = (picker.cat !== 'all') + (picker.muscle !== 'all');
  const tag = $('#pk-filter-on'); if (tag) tag.textContent = on ? ` · ${on} on` : '';
  if (html) html += `<button class="btn ghost block new-ex-btn" data-a="pk-custom">${icon('plus')} Make a new exercise</button>`;
  el.innerHTML = html || `<div class="empty small-empty"><p class="muted">No matches${q ? ` for “${esc(picker.q.trim())}”` : ''}.</p>${q ? `<button class="btn primary" data-a="pk-custom" data-name="${esc(picker.q.trim())}">Create “${esc(picker.q.trim())}”</button>` : ''}</div>`;
}

function planItemFor(day, uid) {
  return db.plan[day]?.items.find((i) => i.uid === uid);
}

// Point a plan slot at a different exercise. A rotating slot stops rotating.
function swapInPlan(day, uid, newId) {
  const baseUid = db.activeSession?.entries[uid]?.parentUid || uid;
  const it = planItemFor(day, baseUid);
  if (!it) return;
  delete it.role;
  it.exerciseId = newId;
  it.manual = true; // chosen by hand: kept when the plan is rebuilt
  persist();
}

// Swap within today's workout. If sets were already logged, those stay with the original
// exercise and the new one is added right after it.
function swapInSession(uid, newId) {
  const session = ensureSession(ui.day);
  if (!session) return;
  const entry = session.entries[uid];
  const baseUid = entry.parentUid || uid;
  const planned = resolveDay(db, session.day).find((i) => i.uid === baseUid);
  const item = {
    uid, exerciseId: newId, group: entry.group, repMin: entry.repMin, repMax: entry.repMax,
    restSec: entry.restSec, sets: planned?.sets ?? entry.sets.length,
  };
  const logged = entry.sets.some((x) => x.done || x.pain);
  if (!logged) {
    const fresh = makeEntry(item, session.isDeload);
    Object.assign(entry, { exerciseId: newId, sets: fresh.sets, metric: fresh.metric, target: fresh.target, dropSet: false, painFree: false });
  } else {
    entry.sets = entry.sets.filter((x) => x.done || x.pain);
    const newUid = `${baseUid}-x${Date.now()}`;
    const fresh = makeEntry({ ...item, uid: newUid }, session.isDeload);
    session.entries[newUid] = { ...fresh, parentUid: baseUid, swappedFrom: entry.exerciseId };
    session.order.splice(session.order.indexOf(uid) + 1, 0, newUid);
  }
  persist();
}

// Editing a day before its workout starts (the night before, say): the change goes on this week's
// version of the day, and the workout isn't started. Reset in Plan undoes it.
function draftDay(day) {
  if (!weekOverride(db, day)?.items) adjustDay(db, day, { minutes: weekOverride(db, day)?.minutes || null, gymId: weekOverride(db, day)?.gymId || null });
  return db.week.days[day];
}
const extraPhase = (uid) => /^(warmup|cooldown)-/.exec(uid || '')?.[1];
function draftEdit(day, uid, fn) {
  const ph = extraPhase(uid);
  if (ph) {
    const cur = todayItems(day).filter((i) => i.phase === ph);
    if (!cur.some((i) => i.uid === uid)) return false;
    editExtraList(db, day, ph, cur, (list) => { const it = list.find((i) => i.uid === uid); fn(it, list); });
    persist();
    return true;
  }
  const o = draftDay(day);
  let hit = false;
  for (const list of [o.items, o.base || []]) { const it = list.find((i) => i.uid === uid); if (it) { fn(it, list); hit = true; } }
  if (!hit) { toast('You can change that once the workout starts.'); return false; }
  persist();
  return true;
}
const notStarted = () => !sessionFor(ui.day);

// Ramp-up sets planned before the workout starts: kept on this week's version of the day.
function draftWarm(uid) {
  const shown = todayItems(ui.day).find((i) => i.uid === uid);
  if (!shown || shown.phase) return null;
  const o = draftDay(ui.day);
  const it = o.items.find((i) => i.uid === uid);
  if (!it) return null;
  if (!it.warm) {
    const t = targetsFor(db, shown, isDeloadFor(ui.day));
    const gym = activeGym(db);
    it.warm = defaultWarm(shown.ex, roundToGym(shown.ex, t.weight, gym), gym).map((w) => ({ ...w, done: false }));
    const b = o.base?.find((i) => i.uid === uid);
    if (b) b.warm = it.warm;
  }
  return it.warm;
}

// Add an exercise to this week's version of a day, before its workout starts.
function addToDraft(day, exId, n = 0) {
  const o = draftDay(day);
  const ex = db.exercises[exId];
  const compound = ex.category === 'compound';
  const nextGroup = Math.max(0, ...o.items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
  const it = { uid: `${day}-${Date.now().toString(36)}${n}`, exerciseId: exId, group: String(nextGroup), sets: 3, repMin: compound ? 6 : 10, repMax: compound ? 10 : 15, restSec: compound ? 150 : 90, note: '', manual: true };
  o.items.push(it);
  if (o.base) o.base.push({ ...it });
  persist();
}

// Add an exercise to a weekday's plan with sensible defaults for its type.
function addToPlanDay(day, exId) {
  const plan = db.plan[day];
  if (!plan) return;
  const ex = db.exercises[exId];
  const compound = ex.category === 'compound';
  const nextGroup = Math.max(0, ...plan.items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
  plan.items.push({ uid: `${day}-${Date.now()}`, exerciseId: exId, group: String(nextGroup), sets: 3, repMin: compound ? 6 : 10, repMax: compound ? 10 : 15, restSec: compound ? 150 : 90, note: '' });
  persist();
}

// Add an exercise to today's workout only (the plan is unchanged).
function addToSession(exId) {
  const session = ensureSession(ui.day);
  if (!session) return;
  const ex = db.exercises[exId];
  const compound = ex.category === 'compound';
  const n = session.order.filter((u) => session.entries[u].added).length + 1;
  const uid = `add-${Date.now()}`;
  const item = { uid, exerciseId: exId, group: `+${n}`, sets: 3, repMin: compound ? 6 : 10, repMax: compound ? 10 : 15, restSec: compound ? 150 : 90 };
  session.entries[uid] = { ...makeEntry(item, session.isDeload), added: true };
  session.order.push(uid);
  persist();
}

function addPlanItemQuiet(exId) {
  const day = ui.planDay;
  const items = db.plan[day].items;
  const ex = db.exercises[exId];
  const nextGroup = Math.max(0, ...items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
  const defaults = ex.category === 'compound' ? { sets: 3, repMin: 6, repMax: 10, restSec: 150 } : { sets: 3, repMin: 10, repMax: 15, restSec: 90 };
  items.push({ uid: `${day}-${Date.now().toString(36)}${items.length}`, exerciseId: exId, group: String(nextGroup), note: '', manual: true, ...defaults });
  persist();
}

function addPlanItem(exId) {
  const day = ui.planDay;
  const items = db.plan[day].items;
  const ex = db.exercises[exId];
  const nextGroup = Math.max(0, ...items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
  const defaults = ex.category === 'compound'
    ? { sets: 3, repMin: 6, repMax: 10, restSec: 150 }
    : { sets: 3, repMin: 10, repMax: 15, restSec: 90 };
  items.push({ uid: `${day}-${Date.now()}`, exerciseId: exId, group: String(nextGroup), note: '', manual: true, ...defaults });
  persist();
  render();
  openPlanEdit(items.length - 1);
}




// ---------- Your own cues for an exercise ----------
// A few short reminders shown on the exercise screen. Suggestions: coaching cues for the big lifts,
// the form cues for this exercise, and a few that fit anything.
const MAX_CUES = 5;
function openCues(id) {
  const ex = db.exercises[id];
  if (!ex) return;
  const mine = db.exCues?.[id] || [];
  const form = String(EX_INFO[id]?.cues || '').split(' · ').filter(Boolean);
  const sugg = [...new Set([...(CUE_PRESETS[id] || []), ...form, ...GENERAL_CUES])].filter((c) => !mine.includes(c));
  const full = mine.length >= MAX_CUES;
  openSheet(`<h2>Cues · ${esc(ex.name)}</h2>
    <p class="muted small">Short reminders for this exercise. Up to ${MAX_CUES}.</p>
    <label class="toggle"><input type="checkbox" data-a="cues-show" ${db.settings.showCues === false ? '' : 'checked'}><span>Show cues above the sets<span class="pick-sub">For every exercise. When off, they're under Cues on the exercise screen.</span></span></label>
    ${mine.length ? `<div class="list-group cue-list">${mine.map((c, i) => `<div class="list-row"><span class="grow">${esc(c)}</span><button class="mini" data-a="cue-del" data-id="${id}" data-i="${i}" aria-label="Remove ${esc(c)}">${icon('x')}</button></div>`).join('')}</div>` : ''}
    ${full ? '' : `<div class="row cue-add"><input id="cue-new" class="search" type="text" maxlength="60" placeholder="Write your own" autocomplete="off" enterkeyhint="done"><button class="btn primary" data-a="cue-add" data-id="${id}">Add</button></div>
    ${sugg.length ? `<h3 class="sheet-h">Suggested</h3><div class="chips wrap">${sugg.slice(0, 14).map((c) => `<button class="chip" data-a="cue-pick" data-id="${id}" data-v="${esc(c)}">${icon('plus')} ${esc(c)}</button>`).join('')}</div>` : ''}`}
    <button class="btn plain block" data-a="close-sheet">Done</button>`);
}
function addCue(id, text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!t) return;
  db.exCues ||= {};
  const l = (db.exCues[id] ||= []);
  if (l.length >= MAX_CUES || l.includes(t)) return;
  l.push(t);
  persist(); openCues(id); render();
}

// The old 5K running goal (db.runGoal) becomes a 5K race plan on the same date, or is dropped if done.
function migrateRunGoal(d) {
  const g = d.runGoal;
  if (!g) return;
  delete d.runGoal;
  const date = addDays(g.start, (g.weeks || 8) * 7 - 2);
  if (d.event || !g.start || date < todayStr()) return;
  const cur = g.trials?.at(-1)?.sec || g.current5k;
  d.event = { type: 'race', sport: 'run', distance: '5k', start: g.start, date, goalSec: g.target5k || undefined, recentKey: '5k', recentSec: cur || undefined,
    vdotNow: cur ? vdotOf(5000, cur) : undefined, vdotGoal: g.target5k ? vdotOf(5000, Math.min(cur || g.target5k, g.target5k)) : undefined,
    sessions: g.runsPerWeek || 3, lifting: 'hybrid', created: Date.now(), migrated: true };
}

// ---------- Settings ----------

// Settings: grouped like iOS Settings — related options together, rarely used ones collapsed.
function screenSettings() {
  const s = db.settings;
  const wi = weekInfo(db);
  // Options that only apply to the original sample plan.
  const legacy = Object.values(db.plan).some((d) => d.items?.some((i) => i.role === 'rowCompound' || i.exerciseId === 'iso-row'));
  const p = db.profile;
  // Settings: a short list of pages, like iPhone Settings.
  const pages = {
    training: { title: 'Training', html: `    <div class="card">
      <div class="field"><span>Effort shown as</span><div class="segmented small-seg" role="radiogroup" aria-label="Effort scale">${[['rir', 'Reps in reserve'], ['rpe', 'RPE']].map(([v, l]) => `<button class="${(s.effortScale || 'rir') === v ? 'on' : ''}" data-a="set-effort-scale" data-v="${v}" role="radio" aria-checked="${(s.effortScale || 'rir') === v}">${l}</button>`).join('')}</div>
        <p class="muted small">Same measure either way: RPE 8 means 2 reps in reserve.</p></div>
      <div class="field"><span>Week starts on</span><select data-a="week-start" aria-label="Week starts on">${['mon', 'sun', 'sat', 'tue', 'wed', 'thu', 'fri'].map((d) => `<option value="${d}" ${(db.settings.weekStart || 'mon') === d ? 'selected' : ''}>${FULL_DAY[d]}</option>`).join('')}</select></div>
      <div class="field"><span>Exercise variety</span>
        <div class="segmented small-seg" role="radiogroup" aria-label="Exercise variety">${Object.entries(VARIETY).map(([k, v]) => `<button class="${(s.variety || 'low') === k ? 'on' : ''}" data-a="set-variety" data-v="${k}" role="radio" aria-checked="${(s.variety || 'low') === k}">${v.name}</button>`).join('')}</div>
        <p class="muted small">${VARIETY[s.variety || 'low'].desc} ${refChips(['kassiano2022', 'bazvalle2019'])}</p></div>
      <label class="toggle"><input type="checkbox" data-a="set-extra" data-k="warmupRoutine" ${s.warmupRoutine ? 'checked' : ''}><span>Warm-up routine before lifting</span></label>
      <label class="toggle"><input type="checkbox" data-a="set-extra" data-k="cooldownRoutine" ${s.cooldownRoutine ? 'checked' : ''}><span>Cool-down stretch after lifting</span></label>
      <label class="toggle"><input type="checkbox" data-a="sound" ${s.sound ? 'checked' : ''}><span>Beep when rest ends</span></label>
    </div>
    <h2 class="group-title">Progression</h2>
    <div class="card">
      <div class="field"><span>For your focus lifts ${helpBtn()}</span><p class="help-text" hidden>How your focus lifts move forward. Every other lift adds reps, then weight. You can also pick a progression for any single lift from its options.</p>
        ${progressionList(PROGRESSIONS[s.progression] ? s.progression : 'double', recommendProgression(db.profile), 'set-progression')}</div>
    </div>
    <details class="adv-settings"><summary>Advanced</summary>
    <h2 class="group-title">Blocks and deloads</h2>
    <div class="card">
      <div class="field"><span>Block length (deload in the last week)</span>
        <div class="row stepper-row"><button class="step" data-a="deload-weeks" data-v="-1" aria-label="Shorter block" ${s.deloadEvery <= 3 ? 'disabled' : ''}>−</button><b class="tnum">${s.deloadEvery} weeks</b><button class="step" data-a="deload-weeks" data-v="1" aria-label="Longer block" ${s.deloadEvery >= 8 ? 'disabled' : ''}>+</button></div></div>
      <label class="toggle"><input type="checkbox" data-a="deload-off" ${s.deloadOff ? 'checked' : ''}><span>No scheduled deloads (deload when you choose, from day options)</span></label>
      <div class="field"><span>Deload week</span><div class="segmented small-seg" role="radiogroup" aria-label="Deload style">${Object.entries(DELOAD_STYLES).map(([k, v]) => `<button class="${deloadOf(db).style === k ? 'on' : ''}" data-a="deload-style" data-v="${k}" role="radio" aria-checked="${deloadOf(db).style === k}">${v.name}</button>`).join('')}</div><p class="muted small">${esc(deloadText(db))}. Percentage programs like 5/3/1 use their own deload.</p></div>
      <div class="field"><span>Accessories in a deload</span><div class="segmented small-seg" role="radiogroup" aria-label="Accessories in a deload">${Object.entries(DELOAD_ACCESSORIES).map(([k, v]) => `<button class="${deloadOf(db).accessories === k ? 'on' : ''}" data-a="deload-acc" data-v="${k}" role="radio" aria-checked="${deloadOf(db).accessories === k}">${v}</button>`).join('')}</div></div>
      <div class="field"><span>Effort ramp: reps in reserve from week 1 to the week before deload</span>
        <div class="row"><div class="segmented small-seg grow" role="radiogroup" aria-label="Week 1 reps in reserve">${[2, 3, 4].map((n) => `<button class="${(s.rampStart ?? 3) === n ? 'on' : ''}" data-a="ramp-start" data-v="${n}" role="radio" aria-checked="${(s.rampStart ?? 3) === n}">${n}</button>`).join('')}</div>
        <span class="muted">→</span>
        <div class="segmented small-seg grow" role="radiogroup" aria-label="Last week reps in reserve">${[0, 1, 2].map((n) => `<button class="${(s.rampEnd ?? db.profile?.rx?.rirLo ?? 1) === n ? 'on' : ''}" data-a="ramp-end" data-v="${n}" role="radio" aria-checked="${(s.rampEnd ?? db.profile?.rx?.rirLo ?? 1) === n}">${n}</button>`).join('')}</div></div></div>
      <div class="field"><span>Current week of program · week ${wi.cyclePos} of ${wi.cycleLen} in this block${wi.isDeload ? ' (deload)' : ''}</span>
        <div class="row">${stepper('set-week', wi.week, 1)}<button class="btn" data-a="set-week">Set</button></div></div>
    </div>
    <h2 class="group-title">Core</h2>
    <div class="card">
      <div class="field"><span>Core</span>
        <div class="segmented small-seg wrap-seg" role="radiogroup" aria-label="Core placement">${Object.entries(CORE_PLACEMENTS).map(([k, v]) => `<button class="${(s.corePlacement || 'end') === k ? 'on' : ''}" data-a="set-core" data-v="${k}" role="radio" aria-checked="${(s.corePlacement || 'end') === k}">${v.name}</button>`).join('')}</div>
        <p class="muted small">${CORE_PLACEMENTS[s.corePlacement || 'end'].desc} ${refChips(['mcgill2010', 'hibbs2008', 'granata2008'])}</p></div>
    </div>
    <h2 class="group-title">Logging</h2>
    <div class="card">
      <label class="toggle"><input type="checkbox" data-a="set-warmups" ${s.warmups ? 'checked' : ''}><span>Ramp-up sets on the first big lift</span></label>
      <label class="toggle"><input type="checkbox" data-a="set-ask-rir" ${s.askRir !== false ? 'checked' : ''}><span>Ask how many reps were left after each set</span></label>
      <label class="toggle"><input type="checkbox" data-a="set-autoadvance" ${s.autoAdvance !== false ? 'checked' : ''}><span>Auto-advance in supersets</span></label>
      <label class="toggle"><input type="checkbox" data-a="set-ramp" ${s.rampEffort ? 'checked' : ''}><span>Ramp up effort through each block (3 to 1 reps in reserve)</span></label>
      ${legacy ? `<details class="sub-details"><summary>Sample-plan options</summary>
        <div class="field"><span>Thursday row compound</span><div class="row between"><b>${esc(db.exercises[ROW_ROTATION[s.rowRotation % 3]].name)}</b><button class="mini" data-a="rotate-yes">Rotate now</button></div></div>
        <label class="toggle"><input type="checkbox" data-a="race" ${s.raceBlock ? 'checked' : ''}><span>Race block (deadlift moves to Monday, RDL on Friday, no glute ham raises)</span></label>
      </details>` : ''}
      <details class="sub-details"><summary>Weight jumps for new exercises</summary>
        <div class="grid2">${Object.entries(TYPES).map(([k, v]) => `<div class="field"><span>${v} (${wUnit()})</span><input type="text" inputmode="decimal" data-a="def-inc" data-k="${k}" value="${toDisp(s.defaultIncrements[k])}"></div>`).join('')}</div>
        <button class="btn block" data-a="apply-inc">Apply to all existing exercises</button>
      </details>
    </div>
    </details>` },
    gym: { title: 'Gym', html: `    ${extras.gymCard()}` },
    appearance: { title: 'Appearance and units', html: `
    <h2 class="group-title">Weight units</h2>
    <div class="card"><div class="segmented small-seg" role="radiogroup" aria-label="Weight units">${[['lb', 'Pounds (lb)'], ['kg', 'Kilograms (kg)']].map(([v, l]) => `<button class="${wUnit() === v ? 'on' : ''}" data-a="set-units" data-v="${v}" role="radio" aria-checked="${wUnit() === v}">${l}</button>`).join('')}</div>
      <p class="muted small">Everything is saved the same way, so you can switch back at any time.</p></div>
    <h2 class="group-title">Style</h2>    <div class="card">
      <div class="style-pick" role="radiogroup" aria-label="Style">${[['light', 'Chalk', 'Light, matte'], ['steel', 'Steel', 'Cool, brushed'], ['dark', 'Rubber', 'Dark, warm']].map(([t, l, sub]) => { const on = resolvedTheme() === t; return `<button class="${on ? 'on' : ''}" data-a="theme" data-v="${t}" role="radio" aria-checked="${on}"><span class="sw ${{ light: 'chalk', steel: 'steel', dark: 'rubber' }[t]}"><b></b><i></i></span><span>${l}<br><small>${sub}</small></span></button>`; }).join('')}</div>
      <label class="toggle"><input type="checkbox" data-a="theme-auto" ${s.theme === 'system' ? 'checked' : ''}><span>Match iPhone light and dark mode<span class="pick-sub">Chalk in light mode, ${s.darkStyle === 'steel' ? 'Steel' : 'Rubber'} in dark mode</span></span></label>
      <label class="toggle"><input type="checkbox" data-a="texture" ${s.texture === false ? '' : 'checked'}><span>Texture<span class="pick-sub">Chalk dust, diamond plate or rubber floor behind the screens</span></span></label>
      <div class="field"><span>Motion</span><div class="segmented small-seg" role="radiogroup" aria-label="Motion">${[['full', 'Full'], ['calm', 'Calm']].map(([v, l]) => `<button class="${(s.motion || 'full') === v ? 'on' : ''}" data-a="motion" data-v="${v}" role="radio" aria-checked="${(s.motion || 'full') === v}">${l}</button>`).join('')}</div></div>
      <p class="muted small">Text follows your iPhone's text size (Settings → Display & Brightness → Text Size).</p>
    </div>` },
    account: { title: 'Account and sync', html: acctUi.page() },
    backup: { title: 'Backup and data', html: `    ${backupTop()}
    ${extras.dataCard()}
    <h2 class="group-title">Reset</h2>
    <div class="list-group">
      <button class="list-row danger-row" data-a="reset-all"><span class="grow">Erase all data</span></button>
    </div>
    <p class="muted small center pad">ProFitz (working title) · ${db.sessions.length} workouts logged</p>` },
  };
  const pg = pages[ui.setPage];
  if (pg) return `<header class="top"><button class="back" data-a="settings-back" aria-label="Back">${icon('left')}</button><h1 class="grow">${pg.title}</h1></header>${pg.html}`;
  const row = (a, v, title, sub) => `<button class="list-row" data-a="${a}" ${v ? `data-v="${v}"` : ''}><span class="grow"><b>${title}</b>${sub ? `<span class="pick-sub">${sub}</span>` : ''}</span>${icon('right', 'chev')}</button>`;
  const prog = PROGRESSIONS[s.progression] ? PROGRESSIONS[s.progression].name : PROGRESSIONS.double.name;
  const lastBk = s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null;
  return `<header class="top"><button class="back" data-a="settings-back" aria-label="Back">${icon('left')}</button><h1 class="grow">Settings</h1></header>
    <div class="list-group">
      ${row('settings-page', 'account', 'Account and sync', esc(acctUi.summary()))}
      ${account()?.token ? row('ppl-my-profile', '', 'Your profile', 'Photo, username and bio') : ''}
    </div>
    <div class="list-group">
      ${row('open-builder', '', 'Training goals', p ? 'Plan builder · ' + (EXPERIENCE[p.experience]?.label || '') : 'Set up your goals')}
      ${row('settings-page', 'training', 'Training', `Week starts ${FULL_DAY[s.weekStart || 'mon']} · ${esc(prog)}`)}
      ${row('goal-open', '', 'Big goal', esc(goals.summary()))}
      ${row('settings-page', 'gym', 'Gym', esc(activeGym(db).name))}
    </div>
    <div class="list-group">
      ${row('settings-page', 'backup', 'Backup and data', lastBk ? `Last backup ${lastBk}` : 'No backup yet')}
      ${row('health-setup', '', 'Apple Health', 'Send workout calories to Health')}
      <label class="list-row toggle-row"><span class="grow"><b>Food tracking</b><span class="pick-sub">${foodOn() ? 'Food tab, calorie and protein targets' : 'Off. Turn on to show the Food tab'}</span></span><input type="checkbox" switch data-a="set-food" ${foodOn() ? 'checked' : ''} aria-label="Food tracking"></label>
      ${row('settings-page', 'appearance', 'Appearance and units', `${{ dark: 'Rubber', light: 'Chalk', system: 'Match iPhone' }[s.theme] || ''} · ${wUnit()}`)}
      ${row('open-share', '', 'Share the app', '')}
      ${row('tour-replay', '', 'Show the tour again', '')}
      <label class="list-row toggle-row"><span class="grow"><b>Help improve the app's estimates</b><span class="pick-sub">${shareChecks() ? 'Tested maxes, starting weights, workout lengths and progress, without your name, when signed in' : 'Off. Nothing is shared'}</span></span><input type="checkbox" switch data-a="set-share-checks" ${shareChecks() ? 'checked' : ''} aria-label="Help improve the app's estimates"></label>
      <a class="list-row" href="privacy.html#research" target="_blank" rel="noopener"><span class="grow"><b>Privacy policy</b></span>${icon('right', 'chev')}</a>
    </div>
    <p class="muted small center pad">ProFitz (working title) · ${db.sessions.length} workouts logged</p>`;
}

// ---------- Feature modules ----------

// Backup: an account is the way to keep a copy now; the older encrypted cloud backup (with its
// server address and access key) stays for people already using it, folded away for everyone else.
function backupTop() {
  const top = account()
    ? `<div class="card"><b>Synced to your account</b><p class="small muted">${esc(acctUi.summary())}. Your plan, workouts, food and body data are kept on the server and on every phone you sign in on.</p><button class="btn block" data-a="settings-page" data-v="account">Account and sync</button></div>`
    : '<div class="card"><b>Back up with an account</b><p class="small">An account keeps a copy of your data on the server and syncs it to your other phones. Sign in with Face ID; no password.</p><button class="btn primary block" data-a="settings-page" data-v="account">Create an account</button></div>';
  return top + (cloudReady() ? cloud.card() : `<details class="adv-settings"><summary>Encrypted cloud backup</summary>${cloud.card()}</details>`);
}

function refChips(ids) {
  return (ids || []).map((id) => REFS[id] ? `<button class="ref" data-a="ref-sheet" data-ids="${ids.join(',')}">${refNum(id)}</button>` : '').join('');
}

function openRefs(ids) {
  openSheet(`<h2>Sources</h2>${ids.filter((id) => REFS[id]).map((id) => `<div class="ref-item"><span class="ref">${refNum(id)}</span><div><a href="${REFS[id].url}" target="_blank" rel="noopener">${esc(REFS[id].cite)}</a><p class="muted small">${esc(REFS[id].finding)}</p></div></div>`).join('')}
    <button class="btn block" data-a="close-sheet">Close</button>`);
}

const ctx = {
  get db() { return db; },
  ui, $, esc, toast, ask, persist, render, openSheet, closeSheet, stepper, num, fmtDate, lineChart, refChips,
  replaceDb(next) { db = next; allowReplace(); ui.saveBlocked = null; persist(); applyTheme(); render(); },
  haptic: () => haptic(),
  // The workout entry for an exercise; before a workout starts, the planned item (ensure=true starts one).
  sessionEntry(uid, ensure = false) {
    const s = ensure ? ensureSession(ui.day) : sessionFor(ui.day);
    return s?.entries[uid] || (ensure ? null : todayItems(ui.day).find((i) => i.uid === uid) || null);
  },
  stopForPain(uid, i) {
    const s = ensureSession(ui.day);
    const entry = s?.entries[uid];
    if (!entry) return;
    const idx = i ?? entry.sets.findIndex((x) => !x.done);
    if (idx >= 0 && entry.sets[idx] && !entry.sets[idx].done) entry.sets[idx].pain = true;
    entry.pain = true;
    stopRest();
  },
  // From the big goal: a max-out day with these lifts picked (the biggest gaps first).
  openMaxDay(ids = []) {
    const ok = new Set(maxCandidates().map((c) => c.ex.id));
    ui.maxDay = { sel: ids.filter((id) => ok.has(id)).slice(0, 4) };
    closeSheet(); setTimeout(() => openMaxDay(dayKeyOf(todayStr())), 0);
  },
  swapEntry(uid, newId) { swapInSession(uid, newId); render(); toast(`Swapped to ${db.exercises[newId].name}.`); },
  tryWorkout(ids, when, name) {
    if (when === 'now') {
      if (db.activeSession) return toast('Finish or discard the current workout first.');
      ui.day = defaultDay(); startSession(ui.day, true);
      for (const id of ids) addToSession(id);
      db.activeSession.name = name;
      persist(); ui.tab = 'today'; window.scrollTo(0, 0); render();
      return toast(`Started ${name}.`);
    }
    ids.forEach((id, n) => addToDraft(when, id, n));
    persist(); render();
    toast(`Added ${ids.length} exercises to this ${FULL_DAY[when]}.`);
  },
  sessionFor: (day) => sessionFor(day),
  focus: () => focusFor(db, blockInfo(db).index) || [],
  helpBtn: () => helpBtn(),
  thumb: (ex) => thumb(ex),
  muscleLine: (ex) => muscleLine(ex),
  isAvailable: (ex) => isAvailable(db, ex),
  focusFor: (index) => focusFor(db, index),
  planSwap: (day, uid, newId) => swapInPlan(day, uid, newId),
  canTakeOff: (d) => train.canTakeOff(d),
  // A new main lift goes first in the day, with heavy-compound defaults.
  planAddTop(day, exId) {
    addToPlanDay(day, exId);
    const items = db.plan[day].items;
    const it = items.pop();
    items.unshift({ ...it, sets: 3, repMin: 4, repMax: 8, restSec: 180, manual: true });
    relabel(items, (x) => `g${groupNum(x.group)}`);
  },
  reapplyVariety: () => applyVariety(db, db.settings.variety || 'low', focusFor(db, blockInfo(db).index) || []),
  fresh: () => freshness(currentFatigue(db)),
  openCardioOptions: (day) => openCardioAll(day),
  startTemplate: (id) => actions['tpl-start']({ id }),
  // Append a template (e.g. a finisher) to today's workout as one linked circuit.
  addTemplateToSession(tpl) {
    const session = ensureSession(ui.day);
    if (!session) return;
    const start = Math.max(0, ...session.order.map((u) => parseInt(groupNum(session.entries[u].group), 10) || 0)) + 1;
    for (const it of templateItems(tpl, start, 'fin')) {
      session.entries[it.uid] = { ...makeEntry(it, false), added: true };
      session.order.push(it.uid);
    }
    persist(); render();
  },
};
const food = createFood(ctx);
const year = createYear(ctx);
const extras = createExtras(ctx);
const cloud = createCloud(ctx);
const acctUi = createAccountUi(ctx);
const people = createPeople(ctx);
ctx.people = people;
afterPersist = () => { acctUi.schedule(); people.schedule(); };
const pain = createPain(ctx);
const train = createTrain(ctx);
const focusUi = createFocus(ctx);
const exEditor = createExerciseEditor(ctx);
const planTools = createPlanTools(ctx);
const health = createHealth(ctx);
const goals = createGoals(ctx);
const streak = createStreak(ctx);
const eventUi = createEvent(ctx);
const tour = createTour(ctx);

// ---------- Render ----------

const TABS = [
  ['today', 'Train', '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>'],
  ['plan', 'Plan', '<path d="M4 10h16M7 3v4M17 3v4M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z"/>'],
  ['food', 'Food', '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 0-3 3-3 6s1 4 3 4v8"/>'],
  ['progress', 'Progress', '<path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/>'],
  ['people', 'People', '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.6-3.3 2.9-5.2 5.5-5.2s4.9 1.9 5.5 5.2"/><circle cx="17" cy="9" r="2.6"/><path d="M15.8 14.3c2.3-.2 4.1 1.4 4.7 4.4"/>'],
];
// People needs an account, so it shows only when signed in.
const peopleOn = () => !!account()?.token;
// Food is hidden when food tracking is off (Food tab, bottom; back on from Settings).
const foodOn = () => db.settings.foodTracking !== false;
function visibleTabs() {
  return TABS.filter(([k]) => (k !== 'food' || foodOn()) && (k !== 'people' || peopleOn()));
}
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.07-.4.1-.8.1-1.2z"/></svg>';
const MAIN_SCREENS = ['today', 'plan', 'food', 'history', 'body', 'people'];

function progressTabs() {
  const t = ui.tab === 'body' ? 'body' : 'history';
  return `<div class="segmented" role="tablist" aria-label="Progress view">
    <button class="${t === 'history' ? 'on' : ''}" data-a="progress-view" data-v="history" role="tab" aria-selected="${t === 'history'}">Training</button>
    <button class="${t === 'body' ? 'on' : ''}" data-a="progress-view" data-v="body" role="tab" aria-selected="${t === 'body'}">Body</button>
  </div>`;
}

// ---------- Screen transitions ----------
// A new screen slides in: pushed screens (an exercise, the summary, settings) from the right, going
// back from the left, and switching tabs fades up. Changes within a screen are patched in place.
const PUSHED = ['exercise', 'summary', 'builder', 'edit-session', 'settings'];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function screenKey() {
  if (ui.tab === 'exercise') return `exercise:${ui.exUid}`;
  if (ui.tab === 'history' && ui.chartEx) return `chart:${ui.chartEx}`;
  if (ui.tab === 'history' && ui.historyEx) return `history:${ui.historyEx}`;
  if (ui.tab === 'history' && ui.progSub) return `history:${ui.progSub}`;
  if (ui.tab === 'body') return 'history:body';
  if (ui.tab === 'plan' && ui.planView && ui.planView !== 'week') return `plan:${ui.planView}`;
  if (ui.tab === 'settings' && ui.setPage) return `settings:${ui.setPage}`;
  if (ui.tab === 'people' && (ui.people?.client || ui.people?.profile)) return `people:${ui.people.profile ? `profile-${ui.people.profile}` : ui.people.edit ? 'edit' : 'client'}`;
  return ui.tab;
}
function navDir(from, to) {
  const [fa, fb] = from.split(':');
  const [ta, tb] = to.split(':');
  if (fa === 'exercise' && ta === 'exercise') {
    const order = sessionFor(ui.day)?.order || todayItems(ui.day).map((i) => i.uid);
    return order.indexOf(tb) < order.indexOf(fb) ? 'back' : 'forward';
  }
  if (fa === ta) return fb === undefined || (tb && tb.startsWith(`${fb}-`)) ? 'forward' : 'back';
  if (PUSHED.includes(ta) && !PUSHED.includes(fa)) return 'forward';
  if (PUSHED.includes(fa) && !PUSHED.includes(ta)) return 'back';
  return 'fade';
}
// Scroll position per screen (key from screenKey), for returning to the same spot on Back.
const scrollMem = {};
let navFrom = null;
function animateIn(main, dir) {
  if (reduceMotion.matches || !main.animate) return;
  const x = dir === 'forward' ? 32 : dir === 'back' ? -32 : 0;
  const from = { opacity: 0, transform: x ? `translateX(${x}px)` : 'translateY(10px)' };
  const opts = { duration: x ? 440 : 360, delay: 60, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)', fill: 'backwards' };
  // The exercise screen animates its parts, so its pinned Next button keeps its place.
  for (const el of [...main.children].flatMap((c) => (c.matches('.ex-screen') ? [...c.children] : [c]))) {
    // The live workout bar stays put; pinned buttons only fade (moving them would detach them).
    if (el.matches('.workout-bar, .back-to-workout')) continue;
    if (el.matches('.cta, .ex-nav')) { el.animate([{ opacity: 0 }, { opacity: 1 }], opts); continue; }
    el.animate([from, { opacity: 1, transform: 'none' }], opts);
  }
}

function render() {
  if (!db) return;
  const screens = {
    today: screenToday, summary: screenSummary, history: screenHistory, body: screenBody, food: () => food.screen(), people: () => people.screen(),
    plan: screenPlan, settings: screenSettings, builder: screenBuilder, 'edit-session': screenEditSession, exercise: screenExercise,
  };
  // A tab that was switched off (food tracking, or signed out of People) falls back to Train.
  if ((ui.tab === 'food' && !foodOn()) || (ui.tab === 'people' && !peopleOn())) ui.tab = 'today';
  // Workout view: once a workout starts, Train and the exercise screen drop the tab bar and extras.
  if (!db.activeSession) ui.peek = false;
  const inWorkout = !!db.activeSession && ['today', 'exercise'].includes(ui.tab) && !ui.peek;
  document.body.classList.toggle('in-workout', inWorkout);
  // Patch the screen in place (no flash, no jump). A different screen is swapped in whole.
  const main = $('#main');
  const y = window.scrollY;
  const html = (screens[ui.tab] || screenToday)();
  const key = screenKey();
  const prevKey = main.dataset.key;
  if (main.dataset.screen === ui.tab && prevKey === key) morph(main, html); else { main.innerHTML = html; main.dataset.screen = ui.tab; }
  main.dataset.key = key;
  let restoreY = y;
  if (prevKey && prevKey !== key) {
    // Remember the screen being left; going back to a remembered screen returns to that spot.
    scrollMem[prevKey] = navFrom?.key === prevKey ? navFrom.y : y;
    const dir = navDir(prevKey, key);
    // (Moving between exercises always starts at the top of the next one.)
    const between = prevKey.startsWith('exercise:') && key.startsWith('exercise:');
    restoreY = dir === 'back' && !between && scrollMem[key] != null ? scrollMem[key] : window.scrollY;
    animateIn(main, dir);
    if (ui.tab === 'progress') fillRings();
  }
  navFrom = null;
  if (Math.abs(window.scrollY - restoreY) > 1 && document.body.style.position !== 'fixed') window.scrollTo(0, restoreY);
  // Elsewhere in the app mid-workout: a pill to get back.
  if (db.activeSession && !['today', 'exercise', 'summary'].includes(ui.tab)) $('#main').insertAdjacentHTML('beforeend', '<button class="back-to-workout" data-a="back-to-workout">Back to workout</button>');
  if (!isTextField(document.activeElement)) document.body.classList.remove('typing');
  refreshRecovery();
  tour.maybe();
  if (ui.tab === 'summary' && ui.summaryFresh) countUp();
  // Settings is reached from a gear in the header of each main screen.
  const header = $('#main header.top');
  const subPage = (ui.tab === 'plan' && ui.planView && ui.planView !== 'week') || (ui.tab === 'history' && (ui.chartEx || ui.historyEx || ui.progSub)) || ui.tab === 'body';
  if (header && MAIN_SCREENS.includes(ui.tab) && !['today', 'food', 'people'].includes(ui.tab) && !subPage) {
    header.insertAdjacentHTML('beforeend', `<button class="icon-btn" data-a="open-settings" aria-label="Settings">${GEAR}</button>`);
  }
  const active = { exercise: 'today', summary: ui.summaryFresh ? 'today' : 'progress', builder: 'plan', 'edit-session': 'progress', history: 'progress', body: 'progress', settings: ui.prevTab === 'history' || ui.prevTab === 'body' ? 'progress' : ui.prevTab }[ui.tab] || ui.tab;
  $('#tabs').innerHTML = visibleTabs().map(([k, label, icon]) => `
    <button class="tab ${k === active ? 'on' : ''}" data-a="tab" data-tab="${k}" aria-current="${k === active ? 'page' : 'false'}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${label}</span>${k === 'plan' && reviewCard() ? '<span class="tab-dot" aria-label="New: last week\'s review"></span>' : ''}${k === 'people' && people.pendingCount() ? `<span class="tab-badge" aria-label="${people.pendingCount()} new">${people.pendingCount()}</span>` : ''}
    </button>`).join('');
  renderRest();
}

// ---------- Events ----------

const actions = {
  ...builderActions,
  tab: (d) => { ui.chartEx = null; ui.chartFrom = null; ui.infoFrom = null; if (d.tab === 'today') ui.peek = false; if (!$('#sheet').hidden) closeSheet(); ui.summaryFresh = false; ui.selecting = false; ui.tab = d.tab === 'progress' ? 'history' : d.tab; if (d.tab === 'progress') { ui.progSub = null; ui.historyEx = null; } if (d.tab === 'plan') ui.planView = 'week'; if (d.tab === 'today') ui.summaryId = null; if (d.tab === 'history') ui.historyEx = null; if (d.tab === 'people') { if (ui.people) { ui.people.client = null; ui.people.edit = null; ui.people.profile = null; } people.refresh(); } window.scrollTo(0, 0); render(); },
  day: (d) => { ui.day = d.day; ui.tab = 'today'; ui.showCardio = false; ui.selecting = false; render(); },
  'open-set': (d) => { if (notStarted()) return toast('Start the workout to change this.', { label: 'Start', a: 'start-workout' }); openSetSheet(d.uid, +d.i); },
  'leave-workout-view': () => { closeSheet(); ui.peek = true; render(); toast('Your workout keeps running. Tap "Back to workout" to return.'); },
  'back-to-workout': () => { ui.peek = false; ui.day = db.activeSession.day; ui.tab = 'today'; window.scrollTo(0, 0); render(); },
  // Goals per muscle group or per exercise
  'set-mgoal': (d) => {
    db.muscleGoals ||= {};
    if (d.v) db.muscleGoals[d.g] = d.v; else delete db.muscleGoals[d.g];
    const n = applyGoals(db);
    persist(); render(); refreshRecovery();
    toast(d.v ? `${groupById(d.g).name}: ${MGOALS[d.v].name.toLowerCase()}. ${n} exercise${n === 1 ? '' : 's'} updated.` : `${groupById(d.g).name} follows your plan's goals again.`);
  },
  'set-exgoal': (d) => {
    const it = db.plan[ui.day]?.items.find((x) => x.uid === d.uid);
    if (!it) return toast('This one isn\'t in your weekly plan.');
    if (d.v) it.goal = d.v; else delete it.goal;
    applyGoals(db);
    persist(); closeSheet(); render();
    toast(d.v ? `Set to ${MGOALS[d.v].name.toLowerCase()}: ${it.repMin}–${it.repMax} reps.` : 'Follows the muscle\'s goal again.');
  },
  'warm-check': (d) => { if (notStarted() && !ensureSession(ui.day)) return; const w = warmFor(d.uid); if (!w?.[+d.i]) return; w[+d.i].done = !w[+d.i].done; (ui.warmOpen ||= {})[d.uid] = true; persist(); haptic(); render(); },
  'warm-add': (d) => { const w = warmFor(d.uid); if (!w) return; const last = w[w.length - 1] || { weight: 45, reps: 5 }; w.push({ weight: last.weight, reps: last.reps, done: false }); (ui.warmOpen ||= {})[d.uid] = true; persist(); render(); },
  'warm-del': (d) => { const w = warmFor(d.uid); if (!w) return; w.splice(+d.i, 1); persist(); render(); },
  pause: () => {
    const s = db.activeSession;
    if (!s || s.pausedAt) return;
    s.pausedAt = Date.now();
    stopRest(); releaseAwake(); persist(); render();
    toast('Workout paused. The clock stops until you resume.');
  },
  resume: () => { resumeSession(); persist(); render(); },
  'cal-month': (d) => { ui.calMonth = d.v; render(); },
  'cal-day': (d) => {
    const list = db.sessions.filter((s) => s.date === d.date);
    if (!list.length) return openBackfill(d.date);
    if (list.length === 1 && !d.more) return actions.summary({ id: list[0].id });
    openSheet(`<h2>${fmtDate(d.date)}</h2><div class="list-group">${list.map((s) => `<button class="list-row" data-a="summary" data-id="${s.id}"><span class="grow"><b>${s.freestyle ? 'Custom workout' : esc(db.plan[s.day]?.name || 'Workout')}</b><span class="pick-sub">${Math.round(workoutBurn(db, s).minutes)} min</span></span>${icon('right', 'chev')}</button>`).join('')}</div><button class="btn block" data-a="close-sheet">Close</button>`);
  },
  'backfill-go': (d) => {
    const date = d.date;
    const tpl = d.tpl;
    const items = tpl ? resolveDay(db, tpl, { template: true }).filter((i) => i.ex.category !== 'conditioning' && !['mobility', 'prehab'].includes(i.ex.pattern)) : [];
    const gym = activeGym(db);
    const start = parseDate(date).setHours(17, 0, 0, 0);
    const entries = items.map((it) => {
      const t = targetsFor(db, it, false);
      const w = t.weight == null ? 0 : roundToGym(it.ex, t.weight, gym);
      return { uid: `b${start}-${it.uid}`, exerciseId: it.exerciseId, name: it.ex.name, group: it.group, repMin: it.repMin, repMax: it.repMax, sets: Array.from({ length: it.sets }, () => ({ weight: w, reps: t.reps })) };
    });
    const minutes = tpl ? estimateMinutes(items) : 45;
    // A past workout: history, volume, calories and calendar, but it doesn't move progression targets.
    const s = { id: `s${start}`, date, day: tpl || dayKeyOf(date), freestyle: tpl ? undefined : true, startedAt: start, finishedAt: start + minutes * 60000, backfilled: true, entries, results: [], prs: [], stateBefore: {} };
    db.sessions.push(s);
    db.sessions.sort((a, b) => (a.finishedAt || 0) - (b.finishedAt || 0));
    persist(); closeSheet();
    actions['edit-session']({ id: s.id });
    toast(tpl ? 'Filled in from your plan.' : 'Add the exercises you did.');
  },
  'rec-pick': (d) => { ui.recSel = d.g ? { group: d.g } : { area: d.m, side: null }; refreshRecovery(); },
  // A "?" next to a label shows or hides its explanation.
  help: (d, el) => { const p = el.closest('.field, .help-wrap, label, h3, div')?.querySelector('.help-text') || el.parentElement.nextElementSibling; if (!p) return; p.hidden = !p.hidden; el.setAttribute('aria-expanded', String(!p.hidden)); },
  // Reps left in the tank, from the chips under a just-logged set.
  'rir-quick': (d) => {
    const s = sessionFor(ui.day)?.entries[d.uid]?.sets[+d.i];
    if (!s) return;
    s.rir = +d.v;
    ui.rirAsk = null; persist(); render(); haptic();
    if (logSet.go) { clearTimeout(logSet.adv); const g = logSet.go; logSet.go = null; setTimeout(g, 150); }
  },
  'rir-later': () => { ui.rirAsk = null; render(); },
  'set-ask-rir': (d, el) => { db.settings.askRir = !!el.checked; persist(); render(); },
  // Swipe a set: make it a drop set (or back to a normal set).
  'swipe-drop': (d) => {
    const s = ensureSession(ui.day)?.entries[d.uid]?.sets[+d.i];
    if (!s) return;
    if (s.type === 'd') delete s.type; else s.type = 'd';
    persist(); render(); toast(s.type === 'd' ? `Set ${+d.i + 1} is a drop set.` : `Set ${+d.i + 1} is a normal set.`);
  },
  'set-type': (d, el) => {
    const s = sessionFor(ui.day)?.entries[d.uid]?.sets[+d.i];
    if (!s) return;
    if (d.v) s.type = d.v; else delete s.type;
    if (d.v === 'f') { s.rir = 0; sheetState.rir = 0; }
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
    persist(); render();
  },
  'copy-prev': (d) => {
    const sx = ensureSession(ui.day);
    const s = sx?.entries[d.uid]?.sets[+d.i];
    if (!s || s.done) return;
    s.weight = +d.w; s.reps = +d.r;
    persist(); haptic(); render();
  },
  'del-set': (d) => {
    if (notStarted()) {
      const it = todayItems(ui.day).find((i) => i.uid === d.uid);
      if ((it?.sets || 1) <= 1) return toast('An exercise needs at least one set. Remove the exercise instead.');
      if (draftEdit(ui.day, d.uid, (i) => { i.sets = Math.max(1, (i.sets || 1) - 1); })) render(); return;
    }
    const sx = ensureSession(ui.day);
    const e = sx?.entries[d.uid];
    if (!e) return;
    if (e.sets.length <= 1) return toast('An exercise needs at least one set. Remove the exercise instead.');
    e.sets.splice(+d.i, 1);
    persist(); render();
  },
  'list-view': () => { db.settings.listView = db.settings.listView === 'full' ? 'cards' : 'full'; persist(); render(); },
  'open-recovery': (d) => { if (d?.g) ui.recSel = { group: d.g }; return openSheet(`<h2>Recovery</h2>${freshnessCard().replace('<section class="card recovery">', '<section class="recovery in-sheet">').replace('<h3>Recovery</h3>', '<h3 class="sr-only">Recovery</h3>')}<button class="btn block" data-a="close-sheet">Close</button>`); },
  'tip-ok': (d) => { (db.settings.tips ||= {})[d.k] = true; persist(); render(); },
  'why-workout': () => openWhyWorkout(),
  'set-core': (d) => {
    const r = applyCore(db, d.v);
    persist(); render();
    toast(d.v === 'end' ? `Core finishes each lifting day (${r.days} days).` : d.v === 'warmup' ? 'Core activation now starts each lifting day.' : d.v === 'finisher' ? 'Core moves into your finishers.' : 'Core goes into interval and conditioning sessions.');
  },
  'set-variety': (d) => {
    const n = applyVariety(db, d.v, focusFor(db, blockInfo(db).index) || []);
    persist(); render();
    toast(d.v === 'low' ? 'Same exercises every week.' : `${n} exercise${n === 1 ? '' : 's'} will rotate. Focus lifts stay the same.`);
  },
  check: (d) => {
    // Typing in a set's field hides the timer and Next for the keyboard; logging the set ends typing
    // (on iPhone, tapping a button doesn't take focus from the field by itself).
    if (isTextField(document.activeElement)) document.activeElement.blur();
    document.body.classList.remove('typing');
    const session = sessionFor(ui.day) || ensureSession(ui.day);
    if (!session) return;
    const s = session.entries[d.uid].sets[+d.i];
    if (s.done) { s.done = false; persist(); render(); return; }
    if (s.weight == null || !s.reps) return openSetSheet(d.uid, +d.i);
    logSet(d.uid, +d.i, {});
  },
  rir: (d, el) => {
    sheetState.rir = d.v === '–' ? null : +d.v;
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
  },
  step: (d) => {
    const input = $(`#${d.for}`);
    const cur = parseFloat(input.value) || 0;
    const step = parseFloat(d.step);
    const v = Math.max(0, Math.round((cur + step) * 10) / 10);
    input.value = v;
    food.afterStep(d.for);
  },
  'save-set': (d) => {
    const lx = db.exercises[sessionFor(ui.day)?.entries[d.uid]?.exerciseId];
    const noWeight = lx?.noLoad || lx?.type === 'bodyweight';
    const typed = fromDisp(num('f-weight'));
    const weight = typed ?? (noWeight ? 0 : null);
    const reps = num('f-reps');
    if (weight == null || !reps) return toast(noWeight ? 'Enter your reps.' : 'Enter weight and reps.');
    closeSheet();
    logSet(d.uid, +d.i, { weight, reps: Math.round(reps), rir: sheetState.rir });
  },
  'undo-set': (d) => {
    const s = sessionFor(ui.day).entries[d.uid].sets[+d.i];
    s.done = false;
    persist(); closeSheet(); render();
  },
  pain: (d) => {
    const session = sessionFor(ui.day);
    const entry = session.entries[d.uid];
    const ex = db.exercises[entry.exerciseId];
    const s = entry.sets[+d.i];
    s.pain = true;
    s.weight = fromDisp(num('f-weight')) ?? s.weight;
    s.reps = Math.round(num('f-reps') ?? s.reps);
    entry.pain = true;
    persist(); closeSheet(); stopRest(); render();
    toast(ex.substitute ? `Stopped. Substitute: ${ex.substitute}` : 'Stopped for today. Not counted toward progression.');
  },
  'close-sheet': () => closeSheet(),
  'add-set': (d) => {
    if (notStarted()) { if (draftEdit(ui.day, d.uid, (it) => { it.sets = Math.min(10, (it.sets || 1) + 1); })) render(); return; }
    const session = ensureSession(ui.day);
    if (!session) return;
    const e = session.entries[d.uid];
    const last = e.sets[e.sets.length - 1];
    if (e.metric && e.metric !== 'reps' || db.exercises[e.exerciseId]?.category === 'conditioning') {
      const { done, pain, rir, ...vals } = last; // copy the round's measures, not its status
      e.sets.push({ ...vals, rir: null, done: false, pain: false });
    } else e.sets.push(newSet(e.dropSet ? Math.max(0, last.weight - 10) : last.weight, last.reps));
    persist(); render();
  },
  'remove-set': (d) => {
    if (!$('#sheet').hidden) closeSheet();
    if (notStarted()) { if (draftEdit(ui.day, d.uid, (it) => { it.sets = Math.max(1, (it.sets || 1) - 1); })) render(); return; }
    const session = ensureSession(ui.day);
    if (!session) return;
    const e = session.entries[d.uid];
    const lastIdx = e.sets.length - 1;
    if (e.sets.length > 1 && !e.sets[lastIdx].done) e.sets.pop();
    else if (e.sets[lastIdx].done) toast('Last set is already logged.');
    persist(); render();
  },
  dropset: (d, el) => {
    if (notStarted()) { if (el) el.checked = !el.checked; return toast('Start the workout to change this.', { label: 'Start', a: 'start-workout' }); }
    const session = ensureSession(ui.day);
    if (!session) { el.checked = !el.checked; return; }
    const e = session.entries[d.uid];
    e.dropSet = el.checked;
    const st = getState(db, e.exerciseId);
    const top = e.sets[0].weight;
    e.sets.forEach((s, j) => {
      if (s.done || j === 0) return;
      s.weight = e.dropSet ? Math.max(0, top - 10 * j) : top;
      if (e.dropSet && st.last?.reps[j]) s.reps = st.last.reps[j];
    });
    persist(); render();
  },
  painfree: (d, el) => {
    const session = ensureSession(ui.day);
    if (!session) { el.checked = false; return; }
    session.entries[d.uid].painFree = el.checked;
    persist();
  },
  'deload-toggle': (d, el) => { ui.deloadOverride[`${todayStr()}:${ui.day}`] = el.checked; render(); },
  finish: async () => {
    const s = db.activeSession;
    const open = s.order.reduce((a, u) => a + (s.entries[u].pain ? 0 : s.entries[u].sets.filter((x) => !x.done).length), 0);
    if (open && !(await ask(`${open} set${open > 1 ? 's' : ''} not logged. Finish anyway?`, 'Finish'))) return;
    finishWorkout();
  },
  discard: async () => {
    if (!(await ask('Discard this workout and its logged sets?', 'Discard', true))) return;
    db.activeSession = null; persist(); stopRest(); render();
  },
  'rotate-yes': () => {
    db.settings.rowRotation = (db.settings.rowRotation + 1) % ROW_ROTATION.length;
    db.settings.rotationPromptWeek = weekInfo(db).week;
    persist(); render();
    toast(`Thursday row compound: ${db.exercises[ROW_ROTATION[db.settings.rowRotation]].name}`);
  },
  'rotate-no': () => { db.settings.rotationPromptWeek = weekInfo(db).week; persist(); render(); },
  'show-cardio': () => { ui.showCardio = true; render(); },
  'cardio-toggle': (d) => { (ui.cardioOpen ||= {})[d.day] = d.open !== '1'; render(); },
  'ex-toggle': (d) => { (ui.exOpen ||= {})[d.uid] = d.open !== '1'; render(); },
  'start-workout': () => { ensureSession(ui.day); haptic(); render(); },
  'open-settings': (d) => { if (!$('#sheet').hidden) closeSheet(); ui.setPage = d?.page || null; ui.prevTab = ui.tab; ui.tab = 'settings'; window.scrollTo(0, 0); render(); },
  'settings-back': () => { if (ui.setPage) { ui.setPage = null; window.scrollTo(0, 0); return render(); } ui.tab = ui.prevTab || 'today'; window.scrollTo(0, 0); render(); },
  'set-share-checks': async (d, el) => {
    db.settings.shareChecks = !!el.checked;
    if (el.checked) { [...(db.calib || []), ...(db.tuneQueue || [])].forEach((k) => { delete k.sent; }); persist(); render(); sendChecks(); return; }
    persist(); render();
    if (account()?.token) { try { await api('/v2/calib/forget', {}, { auth: true }); toast('Turned off. What you shared was removed.'); } catch { toast("Turned off. What you shared is removed when you're next online."); db.settings.calibForget = true; persist(); } }
  },
  'set-food': (d, el) => { db.settings.foodTracking = !!el.checked; persist(); render(); toast(foodOn() ? 'Food tracking is on.' : 'Food tracking is off.'); },
  'food-off': async () => {
    if (!(await ask('Hide the Food tab? Your log is kept; turn it back on in Settings.', 'Hide'))) return;
    db.settings.foodTracking = false; persist(); ui.tab = 'today'; window.scrollTo(0, 0); render(); toast('Food tracking is off. Turn it back on in Settings.');
  },
  'settings-page': (d) => { ui.setPage = d.v; window.scrollTo(0, 0); render(); },
  'body-tab': (d) => { ui.bodyTab = d.v; render(); },
  'prog-sub': (d) => { ui.progSub = d.v; window.scrollTo(0, 0); render(); },
  'progress-back': () => { if (ui.tab === 'body') ui.tab = 'history'; ui.progSub = ui.progSub?.startsWith('strength-') ? 'strength' : null; window.scrollTo(0, 0); render(); },
  'ask-yes': () => answerAsk(true),
  'ask-no': () => answerAsk(false),
  'goto-plan-day': (d) => { closeSheet(); ui.tab = 'plan'; ui.planDay = d.day; ui.planView = 'day'; window.scrollTo(0, 0); render(); },
  'plan-open-day': (d) => { ui.planDay = d.day; ui.planView = 'day'; window.scrollTo(0, 0); render(); },
  'wk-ahead': (d) => { ui.weekAhead = Math.max(0, Math.min(8, (ui.weekAhead || 0) + +d.v)); render(); },
  'wk-peek': (d) => { openSheet(weekPeek(A, d.day, +d.off)); },
  'plan-back': () => { ui.planView = 'week'; window.scrollTo(0, 0); render(); },
  'progress-view': (d) => { ui.tab = d.v; ui.historyEx = null; window.scrollTo(0, 0); render(); },
  'start-empty': () => { if (db.activeSession) return toast('Finish or discard the current workout first.'); db.settings.welcomed = true; startSession(ui.day, true); render(); openPicker({ mode: 'session-add' }); },
  'session-add': () => openPicker({ mode: 'session-add' }),
  'ex-open-close': (d) => { closeSheet(); actions['ex-open'](d); },
  'ex-open': (d) => { ui.backUid = null; ui.exUid = d.uid; ui.tab = 'exercise'; window.scrollTo(0, 0); render(); },
  'ex-go': (d) => { ui.backUid = null; ui.exUid = d.uid; window.scrollTo(0, 0); render(); },
  'set-autoadvance': (d, el) => { db.settings.autoAdvance = el.checked; persist(); },
  // Back to the whole workout, with the exercise you're on in view.
  'ex-close': () => { ui.tab = 'today'; render(); const el = document.querySelector('.ex-item.is-next'); if (el) el.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0); },
  'check-inline': (d) => {
    const sx = ensureSession(ui.day);
    if (!sx) return;
    const s = sx.entries[d.uid].sets[+d.i];
    if (s.done) { s.done = false; persist(); render(); return; }
    // Read whichever fields this exercise logs (reps/weight, or time/distance/calories).
    const vals = {};
    for (const el of document.querySelectorAll(`[data-set^="${d.uid}:${d.i}:"]`)) {
      const k = el.dataset.set.split(':')[2];
      const v = k === 'reps' ? parseInt(el.value, 10) : k === 'weight' ? fromDisp(parseFloat(el.value)) : parseFloat(el.value);
      if (Number.isFinite(v)) vals[k] = v;
    }
    const e = sx.entries[d.uid];
    if (e.metric && e.metric !== 'reps' || db.exercises[e.exerciseId]?.category === 'conditioning') {
      const key = METRIC_FIELDS[e.metric || 'reps'][0][0];
      if (!(vals[key] > 0)) return toast(`Enter ${METRIC_FIELDS[e.metric || 'reps'][0][1].toLowerCase()} first.`);
    } else {
      const lx = db.exercises[e.exerciseId];
      const noWeight = lx?.noLoad || lx?.type === 'bodyweight';
      if (noWeight && !Number.isFinite(vals.weight)) vals.weight = lx.noLoad ? 0 : Number(s.weight) || 0;
      if (!vals.reps) return toast(noWeight ? 'Enter your reps first.' : 'Enter reps and weight first.');
      if (!Number.isFinite(vals.weight)) return toast('Enter the weight first.');
    }
    document.activeElement?.blur?.(); // closes the keyboard, so the timer and Next show
    logSet(d.uid, +d.i, vals);
  },
  'today-add': () => openPicker({ mode: 'today-add' }),
  'work-start': (d) => {
    const sx = ensureSession(ui.day);
    if (!sx) return;
    const sec = parseFloat($('#f-c1')?.value) || parseFloat($(`[data-set="${d.uid}:${d.i}:time"]`)?.value) || sx.entries[d.uid].sets[+d.i].time || 30;
    if ($('#f-c1')) closeSheet();
    unlockAudio();
    startWork(sec, `Work · round ${+d.i + 1}`, () => { logSet(d.uid, +d.i, { time: sec }); toast('Round done.'); });
  },
  'open-templates': (d) => openTemplates(d.day || ui.day, d.mode || 'today'),
  'save-round': (d) => {
    const num = (id) => { const v = parseFloat($(`#${id}`)?.value); return Number.isFinite(v) ? v : null; };
    const v1 = num('f-c1');
    if (!(v1 > 0)) return toast('Enter a value first.');
    const vals = { [d.k1]: v1 };
    const v2 = num('f-c2');
    if (v2 != null) vals[d.k2] = d.k2 === 'weight' ? fromDisp(v2) : v2;
    closeSheet();
    logSet(d.uid, +d.i, vals);
  },
  'tpl-start': (d) => {
    const tpl = TEMPLATES.find((t) => t.id === d.id);
    if (db.activeSession) return toast('Finish or discard the current workout first.');
    const session = startSession(ui.day, true);
    const extra = db.settings.corePlacement === 'conditioning' && tpl.kind !== 'recovery' ? templateItems(coreCircuit(db), tpl.items.length + 1, 'core') : [];
    for (const it of [...templateItems(tpl, 1, 'tpl'), ...extra]) {
      session.entries[it.uid] = { ...makeEntry(it, false), added: true };
      session.order.push(it.uid);
    }
    persist(); closeSheet(); ui.tab = 'today'; render();
    toast(`${tpl.name} ready.`);
  },
  'tpl-add': (d) => {
    const tpl = TEMPLATES.find((t) => t.id === d.id);
    const day = d.day;
    if (!db.plan[day]) db.plan[day] = { name: tpl.name, items: [] };
    const plan = db.plan[day];
    const start = Math.max(0, ...plan.items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
    plan.items.push(...templateItems(tpl, start, day));
    if (db.settings.corePlacement === 'conditioning' && tpl.kind !== 'recovery') plan.items.push(...templateItems(coreCircuit(db), start + tpl.items.length, `${day}c`));
    if ((db.settings.dayModes[day] || 'rest') === 'rest') db.settings.dayModes[day] = plan.items.some((i) => db.exercises[i.exerciseId]?.category !== 'conditioning') ? 'both' : 'cardio';
    persist(); closeSheet(); render();
    toast(`${tpl.name} added to ${FULL_DAY[day]}s.`);
  },
  'sel-toggle': (d, el) => {
    ui.selected ||= new Set();
    if (el.checked) ui.selected.add(d.uid); else ui.selected.delete(d.uid);
    render();
  },
  'set-metric': (d) => {
    const items = todayItems(ui.day);
    const item = items.find((x) => x.uid === d.uid);
    const ex = item && db.exercises[item.exerciseId];
    if (!ex?.modes?.includes(d.v)) return;
    ex.metricPref = d.v; // remembered for next time
    const e = sessionFor(ui.day)?.entries[d.uid];
    if (e) {
      // Undone rounds switch over to the new measure; logged ones keep what was logged.
      const key = METRIC_FIELDS[d.v][0][0];
      const target = DEFAULT_TARGET[d.v];
      e.metric = d.v; e.target = target;
      for (const x of e.sets) if (!x.done) { for (const k of ['reps', 'time', 'dist', 'cal', 'weight']) delete x[k]; x[key] = target; }
    }
    persist(); render();
    toast(`${ex.name}: by ${METRICS[d.v].toLowerCase()}.`);
  },
  'add-routine': (d) => {
    const sx = sessionFor(ui.day);
    if (!sx) return;
    setDayExtra(db, ui.day, d.k, true);
    const ph = d.k === 'warm' ? 'warmup' : 'cooldown';
    sx.removed = (sx.removed || []).filter((u) => !u.startsWith(`${ph}-`));
    persist(); render();
    toast(d.k === 'warm' ? 'Warm-up added at the top.' : 'Cool-down added at the end.');
  },
  'add-cardio': () => { ui.workoutCardio = ui.day; (ui.cardioOpen ||= {})[ui.day] = true; render(); requestAnimationFrame(() => document.querySelector('.card.cardio')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); },
  'day-edit': (d) => {
    const day = d.day || ui.day;
    const x = dayExtras(db, day);
    openSheet(`<h2>Today's workout</h2>
      <div class="list-group">
        <button class="list-row" data-a="adj-open" data-day="${day}"><span class="grow">Time and gym<span class="pick-sub">Fit the workout to the time you have, or another gym</span></span>${icon('right', 'chev')}</button>
        <label class="list-row toggle"><span class="grow">Warm-up<span class="pick-sub">Picked for today's muscles</span></span><input type="checkbox" data-a="extra-check" data-k="warm" data-day="${day}" ${x.warm ? 'checked' : ''}></label>
        <label class="list-row toggle"><span class="grow">Cool-down<span class="pick-sub">A few stretches at the end</span></span><input type="checkbox" data-a="extra-check" data-k="cool" data-day="${day}" ${x.cool ? 'checked' : ''}></label>
        <button class="list-row" data-a="why-workout"><span class="grow">Why this workout</span>${icon('right', 'chev')}</button>
      </div>`);
  },
  'extra-check': (d, el) => { setDayExtra(db, d.day, d.k, el.checked); persist(); render(); },
  'list-view-menu': () => { closeSheet(); actions['list-view'](); },
  'set-units': async (d) => {
    if (d.v === wUnit()) return;
    db.settings.units = d.v; setUnit(d.v);
    // Offer the matching equipment: kilogram bar and plates, or pound ones.
    const g = activeGym(db);
    const to = d.v === 'kg' ? KG_GYM : LB_GYM;
    if ((await ask(d.v === 'kg' ? `Switch ${g.name} to kilogram equipment (20 kg bar; 25 to 1.25 kg plates; 2.5 kg dumbbell and machine steps)?` : `Switch ${g.name} to pound equipment (45 lb bar; 45 to 2.5 lb plates; 5 lb steps)?`, 'Switch equipment'))) {
      Object.assign(g, { barWeight: to.barWeight, plates: [...to.plates], dbStep: to.dbStep, machineStep: to.machineStep, dbMax: to.dbMax });
      // Weight jumps to the nearest common step in the new unit.
      const steps = d.v === 'kg' ? [1.25, 2.5, 5].map((k) => k / 0.45359237) : [2.5, 5, 10];
      for (const ex of Object.values(db.exercises)) ex.increment = steps.reduce((a, b) => (Math.abs(b - ex.increment) < Math.abs(a - ex.increment) ? b : a));
    }
    persist(); render(); toast(`Weights in ${d.v === 'kg' ? 'kilograms' : 'pounds'}.`);
  },
  'tour-replay': () => { tour.replay(); ui.setPage = null; ui.tab = 'today'; ui.day = defaultDay(); window.scrollTo(0, 0); render(); },
  'vol-open': (d) => openMuscleWork(d),
  'quick-build': () => openQuickBuild(),
  'qb-set': (d) => { readAbout(); ui.qb[d.k] = d.k === 'days' ? +d.v : d.v; openQuickBuild(); },
  'about-sex': (d) => { readAbout().sex = d.v; if (document.querySelector('#sheet [data-a="qb-go"]')) openQuickBuild(); else openQuickStart(); },
  'quick-start': () => openQuickStart(),
  'qs-exp': (d) => { readAbout(); ui.qb.exp = d.v; openQuickStart(); },
  'qs-use': async (d) => {
    const p = QUICKSTARTS[d.v];
    if (!p) return;
    if (Object.keys(db.plan || {}).length && !(await ask(`Switch to ${p.name}? You can switch back from Plan.`, 'Switch'))) return;
    if (!saveAbout(ui.qb?.exp)) return;
    usePlanTemplate(d.v, p);
    ui.tab = 'today'; ui.day = defaultDay(); closeSheet(); window.scrollTo(0, 0); render();
    toast(`${p.name} is your plan.`);
  },
  'qb-full': () => { closeSheet(); openBuilder(); },
  'plan-first-today': (d) => { moveDay(db, d.day, dayKeyOf(todayStr())); persist(); ui.day = dayKeyOf(todayStr()); render(); toast(`${db.plan[d.day]?.name || 'Workout'} is today.`); },
  'qb-go': () => {
    const q = ui.qb;
    if (!saveAbout(q.exp)) return;
    const g = QB_GOALS[q.goal];
    const draft = { ...defaultProfile(db), age: db.about.age || 30, sex: db.about.sex, weightLb: db.about.weightLb, goals: { ...g.goals }, weightGoal: g.weightGoal || null, liftDays: q.days, equipment: [...QB_EQUIP[q.equip].eq], routines: ['warm'], experience: q.exp || 'beginner' };
    ui.b = { step: 4, draft, liftEdited: true, cardioEdited: false, splitEdited: false, quick: true };
    const { p, rx } = builderState();
    try { ui.b.out = generatePlan(db, p, rx, p.liftDays, p.cardioDays, p.split); } catch (e) { ui.b = null; return toast(e.message || 'Could not build that plan.'); }
    closeSheet();
    applyBuilt();
    ui.tab = 'today'; ui.day = defaultDay(); render(); // Train shows the workout, or 'Your plan is ready'
  },
  'base-find': (d) => openBaseFind(d.uid),
  'base-set': (d) => {
    const w = fromDisp(num('bf-w'));
    const r = Math.round(num('bf-r') || 0);
    if (!(w > 0) || !(r > 0)) return toast('Enter the weight and reps you did.');
    const sx = ensureSession(ui.day);
    const e = sx?.entries[d.uid];
    if (!e) return;
    const ex = db.exercises[e.exerciseId];
    const est = e1rm(w, r);
    const target = roundToGym(ex, est / (1 + (e.repMin + 2) / 30), activeGym(db));
    for (const x of e.sets) if (!x.done) { x.weight = target; x.reps = e.repMin; }
    persist(); closeSheet(); render();
    toast(`${fmtW(target, ex)} × ${e.repMin} to start. It adjusts from here.`);
  },
  'skip-keep': (d) => { (db.settings.skipKeep ||= {})[d.uid] = true; persist(); render(); },
  'skip-remove': (d) => {
    const plan = db.plan[ui.day];
    const it = plan?.items.find((x) => x.uid === d.uid);
    if (!it) return;
    pushUndo();
    plan.items = plan.items.filter((x) => x !== it);
    persist(); render();
    toast(`Removed ${db.exercises[it.exerciseId].name} from ${FULL_DAY[ui.day]}s.`, { label: 'Undo', a: 'list-undo' });
  },
  'vol-add-plan': (d) => {
    const ex = db.exercises[d.id];
    const plan = db.plan[d.day];
    if (!ex || !plan) return;
    const compound = ex.category === 'compound';
    const nextGroup = Math.max(0, ...plan.items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
    plan.items.push({ uid: `${d.day}-${Date.now()}`, exerciseId: ex.id, group: String(nextGroup), sets: 3, repMin: compound ? 6 : 10, repMax: compound ? 10 : 15, restSec: compound ? 150 : 90, note: '' });
    applyGoals(db); persist(); render();
    toast(`Added ${ex.name} to ${FULL_DAY[d.day]}s.`);
    openMuscleWork(ui.volSel);
  },
  'vol-add-today': (d) => { addToSession(d.id); closeSheet(); render(); toast(`Added ${db.exercises[d.id].name} to today's workout.`); },
  'rv-open': () => openReview(),
  'rv-dismiss': () => { db.settings.reviewSeen = lastWeekStart(); persist(); render(); },
  'rv-apply': (d) => {
    const x = ui.rv?.items[+d.i];
    if (!x?.action) return;
    const makeItem = (day, exId, sets) => {
      const ex = db.exercises[exId];
      const compound = ex.category === 'compound';
      const plan = db.plan[day];
      const nextGroup = Math.max(0, ...plan.items.map((i) => parseInt(groupNum(i.group), 10) || 0)) + 1;
      return { uid: `${day}-${Date.now()}`, exerciseId: exId, group: String(nextGroup), sets, repMin: compound ? 6 : 10, repMax: compound ? 10 : 15, restSec: compound ? 150 : 90, note: '' };
    };
    const msg = applySuggestion(db, x.action, makeItem);
    if (!msg) return toast('That change no longer fits your plan.');
    applyGoals(db);
    persist(); render();
    const btn = document.querySelector(`[data-a="rv-apply"][data-i="${d.i}"]`);
    if (btn) { btn.disabled = true; btn.textContent = 'Done'; }
    toast(msg);
  },
  'warm-shuffle': () => { shuffleWarmup(db, ui.day); persist(); render(); toast('New warm-up.'); },
  'list-undo': () => { if (!$('#sheet').hidden) closeSheet(); undoList(); },
  'log-all': (d) => {
    closeSheet();
    const sx = ensureSession(ui.day);
    const e = sx?.entries[d.uid];
    if (!e) return;
    const ex = db.exercises[e.exerciseId];
    const cond = (e.metric && e.metric !== 'reps') || ex?.category === 'conditioning';
    const key = cond ? METRIC_FIELDS[e.metric || 'reps'][0][0] : 'reps';
    const logged = [];
    e.sets.forEach((x, i) => {
      if (x.done || x.pain) return;
      if (!cond && x.weight == null && ex?.type === 'bodyweight') x.weight = 0;
      if (cond ? !(x[key] > 0) : !(x.reps > 0 && Number.isFinite(x.weight))) return;
      x.done = true; logged.push(i);
    });
    if (!logged.length) return toast('Fill in weight and reps first, then log them all.');
    settleDone(sx, d.uid);
    resumeSession(sx); persist(); haptic(); render();
    ui.logAllUndo = { uid: d.uid, idx: logged };
    toast(`Logged ${logged.length} set${logged.length === 1 ? '' : 's'} of ${ex.name}.`, { label: 'Undo', a: 'log-all-undo' });
  },
  'log-all-undo': () => {
    const u = ui.logAllUndo; ui.logAllUndo = null;
    const e = u && sessionFor(ui.day)?.entries[u.uid];
    if (!e) return;
    u.idx.forEach((i) => { if (e.sets[i]) e.sets[i].done = false; });
    persist(); render(); toast('Undone.');
  },
  'warm-make': (d) => {
    if (notStarted()) { if (draftWarm(d.uid)) { (ui.warmOpen ||= {})[d.uid] = true; persist(); render(); } return; }
    const sx = ensureSession(ui.day);
    if (!sx?.entries[d.uid]) return;
    delete sx.entries[d.uid].warm;
    warmFor(d.uid);
    (ui.warmOpen ||= {})[d.uid] = true;
    persist(); render();
  },
  'resume-finished': async () => {
    if (!canReopen()) return toast('Only a workout finished today can be reopened.');
    const { id, finishedAt, reopen } = db.lastFinish;
    for (const k of ['state', 'plan', 'week', 'event', 'recoveryAdjust']) { if (reopen[k] === undefined) delete db[k]; else db[k] = reopen[k]; }
    db.sessions = db.sessions.filter((x) => x.id !== id);
    db.cardio = (db.cardio || []).filter((c) => c.id !== `c${finishedAt}`);
    const a = reopen.active;
    a.pausedMs = (a.pausedMs || 0) + (Date.now() - finishedAt); // time away doesn't count as workout time
    db.activeSession = a;
    delete db.lastFinish;
    closeSheet();
    ui.day = a.day; ui.tab = 'today'; ui.summaryFresh = false;
    persist(); keepAwake(); render();
    toast('Workout reopened.');
  },
  'select-mode': () => { ui.selecting = !ui.selecting; ui.selected = new Set(); render(); },
  'link-selected': () => {
    pushUndo();
    linkUids([...ui.selected]);
    const n = ui.selected.size;
    ui.selecting = false; ui.selected = new Set();
    persist(); render(); toast(`Linked as a ${n > 2 ? 'circuit' : 'superset'}.`);
  },
  'unlink-selected': () => { pushUndo(); unlinkUids([...ui.selected]); ui.selecting = false; ui.selected = new Set(); persist(); render(); toast('Unlinked.'); },
  'link-next': (d) => {
    const items = todayItems();
    const i = items.findIndex((x) => x.uid === d.uid);
    const grp = groupsOf(items).find((g) => g.items.some((x) => x.uid === items[i + 1]?.uid));
    const uids = [d.uid, ...(grp ? grp.items.map((x) => x.uid) : [items[i + 1].uid])];
    if (!$('#sheet').hidden) closeSheet();
    pushUndo(); linkUids(uids); persist(); render(); toast('Linked with the next exercise.', { label: 'Undo', a: 'list-undo' });
  },
  'unlink-one': (d) => { if (!$('#sheet').hidden) closeSheet(); pushUndo(); unlinkUids([d.uid]); persist(); render(); toast('Unlinked.', { label: 'Undo', a: 'list-undo' }); },
  'ex-rest': (d) => {
    const opts = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
    openSheet(`<h2>Rest timer</h2><p class="muted small">Rest after this exercise${groupsOf(todayItems()).find((g) => g.items.some((x) => x.uid === d.uid))?.linked ? ' (after each round of the group)' : ''}.</p>
      <div class="chips wrap">${opts.map((s) => `<button class="chip" data-a="rest-set" data-uid="${d.uid}" data-v="${s}">${s ? fmtRest(s) : 'Off'}</button>`).join('')}</div>
      <button class="btn plain block" data-a="close-sheet">Cancel</button>`);
  },
  'rest-set': (d) => {
    const { list } = editableList();
    const items = todayItems();
    const grp = groupsOf(items).find((g) => g.items.some((x) => x.uid === d.uid));
    const target = grp?.linked ? grp.items[grp.items.length - 1].uid : d.uid;
    const it = list.find((x) => x.uid === target);
    if (!it) { closeSheet(); return toast("This exercise isn't part of a saved plan."); }
    it.restSec = +d.v;
    persist(); closeSheet(); render(); toast(+d.v ? `Rest set to ${fmtRest(+d.v)}.` : 'Rest timer off.');
  },
  'block-focus': (d) => openFocusPicker(+d.i),
  'block-review': (d) => openBlockReview(+d.i),
  'block-feel': (d, el) => { ui.blockFeel = +d.v; el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); },
  'focus-toggle': (d) => {
    const f = ui.focusDraft;
    const i = f.indexOf(d.id);
    if (i >= 0) f.splice(i, 1); else if (f.length < 4) f.push(d.id); else return toast('Pick up to 4 focus lifts.');
    $('#focus-chooser').innerHTML = focusChooser(f);
  },
  'focus-add': () => {
    const exId = $('#focus-add-ex').value;
    const day = $('#focus-add-day').value;
    if (!exId || !day) return;
    addToPlanDay(day, exId);
    // Main lifts go first in the day.
    const items = db.plan[day].items;
    const it = items.pop();
    items.unshift({ ...it, sets: 3, repMin: 4, repMax: 8, restSec: 180 });
    relabel(items, (x) => `g${groupNum(x.group)}`);
    if (!ui.focusDraft.includes(exId)) { if (ui.focusDraft.length >= 4) ui.focusDraft.pop(); ui.focusDraft.push(exId); }
    persist();
    $('#focus-chooser').innerHTML = focusChooser(ui.focusDraft);
    toast(`${db.exercises[exId].name} added to ${FULL_DAY[day]}.`);
  },
  'focus-save': () => { db.blocks.focus[ui.focusIndex] = [...ui.focusDraft]; persist(); closeSheet(); render(); toast('Focus lifts saved.'); },
  'block-save': (d) => {
    const index = +d.i;
    const b = blockInfo(db);
    db.blocks.reviews[index] = {
      date: todayStr(), feel: ['too-easy', 'right', 'too-much'][ui.blockFeel ?? 1], note: $('#block-note').value.trim(),
      results: focusFor(db, index).map((id) => ({ exerciseId: id, ...liftProgress(db, id, b.index === index ? b : { ...b, index }) })),
    };
    db.blocks.focus[index + 1] = [...ui.focusDraft];
    if (db.blocks.byDay?.[index]) db.blocks.byDay[index + 1] = JSON.parse(JSON.stringify(db.blocks.byDay[index]));
    ui.blockFeel = undefined;
    persist(); closeSheet(); render(); toast(`Block ${index} saved. Block ${index + 1} focus is set.`);
  },
  'deload-weeks': (d) => { db.settings.deloadEvery = Math.max(3, Math.min(8, db.settings.deloadEvery + +d.v)); persist(); render(); },
  'deload-style': (d) => { db.settings.deload = { ...deloadOf(db), style: d.v }; persist(); render(); },
  'deload-acc': (d) => { db.settings.deload = { ...deloadOf(db), accessories: d.v }; persist(); render(); },
  'deload-off': (d, el) => { db.settings.deloadOff = el.checked; persist(); render(); },
  'ramp-start': (d) => { db.settings.rampStart = +d.v; persist(); render(); },
  'ramp-end': (d) => { db.settings.rampEnd = +d.v; persist(); render(); },
  'ex-sheet': (d) => openExMenu(d.uid),
  'ex-details': (d) => openExerciseSheet(d.uid, d.focus),
  'xv-rot': (d) => {
    const it = db.plan[ui.day]?.items.find((x) => x.uid === d.uid);
    if (!it) return;
    const base = it.variants?.[0] || it.exerciseId;
    if (d.v === 'lock') Object.assign(it, { lock: true, rotate: undefined, variants: undefined, autoVar: undefined, exerciseId: base });
    else if (d.v === 'auto') Object.assign(it, { lock: undefined, rotate: undefined, variants: undefined, autoVar: undefined, exerciseId: base });
    else Object.assign(it, { lock: undefined, autoVar: undefined, rotate: d.v, variants: it.variants?.length ? it.variants : [base], exerciseId: base });
    persist(); openExerciseSheet(d.uid); render();
  },
  'xv-var': (d) => {
    const it = db.plan[ui.day]?.items.find((x) => x.uid === d.uid);
    if (!it) return;
    const base = it.variants?.[0] || it.exerciseId;
    const v = new Set(it.variants || [base]);
    if (v.has(d.id)) v.delete(d.id); else v.add(d.id);
    v.add(base);
    it.variants = [base, ...[...v].filter((x) => x !== base)];
    it.rotate ||= 'week';
    persist(); openExerciseSheet(d.uid); render();
    if (it.variants.length > 1) toast(`Rotating ${it.variants.map((x) => db.exercises[x].name).join(', ')}.`);
  },
  'ex-lock': (d) => {
    const it = db.plan[ui.day]?.items.find((i) => i.uid === d.uid);
    if (!it) return toast('This one isn\'t in your weekly plan.');
    it.lock = !it.lock;
    if (it.lock) { delete it.variants; delete it.rotate; delete it.autoVar; }
    applyVariety(db, db.settings.variety || 'low', focusFor(db, blockInfo(db).index) || []);
    persist(); closeSheet(); render();
    toast(it.lock ? 'Locked. It stays every week.' : 'Unlocked.');
  },
  'add-drop': (d) => {
    if (notStarted()) return toast('Start the workout to change this.', { label: 'Start', a: 'start-workout' });
    const sx = ensureSession(ui.day);
    const e = sx?.entries[d.uid];
    if (!e) return;
    const last = e.sets[e.sets.length - 1];
    const ex = db.exercises[e.exerciseId];
    // About 20% lighter, straight after the last set, for as many reps as you can.
    const w = last.weight ? roundToGym(ex, last.weight * 0.8, activeGym(db)) : last.weight;
    e.sets.push({ ...newSet(w, last.reps), type: 'd' });
    persist(); render();
    toast(`Drop set added at ${wt(w)}. Go straight into it after your last set.`);
  },
  'extra-toggle': (d) => {
    const cur = dayExtras(db, d.day)[d.k];
    setDayExtra(db, d.day, d.k, !cur);
    persist(); render();
  },
  'set-progression': (d) => { db.settings.progression = d.v; persist(); render(); toast(d.v === 'double' ? 'All lifts: add reps, then weight.' : `${PROGRESSIONS[d.v].name} on your focus lifts.`); },
  'set-exprog': (d, el) => { const ex = db.exercises[d.id]; if (!ex) return; const v = el?.value ?? d.v; if (v) ex.progression = v; else delete ex.progression; persist(); render(); toast(v ? `${ex.name}: ${PROGRESSIONS[v].name.toLowerCase()}.${db.activeSession ? " Starts next workout." : ""}` : `${ex.name} follows your plan again.`); },
  'set-extra': (d, el) => { db.settings[d.k] = el.checked; persist(); render(); },
  'ex-more': (d) => openExerciseSheet(d.uid),
  'day-options': () => openDayOptions(),
  'day-mode-today': (d) => { db.settings.dayModes[ui.day] = d.v; persist(); render(); openDayOptions(); },
  'ex-note-save': (d) => { const sx = ensureSession(ui.day); if (!sx) return; sx.entries[d.uid].note = $('#ex-note').value.trim(); persist(); closeSheet(); render(); toast('Note saved.'); },
  'ex-move': (d) => {
    // Move past a whole neighbouring group so supersets stay together.
    if (notStarted() && extraPhase(d.uid)) {
      pushUndo();
      draftEdit(ui.day, d.uid, (it, list) => { const i = list.indexOf(it); const j = i + (+d.v > 0 ? 1 : -1); if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; });
      closeSheet(); render(); return;
    }
    if (notStarted()) {
      const o = draftDay(ui.day);
      if (!o.items.some((i) => i.uid === d.uid)) return toast('You can move that once the workout starts.');
      pushUndo();
      for (const list of [o.items, o.base].filter(Boolean)) {
        const i = list.findIndex((it) => it.uid === d.uid);
        if (i < 0) continue;
        const [it] = list.splice(i, 1);
        const g = (k) => groupNum(list[k].group);
        let j;
        if (+d.v > 0) { j = i; if (j < list.length) { const ng = g(j); while (j < list.length && g(j) === ng) j++; } } else { j = i - 1; if (j >= 0) { const pg = g(j); while (j >= 0 && g(j) === pg) j--; } j++; }
        list.splice(j, 0, it);
      }
      persist(); closeSheet(); render(); return;
    }
    const sx = ensureSession(ui.day);
    if (!sx) return; pushUndo(); const o = sx.order; const i = o.indexOf(d.uid);
    const g = (u) => groupNum(sx.entries[u].group);
    o.splice(i, 1);
    if (+d.v > 0) {
      let j = i;
      if (j < o.length) { const ng = g(o[j]); while (j < o.length && g(o[j]) === ng) j++; }
      o.splice(j, 0, d.uid);
    } else {
      let j = i - 1;
      if (j >= 0) { const pg = g(o[j]); while (j >= 0 && g(o[j]) === pg) j--; }
      o.splice(j + 1, 0, d.uid);
    }
    persist(); closeSheet(); render();
  },
  'ex-remove': async (d) => {
    if (!sessionFor(ui.day)) {
      pushUndo();
      if (extraPhase(d.uid)) {
        if (!draftEdit(ui.day, d.uid, (it, list) => list.splice(list.indexOf(it), 1))) return;
        closeSheet(); render();
        return toast(`Removed from this ${extraPhase(d.uid) === 'warmup' ? 'warm-up' : 'cool-down'}.`, { label: 'Undo', a: 'list-undo' });
      }
      adjustDay(db, ui.day, { minutes: weekOverride(db, ui.day)?.minutes || null, gymId: weekOverride(db, ui.day)?.gymId || null });
      const o = db.week.days[ui.day];
      o.items = o.items.filter((i) => i.uid !== d.uid);
      if (o.base) o.base = o.base.filter((i) => i.uid !== d.uid);
      persist(); closeSheet(); render();
      return toast('Removed this week.', { label: 'Undo', a: 'list-undo' });
    }
    const sx = ensureSession(ui.day);
    if (!sx) return; const e = sx.entries[d.uid];
    if (e.sets.some((x) => x.done) && !(await ask('Remove this exercise and its logged sets from today?', 'Remove', true))) return;
    pushUndo();
    sx.order = sx.order.filter((u) => u !== d.uid); delete sx.entries[d.uid];
    if (!sx.freestyle) (sx.removed ||= []).push(d.uid);
    persist(); closeSheet(); render();
    toast(`Removed ${db.exercises[e.exerciseId]?.name || 'exercise'}.`, { label: 'Undo', a: 'list-undo' });
  },
  'ex-info': (d) => {
    closeSheet(); ui.chartEx = null;
    if (ui.tab !== 'history') ui.infoFrom = { tab: ui.tab, exUid: ui.exUid, y: window.scrollY };
    ui.historyEx = d.id; ui.tab = 'history'; window.scrollTo(0, 0); render();
  },
  fb: (d) => { const e = sessionFor(ui.day).entries[d.uid]; e.feedback = e.feedback === d.v ? undefined : d.v; persist(); render(); },
  'fb-joint': (d) => { const e = sessionFor(ui.day).entries[d.uid]; e.joint = !e.joint; persist(); render(); },
  'plan-view': (d) => { ui.planView = d.v; window.scrollTo(0, 0); render(); },
  'ref-sheet': (d) => openRefs(d.ids.split(',')),
  'share-session': async (d) => {
    const sx = db.sessions.find((x) => x.id === d.id);
    const lines = [`${fmtDate(sx.date)} — ${sx.freestyle ? 'Workout' : db.plan[sx.day]?.name || 'Workout'}`];
    for (const e of sx.entries) lines.push(`${e.name}: ${e.sets.filter((x) => !x.pain).map((x) => `${x.weight ? x.weight + '×' : ''}${x.reps}`).join(', ')}`);
    for (const p of sx.prs || []) lines.push(`PR — ${p.name}: ${p.text}`);
    const text = lines.join('\n');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Copied to clipboard.'); }
    } catch {}
  },
  'edit-session': (d) => { ui.editId = d.id; ui.tab = 'edit-session'; window.scrollTo(0, 0); render(); },
  'es-del-set': (d) => {
    const sx = db.sessions.find((x) => x.id === ui.editId); readEditInputs(sx);
    sx.entries[+d.i].sets.splice(+d.j, 1);
    if (!sx.entries[+d.i].sets.length) sx.entries.splice(+d.i, 1);
    render();
  },
  'es-add-set': (d) => {
    const sx = db.sessions.find((x) => x.id === ui.editId);
    readEditInputs(sx);
    const e = sx.entries[+d.i];
    const last = e.sets[e.sets.length - 1] || { weight: 0, reps: 8 };
    e.sets.push({ weight: last.weight, reps: last.reps });
    render();
  },
  'es-add-ex': () => { const sx = db.sessions.find((x) => x.id === ui.editId); readEditInputs(sx); openPicker({ mode: 'es-add' }); },
  'es-del-entry': (d) => { const sx = db.sessions.find((x) => x.id === ui.editId); readEditInputs(sx); sx.entries.splice(+d.i, 1); render(); },
  'es-save': () => {
    const sx = db.sessions.find((x) => x.id === ui.editId);
    readEditInputs(sx);
    const changed = recomputeSession(sx);
    persist(); ui.summaryId = sx.id; ui.summaryFresh = false; ui.tab = 'summary'; render();
    toast('Saved.');
  },
  'es-delete': async () => {
    const sx = db.sessions.find((x) => x.id === ui.editId);
    if (!(await ask('Delete this workout permanently?', 'Delete', true))) return;
    safetySnapshot(db, 'Before deleting a workout');
    // Undo its effect on targets where it was the latest workout for an exercise.
    for (const [exId, prev] of Object.entries(sx.stateBefore || {})) {
      if (!isLatestFor(sx, exId)) continue;
      if (prev) db.state[exId] = prev; else delete db.state[exId];
    }
    db.sessions = db.sessions.filter((x) => x !== sx);
    persist(); ui.tab = 'history'; render(); toast('Workout deleted.');
  },
  'open-builder': () => openBuilder(),
  // For the browser tests only: loads a local fixture plan when one is present (never shipped).
  'welcome-sample': async () => { try { const m = testSample || (await import('./test-sample.js')); m.load(db, { applyCore, todayStr }); persist(); render(); } catch {} },
  'b-exit': () => { ui.b = null; ui.tab = 'plan'; render(); },
  'b-next': () => {
    if (!stepOk()) return;
    ui.b.panel = null; ui.b.step = Math.min(lastStep(), ui.b.step + 1); window.scrollTo(0, 0); render();
  },
  'b-back': () => { ui.b.panel = null; ui.b.step = Math.max(0, ui.b.step - 1); window.scrollTo(0, 0); render(); },
  'b-step': (d) => {
    if (ui.b.step === 0 && +d.v > 0 && !aboutYouOk()) return; ui.b.step = +d.v; window.scrollTo(0, 0); render(); },
  'b-set': (d) => {
    const p = ui.b.draft;
    if (d.multi) {
      const arr = new Set(p[d.k] || []);
      if (arr.has(d.v)) arr.delete(d.v); else arr.add(d.v);
      p[d.k] = [...arr];
    } else p[d.k] = d.k === 'sessionMin' ? +d.v : d.v || (d.k === 'weightGoal' ? null : '');
    if (d.k === 'corePlacement') ui.b.coreEdited = true;
    render();
  },
  'b-days': (d) => {
    ui.b.draft[d.k] = +d.v;
    if (d.k === 'liftDays') ui.b.draft.liftDayKeys = null;
    if (d.k === 'liftDays') ui.b.liftEdited = true; else ui.b.cardioEdited = true;
    render();
  },
  'b-suggested': () => { ui.b.liftEdited = false; ui.b.cardioEdited = false; ui.b.splitEdited = false; render(); },
  'b-keep': (d, el) => { ui.b.draft.keepManual = el.checked; },
  'b-split': (d) => { ui.b.draft.split = d.v; ui.b.draft.customWeek = null; ui.b.draft.dayOrder = null; ui.b.draft.mainLift = {}; ui.b.splitEdited = true; render(); },
  'b-order': (d) => {
    const p = ui.b.draft;
    const order = [...(p.dayOrder?.length ? p.dayOrder : splitTemplates(p.liftDays, p.split))];
    const i = +d.i; const j = i + +d.v;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    p.dayOrder = order;
    render();
  },
  'b-weekday': (d) => {
    const p = ui.b.draft;
    if (p.customWeek && Object.keys(p.customWeek).length) return builderActions['b-own']({ day: d.v, v: p.customWeek[d.v] ? 'rest' : 'full' });
    const set = new Set(liftDayKeys(p));
    if (set.has(d.v)) set.delete(d.v); else set.add(d.v);
    if (set.size < 2 || set.size > 6) return toast('Pick 2 to 6 lifting days.');
    p.liftDayKeys = DAY_KEYS.filter((k) => set.has(k));
    p.liftDays = set.size;
    ui.b.liftEdited = true;
    render();
  },
  'b-focus': (d) => {
    const p = ui.b.draft;
    const f = [...builderFocus(p, ui.b.out)];
    const i = f.indexOf(d.id);
    if (i >= 0) f.splice(i, 1); else if (f.length < 4) f.push(d.id); else return toast('Pick up to 4 focus lifts.');
    p.focus = f;
    render();
  },
  'b-apply': () => applyBuilt(),
  // Off-season: the builder opens on the sport step with the new season picked.
  'season-switch': () => {
    openBuilder();
    const p = ui.b.draft;
    p.sport = { ...(p.sport || {}), season: 'off' };
    delete p.sport.end;
    ui.b.liftEdited = false;
    ui.b.step = 2;
    render();
  },
  'season-later': () => { snoozeSeason(db); persist(); render(); toast('Asking again in 2 weeks.'); },
  'b-ref': (d) => {
    const det = $('details.refs');
    if (det) det.open = true;
    $(`#ref-${d.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },
  'undo-plan': async () => {
    const prev = db.previousPlan;
    if (!prev) return;
    closeSheet();
    db.previousPlan = { plan: db.plan, dayModes: { ...db.settings.dayModes }, deloadEvery: db.settings.deloadEvery, savedAt: Date.now() };
    db.plan = prev.plan;
    db.settings.dayModes = prev.dayModes;
    db.settings.deloadEvery = prev.deloadEvery;
    persist(); render(); toast('Previous plan restored.');
  },
  'add-lift-day': () => {
    const day = ui.planDay;
    db.plan[day] = { name: 'Custom', items: [] };
    db.settings.dayModes[day] = 'lift';
    persist(); render();
  },
  'edit-day-mode': (d) => { ui.planDay = d.day; ui.tab = 'plan'; window.scrollTo(0, 0); render(); },
  'day-mode': (d) => {
    db.settings.dayModes[ui.planDay] = d.v;
    persist(); render();
    toast(`${FULL_DAY[ui.planDay]}s are now ${MODE_LABELS[d.v].toLowerCase()} days.`);
  },
  'cardio-log': (d) => openCardioSheet(d.id),
  'cardio-all': (d) => openCardioAll(d.day || ui.day),
  'std-area': (d) => openStrengthArea(d.v),
  'std-open': (d) => { ui.stdOpen = ui.stdOpen === d.v ? null : d.v; render(); },
  'str-tab': (d) => { ui.strTab = d.v; render(); },
  'warm-list': () => { ui.warmList = !(ui.warmList ?? !!sessionFor(ui.day)); render(); },
  // The big number: changes this set and the ones after it that aren't done yet.
  dial: (d) => {
    const session = sessionFor(ui.day); const e = session?.entries[d.uid];
    if (!e) return;
    const ex = db.exercises[e.exerciseId];
    const i = e.sets.findIndex((x) => !x.done); const from = i < 0 ? e.sets.length - 1 : i;
    const step = d.k === 'weight' ? weightStep(ex, activeGym(db)) : d.k === 'time' ? 5 : d.k === 'dist' ? 10 : 1;
    const base = Number(e.sets[from][d.k]) || 0;
    const next = Math.max(d.k === 'weight' ? 0 : 1, base + Number(d.v) * step);
    const value = d.k === 'weight' ? roundToGym(ex, next, activeGym(db)) : next;
    for (let j = from; j < e.sets.length; j++) if (j === from || !e.sets[j].done) e.sets[j][d.k] = value;
    if (d.k === 'weight' && e.warm && !e.warm.some((w) => w.done)) delete e.warm;
    persist(); render();
  },
  'bw-weight': (d) => {
    const e = sessionFor(ui.day)?.entries[d.uid];
    if (!e) return;
    const value = d.v === 'on' ? weightStep(db.exercises[e.exerciseId], activeGym(db)) * 2 : 0;
    for (const x of e.sets) if (!x.done) x.weight = value;
    persist(); render();
  },
  'muscles-toggle': () => { ui.showMuscles = !ui.showMuscles; render(); },
  'quick-log': (d) => {
    const row = (attrs, t) => `<button class="list-row" ${attrs}><span class="grow"><b>${t}</b></span>${icon('right', 'chev')}</button>`;
    openSheet(`<h2>Log something else</h2><div class="list-group">
      ${row(`data-a="cardio-all" data-day="${d.day}"`, 'Cardio')}
      ${row('data-a="cardio-log" data-id="yoga"', 'Yoga')}
      ${row('data-a="cardio-log" data-id="mobility"', 'Mobility')}
    </div>`);
  },
  // Max testing
  'max-test': (d) => {
    const session = sessionFor(ui.day); const e = session?.entries[d.uid];
    if (!e) return;
    const ex = db.exercises[e.exerciseId];
    const done = e.sets.filter((x) => x.done && x.type !== 'w');
    const est = estimatedMax(db, ex.id) || (e.sets[0]?.weight && e.sets[0]?.reps ? Math.round(e1rm(e.sets[0].weight, e.sets[0].reps)) : null);
    if (!est) return toast('Log this lift once first, so there is a starting point.');
    const { warm, attempts } = testPlan(ex, est, activeGym(db));
    Object.assign(e, { maxTest: true, scheme: 'max', fixedLadder: true, restSec: TEST_REST, warm: done.length ? e.warm : warm.map((w) => ({ ...w, done: false })), sets: [...done, ...attempts.map((w) => newSet(w, 1))] });
    persist(); closeSheet(); render();
    toast(`Max test: opener ${wt(attempts[0])}.`);
  },
  'maxday-open': (d) => { closeSheet(); setTimeout(() => openMaxDay(d.day || ui.day), 0); },
  'maxday-day': (d) => { if (ui.maxDay) openMaxDay(d.v); },
  'maxday-pick': (d) => { const st = ui.maxDay; if (!st) return; st.sel = st.sel.includes(d.id) ? st.sel.filter((x) => x !== d.id) : [...st.sel, d.id].slice(-4); openMaxDay(st.day); },
  'maxday-go': () => {
    const st = ui.maxDay;
    if (!st?.sel.length) return;
    maxDayTo(db, st.day, st.sel); persist(); closeSheet(); ui.day = st.day; ui.tab = 'today'; ui.maxDay = null; window.scrollTo(0, 0); render();
    toast('Max-out day is ready.');
  },
  'peak-open': () => openPeak(),
  'peak-weeks': (d) => { if (!ui.peak) return; ui.peak.weeks = +d.v; openPeak(); },
  'peak-pick': (d) => { const st = ui.peak; if (!st) return; st.sel = st.sel.includes(d.id) ? st.sel.filter((x) => x !== d.id) : [...st.sel, d.id].slice(-4); openPeak(); },
  'peak-go': () => {
    const st = ui.peak; if (!st?.sel.length) return;
    startPeak(db, st.sel, st.weeks); persist(); closeSheet(); ui.peak = null; render();
    toast(`Peaking started. Test week: ${fmtDate(peakTestDate(db.peak))}.`);
  },
  'peak-end': async () => { if (!(await ask('End the peaking block? Your lifts go back to their usual progression.', 'End block', true))) return; db.peak = null; persist(); closeSheet(); render(); },
  'logmax-open': (d) => openLogMax(d.id),
  'logmax-save': (d) => {
    const w = fromDisp(num('lm-w')); const r = Math.round(num('lm-r') || 1); const date = $('#lm-d')?.value || todayStr();
    if (!(w > 0)) return toast('Enter the weight.');
    if (!(r >= 1 && r <= 10)) return toast('Enter 1 to 10 reps.');
    if (r === 1) recordCheck(db, d.id, w, date > todayStr() ? todayStr() : date);
    (db.maxes ||= []).push({ id: `m${Date.now()}`, exerciseId: d.id, date: date > todayStr() ? todayStr() : date, weight: w, reps: r });
    persist(); closeSheet(); render(); toast('Max saved.'); sendChecks();
  },
  'logmax-del': async (d) => { if (!(await ask('Delete this logged max?', 'Delete', true))) return; db.maxes = (db.maxes || []).filter((m) => m.id !== d.id); persist(); render(); },
  'session-more-go': (d) => { if (d.v === 'edit-session') closeSheet(); actions[d.v]({ id: d.id }); },
  'session-more': (d) => {
    const row = (a, t, sub) => `<button class="list-row" data-a="session-more-go" data-v="${a}" data-id="${d.id}"><span class="grow"><b>${t}</b><span class="pick-sub">${sub}</span></span>${icon('right', 'chev')}</button>`;
    openSheet(`<h2>Workout</h2><div class="list-group">
      ${row('edit-session', 'Edit workout', 'Fix sets, weights or exercises')}
      ${row('repeat-session', 'Do it again', "Make it today's workout")}
      ${row('save-session-plan', 'Save to plan', 'Use it as a weekly day')}
      ${row('save-session-saved', 'Save to my workouts', 'Start it again any day')}
    </div>`);
  },
  'plan-change': () => {
    const row = (a, t, sub) => `<button class="list-row" data-a="${a}"><span class="grow"><b>${t}</b><span class="pick-sub">${sub}</span></span>${icon('right', 'chev')}</button>`;
    openSheet(`<h2>Change plan</h2><div class="list-group">
      ${row('plan-change-builder', 'Rebuild from goals', 'Days, time, equipment and focus')}
      ${row('programs-open', 'Start a known program', '5/3/1, GZCLP, Starting Strength and more')}
      ${row('peak-open', db.peak && peakWeek(db) ? 'Peaking block' : 'Peak for a max test', db.peak && peakWeek(db) ? `Week ${peakWeek(db).idx + 1} of ${peakWeek(db).total}` : 'A 4–8 week build-up to a max-out day')}
      ${db.previousPlan ? row('undo-plan', 'Switch back', `To your plan from ${new Date(db.previousPlan.savedAt).toLocaleDateString()}`) : ''}
    </div><p class="muted small">Your history and progress always stay.</p>`);
  },
  'plan-change-builder': () => { closeSheet(); actions['open-builder']({}); },
  'programs-open': () => openSheet(`<h2>Start a known program</h2>
    <div class="list-group">${Object.entries(PROGRAMS).map(([k, p]) => `<button class="list-row" data-a="program-use" data-v="${k}"><span class="grow"><b>${esc(p.name)}</b><span class="pick-sub">${p.days.length} days a week · ${esc(p.level)} · ${esc(p.goal)}</span><span class="pick-sub">${esc(p.desc)}</span></span>${icon('right', 'chev')}</button>`).join('')}</div>`),
  'program-use': async (d) => {
    const p = PROGRAMS[d.v];
    if (!p) return;
    if (!(await ask(`Switch to ${p.name}? You can switch back from Plan.`, `Start ${p.name}`))) return;
    usePlanTemplate(d.v, p); closeSheet(); ui.tab = 'plan'; ui.planView = 'week'; window.scrollTo(0, 0); render();
    toast(`${p.name} is your plan.`);
  },
  'ex-note': (d) => {
    const cur = db.exNotes?.[d.id] || '';
    openSheet(`<h2>Note for ${esc(db.exercises[d.id]?.name || 'this exercise')}</h2>
      <p class="muted small">Shows every time this exercise comes up: seat height, grip, cable pin, cues.</p>
      <div class="field"><textarea id="ex-note-text" rows="3" maxlength="300" placeholder="e.g. Seat 4, handles at the middle notch">${esc(cur)}</textarea></div>
      <button class="btn primary block" data-a="ex-note-save" data-id="${d.id}">Save note</button>
      ${cur ? `<button class="btn plain block" data-a="ex-note-clear" data-id="${d.id}">Remove note</button>` : ''}`);
  },
  'ex-note-save': (d) => { const v = ($('#ex-note-text')?.value || '').trim(); db.exNotes ||= {}; if (v) db.exNotes[d.id] = v.slice(0, 300); else delete db.exNotes[d.id]; persist(); closeSheet(); render(); },
  'ex-note-clear': (d) => { delete db.exNotes?.[d.id]; persist(); closeSheet(); render(); },
  // Do a past workout again today (this week only; the plan stays as it is).
  'repeat-session': async (d) => {
    const s = db.sessions.find((x) => x.id === d.id);
    if (!s) return;
    const today = dayKeyOf(todayStr());
    if (db.activeSession) return toast('Finish or discard the current workout first.');
    const planned = dayPlan(db, today)?.items?.some((i) => db.exercises[i.exerciseId]?.category !== 'conditioning');
    if (planned && !sessionFor(today) && !(await ask(`Replace today's workout with ${sessionName(s)}? This week only.`, 'Replace'))) return;
    const items = sessionToItems(s, `${today}-r`);
    if (!db.week || db.week.start !== mondayOf(todayStr())) db.week = { start: mondayOf(todayStr()), avail: {}, days: {} };
    db.week.days[today] = { name: sessionName(s), mode: 'lift', from: [], base: items.map((x) => ({ ...x })), items };
    persist(); ui.summaryFresh = false; ui.tab = 'today'; ui.day = today; window.scrollTo(0, 0); render();
    closeSheet(); toast(`${sessionName(s)} is today.`);
  },
  'save-session-plan': (d) => openSaveToPlan(d.id),
  // Saved workouts: any past workout kept by name, to start again on any day.
  'save-session-saved': (d) => {
    const s = db.sessions.find((x) => x.id === d.id);
    if (!s) return;
    const items = sessionToItems(s, 'sv-').filter((i) => db.exercises[i.exerciseId]);
    if (!items.length) return toast('Nothing to save in that workout.');
    const base = sessionName(s) === 'Workout' ? `Workout, ${fmtDate(s.date).replace(/^w+,s*/, '')}` : sessionName(s);
    const names = new Set((db.savedWorkouts || []).map((w) => w.name));
    let name = base; for (let n = 2; names.has(name); n++) name = `${base} ${n}`;
    (db.savedWorkouts ||= []).push({ id: `sw${Date.now().toString(36)}`, name, items, created: Date.now() });
    persist(); closeSheet(); toast(`Saved as ${name}.`);
  },
  'saved-open': () => openSaved(),
  // Plan day editor: one set fewer on a suggested accessory, to fit the session length.
  'plan-trim': (d) => {
    const it = db.plan[ui.planDay]?.items?.[+d.i];
    if (!it || it.sets <= 1) return;
    it.sets -= 1; persist(); render(); toast(`${db.exercises[it.exerciseId]?.name || 'Exercise'}: ${it.sets} sets.`);
  },
  'saved-use': async (d) => {
    const w = (db.savedWorkouts || []).find((x) => x.id === d.id);
    if (!w) return;
    const today = dayKeyOf(todayStr());
    if (db.activeSession) return toast('Finish or discard the current workout first.');
    const planned = dayPlan(db, today)?.items?.some((i) => db.exercises[i.exerciseId]?.category !== 'conditioning');
    if (planned && !sessionFor(today) && !(await ask(`Replace today's workout with ${w.name}? This week only.`, 'Replace'))) return;
    const items = w.items.filter((i) => db.exercises[i.exerciseId]).map((i, k) => ({ ...i, uid: `${today}-s${k + 1}` }));
    if (!db.week || db.week.start !== mondayOf(todayStr())) db.week = { start: mondayOf(todayStr()), avail: {}, days: {} };
    db.week.days[today] = { name: w.name, mode: 'lift', from: [], base: items.map((x) => ({ ...x })), items };
    w.used = Date.now();
    persist(); closeSheet(); ui.tab = 'today'; ui.day = today; window.scrollTo(0, 0); render(); toast(`${w.name} is today.`);
  },
  'saved-del': async (d) => {
    const w = (db.savedWorkouts || []).find((x) => x.id === d.id);
    if (!w || !(await ask(`Delete ${w.name} from your saved workouts?`, 'Delete', true))) return;
    db.savedWorkouts = db.savedWorkouts.filter((x) => x.id !== d.id); persist(); openSaved();
  },
  'save-session-plan-go': async (d) => {
    const s = db.sessions.find((x) => x.id === d.id);
    if (!s) return;
    if (db.plan[d.day] && !(await ask(`Replace ${db.plan[d.day].name} on ${FULL_DAY[d.day]}s?`, 'Replace'))) return;
    safetySnapshot(db, 'Before saving a workout to the plan');
    db.plan[d.day] = { name: sessionName(s) === 'Workout' ? `${FULL_DAY[d.day]} workout` : sessionName(s), items: sessionToItems(s, `${d.day}-`) };
    db.settings.dayModes = { ...(db.settings.dayModes || {}), [d.day]: 'lift' };
    persist(); closeSheet(); render(); toast(`Saved as your ${FULL_DAY[d.day]} workout.`);
  },
  'explain-week': () => {
    const wi = weekInfo(db);
    openSheet(`<h2>${db.settings.deloadOff ? `Week ${wi.week}` : `Week ${wi.cyclePos} of ${wi.cycleLen}`}</h2>
      <p class="small">Training runs in blocks of a few weeks. Each week asks a little more (you stop a rep or so closer to failure), and ${db.settings.deloadOff ? 'you take a lighter week when you choose' : 'the last week is a lighter deload'} so your body catches up and you come back stronger.</p>
      ${wi.isDeload ? '<p class="small"><b>This is a deload week:</b> ' + esc(deloadText(db).toLowerCase()) + '.</p>' : ''}
      <p class="muted small">Block length and deloads: Settings → Training → Advanced. ${refChips(['bell2022'])}</p>
      <button class="btn block" data-a="close-sheet">Got it</button>`);
  },
  'set-effort-scale': (d) => { db.settings.effortScale = d.v; persist(); render(); },
  // During a workout the photo is a strip; tap it for the full picture.
  'hero-toggle': () => { if (!db.activeSession) return; ui.heroBig = !ui.heroBig; render(); },
  'ex-info-close': (d) => { closeSheet(); actions['ex-info'](d); },
  'prog-sub-close': (d) => { closeSheet(); actions['prog-sub'](d); },
  'add-workout': (d) => openAddWorkout(d.day || ui.day),
  'add-double': (d) => openDoubleUp(d.day || ui.day),
  'add-copy': (d) => { const name = copyDayTo(db, d.from, d.day); persist(); closeSheet(); ui.day = d.day; render(); toast(`${name} added to ${FULL_DAY[d.day]}.`); },
  'add-catchup': (d) => { const r = catchUpDay(db, d.day); if (!r) return toast('Nothing to add right now.'); persist(); closeSheet(); ui.day = d.day; render(); toast(`Added: ${r.name}.`); },
  rpe: (d, el) => {
    sheetState.rpe = d.v === '–' ? null : +d.v;
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
  },
  'cardio-save': (d) => {
    const minutes = Math.round(num('c-min') || 0);
    if (!minutes) return toast('Enter minutes.');
    const entry = { id: `c${Date.now()}`, date: todayStr(), ts: Date.now(), cardioId: d.id, minutes };
    const dist = num('c-dist');
    if (dist) entry.distance = dist;
    const hr = Math.round(num('c-hr') || 0);
    if (hr >= 60 && hr <= 220) entry.hr = hr;
    if (sheetState.rpe != null) entry.rpe = sheetState.rpe;
    const note = $('#c-note').value.trim();
    if (note) entry.note = note;
    db.cardio.push(entry);
    persist(); closeSheet(); render(); haptic();
    toast(`Logged ${CARDIO[d.id].name}.`);
  },
  'cardio-del': async (d) => {
    if (!(await ask('Delete this cardio entry?', 'Delete', true))) return;
    db.cardio = db.cardio.filter((c) => c.id !== d.id);
    persist(); render();
  },
  summary: (d) => { ui.summaryId = d.id; ui.summaryFresh = false; ui.tab = 'summary'; window.scrollTo(0, 0); render(); },
  'chart-open': (d) => {
    closeSheet();
    if (!ui.chartEx) ui.chartFrom = { tab: ui.tab, y: window.scrollY };
    ui.chartEx = d.id; ui.chartMetric = null; ui.chartRange = '6m'; ui.tab = 'history'; window.scrollTo(0, 0); render();
  },
  'chart-back': () => {
    const from = ui.chartFrom; ui.chartEx = null; ui.chartFrom = null;
    if (from) ui.tab = from.tab;
    render(); window.scrollTo(0, from?.y || 0);
  },
  'chart-range': (d) => { ui.chartRange = d.v; render(); },
  'chart-metric': (d) => { ui.chartMetric = d.v; render(); },
  'history-ex': (d) => { ui.historyEx = d.id; window.scrollTo(0, 0); render(); },
  'history-back': () => {
    ui.historyEx = null;
    const from = ui.infoFrom; ui.infoFrom = null;
    if (from) { ui.tab = from.tab; ui.exUid = from.exUid; render(); window.scrollTo(0, from.y || 0); return; }
    render();
  },
  'bw-save': () => {
    const w = fromDisp(num('bw-input'));
    if (!w || w < 50 || w > 700) return toast(`Enter your weight in ${wUnit()}.`);
    const date = todayStr();
    db.bodyweight = db.bodyweight.filter((b) => b.date !== date);
    db.bodyweight.push({ date, weight: Math.round(w * 10) / 10 });
    persist(); render(); toast('Saved.');
  },
  'bw-range': (d) => { ui.bwRange = +d.v; render(); },
  'bw-all': () => { ui.bwAll = !ui.bwAll; render(); },
  'bw-del': (d) => { db.bodyweight = db.bodyweight.filter((b) => b.date !== d.date); persist(); render(); },
  'plan-day': (d) => { ui.planDay = d.day; render(); },
  'plan-up': (d) => {
    if (!$('#sheet').hidden) closeSheet();
    const it = db.plan[ui.planDay].items; const i = +d.i;
    [it[i - 1], it[i]] = [it[i], it[i - 1]]; persist(); render();
  },
  'plan-down': (d) => {
    if (!$('#sheet').hidden) closeSheet();
    const it = db.plan[ui.planDay].items; const i = +d.i;
    [it[i + 1], it[i]] = [it[i], it[i + 1]]; persist(); render();
  },
  'plan-del': async (d) => {
    if (!$('#sheet').hidden) closeSheet();
    const it = db.plan[ui.planDay].items;
    const ex = db.exercises[it[+d.i].exerciseId];
    if (!(await ask(`Remove ${ex?.name} from ${DAY_NAMES[ui.planDay]}? Its history is kept.`, 'Remove', true))) return;
    it.splice(+d.i, 1); persist(); render();
  },
  'plan-edit': (d) => openPlanEdit(+d.i),
  'plan-link-next': (d) => {
    const items = db.plan[ui.planDay].items; const i = +d.i;
    const nextG = groupNum(items[i + 1].group);
    const uids = [items[i].uid, ...items.filter((x, k) => k > i && groupNum(x.group) === nextG).map((x) => x.uid)];
    closeSheet(); linkUids(uids, planDayList()); persist(); render(); toast('Linked.');
  },
  'plan-unlink': (d) => { closeSheet(); unlinkUids([db.plan[ui.planDay].items[+d.i].uid], planDayList()); persist(); render(); toast('Unlinked.'); },
  'plan-add': () => openPicker({ mode: 'add' }),
  'plan-swap': (d) => {
    const it = db.plan[ui.planDay].items[+d.i];
    const resolved = resolveDay(db, ui.planDay).find((r) => r.uid === it.uid);
    openPicker({ mode: 'plan-swap', uid: it.uid, currentId: resolved?.exerciseId || it.exerciseId });
  },
  'browse-bank': () => openPicker({ mode: 'browse' }),
  swap: (d) => {
    const s = sessionFor(ui.day);
    if (!s && db.activeSession) return toast(`Finish or discard the ${DAY_NAMES[db.activeSession.day]} workout first.`);
    const cur = s?.entries[d.uid]?.exerciseId || todayItems(ui.day).find((i) => i.uid === d.uid)?.exerciseId;
    openPicker({ mode: 'swap', uid: d.uid, currentId: cur });
  },
  'pk-toggle': (d, el) => {
    const i = picker.sel.indexOf(d.id);
    if (i < 0) picker.sel.push(d.id); else picker.sel.splice(i, 1);
    el.classList.toggle('on', i < 0); el.setAttribute('aria-pressed', i < 0);
    const c = el.querySelector('.pick-check'); if (c) c.innerHTML = icon(i < 0 ? 'check' : 'plus');
    pickerBar(); haptic();
  },
  'pk-add-sel': () => {
    const ids = [...picker.sel];
    if (!ids.length) return;
    const day = ui.day;
    const started = !!sessionFor(day);
    if (picker.mode === 'add') { for (const id of ids) addPlanItemQuiet(id); closeSheet(); render(); }
    else if (picker.mode === 'es-add') {
      const sx = db.sessions.find((x) => x.id === ui.editId);
      for (const id of ids) {
        const st = getState(db, id);
        const w = st.last?.weight ?? st.targetWeight ?? 0;
        sx.entries.push({ uid: `${sx.id}-${Date.now().toString(36)}${sx.entries.length}`, exerciseId: id, name: db.exercises[id].name, group: String(sx.entries.length + 1), repMin: 8, repMax: 12, sets: [1, 2, 3].map(() => ({ weight: w, reps: st.last?.reps?.[0] || 10 })) });
      }
      closeSheet(); render();
    } else if (picker.mode === 'session-add' || started) { ids.forEach((id) => addToSession(id)); closeSheet(); render(); }
    else {
      ids.forEach((id, n) => { if (picker.scope === 'plan') addToPlanDay(day, id); if (picker.scope !== 'plan' || weekOverride(db, day)?.items) addToDraft(day, id, n); });
      closeSheet(); render();
    }
    const what = ids.length === 1 ? db.exercises[ids[0]].name : `${ids.length} exercises`;
    const where = picker.mode === 'today-add' && !started ? (picker.scope === 'plan' ? ` to every ${FULL_DAY[day]}` : ` to this ${FULL_DAY[day]}`) : '';
    toast(`Added ${what}${where}.`);
  },
  'pk-more': () => { picker.moreAll = !picker.moreAll; renderPickerList(); },
  'pk-browse': () => { picker.browseAll = true; renderPickerList(); $('#pk-list')?.scrollIntoView({ block: 'start' }); },
  'cues-open': (d) => openCues(d.id),
  'cues-show': (d, el) => { db.settings.showCues = el.checked; persist(); render(); },
  'cue-add': (d) => addCue(d.id, $('#cue-new')?.value),
  'cue-pick': (d) => addCue(d.id, d.v),
  'cue-del': (d) => { const l = db.exCues?.[d.id]; if (!l) return; l.splice(+d.i, 1); if (!l.length) delete db.exCues[d.id]; persist(); openCues(d.id); render(); },
  'pk-scope': (d, el) => {
    picker.scope = d.v;
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
  },
  'pk-cat': (d, el) => {
    picker.cat = d.v;
    el.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
    renderPickerList();
  },
  // New exercise from the picker: after saving, it's picked as if chosen from the list.
  'pk-custom': (d) => exEditor.open({ name: d.name || picker.q.trim(), then: (id) => { if (MULTI.includes(picker.mode)) { picker.sel = [...new Set([...(picker.sel || []), id])]; return actions['pk-add-sel'](); } renderPickerList(); actions.pick({ id }); } }),
  'ex-edit': (d) => exEditor.open({ id: d.id }),
  'ex-new': () => exEditor.open({}),
  'pk-rare': () => { picker.showRare = !picker.showRare; renderPickerList(); },
  'pk-hidden': () => { picker.showHidden = !picker.showHidden; renderPickerList(); },
  pick: async (d) => {
    const ex = db.exercises[d.id];
    if (MULTI.includes(picker.mode)) { picker.sel = [d.id]; return actions['pk-add-sel'](); }
    if (picker.mode === 'es-add') {
      const sx = db.sessions.find((x) => x.id === ui.editId);
      const st = getState(db, d.id);
      const w = st.last?.weight ?? st.targetWeight ?? 0;
      sx.entries.push({ uid: `${sx.id}-${Date.now().toString(36)}`, exerciseId: d.id, name: ex.name, group: String(sx.entries.length + 1), repMin: 8, repMax: 12, sets: [1, 2, 3].map(() => ({ weight: w, reps: st.last?.reps?.[0] || 10 })) });
      closeSheet(); render(); toast(`Added ${ex.name}. Adjust the sets below.`);
      return;
    }
    if (picker.mode === 'browse') { closeSheet(); ui.tab = 'history'; ui.historyEx = d.id; window.scrollTo(0, 0); render(); return; }
    if (picker.mode === 'add') { closeSheet(); setTimeout(() => addPlanItem(d.id), 200); return; }
    if (picker.mode === 'session-add' || (picker.mode === 'today-add' && sessionFor(ui.day))) { addToSession(d.id); closeSheet(); render(); toast(`Added ${ex.name}.`); return; }
    if (picker.mode === 'today-add') { addToPlanDay(ui.day, d.id); closeSheet(); render(); toast(`Added ${ex.name} to ${FULL_DAY[ui.day]}s.`); return; }
    if (picker.mode === 'plan-swap') {
      swapInPlan(ui.planDay, picker.uid, d.id);
      closeSheet(); render(); toast(`${DAY_NAMES[ui.planDay]} plan now uses ${ex.name}.`);
      return;
    }
    // From today's workout
    const entry = sessionFor(ui.day)?.entries[picker.uid];
    if (picker.scope === 'plan') swapInPlan(ui.day, picker.uid, d.id);
    if (picker.scope === 'today' && notStarted()) {
      const drill = (it) => { it.exerciseId = d.id; const m = ex.metric === 'time' ? 'time' : 'reps'; if (m !== it.metric) { it.metric = m; it.target = m === 'time' ? 30 : 10; it.repMin = it.repMax = m === 'reps' ? it.target : 1; } };
      if (!draftEdit(ui.day, picker.uid, extraPhase(picker.uid) ? drill : (it) => { it.exerciseId = d.id; delete it.role; delete it.variants; it.manual = true; })) return;
      closeSheet(); render(); return toast(`Swapped to ${ex.name} for this ${FULL_DAY[ui.day]}.`);
    }
    if (picker.scope === 'today' || sessionFor(ui.day)) swapInSession(picker.uid, d.id);
    closeSheet(); render();
    toast(`Swapped to ${ex.name}.`);
  },

  'pe-save': (d) => savePlanEdit(+d.i),
  'pe-rot': (d, el) => el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)),
  'pe-var': (d, el) => { el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on')); },
  mus: (d, el) => { el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on')); },
  theme: (d) => {
    // Picking a style shows it now (Auto off). A dark style picked is also the one Auto uses at night.
    if (d.v !== 'light') db.settings.darkStyle = d.v;
    db.settings.theme = d.v;
    persist(); applyTheme(); render();
  },
  'theme-auto': (d, el) => { if (el.checked) { const cur = resolvedTheme(); if (cur !== 'light') db.settings.darkStyle = cur; db.settings.theme = 'system'; } else db.settings.theme = resolvedTheme(); persist(); applyTheme(); render(); },
  texture: (d, el) => { db.settings.texture = el.checked; persist(); applyTheme(); },
  motion: (d) => { db.settings.motion = d.v; persist(); applyTheme(); render(); },
  sound: (d, el) => { db.settings.sound = el.checked; persist(); },
  'deload-every': (d) => { db.settings.deloadEvery = +d.v; persist(); render(); },
  'set-week': () => {
    const w = Math.max(1, Math.round(num('set-week') || 1));
    const d = parseDate(mondayOf(todayStr()));
    d.setDate(d.getDate() - (w - 1) * 7);
    db.settings.programStart = todayStr(d);
    db.settings.rotationPromptWeek = w; // don't prompt just because the week was edited
    persist(); render(); toast(`Now week ${w}.`);
  },
  race: (d, el) => { db.settings.raceBlock = el.checked; persist(); },
  'apply-inc': async () => {
    if (!(await ask('Set every exercise\'s increment to the default for its type?', 'Apply to all'))) return;
    for (const ex of Object.values(db.exercises)) ex.increment = db.settings.defaultIncrements[ex.type] || ex.increment;
    persist(); toast('Increments updated.');
  },
};

Object.assign(actions, eventUi.actions, food.actions, year.actions, extras.actions, cloud.actions, acctUi.actions, people.actions, goals.actions, streak.actions, pain.actions, train.actions, focusUi.actions, exEditor.actions, planTools.actions, health.actions);

onReorder('session', (uid, to, opt = {}) => {
  const shown = todayItems(ui.day);
  const moving = shown.find((x) => x.uid === uid);
  if (!moving) return;
  pushUndo();
  const phaseOf = (x) => x.phase || 'main';
  const list = shown.filter((x) => x !== moving);
  let at = Math.max(0, Math.min(list.length, to));
  const target = opt.join ? list.find((x) => x.uid === opt.join && phaseOf(x) === phaseOf(moving)) : null;
  if (target) at = list.indexOf(target) + (opt.before ? 0 : 1); // right before or after the exercise it was dropped on
  // Warm-up, workout and cool-down stay in their own sections.
  const same = list.map((x, i) => (phaseOf(x) === phaseOf(moving) ? i : -1)).filter((i) => i >= 0);
  if (same.length) at = Math.max(same[0], Math.min(same[same.length - 1] + 1, at));
  list.splice(at, 0, moving);
  // Dropped onto an exercise, or between two exercises of one group: it joins that group.
  // Anywhere else it stands alone. Other groups keep their links.
  const prev = list[at - 1]; const after = list[at + 1];
  const inside = prev && after && groupNum(prev.group) === groupNum(after.group) && phaseOf(prev) === phaseOf(after);
  // Moved within its own superset/circuit (e.g. to the first spot): it stays in it.
  const own = groupNum(moving.group);
  const ownSize = shown.filter((x) => groupNum(x.group) === own).length;
  const besideOwn = ownSize > 1 && [prev, after].some((x) => x && groupNum(x.group) === own);
  const joinKey = target ? groupNum(target.group) : inside ? groupNum(prev.group) : besideOwn ? own : null;
  const keyOf = (x) => (x.uid === uid ? (joinKey != null ? `g${joinKey}` : `solo:${uid}`) : `g${groupNum(x.group)}`);
  const keys = new Map(list.map((x) => [x.uid, keyOf(x)]));
  const session = sessionFor(ui.day);
  if (session) {
    session.order = list.map((x) => x.uid);
    relabel(session.order.map((u) => session.entries[u]), (e) => keys.get(e.uid));
  } else {
    const ref = weekOverride(db, ui.day)?.items?.length ? weekOverride(db, ui.day) : db.plan[ui.day];
    const stored = new Map(ref.items.map((x) => [x.uid, x]));
    const main = list.filter((x) => stored.has(x.uid)).map((x) => stored.get(x.uid));
    const missing = ref.items.filter((x) => !main.includes(x));
    relabel(main, (x) => keys.get(x.uid) || `g${groupNum(x.group)}`);
    ref.items = [...main, ...missing];
    const ex = (db.plan[ui.day].extraOrder ||= {});
    for (const k of ['warmup', 'cooldown']) { const u = list.filter((x) => x.phase === k).map((x) => x.uid); if (u.length) ex[k] = u; }
  }
  persist(); render();
  if (!ui.selecting) toast(target ? `Linked with ${target.ex.name}.` : 'Moved.', { label: 'Undo', a: 'list-undo' });
});
onReorder('plan', (uid, to) => {
  const items = db.plan[ui.planDay].items;
  const it = items.find((x) => x.uid === uid);
  const rest = items.filter((x) => x !== it);
  rest.splice(to, 0, it);
  db.plan[ui.planDay].items = rest;
  persist(); render();
});
setAnnouncer((msg) => { const el = $('#sr-live'); if (el) { el.textContent = ''; requestAnimationFrame(() => { el.textContent = msg; }); } });

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const fn = actions[el.dataset.a];
  if (!fn) return;
  e.preventDefault();
  // Where this screen was scrolled to, before the action moves anything (Back restores it).
  navFrom = { key: $('#main').dataset.key, y: window.scrollY };
  try {
    const r = fn(el.dataset, el);
    if (r?.catch) r.catch((err) => { console.error(err); toast('That didn\'t work. Please try again.'); });
  } catch (err) {
    console.error(err);
    toast('That didn\'t work. Please try again.');
  }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  const a = el.dataset?.a;
  if (['import-file', 'photo-file', 'check-file', 'apps-file', 'act-file'].includes(el.id)) { extras.onChange(e); return; }
  if (food.onChange(e) || year.onChange(e) || train.onChange(e)) return;
  if (el.dataset?.warm) {
    const [uid, i, k] = el.dataset.warm.split(':');
    const w = warmFor(uid);
    const v = k === 'reps' ? parseInt(el.value, 10) : k === 'weight' ? fromDisp(parseFloat(el.value)) : parseFloat(el.value);
    if (w?.[+i] && Number.isFinite(v)) { w[+i][k] = v; persist(); }
    return;
  }
  if (el.dataset?.set) {
    const [uid, i, k] = el.dataset.set.split(':');
    const sx = ensureSession(ui.day);
    if (!sx) return;
    const entry = sx.entries[uid];
    const v = k === 'reps' ? parseInt(el.value, 10) : k === 'weight' ? fromDisp(parseFloat(el.value)) : parseFloat(el.value);
    if (!entry || !Number.isFinite(v)) return;
    entry.sets[+i][k] = v;
    ui.dialStale = true;
    if (k === 'weight' && !entry.fixedLadder && entry.scheme !== 'wave') {
      for (let j = +i + 1; j < entry.sets.length; j++) {
        if (entry.sets[j].done || entry.sets[j].type === 'd') continue;
        entry.sets[j].weight = entry.dropSet ? Math.max(0, v - 10 * (j - +i)) : followWeight(entry, db.exercises[entry.exerciseId], v, +i, j);
        const cell = document.querySelector(`[data-set="${uid}:${j}:weight"]`);
        if (cell) cell.value = toDisp(entry.sets[j].weight);
      }
    }
    persist();
    return;
  }
  if (el.id === 'session-note') { const sx = db.sessions.find((x) => x.id === el.dataset.sid); if (sx) { sx.note = el.value.trim(); persist(); } return; }
  if (el.dataset?.bgoal && ui.b) { render(); return; }
  if (a === 'set-exprog') { actions[a](el.dataset, el); return; }
  if (a === 'week-start') { db.settings.weekStart = el.value; setWeekStart(el.value); persist(); render(); toast(`Weeks now start on ${FULL_DAY[el.value]}.`); return; }
  if (a === 'pk-muscle') { picker.muscle = el.value; renderPickerList(); return; }
  if (a === 'b-mgoal') { const mg = (ui.b.draft.muscleGoals ||= {}); if (el.value) mg[el.dataset.g] = el.value; else delete mg[el.dataset.g]; return; }
  if (a === 'b-main') { (ui.b.draft.mainLift ||= {})[el.dataset.k] = el.value; render(); return; }
  if (a === 'b-second') { const m = (ui.b.draft.secondLift ||= {}); if (el.value) m[el.dataset.k] = el.value; else delete m[el.dataset.k]; render(); return; }
  if (a === 'pe-ex') { $('#pe-new').hidden = el.value !== '__new'; fillMeta(el.value); return; }
  if (a === 'plan-name') { db.plan[ui.planDay].name = el.value.trim() || db.plan[ui.planDay].name; persist(); return; }
  if (a === 'def-inc') { const v = fromDisp(parseFloat(el.value)); if (v > 0) { db.settings.defaultIncrements[el.dataset.k] = v; persist(); } return; }
  if (el.type === 'checkbox' && actions[a]) actions[a](el.dataset, el);
});

document.addEventListener('input', (e) => {
  if (eventUi.onInput(e)) return;
  if (people.onInput(e)) return;
  // Search boxes on lists: hide rows that don't match, and headings left with nothing under them.
  if (e.target.matches?.('.list-filter')) {
    const q = e.target.value.trim().toLowerCase();
    const box = document.querySelector(e.target.dataset.filter);
    if (box) {
      const kids = [...box.querySelectorAll(':scope > *')];
      for (const k of kids) if (!/^H\d$/.test(k.tagName)) k.hidden = !!q && !k.textContent.toLowerCase().includes(q);
      kids.forEach((k, i) => { if (/^H\d$/.test(k.tagName)) { let j = i + 1; let any = false; while (j < kids.length && !/^H\d$/.test(kids[j].tagName)) { if (!kids[j].hidden) any = true; j++; } k.hidden = !!q && !any; } });
    }
    return;
  }
  // Numbers typed into a set are saved as you type, so nothing is lost if the app closes.
  const ds = e.target.dataset?.set;
  if (ds && db.activeSession) {
    const [uid, i, k] = ds.split(':');
    const v = k === 'reps' ? parseInt(e.target.value, 10) : parseFloat(e.target.value);
    const set = sessionFor(ui.day)?.entries[uid]?.sets[+i];
    if (set && Number.isFinite(v)) { set[k] = v; clearTimeout(typingSave); typingSave = setTimeout(persist, 400); }
  }
  if (food.onInput(e)) return;
  if (e.target.id === 'pk-q') { picker.q = e.target.value; renderPickerList(); }
  if (e.target.dataset?.b && ui.b) builderInput(e.target);
  if (e.target.dataset?.ra && ui.b) actInput(e.target);
  if (e.target.dataset?.bgoal && ui.b) {
    ui.b.draft.goals[e.target.dataset.bgoal] = +e.target.value;
    ui.b.draft.mixEdited = true;
    const lbl = $(`#gv-${e.target.dataset.bgoal}`);
    if (lbl) lbl.textContent = e.target.value;
  }
});

$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
$('#rest-minus').addEventListener('click', () => adjustRest(-15));
$('#rest-plus').addEventListener('click', () => adjustRest(15));
$('#rest-skip').addEventListener('click', stopRest);
$('#rest-pause').addEventListener('click', toggleRestPause);
document.addEventListener('pointerdown', unlockAudio, { once: true });
// Exercise photos that fail to load (offline, first time) fall back to a muscle icon.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.tagName === 'IMG' && img.dataset.fb) img.replaceWith(document.createRange().createContextualFragment(img.dataset.fb));
}, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderRest(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
// Typing on a phone: the keyboard would lift the pinned rest timer over the fields, so it steps aside.
document.addEventListener('focusin', (e) => { if (isTextField(e.target)) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => setTimeout(() => {
  if (isTextField(document.activeElement)) return;
  document.body.classList.remove('typing');
  if (ui.dialStale) { ui.dialStale = false; if (ui.tab === 'exercise' && $('#sheet').hidden) render(); }
}, 50));

// Ask iOS to keep our storage (helps avoid eviction where supported).
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW failed', e));
}

onSaveError((e) => {
  if (e?.blocked) { ui.saveBlocked = e.message; render(); return; }
  toast('Could not save. Storage may be full. Export a backup.');
});

// Shown when a save was refused because it would have erased most of the history.
function saveBlockedBanner() {
  return `<div class="banner bad" role="alert"><p><b>Changes aren't being saved.</b> Something went wrong, and saving would have erased part of your history, so it was stopped. Your saved data is intact. Reopen the app to continue.</p>
    <p class="muted small">${esc(ui.saveBlocked)}</p>
    <div class="row"><button class="btn primary" data-a="reload">Reopen app</button></div></div>`;
}

// Stored data that can't be opened: show this instead of starting fresh, so nothing gets overwritten.
function recoveryScreen(err) {
  recoveryRaw = err.raw || null;
  $('#main').innerHTML = `<header class="top"><div><h1>Your data is safe</h1></div></header>
    <div class="card"><p>${esc(err.message)}</p>
      <p class="muted small">The app hasn't saved anything, so your data is exactly as it was. Download a copy, then try reopening. If that doesn't help, send the file to whoever runs the beta, or restore an earlier snapshot.</p></div>
    <button class="btn primary block" data-a="recovery-download">Download my data</button>
    <button class="btn block" data-a="snapshots">Restore snapshot</button>
    <button class="btn block" data-a="reload">Reopen app</button>`;
}
let recoveryRaw = null;
actions.reload = () => location.reload();
actions['recovery-download'] = () => recoveryRaw && download(`lift-recovery-${todayStr()}.json`, recoveryRaw, 'application/json');

(async () => {
  try { db = await loadDb(); seedFromHistory(db); migrateRunGoal(db); setWeekStart(db.settings.weekStart || 'mon'); setUnit(db.settings.units); setTimeout(prefetchImages, 0); } catch (e) {
    if (!(e instanceof LoadError)) throw e;
    recoveryScreen(e);
    return;
  }
  syncStreak(db); // saved with the next real change, so opening the app alone never triggers a sync
  applyTheme();
  render();
  if (rest) runRest();
  if (db.activeSession) keepAwake();
  dailySnapshot(db);
  cloud.onBoot();
  acctUi.start();
  people.start();
  setTimeout(sendChecks, 4000);
  // Leaving the app during a rest: the server sends "Rest is over" on time; coming back cancels it.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (rest && !rest.work && rest.endAt > Date.now()) scheduleRest(rest.endAt, rest.label ? `Next: ${rest.label}` : 'Time for the next set.');
    } else cancelRest();
  });
  // Opened from a notification: go where it points.
  const openTarget = (url) => { if (/[?&]open=people/.test(url) && peopleOn()) { if (!$('#sheet').hidden) closeSheet(); ui.tab = 'people'; if (ui.people) { ui.people.client = null; ui.people.edit = null; } people.refresh(); window.scrollTo(0, 0); render(); } };
  openTarget(location.search);
  if (/[?&]open=/.test(location.search)) history.replaceState(null, '', location.pathname + location.search.replace(/[?&]open=[a-z]+/, '').replace(/^&/, '?'));
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open') openTarget(e.data.url || ''); });
  // Reopened mid-workout (even after the app was fully closed): go straight back to it.
  if (db.activeSession) { ui.day = db.activeSession.day; ui.tab = 'today'; render(); setTimeout(() => toast('Workout resumed where you left off.'), 400); }
  // Existing plans: core placement starts at the default once.
  if (db.settings.welcomed && !db.settings.corePlacement) { applyCore(db, 'end'); persist(); render(); }
  initSwipe();
  initGestures();
  // Pull the sheet down to close it; pull the rest timer down to skip the rest.
  // Only the top strip of a sheet (the handle and title) pulls it down; the rest scrolls normally.
  initPullDown($('#sheet-body'), closeSheet, { canStart: (e) => e.touches[0].clientY - $('#sheet-body').getBoundingClientRect().top < 64 });
  initPullDown($('#rest'), stopRest);
  // Swipe across the exercise photo to go to the next or previous exercise.
  initSideSwipe('.ex-hero', (dir) => {
    const items = todayItems(ui.day);
    const i = items.findIndex((x) => x.uid === ui.exUid);
    const next = items[i + dir];
    if (ui.tab !== 'exercise' || !next) return;
    ui.backUid = null; ui.exUid = next.uid; window.scrollTo(0, 0); haptic(); render();
  });
  // Ask once to keep data permanently (granted more readily for Home Screen apps).
  if (!db.settings.persistAsked) { db.settings.persistAsked = true; persist(); requestPersistence(); }
})();
