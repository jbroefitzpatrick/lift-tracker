// Bar, plate, dumbbell and rod clearance against the body, for every figure the app can show.
// Reports the worst penetration per exercise (cm), and where. Hands and the grip end of the forearm
// are allowed to touch the gear.
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getLift, hasLift, LIFT_IDS, LIFT_FOR } = await import(root + 'figure-lifts.js');
const { getSide, hasSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR, MOVE_IDS } = await import(root + 'figure-moves.js');
const { add, sub, mul, dot, norm, cross, mix, limbCaps, B } = F;
const args = process.argv.slice(2), only = args.find((a) => !a.startsWith('-'))?.split(','), tol = +(args.find((a) => a.startsWith('-t'))?.slice(2) || 1);
const ids = [...new Set([...LIFT_IDS, ...Object.keys(LIFT_FOR), ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR), ...MOVE_IDS])];
const spec = (id) => (hasLift(id) ? ['lift', getLift(id)] : hasSide(id) ? ['side', getSide(id)] : ['move', getMove(id)]);
const ptSeg = (p, a, b) => { const ab = sub(b, a), l = dot(ab, ab), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l)) : 0; return F.dist(p, add(a, mul(ab, t))); };
function bodyCaps(J) {
  const caps = [];
  for (const c of limbCaps(J)) {
    if (c.part === 'hand') continue;
    if (c.part === 'fore') { caps.push({ ...c, b: mix(c.a, c.b, 0.6) }); continue; }
    caps.push(c);
  }
  caps.push({ a: J.hipC, b: J.shC, r: 10.5, part: 'trunk' });
  caps.push({ a: J.head, b: J.head, r: 9.5, part: 'head' });
  return caps;
}
// Sample points on each piece of gear: [point, radius, what].
function gearPts(J) {
  const pts = [];
  for (const p of J.props || []) {
    if (p.t === 'bar') {
      const ax = p.axis || [0, 0, 1], half = (p.len ?? 220) / 2;
      for (let z = -half; z <= half; z += 3) pts.push([add(p.c, mul(ax, z)), 1.5, 'bar']);
      const a1 = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), a2 = cross(ax, a1), r = p.r || 22.5;
      for (const z of p.plates || [70, 76]) for (const k of [1, -1]) for (const rr of [r, r * 0.66, r * 0.33]) for (let i = 0; i < 24; i++) {
        const an = (i / 24) * 2 * Math.PI;
        pts.push([add(add(p.c, mul(ax, k * z)), add(mul(a1, rr * Math.cos(an)), mul(a2, rr * Math.sin(an)))), 2.7, 'plate']);
      }
    } else if (p.t === 'db') {
      for (const k of [1, -1]) for (let z = 9; z <= 14; z += 1.5) pts.push([add(p.c, mul(p.axis, k * z)), p.r || 6.5, 'db']);
    } else if (p.t === 'rod' && (p.r || 1.6) >= 1.2 && !p.col) {
      const n = Math.max(2, Math.ceil(F.dist(p.a, p.b) / 3));
      for (let i = 0; i <= n; i++) pts.push([mix(p.a, p.b, i / n), p.r || 1.6, 'rod']);
    }
  }
  return pts;
}
const rows = [];
for (const id of ids) {
  if (only && !only.includes(id)) continue;
  let kind, L;
  try { [kind, L] = spec(id); } catch (e) { rows.push([id, 'ERR ' + e.message]); continue; }
  if (!L) continue;
  let worst = 0, what = '', frames = 0;
  L.frames().forEach((J, i) => {
    const caps = bodyCaps(J), pts = gearPts(J);
    let hit = false;
    for (const [q, r, g] of pts) for (const c of caps) {
      const pen = c.r + r - ptSeg(q, c.a, c.b);
      if (pen > tol) hit = true;
      if (pen > worst) { worst = pen; what = `${g} in ${c.part}${c.side ? (c.side > 0 ? ' R' : ' L') : ''} frame ${i}`; }
    }
    if (hit) frames++;
  });
  if (worst > tol) rows.push([id, kind, worst.toFixed(1), frames + '/' + L.frames().length, what]);
}
rows.sort((a, b) => b[2] - a[2]);
for (const r of rows) console.log(r.join('  '));
console.log(rows.length + ' over ' + tol + ' cm');
