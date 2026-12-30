// Exercise detail, gyms & equipment, data & security, measurements & photos, weekly volume, backups.
import { icon } from './icons.js';
import { seedFromHistory } from './engine.js';
import { parseCsv, detectFormat, readWorkouts, planImport, applyImport } from './import-apps.js';
import { detectActivities, readActivities, planActivities, applyActivities, ACTIVITY_SOURCES } from './import-activities.js';
import { fmtDur, fmtDist } from './event-plan.js';
import { account, signOut } from './account.js';
import { resetSyncState } from './sync.js';
import { EX_INFO, stepsFor } from './exercise-info.js';
import { hasFigure, figurePlayer } from './figure-view.js';
import { mistakesFor } from './mistakes.js';
import { baseRank } from './exercise-rank.js';
import { EXTRA_STEPS } from './exercise-info-extra.js';
import { bestRecords } from './records.js';
import { activeGym, GEAR, GEAR_NAMES, PRESETS, withPreset, dbWeights, unitLoads } from './gym.js';
import { plateRack } from './equipment.js';
import { wt, wtEst, toDisp, wUnit, SMITH_CHOICES, smithBar, EZ_CHOICES, ezBar, ezFixed, BAR_CHOICES, PLATE_CHOICES, DB_STEP_CHOICES, MACHINE_STEP_CHOICES, fromDisp, lbOfKg } from './units.js';
import { MUSCLES } from './bank.js';
import { chips as kitChips, seg } from './ui-kit.js';
import { muscleIcon } from './body.js';
import { TRACKED_MUSCLES, volumeTarget } from './builder.js';
import {
  defaultGym, todayStr, daysBetween, exportJson, exportCsv, download, parseBackup, importData, storageInfo, requestPersistence,
  listSnapshots, readSnapshot, safetySnapshot, putPhoto, getPhoto, deletePhoto, freshDb,
} from './store.js';
import { GROUPS, PARTS, weeklySets } from './groups.js';
import { encryptText, decryptText, isEncrypted, cryptoAvailable } from './crypto.js';

const MEASURE_ICON = { waist: 'abs', chest: 'chest', arms: 'biceps', thighs: 'quads', hips: 'glutes', neck: 'traps' };
const MEASURES = { waist: 'Waist', chest: 'Chest', arms: 'Arms', thighs: 'Thighs', hips: 'Hips', neck: 'Neck' };

export function createExtras(ctx) {
  const { esc, $ } = ctx;
  const photoUrls = new Map();
  let pendingImport = null;

  // ---------- Exercise detail ----------

  function exerciseInfo(ex) {
    const db = ctx.db;
    const info = { ...(EX_INFO[ex.id] || {}) };
    const gym = activeGym(db);
    const pref = db.exPrefs[ex.id];
    const unavailable = gym.unavailable.includes(ex.id);
    const rec = bestRecords(db, ex.id);
    const demo = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${ex.name} exercise proper form`)}`;
    // The moving figure leads. Photos of this exact exercise sit one tap below it. Photos of a close
    // variation are dropped once there's a figure, and less common exercises don't show photos.
    const fig = !ex.custom && hasFigure(ex.id);
    const photos = info.images && (fig ? !info.approx : baseRank(ex.id) <= 2) ? info.images : null;
    const credit = `<p class="muted small">${info.approx ? `Photos show a close variation (${esc(info.src)}). ` : ''}Images and steps: <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">free-exercise-db</a> (public domain).</p>`;
    // Common form mistakes (mistakes.js), as a list under the key cues.
    const mist = !ex.custom && mistakesFor(ex.id);
    const mistHtml = mist ? `<h3 class="sect">Common mistakes</h3><ul class="cues">${mist.map(([label]) => `<li>${esc(label)}</li>`).join('')}</ul><p class="muted small">Mistakes: <a href="https://github.com/cihataykas/talktofit-3d-exercises" target="_blank" rel="noopener">TalkToFit</a> (MIT).</p>` : '';
    const imgs = photos ? `<div class="ex-imgs">${photos.map((src, i) => `<img src="${src}" alt="${esc(ex.name)}, ${i ? 'end' : 'start'} position" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>${credit}` : '';
    const steps = (info.steps = EXTRA_STEPS[ex.id] || stepsFor(ex.id, () => ctx.render()));
    const mine = db.exCues?.[ex.id]?.length ? `<h3 class="sect">Your cues</h3><ul class="cues">${db.exCues[ex.id].map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '';
    // How to do it: the figure and a few cues up front, everything else in one fold.
    const howto = `<div class="card ex-info">
      ${fig ? figurePlayer(ex.id) : imgs}
      ${info.cues ? `<h3 class="sect">Key cues</h3><ul class="cues">${info.cues.split(' · ').map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      ${mine}
      <details class="refs"><summary>More on form</summary>
        ${ex.notes ? `<h3 class="sect">Your notes</h3><p class="small">${esc(ex.notes)}</p>` : ''}
        ${mistHtml}
        ${steps ? `<h3 class="sect">Step by step${info.level ? `, ${esc(info.level)}` : ''}</h3><ol>${steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
        ${fig && photos ? imgs : ''}
        <a class="btn block demo-link" href="${demo}" target="_blank" rel="noopener">Watch a demo on YouTube</a>
      </details>
    </div>`;
    const options = `<div class="list-group">
      <label class="list-row toggle"><span class="grow">Available at ${esc(gym.name)}</span><input type="checkbox" data-a="unavail" data-id="${ex.id}" ${unavailable ? '' : 'checked'} aria-label="Available at ${esc(gym.name)}"></label>
      <button class="list-row" data-a="ex-edit" data-id="${ex.id}"><span class="grow">${ex.custom ? 'Edit exercise' : 'Edit muscles and notes'}</span>${icon('right', 'chev')}</button>
    </div>
    <div class="field"><span>Suggest this exercise</span>${seg('pref', null, [['prefer', 'More'], ['', 'Normal'], ['avoid', 'Less'], ['never', 'Never']], pref || '', { label: 'Suggest this exercise', cls: 'small-seg', data: { id: ex.id } })}
      <p class="muted small">For plans, swaps and warm-ups.</p></div>`;
    const records = rec ? `<div class="card"><h3>Personal records</h3>
      ${rec.e1.v ? `<div class="rx-row"><span class="muted">Best estimated max</span><b>${wtEst(rec.e1.v)} <span class="muted small">(${toDisp(rec.e1.w)}×${rec.e1.r}, ${ctx.fmtDate(rec.e1.date)})</span></b></div>` : ''}
      ${rec.heavy.v ? `<div class="rx-row"><span class="muted">Heaviest set</span><b>${wt(rec.heavy.v)}${rec.heavy.r ? ` × ${rec.heavy.r}` : ''}</b></div>` : ''}
      ${rec.reps.v ? `<div class="rx-row"><span class="muted">Most reps</span><b>${rec.reps.v}${rec.reps.w ? ` at ${wt(rec.reps.w)}` : ''}</b></div>` : ''}
      ${rec.vol.v ? `<div class="rx-row"><span class="muted">Best workout volume</span><b>${Math.round(toDisp(rec.vol.v)).toLocaleString()} ${wUnit()}</b></div>` : ''}
    </div>` : '';
    return { howto, options, records };
  }

  // ---------- Weekly volume (History) ----------

  function volumeCard() {
    const db = ctx.db;
    const { muscles: ws, parts } = weeklySets(db);
    if (!Object.keys(ws).length) return '';
    const rx = { weekly: db.profile?.rx?.weekly || [10, 20], includePhysique: !!db.profile?.rx?.includePhysique };
    const r = (x) => Math.round(x * 2) / 2;
    const bar = (v, lo, hi) => `<span class="fr-bar target" style="--lo:${(lo / hi) * 100}%"><i class="${v < lo ? 'low' : ''}" style="width:${Math.max(Math.min(100, (v / hi) * 100), 2)}%"></i></span>`;
    // A row with a muscle (m) opens that muscle's exercises.
    const line = (name, v, lo, hi, cls = '', note = '', m = '') => `<${m ? `button type="button" data-a="vol-open" data-m="${m}"` : 'div'} class="fresh-row vol ${cls} ${m ? 'vol-btn' : ''}"><span class="fr-name">${name}${note}</span>${bar(v, lo, hi)}<span class="fr-pct"><b>${r(v)}</b> <span class="muted">/ ${lo}–${hi}</span></span></${m ? 'button' : 'div'}>`;
    const rows = GROUPS.map((g) => {
      const tracked = g.muscles.filter((m) => TRACKED_MUSCLES.includes(m));
      if (!tracked.length) return '';
      const t = tracked.map((m) => volumeTarget(rx, m));
      const v = tracked.reduce((x, m) => x + (ws[m] || 0), 0);
      const lo = t.reduce((x, y) => x + y[0], 0);
      const hi = t.reduce((x, y) => x + y[1], 0);
      const lowOne = tracked.length > 1 ? tracked.find((m, i) => (ws[m] || 0) < t[i][0] && v >= lo) : null;
      const pm = g.parts && parts[g.parts];
      const sub = [
        ...(g.muscles.length > 1 ? g.muscles.map((m) => (TRACKED_MUSCLES.includes(m)
          ? line(MUSCLES[m], ws[m] || 0, ...volumeTarget(rx, m), 'sub', '', m)
          : `<div class="fresh-row vol sub"><span class="fr-name">${MUSCLES[m]}</span><span></span><span class="fr-pct"><b>${r(ws[m] || 0)}</b></span></div>`)) : []),
        ...(pm ? Object.entries(PARTS[g.parts]).map(([k, name]) => {
          const max = Math.max(1, ...Object.values(pm));
          return `<div class="fresh-row vol sub"><span class="fr-name">${name}</span><span class="fr-bar"><i style="width:${Math.max(2, ((pm[k] || 0) / max) * 100)}%"></i></span><span class="fr-pct"><b>${r(pm[k] || 0)}</b></span></div>`;
        }) : []),
      ];
      const note = lowOne ? ` <span class="low-note">${MUSCLES[lowOne]} low</span>` : '';
      if (!sub.length) return line(g.name, v, lo, hi, '', note, g.muscles[0]);
      const head = line(g.name, v, lo, hi, '', note);
      return `<details class="vol-group"><summary>${head}</summary>${sub.join('')}${pm ? '<p class="muted small sub-note">Estimated from which exercises you did.</p>' : ''}<button class="text-btn small-text vol-more" data-a="vol-open" data-g="${g.id}">Exercises for ${g.name.toLowerCase()}</button></details>`;
    }).join('');
    return `<div class="card"><div class="row between"><h3>Sets this week</h3><button class="help-btn" data-a="help" aria-expanded="false" aria-label="What is this?">?</button></div>
      <p class="help-text" hidden>Hard sets this week so far, counting half for assisting muscles, against your weekly target${db.profile ? '' : ' (default 10–20 per muscle)'}. The tick marks the low end. Tap a row with an arrow to see the muscles or parts inside it. ${ctx.refChips(['pelland2026', 'schoenfeld2017vol'])}</p>${rows}</div>`;
  }

  // ---------- Body: measurements & photos ----------

  // part: 'measure' or 'photos' (both when not given).
  function bodyCards(part = null) {
    const db = ctx.db;
    const list = [...db.measurements].sort((a, b) => b.date.localeCompare(a.date));
    const last = list[0];
    const first = list[list.length - 1];
    const today = list.find((m) => m.date === todayStr()) || {};
    const latest = (k) => list.find((m) => m[k] != null);
    const earliest = (k) => [...list].reverse().find((m) => m[k] != null);
    const delta = (k) => { const a = latest(k); const b = earliest(k); return a && b && a !== b ? a[k] - b[k] : null; };
    const photos = [...db.photos].sort((a, b) => b.date.localeCompare(a.date));
    setTimeout(loadThumbs);
    const changeText = (k) => { const v = delta(k); return v == null ? '' : Math.abs(v) < 0.05 ? 'No change' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2).replace(/0$/, '')} in`; };
    const measure = `<section class="ms-list">${Object.entries(MEASURES).map(([k, v]) => `<label class="ms-row" for="ms-${k}"><span class="mus-i main">${muscleIcon(MEASURE_ICON[k])}</span><span class="grow"><b>${v}</b><small>${changeText(k) || (latest(k) ? `Last ${latest(k)[k]} in` : 'Not logged')}</small></span><input id="ms-${k}" type="text" inputmode="decimal" value="${today[k] ?? ''}" placeholder="${latest(k)?.[k] ?? '—'}" aria-label="${v} in inches"></label>`).join('')}</section>
      <p class="muted small bw-hint">Inches${last && last.date !== todayStr() ? `, last measured ${ctx.fmtDate(last.date)}` : ''}${list.length > 1 ? `, changes since ${ctx.fmtDate(first.date)}` : ''}</p>
      <button class="btn primary block" data-a="ms-save">${today.date ? 'Update' : 'Save'} measurements</button>
      ${list.length ? `<details class="ms-history"><summary>History</summary>${list.map((m) => `<div class="hrow" data-swipe="ms-del" data-swipe-label="Delete measurements from ${ctx.fmtDate(m.date)}" data-date="${m.date}"><span>${ctx.fmtDate(m.date)}</span><span class="muted small">${Object.keys(MEASURES).filter((k) => m[k] != null).map((k) => `${MEASURES[k]} ${m[k]}`).join(', ')}</span></div>`).join('')}</details>` : ''}`;
    const oldest = photos[photos.length - 1]; const newest = photos[0];
    const compare = photos.length >= 2
      ? `<div class="cmp" id="photo-cmp" style="--p:50%"><img data-photo="${newest.id}" alt="Latest photo, ${ctx.fmtDate(newest.date)}"><img class="front" data-photo="${oldest.id}" alt="First photo, ${ctx.fmtDate(oldest.date)}"><i aria-hidden="true"></i><span class="l">${ctx.fmtDate(oldest.date)}</span><span class="r">${ctx.fmtDate(newest.date)}</span></div><input id="photo-cmp-range" type="range" min="0" max="100" value="50" aria-label="Slide between first and latest photo">`
      : `<div class="cmp-empty" aria-hidden="true"><div>First</div><div>Latest</div></div><p class="muted small bw-hint">Add two photos to slide between them.</p>`;
    const photoCard = `${compare}
      <div class="photo-grid">${photos.map((p) => `<button class="photo-thumb" data-a="photo-open" data-id="${p.id}"><img data-photo="${p.id}" alt="Progress photo ${ctx.fmtDate(p.date)}"><span>${ctx.fmtDate(p.date)}</span></button>`).join('')}<label class="photo-add file-btn">+ Add photo<input id="photo-file" type="file" accept="image/*" hidden></label></div>
      <p class="muted small bw-hint">Photos stay on this phone. The same pose and light make them easier to compare.</p>`;
    return part === 'measure' ? measure : part === 'photos' ? photoCard : measure + photoCard;
  }

  async function photoUrl(id) {
    if (photoUrls.has(id)) return photoUrls.get(id);
    const blob = await getPhoto(id).catch(() => null);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    photoUrls.set(id, url);
    return url;
  }

  async function loadThumbs() {
    for (const img of document.querySelectorAll('img[data-photo]')) img.src = await photoUrl(img.dataset.photo);
  }

  async function resizeImage(file, max = 1280) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  }

  // ---------- Gyms ----------
  // The gym page leads with the gym's plates, then anything not confirmed yet, the weights it can
  // set and the equipment it lacks. Loads and the equipment list open in sheets. A new gym, or one
  // never set up, gets a walkthrough: a preset, then one area of the gym per step.
  const gymOf = () => ctx.db.gyms.find((x) => x.id === ui.gymEdit) || activeGym(ctx.db);
  const has = (g, k) => !(g.missing || []).includes(k);
  const isUnsure = (g, k) => (g.unsure || []).includes(k);
  const rowVal = (v, cls = '') => (v ? `<span class="row-val${cls ? ` ${cls}` : ''}">${v}</span>` : '');
  const navRow = (a, v, name, value) => `<button class="list-row" data-a="${a}" data-v="${v}"><span class="grow">${name}</span>${rowVal(value)}${icon('right', 'chev')}</button>`;
  const steps = (a, k, what) => `<span class="steps"><button class="step-b" data-a="${a}" data-k="${k}" data-d="-1" aria-label="Less ${what}">${icon('minus')}</button><button class="step-b" data-a="${a}" data-k="${k}" data-d="1" aria-label="More ${what}">${icon('plus')}</button></span>`;
  const span = (list) => (list.length ? `${toDisp(list[0])} to ${wt(list[list.length - 1])}` : 'None');
  const kbOf = (g) => [...(g.kbList || unitLoads().kbList)].sort((a, b) => a - b);
  const PAIRS = [0, 1, 2, 3, 4, 5, 6, 8, 10, Infinity];
  const pairsOf = (g, p) => (g.plates.some((x) => Math.abs(x - p) < 0.001) ? g.platePairs?.[p] ?? Infinity : 0);
  const TRAP_CHOICES = () => (wUnit() === 'kg' ? [20, 25, 30].map(lbOfKg) : [45, 55, 60, 65, 70, 75]);
  const SSB_CHOICES = () => (wUnit() === 'kg' ? [25, 30, 32].map(lbOfKg) : [55, 60, 65, 70, 75]);
  const KB_CHOICES = () => (wUnit() === 'kg' ? [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48].map(lbOfKg) : [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100]);
  const ADD_ONS = () => (wUnit() === 'kg' ? [1.25, 2.5].map(lbOfKg) : [2.5, 5]);
  const MACHINE_KEYS = ['cables', 'legs', 'upper'].flatMap((k) => Object.keys(GEAR[k].items)).filter((k) => !['rope', 'ankle-strap'].includes(k));
  const valChips = (key, opts, cur, multi = false, action = 'gym-val') => kitChips(action, key, opts.map((v) => [v, typeof v === 'number' ? toDisp(v) : v]), cur, { multi, match: (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.001 : String(a) === String(b)) });

  function dbText(g) {
    const list = dbWeights(g);
    if (!list.length) return '';
    const step = toDisp(g.dbStep || 5);
    const head = g.dbFine && g.dbFineTo > list[0] ? `${toDisp(list[0])} to ${toDisp(g.dbFineTo)} by ${toDisp(g.dbFine)}, then to ${wt(list[list.length - 1])} by ${step}.` : `${toDisp(list[0])} to ${wt(list[list.length - 1])} by ${step}.`;
    return `${head} ${list.length} pairs.`;
  }
  const stackText = (s) => (s ? `${toDisp(s.first || s.step)} to ${wt(s.max || 0)} by ${toDisp(s.step)}` : '');

  function gymPage() {
    const db = ctx.db, g = activeGym(db);
    ui.gymEdit = g.id;
    const unsure = (g.unsure || []).filter((k) => GEAR_NAMES[k] && has(g, k));
    const miss = (g.missing || []).filter((k) => GEAR_NAMES[k]).map((k) => GEAR_NAMES[k]);
    const bars = ['barbell', 'smith', 'ez-bar', 'trap-bar', 'safety-bar'].filter((k) => has(g, k));
    const showPlates = (has(g, 'barbell') || has(g, 'plates')) && g.plates.length;
    const missText = `${miss.slice(0, 3).join(', ')}${miss.length > 3 ? ` and ${miss.length - 3} more` : ''}`;
    return `${PRESETS[g.preset] ? `<p class="gym-sub">${PRESETS[g.preset].name}</p>` : ''}
      ${g.setup ? '' : `<button class="btn primary block" data-a="gym-setup" data-id="${g.id}">Set up ${esc(g.name)}</button>`}
      ${showPlates ? `<button class="gym-plates" data-a="gym-load" data-v="plates" aria-label="Plates: ${[...g.plates].sort((a, b) => b - a).map(toDisp).join(', ')} ${wUnit()}. Change plates">${plateRack(g.plates)}</button>` : ''}
      ${unsure.length ? `<h2 class="sect">Not sure yet</h2><div class="list-group">${unsure.map((k) => `<div class="list-row"><span class="grow">${GEAR_NAMES[k]}</span><button class="mini" data-a="gym-sure" data-k="${k}" data-v="1">Have it</button><button class="mini" data-a="gym-sure" data-k="${k}" data-v="0">Not here</button></div>`).join('')}</div>` : ''}
      <h2 class="sect">Weights</h2>
      <div class="list-group">
        ${bars.length ? navRow('gym-load', 'bars', 'Bars', has(g, 'barbell') ? `${wt(g.barWeight)} barbell` : GEAR_NAMES[bars[0]]) : ''}
        ${navRow('gym-load', 'db', 'Dumbbells', has(g, 'dumbbells') ? span(dbWeights(g)) : 'Not here')}
        ${navRow('gym-load', 'kb', 'Kettlebells', has(g, 'kettlebell') ? span(kbOf(g)) : 'Not here')}
        ${navRow('gym-load', 'stacks', 'Machines and cables', `${wt(g.machineStep)} steps`)}
      </div>
      <h2 class="sect">Equipment</h2>
      <div class="list-group">
        <button class="list-row" data-a="gym-load" data-v="equip"><span class="grow">${miss.length ? 'Not here' : 'Equipment'}<span class="pick-sub">${miss.length ? missText : 'Everything is here'}</span></span>${icon('right', 'chev')}</button>
        ${g.unavailable.length ? navRow('gym-load', 'unavail', 'Exercises not here', String(g.unavailable.length)) : ''}
      </div>
      <h2 class="sect">Gyms</h2>
      <div class="list-group">
        ${db.gyms.length > 1 ? db.gyms.map((x) => `<button class="list-row" data-a="gym-use" data-id="${x.id}" aria-pressed="${x.id === g.id}"><span class="grow">${esc(x.name)}</span>${x.id === g.id ? icon('check', 'chev') : ''}</button>`).join('') : ''}
        <button class="list-row" data-a="gym-rename"><span class="grow">Rename ${esc(g.name)}</span></button>
        ${g.setup ? `<button class="list-row" data-a="gym-setup" data-id="${g.id}"><span class="grow">Set up again</span></button>` : ''}
        <button class="list-row" data-a="gym-add"><span class="grow">Add a gym</span></button>
        ${db.gyms.length > 1 ? `<button class="list-row danger-row" data-a="gym-del" data-id="${g.id}"><span class="grow">Delete ${esc(g.name)}</span></button>` : ''}
      </div>`;
  }

  // One sheet per kind of load, and the equipment list.
  function gymSheet(v) {
    const g = gymOf();
    ui.gymSheet = v;
    const u = wUnit();
    const toggle = (k, yes, no) => `<div class="list-group"><button class="list-row${has(g, k) ? ' danger-row' : ''}" data-a="gym-gear" data-k="${k}"><span class="grow">${has(g, k) ? no : yes}</span></button></div>`;
    if (v === 'plates') {
      const rows = PLATE_CHOICES().map((p) => { const n = pairsOf(g, p); return `<div class="list-row"><span class="grow">${wt(p)}</span>${rowVal(n === 0 ? 'None' : n === Infinity ? 'Plenty' : `${n} ${n === 1 ? 'pair' : 'pairs'}`, 'num')}${steps('gym-pairs', p, `${toDisp(p)} ${u} plates`)}</div>`; }).join('');
      return ctx.openSheet(`<h2>Plates</h2><div class="list-group">${rows}</div>`);
    }
    if (v === 'bars') {
      const f = (k, label, opts, cur) => (has(g, k) ? `<div class="field"><span>${label} (${u})</span>${valChips(k === 'barbell' ? 'barWeight' : k === 'smith' ? 'smithBar' : k === 'ez-bar' ? 'ezBar' : k === 'trap-bar' ? 'trapBar' : 'ssbBar', opts, cur)}</div>` : '');
      return ctx.openSheet(`<h2>Bars</h2>
        ${f('barbell', 'Barbell', BAR_CHOICES(), g.barWeight)}
        ${f('smith', 'Smith machine bar', SMITH_CHOICES(), smithBar(g))}
        ${has(g, 'ez-bar') ? `<div class="field"><span>EZ bar (${u})</span>${kitChips('gym-val', 'ezBar', [...EZ_CHOICES().map((x) => [x, toDisp(x)]), ['fixed', 'Fixed bars']], ezFixed(g) ? 'fixed' : ezBar(g), { match: (a, b) => String(a) === String(b) || Math.abs(a - b) < 0.001 })}</div>` : ''}
        ${f('trap-bar', 'Trap bar', TRAP_CHOICES(), g.trapBar ?? unitLoads().trapBar)}
        ${f('safety-bar', 'Safety squat bar', SSB_CHOICES(), g.ssbBar ?? unitLoads().ssbBar)}`);
    }
    if (v === 'db') {
      const fine = u === 'kg' ? [[0, 'None'], [lbOfKg(10), 'To 10 kg'], [lbOfKg(20), 'To 20 kg']] : [[0, 'None'], [15, 'To 15 lb'], [25, 'To 25 lb']];
      const canFine = (g.dbStep || 5) >= (u === 'kg' ? lbOfKg(2) : 5) - 0.001;
      return ctx.openSheet(`<h2>Dumbbells</h2>
        ${has(g, 'dumbbells') ? `<div class="list-group">
          <div class="list-row"><span class="grow">Lightest</span>${rowVal(wt(dbWeights(g)[0] || 0), 'num')}${steps('gym-db', 'dbMin', 'weight')}</div>
          <div class="list-row"><span class="grow">Heaviest</span>${rowVal(wt(g.dbMax), 'num')}${steps('gym-db', 'dbMax', 'weight')}</div>
        </div>
        <div class="field"><span>Jumps</span>${seg('gym-val', 'dbStep', DB_STEP_CHOICES().map((x) => [x, wt(x)]), g.dbStep, { label: 'Jumps' })}</div>
        ${canFine ? `<div class="field"><span>Smaller jumps for light weights</span>${seg('gym-fine', null, fine, g.dbFine ? g.dbFineTo : 0, { label: 'Smaller jumps for light weights' })}</div>` : ''}
        <p class="muted small">${dbText(g)}</p>` : ''}
        ${toggle('dumbbells', 'This gym has dumbbells', 'This gym has no dumbbells')}`);
    }
    if (v === 'kb') {
      return ctx.openSheet(`<h2>Kettlebells</h2>
        ${has(g, 'kettlebell') ? `<div class="field"><span>Sizes (${u})</span>${valChips('kbList', KB_CHOICES(), kbOf(g), true, 'gym-kb')}</div>` : ''}
        ${toggle('kettlebell', 'This gym has kettlebells', 'This gym has no kettlebells')}`);
    }
    if (v === 'stacks') {
      const items = MACHINE_KEYS.filter((k) => has(g, k));
      const shown = ui.gymStacksAll ? items : items.slice(0, 6);
      return ctx.openSheet(`<h2>Machines and cables</h2>
        <div class="field"><span>Usual step (${u})</span>${valChips('machineStep', MACHINE_STEP_CHOICES(), g.machineStep)}</div>
        <h3 class="sheet-h">Each machine</h3>
        <div class="list-group">${shown.map((k) => navRow('gym-stack', k, GEAR_NAMES[k], stackText(g.stacks?.[k]) || 'Usual step')).join('')}
          ${shown.length < items.length ? `<button class="list-row" data-a="gym-stacks-all"><span class="grow">Show all ${items.length}</span>${icon('down', 'chev')}</button>` : ''}</div>`);
    }
    if (v.startsWith('stack:')) {
      const k = v.slice(6), s = g.stacks?.[k];
      const cur = s || { first: g.machineStep, step: g.machineStep, max: u === 'kg' ? lbOfKg(100) : 200, adds: [] };
      return ctx.openSheet(`<h2>${GEAR_NAMES[k]}</h2>
        <button class="bld-pk-back" data-a="gym-load" data-v="stacks">${icon('left')}<span>Machines and cables</span></button>
        <div class="list-group">
          <div class="list-row"><span class="grow">First plate</span>${rowVal(wt(cur.first || cur.step), 'num')}${steps('gym-stk', 'first', 'weight')}</div>
          <div class="list-row"><span class="grow">Top of the stack</span>${rowVal(wt(cur.max), 'num')}${steps('gym-stk', 'max', 'weight')}</div>
        </div>
        <div class="field"><span>Each plate (${u})</span>${valChips('step', MACHINE_STEP_CHOICES(), cur.step, false, 'gym-stk-set')}</div>
        <div class="field"><span>Add-on weights (${u})</span>${valChips('adds', ADD_ONS(), cur.adds || [], true, 'gym-stk-add')}</div>
        ${s ? `<div class="list-group"><button class="list-row" data-a="gym-stk-reset" data-k="${k}"><span class="grow">Use the usual step</span></button></div>` : ''}`);
    }
    if (v === 'equip') {
      const rows = Object.values(GEAR).map((grp) => `<h3 class="list-h">${grp.name}</h3>${Object.entries(grp.items).map(([k, name]) => `<button class="list-row" data-a="gym-gear" data-k="${k}" aria-pressed="${has(g, k) && !isUnsure(g, k)}"><span class="grow">${name}</span>${isUnsure(g, k) ? rowVal('Not sure', 'warn') : has(g, k) ? icon('check', 'chev') : rowVal('Not here')}</button>`).join('')}`).join('');
      return ctx.openSheet(`<h2>Equipment</h2>
        <input class="search list-filter" type="search" placeholder="Search equipment" data-filter="#gear-list" autocomplete="off" enterkeyhint="search" aria-label="Search equipment">
        <div class="list-group" id="gear-list">${rows}</div>`);
    }
    if (v === 'unavail') {
      return ctx.openSheet(`<h2>Exercises not here</h2><div class="list-group">${g.unavailable.map((exId) => `<div class="list-row"><span class="grow">${esc(ctx.db.exercises[exId]?.name || exId)}</span><button class="mini" data-a="gym-unblock" data-id="${exId}">Available</button></div>`).join('')}</div>`);
    }
  }
  const refreshGym = () => { ctx.persist(); ctx.render(); if (ui.gymSheet) gymSheet(ui.gymSheet); };

  // ---------- Gym walkthrough ----------
  const SETUP_STEPS = ['preset', ...Object.keys(GEAR)];
  const PRESET_LINE = {
    full: 'Racks, plates, heavy dumbbells, cables and most machines',
    budget: 'Smith machines, lighter dumbbells and pin-loaded machines',
    home: 'A rack, a barbell and plates, a bench and dumbbells',
    hotel: 'Light dumbbells, maybe a cable machine, and cardio',
    none: 'Your body weight',
  };
  function openSetup() {
    const s = ui.gymSetup, d = s.draft, i = s.step, last = i === SETUP_STEPS.length - 1;
    const key = SETUP_STEPS[i];
    const bar = `<p class="gs-count">${i + 1} of ${SETUP_STEPS.length}</p><div class="gs-bar" aria-hidden="true">${SETUP_STEPS.map((_, j) => `<span${j <= i ? ' class="on"' : ''}></span>`).join('')}</div>`;
    const next = last ? 'Save gym' : `Next: ${GEAR[SETUP_STEPS[i + 1]].name.toLowerCase()}`;
    const foot = `<div class="gs-foot"><button class="btn primary block big" data-a="gs-next">${next}</button>${i ? `<div class="gs-sub"><button class="btn plain" data-a="gs-back">Back</button>${last ? '' : '<button class="btn plain" data-a="gs-save">Save and finish</button>'}</div>` : ''}</div>`;
    if (key === 'preset') {
      return ctx.openSheet(`<h2>Where do you train?</h2>${bar}
        <div class="list-group">${Object.entries(PRESETS).map(([k, p]) => `<button class="list-row" data-a="gs-preset" data-v="${k}" aria-pressed="${d.preset === k}"><span class="grow"><b>${p.name}</b><span class="pick-sub">${PRESET_LINE[k]}</span></span>${d.preset === k ? icon('check', 'chev') : ''}</button>`).join('')}</div>${foot}`);
    }
    const state = (k) => ((d.unsure || []).includes(k) ? 'u' : (d.missing || []).includes(k) ? 'n' : 'y');
    return ctx.openSheet(`<h2>${GEAR[key].name}</h2>${bar}
      <div class="list-group">${Object.entries(GEAR[key].items).map(([k, name]) => `<div class="list-row gs-row"><span class="grow">${name}</span>${seg('gs-item', k, [['y', 'Yes'], ['n', 'No'], ['u', 'Not sure']], state(k), { label: name })}</div>`).join('')}</div>${foot}`);
  }
  function saveSetup() {
    const s = ui.gymSetup, g = ctx.db.gyms.find((x) => x.id === s.id);
    if (!g) return;
    const { id: _i, name: _n, unavailable: _u, ...keep } = s.draft;
    Object.assign(g, keep, { setup: true });
    ui.gymSetup = null;
    ctx.persist(); ctx.closeSheet(); ctx.render(); ctx.toast(`${g.name} saved.`);
  }
  function startSetup(id) {
    const g = ctx.db.gyms.find((x) => x.id === id);
    if (!g) return;
    ui.gymEdit = id; ui.gymSheet = null;
    ui.gymSetup = { id, step: 0, draft: JSON.parse(JSON.stringify(g)) };
    openSetup();
  }
  const ui = ctx.ui;

  // ---------- Data & security ----------

  function dataCard() {
    const db = ctx.db;
    const last = db.settings.lastBackupAt;
    setTimeout(async () => {
      const el = $('#storage-status');
      if (!el) return;
      const s = await storageInfo();
      const mb = (x) => (x / 1048576).toFixed(1);
      el.textContent = `Stored on this device in two copies${s.usage != null ? ` (${mb(s.usage)} MB)` : ''}. ${s.persisted ? 'Protected from automatic clearing.' : 'The browser may clear it if storage runs low.'}`;
    });
    const chev = icon('right', 'chev');
    return `<div class="card">
      <div class="kv-list"><div class="kv"><span>Last backup</span><b>${last ? ctx.fmtDate(todayStr(new Date(last))) : 'Never'}</b></div></div>
      <p class="muted small" id="storage-status">Checking storage…</p>
      <label class="toggle"><input type="checkbox" data-a="set-backup-remind" ${db.settings.backupReminder ? 'checked' : ''}><span>Remind me to back up weekly</span></label>
      <label class="toggle"><input type="checkbox" id="bk-photos"><span>Include progress photos in backups</span></label>
      <button class="btn primary block" data-a="quick-backup">Back up</button>
      ${savedPass() ? '<p class="muted small">Passphrase remembered on this device for one-tap backups. <button class="text-btn inline" data-a="forget-pass">Forget it</button></p>' : ''}
    </div>
    <div class="list-group">
      <button class="list-row" data-a="export-json"><span class="grow">Export plain backup</span>${chev}</button>
      <button class="list-row" data-a="export-csv"><span class="grow">Export history as CSV</span>${chev}</button>
      <label class="list-row"><span class="grow">Check a backup file</span>${chev}<input id="check-file" type="file" accept="application/json,.json" hidden></label>
      <label class="list-row"><span class="grow">Import a backup</span>${chev}<input id="import-file" type="file" accept="application/json,.json" hidden></label>
      <label class="list-row"><span class="grow">Import from Strong, Hevy or Fitbod<span class="pick-sub">Your workout history from their CSV export</span></span>${chev}<input id="apps-file" type="file" accept=".csv,text/csv" hidden></label>
      <label class="list-row"><span class="grow">Import runs, rides and swims<span class="pick-sub">Strava, Garmin, Runkeeper, Apple Health, or GPX and TCX files</span></span>${chev}<input id="act-file" type="file" accept=".csv,.gpx,.tcx,.xml,text/csv,application/xml,text/xml" multiple hidden></label>
      <button class="list-row" data-a="snapshots"><span class="grow">Restore an automatic snapshot</span>${chev}</button>
      <button class="list-row" data-a="persist-req"><span class="grow">Keep data permanently</span>${chev}</button>
    </div>
    <p class="muted small pad">Everything stays on this device. Encrypted backups use AES-256 with your passphrase. Keep it somewhere safe. It can't be recovered. A snapshot is kept each day for a week, before every import, erase or plan change, and before each app update changes how data is stored. Saves that would erase most of your history are blocked.</p>`;
  }

  function backupBanner() {
    const db = ctx.db;
    const s = db.settings;
    if (!s.backupReminder || db.sessions.length < 3) return '';
    const last = s.lastBackupAt || 0;
    const snooze = s.backupSnoozeUntil || 0;
    if (Date.now() - last < 7 * 86400000 || Date.now() < snooze) return '';
    const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    return `<div class="slim-banner" role="status"><span class="grow"><b>Back up your data</b><span class="pick-sub">${days ? `Last backup ${days} days ago` : 'No backup yet'}. Or turn on cloud backup in Settings</span></span>
      <button class="btn sm primary" data-a="quick-backup">Back up</button><button class="icon-btn subtle" data-a="backup-snooze" aria-label="Remind me later">${icon('x')}</button></div>`;
  }

  async function backupPayload(withPhotos) {
    const db = ctx.db;
    const extra = {};
    if (withPhotos) {
      extra.photoData = [];
      for (const p of db.photos) {
        const blob = await getPhoto(p.id).catch(() => null);
        if (!blob) continue;
        const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
        extra.photoData.push({ id: p.id, dataUrl });
      }
    }
    return exportJson(db, extra);
  }

  function markBackedUp() { ctx.db.settings.lastBackupAt = Date.now(); ctx.persist(); }

  // The backup passphrase can be remembered on this device for one-tap backups. It's kept outside
  // the data record (so it's never inside a backup); the data on the phone is unencrypted anyway,
  // so remembering it doesn't weaken anything — it protects the copies that leave the phone.
  const PASS_KEY = 'lift.bkpass';
  const savedPass = () => { try { return localStorage.getItem(PASS_KEY) || ''; } catch { return ''; } };
  const setSavedPass = (p) => { try { p ? localStorage.setItem(PASS_KEY, p) : localStorage.removeItem(PASS_KEY); } catch {} };

  async function encryptedBackup(pass, withPhotos) {
    ctx.toast('Encrypting…');
    const text = await encryptText(await backupPayload(withPhotos), pass);
    const ok = await download(`lift-backup-${todayStr()}.enc.json`, text, 'application/json');
    if (ok) { markBackedUp(); ctx.toast('Backup saved.'); ctx.render(); }
    return ok;
  }

  // Shown on the finished-workout screen when the last backup is more than a day old.
  function summaryBackupCard() {
    const last = ctx.db.settings.lastBackupAt || 0;
    if (Date.now() - last < 20 * 3600000) return '';
    const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    return `<div class="card backup-card"><div class="row between">
      <div><b>Back up this workout</b><p class="muted small">${days == null ? 'No backup yet.' : days === 0 ? 'Last backup earlier today.' : `Last backup ${days} ${days === 1 ? 'day' : 'days'} ago.`} Save a copy to iCloud Drive in Files.</p></div>
      <button class="btn sm primary" data-a="quick-backup">Back up</button></div></div>`;
  }

  // Opens a backup file and reports what's in it, without changing anything.
  async function checkBackup(text, pass) {
    let data = parseBackup(text);
    if (isEncrypted(data)) {
      const p = pass ?? savedPass();
      try { data = parseBackup(await decryptText(data, p)); } catch {
        pendingCheck = text;
        ctx.openSheet(`<h2>Check an encrypted backup</h2>
          <div class="field"><span>Passphrase</span><input id="chk-pass" type="password" autocomplete="current-password"></div>
          <button class="btn primary block big" data-a="check-decrypt">Check</button>
          <button class="btn block" data-a="close-sheet">Cancel</button>`);
        if (p && pass != null) ctx.toast('That passphrase doesn\'t open this file.');
        return;
      }
    }
    const when = data.exportedAt ? new Date(data.exportedAt).toLocaleString() : 'unknown date';
    const { db: d, photos } = importData(JSON.parse(JSON.stringify(data)));
    const last = d.sessions.at(-1);
    ctx.openSheet(`<h2>Backup is good</h2>
      <p class="muted small">This file opens and passes every check. Nothing on this phone was changed.</p>
      <div class="kv-list">
        <div class="kv"><span>Saved</span><b>${esc(when)}</b></div>
        <div class="kv"><span>Workouts</span><b>${d.sessions.length}${last ? `, last ${ctx.fmtDate(last.date)}` : ''}</b></div>
        <div class="kv"><span>Cardio sessions</span><b>${d.cardio.length}</b></div>
        <div class="kv"><span>Food entries</span><b>${d.foodLog.length}</b></div>
        <div class="kv"><span>Body weight entries</span><b>${d.bodyweight.length}</b></div>
        <div class="kv"><span>Progress photos</span><b>${photos.length}</b></div>
      </div>
      <button class="btn block" data-a="close-sheet">Done</button>`);
  }
  let pendingCheck = null;

  async function doImport(text) {
    let data = parseBackup(text);
    if (isEncrypted(data)) {
      pendingImport = data;
      ctx.openSheet(`<h2>Encrypted backup</h2>
        <div class="field"><span>Passphrase</span><input id="imp-pass" type="password" autocomplete="current-password"></div>
        <button class="btn primary block big" data-a="import-decrypt">Unlock and restore</button>
        <button class="btn block" data-a="close-sheet">Cancel</button>`);
      return;
    }
    await finishImport(data);
  }

  async function finishImport(data) {
    const { db: next, photos } = importData(data);
    if (!(await ctx.ask(`Replace all data with this backup (${next.sessions.length} workouts, ${next.foodLog.length} food entries)? A snapshot of your current data is kept.`, 'Replace', true))) return;
    await safetySnapshot(ctx.db, 'Before import');
    for (const p of photos) {
      try { const blob = await (await fetch(p.dataUrl)).blob(); await putPhoto(p.id, blob); } catch {}
    }
    ctx.replaceDb(next);
    ctx.toast('Backup restored.');
  }

  const actions = {
    pref: (d) => {
      const db = ctx.db;
      db.exPrefs[d.id] = d.v || undefined;
      if (!db.exPrefs[d.id]) delete db.exPrefs[d.id];
      ctx.persist(); ctx.render(); ctx.reSheet?.();
    },
    unavail: (d) => {
      const g = activeGym(ctx.db);
      g.unavailable = g.unavailable.includes(d.id) ? g.unavailable.filter((x) => x !== d.id) : [...g.unavailable, d.id];
      ctx.persist(); ctx.render(); ctx.reSheet?.();
    },
    'ms-save': () => {
      const db = ctx.db;
      const m = { date: todayStr() };
      for (const k of Object.keys(MEASURES)) { const v = ctx.num(`ms-${k}`); if (v) m[k] = v; }
      if (Object.keys(m).length === 1) return ctx.toast('Enter at least one measurement.');
      db.measurements = db.measurements.filter((x) => x.date !== m.date).concat(m);
      ctx.persist(); ctx.render(); ctx.toast('Measurements saved.');
    },
    'ms-del': (d) => { ctx.db.measurements = ctx.db.measurements.filter((x) => x.date !== d.date); ctx.persist(); ctx.render(); },
    'photo-open': async (d) => {
      const p = ctx.db.photos.find((x) => x.id === d.id);
      ctx.openSheet(`<h2>${ctx.fmtDate(p.date)}</h2><img class="photo-full" src="${await photoUrl(p.id)}" alt="Progress photo">
        <button class="btn danger block" data-a="photo-del" data-id="${p.id}">Delete photo</button><button class="btn block" data-a="close-sheet">Close</button>`);
    },
    'photo-compare': async () => {
      const ps = [...ctx.db.photos].sort((a, b) => a.date.localeCompare(b.date));
      const a = ps[0]; const b = ps[ps.length - 1];
      ctx.openSheet(`<h2>Then and now</h2><div class="compare"><figure><img src="${await photoUrl(a.id)}" alt=""><figcaption>${ctx.fmtDate(a.date)}</figcaption></figure>
        <figure><img src="${await photoUrl(b.id)}" alt=""><figcaption>${ctx.fmtDate(b.date)}</figcaption></figure></div><button class="btn block" data-a="close-sheet">Close</button>`);
    },
    'photo-del': async (d) => {
      if (!(await ctx.ask('Delete this photo?', 'Delete', true))) return;
      await deletePhoto(d.id).catch(() => {});
      ctx.db.photos = ctx.db.photos.filter((x) => x.id !== d.id);
      photoUrls.delete(d.id);
      ctx.persist(); ctx.closeSheet(); ctx.render();
    },
    'gym-use': (d) => { ctx.db.settings.activeGym = d.id; ctx.persist(); ctx.render(); },
    'gym-add': () => {
      const name = prompt('Name this gym', `Gym ${ctx.db.gyms.length + 1}`);
      if (!name) return;
      const g = { ...defaultGym(`gym-${Date.now().toString(36)}`, name.trim()) };
      ctx.db.gyms.push(g); ctx.db.settings.activeGym = g.id; ctx.persist(); ctx.render(); startSetup(g.id);
    },
    'gym-rename': () => {
      const g = activeGym(ctx.db);
      const name = prompt('Rename this gym', g.name);
      if (!name?.trim()) return;
      g.name = name.trim(); ctx.persist(); ctx.render();
    },
    'gym-setup': (d) => startSetup(d.id),
    'gym-load': (d) => { if (d.v !== 'stacks') ui.gymStacksAll = false; gymSheet(d.v); },
    'gym-stacks-all': () => { ui.gymStacksAll = true; gymSheet('stacks'); },
    'gym-stack': (d) => gymSheet(`stack:${d.v}`),
    'gym-sure': (d) => {
      const g = gymOf();
      g.unsure = (g.unsure || []).filter((k) => k !== d.k);
      if (d.v === '0') g.missing = [...new Set([...(g.missing || []), d.k])];
      ctx.persist(); ctx.render();
    },
    // Equipment list: tapping flips between there and not there. Not sure becomes there.
    'gym-gear': (d) => {
      const g = gymOf();
      const miss = new Set(g.missing || []);
      if ((g.unsure || []).includes(d.k)) g.unsure = g.unsure.filter((k) => k !== d.k);
      else if (miss.has(d.k)) miss.delete(d.k); else miss.add(d.k);
      g.missing = [...miss]; ctx.haptic?.(); refreshGym();
    },
    'gym-val': (d) => {
      const g = gymOf();
      const v = Number.isNaN(+d.v) ? d.v : +d.v;
      g[d.k] = v;
      if (d.k === 'dbStep' && g.dbFine) { if (v < (wUnit() === 'kg' ? lbOfKg(2) : 5) - 0.001) { delete g.dbFine; delete g.dbFineTo; } else g.dbFine = v / 2; }
      refreshGym();
    },
    'gym-fine': (d) => {
      const g = gymOf();
      if (+d.v) { g.dbFine = (g.dbStep || 5) / 2; g.dbFineTo = +d.v; } else { delete g.dbFine; delete g.dbFineTo; }
      refreshGym();
    },
    'gym-db': (d) => {
      const g = gymOf(), step = g.dbStep || 5, dir = +d.d;
      if (d.k === 'dbMin') g.dbMin = Math.max(step / 2, Math.min(g.dbMax - step, (dbWeights(g)[0] || step) + dir * step));
      else g.dbMax = Math.max((dbWeights(g)[0] || step) + step, Math.min(wUnit() === 'kg' ? lbOfKg(100) : 200, g.dbMax + dir * step));
      refreshGym();
    },
    'gym-kb': (d) => {
      const g = gymOf(), v = +d.v;
      const list = kbOf(g);
      const hit = list.findIndex((x) => Math.abs(x - v) < 0.001);
      if (hit >= 0) list.splice(hit, 1); else list.push(v);
      g.kbList = list.sort((a, b) => a - b);
      refreshGym();
    },
    'gym-pairs': (d) => {
      const g = gymOf(), p = +d.k;
      const i = PAIRS.indexOf(pairsOf(g, p));
      const n = PAIRS[Math.max(0, Math.min(PAIRS.length - 1, (i < 0 ? 0 : i) + +d.d))];
      g.plates = g.plates.filter((x) => Math.abs(x - p) > 0.001);
      g.platePairs = { ...(g.platePairs || {}) }; delete g.platePairs[p];
      if (n) { g.plates.push(p); g.plates.sort((a, b) => b - a); if (n !== Infinity) g.platePairs[p] = n; }
      if (!Object.keys(g.platePairs).length) delete g.platePairs;
      refreshGym();
    },
    // One machine's stack: first plate, top, plate size and add-on weights.
    ...Object.fromEntries(['gym-stk', 'gym-stk-set', 'gym-stk-add'].map((a) => [a, (d) => {
      const g = gymOf(), k = ui.gymSheet.slice(6);
      g.stacks = { ...(g.stacks || {}) };
      const s = g.stacks[k] ||= { first: g.machineStep, step: g.machineStep, max: wUnit() === 'kg' ? lbOfKg(100) : 200, adds: [] };
      if (a === 'gym-stk') { const dir = +d.d; if (d.k === 'first') s.first = Math.max(s.step, Math.min(s.max, (s.first || s.step) + dir * s.step)); else s.max = Math.max((s.first || s.step) + s.step, s.max + dir * s.step * (s.max >= 100 ? 2 : 1)); }
      if (a === 'gym-stk-set') s.step = +d.v;
      if (a === 'gym-stk-add') { const v = +d.v; s.adds = (s.adds || []).some((x) => Math.abs(x - v) < 0.001) ? s.adds.filter((x) => Math.abs(x - v) > 0.001) : [...(s.adds || []), v].sort((x, y) => x - y); }
      refreshGym();
    }])),
    'gym-stk-reset': (d) => { const g = gymOf(); if (g.stacks) delete g.stacks[d.k]; gymSheet('stacks'); ctx.persist(); ctx.render(); },
    'gym-unblock': (d) => { const g = gymOf(); g.unavailable = g.unavailable.filter((x) => x !== d.id); ctx.persist(); ctx.render(); if (g.unavailable.length) gymSheet('unavail'); else ctx.closeSheet(); },
    'gym-del': async (d) => {
      if (!(await ctx.ask('Delete this gym?', 'Delete', true))) return;
      ctx.db.gyms = ctx.db.gyms.filter((x) => x.id !== d.id);
      ctx.db.settings.activeGym = ctx.db.gyms[0].id;
      ctx.persist(); ctx.render();
    },
    // Walkthrough.
    'gs-preset': (d) => { const s = ui.gymSetup; s.draft = withPreset(s.draft, d.v); openSetup(); },
    'gs-item': (d) => {
      const dr = ui.gymSetup.draft;
      dr.missing = (dr.missing || []).filter((k) => k !== d.k);
      dr.unsure = (dr.unsure || []).filter((k) => k !== d.k);
      if (d.v === 'n') dr.missing.push(d.k);
      if (d.v === 'u') dr.unsure.push(d.k);
      openSetup();
    },
    'gs-back': () => { ui.gymSetup.step = Math.max(0, ui.gymSetup.step - 1); openSetup(); },
    'gs-next': () => { const s = ui.gymSetup; if (s.step >= SETUP_STEPS.length - 1) return saveSetup(); s.step += 1; openSetup(); },
    'gs-save': () => saveSetup(),
    'set-warmups': (d, el) => { ctx.db.settings.warmups = el.checked; ctx.persist(); },
    'set-ramp': (d, el) => { ctx.db.settings.rampEffort = el.checked; ctx.persist(); },
    'set-backup-remind': (d, el) => { ctx.db.settings.backupReminder = el.checked; ctx.persist(); },
    'backup-snooze': () => { ctx.db.settings.backupSnoozeUntil = Date.now() + 3 * 86400000; ctx.persist(); ctx.render(); },
    'export-json': async () => {
      const text = await backupPayload($('#bk-photos')?.checked);
      if (await download(`lift-backup-${todayStr()}.json`, text, 'application/json')) markBackedUp();
    },
    'export-csv': () => download(`lift-history-${todayStr()}.csv`, exportCsv(ctx.db), 'text/csv'),
    'quick-backup': () => {
      if (!cryptoAvailable()) return ctx.toast('Encryption needs the app served over https.');
      const p = savedPass();
      if (p) return encryptedBackup(p, $('#bk-photos')?.checked || false);
      return actions['export-enc']();
    },
    'forget-pass': () => { setSavedPass(''); ctx.toast('Passphrase forgotten on this device.'); ctx.render(); },
    'check-decrypt': async () => {
      const p = $('#chk-pass').value;
      ctx.closeSheet();
      try { await checkBackup(pendingCheck, p); } catch (e) { ctx.toast(e.message || 'That file could not be read.'); }
    },
    'export-enc': () => {
      if (!cryptoAvailable()) return ctx.toast('Encryption needs the app served over https.');
      ui.bkPhotos = $('#bk-photos')?.checked || false;
      ctx.openSheet(`<h2>Encrypted backup</h2>
        <p class="muted small">Choose a passphrase. Without it nobody can open the backup, including you, so keep it somewhere safe.</p>
        <div class="field"><span>Passphrase (8+ characters)</span><input id="enc-pass" type="password" autocomplete="new-password"></div>
        <div class="field"><span>Repeat passphrase</span><input id="enc-pass2" type="password" autocomplete="new-password"></div>
        <label class="toggle"><input type="checkbox" id="enc-remember" checked><span>Remember on this device for one-tap backups</span></label>
        <button class="btn primary block big" data-a="export-enc-go">Encrypt and save</button>
        <button class="btn block" data-a="close-sheet">Cancel</button>`);
    },
    'export-enc-go': async () => {
      const a = $('#enc-pass').value;
      if (a.length < 8) return ctx.toast('Use at least 8 characters.');
      if (a !== $('#enc-pass2').value) return ctx.toast('Passphrases don\'t match.');
      if ($('#enc-remember')?.checked) setSavedPass(a);
      ctx.closeSheet();
      await encryptedBackup(a, ui.bkPhotos);
    },
    'import-decrypt': async () => {
      try {
        const text = await decryptText(pendingImport, $('#imp-pass').value);
        ctx.closeSheet();
        await finishImport(parseBackup(text));
      } catch (e) { ctx.toast(e.message); }
    },
    snapshots: async () => {
      const list = await listSnapshots();
      ctx.openSheet(`<h2>Automatic snapshots</h2>
        <p class="muted small">Copies of all your data kept on this device. Restoring replaces current data (a snapshot of it is kept first).</p>
        ${list.map((s) => `<div class="list-row"><span class="grow"><b>${esc(s.label)}</b><span class="pick-sub">${new Date(s.ts).toLocaleString()}, ${(s.size / 1024).toFixed(0)} KB</span></span><button class="mini" data-a="snap-restore" data-key="${esc(s.key)}">Restore</button></div>`).join('') || '<p class="muted small">No snapshots yet. One is taken each day you open the app.</p>'}
        <button class="btn block" data-a="close-sheet">Close</button>`);
    },
    'snap-restore': async (d) => {
      if (!(await ctx.ask('Restore this snapshot? Your current data is snapshotted first.', 'Restore'))) return;
      const next = await readSnapshot(d.key);
      if (ctx.db) await safetySnapshot(ctx.db, 'Before snapshot restore');
      ctx.closeSheet(); ctx.replaceDb(next); ctx.toast('Snapshot restored.');
    },
    'persist-req': async () => {
      const ok = await requestPersistence();
      ctx.toast(ok ? 'Done. This phone will keep your data.' : 'The browser declined. Keep it on your Home Screen and back up regularly.');
      ctx.render();
    },
    'act-unit': (d) => { if (!actImport) return; actImport.unit = d.v; actImportSheet(); },
    'act-paces': (d, el) => { if (actImport) actImport.usePaces = el.checked; },
    'act-import': () => {
      if (!actImport?.plan) return;
      const db = ctx.db;
      safetySnapshot(db, 'Before importing activities');
      const n = applyActivities(db, actImport.plan.fresh);
      const best = actImport.plan.best;
      const ev = db.event;
      let paces = '';
      if (actImport.usePaces && best && ev?.type === 'race') {
        ev.vdotNow = best.vdot; ev.vdotGoal = Math.max(ev.vdotGoal || 0, best.vdot);
        ev.trials = [...(ev.trials || []), { date: best.date, m: Math.round(best.distM), sec: Math.round(best.sec), vdot: Math.round(best.vdot * 10) / 10, imported: true }];
        paces = ' Race paces updated.';
      }
      actImport = null;
      ctx.persist(); ctx.closeSheet(); ctx.render();
      ctx.toast(`Imported ${n} ${n === 1 ? 'activity' : 'activities'}.${paces}`);
    },
    'apps-unit': (d) => { if (!appImport) return; appImport.unit = d.v; appImportSheet(); },
    'apps-import': async () => {
      if (!appImport?.plan) return;
      await safetySnapshot(ctx.db, 'Before importing workouts');
      const n = applyImport(ctx.db, appImport.plan, APP_NAMES[appImport.format]);
      seedFromHistory(ctx.db); // lifts you've done start from your last workout, not a guess
      appImport = null;
      ctx.persist(); ctx.closeSheet(); ctx.render(); ctx.toast(`Imported ${n} workouts.`);
    },
    'reset-all': async () => {
      const signedIn = !!account();
      if (!(await ctx.ask(`Erase all data on this device? A snapshot is kept, but export a backup first.${signedIn ? ' This phone is also signed out of your account. The data in your account stays as it is.' : ''}`, 'Erase', true))) return;
      if (!(await ctx.ask('Really erase everything?', 'Erase everything', true))) return;
      await safetySnapshot(ctx.db, 'Before erase');
      // Signed out first, so the erase isn't synced to the account and the other phones.
      if (signedIn) { await signOut(); resetSyncState(); try { localStorage.removeItem('lift.sync.pending'); } catch {} }
      ctx.replaceDb(freshDb());
    },
  };

  // ---------- Import runs, rides and swims ----------
  let actImport = null; // { files: [{ name, format, text }], unit, usePaces }
  // Apple Health's export.xml can be hundreds of MB: read it in pieces and keep only workout records.
  async function readHealthWorkouts(file) {
    const reader = file.stream().getReader();
    const dec = new TextDecoder();
    let buf = ''; const tags = [];
    for (;;) {
      const { value, done } = await reader.read();
      buf += dec.decode(value || new Uint8Array(), { stream: !done });
      let m; const re = /<Workout\s[^>]*?>/g; let last = 0;
      while ((m = re.exec(buf))) { tags.push(m[0]); last = re.lastIndex; }
      const open = buf.lastIndexOf('<Workout ');
      buf = open > last ? buf.slice(open) : buf.slice(-200);
      if (done) break;
    }
    return tags.join('\n');
  }
  function actImportSheet() {
    const db = ctx.db;
    const garmin = actImport.files.some((f) => f.format === 'garmin');
    const list = actImport.files.flatMap((f) => readActivities(f.format, f.text, { unit: actImport.unit, name: f.name }));
    const plan = planActivities(db, list);
    actImport.plan = plan;
    const ev = db.event?.type === 'race' && db.event.sport !== 'bike' ? db.event : null;
    const better = ev && plan.best && (!ev.vdotNow || plan.best.vdot > ev.vdotNow + 0.3);
    if (actImport.usePaces == null) actImport.usePaces = !!better;
    const metric = wUnit() === 'kg';
    const label = { run: 'Runs', bike: 'Rides', swim: 'Swims', walk: 'Walks and hikes', row: 'Rows' };
    ctx.openSheet(`<h2>Import activities</h2>
      <p class="muted small">From ${[...new Set(actImport.files.map((f) => ACTIVITY_SOURCES[f.format]))].join(', ')}.</p>
      <div class="kv-list">
        ${Object.entries(plan.counts).map(([k, n]) => `<div class="kv"><span>${label[k] || k}</span><b>${n}</b></div>`).join('') || '<div class="kv"><span>New activities</span><b>0</b></div>'}
        ${plan.from ? `<div class="kv"><span>Dates</span><b>${monthYear(plan.from)} to ${monthYear(plan.to)}</b></div>` : ''}
        ${plan.skipped ? `<div class="kv"><span>Already logged</span><b>${plan.skipped}</b></div>` : ''}
      </div>
      ${garmin ? `<div class="field"><span>Distances in the Garmin file are in</span><div class="segmented small-seg">${[['mi', 'Miles'], ['km', 'Kilometers']].map(([u, l]) => `<button class="${(actImport.unit || 'mi') === u ? 'on' : ''}" data-a="act-unit" data-v="${u}">${l}</button>`).join('')}</div></div>` : ''}
      ${plan.best ? `<p class="small">Best recent run: ${fmtDist(plan.best.distM, metric)} in ${fmtDur(plan.best.sec)} on ${ctx.fmtDate(plan.best.date)}.</p>` : ''}
      ${better ? `<label class="toggle"><input type="checkbox" data-a="act-paces" ${actImport.usePaces ? 'checked' : ''}><span>Use it to update your race paces<span class="pick-sub">Your plan's paces come from your best recent effort.</span></span></label>` : ''}
      <p class="muted small">Activities go into your cardio log. Race plans count them as done, and calories and recovery include them.</p>
      <button class="btn primary block big" data-a="act-import" ${plan.fresh.length ? '' : 'disabled'}>Import ${plan.fresh.length} ${plan.fresh.length === 1 ? 'activity' : 'activities'}</button>`);
  }

  // ---------- Import from Strong, Hevy or Fitbod ----------
  const APP_NAMES = { strong: 'Strong', hevy: 'Hevy', fitbod: 'FitBod' };
  const monthYear = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  let appImport = null; // { rows, format, unit }
  function appImportSheet() {
    const db = ctx.db;
    const { rows, format } = appImport;
    const unit = appImport.unit || (format === 'strong' ? db.settings.units || 'lb' : null);
    const workouts = readWorkouts(rows, format, unit || 'lb');
    const plan = planImport(db, workouts, format);
    appImport.plan = plan; appImport.unit = unit;
    const src = APP_NAMES[format];
    const first = plan.workouts[0]?.date; const last = plan.workouts[plan.workouts.length - 1]?.date;
    ctx.openSheet(`<h2>Import from ${src}</h2>
      <div class="kv-list">
        <div class="kv"><span>Workouts</span><b>${plan.workouts.length}${first ? `, ${monthYear(first)} to ${monthYear(last)}` : ''}</b></div>
        <div class="kv"><span>Exercises matched</span><b>${plan.names.length - plan.unmatched.length} of ${plan.names.length}</b></div>
        ${plan.skipped ? `<div class="kv"><span>Already imported</span><b>${plan.skipped}</b></div>` : ''}
        ${plan.overlap ? `<div class="kv"><span>Skipped, day already logged here</span><b>${plan.overlap}</b></div>` : ''}
      </div>
      ${format === 'strong' ? `<div class="field"><span>Weights in the file are in</span><div class="segmented small-seg">${['lb', 'kg'].map((u) => `<button class="${unit === u ? 'on' : ''}" data-a="apps-unit" data-v="${u}">${u === 'lb' ? 'Pounds' : 'Kilograms'}</button>`).join('')}</div><p class="muted small">Strong doesn't say which, so pick what you used there.</p></div>` : ''}
      ${plan.unmatched.length ? `<p class="small">Added as your own exercises: ${ctx.esc(plan.unmatched.slice(0, 8).join(', '))}${plan.unmatched.length > 8 ? ` and ${plan.unmatched.length - 8} more` : ''}.</p>` : ''}
      <p class="muted small">History, charts, records and strength standards include imported workouts. Your plan and targets don't change. A snapshot is kept first.</p>
      <button class="btn primary block big" data-a="apps-import" ${plan.workouts.length ? '' : 'disabled'}>Import ${plan.workouts.length} workouts</button>`);
  }

  async function onChange(e) {
    const el = e.target;
    if (el.id === 'act-file' && el.files.length) {
      try {
        const files = [];
        for (const f of el.files) {
          const head = await f.slice(0, 4000).text();
          const format = detectActivities(f.name, head);
          if (!format) throw new Error(`${f.name} isn't a file this can read. Use Strava's activities.csv, a Garmin Connect or Runkeeper CSV, Apple Health's export.xml, or GPX and TCX files.`);
          files.push({ name: f.name, format, text: format === 'health' ? await readHealthWorkouts(f) : await f.text() });
        }
        actImport = { files, unit: null, usePaces: null };
        actImportSheet();
      } catch (err) { ctx.toast(err.message || 'Could not read that file.'); }
      el.value = '';
      return true;
    }
    if (el.id === 'apps-file' && el.files[0]) {
      try {
        const rows = parseCsv(await el.files[0].text());
        const format = detectFormat(rows);
        if (!format) throw new Error("That file isn't a Strong, Hevy or Fitbod export. Export a CSV from the app's settings and try again.");
        appImport = { rows, format, unit: null };
        appImportSheet();
      } catch (err) { ctx.toast(err.message || 'Could not read that file.'); }
      el.value = '';
      return true;
    }
    if (el.id === 'check-file' && el.files[0]) {
      try { await checkBackup(await el.files[0].text()); } catch (err) { ctx.toast(`This backup has a problem: ${err.message || 'it could not be read'}`); }
      el.value = '';
      return true;
    }
    if (el.id === 'import-file' && el.files[0]) {
      try { await doImport(await el.files[0].text()); } catch (err) { ctx.toast(err.message || 'Could not read that file.'); }
      el.value = '';
      return true;
    }
    if (el.id === 'photo-file' && el.files[0]) {
      try {
        const blob = await resizeImage(el.files[0]);
        const id = `p${Date.now().toString(36)}`;
        await putPhoto(id, blob);
        ctx.db.photos.push({ id, date: todayStr() });
        ctx.persist(); ctx.render(); ctx.toast('Photo saved on this device.');
      } catch (err) { ctx.toast('Could not save that photo.'); console.error(err); }
      el.value = '';
      return true;
    }
    return false;
  }

  return { exerciseInfo, volumeCard, bodyCards, gymPage, dataCard, backupBanner, summaryBackupCard, actions, onChange };
}
