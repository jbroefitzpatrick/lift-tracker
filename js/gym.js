// Gym equipment: what a gym has, the weights it can actually set, plate math and warm-up sets.
//
// A gym is one inventory. gym.missing lists the gear keys (from GEAR below) it doesn't have and
// gym.unsure the ones the user hasn't confirmed; anything in neither is there, so gear added to the
// app later shows up as available. Unsure gear counts as there when planning.
// Loads, all in stored pounds: bar weights (barWeight, smithBar, ezBar, trapBar, ssbBar), plates and
// optional platePairs (pairs of each size; none means plenty), dumbbells (dbMin to dbMax by dbStep,
// finer dbFine jumps up to dbFineTo, or an exact dbList), kettlebells (kbList), and per-machine
// stacks (stacks[gearKey] = { first, step, max, adds }). Machines without a stack use machineStep.
import { toDisp, wt, ezBar, ezFixed, FIXED_BAR_STEP, wUnit, LB_GYM, KG_GYM, lbOfKg } from './units.js';

export function activeGym(db) {
  return db.gyms.find((g) => g.id === db.settings.activeGym) || db.gyms[0];
}

// ---------- What a gym has ----------
export const GEAR = {
  bars: { name: 'Bars and plates', items: { barbell: 'Barbell', plates: 'Weight plates', 'ez-bar': 'EZ curl bar', 'trap-bar': 'Trap bar', 'safety-bar': 'Safety squat bar', landmine: 'Landmine' } },
  weights: { name: 'Dumbbells and kettlebells', items: { dumbbells: 'Dumbbells', kettlebell: 'Kettlebells' } },
  benches: { name: 'Racks, benches and stations', items: { rack: 'Squat rack', bench: 'Flat bench', 'incline-bench': 'Adjustable bench', 'preacher-bench': 'Preacher bench', 'pullup-bar': 'Pull-up bar', 'dip-station': 'Dip station', 'back-ext': 'Back extension', ghd: 'Glute-ham developer', box: 'Plyo box', 'dip-belt': 'Dip belt' } },
  legs: { name: 'Leg machines', items: { 'leg-press': 'Leg press', 'hack-squat': 'Hack squat', smith: 'Smith machine', pendulum: 'Pendulum squat', 'belt-squat': 'Belt squat', 'v-squat': 'V-squat', 'leg-ext': 'Leg extension', 'lying-curl': 'Lying leg curl', 'seated-curl': 'Seated leg curl', 'standing-curl': 'Standing leg curl', 'hip-thrust-machine': 'Hip thrust machine', 'glute-kick': 'Glute kickback machine', 'hip-machine': 'Hip adductor and abductor', 'standing-calf': 'Standing calf raise', 'seated-calf': 'Seated calf raise', 'donkey-calf': 'Donkey calf raise', 'back-ext-machine': 'Back extension machine', 'reverse-hyper': 'Reverse hyper' } },
  upper: { name: 'Upper body machines', items: { 'chest-press': 'Chest press', 'pec-deck': 'Pec deck and rear delt fly', 'shoulder-press': 'Shoulder press', 'lat-raise-machine': 'Lateral raise', 'plate-row': 'Plate-loaded row', 'machine-row': 'Chest-supported row', tbar: 'T-bar row', 'plate-pulldown': 'Plate-loaded pulldown', 'pullover-machine': 'Pullover', 'assisted-pullup': 'Assisted pull-up and dip', 'curl-machine': 'Biceps curl', 'tri-machine': 'Triceps extension and dip', 'ab-machine': 'Ab crunch' } },
  cables: { name: 'Cables', items: { 'cable-tower': 'Adjustable cable', 'lat-pulldown': 'Lat pulldown', 'cable-row': 'Seated cable row', rope: 'Rope attachment', 'ankle-strap': 'Ankle strap' } },
  cardio: { name: 'Cardio', items: { treadmill: 'Treadmill', bike: 'Exercise bike', 'air-bike': 'Air bike', rower: 'Rower', 'ski-erg': 'SkiErg', elliptical: 'Elliptical', stairs: 'Stair climber', sled: 'Sled', 'arm-bike': 'Arm bike' } },
  small: { name: 'Small gear', items: { suspension: 'Suspension trainer', bands: 'Resistance bands', 'ab-wheel': 'Ab wheel', 'med-ball': 'Medicine ball', 'stability-ball': 'Stability ball', 'jump-rope': 'Jump rope', 'battle-ropes': 'Battle ropes', 'foam-roller': 'Foam roller' } },
};
export const GEAR_NAMES = Object.fromEntries(Object.values(GEAR).flatMap((g) => Object.entries(g.items)));
const ALL_GEAR = Object.keys(GEAR_NAMES);

// EZ-bar moves load on the gym's EZ bar, not its 45 lb barbell.
export const isEz = (ex) => !!ex && ((ex.needs || []).includes('ez-bar') || /ez|ez-bar/i.test(ex.name || ''));
const isKb = (ex) => /^kb-/.test(ex?.id || '') || /kettlebell/i.test(ex?.name || '');
const isBarbell = (ex) => ex?.type?.startsWith('barbell');
// Machines loaded with plates by hand; every other machine has a pin stack.
export const LOADED = /plate|leverage|iso-|hack|leg press|t-bar|landmine|belt squat|pendulum|v-squat/i;

// Everything an exercise needs: its own gear plus what its type implies.
export function needsOf(ex) {
  if (!ex) return [];
  const out = new Set(ex.needs || []);
  if (isBarbell(ex)) {
    if (/^plate-/.test(ex.id)) out.add('plates');
    else if (isEz(ex)) out.add('ez-bar');
    else if (!out.has('trap-bar') && !out.has('safety-bar')) out.add('barbell');
  } else if (ex.type === 'dumbbell') out.add(isKb(ex) ? 'kettlebell' : 'dumbbells');
  else if (ex.type === 'cable' && !['cable-tower', 'lat-pulldown', 'cable-row'].some((k) => out.has(k))) out.add('cable-tower');
  return [...out];
}

// Does the gym have everything in keys (a string or array of gear keys)? Unsure counts as yes.
export function hasGear(gym, keys) {
  if (!keys?.length) return true;
  const miss = gym?.missing || [];
  return (Array.isArray(keys) ? keys : [keys]).every((k) => !miss.includes(k));
}
// The gear this exercise needs that the user hasn't confirmed yet.
export const unsureFor = (gym, ex) => needsOf(ex).filter((k) => (gym?.unsure || []).includes(k));

// Exercise availability: not marked never, not marked unavailable here, and the gear is there.
export const equipOf = (type) => (type?.startsWith('barbell') ? 'barbell' : type);
export function isAvailable(db, ex, gym = activeGym(db)) {
  if (!ex) return false;
  if (db.exPrefs[ex.id] === 'never') return false;
  if (gym.unavailable.includes(ex.id)) return false;
  return hasGear(gym, needsOf(ex));
}

// ---------- Presets ----------
// A starting point for a new gym. Each lists what it has (the rest is missing) or what it lacks,
// what to mark unsure, and loads that differ from the unit's defaults (in that unit).
export const PRESETS = {
  full: { name: 'Full gym', lacks: [], unsure: [] },
  budget: {
    name: 'Budget chain gym',
    lacks: ['barbell', 'rack', 'trap-bar', 'safety-bar', 'landmine', 'ghd', 'dip-belt', 'reverse-hyper', 'pendulum', 'belt-squat', 'v-squat', 'sled', 'ski-erg', 'battle-ropes'],
    unsure: ['kettlebell', 'plates', 'hack-squat', 'plate-row', 'tbar', 'plate-pulldown', 'hip-thrust-machine'],
    loads: { lb: { dbMax: 75, ezBar: 'fixed' }, kg: { dbMax: 32.5, ezBar: 'fixed' } },
  },
  home: {
    name: 'Home or garage',
    has: ['barbell', 'plates', 'rack', 'bench', 'incline-bench', 'pullup-bar', 'dumbbells', 'bands', 'foam-roller'],
    unsure: ['kettlebell', 'ez-bar', 'landmine', 'dip-station', 'box', 'jump-rope', 'ab-wheel'],
    loads: { lb: { dbMax: 50 }, kg: { dbMax: 24 } },
  },
  hotel: {
    name: 'Hotel or apartment',
    has: ['dumbbells', 'bench', 'incline-bench', 'treadmill', 'bike', 'elliptical'],
    unsure: ['cable-tower', 'lat-pulldown', 'cable-row', 'rope', 'kettlebell', 'stability-ball', 'med-ball', 'foam-roller', 'pullup-bar'],
    loads: { lb: { dbMax: 50 }, kg: { dbMax: 24 } },
  },
  none: { name: 'No equipment', has: [], unsure: [] },
};

// Standard loads for a unit, as stored pounds.
export const unitLoads = (u = wUnit()) => JSON.parse(JSON.stringify(u === 'kg' ? KG_GYM : LB_GYM));

// Set a gym up from a preset: what it has, and the loads that go with it. Name and id are kept.
export function applyPreset(gym, key) {
  const p = PRESETS[key];
  if (!p) return gym;
  const unsure = p.unsure.filter((k) => ALL_GEAR.includes(k));
  const missing = p.has ? ALL_GEAR.filter((k) => !p.has.includes(k) && !unsure.includes(k)) : p.lacks.filter((k) => !unsure.includes(k));
  const u = wUnit();
  const loads = { ...unitLoads(u), ...Object.fromEntries(Object.entries(p.loads?.[u] || {}).map(([k, v]) => [k, typeof v === 'number' && u === 'kg' ? lbOfKg(v) : v])) };
  for (const k of ['platePairs', 'dbList', 'dbFine', 'dbFineTo']) delete gym[k];
  return Object.assign(gym, loads, { preset: key, missing, unsure, stacks: {} });
}
// The gym as it would be from a preset, without changing it (the plan builder previews with this).
export const withPreset = (gym, key) => applyPreset(JSON.parse(JSON.stringify(gym)), key);

// ---------- Loads ----------
// The gym as this exercise sees it: the bar it loads on, or fixed bars with no plates.
export function gymFor(ex, gym) {
  if (!gym || !ex) return gym;
  if (isEz(ex)) return ezFixed(gym) ? { ...gym, barWeight: 0, fixedBar: true } : { ...gym, barWeight: ezBar(gym) };
  const n = ex.needs || [];
  if (n.includes('trap-bar')) return { ...gym, barWeight: gym.trapBar ?? unitLoads().trapBar };
  if (n.includes('safety-bar')) return { ...gym, barWeight: gym.ssbBar ?? unitLoads().ssbBar };
  return gym;
}

const r4 = (x) => Math.round(x * 1e4) / 1e4;
// Every dumbbell weight the gym has, lightest first.
export function dbWeights(gym) {
  if (gym.dbList?.length) return [...gym.dbList].sort((a, b) => a - b);
  const step = gym.dbStep || 5, out = [];
  let w = gym.dbMin || step;
  while (w <= (gym.dbMax || 150) + 1e-6 && out.length < 400) { out.push(r4(w)); w += gym.dbFine && w < (gym.dbFineTo || 0) - 1e-6 ? gym.dbFine : step; }
  return out;
}
// The pin stack an exercise uses, if the gym has described it.
function stackOf(ex, gym) {
  const k = (ex?.needs || []).find((x) => gym.stacks?.[x]);
  return k ? gym.stacks[k] : null;
}
function stackWeights(s) {
  const out = new Set(), step = s.step || 5;
  for (let w = s.first || step, i = 0; w <= (s.max || 400) + 1e-6 && i < 200; w += step, i++) {
    out.add(r4(w));
    for (const a of s.adds || []) out.add(r4(w + a));
    if ((s.adds || []).length > 1) out.add(r4(w + s.adds.reduce((x, y) => x + y, 0)));
  }
  return [...out].sort((a, b) => a - b);
}
// Every weight the gym can set for this exercise, lightest first. Null where plate math decides
// (barbells and plate-loaded machines) or a plain step does (a stack the gym hasn't described).
export function loadOptions(ex, gym) {
  if (!ex || !gym || ex.type === 'bodyweight') return null;
  gym = gymFor(ex, gym);
  if (gym.fixedBar) { const s = FIXED_BAR_STEP(), out = []; for (let w = s; w <= 15 * s + 1e-6; w += s) out.push(r4(w)); return out; }
  if (ex.type === 'dumbbell') return isKb(ex) ? [...(gym.kbList || unitLoads().kbList)].sort((a, b) => a - b) : dbWeights(gym);
  if (ex.type === 'cable' || ex.type === 'machine') { const s = stackOf(ex, gym); return s ? stackWeights(s) : null; }
  return null;
}

// The usual jump for this exercise. Given a weight, the jump up from it.
export function weightStep(ex, gym, from = null) {
  const opts = loadOptions(ex, gym);
  if (opts?.length > 1) {
    if (from != null) { const up = opts.find((o) => o > from + 1e-6); if (up != null) return r4(up - from); }
    const gaps = opts.slice(1).map((o, i) => o - opts[i]).sort((a, b) => a - b);
    return r4(gaps[Math.floor(gaps.length / 2)]);
  }
  if (isBarbell(ex)) return 2 * Math.min(...(gym.plates.length ? gym.plates : [2.5]));
  if (ex?.type === 'dumbbell') return gym.dbStep || 5;
  if (ex?.type === 'bodyweight') return 5;
  return stackOf(ex, gym)?.step || gym.machineStep || 5;
}

// The next weight up (dir 1) or down (dir -1) that the gym can set.
export function stepLoad(ex, gym, from, dir) {
  const opts = loadOptions(ex, gym);
  if (opts?.length) {
    const next = dir > 0 ? opts.find((o) => o > from + 1e-6) : [...opts].reverse().find((o) => o < from - 1e-6);
    return next ?? (dir > 0 ? opts[opts.length - 1] : 0);
  }
  return roundToGym(ex, Math.max(0, from + dir * weightStep(ex, gym)), gym);
}

// Plates per side for a barbell weight (greedy, largest first), within the pairs the gym has.
export function platesFor(weight, gym) {
  const plates = [...gym.plates].sort((a, b) => b - a);
  let side = (weight - gym.barWeight) / 2;
  if (side < 0) return { perSide: [], leftover: side * 2, under: true };
  const out = [];
  for (const p of plates) {
    let n = gym.platePairs?.[p] ?? Infinity;
    while (n > 0 && side >= p - 1e-9) { out.push(p); side -= p; n -= 1; }
  }
  return { perSide: out, leftover: Math.round(side * 2 * 100) / 100 };
}

// Nearest weight this gym can actually load for the exercise.
export function roundToGym(ex, weight, gym) {
  if (weight == null) return weight;
  const opts = loadOptions(ex, gym);
  if (opts?.length) {
    if (weight <= 0) return 0;
    return opts.reduce((a, b) => (Math.abs(b - weight) < Math.abs(a - weight) ? b : a));
  }
  gym = gymFor(ex, gym);
  if (isBarbell(ex)) {
    if (weight <= gym.barWeight) return gym.barWeight;
    const step = weightStep(ex, gym);
    const r = gym.barWeight + Math.round((weight - gym.barWeight) / step) * step;
    const { leftover } = platesFor(r, gym);
    return leftover ? r - leftover : r;
  }
  const step = weightStep(ex, gym);
  return Math.max(0, Math.round(weight / step) * step);
}

export function plateText(weight, gym, ex = null) {
  gym = gymFor(ex, gym);
  if (gym.fixedBar) return `Fixed ${wt(weight)} bar`;
  const { perSide, under } = platesFor(weight, gym);
  if (under) return `Below the ${wt(gym.barWeight)} bar`;
  if (!perSide.length) return 'Empty bar';
  // Group: 45×2 + 10
  const counts = [];
  for (const p of perSide) {
    const last = counts[counts.length - 1];
    if (last && last.p === p) last.n += 1; else counts.push({ p, n: 1 });
  }
  return `${counts.map((c) => (c.n > 1 ? `${toDisp(c.p)}×${c.n}` : `${toDisp(c.p)}`)).join(' + ')} per side`;
}

// Ramp-up sets before the first working set (common practice: ~40/60/80% of working weight).
// Warm-up sets that only ever add plates on the way up.
// Barbell: every warm-up is the bar plus the first few plates of the working set's stack
// (largest plates first), so 365 goes 45 → 135 → 225 → 315 → 365 with nothing taken off.
// Small change plates (2.5s, 5s) only appear on the working set. Targets are roughly 40/60/80%
// of the working weight; a step is used only if it's reasonably close to its target.
// Dumbbells and machines round down to weights the gym has (10 lb on a stack it hasn't described).
export function warmupSets(ex, workWeight, gym) {
  if (!workWeight || ex?.type === 'bodyweight') return [];
  const plan = [[0.4, 5], [0.6, 3], [0.8, 2]];
  const g = gymFor(ex, gym);
  if (isBarbell(ex) && !g.fixedBar) {
    const bar = g.barWeight;
    if (workWeight <= bar) return [];
    const out = [{ weight: bar, reps: 10 }];
    const { perSide } = platesFor(workWeight, g);
    const steps = [];
    let acc = bar;
    for (const p of perSide) { acc += 2 * p; if (acc < workWeight - 0.01 && p >= 10) steps.push(acc); }
    for (const [pct, reps] of plan) {
      const target = workWeight * pct;
      const pick = steps.filter((w) => w > out[out.length - 1].weight)
        .sort((x, y) => Math.abs(x - target) - Math.abs(y - target))[0];
      if (pick && Math.abs(pick - target) <= workWeight * 0.16) out.push({ weight: pick, reps });
    }
    return out;
  }
  const opts = loadOptions(ex, gym);
  const step = ex?.type === 'dumbbell' ? Math.max(5, gym.dbStep || 5) : 10;
  const down = (x) => (opts?.length ? [...opts].reverse().find((o) => o <= x + 1e-6) || 0 : Math.floor(x / step) * step);
  const out = [];
  for (const [pct, reps] of [[0.5, 8], [0.75, 4]]) {
    const w = down(workWeight * pct);
    if (w > 0 && w > (out[out.length - 1]?.weight || 0) && w < workWeight) out.push({ weight: w, reps });
  }
  return out;
}
