// Saved workouts and repeating a past one: turning a logged workout into items that can be started
// again, with today's targets or with the sets logged that day. No screens here (see ui-saved.js).
// A saved workout: { id, name, date?, created, used?, items }. Each item may carry logged: the sets
// done that day ({ weight, reps, type?, time?, dist?, cal? }), which recommended weights ignore.
import { groupNum } from './engine.js';
import { METRIC_FIELDS } from './conditioning.js';

// The app adds its own warm-up and cool-down to a day, so a workout's own aren't carried over.
const EXTRA = /^(warmup|cooldown)-/;

// Sets to plan for an exercise in a past workout. A deload's shorter count isn't the usual one.
function plannedSets(db, s, e) {
  const count = (x) => x.sets.filter((y) => y.type !== 'w').length || x.sets.length;
  const work = count(e) || 3;
  if (!s.isDeload) return work;
  const all = Object.values(db.plan).flatMap((p) => p?.items || []);
  const past = [...db.sessions].reverse().filter((x) => !x.isDeload && x.id !== s.id).flatMap((x) => x.entries).find((x) => x.exerciseId === e.exerciseId && !x.metric === !e.metric);
  const usual = e.planSets || all.find((x) => x.uid === e.uid && x.exerciseId === e.exerciseId)?.sets
    || all.find((x) => x.exerciseId === e.exerciseId)?.sets || (past ? count(past) : 3);
  return Math.max(work, usual);
}

function loggedSets(e) {
  return e.sets.filter((x) => x.type !== 'w' && !x.pain).map((x) => {
    const o = { weight: x.weight ?? null, reps: x.reps ?? null };
    for (const k of ['type', 'time', 'dist', 'cal']) if (x[k] != null) o[k] = x[k];
    return o;
  });
}

// A past workout as items. logged: false leaves out that day's sets (for the weekly plan).
export function sessionToItems(db, s, prefix, { logged = true } = {}) {
  const all = Object.values(db.plan).flatMap((p) => p?.items || []);
  return s.entries.filter((e) => db.exercises[e.exerciseId] && !EXTRA.test(e.uid || '')).map((e, i) => {
    const planned = all.find((x) => x.uid === e.uid);
    const sets = logged ? loggedSets(e) : [];
    return {
      uid: `${prefix}${i + 1}`, exerciseId: e.exerciseId, group: e.group || String(i + 1), sets: plannedSets(db, s, e),
      repMin: e.repMin ?? planned?.repMin ?? 8, repMax: e.repMax ?? planned?.repMax ?? 12,
      restSec: planned?.restSec ?? (db.exercises[e.exerciseId].category === 'compound' ? 120 : 90),
      ...(e.metric ? { metric: e.metric, target: e.target } : {}), manual: true,
      ...(sets.length ? { logged: sets } : {}),
    };
  });
}

export const hasLogged = (w) => w.items.some((i) => i.logged?.length);

// The items to put on a day. mode 'day' uses the logged sets where there are some. An exercise
// without them, or swapped for another, uses its target (exactSets in engine.js checks the id).
export function startItems(db, w, mode, prefix) {
  return w.items.filter((i) => db.exercises[i.exerciseId]).map(({ logged, ...it }, k) => ({
    ...it, uid: `${prefix}${k + 1}`,
    ...(mode === 'day' && logged?.length ? { ...(it.metric ? { target: logged[0][METRIC_FIELDS[it.metric]?.[0][0]] ?? it.target } : {}), sets: logged.length, exact: { id: it.exerciseId, date: w.date, sets: logged.map((x) => ({ ...x })) } } : {}),
  }));
}

// ---------- Editing ----------

export function newItem(db, exId) {
  const compound = db.exercises[exId].category === 'compound';
  return { uid: `sv-${Date.now().toString(36)}`, exerciseId: exId, group: '1', sets: 3, repMin: compound ? 6 : 10, repMax: compound ? 10 : 15, restSec: compound ? 150 : 90, manual: true };
}

// Neighbors sharing a slot number are one superset or circuit.
function blocksOf(items) {
  const out = [];
  let g = null;
  for (const it of items) {
    const k = groupNum(it.group);
    if (out.length && k === g) out[out.length - 1].push(it); else out.push([it]);
    g = k;
  }
  return out;
}
function relabel(blocks) {
  return blocks.filter((b) => b.length).flatMap((b, n) => b.map((it, k) => Object.assign(it, { group: b.length > 1 ? `${n + 1}${String.fromCharCode(97 + k)}` : String(n + 1) })));
}

export function addItem(w, item) { w.items = relabel([...blocksOf(w.items), [item]]); }

export function removeItem(w, i) {
  const it = w.items[i];
  w.items = relabel(blocksOf(w.items).map((b) => b.filter((x) => x !== it)));
}

// One place up (-1) or down (1): within its superset first, then the whole superset moves.
export function moveItem(w, i, by) {
  const it = w.items[i];
  const blocks = blocksOf(w.items);
  const b = blocks.findIndex((x) => x.includes(it));
  const k = blocks[b].indexOf(it);
  const to = k + by;
  if (to >= 0 && to < blocks[b].length) [blocks[b][k], blocks[b][to]] = [blocks[b][to], blocks[b][k]];
  else if (blocks[b + by]) [blocks[b], blocks[b + by]] = [blocks[b + by], blocks[b]];
  w.items = relabel(blocks);
  return w.items.indexOf(it);
}

// The set count, kept in step with that day's sets so both ways to start it match.
export function setCount(it, n) {
  const by = Math.max(1, Math.min(12, n)) - it.sets;
  it.sets += by;
  if (!it.logged?.length) return;
  for (let k = 0; k < by; k++) it.logged.push({ ...it.logged[it.logged.length - 1] });
  if (by < 0) it.logged = it.logged.slice(0, Math.max(1, it.logged.length + by));
}

export function swapItem(db, w, i, exId) {
  const { uid, group, sets } = w.items[i];
  w.items[i] = { ...newItem(db, exId), uid, group, sets };
}
