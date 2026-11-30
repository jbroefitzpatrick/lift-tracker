// Making up a lift missed at the end of last week: which one, and the ways to fit it in this week.
// Only the most recent one, in the first two days of the week. Changes go on this week's version of
// the days (db.week), so the plan stays as it is and Reset undoes them.
//
// A made-up workout carries from: ['last-<day>']. It counts as a workout this week, but not as this
// week's own <day>, which stays planned.
// Why offer it at all: with weekly sets matched, which day they're on makes little difference
// (schoenfeld2019freq, grgic2018freq), so moving a session is fine.
import { resolveDay, weekInfo } from './engine.js';
import { addDays, mondayOf, todayStr, weekOrder } from './store.js';
import { dayMode } from './fatigue.js';
import { eventActive } from './event-plan.js';
import { dayIndex, doneTemplates, liftTemplates, offDays, todayKey } from './week.js';

const copy = (v) => JSON.parse(JSON.stringify(v));
const isLift = (db, it) => db.exercises[it.exerciseId] && db.exercises[it.exerciseId].category !== 'conditioning';
const FULL = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

// Days left out on purpose (skipped, spread, or dropped when the week was rebuilt), kept past the end
// of their week so they aren't offered as missed. Only this week and last are kept.
export function logOff(db, date = todayStr()) {
  const start = mondayOf(date);
  const off = new Set(offDays(db, date));
  if (db.week?.start === start && Object.keys(db.week.avail || {}).length) {
    const covered = new Set(Object.values(db.week.days || {}).flatMap((v) => v.from || []));
    const done = doneTemplates(db, start);
    for (const t of liftTemplates(db)) if (!covered.has(t.day) && !done.has(t.day)) off.add(t.day);
  }
  const prev = db.settings.weekOff || {};
  const last = addDays(start, -7);
  db.settings.weekOff = { ...(prev[last] ? { [last]: prev[last] } : {}), [start]: [...off] };
}

// The latest lift day of last week that wasn't done: { day, name, items, start }, or null.
export function missedLastWeek(db, date = todayStr()) {
  const start = mondayOf(date);
  const last = addDays(start, -7);
  const today = dayIndex(todayKey(date));
  if (today > 1 || db.settings.madeUp === last) return null;
  if (weekInfo(db, date).isDeload || weekInfo(db, last).isDeload || eventActive(db, start) || eventActive(db, last)) return null;
  // Something missed this week is more recent, and has its own prompt.
  const now = doneTemplates(db, start);
  if (liftTemplates(db).some((t) => dayIndex(t.day) < today && !now.has(t.day))) return null;
  const off = new Set([...(db.settings.weekOff?.[last] || []), ...(db.week?.start === last ? db.week.off || [] : [])]);
  const done = doneTemplates(db, last);
  const since = db.settings.planSince || '';
  const missed = liftTemplates(db).filter((t) => {
    const on = addDays(last, dayIndex(t.day));
    return !done.has(t.day) && !off.has(t.day) && on >= since && !db.sessions.some((s) => s.date === on);
  });
  return missed.length ? { ...missed[missed.length - 1], start: last } : null;
}

const hasLift = (db, d) => ['lift', 'both'].includes(dayMode(db, d)) && resolveDay(db, d).some((it) => isLift(db, it));
const daysLeft = (date) => weekOrder().filter((d) => dayIndex(d) >= dayIndex(todayKey(date)));
const canTrain = (db, d, date) => !(db.week?.start === mondayOf(date) && db.week.avail?.[d]?.on === false);

// One day this week as its lifting part and the rest (cardio, conditioning).
function dayParts(db, d, date) {
  const o = db.week?.start === mondayOf(date) ? db.week.days?.[d] : null;
  const items = (o ? o.items : db.plan[d]?.items) || [];
  const mode = dayMode(db, d);
  const lift = hasLift(db, d);
  const lifts = lift ? (o ? items.filter((it) => isLift(db, it)) : resolveDay(db, d, { template: true }).filter((it) => isLift(db, it)).map(({ ex, ...r }) => r)) : [];
  return copy({
    cardio: mode === 'both' || mode === 'cardio',
    cond: items.filter((it) => db.exercises[it.exerciseId] && !isLift(db, it)),
    lift: lift ? { name: o?.name || db.plan[d]?.name || 'Workout', from: o?.from || [d], base: o?.base || lifts, items: lifts, ...(o?.later ? { later: o.later } : {}) } : null,
  });
}
function setDay(db, d, part, lift, note, date) {
  const start = mondayOf(date);
  if (db.week?.start !== start) db.week = { start, avail: {}, days: {} };
  db.week.days ||= {};
  const cardio = part.cardio || part.cond.length;
  db.week.days[d] = lift
    ? { ...lift, mode: cardio ? 'both' : 'lift', items: [...lift.items, ...part.cond] }
    : { name: '', mode: cardio ? 'cardio' : 'rest', from: [], base: [], items: part.cond, ...(note ? { note } : {}) };
}
function madeUp(db, t, to) {
  const items = resolveDay(db, t.day, { template: true }).filter((it) => isLift(db, it)).map(({ ex, ...r }, i) => ({ ...r, uid: `${to}-m${i}` }));
  return { name: t.name, from: [`last-${t.day}`], base: copy(items), items };
}

// What's possible: { todayLift, free: [days], shift: { moves: [{ name, to }], dropped } | null,
// trained, overlap, best }. trained: most of its muscles were worked in the last two days.
export function makeUpChoices(db, t, date = todayStr()) {
  const today = todayKey(date);
  const days = daysLeft(date);
  const finished = db.sessions.some((s) => s.date === date && s.entries.some((e) => db.exercises[e.exerciseId]?.category !== 'conditioning'));
  const todayLift = hasLift(db, today) ? dayParts(db, today, date).lift.name : null;
  const free = days.filter((d) => d !== today && !hasLift(db, d) && canTrain(db, d, date));
  let shift = null;
  if (todayLift && !finished) {
    const lifts = days.filter((d) => hasLift(db, d));
    const targets = lifts.map((d) => ({ name: dayParts(db, d, date).lift.name, to: days[days.indexOf(d) + 1] }));
    const moves = targets.filter((m) => m.to);
    if (moves.every((m) => canTrain(db, m.to, date))) shift = { moves, dropped: targets.find((m) => !m.to)?.name || null };
  }
  // How much of it other work already covers, by sets on its main muscles.
  const need = {};
  for (const it of t.items) for (const m of db.exercises[it.exerciseId]?.primary || []) need[m] = (need[m] || 0) + it.sets;
  const total = Object.values(need).reduce((a, n) => a + n, 0) || 1;
  const share = (sets) => Object.entries(need).reduce((a, [m, n]) => a + ((sets[m] || 0) >= 3 ? n : 0), 0) / total;
  const count = (list) => { const f = {}; for (const [id, n] of list) for (const m of db.exercises[id]?.primary || []) f[m] = (f[m] || 0) + n; return f; };
  const recent = db.sessions.filter((s) => s.date >= addDays(date, -2) && s.date <= date)
    .flatMap((s) => s.entries.map((e) => [e.exerciseId, e.sets.filter((x) => x.type !== 'w' && !x.pain && (x.done ?? true)).length]));
  const trained = share(count(recent)) >= 0.5;
  const overlap = !!todayLift && share(count(resolveDay(db, today).map((i) => [i.exerciseId, i.sets]))) >= 0.5;
  const canToday = !finished;
  const best = trained ? 'skip' : canToday && !todayLift ? 'today' : canToday && overlap ? 'replace' : free.length ? 'free' : shift ? 'shift' : 'skip';
  return { canToday, todayLift, free, shift, trained, overlap, best };
}

// how: today (a free day today), shift, replace, free (to: the day) or skip. Returns what happened.
export function applyMakeUp(db, t, how, to = null, date = todayStr()) {
  const today = todayKey(date);
  const keepOff = (from) => { db.week.off = [...new Set([...(db.week.off || []), ...from])]; };
  let msg = 'Skipped.';
  if (how === 'today' || how === 'free') {
    const d = how === 'today' ? today : to;
    setDay(db, d, dayParts(db, d, date), madeUp(db, t, d), '', date);
    msg = `${t.name} added to ${how === 'today' ? 'today' : FULL[d]}.`;
  } else if (how === 'replace') {
    const part = dayParts(db, today, date);
    setDay(db, today, part, madeUp(db, t, today), '', date);
    if (part.lift) keepOff(part.lift.from);
    msg = `${t.name} is today. ${part.lift?.name || 'Today\'s lift'} is skipped this week.`;
  } else if (how === 'shift') {
    const days = daysLeft(date);
    const parts = days.map((d) => dayParts(db, d, date));
    days.forEach((d, i) => {
      const lift = i === 0 ? madeUp(db, t, d) : parts[i - 1].lift;
      if (!lift && !parts[i].lift) return;
      setDay(db, d, parts[i], lift, parts[i].lift && days[i + 1] ? `Moved to ${FULL[days[i + 1]]}` : '', date);
    });
    const dropped = parts[parts.length - 1].lift;
    if (dropped) keepOff(dropped.from);
    msg = `${t.name} is today, and the rest moved back a day.${dropped ? ` ${dropped.name} is skipped this week.` : ''}`;
  }
  db.settings.madeUp = t.start;
  logOff(db, date);
  return msg;
}
