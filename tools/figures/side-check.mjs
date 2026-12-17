// Checks for the side-view figures: lengths constant, no NaN, nothing under the floor, planted feet
// and hands don't slide, the body stays out of boxes (benches, seats, platforms, steps).
const root = new URL('../../js/', import.meta.url).href;
const { SIDE_FOR, getSide } = await import(root + 'figure-side.js');
const { B, dist, sub, dot, limbCaps } = await import(root + 'figure.js');
const only = process.argv[2] ? process.argv[2].split(',') : null;
let bad = 0;
const L0 = { thigh: B.thigh, shin: B.shin, upper: B.upper, fore: B.fore, torso: B.torso };
// Distance from point q into a box (positive = inside, by how far).
function inBox(q, b) {
  const d = sub(q, b.c);
  let m = Infinity;
  for (let i = 0; i < 3; i++) m = Math.min(m, b.h[i] - Math.abs(dot(d, b.ax[i])));
  return m;
}
for (const id of Object.keys(SIDE_FOR)) {
  if (only && !only.includes(id)) continue;
  const L = getSide(id), F = L.frames(), msgs = [];
  let maxLen = 0, minY = Infinity, slide = 0, slideWhat = '', pen = 0, penWhat = '', lowWhat = '';
  F.forEach((J, i) => {
    if (JSON.stringify(J).includes('null')) msgs.push('NaN at frame ' + i);
    for (const s of [1, -1]) {
      const S = J.s[s];
      maxLen = Math.max(maxLen, Math.abs(dist(S.hip, S.knee) - L0.thigh), Math.abs(dist(S.knee, S.ankle) - L0.shin), Math.abs(dist(S.sh, S.elbow) - L0.upper), Math.abs(dist(S.elbow, S.hand) - L0.fore));
      for (const [n, r] of [['heel', 4], ['toe', 3.4], ['hand', 4.4], ['knee', 4.9], ['elbow', 3.9]]) if (S[n][1] - r < minY) { minY = S[n][1] - r; lowWhat = n + ' frame ' + i; }
      if (i) {
        const P = F[i - 1].s[s];
        for (const k of ['toe', 'heel', 'hand']) if (S[k][1] < 7 && P[k][1] < 7) { const m = Math.hypot(S[k][0] - P[k][0], S[k][2] - P[k][2]); if (m > slide) { slide = m; slideWhat = k + ' frame ' + i; } }
      }
    }
    maxLen = Math.max(maxLen, Math.abs(dist(J.hipC, J.shC) - L0.torso));
    if (J.hipC[1] - 10 < minY) { minY = J.hipC[1] - 10; lowWhat = 'hip frame ' + i; } if (J.head[1] - 9 < minY) { minY = J.head[1] - 9; lowWhat = 'head frame ' + i; }
    const boxes = (J.props || []).filter((p) => p.t === 'box' && (p.bias ?? -400) !== 400);
    const pts = [];
    for (const c of limbCaps(J)) for (let t = 0; t <= 1; t += 0.25) pts.push([c, [0, 1, 2].map((j) => c.a[j] + (c.b[j] - c.a[j]) * t)]);
    for (let t = 0; t <= 1; t += 0.2) pts.push([{ part: 'trunk', r: 10 }, [0, 1, 2].map((j) => J.hipC[j] + (J.shC[j] - J.hipC[j]) * t)]);
    for (const b of boxes) for (const [c, q] of pts) { const v = inBox(q, b) + c.r - 1.5; if (v > pen) { pen = v; penWhat = c.part + ' frame ' + i; } }
  });
  if (maxLen > 0.05) msgs.push('length changes by ' + maxLen.toFixed(2) + ' cm');
  if (minY < -1) msgs.push('below the floor by ' + (-minY).toFixed(1) + ' cm (' + lowWhat + ')');
  if (slide > 1) msgs.push('planted ' + slideWhat + ' slides ' + slide.toFixed(1) + ' cm');
  if (pen > 2) msgs.push('into a box by ' + pen.toFixed(1) + ' cm (' + penWhat + ')');
  if (msgs.length) bad++;
  console.log((msgs.length ? 'FAIL ' : 'ok   ') + id.padEnd(24) + msgs.join('; '));
}
console.log(bad ? bad + ' need a look' : 'all good');
