// Progression engine: double progression + adaptation + deloads (spec section 3).
import { startEstimate } from './start-weights.js';
import { daysBetween, parseDate, todayStr, mondayOf } from './store.js';
import { runItemsFor } from './running.js';
import { ROW_ROTATION } from './plan.js';
import { activeGym, isAvailable } from './gym.js';
import { similarExercises, addsLoad, HARDER } from './bank.js';
import { wt } from './units.js';
import { maxOverride } from './maxes.js';
import { meetOverride, eventLiftAdjust, isMeetDay, eventActive } from './event-plan.js';

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_NAMES = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

export function dayKeyOf(dateStr) {
  return DAY_KEYS[(parseDate(dateStr).getDay() + 6) % 7];
}

// Epley's formula for sets of two or more. A single is already a one-rep max, so it isn't inflated.
export const e1rm = (weight, reps) => ((reps || 0) <= 1 ? (weight || 0) : weight * (1 + reps / 30));

export function roundTo(w, step) {
  const s = step > 0 ? step : 5;
  return Math.round(w / s) * s;
}

function reduceBy(w, pct, step) {
  let r = roundTo(w * (1 - pct), step);
  if (r >= w) r = w - step;
  return Math.max(0, r);
}

// How well two exercises go together as a superset (zhang2025, robbins2010): opposing muscles best
// (chest and back, biceps and triceps), then unrelated ones. Two that share a main muscle never pair:
// the second one starts tired and the reps drop. Unknown exercises count as a fair pair.
const OPPOSED = [['chest', 'lats'], ['chest', 'upper-back'], ['front-delts', 'lats'], ['front-delts', 'rear-delts'], ['side-delts', 'lats'], ['biceps', 'triceps'], ['quads', 'hamstrings'], ['abs', 'lower-back'], ['hip-flexors', 'glutes'], ['adductors', 'abductors']];
export function pairFit(a, b) {
  if (!a || !b) return 1;
  const share = (x, y) => x.some((m) => y.includes(m));
  if (share(a.primary, b.primary)) return 0;
  if (OPPOSED.some(([x, y]) => (a.primary.includes(x) && b.primary.includes(y)) || (a.primary.includes(y) && b.primary.includes(x)))) return 3;
  return share(a.primary, b.secondary) || share(b.primary, a.secondary) ? 1 : 2;
}

export function groupNum(group) {
  const m = String(group || '').match(/^\d+/);
  return m ? m[0] : String(group);
}

// ---------- Weeks & deloads ----------

export function weekInfo(db, date = todayStr()) {
  const n = Number(db.settings.deloadEvery) || 5;
  const days = daysBetween(db.settings.programStart, date);
  const week = Math.max(1, Math.floor(days / 7) + 1);
  const cyclePos = ((week - 1) % n) + 1;
  return { week, cyclePos, cycleLen: n, isDeload: cyclePos === n && !db.settings.deloadOff && !eventActive(db) }; // an event plan has its own easier weeks
}

// True during the week right after a deload, until the user answers the prompt.
export function needsRotationPrompt(db, date = todayStr()) {
  const rotates = Object.values(db.plan).some((d) => d.items?.some((i) => i.role === 'rowCompound'));
  if (!rotates) return false;
  const { week, cyclePos } = weekInfo(db, date);
  return week > 1 && cyclePos === 1 && db.settings.rotationPromptWeek !== week;
}

export function nextRowCompound(db) {
  return ROW_ROTATION[(db.settings.rowRotation + 1) % ROW_ROTATION.length];
}

// ---------- Plan resolution ----------

// Muscle groups used for recovery check-ins and "lighter next week" adjustments.
export const RECOVERY_GROUPS = {
  legs: { name: 'Legs', muscles: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'] },
  push: { name: 'Chest and shoulders', muscles: ['chest', 'front-delts', 'side-delts', 'triceps'] },
  pull: { name: 'Back and arms', muscles: ['lats', 'upper-back', 'rear-delts', 'biceps', 'traps', 'forearms'] },
  core: { name: 'Core and lower back', muscles: ['abs', 'obliques', 'lower-back', 'hip-flexors'] },
};
export const groupOf = (m) => Object.keys(RECOVERY_GROUPS).find((g) => RECOVERY_GROUPS[g].muscles.includes(m));

// This week's adjusted version of a day (from the week planner or "adjust today"), if any.
// Overrides belong to one Monday-to-Sunday week and are ignored once it's over.
export function weekOverride(db, day, date = todayStr()) {
  const w = db.week;
  if (!w || w.start !== mondayOf(date)) return null;
  return w.days?.[day] || null;
}

// The gym a day is trained at: the one picked for it this week, else the usual gym.
export function dayGym(db, day) {
  const id = weekOverride(db, day)?.gymId;
  return (id && db.gyms?.find((g) => g.id === id)) || activeGym(db);
}

// The day's lifting plan this week: the override if there is one, otherwise the weekly plan.
export function dayPlan(db, day) {
  const o = weekOverride(db, day);
  if (o) return o.items?.length ? o : null;
  return db.plan[day] || null;
}

// Rotating variations (e.g. pullup grips): which one is up, per training block or per workout.
function pickVariant(db, item) {
  const v = item.variants;
  if (!Array.isArray(v) || v.length < 2) return item.exerciseId;
  if (item.rotate === 'workout') {
    const n = db.sessions.filter((s) => s.entries.some((e) => v.includes(e.exerciseId))).length;
    return v[n % v.length];
  }
  const wi = weekInfo(db);
  if (item.rotate === 'week') return v[(wi.week - 1) % v.length];
  return v[(Math.ceil(wi.week / wi.cycleLen) - 1) % v.length];
}

// Returns the day's items with weekly overrides, rotations, race-block swaps, recovery and
// running-goal adjustments applied. The stored plan is never changed by these.
// opts.template: the weekly plan as written, without this week's overrides or runs.
export function resolveDay(db, day, opts = {}) {
  const plan = opts.template ? db.plan[day] || null : dayPlan(db, day);
  const runs = opts.template ? [] : runItemsFor(db, day);
  if (!plan) {
    if (!opts.template && isMeetDay(db, day)) return eventLiftAdjust(db, day, []);
    return runs.map((r) => ({ ...r, ex: db.exercises[r.exerciseId] })).filter((r) => r.ex);
  }
  const race = db.settings.raceBlock;
  const compound = ROW_ROTATION[db.settings.rowRotation % ROW_ROTATION.length];
  const out = [];
  // Availability is checked at the gym this day is trained at, not always the usual one.
  const gym = db.gyms?.length ? dayGym(db, day) : null;
  for (const raw of plan.items) {
    const item = { ...raw };
    if (item.variants) item.exerciseId = pickVariant(db, item);
    if (item.role === 'rowCompound') item.exerciseId = compound;
    if (item.role === 'rowAccessory') item.exerciseId = compound === 'lat-pulldown' ? 'cable-row' : 'lat-pulldown';
    if (race && day === 'mon' && raw.exerciseId === 'iso-row') {
      Object.assign(item, { exerciseId: 'deadlift', repMin: 5, repMax: 8, restSec: 180, note: 'Race block: deadlift replaces iso row' });
    }
    if (race && day === 'fri' && raw.exerciseId === 'deadlift') {
      Object.assign(item, { exerciseId: 'rdl', repMin: 8, repMax: 12, restSec: 150, note: 'Race block: RDL replaces deadlift' });
    }
    if (race && raw.exerciseId === 'ghr') continue;
    item.ex = db.exercises[item.exerciseId];
    if (!item.ex) continue;
    // Not at this gym (missing equipment or marked never): use the closest exercise that is.
    if (!opts.template && db.gyms?.length && !isAvailable(db, item.ex, gym)) {
      const alts = similarExercises(db.exercises, item.ex.id, 40).filter(({ ex: e }) => isAvailable(db, e, gym) && e.category === item.ex.category);
      const alt = alts.find(({ ex: e }) => db.exPrefs?.[e.id] === 'prefer') || alts.find(({ ex: e }) => db.exPrefs?.[e.id] !== 'avoid') || alts[0];
      if (alt) { item.note = `In place of ${item.ex.name}, which isn't available at ${gym.name}`; item.exerciseId = alt.ex.id; item.ex = alt.ex; }
    }
    // Slow recovery last week: one set fewer this week on that muscle group (learned from check-ins).
    const adj = db.recoveryAdjust?.[groupOf(item.ex.primary[0])];
    if (adj && adj.week === mondayOf(todayStr()) && item.ex.category !== 'conditioning' && item.sets > 2) {
      item.sets -= 1;
      item.note = item.note || 'One set lighter this week to help recovery';
    }
    out.push(item);
  }
  const runItems = runs.map((r) => ({ ...r, ex: db.exercises[r.exerciseId] })).filter((r) => r.ex);
  out.unshift(...runItems.filter((r) => r.eventFirst));
  out.push(...runItems.filter((r) => !r.eventFirst));
  // Close to a race or meet, lifting eases off (and the meet week keeps only what it needs).
  return opts.template ? out : eventLiftAdjust(db, day, out);
}

// ---------- Targets ----------

// Bodyweight moves without added weight progress by reps, never by adding load the move doesn't use.
// Reps can climb past the plan's range, since light loads build muscle as well as heavy ones when sets
// end near failure (schoenfeld2017load), up to a ceiling where a harder version makes more sense.
export const repsOnly = (ex, weight) => !!ex && (ex.noLoad || (ex.type === 'bodyweight' && !addsLoad(ex) && !(weight > 0)));
export const bodyweightCap = (repMax) => Math.max(repMax, Math.min(30, Math.max(repMax + 5, Math.round(repMax * 1.5))));
// The rep cue on a straight-sets lift: the sets as plain numbers, and a nudge only when hitting them
// moves the weight up.
export function repCue(t, item, ex, unit = 'reps') {
  const r = t.setReps?.length ? t.setReps : Array(t.sets).fill(t.reps);
  const same = r.every((x) => x === r[0]);
  const sets = same ? `${r.length} × ${r[0]}` : `${r.join(', ')} ${unit}`;
  const top = item && !repsOnly(ex, t.weight) && ['double', undefined].includes(t.scheme) && r.every((x) => x >= item.repMax);
  return top ? `Get ${r.length} × ${item.repMax} to add weight` : sets;
}
export const harderOf = (db, ex) => { const id = HARDER[ex?.id]; return id && db.exercises[id] ? db.exercises[id] : null; };

export function getState(db, exId) {
  const ex = db.exercises[exId];
  const st = db.state[exId] || {};
  return {
    // Never logged: a starting guess sized to the person (js/start-weights.js). Reps-only moves carry no weight.
    targetWeight: ex?.noLoad ? 0 : st.targetWeight !== undefined ? st.targetWeight : ex?.startWeight ?? startEstimate(db, ex),
    targetReps: st.targetReps ?? null,
    targetTotal: st.targetTotal ?? null,
    targetSetReps: st.targetSetReps || null, // next time's reps for each set: one more than last time (double progression)
    fillReps: st.fillReps ?? null, // reps for a planned set that wasn't done last time
    ladder: st.ladder || null, // mixed weights in one workout: 'keep' copies them, 'straight' plans every set at the top weight
    tm: st.tm ?? null, // training max, for percentage cycles
    cycleIdx: st.cycleIdx || 0, // where a per-session rotation (heavy, medium, light) is up to
    stage: st.stage || 0, // rep stage for "weight, then fewer reps"
    setPlan: st.setPlan || null, // per-set weights and reps when the lifter used their own ladder
    misses: st.misses || 0,
    stallCount: st.stallCount || 0,
    lastIncreaseDate: st.lastIncreaseDate || null,
    painDates: st.painDates || [],
    last: st.last || null,
    ...(st.fb ? { fb: st.fb } : {}), // how the last check-ins went (records.js)
    status: st.status || null,
    message: st.message || '',
  };
}

export function painWarning(st, date = todayStr()) {
  return st.painDates.filter((d) => daysBetween(d, date) <= 14).length >= 2;
}

// ---------- Progression schemes ----------
// How a lift moves forward. The global setting (db.settings.progression) applies to the block's
// focus lifts; every other lift adds reps, then weight. A lift can also have its own scheme
// (ex.progression), which wins over the global setting.
//   double     — add reps until every set hits the top of the range, then add weight (acsm2009).
//   linear     — fixed reps; add weight every session all sets are completed (rippetoe2011).
//   stages     — add weight every session; on a miss keep the weight and drop to fewer reps per set
//                (5×3 → 6×2 → 10×1), then reset ~15% lighter. The GZCLP tier-1 model (lefever2016).
//   topset     — one heavy set at ~2 reps in reserve, then back-off sets at 90%. Load follows how
//                the top set went (helms2018).
//   wave       — three-week waves at a percentage of a training max, last set as many reps as
//                possible; the training max rises each wave (wendler2009).
//   undulating — each session of a lift rotates volume → medium → heavy (zourdos2016). Periodized
//                loading builds maximal strength better than unvaried loading (williams2017, moesgaard2022).
//   pyramid    — heaviest set first, then ~10% lighter and 2 more reps each set (reverse pyramid).
export const PROGRESSIONS = {
  double: { name: 'Reps, then weight', short: 'Add reps, then weight', fit: 'Any goal, any level', desc: 'Each set aims for one more rep than last time. When every set reaches the top of the range, add weight and start again.', refs: ['acsm2009', 'plotkin2022'] },
  linear: { name: 'Add weight', short: 'Add weight each time', fit: 'Beginners, strength', desc: 'Same reps every session. The weight goes up each time you complete every set. Fastest while you are new to a lift.', refs: ['rippetoe2011'] },
  stages: { name: 'Weight, then fewer reps', short: '5×3 → 6×2 → 10×1', fit: 'Late beginners, strength', desc: 'Add weight every session at 5 × 3. When you miss, keep the weight and switch to 6 × 2, then 10 × 1. After that, drop about 15% and start again. Stretches out the add-weight phase.', refs: ['lefever2016'] },
  topset: { name: 'Top set and back-offs', short: 'One heavy set, lighter back-offs', fit: 'Intermediate, strength and size', desc: 'One heavy set at about 2 reps in reserve, then back-off sets at 90%. The weight follows how the top set felt, so good and bad days take care of themselves.', refs: ['helms2018'] },
  wave: { name: '5/3/1 waves', short: '3-week waves, max rises each wave', fit: 'Intermediate and up, strength', desc: 'Three-week waves: 5s, 3s, then 5/3/1, each ending in an as-many-reps-as-possible set. Built on a training max that rises a little every wave.', refs: ['wendler2009', 'williams2017'] },
  undulating: { name: 'Heavy, medium, light', short: 'Rotates 10s, 6s and 3s', fit: 'Intermediate and up, strength and size', desc: 'Each time you do the lift it rotates: volume (3 × 10), medium (4 × 6), then heavy (5 × 3). The max rises after each full rotation.', refs: ['zourdos2016', 'moesgaard2022'] },
  pyramid: { name: 'Reverse pyramid', short: 'Heaviest first, then lighter', fit: 'Size and strength on fewer sets', desc: 'Your heaviest set comes first while you are fresh. Each set after is about 10% lighter for 2 more reps. Progress is judged on the top set.', refs: ['acsm2009'] },
};
// Which to suggest: strength-first goals get a strength scheme suited to experience.
export function recommendScheme(profile) {
  const g = profile?.goals || {};
  const top = Math.max(0, ...Object.values(g));
  if (!top || (g.strength || 0) < top || (g.strength || 0) < 3) return 'double';
  return { beginner: 'linear', intermediate: 'wave', advanced: 'undulating' }[profile.experience] || 'wave';
}

// Percentage-of-training-max cycles. step: 'week' follows the block's week; 'session' advances
// every time the lift is done. amrap: last set as many reps as possible.
const WAVES = [
  { pct: [0.65, 0.75, 0.85], reps: [5, 5, 5], label: '5s' },
  { pct: [0.70, 0.80, 0.90], reps: [3, 3, 3], label: '3s' },
  { pct: [0.75, 0.85, 0.95], reps: [5, 3, 1], label: '5/3/1' },
];
const CYCLES = {
  wave: { step: 'week', amrap: true, parts: WAVES },
  undulating: {
    step: 'session', amrap: false, parts: [
      { pct: [0.70, 0.70, 0.70], reps: [10, 10, 10], label: 'Volume day' },
      { pct: [0.82, 0.82, 0.82, 0.82], reps: [6, 6, 6, 6], label: 'Medium day' },
      { pct: [0.92, 0.92, 0.92, 0.92, 0.92], reps: [3, 3, 3, 3, 3], label: 'Heavy day' },
    ],
  },
};
const STAGES = [{ sets: 5, reps: 3 }, { sets: 6, reps: 2 }, { sets: 10, reps: 1 }];

function currentFocus(db) {
  const f = db.blocks?.focus || {};
  const wi = weekInfo(db);
  for (let i = Math.ceil(wi.week / wi.cycleLen); i >= 1; i--) if (f[i]?.length) return f[i];
  // None picked yet: the first compound of each lifting day, up to three (as blocks.js defaults).
  const out = [];
  for (const day of Object.keys(db.plan || {})) {
    const first = (db.plan[day]?.items || []).map((it) => db.exercises[it.exerciseId]).find((e) => e?.category === 'compound');
    if (first && !out.includes(first.id)) out.push(first.id);
  }
  return out.slice(0, 3);
}

export function schemeFor(db, exId) {
  const ex = db.exercises[exId];
  if (!ex || ex.category === 'conditioning' || (ex.metric && ex.metric !== 'reps')) return 'double';
  if (ex.progression && PROGRESSIONS[ex.progression]) return ex.progression;
  const s = db.settings.progression || 'double';
  if (s === 'double' || !PROGRESSIONS[s]) return 'double';
  if (ex.category !== 'compound' || !currentFocus(db).includes(exId)) return 'double';
  return s;
}

// Training max for percentage cycles: 90% of the best recent estimated 1RM.
function trainingMax(st) {
  if (st.tm) return st.tm;
  const best = st.last ? Math.max(...st.last.weights.map((w, i) => e1rm(w, st.last.reps[i]))) : 0;
  const base = best || (st.targetWeight ? e1rm(st.targetWeight, 6) : 0);
  return base ? roundTo(base * 0.9, 5) : null;
}

function cycleFor(db, scheme, st, date = todayStr()) {
  const c = CYCLES[scheme];
  const tm = trainingMax(st);
  if (!c || !tm) return null;
  const idx = c.step === 'week' ? (weekInfo(db, date).cyclePos - 1) % c.parts.length : (st.cycleIdx || 0) % c.parts.length;
  return { tm, idx, of: c.parts.length, amrap: c.amrap, step: c.step, ...c.parts[idx] };
}
export const waveFor = (db, st, date) => cycleFor(db, 'wave', st, date);

const pctText = (p) => `${Math.round(p * 90)}%`; // of estimated max (training max is 90% of it)

// How a deload week is built (Settings, Blocks and deloads).
export const DELOAD_STYLES = {
  sets: { name: 'Fewer sets', desc: 'Half the sets, same weight' },
  load: { name: 'Lighter', desc: 'Same sets, about 15% lighter' },
  both: { name: 'Both', desc: 'Half the sets, about 10% lighter' },
};
export const DELOAD_ACCESSORIES = { same: 'Same', one: 'One set', full: 'All sets' };
export const deloadOf = (db) => ({ style: 'sets', accessories: 'same', ...(db.settings?.deload || {}) });
export const deloadText = (db) => DELOAD_STYLES[deloadOf(db).style]?.desc || DELOAD_STYLES.sets.desc;
// Sets and load for one exercise in a deload. Warm-ups and cool-downs stay as they are.
export function deloadDose(db, item) {
  if (['warmup', 'cooldown'].includes(item.phase)) return { sets: item.sets, load: 1 };
  const d = deloadOf(db);
  const accessory = db.exercises?.[item.exerciseId]?.category === 'accessory';
  let sets = d.style === 'load' ? item.sets : Math.ceil(item.sets / 2);
  if (accessory && d.accessories === 'one') sets = 1;
  if (accessory && d.accessories === 'full') sets = item.sets;
  return { sets, load: d.style === 'load' ? 0.85 : d.style === 'both' ? 0.9 : 1 };
}

// Sets chosen to match an earlier day (saved.js), one per planned set. Null when there are none, or
// when the slot now holds another exercise.
export function exactSets(item) {
  const x = item.exact;
  if (!x?.sets?.length || x.id !== item.exerciseId) return null;
  return Array.from({ length: item.sets }, (_, i) => x.sets[Math.min(i, x.sets.length - 1)]);
}

export function targetsFor(db, item, isDeload) {
  const st = getState(db, item.exerciseId);
  const scheme = schemeFor(db, item.exerciseId);
  const base = { scheme, total: null, stalled: false, painWarning: painWarning(st), st };
  // Repeating an earlier day's weights: those sets as they were, whatever the plan would do.
  const exact = exactSets(item);
  if (exact) {
    const setWeights = exact.map((x) => x.weight);
    const known = setWeights.filter((w) => w != null);
    return {
      ...base, scheme: 'double', exact: true, weight: known.length ? Math.max(...known) : null, reps: exact[0].reps ?? item.repMin, sets: exact.length, rir: null,
      setWeights, setReps: exact.map((x) => x.reps ?? item.repMin), setTypes: exact.map((x) => x.type), fixedLadder: new Set(setWeights).size > 1,
      aim: item.exact.date ? `Your sets from ${parseDate(item.exact.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Your sets from that day',
    };
  }
  // A max test or a peaking week replaces the usual progression.
  // A meet plan sets its lifts' weights week by week.
  const mo = maxOverride(db, item, isDeload) || meetOverride(db, item);
  if (mo) return { ...base, ...mo };
  if (CYCLES[scheme]) {
    const w = cycleFor(db, scheme, st);
    if (w) {
      const pct = isDeload ? [0.4, 0.5, 0.6] : w.pct;
      const setWeights = pct.map((p) => roundTo(w.tm * p, 5));
      const setReps = isDeload ? [5, 5, 5] : w.reps;
      const last = setReps.length - 1;
      const amrap = w.amrap && !isDeload;
      const aim = isDeload ? 'Deload: light sets, leave plenty in reserve'
        : scheme === 'wave' ? `Last set: as many as you can, at least ${setReps[last]}`
          : `${w.label}: ${setReps.length} × ${setReps[0]} at about ${pctText(pct[0])} of your max`;
      return { ...base, weight: setWeights[last], reps: setReps[last], sets: setReps.length, rir: isDeload ? '3–4' : null, setWeights, setReps, cycle: { ...w, amrap }, wave: scheme === 'wave' ? { week: w.idx + 1, tm: w.tm, amrap } : null, aim, fixedLadder: true };
    }
  }
  if (!isDeload && st.targetWeight != null) {
    if (scheme === 'stages') {
      const g = STAGES[st.stage || 0];
      return { ...base, weight: st.targetWeight, reps: g.reps, sets: g.sets, rir: null, aim: `Finish all ${g.sets} × ${g.reps} to add weight` };
    }
    if (scheme === 'topset' || scheme === 'pyramid') {
      const reps = Math.min(Math.max(st.targetReps ?? item.repMin, item.repMin), item.repMax);
      const n = Math.max(scheme === 'pyramid' ? 3 : 2, Math.min(item.sets, 4));
      const ratios = Array.from({ length: n }, (_, i) => (scheme === 'topset' ? (i ? 0.9 : 1) : 1 - 0.1 * i));
      const setReps = ratios.map((_, i) => (scheme === 'topset' ? reps : reps + 2 * i));
      const setWeights = ratios.map((r) => roundTo(st.targetWeight * r, 5));
      const aim = scheme === 'topset' ? `Top set of ${reps}, then ${n - 1} × ${reps} at 90%` : `Top set of ${reps}, then lighter sets of ${setReps.slice(1).join(' and ')}`;
      return { ...base, weight: st.targetWeight, reps, sets: n, rir: null, setWeights, setReps, ratios, aim };
    }
  }
  if (scheme === 'double' && !isDeload && st.setPlan?.length) {
    const p = st.setPlan;
    return { ...base, weight: Math.max(...p.map((x) => x.weight)), reps: p[0].reps, sets: p.length, rir: null, setWeights: p.map((x) => x.weight), setReps: p.map((x) => x.reps), fixedLadder: true, aim: 'One more rep than last time on each set' };
  }
  const dose = isDeload ? deloadDose(db, item) : { sets: item.sets, load: 1 };
  const sets = dose.sets;
  const ex = db.exercises[item.exerciseId];
  const repMax = scheme === 'linear' ? item.repMin : repsOnly(ex, st.targetWeight) ? bodyweightCap(item.repMax) : item.repMax;
  let reps = Math.min(Math.max(st.targetReps ?? item.repMin, item.repMin), repMax);
  // One more rep on each set than last time, set by set.
  const clampReps = (r) => Math.min(Math.max(r, item.repMin), repMax);
  const setReps = !isDeload && scheme === 'double' && st.targetSetReps?.length
    ? Array.from({ length: sets }, (_, i) => clampReps(i < st.targetSetReps.length ? st.targetSetReps[i] : st.fillReps ?? st.targetSetReps[st.targetSetReps.length - 1])) : null;
  if (setReps) reps = Math.max(...setReps);
  // A deload never goes up: it starts from what you lifted last time, not the raised target.
  let from = st.targetWeight;
  if (isDeload && from != null && st.last?.weight != null) {
    from = Math.min(from, st.last.weight);
    if (st.last.reps?.length) reps = Math.min(reps, Math.max(item.repMin, Math.min(...st.last.reps)));
  }
  return {
    ...base,
    weight: from == null ? from : from * dose.load, // null = TBD
    reps,
    sets,
    ...(setReps ? { setReps } : {}),
    total: null,
    rir: isDeload ? '3–4' : null,
    stalled: st.stallCount >= 3,
  };
}

const lastOf = (session, done) => ({ date: session.date, weight: Math.max(...done.map((s) => s.weight)), weights: done.map((s) => s.weight), reps: done.map((s) => s.reps), totalReps: done.reduce((a, s) => a + s.reps, 0) });

// Exercises with logged history but no target yet (imported workouts, say) start from their most
// recent workout: its top working set becomes the target, and its sets fill "Previous". Targets the
// app already set are never changed.
export function seedFromHistory(db) {
  const latest = {};
  for (const s of db.sessions || []) for (const e of s.entries || []) {
    const done = (e.sets || []).filter((x) => x.done !== false && !x.pain && x.type !== 'w' && x.reps > 0);
    if (done.length && (!latest[e.exerciseId] || s.date >= latest[e.exerciseId].s.date)) latest[e.exerciseId] = { s, done };
  }
  let n = 0;
  db.state ||= {};
  for (const [id, { s, done }] of Object.entries(latest)) {
    const ex = db.exercises[id];
    const st = db.state[id];
    if (!ex || (st && (st.last || st.targetWeight != null))) continue;
    const sets = done.map((x) => ({ ...x, weight: Number(x.weight) || 0 }));
    const top = sets.reduce((a, x) => (x.weight > a.weight ? x : a));
    db.state[id] = { ...(st || {}), last: lastOf(s, sets), ...(ex.noLoad || ex.category === 'conditioning' ? {} : { targetWeight: top.weight, targetReps: top.reps }) };
    n++;
  }
  return n;
}

// Percentage cycles: judge the session, move the training max at the end of each cycle.
function evaluateCycle(db, scheme, entry, session, ex, st) {
  const done = entry.sets.filter((s) => s.done && s.reps > 0 && s.type !== 'd');
  const w = cycleFor(db, scheme, st, session.date);
  if (!done.length || !w) return null;
  const top = done.reduce((a, s) => (s.weight >= a.weight ? s : a));
  const est = Math.round(e1rm(top.weight, top.reps));
  const inc = Number(ex.increment) || 5;
  const parts = CYCLES[scheme].parts;
  // Wave: the last (top) set must reach its minimum. Undulating: every planned set must.
  const ok = scheme === 'wave' ? top.reps >= w.reps[w.reps.length - 1]
    : done.length >= w.reps.length && done.every((s, i) => s.reps >= (w.reps[i] ?? w.reps[0]));
  const next = { ...st, tm: w.tm, targetTotal: null, stallCount: 0 };
  let status = 'held';
  let message = `Top set ${wt(top.weight)} × ${top.reps} (est. max ${wt(est)}).`;
  const endOfCycle = w.idx === parts.length - 1;
  if (!ok) {
    next.misses = st.misses + 1;
    status = 'missed';
    if (next.misses >= 2) { next.tm = roundTo(w.tm * 0.9, 5); next.misses = 0; status = 'reduced'; message += ` Missed twice: training max back to ${wt(next.tm)} to rebuild.`; }
    else message += ' Short of the planned reps. Same plan next time.';
  } else {
    next.misses = 0;
    if (endOfCycle) { next.tm = w.tm + inc; next.lastIncreaseDate = session.date; status = 'progressed'; message += ` ${scheme === 'wave' ? 'Wave' : 'Rotation'} done: training max +${wt(inc)} to ${wt(next.tm)}.`; }
  }
  const ni = scheme === 'undulating' ? (w.idx + 1) % parts.length : (w.idx + 1) % parts.length;
  if (scheme === 'undulating') next.cycleIdx = ni;
  const np = parts[ni];
  next.targetWeight = roundTo(next.tm * np.pct[np.pct.length - 1], 5);
  next.targetReps = np.reps[np.reps.length - 1];
  if (status === 'held') message += ` Next: ${np.label}, ${np.reps.length} × ${np.reps[0]}${CYCLES[scheme].amrap ? '+' : ''} at ${wt(next.targetWeight)}.`;
  next.status = status;
  next.message = message;
  next.last = lastOf(session, done);
  return {
    result: { exerciseId: entry.exerciseId, name: ex.name, prevWeight: st.targetWeight, status, message, stalled: false, next: { weight: next.targetWeight, reps: next.targetReps, total: null } },
    state: next,
  };
}

// Stages: add weight while every set is made; on a miss, same weight with the next rep scheme.
function evaluateStages(entry, session, ex, st) {
  const done = entry.sets.filter((s) => s.done && s.reps > 0 && s.type !== 'd');
  if (!done.length || st.targetWeight == null) return null;
  const stage = st.stage || 0;
  const g = STAGES[stage];
  const inc = Number(ex.increment) || 5;
  const top = Math.max(...done.map((s) => s.weight));
  const made = done.length >= g.sets && done.every((s) => s.reps >= g.reps);
  const next = { ...st, targetTotal: null, misses: 0, stallCount: 0 };
  let status; let message;
  if (made) {
    next.targetWeight = top + inc; next.lastIncreaseDate = session.date; status = 'progressed';
    message = `${g.sets} × ${g.reps} done. +${wt(inc)}.`;
  } else if (stage < STAGES.length - 1) {
    next.stage = stage + 1; next.targetWeight = top; status = 'held';
    message = `Missed ${g.sets} × ${g.reps}. Same weight next time as ${STAGES[stage + 1].sets} × ${STAGES[stage + 1].reps}.`;
  } else {
    next.stage = 0; next.targetWeight = reduceBy(top, 0.15, inc); status = 'reduced';
    message = `Stages done. Back to 5 × 3 at ${wt(next.targetWeight)}, about 15% lighter, to build up again.`;
  }
  next.targetReps = STAGES[next.stage || 0].reps;
  next.status = status; next.message = message; next.last = lastOf(session, done);
  return {
    result: { exerciseId: entry.exerciseId, name: ex.name, prevWeight: st.targetWeight, status, message, stalled: false, next: { weight: next.targetWeight, reps: next.targetReps, total: null } },
    state: next,
  };
}

// ---------- Your own set ladder ----------
// Next time: the same weights with one more rep each (up to the top of the range). Once the
// heaviest set reaches the top of the range, it goes up one step and starts again at the bottom.
function evaluateLadder(db, entry, session, ex, st, next, res, done, repMin, repMax) {
  res.ladder = { weight: Math.max(...done.map((s) => s.weight)) };
  const inc = Number(ex.increment) || 5;
  const top = Math.max(...done.map((s) => s.weight));
  const topReps = Math.max(...done.filter((s) => s.weight === top).map((s) => s.reps));
  const plan = done.map((s) => ({ weight: s.weight, reps: Math.min(repMax, Math.max(repMin, s.reps + 1)) }));
  let status = 'held';
  // Every set that reached the top of the range moves up, not just the heaviest, so a lighter set
  // never sits at the same weight and reps for weeks.
  done.forEach((s, i) => { if (s.reps >= repMax) plan[i] = { weight: s.weight + inc, reps: repMin }; });
  if (topReps >= repMax || done.some((s) => s.reps >= repMax)) {
    status = 'progressed';
    next.lastIncreaseDate = session.date;
  }
  next.setPlan = plan;
  next.targetSetReps = null;
  next.targetWeight = Math.max(...plan.map((p) => p.weight));
  next.targetReps = plan[0].reps;
  next.targetTotal = null;
  next.misses = 0;
  next.stallCount = 0;
  next.status = status;
  const list = plan.map((p) => `${wt(p.weight)} × ${p.reps}`).join(', ');
  next.message = status === 'progressed' ? `Top set reached ${repMax}. Next time: ${list}.` : `Same weights, one more rep each: ${list}.`;
  next.last = { date: session.date, weight: top, weights: done.map((s) => s.weight), reps: done.map((s) => s.reps), totalReps: done.reduce((a, s) => a + s.reps, 0) };
  return {
    result: { ...res, status, message: next.message, stalled: false, next: { weight: next.targetWeight, reps: next.targetReps, total: null } },
    state: next,
  };
}

// ---------- Evaluate one exercise after a session ----------

// entry: { exerciseId, repMin, repMax, dropSet, pain, painFree, sets: [{ weight, reps, rir, done }] }
// Returns { result, state } — state is the new per-exercise state to store.
export function evaluate(db, entry, session) {
  const ex = db.exercises[entry.exerciseId];
  const st = getState(db, entry.exerciseId);
  const scheme = entry.scheme || 'double';
  // Max tests and peaking weeks follow their own plan; they don't move the usual targets.
  if (scheme === 'max' || entry.maxTest) {
    const best = entry.sets.filter((x) => x.done && x.reps >= 1 && x.weight > 0).reduce((a, x) => Math.max(a, x.weight), 0);
    return { result: { exerciseId: entry.exerciseId, name: ex.name, status: best ? 'tested' : 'skipped', message: best ? `Tested max: ${wt(best)}` : 'No attempts logged.' }, state: null };
  }
  if (scheme === 'peak') return { result: { exerciseId: entry.exerciseId, name: ex.name, status: 'peak', message: 'Peaking block: next week\'s weights are set by the block.' }, state: null };
  // Repeating an earlier day's weights never lowers a target or moves a percentage cycle. At or above
  // the target it counts like any workout.
  if (entry.exact && !session.isDeload && !entry.pain) {
    const did = entry.sets.filter((x) => x.done && x.reps > 0 && x.type !== 'd');
    const own = schemeFor(db, entry.exerciseId);
    if (did.length && st.targetWeight != null && (!['double', 'linear'].includes(own) || Math.max(...did.map((x) => x.weight)) < st.targetWeight)) {
      const message = `Repeated an earlier day. Your target stays at ${wt(st.targetWeight)}.`;
      return { result: { exerciseId: entry.exerciseId, name: ex.name, prevWeight: st.targetWeight, status: 'held', message }, state: { ...st, status: 'held', message, last: lastOf(session, did) } };
    }
  }
  if (CYCLES[scheme] && !session.isDeload && !entry.pain) {
    const r = evaluateCycle(db, scheme, entry, session, ex, st);
    if (r) return r;
  }
  if (scheme === 'stages' && !session.isDeload && !entry.pain) {
    const r = evaluateStages(entry, session, ex, st);
    if (r) return r;
  }
  const judgeTop = entry.dropSet || scheme === 'topset' || scheme === 'pyramid'; // progress is judged on the first (heaviest) set
  const repMin = entry.repMin;
  const repMax = scheme === 'linear' ? entry.repMin : entry.repMax;
  const inc = Number(ex.increment) || 5;
  const res = { exerciseId: entry.exerciseId, name: ex.name, prevWeight: st.targetWeight };
  const next = { ...st };

  if (session.isDeload) {
    return { result: { ...res, status: 'deload', message: 'Deload workout, not counted.' }, state: null };
  }
  if (entry.pain) {
    next.painDates = [...st.painDates, session.date].filter((d) => daysBetween(d, session.date) <= 30);
    const warn = painWarning(next, session.date);
    return {
      result: {
        ...res,
        status: 'pain',
        message: `Stopped for pain, not counted.${ex.substitute ? ` Substitute: ${ex.substitute}.` : ''}${warn ? ' Second pain flag in two weeks.' : ''}`,
      },
      state: next,
    };
  }

  const done = entry.sets.filter((s) => s.done && s.reps > 0 && s.type !== 'd'); // drop sets are extra work, not judged
  if (!done.length) return { result: { ...res, status: 'skipped', message: 'No sets logged.' }, state: null };

  delete next.setPlan;
  const top0 = Math.max(...done.map((s) => s.weight));
  let work = done;
  if (!judgeTop && new Set(done.map((s) => s.weight)).size > 1 && !session.isDeload) {
    const w = done.map((s) => s.weight);
    const dropping = w.every((x, i) => !i || x <= w[i - 1]);
    // Lighter sets after heavier ones are usually on purpose (drop sets, back-offs): keep them, unless
    // the lifter asked for straight sets. A lighter set before or between heavier ones is most likely a
    // weight that wasn't changed: judge the sets at the top weight and plan every set at it.
    if (st.ladder === 'keep' || (dropping && st.ladder !== 'straight')) return evaluateLadder(db, entry, session, ex, st, next, res, done, repMin, repMax);
    res.lighter = { sets: done.map((s, i) => (s.weight < top0 ? i + 1 : 0)).filter(Boolean), weight: top0 };
    work = done.filter((s) => s.weight === top0);
  }
  const evalSets = judgeTop ? [done[0]] : work;
  const topWeight = judgeTop ? done[0].weight : top0;
  const totalReps = work.reduce((a, s) => a + s.reps, 0);
  const first = evalSets[0];
  const noLoad = repsOnly(ex, topWeight);
  const hi = noLoad ? bodyweightCap(repMax) : repMax;
  const rirOk = evalSets.every((s) => s.rir == null || s.rir >= (ex.minRir || 0));
  // The top of the range on every set, or one rep short in all with the first set there. ACSM adds
  // load once the target is met (acsm2009), and adding reps or load grow muscle about equally
  // (plotkin2022), so stepping up one rep early costs little. Without this app rule a last set that
  // keeps falling one short would hold the same target for weeks.
  const evalTotal = evalSets.reduce((a, s) => a + s.reps, 0);
  const allTop = rirOk && (evalSets.every((s) => s.reps >= repMax)
    || (!noLoad && evalSets.length > 1 && evalSets[0].reps >= repMax && evalTotal >= evalSets.length * repMax - 1));
  // Reps fall across hard sets at one weight (refalo2023), so a later set under the range is not a
  // miss when the first set was in range and the workout beat the last one.
  const prior0 = st.last;
  const gained = prior0 && (topWeight > prior0.weight || (topWeight === prior0.weight && totalReps > prior0.totalReps));
  const anyBelow = evalSets[0].reps < repMin || (evalSets.some((s) => s.reps < repMin) && !gained);
  const rirAll = evalSets.every((s) => s.rir != null);
  const baseline = st.targetWeight == null;
  // A planned set that wasn't done (short on time) comes back at the fewest reps done at this weight,
  // not one more: getting that set in is already the step up, and reps fall across sets (refalo2023).
  const planned = entry.sets.filter((s) => s.type !== 'w' && s.type !== 'd').length;
  const fillReps = Math.min(hi, Math.max(repMin, Math.min(...work.map((s) => s.reps))));
  const fill = (r) => (planned > r.length ? [...r, ...Array(planned - r.length).fill(fillReps)] : r);
  // Next time: one more rep on every set than this time, within the range (acsm2009, plotkin2022).
  const plusOne = () => {
    const r = evalSets.map((s) => Math.min(hi, Math.max(repMin, s.reps + 1)));
    // A set that was lighter by mistake gets the same aim as the hardest of the others.
    if (!res.lighter) return fill(r);
    let k = 0;
    return fill(done.map((s) => (s.weight === topWeight ? r[k++] : Math.min(...r))));
  };
  const list = (r) => (r.every((x) => x === r[0]) ? `${r.length} × ${r[0]}` : r.join(', '));
  const at = (w) => (noLoad ? '' : ` at ${wt(w)}`);
  const harder = noLoad ? harderOf(db, ex) : null;

  let weight = topWeight;
  let status;
  let message;
  let setTargets = null;
  next.targetTotal = null;

  if (allTop && ex.rules?.rehab && !entry.painFree) {
    status = 'held';
    message = 'All sets hit the top. Confirm pain-free next time to go up.';
    next.targetReps = repMax;
    next.misses = 0;
  } else if (allTop && noLoad) {
    // Bodyweight: keep adding reps, then move to a harder version. Never add weight the move doesn't use.
    next.misses = 0;
    setTargets = plusOne();
    next.targetReps = Math.max(...setTargets);
    if (evalSets.every((s) => s.reps >= hi)) {
      status = 'held';
      message = harder ? `${hi}+ reps on every set. Time to move up to ${harder.name}.` : `${hi}+ reps on every set. Lower more slowly to make it harder.`;
    } else {
      status = 'held';
      message = `Top of the range. Next time ${list(setTargets)}${harder ? `, or move up to ${harder.name}` : ''}.`;
    }
  } else if (allTop) {
    const tooEasy = rirAll && evalSets.every((s) => s.rir >= 4);
    const step = tooEasy ? inc * 2 : inc;
    weight = topWeight + step;
    status = 'progressed';
    message = tooEasy ? `Too easy (RIR 4+). Double jump: +${wt(step)}.` : `+${wt(step)}.`;
    next.targetReps = repMin;
    next.lastIncreaseDate = session.date;
    next.misses = 0;
  } else if (anyBelow) {
    next.misses = st.misses + 1;
    // One short workout keeps the weight. Two in a row bring it down a little; a first set well short
    // of the range brings it down a little more.
    if (next.misses >= 2 && !noLoad) {
      weight = reduceBy(topWeight, first.reps <= repMin - 3 ? 0.1 : 0.05, inc);
      status = 'reduced';
      message = `Short of the range two workouts in a row. Down to ${wt(weight)} to build back up.`;
      next.targetReps = repMin;
      next.misses = 0;
    } else {
      status = 'missed';
      setTargets = plusOne();
      next.targetReps = Math.max(...setTargets);
      message = `A set fell short of the range. Next time ${list(setTargets)}${at(topWeight)}.`;
    }
  } else {
    status = 'held';
    next.misses = 0;
    if (judgeTop && !entry.dropSet) {
      next.targetReps = Math.min(repMax, Math.max(...evalSets.map((s) => s.reps)) + 1);
      message = `Next time ${next.targetReps} reps on the top set.`;
    } else {
      setTargets = plusOne();
      next.targetReps = Math.max(...setTargets);
      message = `Next time ${list(setTargets)}${at(topWeight)}.`;
    }
  }
  if (res.lighter) message = `Set ${res.lighter.sets.join(' and ')} was lighter, so next time every set is ${wt(topWeight)}. ` + message;
  next.targetSetReps = setTargets;
  next.fillReps = setTargets ? fillReps : null;

  // Stall detection: no increase in weight or total reps vs last counted session.
  const prior = st.last;
  const improved = prior && (topWeight > prior.weight || (topWeight === prior.weight && totalReps > prior.totalReps));
  if (status === 'reduced' || status === 'progressed' || !prior || improved) next.stallCount = 0;
  else next.stallCount = st.stallCount + 1;
  if (next.stallCount >= 3) {
    message += ' No gain in 3 workouts. Try one fewer set this week.';
  }
  if (baseline && !noLoad) message = `Baseline set at ${wt(topWeight)}. ` + message;

  next.targetWeight = weight;
  next.status = status;
  next.message = message;
  next.last = {
    date: session.date,
    weight: topWeight,
    weights: done.map((s) => s.weight),
    reps: done.map((s) => s.reps),
    totalReps,
  };

  return {
    result: { ...res, status, message, stalled: next.stallCount >= 3, next: { weight, reps: next.targetReps, ...(setTargets ? { setReps: setTargets } : {}) } },
    state: next,
  };
}
