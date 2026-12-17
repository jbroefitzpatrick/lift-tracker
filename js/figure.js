// 3D exercise figures: body, solvers and a flat SVG renderer (no 3D library).
// Units are cm. x is the way the lifter faces (or along the bench), y is up, z is to the side.
// A pose is a set of joint points; the renderer draws round-capped limbs and joints, sorted back to
// front, so the same body works for every lift. Lifts are solved from form rules in figure-lifts.js.

export const RAD = Math.PI / 180;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.sqrt(dot(a, a));
export const norm = (a) => mul(a, 1 / (len(a) || 1));
export const mix = (a, b, t) => add(a, mul(sub(b, a), t));
export const dist = (a, b) => len(sub(a, b));
export const ease = (t) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t)))) / 2;
export const smooth = (a, b, t) => ease((t - a) / (b - a));
// Unit vector in the x-y plane, deg from straight up toward +x.
export const tilt = (deg) => [Math.sin(deg * RAD), Math.cos(deg * RAD), 0];

// Rotate v about a unit axis (Rodrigues).
export function rot(v, axis, deg) {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), k = norm(axis);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

// Angle at b, in degrees.
export function angle(a, b, c) {
  const x = norm(sub(a, b)), y = norm(sub(c, b));
  return Math.acos(Math.max(-1, Math.min(1, dot(x, y)))) / RAD;
}

// Root of f between lo and hi by bisection. With no sign change, the end nearer zero.
export function bisect(f, lo, hi, n = 22) {
  let flo = f(lo); const fhi = f(hi);
  if (flo * fhi > 0) return Math.abs(flo) < Math.abs(fhi) ? lo : hi;
  for (let i = 0; i < n; i++) {
    const m = (lo + hi) / 2, fm = f(m);
    if (fm * flo > 0) { lo = m; flo = fm; } else hi = m;
  }
  return (lo + hi) / 2;
}

// Two-bone IK: the middle joint of a limb from a to c, bent toward pole.
export function ik(a, c, l1, l2, pole) {
  const d = sub(c, a), dl = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(len(d), l1 + l2 - 0.001)), u = norm(d);
  const x = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = norm(sub(pole, mul(u, dot(pole, u))));
  return add(add(a, mul(u, x)), mul(p, h));
}

// Like ik, but turns the bend about the limb's axis until f(middle joint) crosses zero.
export function ikTo(a, c, l1, l2, pole, f) {
  const axis = sub(c, a), at = (ph) => ik(a, c, l1, l2, rot(pole, axis, ph));
  const g = (q) => f(at(q));
  let root = null, near = 0, nearV = Infinity, prev = null;
  for (let ph = -90; ph <= 90; ph += 10) {
    const v = g(ph);
    if (Math.abs(v) < nearV) { near = ph; nearV = Math.abs(v); }
    if (prev && prev.v * v <= 0) {
      const r = bisect(g, prev.ph, ph, 18);
      if (root == null || Math.abs(r) < Math.abs(root)) root = r;
    }
    prev = { ph, v };
  }
  return at(root == null ? near : root);
}

// Body proportions for a 178 cm adult (segment lengths as fractions of height, Winter 2009), and
// drawing radii. fore runs from the elbow to the middle of the grip, not the wrist.
export const B = {
  ankleH: 7, shin: 43.8, thigh: 43.6, torso: 51, hipHalf: 9, shHalf: 19, upper: 32, fore: 33, footBack: 5, footFwd: 21, neck: 24,
  r: { foot: 4.2, shin: 4.8, knee: 5.6, thigh: 7.6, pelvis: 10.5, trunk: 11.5, trunkHalf: 5, shoulders: 6.8, neck: 5.2, head: 11, upper: 5, fore: 4.1, hand: 4.4 },
};
export const ARM = B.upper + B.fore;

// A flat foot: ankle point, toe direction (unit, x-z plane).
export function flatFoot(ankle, dir) {
  return { heel: add(ankle, add(mul(dir, -B.footBack), [0, -3, 0])), toe: add(ankle, add(mul(dir, B.footFwd), [0, -3.4, 0])) };
}
export const footDir = (side, out) => [Math.cos(out * RAD), 0, side * Math.sin(out * RAD)];
// Sideways distance of p from the line of a foot (seen from above), + toward the outside.
export function offFoot(p, ankle, dir, side) { const d = sub(p, ankle); return side * (d[2] * dir[0] - d[0] * dir[2]); }
// A knee bent so it sits over the line of the foot: where the circle of possible knees meets the
// upright plane through the foot, on the forward side. Solved exactly (no search).
export function kneeOverFoot(ankle, hip, dir, side) {
  const d = sub(hip, ankle), L = Math.max(Math.abs(B.shin - B.thigh) + 0.01, Math.min(len(d), B.shin + B.thigh - 0.001)), u = norm(d);
  const x = (B.shin * B.shin - B.thigh * B.thigh + L * L) / (2 * L), h = Math.sqrt(Math.max(0, B.shin * B.shin - x * x));
  const c = add(ankle, mul(u, x)), nP = [-dir[2], 0, dir[0]];
  const e1 = norm(sub(dir, mul(u, dot(dir, u)))), e2 = cross(u, e1);
  const A = h * dot(nP, e1), Bv = h * dot(nP, e2), C = dot(nP, sub(c, ankle)), R = Math.hypot(A, Bv);
  const base = Math.atan2(Bv, A), off = R > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, -C / R))) : 0;
  let best = null;
  for (const ph of [base + off, base - off]) {
    const w = add(mul(e1, Math.cos(ph)), mul(e2, Math.sin(ph))), k = add(c, mul(w, h));
    if (!best || dot(w, dir) > best.f) best = { k, f: dot(w, dir) };
  }
  return best.k;
}

// Centre of mass of lifter and load. Segment masses as fractions of body mass (Dempster, via Winter 2009).
export function com(J) {
  const parts = [];
  const seg = (a, b, m) => parts.push([mix(a, b, 0.5), m]);
  for (const s of [1, -1]) {
    const L = J.s[s];
    seg(L.heel, L.toe, 0.0145); seg(L.ankle, L.knee, 0.0465); seg(L.knee, L.hip, 0.1);
    seg(L.sh, L.elbow, 0.028); seg(L.elbow, L.hand, 0.022);
  }
  seg(J.hipC, J.shC, 0.497); parts.push([J.head, 0.081]);
  for (const p of J.props || []) if (p.mass) parts.push([p.c, p.mass]);
  let m = 0, c = [0, 0, 0];
  for (const [pt, w] of parts) { m += w; c = add(c, mul(pt, w)); }
  return mul(c, 1 / m);
}

// Largest change in any limb's length across frames (should be zero).
export function limbDrift(frames) {
  const segs = [['ankle', 'knee', B.shin], ['knee', 'hip', B.thigh], ['sh', 'elbow', B.upper], ['elbow', 'hand', B.fore]];
  let e = 0;
  for (const J of frames) for (const s of [1, -1]) for (const [a, b, l] of segs) e = Math.max(e, Math.abs(dist(J.s[s][a], J.s[s][b]) - l));
  for (const J of frames) e = Math.max(e, Math.abs(dist(J.hipC, J.shC) - B.torso));
  return e;
}

// The solid shapes of the limbs, as capsules { a, b, r, part }. The shin and thigh taper toward the
// ankle and knee in steps. Drawing and the clearance checks both use these, so what is checked is
// what is seen.
const TAPER = {
  shin: [[0, 0.45, 3.7], [0.3, 0.75, 4.3], [0.6, 1, 4.8]],
  thigh: [[0, 0.35, 5.9], [0.2, 0.6, 6.9], [0.45, 1, 7.6]],
};
export function limbCaps(J, legsOnly) {
  const out = [];
  for (const s of [1, -1]) {
    const L = J.s[s];
    for (const [part, a, b] of [['shin', L.ankle, L.knee], ['thigh', L.knee, L.hip]])
      for (const [t0, t1, r] of TAPER[part]) out.push({ a: mix(a, b, t0), b: mix(a, b, t1), r, part, side: s, leg: 1 });
    out.push({ a: L.knee, b: L.knee, r: B.r.knee, part: 'shin', side: s, leg: 1, ball: 1 });
    if (legsOnly) continue;
    out.push({ a: L.sh, b: L.elbow, r: B.r.upper, part: 'upper', side: s, arm: 1 });
    out.push({ a: L.elbow, b: L.hand, r: B.r.fore, part: 'fore', side: s, arm: 1 });
    out.push({ a: L.hand, b: L.hand, r: B.r.hand, part: 'hand', side: s, arm: 1, ball: 1 });
  }
  return out;
}
// Closest distance between segments ab and cd (3D).
export function segDist(a, b, c, d) {
  const u = sub(b, a), v = sub(d, c), w = sub(a, c);
  const A = dot(u, u), Bv = dot(u, v), C = dot(v, v), D = dot(u, w), E = dot(v, w), den = A * C - Bv * Bv;
  const cl = (x) => Math.max(0, Math.min(1, x));
  let s = den > 1e-9 ? cl((Bv * E - C * D) / den) : 0;
  let t = C > 1e-9 ? cl((Bv * s + E) / C) : 0;
  s = A > 1e-9 ? cl((Bv * t - D) / A) : 0;
  return dist(add(a, mul(u, s)), add(c, mul(v, t)));
}
// Clear space between a bar along z (centre c, radius br) and the legs: the bar is long, so this is
// the distance in the side plane. Negative means the bar is inside a leg, or behind its line.
export function barLegGap(J, c, br = 1.5) {
  let g = Infinity, axis = -Infinity;
  const cx = c[0], cy = c[1];
  const seg = (ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let t = l ? ((cx - ax) * dx + (cy - ay) * dy) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(ax + dx * t - cx, ay + dy * t - cy);
  };
  for (const s of [1, -1]) {
    const L = J.s[s];
    if (!L) continue;
    for (const [part, p, q] of [['shin', L.ankle, L.knee], ['thigh', L.knee, L.hip]]) {
      const dx = q[0] - p[0], dy = q[1] - p[1];
      for (const [t0, t1, r] of TAPER[part]) g = Math.min(g, seg(p[0] + dx * t0, p[1] + dy * t0, p[0] + dx * t1, p[1] + dy * t1) - r - br);
      const lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]);
      if (cy >= lo && cy <= hi && hi > lo) axis = Math.max(axis, p[0] + (dx * (cy - p[1])) / dy);
    }
    g = Math.min(g, Math.hypot(L.knee[0] - cx, L.knee[1] - cy) - B.r.knee - br);
  }
  return cx < axis ? -Math.abs(g) - (axis - cx) : g;
}
// Clear space between each arm and the legs (3D). Negative means they overlap.
export function armLegGap(J) {
  const caps = limbCaps(J);
  let g = Infinity;
  for (const a of caps) if (a.arm) for (const l of caps) if (l.leg && l.side === a.side) g = Math.min(g, segDist(a.a, a.b, l.a, l.b) - a.r - l.r);
  return g;
}

// Joint lists for the hips and shoulders from their centres and the body's side axis.
export function girdles(hipC, shC, side = [0, 0, 1]) {
  const s = {};
  for (const k of [1, -1]) s[k] = { hip: add(hipC, mul(side, k * B.hipHalf)), sh: add(shC, mul(side, k * B.shHalf)) };
  return s;
}

// ---------- Drawing ----------

const r1 = (x) => Math.round(x * 10) / 10;
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const c = (x) => Math.max(0, Math.min(255, Math.round(f >= 0 ? x + (255 - x) * f : x * (1 + f))));
  return 'rgb(' + c(r) + ',' + c(g) + ',' + c(b) + ')';
}
function hull(pts) {
  pts = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const ptsStr = (a) => a.map((q) => r1(q.x) + ',' + r1(q.y)).join(' ');

// An articulated manikin: chalk segments, darker ball joints, dark outlines. Worked muscles are
// drawn as their own shapes on top, main ones in the app's strong blue and supporting ones pale.
export const COLORS = { body: '#e2dfd8', joint: '#b9b6ae', work: '#1f5fbf', second: '#9fb6d6', line: '#0b0c0d', shoe: '#1d1e21', steel: '#d8d9d6', plate: '#4a4d53', plateEdge: '#a9abae', dbHead: '#5d6067', kit: '#4a4c52', floor: '#26272b', floorEdge: '#36383c' };

// cam: { yaw, pitch, w, h, center, k }. Yaw 0 looks at the lifter's right side; 90 looks from in front.
export function camera(cam) {
  const cy = Math.cos(cam.yaw * RAD), sy = Math.sin(cam.yaw * RAD), cp = Math.cos(cam.pitch * RAD), sp = Math.sin(cam.pitch * RAD), D = 420;
  const C = cam.center;
  const pr = (pt) => {
    const x = pt[0] - C[0], y = pt[1] - C[1], z = pt[2] - C[2];
    const X = x * cy - z * sy, d = x * sy + z * cy;
    const Y = y * cp - d * sp, depth = d * cp + y * sp, s = D / (D - depth);
    return { x: cam.w / 2 + X * s * cam.k, y: cam.h / 2 - Y * s * cam.k, d: depth, s: s * cam.k };
  };
  pr.view = [sy * cp, sp, cy * cp];
  return pr;
}

// Muscle names, as the exercise bank uses them.
export const MUSCLES = ['chest', 'front-delts', 'side-delts', 'rear-delts', 'triceps', 'biceps', 'forearms', 'abs', 'obliques', 'upper-back', 'traps', 'lats', 'lower-back', 'glutes', 'abductors', 'hip-flexors', 'quads', 'hamstrings', 'adductors', 'calves'];

// Shapes for one pose, back to front: { line } capsules, { dot } spheres, { poly } faces.
// The body is drawn in parts (a shoe, a shin, a thigh, the pelvis, the rib cage, an upper arm, a
// forearm and hand, the head). Parts sort by depth, and each draws its outline under its fills, so
// parts that overlap stay distinct and the figure reads against the stage.
//   opts.prime, opts.second: muscles worked (bank names), drawn as muscle shapes.
//   opts.build: 'female' for a narrower waist, wider hips and a female chest; otherwise male.
//   opts.work: without muscles, body parts tinted whole (thigh, shin, pelvis, trunk, upper, fore, shoulders).
export function drawPose(J, pr, opts = {}) {
  const P = opts.pal ? { ...COLORS, ...opts.pal } : COLORS, fem = opts.build === 'female';
  const prime = new Set(opts.prime || []), second = new Set(opts.second || []), work = new Set(opts.work || []);
  const out = [], view = pr.view;
  const tone = (d) => Math.max(-0.3, Math.min(0.04, d / 300));
  const lw = (s) => Math.max(0.8, 1.15 * s);
  let g = null;
  const begin = () => { g = { items: [], ds: [] }; };
  const end = () => { if (g.items.length) out.push({ group: 1, d: g.ds.reduce((a, b) => a + b, 0) / g.ds.length, items: g.items }); g = null; };
  const push = (L, d, s) => g.items.push({ L, d, s });
  // A spindle: circles along a to b with radii prof [[t, r]], wrapped in one outline.
  const spindle = (a, b, prof, col, o = {}) => {
    const C = prof.map(([t, r]) => { const q = pr(mix(a, b, t)); return { x: q.x, y: q.y, R: r * q.s, d: q.d, s: q.s }; });
    const ring = (k, dx, dy) => {
      const pts = [];
      for (const c of C) for (let i = 0; i < 16; i++) { const an = (i / 16) * Math.PI * 2; pts.push({ x: c.x + dx * c.R + c.R * k * Math.cos(an), y: c.y + dy * c.R + c.R * k * Math.sin(an) }); }
      return ptsStr(hull(pts));
    };
    const d = C.reduce((s, c) => s + c.d, 0) / C.length + (o.bias || 0), f = tone(d), w = lw(C[0].s), L = o.layer || 1;
    if (!o.free) g.ds.push(d);
    const outer = ring(1, 0, 0);
    if (o.line !== false) push(0, d, { poly: 1, pts: outer, c: P.line, o: 1, s: P.line, sw: r1(2 * w) });
    const op = o.op == null ? 1 : o.op;
    push(L, d, o.soft ? { poly: 1, pts: outer, c: shade(col, f), o: op, s: shade(col, f - 0.3), sw: r1(w * 0.6), so: op } : { poly: 1, pts: outer, c: shade(col, f), o: op });
    if (o.hl !== false) push(L + 0.5, d + 0.01, { poly: 1, pts: ring(0.42, -0.3, -0.32), c: shade(col, f + 0.18), o: op });
  };
  const joint = (c, r) => {
    const A = pr(c), R = r * A.s, d = A.d, f = tone(d);
    g.ds.push(d);
    push(0, d, { dot: 1, x: r1(A.x), y: r1(A.y), r: r1(R + lw(A.s)), c: P.line });
    push(1, d, { dot: 1, x: r1(A.x), y: r1(A.y), r: r1(R), c: shade(P.joint, f) });
    push(1.5, d + 0.01, { dot: 1, x: r1(A.x - R * 0.28), y: r1(A.y - R * 0.3), r: r1(R * 0.4), c: shade(P.joint, f + 0.2) });
  };
  // Muscles sit off the bone toward dir. A form muscle (glutes, calves, chest, upper traps,
  // the shoulder cap) is part of the body's shape and is always drawn, in the body colour unless
  // worked. A worked muscle also gets a tint over its part that fades as it turns away from the
  // camera, so nothing pops in or out during a rep. The rest stay inside their limb's outline.
  const muscle = (name, a, b, prof, dir, form) => {
    const c = prime.has(name) ? P.work : second.has(name) ? P.second : null;
    if (form) spindle(a, b, prof, c || P.body, { free: true, hl: !c });
    if (!c) return;
    const v = smooth(-0.75, 0.2, dot(dir, view));
    if (v < 0.03) return;
    spindle(a, b, form ? prof.map(([t, r]) => [t, r * 0.9]) : prof, c, { layer: 2, free: true, line: false, hl: false, soft: true, op: r1(0.92 * v) });
  };
  const tint = (part) => (work.has(part) ? P.work : P.body);

  const u = norm(sub(J.shC, J.hipC)), TL = dist(J.hipC, J.shC);
  const flat = (v) => norm(sub(v, mul(u, dot(v, u))));
  const sideH = flat(sub(J.s[1].hip, J.s[-1].hip)), sideS = flat(sub(J.s[1].sh, J.s[-1].sh));
  const fwH = norm(cross(u, sideH)), fwS = norm(cross(u, sideS));
  // A point on the trunk: t up from the hips (share of hips to shoulders), side and forward in cm.
  const T = (t, sd, fw, hips) => add(add(add(J.hipC, mul(u, t * TL)), mul(hips ? sideH : sideS, sd)), mul(hips ? fwH : fwS, fw));
  const perp = (v, axis) => { const p = sub(v, mul(axis, dot(v, axis))); return len(p) > 1e-3 ? norm(p) : null; };

  for (const k of [1, -1]) {
    const L = J.s[k], out_ = mul(sideH, k), outS = mul(sideS, k);
    // Shoe and ankle
    begin();
    spindle(add(L.heel, [0, 1, 0]), add(L.toe, [0, 0.6, 0]), [[0, 4], [0.35, 4.4], [1, 3]], P.shoe, { hl: false });
    joint(L.ankle, 3.6);
    end();
    // Shin, knee and calf
    begin();
    const sdir = norm(sub(L.ankle, L.knee)), shinFront = norm(cross(sideH, sdir));
    spindle(L.knee, L.ankle, [[0.08, 5], [0.3, 5.3], [0.7, 3.8], [0.92, 3.1]], tint('shin'));
    joint(L.knee, 4.9);
    muscle('calves', add(mix(L.knee, L.ankle, 0.12), mul(shinFront, -2)), add(mix(L.knee, L.ankle, 0.58), mul(shinFront, -1.4)), [[0, 3.6], [0.4, 4.4], [1, 2.4]], mul(shinFront, -1), true);
    end();
    // Thigh
    begin();
    const tdir = norm(sub(L.knee, L.hip)), front = norm(cross(sideH, tdir)), inner = perp(mul(out_, -1), tdir) || mul(out_, -1);
    const on = (t, v, r) => add(mix(L.hip, L.knee, t), mul(v, r));
    spindle(L.hip, L.knee, [[0.06, 7.6], [0.35, 7.9], [0.75, 6.2], [0.94, 5.1]], tint('thigh'));
    muscle('hamstrings', on(0.18, front, -2.6), on(0.86, front, -2), [[0, 4.4], [0.45, 5], [1, 3]], mul(front, -1));
    muscle('quads', on(0.2, front, 2.6), on(0.9, front, 2), [[0, 4.6], [0.55, 5], [1, 3.4]], front);
    muscle('adductors', on(0.12, inner, 3), on(0.62, inner, 2.6), [[0, 4.4], [0.4, 4.2], [1, 2.4]], inner);
    muscle('hip-flexors', add(T(0.1, k * 7, 7, 1), [0, 0, 0]), on(0.2, front, 4), [[0, 3.2], [1, 3]], fwH);
    end();
    // Upper arm: shoulder joint, deltoid heads, biceps and triceps
    begin();
    const adir = norm(sub(L.elbow, L.sh)), fdir = norm(sub(L.hand, L.elbow));
    const bend = perp(fdir, adir) || perp(fwS, adir) || fwS;
    spindle(L.sh, L.elbow, [[0.1, 5.2], [0.4, 5.1], [0.9, 3.9]], tint('upper'));
    joint(L.sh, 5.6);
    joint(L.elbow, 3.9);
    const fwA = perp(fwS, adir) || fwS, outA = perp(outS, adir) || outS;
    muscle('delts', add(L.sh, mul(u, 1.2)), mix(L.sh, L.elbow, 0.3), [[0, 6.3], [0.5, 5.8], [1, 4.4]], outA, true);
    muscle('front-delts', add(L.sh, add(mul(fwA, 2.6), mul(u, 1))), add(mix(L.sh, L.elbow, 0.28), mul(fwA, 2)), [[0, 4.2], [1, 3]], fwA);
    muscle('side-delts', add(L.sh, add(mul(outA, 2.6), mul(u, 1.5))), add(mix(L.sh, L.elbow, 0.3), mul(outA, 2)), [[0, 4.4], [1, 3]], outA);
    muscle('rear-delts', add(L.sh, add(mul(fwA, -2.6), mul(u, 1))), add(mix(L.sh, L.elbow, 0.28), mul(fwA, -2)), [[0, 4.2], [1, 3]], mul(fwA, -1));
    muscle('biceps', add(mix(L.sh, L.elbow, 0.3), mul(bend, 1.8)), add(mix(L.sh, L.elbow, 0.86), mul(bend, 1.4)), [[0, 2.8], [0.5, 3.3], [1, 2.4]], bend);
    muscle('triceps', add(mix(L.sh, L.elbow, 0.22), mul(bend, -1.8)), add(mix(L.sh, L.elbow, 0.88), mul(bend, -1.4)), [[0, 3], [0.45, 3.4], [1, 2.4]], mul(bend, -1));
    end();
    // Forearm, wrist and hand
    begin();
    const wrist = add(L.hand, mul(fdir, -5.5));
    spindle(L.elbow, wrist, [[0.08, 4.3], [0.3, 4.5], [0.95, 2.9]], tint('fore'));
    joint(wrist, 2.8);
    spindle(add(wrist, mul(fdir, 2.6)), add(L.hand, mul(fdir, 1.5)), [[0, 3.4], [0.6, 4], [1, 3.4]], P.body);
    const fside = perp(mul(bend, -1), fdir) || outS;
    muscle('forearms', add(mix(L.elbow, wrist, 0.1), mul(fside, 1)), add(mix(L.elbow, wrist, 0.62), mul(fside, 0.6)), [[0, 3.4], [0.4, 3.8], [1, 2.4]], fside);
    end();
  }

  // The pelvis, a waist joint and the rib cage, each lofted from oval rings.
  const loft = (rings, col) => {
    const R = rings.map(([t, hw, hd, fo]) => {
      const sd = norm(mix(sideH, sideS, smooth(0.15, 0.6, t))), fw = norm(cross(u, sd));
      const c = add(add(J.hipC, mul(u, t * TL)), mul(fw, fo)), pts = [];
      for (let i = 0; i < 16; i++) { const an = (i / 16) * Math.PI * 2; pts.push(pr(add(c, add(mul(sd, hw * Math.cos(an)), mul(fw, hd * Math.sin(an)))))); }
      return { c: pr(c), pts };
    });
    const all = hull(R.flatMap((r) => r.pts)), d = R.reduce((s, r) => s + r.c.d, 0) / R.length, w = lw(R[0].c.s);
    const m = R.reduce((s, r) => ({ x: s.x + r.c.x / R.length, y: s.y + r.c.y / R.length }), { x: 0, y: 0 });
    g.ds.push(d);
    push(0, d, { poly: 1, pts: ptsStr(all), c: P.line, o: 1, s: P.line, sw: r1(2 * w) });
    push(1, d, { poly: 1, pts: ptsStr(all), c: shade(col, tone(d)), o: 1 });
    push(1.5, d + 0.01, { poly: 1, pts: ptsStr(all.map((q) => ({ x: m.x + (q.x - m.x) * 0.5 - 0.1 * Math.abs(q.x - m.x), y: m.y + (q.y - m.y) * 0.5 - 0.14 * Math.abs(q.y - m.y) }))), c: shade(col, tone(d) + 0.12), o: 1 });
  };
  begin();
  loft(fem ? [[-0.16, 14, 10.5, -1.2], [0.02, 16.8, 11.5, -1.2], [0.16, 13.5, 9.5, 0]] : [[-0.16, 12.5, 10, -1], [0.02, 14.8, 10.8, -1], [0.16, 12.8, 9.5, 0]], tint('pelvis'));
  for (const k of [1, -1]) {
    muscle('glutes', T(0.08, k * (fem ? 7.4 : 6.8), -6.8, 1), T(-0.12, k * (fem ? 6.8 : 6.2), -6.4, 1), fem ? [[0, 5.6], [0.5, 6.3], [1, 5.4]] : [[0, 5.2], [0.5, 5.8], [1, 5]], mul(fwH, -1), true);
    muscle('abductors', T(0.1, k * 11.5, -2, 1), T(0.0, k * 12, -1.5, 1), [[0, 3.8], [1, 3.4]], mul(sideH, k));
  }
  end();
  begin();
  joint(T(0.27, 0, -0.5, 1), fem ? 8.4 : 9.2);
  muscle('abs', T(0.12, 0, 6, 1), T(0.58, 0, 7.5), [[0, 4.2], [0.5, 4.8], [1, 4.4]], fwS);
  for (const k of [1, -1]) muscle('obliques', T(0.14, k * 9.5, 2, 1), T(0.5, k * 10.5, 3), [[0, 3.4], [0.5, 3.8], [1, 3]], norm(add(mul(sideS, k), mul(fwS, 0.4))));
  end();
  begin();
  loft(fem ? [[0.38, 11.5, 9, 0.5], [0.62, 14, 10.5, 1], [0.85, 15, 9.5, 0.5], [0.99, 10.5, 6.8, 0]] : [[0.38, 13, 9.8, 0.5], [0.62, 16, 11.5, 1.5], [0.85, 17.5, 10.5, 0.8], [0.99, 11.5, 7.2, 0]], work.has('trunk') ? P.work : work.has('shoulders') ? P.work : P.body);
  for (const k of [1, -1]) {
    // Male pecs: a broad, flat plate from the breastbone to the shoulder, high on the rib cage.
    // Female: the breast is part of the body's shape, and a worked chest tints the pectoral above it.
    if (fem) { muscle('breast', T(0.68, k * 5.5, 8.6), T(0.66, k * 9, 8), [[0, 4.4], [0.5, 4.8], [1, 4]], fwS, true); muscle('chest', T(0.86, k * 1.8, 7.4), T(0.87, k * 11.5, 5.6), [[0, 3], [0.45, 3.4], [1, 2.8]], fwS); }
    else muscle('chest', T(0.84, k * 1.8, 8.4), T(0.86, k * 12.5, 6.2), [[0, 3.6], [0.45, 4], [1, 3.2]], fwS, true);
    muscle('lower-back', T(0.08, k * 3.2, -7.4, 1), T(0.62, k * 3.4, -8.2), [[0, 2.8], [0.3, 3.3], [0.7, 3.1], [1, 2.3]], mul(fwS, -1));
    muscle('lats', T(0.8, k * 11, -4), T(0.36, k * 8.5, -5), [[0, 4.4], [0.4, 4.8], [1, 2.6]], norm(add(mul(fwS, -1), mul(sideS, k * 0.8))));
    muscle('upper-back', T(0.9, k * 4, -6.6), T(0.7, k * 8.5, -7), [[0, 3.4], [0.5, 3.8], [1, 3]], mul(fwS, -1));
    muscle('traps', T(1.06, k * 2, -2.5), J.s[k].sh, [[0, 3.6], [0.5, 4.2], [1, 3]], norm(add(u, mul(fwS, -0.6))), true);
    muscle('traps', T(1.0, k * 2, -4.5), T(0.72, k * 4, -7), [[0, 3.4], [1, 2.2]], mul(fwS, -1));
  }
  end();
  // Neck, and the head as an egg with the chin forward, so it shows where the lifter looks.
  const hUp = norm(sub(J.head, J.shC)), face = perp(fwS, hUp) || fwS;
  begin();
  spindle(T(0.97, 0, 0), add(J.head, mul(hUp, -6)), [[0, 4.3], [1, 3.9]], P.body, { hl: false });
  end();
  begin();
  spindle(add(J.head, add(mul(hUp, 2.5), mul(face, -0.8))), add(J.head, add(mul(hUp, -4), mul(face, 3))), [[0, 9.2], [0.55, 8.4], [1, 6]], P.body);
  end();

  // Props, each piece sorted on its own.
  const capP = (a, b, r, c, bias = 0, line = false) => {
    begin();
    const A = pr(a), Bp = pr(b), d = (A.d + Bp.d) / 2 + bias, w = r * (A.s + Bp.s), f = tone(d), seg = (x1, y1, x2, y2, ww, cc) => ({ line: 1, x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), w: r1(ww), c: cc });
    g.ds.push(d);
    if (line) push(0, d, seg(A.x, A.y, Bp.x, Bp.y, w + 2 * lw((A.s + Bp.s) / 2), P.line));
    push(1, d, seg(A.x, A.y, Bp.x, Bp.y, w, shade(c, f)));
    push(2, d, seg(A.x - w * 0.14, A.y - w * 0.16, Bp.x - w * 0.14, Bp.y - w * 0.16, w * 0.34, shade(c, f + 0.16)));
    end();
  };
  const ballP = (a, r, c, bias = 0) => { begin(); spindle(a, a, [[0, r]], c, { bias }); end(); };
  for (const p of J.props || []) drawProp(p, pr, out, capP, ballP, P);

  out.sort((a, b) => a.d - b.d);
  const res = [];
  for (const q of out) {
    if (!q.group) { res.push(q); continue; }
    q.items.sort((a, b) => a.L - b.L || a.d - b.d);
    for (const it of q.items) res.push(it.s);
  }
  return res;
}

function drawProp(p, pr, out, cap, ball, P) {
  if (p.t === 'bar') {
    const ax = p.axis || [0, 0, 1], half = (p.len || 220) / 2;
    const n = Math.ceil((2 * half) / 12); // in short pieces, so each sorts by its own depth
    for (let i = 0; i < n; i++) cap(add(p.c, mul(ax, -half + (2 * half * i) / n)), add(p.c, mul(ax, -half + (2 * half * (i + 1)) / n)), 1.5, P.steel);
    const f = Math.abs(dot(ax, pr.view)), o = r1((1 - 0.8 * f) * (1 - 0.9 * smooth(0.85, 0.97, f))); // a plate seen face on is all but clear, so the legs behind it show
    for (const z of p.plates || [70, 76]) for (const k of [1, -1]) plate(add(p.c, mul(ax, k * z)), ax, p.r || 22.5, 5.5, o, pr, out, P);
  } else if (p.t === 'db') {
    const ax = p.axis, hr = p.r || 6.5;
    cap(add(p.c, mul(ax, -8)), add(p.c, mul(ax, 8)), 1.8, P.steel);
    for (const k of [1, -1]) cap(add(p.c, mul(ax, k * 9)), add(p.c, mul(ax, k * 14)), hr, P.dbHead, 0, true);
  } else if (p.t === 'rod') {
    cap(p.a, p.b, p.r || 1.6, p.col || P.steel, p.bias || 0);
  } else if (p.t === 'ball') {
    ball(p.c, p.r, p.col || P.kit, p.bias || 0);
  } else if (p.t === 'box') {
    box(p, pr, out);
  }
}

function plate(c, ax, r, th, o, pr, out, P) {
  const a1 = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), a2 = cross(ax, a1);
  const ring = [], f0 = [], f1 = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, rim = add(c, add(mul(a1, r * Math.cos(a)), mul(a2, r * Math.sin(a))));
    const p0 = pr(add(rim, mul(ax, -th / 2))), p1 = pr(add(rim, mul(ax, th / 2)));
    ring.push(p0, p1); f0.push(p0); f1.push(p1);
  }
  const c0 = pr(add(c, mul(ax, -th / 2))), c1 = pr(add(c, mul(ax, th / 2))), near = c1.d > c0.d;
  const d = (c0.d + c1.d) / 2;
  out.push({ poly: 1, pts: ptsStr(hull(ring)), c: shade(P.plate, -0.45), o, d });
  out.push({ poly: 1, pts: ptsStr(near ? f1 : f0), c: P.plate, o, s: P.plateEdge, d: d + 0.02 });
  const hub = near ? c1 : c0;
  out.push({ dot: 1, x: r1(hub.x), y: r1(hub.y), r: r1(3 * hub.s), c: P.steel, d: d + 0.03 });
}

// A box: centre c, unit axes ax[3], half sizes h[3]. Drawn as its outline plus the faces turned to
// the camera. bias pushes it behind (negative) or in front of the body in the sort.
function box(p, pr, out) {
  const { c, ax, h } = p, base = p.col || COLORS.kit, bias = p.bias == null ? -400 : p.bias;
  const corner = (i, j, k) => add(c, add(add(mul(ax[0], i * h[0]), mul(ax[1], j * h[1])), mul(ax[2], k * h[2])));
  const P = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) P.push(pr(corner(i, j, k)));
  const d = pr(c).d + bias;
  out.push({ poly: 1, pts: ptsStr(hull(P)), c: shade(base, -0.3), o: 1, d });
  const light = [0.35, 0.8, 0.45];
  for (let a = 0; a < 3; a++) for (const sgn of [-1, 1]) {
    const n = mul(ax[a], sgn);
    if (dot(n, pr.view) <= 0.02) continue;
    const b1 = (a + 1) % 3, b2 = (a + 2) % 3, f = [];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = [0, 0, 0]; v[a] = sgn; v[b1] = i; v[b2] = j;
      f.push(pr(corner(v[0], v[1], v[2])));
    }
    out.push({ poly: 1, pts: ptsStr(f), c: shade(base, Math.max(-0.25, Math.min(0.25, dot(n, norm(light)) * 0.3))), o: 1, d: d + 0.01 });
  }
}

// Floor quad, plus world-space guide lines and a path, projected.
export function drawGuides(pr, g) {
  const res = {};
  if (g.floor) {
    const [x0, x1, z0, z1] = g.floor;
    res.floor = ptsStr([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]].map(pr));
  }
  const ln = (a, b) => { const A = pr(a), Bp = pr(b); return { x1: r1(A.x), y1: r1(A.y), x2: r1(Bp.x), y2: r1(Bp.y) }; };
  if (g.mid) res.mid = ln(g.mid[0], g.mid[1]);
  if (g.plumb) res.plumb = ln(g.plumb[0], g.plumb[1]);
  if (g.path) res.path = ptsStr(g.path.map(pr));
  return res;
}

// One SVG string (for the app): guides, then the figure.
export function toSvg(shapes, guides, w, h, label) {
  const p = [];
  if (guides.floor) p.push(`<polygon points="${guides.floor}" fill="${COLORS.floor}" stroke="${COLORS.floorEdge}"/>`);
  if (guides.mid) p.push(`<line x1="${guides.mid.x1}" y1="${guides.mid.y1}" x2="${guides.mid.x2}" y2="${guides.mid.y2}" stroke="#8b8e93" stroke-width="2" stroke-dasharray="4 4"/>`);
  for (const s of shapes) p.push(shapeSvg(s));
  if (guides.path) p.push(`<polyline points="${guides.path}" fill="none" stroke="${COLORS.work}" stroke-width="3" stroke-linecap="round"/>`);
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${p.join('')}</svg>`;
}
export function shapeSvg(s) {
  if (s.line) return `<path d="M${s.x1} ${s.y1}L${s.x2} ${s.y2}" stroke="${s.c}" stroke-width="${s.w}" stroke-linecap="round" fill="none"/>`;
  if (s.dot) return `<path d="M${s.x} ${s.y}L${s.x} ${s.y}" stroke="${s.c}" stroke-width="${2 * s.r}" stroke-linecap="round" fill="none"/>`;
  return `<path d="M${s.pts.replace(/ /g, 'L')}Z" fill="${s.c}" fill-opacity="${s.o}"${s.s ? ` stroke="${s.s}" stroke-width="${s.sw || 1.5}" stroke-linejoin="round"${s.so != null && s.so < 1 ? ` stroke-opacity="${s.so}"` : ''}` : ''}/>`;
}
