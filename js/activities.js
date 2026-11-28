// Regular activities: classes, practice, runs and anything else done each week outside the app's
// workouts (db.regulars). The builder places lifting around them: nothing heavy right before a
// competition, hard days kept apart where the week allows, and cardio-type activities count toward
// the week's cardio so the plan doesn't add more on top.
//
// db.regulars: [{ id, kind, name, days: ['tue', 'thu'], effort: 'easy' | 'moderate' | 'hard', minutes }]

export const ACT_KINDS = {
  practice: { name: 'Sport practice', cardio: true, legs: true },
  competition: { name: 'Competition', cardio: true, legs: true },
  pilates: { name: 'Pilates', core: true },
  yoga: { name: 'Yoga', core: true },
  run: { name: 'Run', cardio: true, legs: true },
  ride: { name: 'Bike ride', cardio: true, legs: true },
  spin: { name: 'Spin or HIIT class', cardio: true, legs: true },
  swim: { name: 'Swim', cardio: true },
  team: { name: 'Team sport', cardio: true, legs: true },
  climb: { name: 'Climbing' },
  martial: { name: 'Martial arts', cardio: true },
  dance: { name: 'Dance', cardio: true, legs: true },
  walk: { name: 'Walk or hike', cardio: true },
  other: { name: 'Other' },
};
export const EFFORTS = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' };
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const regulars = (db) => (Array.isArray(db?.regulars) ? db.regulars : []);
export const actName = (a) => a.name || ACT_KINDS[a.kind]?.name || 'Activity';
export const actsOn = (list, day) => list.filter((a) => (a.days || []).includes(day));

export function newActivity(kind) {
  const k = ACT_KINDS[kind] ? kind : 'other';
  return { id: `ra${Date.now().toString(36)}`, kind: k, name: '', days: [], effort: k === 'competition' || k === 'practice' ? 'hard' : 'moderate', minutes: k === 'practice' ? 90 : 60 };
}

// Cardio-type sessions a week, to take off the builder's cardio suggestion.
export const cardioSessions = (list) => list.reduce((n, a) => n + (ACT_KINDS[a.kind]?.cardio && a.effort !== 'easy' ? (a.days || []).length : 0), 0);
// Pilates and yoga already work the core; two or more a week means lighter core work in the plan.
export const coreSessions = (list) => list.reduce((n, a) => n + (ACT_KINDS[a.kind]?.core ? (a.days || []).length : 0), 0);

// How much a weekday suits lifting given the activities (lower is better).
function dayCost(list, day) {
  const i = DAYS.indexOf(day);
  const next = DAYS[(i + 1) % 7];
  const next2 = DAYS[(i + 2) % 7];
  let cost = 0;
  for (const a of list) {
    const on = (a.days || []).includes(day);
    if (a.kind === 'competition') {
      if (on) cost += 10; // competition day
      if ((a.days || []).includes(next)) cost += 5; // the day before
      if ((a.days || []).includes(next2)) cost += 1.5; // two days before
    } else if (on) cost += a.effort === 'hard' ? 1 : a.effort === 'moderate' ? 0.6 : 0.2;
    if (a.kind !== 'competition' && a.effort === 'hard' && ACT_KINDS[a.kind]?.legs && (a.days || []).includes(next)) cost += 0.5; // heavy legs the day before hard practice
  }
  return cost;
}

// The best n lifting days around the activities: cheap days, spread out, near the usual layout.
export function pickLiftDays(n, list, layout = []) {
  if (!list.length) return layout;
  let best = null;
  const combos = (start, pick) => (pick.length === n ? [pick] : DAYS.slice(start).flatMap((d, j) => combos(start + j + 1, [...pick, d])));
  for (const c of combos(0, [])) {
    let s = c.reduce((t, d) => t + dayCost(list, d), 0);
    for (let k = 0; k < c.length; k++) {
      const gap = (DAYS.indexOf(c[(k + 1) % c.length]) - DAYS.indexOf(c[k]) + 7) % 7 || 7;
      if (gap === 1 && n <= 4) s += 0.8; // back-to-back lifting when there's room to spread
    }
    s += c.filter((d) => !layout.includes(d)).length * 0.1;
    if (!best || s < best.s) best = { s, c };
  }
  return best ? best.c : layout;
}

// Days with a competition in the next two days, where lifting should stay light.
export function nearCompetition(list, day) {
  const i = DAYS.indexOf(day);
  return list.some((a) => a.kind === 'competition' && [1, 2].some((k) => (a.days || []).includes(DAYS[(i + k) % 7])));
}
