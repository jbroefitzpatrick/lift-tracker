// Each move family: its cue, and where the body is at both ends of the rep.
// hand: [forward of shoulder, above shoulder] in cm (trunk frame), elbow and knee bend, hip flexion, trunk lean.
const root = new URL('../../js/', import.meta.url).href;
const { getSide: getMove, SIDE_FOR: MOVE_FOR } = await import(root + 'figure-side.js');
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), nrm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const ang = (a, b, c) => 180 - Math.acos(Math.max(-1, Math.min(1, dot(nrm(sub(a, b)), nrm(sub(c, b)))))) * 180 / Math.PI;
const seen = new Set(), arg = process.argv[2];
for (const [id, [fam]] of Object.entries(MOVE_FOR)) {
  if (seen.has(fam) || (arg && !arg.split(',').includes(fam))) continue; seen.add(fam);
  const L = getMove(id); if (!L) continue;
  const row = [0, 1].map((p) => {
    const J = L.at(p), S = J.s[1], u = nrm(sub(J.shC, J.hipC)), fw = J.fw || [1, 0, 0];
    const h = sub(S.hand, S.sh);
    const lean = Math.round(Math.acos(Math.max(-1, Math.min(1, u[1]))) * 180 / Math.PI);
    return `h[${Math.round(dot(h, fw))},${Math.round(h[1])}] e${Math.round(ang(S.sh, S.elbow, S.hand))} k${Math.round(ang(S.hip, S.knee, S.ankle))} hip${Math.round(ang(J.shC, S.hip, S.knee))} lean${lean}`;
  });
  console.log(fam.padEnd(20), (L.sub || '').slice(0, 58).padEnd(58), '|', row.join('  ->  '));
}
