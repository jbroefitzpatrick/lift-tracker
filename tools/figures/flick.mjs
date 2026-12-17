// Draw-order flicker: a pair of overlapping drawn pieces whose order flips and flips back within
// two frames. node flick.mjs [ids|keys|gear] [build] [yawStep]
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getLift, hasLift, LIFT_IDS } = await import(root + 'figure-lifts.js');
const { getSide, hasSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const arg = process.argv[2] || 'keys', build = process.argv[3] || 'male', step = +(process.argv[4] || 0);
const ids = arg === 'keys' ? LIFT_IDS : arg === 'all' ? [...new Set([...LIFT_IDS, ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR)])] : arg.split(',');
const get = (id) => (hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id));
const orig = Array.prototype.sort; let cap = null;
Array.prototype.sort = function (f) { if (this.length > 12 && this[0] && typeof this[0].d === 'number' && ('group' in this[0] || 'poly' in this[0] || 'dot' in this[0] || 'line' in this[0] || this.some((q) => q.group))) cap = this.slice(); return orig.call(this, f); };
const NAMES = ['shoe', 'shin', 'thigh', 'upper', 'fore'];
const label = (i, el) => (i < 10 ? NAMES[i % 5] + (i < 5 ? 'R' : 'L') : i < 15 ? ['pelvis', 'waist', 'ribs', 'neck', 'head'][i - 10] : el.group ? 'prop' + (i - 15) : 'plate/poly' + (i - 15));
function bbox(el) {
  const b = [Infinity, Infinity, -Infinity, -Infinity], addp = (x, y, r = 0) => { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); };
  const one = (s) => { if (s.line) { addp(s.x1, s.y1, s.w / 2); addp(s.x2, s.y2, s.w / 2); } else if (s.dot) addp(s.x, s.y, s.r); else if (s.pts) for (const q of s.pts.split(' ')) { const [x, y] = q.split(',').map(Number); addp(x, y); } };
  if (el.group) for (const it of el.items) { if (it.L === 0 || it.L === 1) one(it.s); } else one(el);
  return b;
}
const ov = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const report = [];
for (const id of ids) {
  const L = get(id); if (!L) continue;
  const fr = L.frames(), fit = L.fit();
  const views = step ? Array.from({ length: Math.round(360 / step) }, (_, i) => ['y' + i * step, i * step, 12]) : L.views;
  for (const [vn, yaw, pitch] of views) {
    const pr = F.camera({ yaw, pitch, w: 400, h: 300, center: fit.center, k: (0.46 * 300) / fit.R });
    const per = fr.map((J) => { cap = null; F.drawPose(J, pr, { prime: [], second: [], build }); return cap.map((el, i) => ({ d: el.d, b: bbox(el), lab: label(i, el), n: cap.length })); });
    const hits = new Map();
    for (let f = 1; f < per.length - 1; f++) {
      const A = per[f - 1], Bf = per[f], C = per[f + 1];
      if (A.length !== Bf.length || Bf.length !== C.length) continue;
      for (let i = 0; i < Bf.length; i++) for (let j = i + 1; j < Bf.length; j++) {
        const s0 = Math.sign(A[i].d - A[j].d), s1 = Math.sign(Bf[i].d - Bf[j].d), s2 = Math.sign(C[i].d - C[j].d);
        if (!s0 || s0 === s1 || s1 === s2) continue;
        const o = ov(Bf[i].b, Bf[j].b); if (o < 4) continue;
        const key = Bf[i].lab + '/' + Bf[j].lab; const h = hits.get(key) || { n: 0, f: [], o: 0 }; h.n++; h.f.push(f); h.o = Math.max(h.o, o); hits.set(key, h);
      }
    }
    for (const [k, h] of hits) report.push([id, vn, k, h.n, h.f.slice(0, 6).join(' '), h.o.toFixed(0)]);
  }
}
Array.prototype.sort = orig;
report.sort((a, b) => b[3] - a[3]);
console.log(report.slice(0, +(process.env.TOP || 40)).map((r) => r.join('  ')).join('\n') || 'none');
console.log(report.length, 'flicker pairs');
