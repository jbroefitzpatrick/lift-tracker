// jp.mjs id frame,frame : joints and boxes
const root = new URL('../../js/', import.meta.url).href;
const { getLift, hasLift } = await import(root + 'figure-lifts.js'); const { getSide, hasSide } = await import(root + 'figure-side.js'); const { getMove } = await import(root + 'figure-moves.js?' + Date.now());
const id = process.argv[2], L = hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id), F = L.frames();
const r = (v) => v.map((x) => Math.round(x)).join(',');
for (const i of (process.argv[3] || `0,${F.length - 1}`).split(',').map(Number)) { const J = F[i];
  console.log(`f${i} hip ${r(J.hipC)} sh ${r(J.shC)} head ${r(J.head)}`);
  for (const k of [1, -1]) { const S = J.s[k]; console.log(`  ${k > 0 ? 'R' : 'L'} knee ${r(S.knee)} ankle ${r(S.ankle)} toe ${r(S.toe)} elbow ${r(S.elbow)} hand ${r(S.hand)}`); }
  for (const p of J.props) console.log('  ', p.t, p.t === 'box' ? `c ${r(p.c)} h ${r(p.h)}` : p.t === 'rod' ? `${r(p.a)} -> ${r(p.b)} r${p.r}` : r(p.c || [0,0,0]));
}
