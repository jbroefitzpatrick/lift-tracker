// Compares our SVG figures with the TalkToFit motion clips (pose-ref.json, from pose-ref.mjs): joint
// angles at the start, middle and far end of the rep.
//   node tools/figures/pose-check.mjs [ids|all] [min]   min: smallest gap to list, in degrees (20)
// Flexion angles: 0 is straight. knee, hip (trunk to thigh), elbow, shoulder (arm from the trunk),
// lean (trunk from vertical). A clip is a reference, not a rule: the app's cues and steps win where
// they ask for something else (a squat to parallel, a pause), and gear can change a pose. A big gap
// at the start or far end usually means a pose to fix. The middle is rougher, because the two
// motions are not timed the same way.
import fs from 'fs';
import { fileURLToPath } from 'url';

const here = fileURLToPath(new URL('./', import.meta.url));
const root = new URL('../../js/', import.meta.url).href;
const { getLift, hasLift } = await import(root + 'figure-lifts.js');
const { getSide, hasSide } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR, MOVE_IDS } = await import(root + 'figure-moves.js');
const REF = JSON.parse(fs.readFileSync(here + 'pose-ref.json', 'utf8'));
const moves = new Set([...Object.keys(MOVE_FOR), ...MOVE_IDS]);
const specOf = (id) => (hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : moves.has(id) ? getMove(id) : null);

const sub = (a, b) => a.map((x, i) => x - b[i]);
const len = (a) => Math.hypot(...a);
const ang = (a, b, c) => { const u = sub(a, b), v = sub(c, b); return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v) || 1)))) * 180) / Math.PI; };
function measures(J) {
  const r = {};
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const S = J.s[k];
    r['knee' + s] = 180 - ang(S.hip, S.knee, S.ankle);
    r['hip' + s] = 180 - ang(J.shC, S.hip, S.knee);
    r['elbow' + s] = 180 - ang(S.sh, S.elbow, S.hand);
    r['shoulder' + s] = ang(J.hipC, S.sh, S.elbow);
  }
  const t = sub(J.shC, J.hipC);
  r.lean = (Math.acos(Math.max(-1, Math.min(1, t[1] / (len(t) || 1)))) * 180) / Math.PI;
  return r;
}
const JOINTS = ['knee', 'hip', 'elbow', 'shoulder'];
const swap = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k.replace(/L$/, '#').replace(/R$/, 'L').replace(/#$/, 'R'), v]));

const arg = process.argv[2] || 'all', min = +(process.argv[3] || 20);
const ids = (arg === 'all' ? Object.keys(REF) : arg.split(',')).filter((id) => REF[id] && specOf(id));
const rows = [];
for (const id of ids) {
  const L = specOf(id), F = L.frames(), n = F.length - 1, ref = REF[id];
  // Ours runs start to far end and plays back and forth; the clip is a whole rep, there and back.
  const ours = [0, 0.5, 1].map((p) => measures(F[Math.round(p * n)]));
  const theirs = [ref.phases[0], ref.phases[1], ref.phases[2]];
  // Our figure may start at the clip's far end, and its sides may be swapped: take the closer fit.
  // Only the joints that move in either rep count (a range of 20 degrees or more), plus trunk lean:
  // a held arm or a resting leg can sit anywhere without being wrong.
  const range = (ms, k) => Math.max(...ms.map((m) => m[k])) - Math.min(...ms.map((m) => m[k]));
  let best = null;
  for (const flip of [false, true]) for (const sw of [false, true]) {
    const o = (flip ? [...ours].reverse() : ours).map((m) => (sw ? swap(m) : m));
    let err = 0; const gaps = [];
    for (const k of Object.keys(theirs[0])) {
      const moving = k === 'lean' || range(theirs, k) >= 20 || range(o, k) >= 20;
      if (!moving) continue;
      for (let i = 0; i < 3; i++) {
        const d = o[i][k] - theirs[i][k], w = i === 1 ? 0.5 : 1;
        err += w * Math.abs(d);
        gaps.push({ at: ['start', 'middle', 'far end'][i], k, ours: Math.round(o[i][k]), clip: theirs[i][k], d: Math.round(d), w });
      }
      if (k !== 'lean') { const d = range(o, k) - range(theirs, k); gaps.push({ at: 'range', k, ours: Math.round(range(o, k)), clip: Math.round(range(theirs, k)), d: Math.round(d), w: 1 }); }
    }
    if (!best || err < best.err) best = { err, gaps, flip };
  }
  // List a side once when both sides agree.
  const big = best.gaps.filter((g) => Math.abs(g.d) * g.w >= min);
  const seen = new Set(), list = [];
  for (const g of big.sort((a, b) => Math.abs(b.d) - Math.abs(a.d))) {
    const j = g.k.replace(/[LR]$/, ''), key = g.at + j;
    if (seen.has(key)) continue; seen.add(key);
    const pair = big.find((x) => x !== g && x.at === g.at && x.k.replace(/[LR]$/, '') === j);
    list.push(`${g.at} ${pair || g.k === 'lean' ? j : g.k}: ours ${g.ours}, clip ${g.clip}`);
  }
  rows.push({ id, clip: ref.clip, score: Math.round(best.err / 3), list });
}
rows.sort((a, b) => b.score - a.score);
if (process.argv.includes('json')) console.log(JSON.stringify(rows));
else {
  for (const r of rows) if (r.list.length) console.log(`${r.id} (clip ${r.clip}, gap score ${r.score})\n  ${r.list.join('\n  ')}`);
  const flagged = rows.filter((r) => r.list.length).length;
  console.log(`\n${rows.length} figures compared, ${flagged} with a gap of ${min} degrees or more.`);
}
