// Range of motion per move: the largest change over the clip in each elbow, knee, hip and shoulder angle,
// and in hand and hip height. node rom.mjs [ids|all]
const root = new URL('../../js/', import.meta.url).href;
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const ang = (a, b, c) => { const u = a.map((x, i) => x - b[i]), v = c.map((x, i) => x - b[i]); const d = u.reduce((s, x, i) => s + x * v[i], 0) / Math.hypot(...u) / Math.hypot(...v); return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI; };
const arg = process.argv[2] || 'all';
const ids = arg === 'all' ? Object.keys(MOVE_FOR) : arg.split(',');
const rows = [];
for (const id of ids) {
  const L = getMove(id); if (!L) continue; const F = L.frames();
  const r = {};
  const rec = (k, v) => { r[k] = r[k] || [Infinity, -Infinity]; r[k][0] = Math.min(r[k][0], v); r[k][1] = Math.max(r[k][1], v); };
  for (const J of F) for (const s of [1, -1]) {
    const S = J.s[s];
    rec('elbow' + s, 180 - ang(S.sh, S.elbow, S.hand)); rec('knee' + s, 180 - ang(S.hip, S.knee, S.ankle));
    rec('hip' + s, 180 - ang(J.shC, S.hip, S.knee)); rec('shoulder' + s, ang(J.hipC, S.sh, S.elbow));
    rec('handY' + s, S.hand[1]);
  }
  for (const J of F) rec('hipY', J.hipC[1]);
  const span = Object.fromEntries(Object.entries(r).map(([k, [a, b]]) => [k, Math.round(b - a)]));
  const minmax = Object.fromEntries(Object.entries(r).map(([k, [a, b]]) => [k, [Math.round(a), Math.round(b)]]));
  rows.push({ id, move: L.move, span, minmax });
}
if (process.argv[3] === 'json') console.log(JSON.stringify(rows)); else for (const r of rows) console.log(r.id.padEnd(28), r.move.padEnd(20), JSON.stringify(r.minmax));
