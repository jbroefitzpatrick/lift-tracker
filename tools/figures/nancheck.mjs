// Any drawn group with a NaN depth, over every figure and a few angles.
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getLift, LIFT_IDS } = await import(root + 'figure-lifts.js');
const { getSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const MUS = JSON.parse((await import('fs')).readFileSync(new URL('out/muscles.js', import.meta.url), 'utf8').replace(/^window.MUS=/, '').replace(/;\s*$/, ''));
const orig = Array.prototype.sort; let bad = 0; const hit = new Set(); let cur = '';
Array.prototype.sort = function (f) { if (this.length > 12 && this.some((q) => q && q.group)) for (const q of this) if (q && Number.isNaN(q.d)) { bad++; hit.add(cur); } return orig.call(this, f); };
for (const [get, ids] of [[getLift, LIFT_IDS], [getSide, Object.keys(SIDE_FOR)], [getMove, Object.keys(MOVE_FOR)]]) for (const id of ids) {
  const L = get(id); if (!L) continue; const fit = L.fit(), m = MUS[id] || [[], []];
  for (const yaw of [0, 90, 200]) { cur = id; const pr = F.camera({ yaw, pitch: 10, w: 300, h: 300, center: fit.center, k: 138 / fit.R }); F.drawPose(L.at(0.5), pr, { prime: m[0], second: m[1] }); }
}
console.log('NaN depths', bad, [...hit].slice(0, 20).join(' '), hit.size);
