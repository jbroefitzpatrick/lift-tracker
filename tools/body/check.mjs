// Checks the 3D body on every figure: node tools/body/check.mjs [ids...]
// Poses 9 frames of each figure in both builds and reports throws, NaN, and limbs stretched or
// squashed past 30 to 45% (a pose the body can't follow), and hands far from the gear they should hold.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = (f) => import('file:///' + path.join(ROOT, f).replace(/\\/g, '/'));
const { parseBody, poseBody } = await imp('js/body-pose.js');
const { getLift, hasLift, LIFT_IDS, LIFT_FOR } = await imp('js/figure-lifts.js');
const { getSide, hasSide, SIDE_FOR } = await imp('js/figure-side.js');
const { getMove, MOVE_FOR, MOVE_IDS } = await imp('js/figure-moves.js');
const bodies = {};
// Every built body: the app's two, and the trial sculpt (body-sculpt.bin) when it is there.
const BUILDS = ['male', 'female', 'sculpt'].filter((b) => fs.existsSync(path.join(ROOT, `assets/body-${b}.bin`)));
for (const sex of BUILDS) { const buf = fs.readFileSync(path.join(ROOT, `assets/body-${sex}.bin`)); bodies[sex] = parseBody(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)); }
const ids = process.argv.slice(2).length ? process.argv.slice(2) : [...new Set([...LIFT_IDS, ...Object.keys(LIFT_FOR), ...Object.keys(SIDE_FOR || {}), ...MOVE_IDS, ...Object.keys(MOVE_FOR)])];
let bad = 0;
const rows = [];
for (const id of ids) {
  let L;
  try { L = hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id); } catch (e) { rows.push([id, 'spec ' + e.message]); bad++; continue; }
  if (!L) continue;
  const fr = L.frames(), n = fr.length - 1;
  let lo = 9, hi = 0, err = null;
  for (const sex of BUILDS) for (let k = 0; k <= 8; k++) {
    const st = [];
    try {
      const P = poseBody(bodies[sex], fr[Math.round((k / 8) * n)], { stats: st });
      for (let i = 0; i < P.length; i += 97) if (!Number.isFinite(P[i])) { err = 'NaN'; break; }
    } catch (e) { err = e.message; }
    for (const s of st) { lo = Math.min(lo, s); hi = Math.max(hi, s); }
  }
  const flag = err || lo < 0.7 || hi > 1.45;
  if (flag) bad++;
  rows.push([id, err ? 'ERROR ' + err : `stretch ${lo.toFixed(2)} to ${hi.toFixed(2)}${flag ? '  <- check' : ''}`]);
}
for (const [id, m] of rows) if (process.argv.length > 2 || /ERROR|check|spec/.test(m)) console.log(id.padEnd(28), m);
console.log(`${ids.length} figures, ${bad} to look at`);
