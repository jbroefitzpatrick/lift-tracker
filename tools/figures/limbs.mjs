const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const { hasSide } = await import(root + 'figure-side.js');
const { hasLift } = await import(root + 'figure-lifts.js');
const B = F.B, rows = [];
for (const id of Object.keys(MOVE_FOR)) {
  if (hasSide(id) || hasLift(id)) continue;
  let worst = 0, at = '';
  getMove(id).frames().forEach((J, i) => { for (const k of [1, -1]) { const L = J.s[k];
    for (const [a, b, l, n] of [[L.hip, L.knee, B.thigh, 'thigh'], [L.knee, L.ankle, B.shin, 'shin'], [L.sh, L.elbow, B.upper, 'upper'], [L.elbow, L.hand, B.fore, 'fore']]) { const e = Math.abs(F.dist(a, b) - l); if (e > worst) { worst = e; at = n + '@' + i; } } } });
  if (worst > 0.5) rows.push([id, worst.toFixed(1), at]);
}
rows.sort((a, b) => b[1] - a[1]); console.log(rows.length + ' moves with a limb off by > 0.5 cm'); console.log(rows.slice(0, 25).map((r) => r.join('  ')).join('\n'));
