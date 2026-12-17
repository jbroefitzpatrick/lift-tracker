const root = new URL('../../js/', import.meta.url).href;
const { getSide } = await import(root + 'figure-side.js?' + Date.now());
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), nrm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const ang = (a, b, c) => 180 - Math.acos(Math.max(-1, Math.min(1, dot(nrm(sub(a, b)), nrm(sub(c, b)))))) * 180 / Math.PI;
const r = (v) => v.map((x) => Math.round(x)).join(',');
for (const id of process.argv[2].split(',')) {
  const L = getSide(id);
  for (const p of [0, 1]) { const J = L.at(p), S = J.s[1];
    console.log(id.padEnd(16), p, 'sh', r(S.sh), 'el', r(S.elbow), 'hand', r(S.hand), 'e', Math.round(ang(S.sh, S.elbow, S.hand)), 'k', Math.round(ang(S.hip, S.knee, S.ankle)), 'reach', Math.round(Math.hypot(...sub(S.hand, S.sh)))); }
}
