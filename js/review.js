// Weekly review: once a week is over, look at what was actually logged and suggest plan changes.
//
// - Volume per muscle against the weekly target range (hard sets; assisting muscles count half).
//   Within one set of the minimum counts as on target. Below it, the plan is checked before the log: if
//   the plan has enough and the week fell short (missed sets, a shortened week), nothing changes.
//   If the plan itself is short, the fix is the least disruptive one that fits (fixFor): a set more on
//   an exercise already done, a swap that keeps the old muscle and adds this one (shrugs to upright
//   rows), the same kind of exercise on a day with time that doesn't already have that movement, or a
//   set traded from a well-covered muscle on a full day. Well above: trim a set.
//   Most growth happens between ~10 and ~20 hard sets a week per muscle (schoenfeld2017, pelland2026).
// - Balance inside a muscle: biceps (brachialis), triceps (long head) and chest (upper chest) get
//   a nudge toward the exercise that emphasizes the part falling behind.
// - Missed workouts and lifts that have stalled for three sessions.
// Every suggestion carries one action the app can apply (add, trim or swap), or none.
import { addDays, mondayOf, todayStr } from './store.js';
import { emphasis, PARTS } from './groups.js';
import { MUSCLES, similarExercises } from './bank.js';
import { volumeTarget, TRACKED_MUSCLES } from './builder.js';
import { isAvailable } from './gym.js';
import { DAY_KEYS } from './engine.js';
import { rankOf } from './exercise-rank.js';
import { weeklySets } from './builder.js';
import { paceMinutes, usualMinutes, fromDay, relabelGroups } from './week.js';
import { refitRange } from './goals.js';

const COUNTED = TRACKED_MUSCLES;
const UPPER = ['chest', 'lats', 'upper-back', 'front-delts', 'side-delts', 'rear-delts', 'biceps', 'triceps', 'forearms'];
// Go-to isolation work per muscle (first available one not already in the plan is suggested).
const ADD_FOR = {
  chest: ['cable-fly', 'machine-fly', 'db-fly', 'incline-cable-fly'],
  lats: ['straight-arm-pulldown', 'lat-pulldown', 'single-arm-pulldown', 'db-pullover'],
  'upper-back': ['cable-row', 'chest-supported-db-row', 'machine-row', 'face-pull'],
  'front-delts': ['db-front-raise', 'cable-front-raise', 'db-shoulder-press'],
  'side-delts': ['cable-lat-raise', 'db-lat-raise', 'machine-lat-raise'],
  'rear-delts': ['rear-delt-fly', 'cable-rear-delt-fly', 'face-pull', 'db-rear-delt-fly'],
  biceps: ['db-curl', 'cable-curl', 'incline-db-curl', 'preacher-curl'],
  triceps: ['cable-pushdown', 'overhead-cable-ext', 'db-overhead-ext'],
  quads: ['leg-extension', 'leg-press', 'goblet-squat'],
  hamstrings: ['lying-ham-curl', 'seated-ham-curl', 'rdl'],
  glutes: ['hip-thrust', 'machine-hip-thrust', 'db-hip-thrust'],
  calves: ['standing-calf', 'seated-calf', 'calf-press'],
  abs: ['cable-crunch', 'hanging-leg-raise', 'ab-wheel'],
};
const PART_FIX = {
  biceps: { part: 'brachialis', min: 0.2, ids: ['hammer-curl', 'rope-hammer-curl', 'cross-body-hammer-curl', 'reverse-curl'], why: 'Hammer and reverse curls (neutral or overhand grip) shift work to the brachialis.' },
  triceps: { part: 'long', min: 0.35, ids: ['overhead-cable-ext', 'db-overhead-ext', 'ez-overhead-ext', 'skullcrusher'], why: 'Overhead extensions stretch the long head, which pushdowns barely do.' },
  chest: { part: 'upper', min: 0.3, ids: ['db-incline-bench', 'incline-bench', 'low-high-cable-fly', 'incline-machine-press'], why: 'Incline pressing and low-to-high flyes favor the upper chest.' },
};

// Sets per muscle and per part for sessions dated start…start+6.
function setsBetween(db, start) {
  const end = addDays(start, 6);
  const muscles = {};
  const parts = { biceps: {}, triceps: {}, chest: {} };
  const contrib = {}; // muscle -> { exerciseId: sets }
  for (const s of db.sessions) {
    if (s.date < start || s.date > end) continue;
    for (const e of s.entries) {
      const ex = db.exercises[e.exerciseId];
      if (!ex || ['mobility', 'prehab'].includes(ex.pattern)) continue;
      const n = e.sets.filter((x) => !x.pain && x.type !== 'w' && (x.reps > 0 || x.time > 0 || x.dist > 0)).length;
      if (!n) continue;
      const add = (m, w) => {
        muscles[m] = (muscles[m] || 0) + n * w;
        ((contrib[m] ||= {})[ex.id] = (contrib[m][ex.id] || 0) + n * w);
        const em = parts[m] && emphasis(ex, m);
        if (em) for (const [p, share] of Object.entries(em)) parts[m][p] = (parts[m][p] || 0) + n * w * share;
      };
      for (const m of ex.primary) add(m, 1);
      for (const m of ex.secondary) add(m, 0.5);
    }
  }
  return { muscles, parts, contrib };
}

const inPlan = (db, id) => Object.values(db.plan).some((d) => d?.items?.some((it) => it.exerciseId === id));
const firstAvailable = (db, ids) => ids.map((id) => db.exercises[id]).find((e) => e && isAvailable(db, e) && !['never', 'avoid'].includes(db.exPrefs?.[e.id]) && !inPlan(db, e.id))
  || ids.map((id) => db.exercises[id]).find((e) => e && isAvailable(db, e) && db.exPrefs?.[e.id] !== 'never');

// The lifting day that already trains this region and has the fewest exercises.
function dayFor(db, muscle, pending = {}) {
  const upper = UPPER.includes(muscle);
  const days = DAY_KEYS.filter((d) => db.plan[d]?.items?.length);
  const LOWER = ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'];
  const trains = (d) => db.plan[d].items.some((it) => (db.exercises[it.exerciseId]?.primary || []).some((m) => (muscle === 'abs' ? true : upper ? UPPER.includes(m) : LOWER.includes(m))));
  const pool = days.filter(trains).length ? days.filter(trains) : days;
  // Fewest exercises, counting ones already suggested for that day, so additions spread out.
  const day = pool.sort((a, b) => db.plan[a].items.length + (pending[a] || 0) - db.plan[b].items.length - (pending[b] || 0))[0] || null;
  if (day) pending[day] = (pending[day] || 0) + 1;
  return day;
}

// Exercises that worked these muscles in the last `days` days: sets (assisting counts half), last date.
export function muscleWork(db, muscles, days = 7) {
  const since = addDays(todayStr(), -(days - 1));
  const out = {};
  for (const s of db.sessions) {
    if (s.date < since) continue;
    for (const e of s.entries) {
      const ex = db.exercises[e.exerciseId];
      if (!ex || ['mobility', 'prehab'].includes(ex.pattern)) continue;
      const n = e.sets.filter((x) => !x.pain && x.type !== 'w' && (x.reps > 0 || x.time > 0 || x.dist > 0)).length;
      const w = muscles.some((m) => ex.primary.includes(m)) ? 1 : muscles.some((m) => ex.secondary.includes(m)) ? 0.5 : 0;
      if (!n || !w) continue;
      const o = (out[ex.id] ||= { exerciseId: ex.id, sets: 0, date: s.date });
      o.sets += n * w;
      if (s.date > o.date) o.date = s.date;
    }
  }
  return Object.values(out).sort((a, b) => b.sets - a.sets || (a.date < b.date ? 1 : -1));
}

// Exercises to add for a muscle, each with the plan day it would fit best.
export function addOptions(db, muscle, n = 4) {
  const pref = (e) => ({ prefer: 0, avoid: 2 }[db.exPrefs?.[e.id]] ?? 1);
  const ok = (e) => e && e.category !== 'conditioning' && isAvailable(db, e) && db.exPrefs?.[e.id] !== 'never';
  const listed = (ADD_FOR[muscle] || []).map((id) => db.exercises[id]);
  const more = Object.values(db.exercises).filter((e) => e.primary[0] === muscle);
  const seen = new Set();
  const pool = [...listed, ...more].filter((e) => ok(e) && !seen.has(e.id) && seen.add(e.id));
  pool.sort((a, b) => pref(a) - pref(b) || inPlan(db, a.id) - inPlan(db, b.id));
  const pending = {};
  return pool.slice(0, n).map((e) => ({ ex: e, day: dayFor(db, muscle, pending) }));
}

// ---------- Fixing a muscle the plan leaves short ----------
const SET_CAP = 4; // sets of one exercise in a day
const SESSION_CAP = 11; // hard sets for one muscle in one session, helpers counting half (remmert2025)
const liftDays = (db) => DAY_KEYS.filter((d) => db.plan[d]?.items?.length && ['lift', 'both'].includes(db.settings.dayModes?.[d] || 'lift'));
const planSets = (db, days = liftDays(db)) => weeklySets(db, Object.fromEntries(days.map((d) => [d, db.plan[d]])));
const daySets = (db, d, m, items = db.plan[d].items) => weeklySets(db, { x: { items } })[m] || 0;
const label = (d) => d[0].toUpperCase() + d.slice(1);

// The fix for muscle m, short by about `need` sets in the plan. Returns an action or null.
function fixFor(db, m, need, target, taken) {
  const X = db.exercises;
  const budget = usualMinutes(db) + 5;
  const fits = (d, items) => paceMinutes(db, items) <= budget && daySets(db, d, m, items) <= SESSION_CAP;
  const week = planSets(db);
  const comfy = (mm, less) => !VOLUME_MUSCLES_SET.has(mm) || (week[mm] || 0) - less >= target(mm)[0] + 1;
  const days = liftDays(db).filter((d) => !taken.has(d));
  const usable = (e) => e && ['accessory', 'compound'].includes(e.category) && !['carry', 'mobility', 'prehab', 'plyo'].includes(e.pattern) && isAvailable(db, e) && !['never', 'avoid'].includes(db.exPrefs?.[e.id]);
  const by = Math.max(1, Math.min(2, Math.round(need)));
  // 1. More sets on an exercise that already trains it directly.
  for (const d of days) for (const it of db.plan[d].items) {
    if (!X[it.exerciseId]?.primary.includes(m) || it.sets >= SET_CAP) continue;
    const n = Math.min(by, SET_CAP - it.sets);
    if (fits(d, db.plan[d].items.map((x) => (x === it ? { ...x, sets: x.sets + n } : x)))) return { type: 'more', day: d, exerciseId: it.exerciseId, by: n, label: `${n === 1 ? 'One set' : `${n} sets`} more of ${X[it.exerciseId].name} on ${label(d)}` };
  }
  // 2. Swap an accessory for one that adds this muscle and still trains the old one directly, or only
  //    as a helper when the big lifts already cover it (traps, forearms): shrugs to upright rows.
  for (const d of days) for (const it of db.plan[d].items) {
    const ex = X[it.exerciseId];
    if (!ex || ex.category !== 'accessory' || ex.primary.includes(m) || !ex.primary.every((mm) => comfy(mm, 0))) continue;
    const here = new Set(db.plan[d].items.map((x) => X[x.exerciseId]?.pattern));
    const kept = (e) => ex.primary.filter((mm) => e.primary.includes(mm)).length; // the old muscles it still trains directly
    const alt = Object.values(X).filter((e) => usable(e) && e.primary.includes(m) && ex.primary.every((mm) => e.primary.includes(mm) || (!VOLUME_MUSCLES_SET.has(mm) && e.secondary.includes(mm))) && !here.has(e.pattern) && !inPlan(db, e.id))
      .sort((a, b) => kept(b) - kept(a) || rankOf(db, a) - rankOf(db, b))[0];
    if (alt) return { type: 'swap', exerciseId: it.exerciseId, to: alt.id, day: d, label: `Swap ${ex.name} for ${alt.name} on ${label(d)}`, why: `${alt.name} trains ${MUSCLES[ex.primary[0]].toLowerCase()} too.` };
  }
  // The exercise to add: the one already used for it elsewhere in the plan, else the usual pick.
  const used = Object.values(db.plan).flatMap((p) => p?.items || []).map((x) => X[x.exerciseId]).find((e) => usable(e) && e.primary[0] === m);
  const pick = (d) => {
    const here = new Set(db.plan[d].items.map((x) => X[x.exerciseId]?.pattern));
    return [used, ...(ADD_FOR[m] || []).map((id) => X[id])].find((e) => usable(e) && !here.has(e.pattern) && !db.plan[d].items.some((x) => x.exerciseId === e.id));
  };
  const sets = Math.max(2, Math.min(3, Math.ceil(need)));
  // 3. Add it to a day with time that doesn't already have that movement, the shortest day first.
  for (const d of [...days].sort((a, b) => paceMinutes(db, db.plan[a].items) - paceMinutes(db, db.plan[b].items))) {
    const e = pick(d);
    if (e && fits(d, [...db.plan[d].items, { group: '99', sets, restSec: 75 }])) return { type: 'add', exerciseId: e.id, day: d, sets, label: `Add ${e.name} to ${label(d)}` };
  }
  // 4. No day has time: trade a set from a well-covered muscle's accessory on a day that already trains it.
  for (const d of days) {
    const up = db.plan[d].items.find((x) => X[x.exerciseId]?.primary.includes(m) && x.sets < SET_CAP);
    const down = up && db.plan[d].items.filter((x) => x !== up && X[x.exerciseId]?.category === 'accessory' && x.sets > 2 && X[x.exerciseId].primary.every((mm) => comfy(mm, 1)))
      .sort((a, b) => Math.min(...X[b.exerciseId].primary.map((mm) => (week[mm] || 0) - target(mm)[0])) - Math.min(...X[a.exerciseId].primary.map((mm) => (week[mm] || 0) - target(mm)[0])))[0];
    if (down) return { type: 'trade', day: d, exerciseId: up.exerciseId, from: down.exerciseId, label: `One set from ${X[down.exerciseId].name} to ${X[up.exerciseId].name} on ${label(d)}` };
  }
  return null;
}
const VOLUME_MUSCLES_SET = new Set(['chest', 'lats', 'upper-back', 'side-delts', 'rear-delts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']);

export function lastWeekStart(today = todayStr()) { return addDays(mondayOf(today), -7); }

export function weekReview(db, start = lastWeekStart()) {
  const rx = db.profile?.rx;
  const weekly = rx?.weekly || [10, 20];
  const { muscles, parts, contrib } = setsBetween(db, start);
  const end = addDays(start, 6);
  const sessions = db.sessions.filter((s) => s.date >= start && s.date <= end);
  // A week adjusted to fewer days counts its own workouts, not the usual plan's.
  const adjusted = db.week?.start === start && Object.keys(db.week.avail || {}).length ? db.week : null;
  const usual = liftDays(db).length;
  const planned = adjusted ? Object.values(adjusted.days || {}).filter((v) => v.from?.length && (v.items || []).length).length : usual;
  const shortWeek = !!adjusted && planned < usual;
  const inPlanWeek = planSets(db);
  const taken = new Set(); // one change per day, so suggestions don't pile onto one workout
  const skipped = []; // muscles the plan covers that fell short because sets were skipped
  const items = [];
  const pending = {};
  if (!sessions.length) return { start, end, sessions: 0, planned, items, bars: [] };

  const target = (m) => volumeTarget({ weekly, includePhysique: rx?.includePhysique }, m);
  const bars = COUNTED.map((m) => {
    const [lo, hi] = target(m);
    return { m, name: MUSCLES[m], sets: Math.round((muscles[m] || 0) * 2) / 2, lo, hi };
  });
  for (const b of bars) {
    if (b.sets < b.lo - 1) {
      // Within one set of the minimum is on target. Below that, look at the plan before the log.
      const inPlanNow = inPlanWeek[b.m] || 0;
      if (inPlanNow >= b.lo - 1) {
        // The plan has enough: the week fell short, not the plan. Nothing to change.
        if (!shortWeek && VOLUME_MUSCLES_SET.has(b.m)) skipped.push(b);
        continue;
      }
      if (!VOLUME_MUSCLES_SET.has(b.m)) continue; // the tracked-only muscles are worked by the big lifts
      const action = fixFor(db, b.m, b.lo - 1 - inPlanNow, target, taken);
      if (action) taken.add(action.day);
      items.push({
        kind: 'under', m: b.m, score: (b.lo - b.sets) / b.lo,
        title: `${b.name}: ${b.sets} sets`, text: `Your plan has ${Math.round(inPlanNow * 2) / 2} a week, below the ${b.lo} to ${b.hi} that grows muscle best.${action?.why ? ` ${action.why}` : ''}`,
        action,
      });
    } else if (b.sets > b.hi * 1.15) {
      // Trim the exercise doing the most direct work for it.
      const top = Object.entries(contrib[b.m] || {}).filter(([id]) => db.exercises[id]?.primary.includes(b.m)).sort((x, y) => y[1] - x[1])[0];
      const where = top && DAY_KEYS.find((d) => !taken.has(d) && db.plan[d]?.items?.some((it) => it.exerciseId === top[0] && it.sets > 2));
      if (where) taken.add(where);
      items.push({
        kind: 'over', m: b.m, score: (b.sets - b.hi) / b.hi,
        title: `${b.name}: ${b.sets} sets`, text: `Above ${b.hi} a week. More rarely adds growth and eats into recovery.`,
        action: where ? { type: 'trim', exerciseId: top[0], day: where, label: `One set less of ${db.exercises[top[0]].name}` } : null,
      });
    }
  }
  if (skipped.length) {
    const names = skipped.map((b) => b.name.toLowerCase());
    const list = names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    items.push({ kind: 'logged', score: 0.3, title: `Skipped sets: ${list}`, text: 'Your plan has enough for these. Doing the planned sets closes the gap, so the plan stays as it is.', action: null });
  }
  if (shortWeek) items.push({ kind: 'short', score: 0.9, title: `A ${planned}-day week`, text: 'Lower numbers are expected in a shortened week, so the plan stays as it is.', action: null });
  for (const [m, fix] of Object.entries(PART_FIX)) {
    const total = muscles[m] || 0;
    if (total < weekly[0] * 0.6) continue; // too little to judge
    const share = (parts[m][fix.part] || 0) / total;
    if (share >= fix.min) continue;
    // A day with time that doesn't already do that movement; one change per day.
    const ex = firstAvailable(db, fix.ids);
    const day = ex && liftDays(db).filter((d) => !taken.has(d) && !db.plan[d].items.some((x) => db.exercises[x.exerciseId]?.pattern === ex.pattern)
      && db.plan[d].items.some((x) => db.exercises[x.exerciseId]?.primary.includes(m)) && paceMinutes(db, [...db.plan[d].items, { group: '99', sets: 3, restSec: 75 }]) <= usualMinutes(db) + 5)[0];
    if (day) taken.add(day);
    items.push({
      kind: 'part', m, score: (fix.min - share) / fix.min * 0.8,
      title: `${PARTS[m][fix.part]}: ${Math.round(share * 100)}% of ${MUSCLES[m].toLowerCase()} work`, text: fix.why,
      action: ex && day ? { type: 'add', exerciseId: ex.id, day, sets: 3, label: `Add ${ex.name} to ${day[0].toUpperCase()}${day.slice(1)}` } : null,
    });
  }
  const lifts = sessions.filter((s) => s.entries.some((e) => db.exercises[e.exerciseId]?.category !== 'conditioning')).length;
  if (planned && lifts < planned) {
    // (planned counts the adjusted week's workouts when the week was shortened)
    items.push({ kind: 'missed', score: 0.5, title: `${planned - lifts} workout${planned - lifts === 1 ? '' : 's'} missed`, text: lifts < planned - 1 ? 'Several workouts were missed. If the week keeps getting away from you, fewer, longer days may fit better.' : 'One workout was missed. Adjust week fits it into the days you have.', action: null });
  }
  const stalled = Object.entries(db.state || {}).filter(([id, st]) => st.stallCount >= 3 && db.exercises[id] && inPlan(db, id));
  for (const [id] of stalled.slice(0, 2)) {
    const day = DAY_KEYS.find((d) => db.plan[d]?.items?.some((it) => it.exerciseId === id));
    const alt = similarExercises(db.exercises, id, 12).find((x) => x.samePattern && isAvailable(db, x.ex) && db.exPrefs?.[x.ex.id] !== 'never' && !inPlan(db, x.ex.id))?.ex;
    items.push({ kind: 'stall', score: 0.6, title: `${db.exercises[id].name} has stalled`, text: 'Three workouts without progress. A close variation for a block often restarts it.', action: alt && day ? { type: 'swap', exerciseId: id, to: alt.id, day, label: `Swap to ${alt.name}` } : null });
  }
  // A lift you keep stopping short on: the last two workouts both logged fewer sets than the plan has.
  // Planning the sets you do keeps targets honest, and a lift's last sets add the least (remmert2025).
  // Only when every muscle it trains directly stays within one set of its minimum, one change per day.
  const inShort = (date) => !!db.week?.start && Object.keys(db.week.avail || {}).length && date >= db.week.start && date <= addDays(db.week.start, 6);
  const work = (e) => e.sets.filter((x) => x.type !== 'w' && x.type !== 'd' && x.done !== false && x.reps > 0).length;
  const past = db.sessions.filter((s) => s.date <= end && s.date > addDays(end, -35) && !s.isDeload && !inShort(s.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
  let habits = 0;
  for (const d of liftDays(db)) {
    if (habits >= 2 || taken.has(d)) continue;
    for (const it of db.plan[d].items) {
      const ex = db.exercises[it.exerciseId];
      if (!ex || ex.category === 'conditioning' || it.sets <= 2) continue;
      const last = past.filter((s) => s.day === d).map((s) => s.entries.find((e) => e.uid === it.uid && e.exerciseId === it.exerciseId)).filter((e) => e && work(e)).slice(-2);
      if (last.length < 2 || !last.every((e) => work(e) < it.sets)) continue;
      const n = Math.max(2, ...last.map(work));
      const less = it.sets - n;
      if (ex.primary.some((m) => VOLUME_MUSCLES_SET.has(m) && (inPlanWeek[m] || 0) - less < target(m)[0] - 1)) continue;
      taken.add(d); habits += 1;
      items.push({ kind: 'habit', score: 0.55, title: `${ex.name}: ${n} of ${it.sets} sets`, text: `The last two times you did ${n}. Planning ${n} keeps your targets matched to what you do, and the last sets of a lift add the least.`, action: { type: 'more', exerciseId: it.exerciseId, day: d, by: -less, label: `Plan ${n} sets of ${ex.name}` } });
      break;
    }
  }
  // What your last two workouts from a plan day show you do instead of the plan: the same other exercise
  // in a slot both times (a swap made for the day only), or a lift left out both times. Rotating slots,
  // deloads and days built from two days don't count. A lift is offered for removal only when every
  // muscle it trains directly stays within one set of its minimum without it.
  const twoLast = (d) => past.filter((s) => fromDay(s) === d && s.entries.some((e) => db.plan[d].items.some((it) => it.uid === e.uid))).slice(-2);
  let habitual = 0;
  for (const d of liftDays(db)) {
    if (habitual >= 3 || taken.has(d)) continue;
    const two = twoLast(d);
    if (two.length < 2) continue;
    for (const it of db.plan[d].items) {
      const ex = db.exercises[it.exerciseId];
      if (!ex || ex.category === 'conditioning' || it.autoCore) continue;
      const got = two.map((s) => s.entries.find((e) => e.uid === it.uid));
      const other = got[0]?.exerciseId;
      if (got.every((e) => e && e.exerciseId === other) && other !== it.exerciseId && db.exercises[other] && !(it.variants || []).includes(other) && !db.plan[d].items.some((x) => x.exerciseId === other)) {
        const to = db.exercises[other];
        items.push({ kind: 'usual', score: 0.5, title: `${to.name} in place of ${ex.name}`, text: `Your last two ${label(d)} workouts used ${to.name}. Making it the plan gives it its own targets and counts its sets.`, action: { type: 'swap', exerciseId: it.exerciseId, to: other, day: d, label: `Make ${to.name} the plan` } });
        taken.add(d); habitual += 1;
        break;
      }
      if (got.some(Boolean)) continue;
      const short = ex.primary.filter((m) => VOLUME_MUSCLES_SET.has(m) && (inPlanWeek[m] || 0) - it.sets < target(m)[0] - 1);
      items.push({
        kind: 'usual', score: 0.45, title: `${ex.name} skipped twice`,
        text: short.length ? `Not done in your last two ${label(d)} workouts. Your plan needs it for ${short.map((m) => MUSCLES[m].toLowerCase()).join(' and ')}, so try it earlier in the workout.` : `Not done in your last two ${label(d)} workouts. Your other lifts still cover what it trains, so it can go.`,
        action: short.length ? null : { type: 'drop', exerciseId: it.exerciseId, day: d, label: `Remove it from ${label(d)}` },
      });
      taken.add(d); habitual += 1;
      break;
    }
  }
  items.sort((a, b) => b.score - a.score);
  return { start, end, sessions: sessions.length, lifts, planned, items, bars };
}

// Apply a suggestion to the weekly plan. Returns a short confirmation.
export function applySuggestion(db, a, makeItem) {
  if (a.type === 'more') {
    const it = db.plan[a.day]?.items.find((x) => x.exerciseId === a.exerciseId);
    if (!it) return null;
    it.sets += a.by;
    return `${db.exercises[a.exerciseId].name}: ${it.sets} sets now.`;
  }
  if (a.type === 'trade') {
    const items = db.plan[a.day]?.items || [];
    const up = items.find((x) => x.exerciseId === a.exerciseId);
    const down = items.find((x) => x.exerciseId === a.from && x.sets > 2);
    if (!up || !down) return null;
    up.sets += 1; down.sets -= 1;
    return `${db.exercises[a.exerciseId].name}: ${up.sets} sets, ${db.exercises[a.from].name}: ${down.sets}.`;
  }
  if (a.type === 'add') {
    const plan = db.plan[a.day];
    if (!plan) return null;
    plan.items.push(makeItem(a.day, a.exerciseId, a.sets));
    return `Added ${db.exercises[a.exerciseId].name} to ${a.day[0].toUpperCase()}${a.day.slice(1)}.`;
  }
  if (a.type === 'trim') {
    const it = db.plan[a.day]?.items.find((x) => x.exerciseId === a.exerciseId && x.sets > 2);
    if (!it) return null;
    it.sets -= 1;
    return `${db.exercises[a.exerciseId].name}: ${it.sets} sets now.`;
  }
  if (a.type === 'drop') {
    const plan = db.plan[a.day];
    const it = plan?.items.find((x) => x.exerciseId === a.exerciseId);
    if (!it) return null;
    plan.items = plan.items.filter((x) => x !== it);
    relabelGroups(plan.items);
    return `Removed ${db.exercises[a.exerciseId].name} from ${a.day[0].toUpperCase()}${a.day.slice(1)}.`;
  }
  if (a.type === 'swap') {
    const it = db.plan[a.day]?.items.find((x) => x.exerciseId === a.exerciseId);
    if (!it) return null;
    it.exerciseId = a.to; delete it.variants; delete it.role; delete it.rotate; delete it.autoVar;
    it.manual = true;
    refitRange(db, it, a.exerciseId);
    return `${db.exercises[a.to].name} in place of ${db.exercises[a.exerciseId].name} on ${a.day[0].toUpperCase()}${a.day.slice(1)}.`;
  }
  return null;
}
