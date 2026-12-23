// Plan builder: turns a person's profile and goals into a training prescription and a weekly plan.
// Every number traces back to a reference in science.js (ids in `refs`).
import { MUSCLES, BANK } from './bank.js';
import { pairFit } from './engine.js';
import { hasGear } from './gym.js';
import { autoPick, rankOf } from './exercise-rank.js';
import { pickLiftDays, nearCompetition, ACT_KINDS } from './activities.js';
import { sportOf, SEASONS, SPORTS } from './sport.js';

export const GOALS = {
  strength: { label: 'Strength', desc: 'Lift heavier on the big compound lifts.' },
  hypertrophy: { label: 'Muscle growth', desc: 'Build overall muscle size.' },
  physique: { label: 'Physique', desc: 'A balanced look, with extra isolation for delts, arms and calves.' },
  stamina: { label: 'Muscular endurance', desc: 'More reps, shorter rests, better work capacity.' },
  endurance: { label: 'Cardio endurance', desc: 'Aerobic fitness for running, cycling or events.' },
  fatLoss: { label: 'Fat loss', desc: 'Lose fat while keeping muscle.' },
};

export const EXPERIENCE = {
  beginner: { label: 'Beginner', desc: 'Less than a year of steady lifting' },
  intermediate: { label: 'Intermediate', desc: '1–3 years. Progress week to week has slowed' },
  advanced: { label: 'Advanced', desc: '3+ years. Progress takes months' },
};

export const EQUIPMENT = { barbell: 'Barbell', dumbbell: 'Dumbbells', machine: 'Machines', cable: 'Cables', bodyweight: 'Pull-up bar / bodyweight' };
export const LIMITS = { shoulder: 'Shoulders', lowerBack: 'Lower back', knee: 'Knees' };
export const WEIGHT_GOALS = { gain: 'Gain (build)', maintain: 'Maintain', lose: 'Lose (cut)' };

// Per-goal prescription. Reps are [low, high]; rest in seconds; rir = typical reps in reserve;
// weekly = hard sets per muscle per week; cardioMin = minutes of cardio per week.
const GOAL_RX = {
  strength: { main: [3, 6], comp: [5, 8], iso: [8, 12], mainSets: 4, sets: 3, isoSets: 2, restMain: 210, rest: 150, restIso: 90, rir: 2, weekly: [6, 12], cardioMin: 60, superset: 0 },
  hypertrophy: { main: [6, 10], comp: [8, 12], iso: [10, 15], mainSets: 3, sets: 3, isoSets: 3, restMain: 165, rest: 120, restIso: 75, rir: 1, weekly: [10, 20], cardioMin: 90, superset: 0.3 },
  physique: { main: [6, 10], comp: [8, 12], iso: [12, 20], mainSets: 3, sets: 3, isoSets: 3, restMain: 150, rest: 105, restIso: 60, rir: 1, weekly: [12, 20], cardioMin: 120, superset: 0.6 },
  stamina: { main: [10, 15], comp: [12, 20], iso: [15, 25], mainSets: 3, sets: 3, isoSets: 3, restMain: 75, rest: 60, restIso: 40, rir: 2, weekly: [8, 14], cardioMin: 120, superset: 1 },
  endurance: { main: [4, 8], comp: [6, 10], iso: [10, 15], mainSets: 3, sets: 3, isoSets: 2, restMain: 150, rest: 120, restIso: 60, rir: 2.5, weekly: [6, 10], cardioMin: 240, superset: 0.3 },
  fatLoss: { main: [6, 10], comp: [8, 12], iso: [12, 15], mainSets: 3, sets: 3, isoSets: 2, restMain: 120, rest: 90, restIso: 60, rir: 2, weekly: [8, 14], cardioMin: 200, superset: 0.8 },
};

export function latestBodyweight(db) {
  const list = [...(db.bodyweight || [])].sort((a, b) => a.date.localeCompare(b.date));
  return list.length ? list[list.length - 1].weight : null;
}

export function defaultProfile(db) {
  return {
    age: 30, sex: '', heightIn: 70, weightLb: latestBodyweight(db) || 180, bodyFat: '', build: 'average',
    experience: 'intermediate',
    goals: { strength: 2, hypertrophy: 4, physique: 2, stamina: 0, endurance: 1, fatLoss: 0 },
    weightGoal: null, liftDays: null, cardioDays: null, sessionMin: 60,
    equipment: Object.keys(EQUIPMENT), limits: [], split: null,
  };
}

// Body composition class. Body fat % if given (ACE-style cutoffs), else the self-chosen build, else BMI.
export function bodyClass(p) {
  const bmi = p.heightIn && p.weightLb ? (703 * p.weightLb) / (p.heightIn * p.heightIn) : null;
  const bf = parseFloat(p.bodyFat);
  if (Number.isFinite(bf) && bf > 0) {
    const [lean, high] = p.sex === 'female' ? [21, 32] : p.sex === 'male' ? [14, 25] : [17, 28];
    return { cls: bf < lean ? 'lean' : bf > high ? 'higher' : 'average', bmi, source: 'body fat %' };
  }
  if (p.build) return { cls: p.build, bmi, source: 'your build' };
  return { cls: bmi >= 30 ? 'higher' : 'average', bmi, source: 'BMI' };
}

export function goalWeights(p) {
  const raw = { ...p.goals };
  const total = Object.values(raw).reduce((a, b) => a + (+b || 0), 0);
  if (!total) return { hypertrophy: 1, strength: 0, physique: 0, stamina: 0, endurance: 0, fatLoss: 0 };
  return Object.fromEntries(Object.keys(GOALS).map((g) => [g, (+raw[g] || 0) / total]));
}

const r5 = (x) => Math.round(x / 5) * 5;
const r15 = (x) => Math.round(x / 15) * 15;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function suggestedWeightGoal(p) {
  const g = p.goals;
  const { cls } = bodyClass(p);
  if (g.fatLoss >= 3 || (cls === 'higher' && g.fatLoss >= 1)) return 'lose';
  if (g.fatLoss === 0 && cls !== 'higher' && (g.hypertrophy >= 3 || g.physique >= 3)) return 'gain';
  return 'maintain';
}

// ---------- Prescription ----------

export function prescription(p) {
  const w = goalWeights(p);
  const goals = Object.keys(GOAL_RX);
  const blend = (k) => goals.reduce((a, g) => a + w[g] * GOAL_RX[g][k], 0);
  const blendR = (k) => [0, 1].map((i) => goals.reduce((a, g) => a + w[g] * GOAL_RX[g][k][i], 0));
  const why = [];
  const age = +p.age || 30;
  const exp = p.experience || 'intermediate';

  let main = blendR('main');
  let comp = blendR('comp');
  let iso = blendR('iso');
  let rir = blend('rir');
  let volMult = { beginner: 0.7, intermediate: 1, advanced: 1.15 }[exp];
  let repFloor = 1;

  if (exp === 'beginner') {
    repFloor = 6; rir += 1;
    why.push({ k: 'Experience', t: 'Beginner: fewer sets, reps kept at 6+ and 2–3 reps in reserve while technique develops. Progress comes quickly at this stage.', refs: ['acsm2009'] });
  } else if (exp === 'advanced') {
    why.push({ k: 'Experience', t: 'Advanced: more weekly volume and more frequent deloads, since progress needs a bigger stimulus.', refs: ['acsm2009', 'pelland2026'] });
  }
  let deloadEvery = { beginner: 6, intermediate: 5, advanced: 4 }[exp];
  if (age < 18) {
    repFloor = Math.max(repFloor, 6); rir = Math.max(rir, 2);
    why.push({ k: 'Age', t: 'Under 18: train with qualified supervision, focus on technique, and stay at 6+ reps.', refs: ['faigenbaum2009'] });
  } else if (age >= 65) {
    volMult *= 0.8; repFloor = Math.max(repFloor, 6); rir = Math.max(rir, 2); deloadEvery = Math.min(deloadEvery, 4);
    why.push({ k: 'Age', t: '65+: slightly lower volume, 6+ reps, a little more left in reserve, and more frequent recovery weeks. Keep training hard enough to progress.', refs: ['fragala2019'] });
  } else if (age >= 50) {
    volMult *= 0.9; deloadEvery = Math.min(deloadEvery, 4);
    why.push({ k: 'Age', t: '50+: a bit less volume and a deload every 4 weeks to allow for slower recovery.', refs: ['fragala2019'] });
  }

  const sp = sportOf(p);
  if (sp) {
    const season = SEASONS[sp.season] || SEASONS.off;
    volMult *= season.vol;
    if (sp.season === 'post') rir += 1;
    const what = { off: 'Off-season: the most lifting of the year, to build strength and muscle.', pre: 'Pre-season: a little less volume as practice ramps up.', in: 'In season: short, heavy sessions keep strength while practice and competition take most of your energy.', post: 'Post-season: lighter work while you recover.' }[sp.season] || '';
    why.push({ k: 'Season', t: what, refs: ['nsca2016'] });
    if (SPORTS[sp.cat]?.nordic) why.push({ k: 'Hamstrings', t: 'Nordic hamstring curls are in the plan. Programs that include them cut hamstring injuries by about half in running sports.', refs: ['vandyk2019', 'alattar2017'] });
  }

  const fixRange = ([lo, hi], gap) => {
    let a = Math.max(repFloor, Math.round(lo));
    let b = Math.max(Math.round(hi), a + gap);
    return [a, b];
  };
  main = fixRange(main, 2);
  comp = fixRange(comp, 3);
  iso = fixRange(iso, 4);

  const sets = clamp(Math.round(blend('sets') * volMult), 2, 5);
  // Sets per focus lift come from the goals. Experience raises weekly volume, which the accessories
  // carry, not the focus lift's sets: strength gains in a session level off after about 2 sets of a
  // lift (remmert2025), and a lift's last sets cost the most time and fatigue.
  const mainSets = clamp(Math.round(blend('mainSets') * Math.min(1, volMult)), 2, 5);
  const isoSets = clamp(Math.round(blend('isoSets') * volMult), 2, 4);
  const weekly = blendR('weekly').map((x) => Math.round(x * volMult));
  const rirLo = clamp(Math.round(rir - 1), 0, 3);

  let cardioMin = r5(blend('cardioMin') / 10) * 10;
  const g = p.goals;
  if (g.endurance >= 4) cardioMin = Math.max(cardioMin, 240);
  else if (g.endurance >= 3) cardioMin = Math.max(cardioMin, 180);
  if (g.fatLoss >= 4) cardioMin = Math.max(cardioMin, 260);
  else if (g.fatLoss >= 3) cardioMin = Math.max(cardioMin, 200);
  cardioMin = Math.max(60, Math.min(420, cardioMin));

  const bc = bodyClass(p);
  const preferLowImpact = bc.cls === 'higher' || (p.limits || []).includes('knee') || age >= 60;
  let superset = blend('superset');
  if ((+p.sessionMin || 60) <= 45) superset += 0.4;
  if ((+p.liftDays || 3) <= 2) superset += 0.4;
  const weightGoal = p.weightGoal || suggestedWeightGoal(p);
  const rate = weightGoal === 'gain' ? (exp === 'advanced' ? [0.25, 0.35] : [0.25, 0.5]) : weightGoal === 'lose' ? [0.5, 1] : [-0.25, 0.25];

  const rx = {
    weights: w, main, comp, iso, mainSets, sets, isoSets,
    restMain: r15(blend('restMain')), rest: r15(blend('rest')), restIso: r15(blend('restIso')),
    rir: `${rirLo}–${rirLo + 2}`, rirLo, weekly, deloadEvery, cardioMin, easyShare: 0.8,
    pairIso: superset >= 0.4, includePhysique: w.physique >= 0.15 || g.physique >= 3, armsOptional: w.endurance >= 0.35 && w.endurance >= Math.max(...Object.values(w)),
    preferLowImpact, bodyClass: bc, weightGoal, rate, why,
    jumps: !!(sp && SPORTS[sp.cat]?.jumps && sp.season !== 'post'), nordic: !!(sp && SPORTS[sp.cat]?.nordic),
  };

  // Explanations for the core numbers.
  why.unshift(
    { k: 'Reps', t: `Focus lifts ${main[0]}–${main[1]}, other compounds ${comp[0]}–${comp[1]}, isolation ${iso[0]}–${iso[1]}. Heavy, low-rep work builds maximal strength best. Muscle grows across a wide rep range when sets end near failure, so lighter accessories use higher reps.`, refs: ['nsca2016', 'schoenfeld2017load', 'acsm2009'] },
    { k: 'Volume', t: `${weekly[0]}–${weekly[1]} hard sets per muscle each week (a set counts ½ for muscles that only assist). More volume gives more growth, with diminishing returns.`, refs: ['schoenfeld2017vol', 'pelland2026'] },
    { k: 'Frequency', t: 'Each muscle is trained about twice a week where the schedule allows. That grows more muscle than once a week, and more practice helps strength.', refs: ['schoenfeld2016freq', 'grgic2018freq', 'pelland2026'] },
    { k: 'Rest', t: `About ${fmtSec(rx.restMain)} on focus lifts, ${fmtSec(rx.rest)} on other compounds, ${fmtSec(rx.restIso)} on isolation${rx.pairIso ? ' (paired into supersets to save time)' : ''}. Longer rests on big lifts keep performance higher.`, refs: ['schoenfeld2016rest', 'grgic2018rest', 'nsca2016'] },
    { k: 'Effort', t: `End most sets with ${rx.rir} reps in reserve. Going all the way to failure adds little and costs more recovery.`, refs: ['refalo2023'] },
  );
  const focus = goalFocus(rx);
  if ((+p.liftDays || 3) <= 2) why.push({ k: 'Two days', t: 'Two full-body days cover every major muscle with the big lifts, and accessories are paired to fit more in. Arms, calves and delts will sit below the weekly target. A third day closes most of that gap.', refs: ['schoenfeld2016freq', 'pelland2026'] });
  if (focus.strength) why.push({ k: 'Strength', t: 'Bench, squat and overhead press each come up twice a week: heavy on one day, a lighter variation on the other. Strength is specific to the lift, and practicing it more often builds it faster.', refs: ['grgic2018freq', 'nsca2016'] });
  if (focus.endurance) why.push({ k: 'For endurance', t: 'Lifting stays heavy and low in volume, centered on the legs, with a few jumps at the start of leg days. Heavy and explosive strength work improves running and cycling economy. Extra arm work doesn\'t help and adds fatigue.', refs: ['ronnestad2014'] });
  const cardioRefs = ['who2020', 'seiler2010', 'schumann2022'];
  let cardioText = `${cardioMin} min of cardio a week, about 80% easy (conversational) and 20% hard.`;
  if (g.fatLoss >= 3) { cardioText += ' For fat loss, more than 250 min a week gives the clearest results.'; cardioRefs.push('donnelly2009', 'willis2012'); }
  if (g.endurance >= 2) { cardioText += ' Keep 2–3 heavy strength days. They make running and cycling more efficient.'; cardioRefs.push('ronnestad2014'); }
  cardioText += ' Cardio done alongside lifting doesn\'t meaningfully reduce muscle or strength gains, especially in separate sessions. Cycling interferes less than running.';
  cardioRefs.push('lundberg2022');
  why.push({ k: 'Cardio', t: cardioText, refs: cardioRefs });
  if (preferLowImpact) why.push({ k: 'Impact', t: 'Low-impact cardio (bike, rower, incline walk, swim) is favored to go easier on joints.', refs: ['garber2011'] });
  why.push({ k: 'Deloads', t: `A lighter week every ${deloadEvery} weeks (half the sets, same weights). Coaches usually deload every 4–6 weeks. This comes from practice more than from trials.`, refs: ['bell2022'] });
  const rateText = weightGoal === 'gain' ? `gain ${rate[0]}–${rate[1]}% of bodyweight per week` : weightGoal === 'lose' ? `lose ${rate[0]}–${rate[1]}% of bodyweight per week` : 'keep bodyweight within about ±0.25% per week';
  why.push({ k: 'Bodyweight', t: `Aim to ${rateText}.`, refs: weightGoal === 'gain' ? ['iraki2019'] : weightGoal === 'lose' ? ['helms2014'] : [] });
  return rx;
}

export function fmtSec(s) {
  if (s < 120) return `${s} sec`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}:${String(r).padStart(2, '0')} min` : `${m} min`;
}

// ---------- Days per week ----------

export function suggestDays(p, rx) {
  const reasons = [];
  const w = rx.weights;
  const exp = p.experience || 'intermediate';
  let lift = { beginner: 3, intermediate: 4, advanced: 5 }[exp];
  reasons.push(`At the ${EXPERIENCE[exp].label.toLowerCase()} level, ${lift} lifting days a week usually works best.`);
  if (w.endurance >= 0.4) {
    lift = Math.min(lift, w.endurance >= 0.6 ? 2 : 3);
    reasons.push(`Endurance focus: ${lift} strength days leaves room for cardio and still improves economy.`);
  }
  if ((+p.sessionMin || 60) <= 45 && lift < 6 && w.endurance < 0.4) { lift += 1; reasons.push('Short sessions: one extra day keeps weekly volume up.'); }
  if ((+p.sessionMin || 60) >= 90 && lift > 3) { lift -= 1; reasons.push('Long sessions: one fewer day covers the same volume.'); }
  if ((+p.age || 30) >= 65 && lift > 3) { lift = 3; reasons.push('Age 65+: 3 days gives more recovery time.'); }
  lift = clamp(lift, 2, 6);
  const perSession = w.endurance >= 0.3 || w.fatLoss >= 0.25 ? 45 : 35;
  const cardio = clamp(Math.round(rx.cardioMin / perSession), 1, exp === 'beginner' ? 5 : 6);
  reasons.push(`${rx.cardioMin} min of cardio ≈ ${cardio} sessions of ~${perSession} min.`);
  return { lift, cardio, perSession, reasons };
}

// ---------- Splits ----------

export const SPLITS = {
  fb: { label: 'Full body', short: 'FB' },
  ul: { label: 'Upper and lower', short: 'UL' },
  ppl: { label: 'Push, pull, legs', short: 'PPL' },
  ulppl: { label: 'Upper and lower, plus push, pull, legs', short: 'ULPPL' },
};

const LAYOUT = {
  2: { fb: ['fbA', 'fbB'], ul: ['upperA', 'lowerA'] },
  3: { fb: ['fbA', 'fbB', 'fbC'], ul: ['upperA', 'lowerA', 'fbA'], ppl: ['push', 'pull', 'legs'] },
  4: { ul: ['upperA', 'lowerA', 'upperB', 'lowerB'], fb: ['fbA', 'fbB', 'fbC', 'fbA2'] },
  5: { ulppl: ['upperA', 'lowerA', 'push', 'pull', 'legs'], ul: ['upperA', 'lowerA', 'upperB', 'lowerB', 'fbA'] },
  6: { ppl: ['push', 'pull', 'legs', 'push2', 'pull2', 'legs2'], ul: ['upperA', 'lowerA', 'upperB', 'lowerB', 'upperA2', 'lowerA2'] },
};
const RECOMMENDED = { 2: 'fb', 3: 'fb', 4: 'ul', 5: 'ulppl', 6: 'ppl' };
export const WEEK_LAYOUT = {
  2: ['mon', 'thu'], 3: ['mon', 'wed', 'fri'], 4: ['mon', 'tue', 'thu', 'fri'],
  5: ['mon', 'tue', 'wed', 'thu', 'fri'], 6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
};

const SPLIT_DESC = {
  fb: (n) => `Every workout trains the whole body, so each muscle gets ${n}× a week. The usual choice for beginners and 2–3 days a week.`,
  ul: (n) => (n === 2 ? 'One upper and one lower day. Each muscle trains once a week. Workable, but 2× a week grows more muscle.'
    : n === 3 ? 'Upper, lower, then a full-body day. Each muscle trains about twice a week.'
      : n === 5 ? 'Two upper/lower rotations plus a full-body day. Each muscle trains 2–3× a week.'
        : `Alternates upper and lower days. Each muscle trains ${n === 6 ? 3 : 2}× a week with more volume per session.`),
  ppl: (n) => (n === 3 ? 'Each muscle once a week. Fine for maintaining, but twice a week builds more muscle.'
    : 'Push, pull and legs twice through. Each muscle trains 2× a week with plenty of volume. Best for experienced lifters with time.'),
  ulppl: () => 'Upper and lower, then push, pull and legs. Each muscle trains about twice a week in 5 days.',
};

export function splitOptions(liftDays) {
  const opts = LAYOUT[liftDays] || {};
  return Object.keys(opts).map((id) => ({
    id, label: SPLITS[id].label, desc: SPLIT_DESC[id](liftDays), templates: opts[id],
    recommended: RECOMMENDED[liftDays] === id,
    refs: ['schoenfeld2016freq', 'acsm2009'],
  }));
}

// ---------- Exercise slots & day templates ----------

const SLOTS = {
  squat: { patterns: ['squat'], prefer: ['back-squat', 'safety-bar-squat', 'hack-squat', 'front-squat', 'leg-press', 'smith-squat', 'belt-squat', 'goblet-squat'] },
  squat2: { patterns: ['squat'], prefer: ['leg-press', 'hack-squat', 'pendulum-squat', 'belt-squat', 'smith-squat', 'goblet-squat'] },
  hinge: { patterns: ['hinge'], prefer: ['deadlift', 'trap-bar-deadlift', 'sumo-deadlift', 'rdl', 'db-rdl'] },
  rdl: { patterns: ['hinge'], prefer: ['rdl', 'db-rdl', 'good-morning', 'single-leg-rdl', 'cable-pull-through'] },
  lunge: { patterns: ['lunge'], prefer: ['bulgarian-split-squat', 'walking-lunge', 'reverse-lunge', 'step-up'] },
  hipExt: { patterns: ['hip-extension'], prefer: ['hip-thrust', 'machine-hip-thrust', 'smith-hip-thrust', 'db-hip-thrust', 'bb-glute-bridge', 'cable-kickback'] },
  kneeFlex: { patterns: ['knee-flexion'], prefer: ['lying-ham-curl', 'seated-ham-curl', 'nordic-curl', 'ghr'] },
  kneeExt: { patterns: ['knee-extension'], prefer: ['leg-extension'] },
  calf: { patterns: ['calf-raise'], prefer: ['standing-calf', 'seated-calf', 'calf-press', 'smith-calf', 'single-leg-calf'] },
  abd: { patterns: ['hip-abduction'], prefer: ['hip-abductor', 'cable-hip-abduction'] },
  hPush: { patterns: ['horizontal-push'], prefer: ['bench-press', 'db-bench', 'machine-chest-press', 'weighted-pushup', 'pushup'] },
  iPush: { patterns: ['incline-push'], prefer: ['db-incline-bench', 'incline-bench', 'incline-machine-press', 'smith-incline', 'landmine-press'] },
  vPush: { patterns: ['vertical-push'], prefer: ['db-shoulder-press', 'ohp', 'machine-shoulder-press', 'arnold-press'] },
  fly: { patterns: ['chest-fly'], prefer: ['cable-fly', 'machine-fly', 'db-fly', 'low-high-cable-fly', 'db-incline-fly'] },
  hPull: { patterns: ['horizontal-pull'], prefer: ['bb-row', 'chest-supported-db-row', 'cable-row', 'machine-row', 'db-row', 'iso-row', 't-bar-row', 'inverted-row'] },
  hPull2: { patterns: ['horizontal-pull'], prefer: ['cable-row', 'chest-supported-db-row', 'machine-row', 'db-row', 'iso-row', 'inverted-row'] },
  vPull: { patterns: ['vertical-pull'], prefer: ['pullup', 'lat-pulldown', 'neutral-pullup', 'chinup', 'machine-pulldown', 'assisted-pullup'] },
  vPull2: { patterns: ['vertical-pull'], prefer: ['lat-pulldown', 'close-grip-pulldown', 'neutral-pullup', 'single-arm-pulldown', 'machine-pulldown', 'assisted-pullup'] },
  pullover: { patterns: ['pullover'], prefer: ['straight-arm-pulldown', 'db-pullover'] },
  lat: { patterns: ['lateral-raise'], prefer: ['cable-lat-raise', 'db-lat-raise', 'machine-lat-raise'] },
  rear: { patterns: ['rear-delt'], prefer: ['face-pull', 'rear-delt-fly', 'cable-rear-delt-fly', 'db-rear-delt-fly'] },
  curl: { patterns: ['elbow-flexion'], prefer: ['ez-curl', 'db-curl', 'cable-curl', 'bb-curl', 'incline-db-curl', 'preacher-curl'] },
  curl2: { patterns: ['elbow-flexion'], prefer: ['hammer-curl', 'incline-db-curl', 'preacher-curl', 'spider-curl', 'btb-cable-curl'] },
  tri: { patterns: ['elbow-extension'], prefer: ['cable-pushdown', 'skullcrusher', 'overhead-cable-ext', 'db-overhead-ext'] },
  tri2: { patterns: ['elbow-extension'], prefer: ['overhead-cable-ext', 'db-overhead-ext', 'skullcrusher', 'cable-tri-ext', 'db-kickback'] },
  shrug: { patterns: ['shrug'], prefer: ['db-shrug', 'bb-shrug'] },
  // Strength focus: each main lift practiced twice a week (a second, lighter variation on the other day).
  vPushS: { patterns: ['vertical-push'], prefer: ['ohp', 'db-shoulder-press', 'machine-shoulder-press'] },
  hPushS: { patterns: ['horizontal-push'], prefer: ['close-grip-bench', 'bench-press', 'db-bench', 'machine-chest-press'] },
  squatS: { patterns: ['squat'], prefer: ['front-squat', 'safety-bar-squat', 'back-squat', 'hack-squat', 'leg-press'] },
  // Endurance focus: a few low-volume jumps, done fresh at the start of a leg day.
  plyo: { patterns: ['plyo'], prefer: ['box-jump', 'squat-jump', 'broad-jump', 'lateral-bound', 'pogo-hop'] },
  nordic: { patterns: ['knee-flexion'], prefer: ['nordic-curl', 'ghr', 'lying-ham-curl', 'seated-ham-curl'] },
  abs: { patterns: ['core-flexion', 'hip-flexion', 'anti-extension'], prefer: ['cable-crunch', 'hanging-leg-raise', 'ab-wheel', 'ab-crunch-machine', 'decline-situp', 'leg-raise'] },
  core2: { patterns: ['anti-rotation', 'hip-flexion', 'rotation'], prefer: ['pallof-press', 'hanging-leg-raise', 'cable-woodchop', 'vertical-leg-raise'] },
};

// [slot, role, priority]: role main | comp | iso. Priority 1 = keep, 2 = normal, 3 = first to drop, 'p' = physique only.
const TEMPLATES = {
  fbA: { name: 'Full body A', legs: true, slots: [['squat', 'main', 1], ['hPush', 'comp', 1], ['hPull', 'comp', 1], ['rdl', 'comp', 2], ['lat', 'iso', 2], ['curl', 'iso', 3], ['tri', 'iso', 3], ['abs', 'iso', 3], ['calf', 'iso', 'p']] },
  fbB: { name: 'Full body B', legs: true, slots: [['hinge', 'main', 1], ['vPush', 'comp', 1], ['vPull', 'comp', 1], ['lunge', 'comp', 2], ['rear', 'iso', 2], ['fly', 'iso', 3], ['tri2', 'iso', 3], ['curl2', 'iso', 3], ['lat', 'iso', 'p']] },
  fbC: { name: 'Full body C', legs: true, slots: [['squat2', 'main', 1], ['iPush', 'comp', 1], ['hPull2', 'comp', 1], ['kneeFlex', 'iso', 2], ['lat', 'iso', 2], ['curl', 'iso', 3], ['tri', 'iso', 3], ['calf', 'iso', 3]] },
  upperA: { name: 'Upper A', slots: [['hPush', 'main', 1], ['hPull', 'comp', 1], ['vPush', 'comp', 2], ['vPull2', 'comp', 1], ['lat', 'iso', 2], ['curl', 'iso', 2], ['tri', 'iso', 2], ['rear', 'iso', 'p']] },
  upperB: { name: 'Upper B', slots: [['iPush', 'main', 1], ['vPull', 'comp', 1], ['hPull2', 'comp', 1], ['fly', 'iso', 2], ['lat', 'iso', 2], ['rear', 'iso', 2], ['curl2', 'iso', 2], ['tri2', 'iso', 2]] },
  lowerA: { name: 'Lower A', legs: true, slots: [['squat', 'main', 1], ['rdl', 'comp', 1], ['kneeExt', 'iso', 2], ['kneeFlex', 'iso', 2], ['calf', 'iso', 2], ['abs', 'iso', 3], ['abd', 'iso', 'p']] },
  lowerB: { name: 'Lower B', legs: true, slots: [['hinge', 'main', 1], ['squat2', 'comp', 1], ['hipExt', 'comp', 2], ['lunge', 'comp', 3], ['kneeFlex', 'iso', 2], ['calf', 'iso', 2], ['core2', 'iso', 3]] },
  push: { name: 'Push', slots: [['hPush', 'main', 1], ['vPush', 'comp', 1], ['iPush', 'comp', 2], ['fly', 'iso', 2], ['lat', 'iso', 1], ['tri', 'iso', 2], ['tri2', 'iso', 3]] },
  pull: { name: 'Pull', slots: [['vPull', 'main', 1], ['hPull', 'comp', 1], ['vPull2', 'comp', 3], ['pullover', 'iso', 3], ['rear', 'iso', 2], ['curl', 'iso', 2], ['curl2', 'iso', 3], ['shrug', 'iso', 'p'], ['abs', 'iso', 3]] },
  legs: { name: 'Legs', legs: true, slots: [['squat', 'main', 1], ['rdl', 'comp', 1], ['squat2', 'comp', 2], ['kneeFlex', 'iso', 2], ['kneeExt', 'iso', 2], ['calf', 'iso', 2], ['hipExt', 'comp', 3], ['core2', 'iso', 3]] },
  // Build my own week: days with a narrower focus.
  glutes: { name: 'Glutes and hamstrings', legs: true, slots: [['hipExt', 'main', 1], ['rdl', 'comp', 1], ['lunge', 'comp', 2], ['kneeFlex', 'iso', 1], ['abd', 'iso', 2], ['calf', 'iso', 3]] },
  arms: { name: 'Arms and shoulders', slots: [['vPush', 'main', 1], ['lat', 'iso', 1], ['curl', 'iso', 1], ['tri', 'iso', 1], ['rear', 'iso', 2], ['curl2', 'iso', 2], ['tri2', 'iso', 2]] },
};
const VARIANT_NAMES = { fbA2: 'Full body D', upperA2: 'Upper C', lowerA2: 'Lower C', push2: 'Push B', pull2: 'Pull B', legs2: 'Legs B', glutes2: 'Glutes and hamstrings B', arms2: 'Arms and shoulders B' };

// Build my own week: each day's focus, and the templates it rotates through.
export const DAY_FOCUS = {
  full: { name: 'Full body', keys: ['fbA', 'fbB', 'fbC', 'fbA2'] },
  upper: { name: 'Upper', keys: ['upperA', 'upperB', 'upperA2'] },
  lower: { name: 'Lower', keys: ['lowerA', 'lowerB', 'lowerA2'] },
  push: { name: 'Push', keys: ['push', 'push2'] },
  pull: { name: 'Pull', keys: ['pull', 'pull2'] },
  legs: { name: 'Legs', keys: ['legs', 'legs2'] },
  glutes: { name: 'Glutes', keys: ['glutes', 'glutes2'] },
  arms: { name: 'Arms', keys: ['arms', 'arms2'] },
};
export const focusOfKey = (key) => Object.keys(DAY_FOCUS).find((f) => DAY_FOCUS[f].keys.includes(key)) || 'full';
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

// The lifting weekdays: the lifter's picks if they match the count, else the best days around
// their regular activities, else the usual layout.
export function liftWeekdays(p, liftDays = p.liftDays) {
  const chosen = (p.liftDayKeys || []).filter((d) => WEEK.includes(d)).sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b));
  if (chosen.length === liftDays) return chosen;
  return pickLiftDays(liftDays, p.regulars || [], WEEK_LAYOUT[liftDays] || []).slice().sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b));
}

// The week as [{ day, key }]: from the lifter's own week, or the split laid on the lifting days.
export function weekTemplates(p, liftDays = p.liftDays, splitId = p.split) {
  if (p.customWeek && Object.keys(p.customWeek).length) {
    const used = {};
    return WEEK.filter((d) => DAY_FOCUS[p.customWeek[d]]).map((day) => {
      const f = DAY_FOCUS[p.customWeek[day]];
      const n = used[p.customWeek[day]] = (used[p.customWeek[day]] || 0) + 1;
      return { day, key: f.keys[(n - 1) % f.keys.length] };
    });
  }
  const base = LAYOUT[liftDays]?.[splitId] || [];
  const custom = p.dayOrder || [];
  const templates = custom.length === base.length && [...custom].sort().join() === [...base].sort().join() ? custom : base;
  const days = liftWeekdays(p, liftDays);
  return templates.map((key, i) => ({ day: days[i], key })).filter((x) => x.day);
}

// Exercises that commonly aggravate each area; skipped when that limitation is selected.
const JOINT_STRESS = {
  shoulder: ['ohp', 'dip', 'hspu', 'upright-row', 'bench-press', 'incline-bench', 'decline-bench', 'close-grip-bench', 'skullcrusher', 'arnold-press', 'machine-dip', 'db-fly', 'db-pullover'],
  lowerBack: ['deadlift', 'sumo-deadlift', 'good-morning', 'bb-row', 'pendlay-row', 't-bar-row', 'meadows-row', 'back-squat', 'front-squat', 'rdl', 'bb-shrug'],
  knee: ['back-squat', 'front-squat', 'safety-bar-squat', 'walking-lunge', 'bulgarian-split-squat', 'reverse-lunge', 'step-up', 'leg-extension', 'pendulum-squat', 'jump-rope'],
};

// Exercises that need a strength or skill base; ranked last for beginners and people 65+.
const DEMANDING = ['nordic-curl', 'ghr', 'hspu', 'pullup', 'chinup', 'neutral-pullup', 'pendlay-row', 'good-morning', 'sumo-deadlift', 'ab-wheel', 'copenhagen-plank', 'dip', 'hanging-leg-raise', 'front-squat'];

const equipOf = (type) => (type?.startsWith('barbell') ? 'barbell' : type);
// Day templates come in pairs (upperA, upperA2): the 2 picks the second variation.
const baseKey = (key) => key.replace(/2$/, '');
const activeGymOf = (db) => db.gyms?.find((g) => g.id === db.settings?.activeGym);

// A test for exercises this lifter can do: their equipment, the gym's gear, and nothing their
// limits (sore shoulders, knees, lower back) rule out.
function canDo(db, p) {
  const equip = p.equipment?.length ? p.equipment : Object.keys(EQUIPMENT);
  const gym = activeGymOf(db);
  const blocked = new Set((p.limits || []).flatMap((l) => JOINT_STRESS[l] || []));
  return (e) => equip.includes(equipOf(e.type)) && hasGear(gym, e.needs) && !blocked.has(e.id);
}

function pickExercise(db, p, slotKey, variant, usedToday, role) {
  const slot = SLOTS[slotKey];
  const ok = canDo(db, p);
  const prefs = db.exPrefs || {};
  const blocked = new Set([...(activeGymOf(db)?.unavailable || []), ...Object.keys(prefs).filter((k) => prefs[k] === 'never')]);
  const easier = p.experience === 'beginner' || (+p.age || 30) >= 65;
  // A hard isolation move is not worth it for a beginner or older lifter; an easier one takes the slot.
  const cands = Object.values(db.exercises).filter((e) => slot.patterns.includes(e.pattern)
    && ok(e) && !blocked.has(e.id) && !usedToday.has(e.id) && autoPick(db, e) && !(easier && role === 'iso' && DEMANDING.includes(e.id)));
  if (!cands.length) return null;
  const rank = (e) => { const i = slot.prefer.indexOf(e.id); return (i < 0 ? 100 + rankOf(db, e) * 15 : i) + (easier && DEMANDING.includes(e.id) ? 50 : 0) - (prefs[e.id] === 'prefer' ? 30 : 0) + (prefs[e.id] === 'avoid' ? 60 : 0); };
  cands.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return cands[Math.min(variant, cands.length - 1)];
}

export function roleRx(rx, role) {
  if (role === 'plyo') return { sets: 3, repMin: 5, repMax: 5, restSec: 75 };
  if (role === 'main') return { sets: rx.mainSets, repMin: rx.main[0], repMax: rx.main[1], restSec: rx.restMain };
  if (role === 'comp') return { sets: rx.sets, repMin: rx.comp[0], repMax: rx.comp[1], restSec: rx.rest };
  return { sets: rx.isoSets, repMin: rx.iso[0], repMax: rx.iso[1], restSec: rx.restIso };
}

// ---------- Volume ----------

export const VOLUME_MUSCLES = ['chest', 'lats', 'upper-back', 'side-delts', 'rear-delts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
// Also tracked week to week (weekly sets and the review), with lower floors because the big lifts
// already train them: front delts (every press), traps (deadlifts, rows), obliques (most standing
// lifts), forearms (every grip), lower back (hinges, squats), adductors and abductors (squats, lunges).
export const TRACKED_MUSCLES = [...VOLUME_MUSCLES, 'front-delts', 'traps', 'obliques', 'forearms', 'lower-back', 'adductors', 'abductors'];

// Weekly hard sets per muscle, counting secondary muscles as half a set.
export function weeklySets(db, plan) {
  const out = {};
  for (const day of Object.values(plan)) {
    for (const it of day.items) {
      const ex = db.exercises[it.exerciseId];
      if (!ex || ex.category === 'conditioning') continue; // jumps, carries and drills aren't hard sets
      for (const m of ex.primary) out[m] = (out[m] || 0) + it.sets;
      for (const m of ex.secondary) out[m] = (out[m] || 0) + it.sets * 0.5;
    }
  }
  return out;
}

export function volumeTarget(rx, m) {
  const [lo, hi] = rx.weekly;
  const SHARE = { 'front-delts': 0.4, traps: 0.5, obliques: 0.4, forearms: 0.4, 'lower-back': 0.3, adductors: 0.3, abductors: 0.3 };
  if (SHARE[m]) return [Math.max(2, Math.round(lo * SHARE[m])), m === 'lower-back' ? Math.round(hi * 0.75) : hi];
  if (rx.armsOptional && ['biceps', 'triceps', 'chest'].includes(m)) return [Math.round(lo * 0.5), hi];
  if (m === 'abs' || m === 'calves' || m === 'rear-delts') return [Math.round(lo * 0.6), hi];
  if (rx.includePhysique && ['side-delts', 'biceps', 'triceps', 'calves', 'rear-delts'].includes(m)) return [Math.round(lo * 1.1), Math.round(hi * 1.1)];
  return [lo, hi];
}

const FILL_SLOT = {
  'side-delts': 'lat', 'rear-delts': 'rear', biceps: 'curl2', triceps: 'tri2', calves: 'calf', abs: 'abs',
  chest: 'fly', hamstrings: 'kneeFlex', quads: 'kneeExt', lats: 'pullover', 'upper-back': 'hPull2', glutes: 'hipExt',
};
const UPPER = ['chest', 'lats', 'upper-back', 'side-delts', 'rear-delts', 'biceps', 'triceps', 'front-delts'];

// Sets of core work core.js adds once the plan is built: one 3-set exercise per lifting day when
// core goes at the end of lifts (warm-up activation and finishers aren't hard sets).
export const coreSets = (p, liftDays) => ((p.corePlacement || 'end') === 'end' ? 3 * liftDays : 0);

// Whether a day still fits the lifter's time with one change made.
// (Timed in the day's final order, so accessories pair into supersets as they will in the plan.)
const ROLE_ORDER = { plyo: 0, main: 1, comp: 2, iso: 3 };
const inDayOrder = (items) => items.map((it, i) => ({ it, i })).sort((a, b) => ((a.it.focus2 ? 1.5 : ROLE_ORDER[a.it.role]) - (b.it.focus2 ? 1.5 : ROLE_ORDER[b.it.role])) || a.i - b.i).map((x) => x.it);
const fitsTime = (rx, minutes, items) => estimateMinutes(groupDay(inDayOrder(items), rx)) <= minutes + 3;

// Add one isolation exercise for muscle m to the lightest day that already trains that region and
// has time for it, or else to any day with time (lateral raises after legs). With no time anywhere, it takes the place of a nice-to-have accessory (shrugs,
// a second curl) whose muscles already reach their weekly minimum without it.
function addFiller(db, p, plan, rx, m, minutes, ws = {}) {
  const slotKey = FILL_SLOT[m];
  if (!slotKey) return false;
  const upper = UPPER.includes(m);
  const region = (exId) => db.exercises[exId].primary.some((x) => (m === 'abs' ? true : UPPER.includes(x) === upper));
  const days = Object.values(plan).filter((d) => d.items.some((it) => region(it.exerciseId)))
    .sort((a, b) => a.items.length - b.items.length);
  for (const d of days) {
    if (d.items.some((it) => SLOTS[slotKey].patterns.includes(db.exercises[it.exerciseId].pattern))) continue;
    const used = new Set(d.items.map((it) => it.exerciseId));
    const ex = pickExercise(db, p, slotKey, 0, used, 'iso');
    if (!ex) continue;
    const item = { slotKey, role: 'iso', prio: 2, exerciseId: ex.id, ...roleRx(rx, 'iso'), sets: 2 };
    if (fitsTime(rx, minutes, [...d.items, item])) { d.items.push(item); return true; }
  }
  const est = (d) => estimateMinutes(groupDay(inDayOrder(d.items), rx));
  for (const d of Object.values(plan).filter((x) => x.items.length && !days.includes(x)).sort((a, b) => est(a) - est(b))) {
    if (d.items.some((it) => SLOTS[slotKey].patterns.includes(db.exercises[it.exerciseId].pattern))) continue;
    const ex = pickExercise(db, p, slotKey, 0, new Set(d.items.map((it) => it.exerciseId)), 'iso');
    const item = ex && { slotKey, role: 'iso', prio: 2, exerciseId: ex.id, ...roleRx(rx, 'iso'), sets: 2 };
    if (item && fitsTime(rx, minutes, [...d.items, item])) { d.items.push(item); return true; }
  }
  for (const d of days) {
    if (d.items.some((it) => SLOTS[slotKey].patterns.includes(db.exercises[it.exerciseId].pattern))) continue;
    const spare = d.items.find((x) => x.role === 'iso' && x.prio !== 1 && !x.focus2 && db.exercises[x.exerciseId].primary.every((mm) => mm !== m && (!VOLUME_MUSCLES.includes(mm) || (ws[mm] || 0) - x.sets >= volumeTarget(rx, mm)[0])));
    if (!spare) continue;
    const ex = pickExercise(db, p, slotKey, 0, new Set(d.items.map((it) => it.exerciseId)), 'iso');
    if (!ex) continue;
    const item = { slotKey, role: 'iso', prio: 2, exerciseId: ex.id, ...roleRx(rx, 'iso'), sets: Math.max(2, spare.sets) };
    const swapped = d.items.map((x) => (x === spare ? item : x));
    if (!fitsTime(rx, minutes, swapped)) continue;
    d.items = swapped;
    return true;
  }
  return false;
}

// Brings every muscle into its weekly range: more sets or an extra accessory where a day has time,
// fewer sets where a muscle is well over. extraAbs: core sets core.js adds later.
function balanceVolume(db, plan, rx, p, extraAbs = 0) {
  let items = Object.values(plan).flatMap((d) => d.items);
  const dayOf = (it) => Object.values(plan).find((d) => d.items.includes(it));
  const minutes = +p.sessionMin || 60;
  const roomFor = (it) => { const d = dayOf(it); return !d || fitsTime(rx, minutes, d.items.map((x) => (x === it ? { ...x, sets: x.sets + 1 } : x))); };
  const filled = new Set();
  const cap = { main: 5, comp: 4, iso: 4 };
  for (let i = 0; i < 60; i++) {
    const ws = weeklySets(db, plan);
    ws.abs = (ws.abs || 0) + extraAbs;
    let changed = false;
    // Raise the most under-trained muscle that has an exercise to add a set to.
    const under = VOLUME_MUSCLES.map((m) => ({ m, gap: volumeTarget(rx, m)[0] - (ws[m] || 0) }))
      .filter((x) => x.gap >= 1).sort((a, b) => b.gap - a.gap);
    for (const { m, gap } of under) {
      const it = items.filter((x) => x.role !== 'main' && x.sets < cap[x.role] && db.exercises[x.exerciseId].primary.includes(m) && roomFor(x))
        .sort((a, b) => a.sets - b.sets)[0];
      if (it) { it.sets += 1; changed = true; break; }
      if (gap > 1 && !filled.has(m) && addFiller(db, p, plan, rx, m, minutes, ws)) {
        filled.add(m);
        items = Object.values(plan).flatMap((d) => d.items);
        changed = true;
        break;
      }
    }
    if (changed) continue;
    if (trimGlutes(db, plan, rx)) { items = Object.values(plan).flatMap((d) => d.items); continue; }
    // Trim the most over-trained muscle.
    const over = VOLUME_MUSCLES.map((m) => ({ m, extra: (ws[m] || 0) - volumeTarget(rx, m)[1] * 1.2 }))
      .filter((x) => x.extra > 0).sort((a, b) => b.extra - a.extra);
    for (const { m } of over) {
      const it = items.filter((x) => x.role !== 'main' && x.role !== 'plyo' && x.sets > 2 && db.exercises[x.exerciseId].primary.includes(m))
        .sort((a, b) => (a.role === 'iso' ? -1 : 1) - (b.role === 'iso' ? -1 : 1) || b.sets - a.sets)[0];
      if (it) { it.sets -= 1; changed = true; break; }
      // Still over by 3+ sets: drop the lowest-priority extra exercise for it, if nothing it trains
      // falls below its own minimum. A day's core lifts (priority 1, like the leg day's hinge) stay.
      if ((ws[m] || 0) - volumeTarget(rx, m)[1] < 3) continue;
      for (const d of Object.values(plan)) {
        const drop = d.items.filter((y) => y.role !== 'main' && y.role !== 'plyo' && !y.focus2 && y.prio !== 1 && (y.prio === 3 || y.prio === 'p' || y.role === 'iso' || (y.role === 'comp' && (ws[m] || 0) - volumeTarget(rx, m)[1] >= 5)) && db.exercises[y.exerciseId].primary.includes(m))
          .sort((a, b) => (b.prio === 3) - (a.prio === 3))[0];
        if (!drop) continue;
        const after = weeklySets(db, { x: { items: Object.values(plan).flatMap((dd) => dd.items).filter((y) => y !== drop) } });
        if (db.exercises[drop.exerciseId].primary.concat(db.exercises[drop.exerciseId].secondary).some((mm) => VOLUME_MUSCLES.includes(mm) && (after[mm] || 0) < volumeTarget(rx, mm)[0])) continue;
        d.items = d.items.filter((y) => y !== drop);
        items = Object.values(plan).flatMap((dd) => dd.items);
        changed = true;
        break;
      }
      if (changed) break;
    }
    if (!changed) break;
  }
  balanceSides(db, plan, rx, minutes);
}

// Glutes: squats, lunges and hinges already grow them about as well as hip thrusts (plotkin2023), so
// direct glute work (hip thrusts, bridges, kickbacks) gives way, one set at a time, once glutes are over
// their weekly range or 3+ sets ahead of both quads and hamstrings. A picked lift or a day's core lift
// stays, and glutes never go below their minimum. Returns whether it changed anything.
function trimGlutes(db, plan, rx) {
  const ws = weeklySets(db, plan);
  const [lo, hi] = volumeTarget(rx, 'glutes');
  const g = ws.glutes || 0;
  const cap = Math.min(hi, Math.max(lo, ws.quads || 0, ws.hamstrings || 0) + 3);
  if (g <= cap) return false;
  const day = Object.values(plan).map((d) => ({ d, it: d.items.filter((x) => x.role !== 'main' && !x.focus2 && x.prio !== 1 && db.exercises[x.exerciseId].pattern === 'hip-extension').sort((a, b) => b.sets - a.sets)[0] }))
    .filter((x) => x.it).sort((a, b) => b.it.sets - a.it.sets)[0];
  if (!day) return false;
  if (day.it.sets > 2) { if (g - 1 < lo) return false; day.it.sets -= 1; return true; }
  if (g - day.it.sets < Math.max(lo, cap - 2)) return false;
  day.d.items = day.d.items.filter((y) => y !== day.it);
  return true;
}

// Opposing sides within 1.5:1 a week: presses against rows and pulldowns (kolber2010), quads against
// hamstrings (croisier2008). The short side gets a set where its day has time and its muscles aren't
// already over; otherwise the long side gives up an extra set, if its muscles stay at their minimum.
const PRESSES = ['horizontal-push', 'incline-push', 'dip', 'vertical-push'];
const PULLS = ['horizontal-pull', 'vertical-pull'];
function balanceSides(db, plan, rx, minutes) {
  const items = Object.values(plan).flatMap((d) => d.items);
  const dayOf = (it) => Object.values(plan).find((d) => d.items.includes(it));
  const roomFor = (it) => fitsTime(rx, minutes, dayOf(it).items.map((x) => (x === it ? { ...x, sets: x.sets + 1 } : x)));
  const cap = { comp: 4, iso: 4 };
  const exOf = (it) => db.exercises[it.exerciseId];
  const byPattern = (ps) => ({ has: (it) => ps.includes(exOf(it).pattern), amount: () => items.filter((it) => ps.includes(exOf(it).pattern)).reduce((a, it) => a + it.sets, 0) });
  const byMuscle = (m) => ({ has: (it) => exOf(it).primary.includes(m), amount: () => weeklySets(db, plan)[m] || 0 });
  const pairs = [[byPattern(PRESSES), byPattern(PULLS)], [byMuscle('quads'), byMuscle('hamstrings')]];
  const within = (ws, it, d) => exOf(it).primary.every((m) => !VOLUME_MUSCLES.includes(m) || ((ws[m] || 0) + d >= volumeTarget(rx, m)[0] && (ws[m] || 0) + d <= volumeTarget(rx, m)[1] * 1.2));
  for (const [a, b] of pairs) {
    for (let i = 0; i < 20; i++) {
      const x = a.amount();
      const y = b.amount();
      if (!x || !y || (x <= y * 1.5 && y <= x * 1.5)) break;
      const [long, short] = x > y ? [a, b] : [b, a];
      const ws = weeklySets(db, plan);
      const up = items.filter((it) => short.has(it) && it.role !== 'main' && it.role !== 'plyo' && it.sets < cap[it.role] && within(ws, it, 1) && roomFor(it))
        .sort((p, q) => p.sets - q.sets)[0];
      if (up) { up.sets += 1; continue; }
      const down = items.filter((it) => long.has(it) && it.role !== 'main' && it.role !== 'plyo' && !it.focus2 && it.sets > 2 && within(ws, it, -1))
        .sort((p, q) => (p.role === 'iso' ? -1 : 1) - (q.role === 'iso' ? -1 : 1) || q.sets - p.sets)[0];
      if (down) { down.sets -= 1; continue; }
      break;
    }
  }
}

// Strength goals and short sessions: at most two exercises for one main muscle in a day. A third
// moves its sets to the other two (the focus lift first, one set, for strength), so the week's volume
// stays and the time goes to practicing the main lift (acsm2009, pelland2026).
function twoPerMuscle(db, day, rx, strength) {
  // Jumps and other conditioning moves don't count: they aren't hard sets for the muscle.
  const main = (it) => (db.exercises[it.exerciseId]?.category === 'conditioning' ? null : db.exercises[it.exerciseId]?.primary[0]);
  for (let guard = 0; guard < 6; guard++) {
    const counts = {};
    for (const it of day.items) counts[main(it)] = (counts[main(it)] || 0) + 1;
    const m = Object.keys(counts).find((k) => k !== 'null' && counts[k] > 2);
    if (!m) return;
    const same = day.items.filter((it) => main(it) === m);
    const drop = [...same].reverse().find((it) => it.role !== 'main' && !it.focus2 && it.role !== 'plyo');
    if (!drop) return;
    day.items.splice(day.items.indexOf(drop), 1);
    let left = drop.sets;
    const keep = same.filter((it) => it !== drop);
    const lead = keep.find((it) => it.role === 'main');
    if (strength && lead && lead.sets < (rx.mainSets || 3) + 1) { lead.sets += 1; left -= 1; }
    for (const it of keep.filter((x) => x.role !== 'main')) { const add = Math.min(left, Math.max(0, 5 - it.sets)); it.sets += add; left -= add; }
  }
}

// ---------- Supersets & session length ----------

// Accessories pair up so the day's pairs are the best they can be together: opposing muscles first,
// then unrelated ones, never two for the same muscle (pairFit). Compounds stay on their own.
function bestPairs(items, rx) {
  const pool = items.map((it, i) => i).filter((i) => rx.pairIso && items[i].role === 'iso' && BANK[items[i].exerciseId]?.category !== 'compound');
  const fit = (i, j) => pairFit(BANK[items[i].exerciseId], BANK[items[j].exerciseId]);
  const memo = new Map();
  // Best total for the accessories left (a bitmask over pool), and the pairs that make it.
  const solve = (mask) => {
    if (!mask) return { score: 0, pairs: [] };
    if (memo.has(mask)) return memo.get(mask);
    const a = Math.clz32(0) - 1 - Math.clz32(mask & -mask); // lowest set bit
    let best = solve(mask & ~(1 << a)); // a stays on its own
    for (let k = a + 1; k < pool.length; k++) {
      if (!(mask & (1 << k))) continue;
      const s = fit(pool[a], pool[k]);
      if (!s) continue;
      const rest = solve(mask & ~(1 << a) & ~(1 << k));
      if (rest.score + s > best.score) best = { score: rest.score + s, pairs: [[pool[a], pool[k]], ...rest.pairs] };
    }
    memo.set(mask, best);
    return best;
  };
  const partner = new Map();
  if (pool.length > 1 && pool.length <= 16) for (const [x, y] of solve((1 << pool.length) - 1).pairs) { partner.set(x, y); partner.set(y, x); }
  return partner;
}

function groupDay(items, rx) {
  let n = 0;
  const out = [];
  const used = new Set();
  const partner = bestPairs(items, rx);
  for (let i = 0; i < items.length; i++) {
    if (used.has(i)) continue;
    const it = items[i];
    const best = partner.get(i) ?? -1;
    if (best >= 0) {
      const next = items[best];
      used.add(best);
      n += 1;
      out.push({ ...it, group: `${n}a`, restSec: 0 }, { ...next, group: `${n}b`, restSec: Math.max(it.restSec, next.restSec) });
    } else {
      n += 1;
      out.push({ ...it, group: String(n) });
    }
  }
  return out;
}

const WORK_MIN = 0.75; // ~45 s per set including setup
const WARMUP_MIN = 8;
export const WARMUP_ALLOWANCE = WARMUP_MIN;

export function estimateMinutes(items) {
  let total = WARMUP_MIN;
  const groups = {};
  for (const it of items) (groups[String(it.group).match(/^\d+/)?.[0] ?? it.group] ||= []).push(it);
  for (const g of Object.values(groups)) {
    const rounds = Math.max(...g.map((x) => x.sets));
    const rest = Math.max(...g.map((x) => x.restSec || 0));
    const work = (x) => (x.metric === 'time' && x.target ? x.target / 60 : x.metric === 'distance' && x.paceSec ? x.paceSec / 60 : WORK_MIN);
    total += g.reduce((a, x) => a + x.sets * work(x), 0) + (rounds - 1) * (rest / 60) + 1;
  }
  return Math.round(total);
}

function fitTime(items, rx, minutes) {
  let day = groupDay(items, rx);
  for (let i = 0; i < 40 && estimateMinutes(day) > minutes + 3; i++) {
    const prioOrder = ['p', 3, 2];
    let dropIdx = -1;
    for (const pr of prioOrder) {
      for (let j = items.length - 1; j >= 0; j--) if (items[j].prio === pr && items[j].role === 'iso') { dropIdx = j; break; }
      if (dropIdx >= 0) break;
    }
    if (dropIdx >= 0 && items.length > 4) items.splice(dropIdx, 1);
    else {
      const it = [...items].reverse().find((x) => x.role === 'iso' && x.sets > 2)
        || [...items].reverse().find((x) => x.role === 'comp' && x.sets > 2)
        || [...items].reverse().find((x) => x.role === 'main' && x.sets > 3);
      if (!it) break;
      it.sets -= 1;
    }
    day = groupDay(items, rx);
  }
  return day;
}

// ---------- Cardio placement ----------

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function placeCardio(liftDays, legDays, cardioDays, busy = []) {
  const modes = Object.fromEntries(DAYS.map((d) => [d, liftDays.includes(d) ? 'lift' : 'rest']));
  const free = DAYS.filter((d) => !liftDays.includes(d) && !busy.includes(d)); // days with a cardio-type activity already have their cardio
  const beforeLegs = (d) => legDays.includes(DAYS[(DAYS.indexOf(d) + 1) % 7]);
  // Prefer free days that aren't right before a leg day; Sunday is the last choice so it stays a rest day.
  const order = [...free].sort((a, b) => (beforeLegs(a) + (a === 'sun') * 1.5) - (beforeLegs(b) + (b === 'sun') * 1.5));
  let n = cardioDays;
  const keepRest = free.length > 1 ? 1 : 0; // leave at least one full rest day
  for (const d of order.slice(0, Math.max(0, free.length - keepRest))) { if (n <= 0) break; modes[d] = 'cardio'; n -= 1; }
  // Any remaining cardio goes after lifting, on non-leg days first.
  const liftOrder = [...liftDays].sort((a, b) => legDays.includes(a) - legDays.includes(b));
  for (const d of liftOrder) { if (n <= 0) break; modes[d] = 'both'; n -= 1; }
  return modes;
}

// ---------- Main lift picker: movement first, then the version ----------

// The big movements a day can open with. Each is one pattern in the exercise bank.
export const MOVEMENTS = {
  bench: { name: 'Bench press', sub: 'Chest', pattern: 'horizontal-push' },
  incline: { name: 'Incline press', sub: 'Upper chest', pattern: 'incline-push' },
  ohp: { name: 'Overhead press', sub: 'Shoulders', pattern: 'vertical-push' },
  row: { name: 'Row', sub: 'Upper back', pattern: 'horizontal-pull' },
  pull: { name: 'Pull-up or pulldown', sub: 'Lats', pattern: 'vertical-pull' },
  dip: { name: 'Dip', sub: 'Chest, triceps', pattern: 'dip' },
  squat: { name: 'Squat', sub: 'Quads, glutes', pattern: 'squat' },
  hinge: { name: 'Deadlift', sub: 'Hamstrings, glutes, back', pattern: 'hinge' },
  lunge: { name: 'Lunge', sub: 'One leg at a time', pattern: 'lunge' },
  hip: { name: 'Hip thrust', sub: 'Glutes', pattern: 'hip-extension' },
};
export const movementOf = (ex) => Object.keys(MOVEMENTS).find((m) => MOVEMENTS[m].pattern === ex?.pattern) || null;

// A day's own movements: what its main and compound slots train, then the rest of its region (upper
// or lower body; a full-body day has both). Everything else is one tap further.
const UPPER_MOVES = ['bench', 'incline', 'ohp', 'row', 'pull', 'dip'];
export function dayMovements(key) {
  const t = TEMPLATES[baseKey(key)];
  const pats = new Set((t?.slots || []).filter(([, r]) => r === 'main' || r === 'comp').flatMap(([s]) => SLOTS[s]?.patterns || []));
  const trained = Object.keys(MOVEMENTS).filter((m) => pats.has(MOVEMENTS[m].pattern));
  const upper = trained.some((m) => UPPER_MOVES.includes(m));
  const lower = trained.some((m) => !UPPER_MOVES.includes(m));
  const region = Object.keys(MOVEMENTS).filter((m) => (UPPER_MOVES.includes(m) ? upper : lower));
  const own = [...trained, ...region.filter((m) => !trained.includes(m))];
  return { own, other: Object.keys(MOVEMENTS).filter((m) => !own.includes(m)) };
}

// Versions of a movement this lifter can do: the builder's usual picks first, then the most common.
export function movementVersions(db, p, mv) {
  const pat = MOVEMENTS[mv]?.pattern;
  const ok = canDo(db, p);
  const prefer = [...new Set(Object.values(SLOTS).filter((s) => s.patterns.includes(pat)).flatMap((s) => s.prefer))];
  const rank = (e) => { const i = prefer.indexOf(e.id); return i < 0 ? 100 + rankOf(db, e) : i; };
  return Object.values(db.exercises)
    .filter((e) => e.pattern === pat && ['compound', 'accessory'].includes(e.category) && ok(e))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
export const equipGroup = (ex) => equipOf(ex?.type);

// ---------- Generate ----------

// Slot changes for a clear goal focus. Strength: the bench, overhead press and squat each come up
// twice a week, the second time as a lighter variation (lift-specific practice drives strength).
// Endurance: heavy lower-body lifts and a few jumps, little arm isolation (strength work improves
// running and cycling economy when it is heavy and explosive, not when it is bodybuilding volume).
const STRENGTH_SLOTS = {
  upperB: { iPush: ['vPushS', 'main'], fly: ['hPushS', 'comp'] },
  lowerB: { squat2: ['squatS', 'comp'] },
  fbC: { squat2: ['squatS', 'main'], iPush: ['hPushS', 'comp'] },
};
const ENDURANCE_SKIP = ['curl', 'curl2', 'tri', 'tri2', 'fly', 'shrug', 'pullover'];
export function goalFocus(rx) {
  const w = rx.weights || {};
  const top = Object.entries(w).sort((a, b) => b[1] - a[1])[0]?.[0];
  return { strength: (w.strength || 0) >= 0.35 && top === 'strength', endurance: (w.endurance || 0) >= 0.35 && top === 'endurance' };
}

// The accessory that trains the same muscles as a compound slot, for when that compound gives way.
const ACCESSORY_FOR = {
  hPush: 'fly', iPush: 'fly', hPushS: 'fly', vPush: 'lat', vPushS: 'lat',
  hPull: 'rear', hPull2: 'rear', vPull: 'pullover', vPull2: 'pullover',
  squat: 'kneeExt', squat2: 'kneeExt', squatS: 'kneeExt', hinge: 'kneeFlex', rdl: 'kneeFlex', lunge: 'kneeExt',
};
const patternsOf = (slotKey) => SLOTS[slotKey]?.patterns || [];

// A day built around the main lifts the lifter picked. Each picked lift takes the day's compound
// slot for its own movement. The movement a main pick displaces (the bench, when an overhead press
// leads an upper day) comes back as an accessory for the same muscles, not as another heavy lift.
// With two picks, they are the day's compound lifts: its other compound slots become accessories
// for their muscles, so everything still gets trained without stacking heavy lifts. An accessory
// the day already has isn't doubled; it's kept (even a physique-only one) instead.
export function buildAroundPicks(slots, mainPick, secondPick) {
  if (!mainPick && !secondPick) return slots;
  const out = slots.map((s) => [...s]);
  const accessories = [];
  const addAccessory = (compSlot, prio) => {
    const acc = ACCESSORY_FOR[compSlot];
    if (!acc) return;
    const have = out.find(([s]) => s === acc) || accessories.find(([s]) => s === acc);
    if (have) { have[2] = typeof have[2] === 'number' ? Math.min(have[2], prio) : prio; return; }
    accessories.push([acc, 'iso', prio]);
  };
  const mainAt = out.findIndex(([, r]) => r === 'main');
  // The main pick from another movement: the usual main movement becomes an accessory.
  if (mainPick && mainAt >= 0 && !patternsOf(out[mainAt][0]).includes(mainPick.pattern)) addAccessory(out[mainAt][0], 1);
  let secondSlotKept = false;
  const kept = out.filter(([s, r], i) => {
    if (r !== 'comp' || i === mainAt) return true;
    if (mainPick && patternsOf(s).includes(mainPick.pattern)) return false; // the main lift covers this movement
    if (secondPick && !secondSlotKept && patternsOf(s).includes(secondPick.pattern)) { secondSlotKept = true; return true; } // the second lift takes it
    if (mainPick && secondPick) { addAccessory(s, 2); return false; } // two picks: they're the day's compounds
    return true;
  });
  // New accessories go first among the accessories, so they survive trimming for time.
  const firstIso = kept.findIndex(([, r]) => r === 'iso');
  kept.splice(firstIso < 0 ? kept.length : firstIso, 0, ...accessories);
  return kept;
}

export function generatePlan(db, p, rx, liftDays, cardioDays, splitId) {
  const own = !!(p.customWeek && Object.keys(p.customWeek).length);
  if (!own && !LAYOUT[liftDays]?.[splitId]) throw new Error('That split does not fit that many days.');
  // The lifter's own week, or the split (in their order) on the best weekdays.
  const week = weekTemplates(p, liftDays, splitId);
  if (!week.length) throw new Error('Pick at least one lifting day.');
  const days = week.map((w) => w.day);
  const templates = week.map((w) => w.key);
  // Nordic curls (field and court sports): on the first day with a hamstring curl, else the first leg day.
  const nordicAt = rx.nordic ? Math.max(0, templates.findIndex((k) => TEMPLATES[baseKey(k)].slots.some(([s]) => s === 'kneeFlex'))) : -1;
  const nordicDay = nordicAt >= 0 && TEMPLATES[baseKey(templates[nordicAt])].legs ? nordicAt : templates.findIndex((k) => TEMPLATES[baseKey(k)].legs);
  const plan = {};
  const legDays = [];
  const easier = p.experience === 'beginner' || (+p.age || 30) >= 65;
  days.forEach((day, di) => {
    const key = templates[di];
    const variant = key.endsWith('2') ? 1 : 0;
    const t = TEMPLATES[baseKey(key)];
    if (t.legs) legDays.push(day);
    const used = new Set();
    const items = [];
    const focus = goalFocus(rx);
    const tKey = baseKey(key);
    let slots = t.slots.map(([s, r, pr]) => { const sw = focus.strength && STRENGTH_SLOTS[tKey]?.[s]; return sw ? [sw[0], sw[1], pr === 'p' ? 2 : pr] : [s, r, pr]; })
      .filter(([s]) => !(focus.endurance && ENDURANCE_SKIP.includes(s)));
    if ((focus.endurance || rx.jumps) && t.legs) slots.unshift(['plyo', 'plyo', 1]);
    if (rx.nordic && di === nordicDay) {
      slots = slots.filter(([s]) => s !== 'kneeFlex');
      slots.splice(Math.min(3, slots.length), 0, ['nordic', 'comp', 1]);
    }
    slots = buildAroundPicks(slots, db.exercises[p.mainLift?.[key]], db.exercises[p.secondLift?.[key]]);
    for (const [slotKey, role, prio] of slots) {
      if (slotKey === 'abs' || slotKey === 'core2') continue; // core is placed by core.js
      if (prio === 'p' && !rx.includePhysique) continue;
      if (prio === 3 && p.experience === 'beginner') continue;
      const second = db.exercises[p.secondLift?.[key]];
      const isSecond = second && role === 'comp' && !used.has(second.id) && (SLOTS[slotKey]?.patterns || []).includes(second.pattern) && !items.some((i) => i.focus2);
      const wanted = role === 'main' ? db.exercises[p.mainLift?.[key]] : isSecond ? second : null; // the lifter's chosen focus lifts for this day
      const ex = wanted && !used.has(wanted.id) ? wanted : pickExercise(db, p, slotKey, focus.strength && role === 'main' ? 0 : variant, used, role);
      if (!ex) continue;
      used.add(ex.id);
      items.push({ slotKey, role, prio, exerciseId: ex.id, ...roleRx(rx, role), ...(isSecond && ex === second ? { focus2: true, prio: 1 } : {}) });
    }
    // A second focus lift with no matching slot goes in right after the main lift.
    const second = db.exercises[p.secondLift?.[key]];
    if (second && !items.some((i) => i.exerciseId === second.id)) items.splice(items.findIndex((i) => i.role === 'main') + 1, 0, { slotKey: 'second', role: 'comp', prio: 1, exerciseId: second.id, ...roleRx(rx, 'comp'), focus2: true });
    // The second focus sits right after the main lift.
    const f2 = items.findIndex((i) => i.focus2);
    if (f2 > 1) items.splice(1, 0, ...items.splice(f2, 1));
    let name = VARIANT_NAMES[key] || t.name;
    if (!own && splitId === 'ppl' && liftDays === 6 && !variant) name += ' A';
    plan[day] = { name, items };
  });

  balanceVolume(db, plan, rx, p, coreSets(p, days.length));
  // A competition in the next two days: one set less on everything, so you arrive fresh.
  const acts = p.regulars || [];
  for (const [day, d] of Object.entries(plan)) if (nearCompetition(acts, day)) { d.light = true; for (const it of d.items) it.sets = Math.max(2, it.sets - 1); }
  if (goalFocus(rx).strength || (+p.sessionMin || 60) <= 45) {
    for (const d of Object.values(plan)) twoPerMuscle(db, d, rx, goalFocus(rx).strength);
    balanceSides(db, plan, rx, +p.sessionMin || 60); // moved sets can tip pressing past pulling
    for (let i = 0; i < 10 && trimGlutes(db, plan, rx); i++);
  }
  // Multi-joint lifts before single-joint ones (simao2012): plyos, the focus lifts, then compounds, then the rest.
  const ORDER = { plyo: 0, main: 1 };
  const rankIt = (it) => (it.focus2 ? 1.5 : ORDER[it.role] ?? (db.exercises[it.exerciseId]?.category === 'compound' ? 2 : 3));
  for (const d of Object.values(plan)) d.items = d.items.map((it, i) => ({ it, i })).sort((a, b) => rankIt(a.it) - rankIt(b.it) || a.i - b.i).map((x) => x.it);
  const minutes = {};
  for (const [day, d] of Object.entries(plan)) {
    const grouped = fitTime(d.items, rx, +p.sessionMin || 60);
    minutes[day] = estimateMinutes(grouped);
    d.items = grouped.map((it, i) => ({
      uid: `${day}-${i + 1}`,
      exerciseId: it.exerciseId,
      group: it.group,
      sets: it.sets,
      repMin: it.repMin,
      repMax: it.repMax,
      restSec: it.restSec,
      note: [it.role === 'main' ? 'Focus lift' : it.focus2 ? 'Second focus lift' : '', it.role === 'plyo' ? 'Jump fast, land softly, full rest between sets' : '', easier && DEMANDING.includes(it.exerciseId) ? 'Use a band or slow negatives if needed' : ''].filter(Boolean).join('. '),
    }));
  }
  const busy = DAYS.filter((d) => acts.some((a) => (a.days || []).includes(d) && ACT_KINDS[a.kind]?.cardio));
  const dayModes = placeCardio(days, legDays, cardioDays, busy);
  const weekly = weeklySets(db, plan);
  weekly.abs = (weekly.abs || 0) + coreSets(p, days.length); // core.js adds these after the plan is built
  return { plan, dayModes, minutes, weekly };
}

export function muscleName(m) {
  return MUSCLES[m] || m;
}
