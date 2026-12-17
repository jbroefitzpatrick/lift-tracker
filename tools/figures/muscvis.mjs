// Visible worked-muscle area per frame (default and angle views); flags sudden drops between neighbours.
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getLift, hasLift, LIFT_IDS, LIFT_FOR } = await import(root + 'figure-lifts.js');
const { getSide, hasSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const { BANK } = await import(root + 'bank.js');
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null, build = process.argv[3] || 'male';
const ids = [...new Set([...LIFT_IDS, ...Object.keys(LIFT_FOR), ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR)])].filter((id) => BANK[id]);
const spec = (id) => (hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id));
const area = (pts) => { const p = pts.split(' ').map((q) => q.split(',').map(Number)); let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; };
const blue = (c) => { if (!c) return false; let r, g, b; const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(c); if (m) [r, g, b] = m.slice(1).map(Number); else if (c[0] === '#' && c.length >= 7) [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); else return false; return b > r + 35 && b > g + 15; };
// Painter's order: a later shape covers earlier ones. Approximate visible area by rasterising.
const W = 160, H = 120;
function visible(shapes) {
  const own = new Int32Array(W * H).fill(-1); let id = 0; const isM = [];
  for (const s of shapes) {
    id++; isM[id] = s.poly && blue(s.c) ? (s.o ?? 1) : 0;
    if (!s.poly) continue;
    const p = s.pts.split(' ').map((q) => q.split(',').map(Number));
    let x0 = W, x1 = 0, y0 = H, y1 = 0; for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if ((s.o ?? 1) < 0.5 && !isM[id]) continue; // see-through gear does not hide
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++) {
      const xs = []; for (let i = 0; i < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length]; if ((ay <= y + 0.5) !== (by <= y + 0.5)) xs.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[k + 1] - 0.5)); x++) own[y * W + x] = id;
    }
  }
  let n = 0; for (const o of own) if (o > 0 && isM[o]) n += isM[o]; return Math.round(n);
}
const out = [];
for (const id of ids) {
  if (only && !only.includes(id)) continue;
  let L; try { L = spec(id); } catch { continue; } if (!L || L.still) continue;
  const b = BANK[id], fr = L.frames(), fit = L.fit();
  for (const v of L.views.slice(0, 3)) {
    const pr = F.camera({ yaw: v[1], pitch: v[2], w: W, h: H, center: fit.center, k: (Math.min(W, H) * 0.46) / fit.R });
    const a = fr.map((J) => visible(F.drawPose(J, pr, { prime: b.primary, second: b.secondary, build })));
    const mx = Math.max(...a); if (process.env.DBG) console.log(id, v[0], a.join(" ")); if (mx < 20) continue;
    let worst = 1, at = -1;
    for (let i = 1; i < a.length - 1; i++) { const nb = (a[i - 1] + a[i + 1]) / 2; if (nb > mx * 0.25) { const r = a[i] / nb; if (r < worst) { worst = r; at = i; } } }
    if (worst < 0.6) out.push([id, v[0], "dip", worst.toFixed(2), at, a[at - 1], a[at], a[at + 1]]);
    const mn = Math.min(...a); if (mn < mx * 0.3) out.push([id, v[0], "low", (mn / mx).toFixed(2), a.indexOf(mn), mx]);
  }
}
for (const r of out) console.log(r.join('  '));
console.log(out.length, 'dips');
