// Limb pops relative to the hips: worst second difference of hand, elbow, knee, foot per figure,
// as a ratio to the median step of that joint, plus the absolute value.
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { SIDE_FOR, getSide } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const { getLift, LIFT_IDS, LIFT_FOR } = await import(root + 'figure-lifts.js');
const rows = [];
const all = [...LIFT_IDS.map((i) => [i, getLift]), ...Object.keys(SIDE_FOR).map((i) => [i, getSide]), ...Object.keys(MOVE_FOR).filter((i) => !SIDE_FOR[i]).map((i) => [i, getMove])];
const only = process.argv[3]?.split(',');
for (const [id, get] of all) {
  if (only && !only.includes(id)) continue;
  const L = get(id); if (!L) continue; const fr = L.frames(); if (fr.length < 3) continue;
  let worst = 0, at = '';
  for (const j of ['hand', 'elbow', 'knee', 'foot']) for (const k of [1, -1]) {
    const P = (L.loop ? fr.slice(0, -1) : fr).map((f) => f.s?.[k]?.[j] && F.sub(f.s[k][j], f.hipC));
    if (P.some((p) => !p)) continue;
    for (let i = 0; i < P.length; i++) {
      const a = P[(i - 1 + P.length) % P.length], b = P[i], c = P[(i + 1) % P.length];
      if (!L.loop && (i == 0 || i == P.length - 1)) continue;
      const acc = F.len(F.sub(F.sub(c, b), F.sub(b, a)));
      if (acc > worst) { worst = acc; at = `${j}${k > 0 ? 'R' : 'L'}@${i}`; }
    }
  }
  rows.push([id, worst.toFixed(2), at, fr.length]);
}
rows.sort((a, b) => b[1] - a[1]);
console.log(rows.slice(0, +(process.argv[2] || 15)).map((r) => r.join('  ')).join('\n'));
