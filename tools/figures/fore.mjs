// Forearm tilt sideways (deg, + = hand inside the elbow), relative to the press direction.
const root = new URL('../../js/', import.meta.url).href;
const { getSide } = await import(root + 'figure-side.js?' + Date.now());
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js?' + Date.now());
const sub = (a, b) => a.map((x, i) => x - b[i]), r = (v) => v.map((x) => Math.round(x)).join(',');
for (const id of process.argv[2].split(',')) {
  const L = getSide(id) || getMove(id), F = L.frames(), n = F.length - 1;
  for (const i of [0, Math.round(n / 2), n]) {
    const S = F[i].s[1], f = sub(S.hand, S.elbow), out = Math.sign(S.sh[2]);
    const tilt = Math.atan2(-f[2] * out, Math.hypot(f[0], f[1])) * 180 / Math.PI;
    const ang = 180 - Math.acos(sub(S.sh, S.elbow).reduce((s, x, k) => s + x * f[k], 0) / Math.hypot(...sub(S.sh, S.elbow)) / Math.hypot(...f)) * 180 / Math.PI;
    console.log(id.padEnd(18), i, 'sh', r(S.sh), 'el', r(S.elbow), 'hand', r(S.hand), 'tilt', Math.round(tilt), 'e', Math.round(ang));
  }
}
