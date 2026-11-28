// Training for a sport: four broad kinds of sport and the part of the season.
// Strength work is planned around practice, not in place of it. The season sets how much lifting:
// more in the off-season, a short maintenance dose in season (NSCA periodization; ref nsca2016).
// Field and court sports get Nordic hamstring curls, which roughly halve hamstring injuries
// (van Dyk 2019, Al Attar 2017). Power and field sports start leg days with a few jumps.
import { todayStr, addDays } from './store.js';

export const SPORTS = {
  combat: { name: 'Combat', eg: 'Wrestling, MMA', goals: { strength: 5, hypertrophy: 2, physique: 0, stamina: 3, endurance: 1, fatLoss: 0 } },
  field: { name: 'Field and court', eg: 'Soccer, basketball', goals: { strength: 4, hypertrophy: 2, physique: 0, stamina: 2, endurance: 2, fatLoss: 0 }, nordic: true, jumps: true },
  endurance: { name: 'Endurance', eg: 'Running, cycling', goals: { strength: 2, hypertrophy: 0, physique: 0, stamina: 1, endurance: 5, fatLoss: 0 } },
  power: { name: 'Power', eg: 'Football, sprinting', goals: { strength: 5, hypertrophy: 3, physique: 0, stamina: 0, endurance: 0, fatLoss: 0 }, jumps: true },
};

export const SEASONS = {
  off: { name: 'Off', days: 3, vol: 1, line: 'off-season' },
  pre: { name: 'Pre', days: 3, vol: 0.85, line: 'pre-season' },
  in: { name: 'In', days: 2, vol: 0.7, line: 'in season' },
  post: { name: 'Post', days: 2, vol: 0.6, line: 'post-season' },
};

export const sportOf = (p) => (p?.mainGoal === 'sport' && SPORTS[p.sport?.cat] ? p.sport : null);

// The one-line suggestion under the season picker.
export function sportSummary(sp, exp) {
  const season = SEASONS[sp.season] || SEASONS.off;
  const n = suggestedSportDays(sp, exp);
  const head = sp.season === 'in' ? `${n} short, heavy lifts a week` : sp.season === 'post' ? `${n} lighter lifts a week` : `${n} lifts a week`;
  const body = {
    off: 'The time to build strength and muscle.',
    pre: 'Strength turns into speed and power before the season.',
    in: 'Practice handles conditioning. Lifts ease off before you compete.',
    post: 'Recover, then build back up.',
  }[sp.season] || '';
  return { head, body, season };
}

export function suggestedSportDays(sp, exp) {
  const base = (SEASONS[sp.season] || SEASONS.off).days;
  return sp.season === 'off' && exp === 'advanced' ? base + 1 : base;
}

// In season with an end date that has passed: time to ask about moving to the off-season.
export function seasonDue(db, today = todayStr()) {
  const sp = sportOf(db.profile);
  if (!sp || sp.season !== 'in' || !sp.end || today <= sp.end) return false;
  return !(db.settings?.seasonAskAfter && today < db.settings.seasonAskAfter);
}
export const snoozeSeason = (db, today = todayStr()) => { db.settings.seasonAskAfter = addDays(today, 14); };
