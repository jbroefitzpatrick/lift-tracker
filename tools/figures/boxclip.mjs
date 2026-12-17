// Body against boxes (benches, seats, pads, stacks, frames) and machine rods (levers, rollers, cables).
// Resting on a pad is contact, so up to -t (default 2.5 cm) of overlap is allowed. Hands may hold gear.
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getLift, hasLift, LIFT_IDS, LIFT_FOR } = await import(root + 'figure-lifts.js');
const { getSide, hasSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR, MOVE_IDS } = await import(root + 'figure-moves.js');
const { add, sub, mul, dot, mix, limbCaps, dist } = F;
const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('-'))?.split(','), tol = +(args.find((a) => a.startsWith('-t'))?.slice(2) || 2.5);
const ids = [...new Set([...LIFT_IDS, ...Object.keys(LIFT_FOR), ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR), ...MOVE_IDS])];
const spec = (id) => (hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id));
const ptSeg = (p, a, b) => { const ab = sub(b, a), l = dot(ab, ab), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l)) : 0; return dist(p, add(a, mul(ab, t))); };
function caps(J) {
  const out = limbCaps(J).filter((c) => c.part !== 'hand').map((c) => (c.part === 'fore' ? { ...c, b: mix(c.a, c.b, 0.6) } : c));
  out.push({ a: J.hipC, b: J.shC, r: 10.5, part: 'trunk' }, { a: J.head, b: J.head, r: 9.5, part: 'head' });
  return out;
}
// Signed distance from p to a box { c, ax, h }.
function sdBox(p, b) {
  const d = sub(p, b.c), q = [0, 1, 2].map((i) => Math.abs(dot(d, b.ax[i])) - b.h[i]);
  const o = Math.hypot(...q.map((x) => Math.max(x, 0)));
  return o + Math.min(Math.max(q[0], q[1], q[2]), 0);
}
const rows = [];
for (const id of ids) {
  if (only && !only.includes(id)) continue;
  let L; try { L = spec(id); } catch { continue; } if (!L) continue;
  let worst = 0, what = '', n = 0;
  const fr = L.frames();
  fr.forEach((J, i) => {
    const cs = caps(J); let hit = false;
    for (const p of J.props || []) {
      if (p.t === 'box') for (const c of cs) for (let k = 0; k <= 6; k++) {
        const q = mix(c.a, c.b, k / 6), pen = c.r - sdBox(q, p);
        if (pen > tol) hit = true;
        if (pen > worst) { worst = pen; what = `${c.part}${c.side ? (c.side > 0 ? ' R' : ' L') : ''} in box@${p.c.map(Math.round)} f${i}`; }
      }
      if (p.t === 'rod' && p.col) { const m = Math.max(2, Math.ceil(dist(p.a, p.b) / 3));
        for (let k = 0; k <= m; k++) { const q = mix(p.a, p.b, k / m); for (const c of cs) { const pen = c.r + (p.r || 1.6) - ptSeg(q, c.a, c.b);
          if (pen > tol) hit = true;
          if (pen > worst) { worst = pen; what = `${c.part}${c.side ? (c.side > 0 ? ' R' : ' L') : ''} in rod f${i}`; } } } }
    }
    if (hit) n++;
  });
  if (worst > tol) rows.push([id, worst.toFixed(1), `${n}/${fr.length}`, what]);
}
rows.sort((a, b) => b[1] - a[1]);
for (const r of rows) console.log(r[0].padEnd(26), r[1].padStart(5), r[2].padStart(8), ' ', r[3]);
console.log(rows.length, 'over', tol, 'cm');
