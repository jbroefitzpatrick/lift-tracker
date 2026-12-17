const root = new URL('../../js/', import.meta.url).href;
const { getSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const { getLift, LIFT_IDS, LIFT_FOR } = await import(root + 'figure-lifts.js');
const sub = (a, b) => a.map((x, i) => x - b[i]);
const seen = new Set();
for (const id of [...LIFT_IDS, ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR)]) {
  const L = (LIFT_IDS.includes(id) && getLift(id)) || getSide(id) || getMove(id); if (!L || seen.has(L)) continue; seen.add(L);
  const F = L.frames(); let worst = 0, at = 0;
  F.forEach((J, i) => { for (const k of [1, -1]) { const S = J.s[k], f = sub(S.hand, S.elbow), u = sub(S.elbow, S.sh);
    const e = 180 - Math.acos(Math.max(-1, Math.min(1, -u.reduce((s, x, q) => s + x * f[q], 0) / Math.hypot(...u) / Math.hypot(...f)))) * 180 / Math.PI;
    if (e < 45) continue; // tilt matters only when the elbow is bent
    const t = Math.atan2(-f[2] * Math.sign(S.sh[2]), Math.hypot(f[0], f[1])) * 180 / Math.PI;
    if (t > worst) { worst = t; at = i; } } });
  if (worst > 25) console.log(id.padEnd(24), Math.round(worst), 'frame', at, '/', F.length - 1);
}
