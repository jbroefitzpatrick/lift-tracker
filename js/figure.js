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
// A dumbbell handle's axis for a hand: always square to the forearm, as a fist holds it. Neutral
// grip (palms in) keeps it in the side plane, an overhand or underhand grip keeps it across the body
// as near as the forearm allows. A dumbbell is the same both ways round, so the sign doesn't matter.
export function gripAxis(J, k, neutral) {
  const f = norm(sub(J.s[k].hand, J.s[k].elbow)), off = (v) => sub(v, mul(f, dot(v, f)));
  const across = off([0, 0, 1]), inPlane = cross(f, [0, 0, 1]);
  if (neutral) return len(inPlane) > 0.3 ? norm(inPlane) : norm(add(inPlane, mul(across, 0.3)));
  const l = len(across);
  return norm(l > 0.6 ? across : add(across, mul(inPlane, (0.6 - l) * 1.6)));
}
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
// Held gear clear of the body, over a whole rep: a bar, dumbbell or cable bar in the hands must not
// pass through the legs, trunk, head or upper arms. Each frame carries mk(J), which builds its gear
// from the hands. Each piece gets one way out for the whole rep (taken where it goes in deepest, and
// never back through the body), then each frame moves the hands along it just far enough, a bar both
// hands together, and solves the elbows again so the limbs keep their length (a straight arm turns
// at the shoulder instead). One direction and a smoothed distance keep the hands from jumping.
const PAD = 0.6;
const ptSegV = (p, a, b) => { const ab = sub(b, a), l = dot(ab, ab), t = l ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l)) : 0; return sub(p, add(a, mul(ab, t))); };
function heldPieces(J, props) {
  const mid = mix(J.s[1].hand, J.s[-1].hand, 0.5), out = [];
  props.forEach((p, i) => {
    const pts = [];
    let who;
    if (p.t === 'bar') {
      const ax = p.axis || [0, 0, 1], half = (p.len ?? 220) / 2;
      for (let z = -half; z <= half; z += 3) pts.push([add(p.c, mul(ax, z)), 1.5]);
      who = [1, -1];
    } else if (p.t === 'db') {
      for (const k of [1, -1]) for (let z = 9; z <= 14; z += 2.5) pts.push([add(p.c, mul(p.axis, k * z)), p.r || 6.5]);
      who = dist(p.c, J.s[1].hand) < 1 ? [1] : dist(p.c, J.s[-1].hand) < 1 ? [-1] : [1, -1];
    } else if (p.t === 'rod' && !p.col && dist(mix(p.a, p.b, 0.5), mid) < 3) {
      for (let j = 0; j <= 12; j++) pts.push([mix(p.a, p.b, j / 12), p.r || 1.6]);
      who = [1, -1];
    } else return;
    out.push({ i, pts, who, c: p.t === 'rod' ? mix(p.a, p.b, 0.5) : p.c });
  });
  return out;
}
function bodyCaps(J) {
  const caps = limbCaps(J).filter((c) => c.part !== 'hand' && c.part !== 'fore');
  caps.push({ a: J.hipC, b: J.shC, r: 10.5 }, { a: J.head, b: J.head, r: 9.5 });
  return caps;
}
function pierce(pc, caps) {
  let worst = 0, dir = [0, 0, 0];
  for (const [q, r] of pc.pts) for (const c of caps) {
    const v = ptSegV(q, c.a, c.b), pen = c.r + r + PAD - len(v);
    if (pen > 0) { dir = add(dir, mul(norm(v), pen)); worst = Math.max(worst, pen); }
  }
  return { worst, dir };
}
function moveHands(J, who, d) {
  const s = {};
  for (const k of [1, -1]) {
    const L = J.s[k];
    if (!who.includes(k) || len(d) < 1e-6) { s[k] = L; continue; }
    // A straight arm has no bend of its own: it bends the natural way, elbow back and a little out.
    const target = add(L.hand, d), pole = sub(L.elbow, mix(L.sh, L.hand, 0.5));
    const rest = add(mul(J.fw ? norm(J.fw) : [1, 0, 0], -1), mul(norm(sub(L.sh, J.shC)), 0.3));
    const elbow = ik(L.sh, target, B.upper, B.fore, len(pole) > 3 ? pole : add(pole, mul(rest, 3 - len(pole))));
    s[k] = { ...L, elbow, hand: add(elbow, mul(norm(sub(target, elbow)), B.fore)) };
  }
  return { ...J, s };
}
export function clearFrames(frames) {
  const n = frames.length, dirs = new Map();
  // One way out per piece: where it goes in deepest, away from the body's front line.
  frames.forEach((J) => {
    const caps = bodyCaps(J), front = J.fw ? norm(J.fw) : null;
    for (const pc of heldPieces(J, J.props)) {
      const { worst, dir } = pierce(pc, caps);
      if (worst < 0.3 || (dirs.get(pc.i)?.worst ?? 0) >= worst) continue;
      // A bar across the shoulders goes back off them; anything else goes out the front.
      const away = front && dist(pc.c, J.shC) > 20 ? front : norm(ptSegV(pc.c, J.hipC, J.shC));
      let nv = len(dir) > 1e-6 ? norm(dir) : away;
      if (dot(nv, away) < 0) nv = sub(nv, mul(away, 2 * dot(nv, away)));
      dirs.set(pc.i, { worst, d: norm(add(nv, mul(away, 0.4))), who: pc.who });
    }
  });
  if (!dirs.size) return;
  // How far along it each frame needs, then a light smoothing that never goes below the need.
  for (const [i, D] of dirs) {
    const need = frames.map((J) => {
      const clear = (t) => { const Q = moveHands(J, D.who, mul(D.d, t)); const pc = heldPieces(Q, J.mk(Q)).find((x) => x.i === i); return !pc || pierce(pc, bodyCaps(Q)).worst < 0.05; };
      if (clear(0)) return 0;
      let lo = 0, hi = 4;
      while (!clear(hi) && hi < 40) { lo = hi; hi *= 1.6; }
      for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (clear(m)) hi = m; else lo = m; }
      return hi;
    });
    const wide = need.map((_, j) => Math.max(...[-2, -1, 0, 1, 2].map((o) => need[Math.min(n - 1, Math.max(0, j + o))])));
    const t = wide.map((_, j) => { let a = 0, w = 0; for (const [o, k] of [[-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1]]) { a += wide[Math.min(n - 1, Math.max(0, j + o))] * k; w += k; } return Math.max(need[j], a / w); });
    frames.forEach((J, j) => { if (t[j] > 0) { const Q = moveHands(J, D.who, mul(D.d, t[j])); J.s = Q.s; } });
  }
  for (const J of frames) J.props = J.mk(J);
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
export const COLORS = { body: '#e2dfd8', joint: '#cdcac2', work: '#1f5fbf', second: '#9fb6d6', line: '#2e3034', shoe: '#1d1e21', steel: '#d8d9d6', plate: '#4a4d53', plateEdge: '#a9abae', dbHead: '#5d6067', kit: '#4a4c52', floor: '#26272b', floorEdge: '#36383c' };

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
  pr.eye = add(C, mul(pr.view, D)); // where the camera sits, for which face of a thin part shows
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
  // b breaks exact ties: left and right limbs in a mirrored pose sit at the same depth.
  // p3: points along the part, for telling whether a box (a bench, a pad) is in front of it.
  const begin = (b = 0) => { g = { items: [], ds: [], b, p3: [] }; };
  // A group of tints only (abs and obliques) has no solid parts; it takes the depth of its pieces.
  const end = () => { if (g.items.length) { const ds = g.ds.length ? g.ds : g.items.map((it) => it.d); out.push({ group: 1, d: ds.reduce((a, b) => a + b, 0) / ds.length + g.b, items: g.items, p3: g.p3 }); } g = null; };
  const push = (L, d, s) => g.items.push({ L, d, s });
  // A spindle: circles along a to b with radii prof [[t, r]], wrapped in one outline.
  // A profile entry [t, r, dir, off] sits off the axis by off cm toward dir (a muscle belly).
  const spindle = (a, b, prof, col, o = {}) => blob(prof.map(([t, r, v, off]) => [v ? add(mix(a, b, t), mul(v, off)) : mix(a, b, t), r]), col, o);
  // A blob: circles [[point, r]] wrapped in one outline (a spindle when the points lie on a line).
  const blob = (cs, col, o = {}) => {
    const C = cs.map(([p, r]) => { const q = pr(p); return { x: q.x, y: q.y, R: r * q.s, d: q.d, s: q.s }; });
    const ring = (k, dx, dy) => {
      const pts = [];
      for (const c of C) for (let i = 0; i < 24; i++) { const an = (i / 24) * Math.PI * 2; pts.push({ x: c.x + dx * c.R + c.R * k * Math.cos(an), y: c.y + dy * c.R + c.R * k * Math.sin(an) }); }
      return ptsStr(hull(pts));
    };
    // o.core: only the first core circles (the bone's axis) set the depth and the box points, so belly
    // circles that swell and shrink with the joint never move the part in the draw order.
    const nC = o.core || C.length, Cd = C.slice(0, nC);
    const d = Cd.reduce((s, c) => s + c.d, 0) / nC + (o.bias || 0), f = tone(d), w = lw(C[0].s), L = o.layer || 1;
    if (!o.free) { g.ds.push(d); for (const [p] of cs.slice(0, nC)) g.p3.push(p); }
    const outer = ring(1, 0, 0);
    if (o.line !== false) push(0, d, { poly: 1, pts: outer, c: P.line, o: 1, s: P.line, sw: r1(1.5 * w) });
    const op = o.op == null ? 1 : o.op;
    push(L, d, o.rise ? { poly: 1, pts: outer, c: shade(col, f - 0.08), o: op } : o.soft ? { poly: 1, pts: outer, c: shade(col, f), o: op, s: shade(col, f - 0.18), sw: r1(w * 0.4), so: op } : o.contour ? { poly: 1, pts: outer, c: shade(col, f), o: op, s: shade(col, f - 0.2), sw: r1(w * 0.55) } : { poly: 1, pts: outer, c: shade(col, f), o: op });
    // rise: a form that swells out of the surface (the female breast). No contour; a lit face over a
    // slightly darker one leaves a soft shadow crescent under it, so it reads as a rise in the trunk.
    if (o.rise) push(L + 0.5, d + 0.01, { poly: 1, pts: ring(0.84, -0.04, -0.15), c: shade(col, f + 0.02), o: op });
    if (o.hl !== false) { push(L + 0.5, d + 0.01, { poly: 1, pts: ring(0.62, -0.2, -0.22), c: shade(col, f + 0.07), o: op }); push(L + 0.6, d + 0.011, { poly: 1, pts: ring(0.34, -0.34, -0.36), c: shade(col, f + 0.15), o: op }); }
  };
  const joint = (c, r) => {
    const A = pr(c), R = r * A.s, d = A.d, f = tone(d);
    g.ds.push(d); g.p3.push(c);
    push(0, d, { dot: 1, x: r1(A.x), y: r1(A.y), r: r1(R + 0.75 * lw(A.s)), c: P.line });
    push(1, d, { dot: 1, x: r1(A.x), y: r1(A.y), r: r1(R), c: shade(P.joint, f) });
    push(1.5, d + 0.01, { dot: 1, x: r1(A.x - R * 0.28), y: r1(A.y - R * 0.3), r: r1(R * 0.4), c: shade(P.joint, f + 0.2) });
  };
  // Muscles sit off the bone toward dir. A form muscle (glutes, calves, chest, upper traps,
  // the shoulder cap) is part of the body's shape and is always drawn, in the body colour unless
  // worked. A worked muscle also gets a tint over its part that fades as it turns away from the
  // camera, so nothing pops in or out during a rep. The rest stay inside their limb's outline.
  const muscle = (name, a, b, prof, dir, form) => {
    const c = prime.has(name) ? P.work : second.has(name) ? P.second : null;
    // A soft contour, so the form reads inside the outline too. 'rise' (the female breast) has no contour
    // or highlight: it shades into the trunk as a smooth rise, not a ball with its own outline.
    if (form) spindle(a, b, prof, c || P.body, form === 'rise' ? { free: true, hl: false, rise: true } : { free: true, hl: !c, contour: true });
    if (!c) return;
    const v = smooth(-0.75, 0.2, dot(dir, view));
    if (v < 0.03) return;
    spindle(a, b, form ? prof.map(([t, r]) => [t, r * 0.9]) : prof, c, { layer: 2, free: true, line: false, hl: false, soft: true, op: r1(0.92 * v) });
  };
  // A muscle made of several circles (a glute is a rounded quadrant, a lat a fan), not a capsule.
  const formBlob = (name, cs, dir, form = true) => {
    const c = prime.has(name) ? P.work : second.has(name) ? P.second : null;
    if (form) blob(cs, c || P.body, { free: true, hl: !c, contour: true });
    if (!c) return;
    const v = smooth(-0.75, 0.2, dot(dir, view));
    if (v >= 0.03) blob(cs.map(([p, r]) => [p, r * 0.88]), c, { layer: 2, free: true, line: false, hl: false, soft: true, op: r1(0.92 * v) });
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
    begin(k * 1e-3);
    spindle(add(L.heel, [0, 1, 0]), add(L.toe, [0, 0.6, 0]), [[0, 4], [0.35, 4.4], [1, 3]], P.shoe, { hl: false });
    joint(L.ankle, 3.6);
    end();
    // Shin, knee and calf
    begin(k * 1e-3);
    const sdir = norm(sub(L.ankle, L.knee)), shinFront = norm(cross(sideH, sdir));
    // The calf follows the ankle: up on the toes it shortens, rises and bulges; with the shin forward over
    // the foot (a deep squat) it lengthens and thins. Volume is kept, so length and girth trade off.
    const fd = norm(sub(L.toe, L.heel)), pf = dot(sdir, fd), cUp = smooth(0, 0.5, pf), cDn = smooth(0, 0.45, -pf);
    const cs = (1 + 0.2 * cUp) * (1 - 0.1 * cDn) * (fem ? 0.94 : 1), cTop = 0.12 - 0.02 * cUp, cEnd = 0.58 - 0.08 * cUp + 0.06 * cDn;
    const calfOff = (fem ? 1.8 : 2) + 0.9 * cUp - 0.3 * cDn;
    // The shin front (tibialis) is the ankle's lifter: with the shin forward over the foot it shortens and
    // stands out below the knee; up on the toes it lies long and flat along the bone.
    const sm = fem ? 0.95 : 1;
    spindle(L.knee, L.ankle, [[0.08, 5 * sm], [0.3, 5.3 * sm], [0.7, 3.8 * sm], [0.92, 3.1 * sm],
      [0.3 - 0.04 * cDn + 0.06 * cUp, (3.4 + 0.3 * cDn - 0.3 * cUp) * sm, shinFront, (1.4 + 0.4 * cDn - 0.5 * cUp) * sm]], tint('shin'), { core: 4 });
    joint(L.knee, 4.9);
    muscle('calves', add(mix(L.knee, L.ankle, cTop), mul(shinFront, -calfOff)), add(mix(L.knee, L.ankle, cEnd), mul(shinFront, -1.4)), [[0, 3.6 * cs], [0.4 - 0.08 * cUp, 4.4 * cs], [1, 2.4]], mul(shinFront, -1), true);
    end();
    // Thigh
    begin(k * 1e-3);
    const tdir = norm(sub(L.knee, L.hip)), front = norm(cross(sideH, tdir)), inner = perp(mul(out_, -1), tdir) || mul(out_, -1);
    const on = (t, v, r) => add(mix(L.hip, L.knee, t), mul(v, r));
    // Thigh muscles follow the knee and hip. The quads shorten and fill out at the front as the knee
    // straightens and lengthen as it bends. The hamstrings cross both joints: knee bend shortens them
    // (they bulge at the back, as in a leg curl), hip bend stretches them (long and flat in a hinge).
    const kBend = smooth(0.2, 2.2, Math.acos(Math.max(-1, Math.min(1, dot(tdir, sdir))))), hBend = smooth(0.3, 1.8, Math.acos(Math.max(-1, Math.min(1, -dot(tdir, u)))));
    const qs = 1 - kBend, hs = Math.max(-1, Math.min(1, kBend - 0.7 * hBend)), hsUp = Math.max(0, hs);
    // The female thigh is fuller at the top and outer hip and tapers to a slimmer knee, with a softer quad.
    const th = fem ? [8.1, 8, 5.9, 4.7, 0.92, 0.8] : [7.6, 7.9, 6.2, 5.1, 1, 1];
    spindle(L.hip, L.knee, [[0.06, th[0]], [0.35, th[1]], [0.75, th[2]], [0.94, th[3]],
      [0.42 + 0.08 * kBend, (6.6 + 0.3 * qs) * th[4], front, (1.3 + 0.7 * qs) * th[5]],
      [0.5 - 0.08 * hsUp + 0.05 * Math.max(0, -hs), 6.2 + 0.4 * hsUp, mul(front, -1), 1.6 + 1.1 * hsUp - 0.4 * Math.max(0, -hs)],
      ...(fem ? [[0.22, 6.6, out_, 3.4], [0.26, 6.2, inner, 2.6]] : [])], tint('thigh'), { core: 4 });
    muscle('hamstrings', on(0.18 + 0.06 * hsUp, front, -2.6 - 0.8 * hsUp), on(0.86, front, -2), [[0, 4.4 * (1 + 0.08 * hs)], [0.45 - 0.05 * hsUp, 5 * (1 + 0.14 * hs)], [1, 3]], mul(front, -1));
    muscle('quads', on(0.2 + 0.04 * qs, front, (2.4 + 0.5 * qs) * th[5]), on(0.9, front, 2 * th[5]), [[0, 4.6 * (0.94 + 0.1 * qs) * th[4]], [0.55 - 0.08 * qs, 5 * (0.92 + 0.14 * qs) * th[4]], [1, 3.4 * th[4]]], front);
    muscle('adductors', on(0.12, inner, 3), on(0.62, inner, 2.6), [[0, 4.4], [0.4, 4.2], [1, 2.4]], inner);
    muscle('hip-flexors', add(T(0.1, k * 7, 7, 1), [0, 0, 0]), on(0.2, front, 4), [[0, 3.2], [1, 3]], fwH);
    end();
    // Upper arm: shoulder joint, deltoid heads, biceps and triceps
    begin(k * 1e-3);
    const adir = norm(sub(L.elbow, L.sh)), fdir = norm(sub(L.hand, L.elbow));
    // The front of the arm: from the elbow bend when it is bent, and from the body when it is straight,
    // where the bend has no direction of its own (blended, so biceps and triceps never jump round the arm).
    // The body's forward turns with the arm as it swings up in front: hanging it faces forward, raised
    // forward it faces up, overhead it faces back.
    const phi = Math.atan2(dot(adir, fwS), -dot(adir, u)), ref = perp(add(mul(fwS, Math.cos(phi)), mul(u, Math.sin(phi))), adir) || perp(fwS, adir) || fwS;
    const raw = sub(fdir, mul(adir, dot(fdir, adir))), wb = smooth(0.08, 0.4, len(raw));
    const bend = wb > 0 ? norm(add(mul(ref, 1 - wb), mul(norm(raw), wb))) : ref;
    // The biceps shortens and peaks as the elbow bends (its belly rises toward the shoulder and stands
    // off the bone); the triceps is fullest with the elbow straight and flattens as it bends. Both are
    // bellies of the arm's own outline, so the arm changes shape with the curl, not just the tint.
    const eBend = smooth(0.3, 2.3, Math.acos(Math.max(-1, Math.min(1, dot(adir, fdir))))), eStr = 1 - eBend, am = fem ? 0.9 : 1;
    spindle(L.sh, L.elbow, [[0.1, 5.2 * am], [0.4, 5.1 * am], [0.9, 3.9 * am],
      [0.56 - 0.12 * eBend, (3.7 + 0.8 * eBend) * am, bend, (1.3 + 2 * eBend) * am],
      [0.42, (3.9 + 0.2 * eStr) * am, mul(bend, -1), (1.2 + 0.4 * eStr) * am]], tint('upper'), { core: 3 });
    joint(L.sh, 5.6);
    joint(L.elbow, 3.9);
    // Delt faces: with the arm pointing straight forward or out, the plain projections have no direction,
    // so they tip toward up (a raised arm's front faces the sky).
    const fwA = ref, outA = perp(add(outS, mul(u, dot(adir, outS))), adir) || perp(outS, adir) || outS;
    muscle('delts', add(L.sh, mul(u, 1.2)), mix(L.sh, L.elbow, 0.3), [[0, 6.3], [0.5, 5.8], [1, 4.4]], outA, true);
    muscle('front-delts', add(L.sh, add(mul(fwA, 2.6), mul(u, 1))), add(mix(L.sh, L.elbow, 0.28), mul(fwA, 2)), [[0, 4.2], [1, 3]], fwA);
    muscle('side-delts', add(L.sh, add(mul(outA, 2.6), mul(u, 1.5))), add(mix(L.sh, L.elbow, 0.3), mul(outA, 2)), [[0, 4.4], [1, 3]], outA);
    muscle('rear-delts', add(L.sh, add(mul(fwA, -2.6), mul(u, 1))), add(mix(L.sh, L.elbow, 0.28), mul(fwA, -2)), [[0, 4.2], [1, 3]], mul(fwA, -1));
    muscle('biceps', add(mix(L.sh, L.elbow, 0.3 + 0.06 * eBend), mul(bend, (1.8 + 0.9 * eBend) * am)), add(mix(L.sh, L.elbow, 0.86), mul(bend, 1.4 * am)), [[0, 2.8 * am], [0.28, (3.1 + 0.3 * eBend) * am], [0.5 - 0.12 * eBend, (3.3 + 0.6 * eBend) * am], [0.74, (3 + 0.2 * eBend) * am], [1, 2.4 * am]], bend);
    muscle('triceps', add(mix(L.sh, L.elbow, 0.22), mul(bend, -(1.8 + 0.2 * eStr) * am)), add(mix(L.sh, L.elbow, 0.88), mul(bend, -1.4 * am)), [[0, 3 * am], [0.45, (3.1 + 0.4 * eStr) * am], [1, 2.4 * am]], mul(bend, -1));
    end();
    // Forearm, wrist and hand
    begin(k * 1e-3);
    const wrist = add(L.hand, mul(fdir, -5.5));
    // The forearm's flexor side faces the upper arm once the elbow bends (blended from the arm's front when
    // straight). Its upper belly (brachioradialis and flexors) swells and rides up toward the elbow as the
    // elbow closes, so the forearm tapers from a full top to a slim wrist; the back of it stays flatter.
    const ffr0 = perp(bend, fdir) || fwS, ffrB = perp(mul(adir, -1), fdir) || ffr0, ffr = norm(add(mul(ffr0, 1 - wb), mul(ffrB, wb)));
    spindle(L.elbow, wrist, [[0.08, 4.3 * am], [0.3, 4.5 * am], [0.95, 2.9 * am],
      [0.28 - 0.06 * eBend, (3.8 + 0.6 * eBend) * am, ffr, (1.4 + 1.1 * eBend) * am],
      [0.32, 3.7 * am, mul(ffr, -1), 0.9 * am]], tint('fore'), { core: 3 });
    joint(wrist, 2.8);
    spindle(add(wrist, mul(fdir, 2.6)), add(L.hand, mul(fdir, 1.5)), [[0, 3.4], [0.6, 4], [1, 3.4]], P.body);
    const fside = perp(mul(bend, -1), fdir) || outS;
    muscle('forearms', add(mix(L.elbow, wrist, 0.1), mul(fside, 1)), add(mix(L.elbow, wrist, 0.62), mul(fside, 0.6)), [[0, 3.4 * am], [0.4, 3.8 * am], [1, 2.4 * am]], fside);
    end();
  }

  // The pelvis, a waist joint and the rib cage, each lofted from oval rings.
  // dRings, when given, are the [t, fo] centres its depth is taken from, so adding rings for shape
  // does not move it in the draw order.
  const ringAt = ([t, hw, hd, fo]) => {
    const sd = norm(mix(sideH, sideS, smooth(0.15, 0.6, t))), fw = norm(cross(u, sd));
    const c = add(add(J.hipC, mul(u, t * TL)), mul(fw, fo)), pts = [];
    for (let i = 0; i < 16; i++) { const an = (i / 16) * Math.PI * 2; pts.push(pr(add(c, add(mul(sd, hw * Math.cos(an)), mul(fw, hd * Math.sin(an)))))); }
    return { c3: c, c: pr(c), pts };
  };
  const loft = (rings, col, dRings, under) => {
    const R = rings.map((rg) => { const r = ringAt(rg); g.p3.push(r.c3); return r; });
    const dc = dRings ? dRings.map(([t, fo]) => pr(add(add(J.hipC, mul(u, t * TL)), mul(norm(cross(u, norm(mix(sideH, sideS, smooth(0.15, 0.6, t))))), fo)))) : R.map((r) => r.c);
    const all = hull(R.flatMap((r) => r.pts)), d = dc.reduce((s, c) => s + c.d, 0) / dc.length, w = lw(R[0].c.s);
    const m = R.reduce((s, r) => ({ x: s.x + r.c.x / R.length, y: s.y + r.c.y / R.length }), { x: 0, y: 0 });
    g.ds.push(d);
    push(0, d, { poly: 1, pts: ptsStr(all), c: P.line, o: 1, s: P.line, sw: r1(1.5 * w) });
    push(1, d, { poly: 1, pts: ptsStr(all), c: shade(col, tone(d)), o: 1 });
    // under: the highlight sorts by depth with the forms on the part (the pelvis's glutes), so it lies
    // under them and never shows through a muscle's tint.
    // waist: a fill across the join, just inside both outlines, so whichever of the pelvis and the rib
    // cage is drawn second does not show its outline as a seam across the other at the waist.
    const wb = ptsStr(hull([...ringAt(fem ? [0.225, 11, 8.5, 0.25] : [0.235, 12, 8.8, 0.3]).pts, ...ringAt(fem ? [0.315, 10.2, 8.3, 0.4] : [0.315, 11.6, 8.8, 0.4]).pts]));
    push(1, d + 0.005, { poly: 1, pts: wb, c: shade(col, tone(d)), o: 1 });
    push(under ? 1 : 1.5, d + 0.01, { poly: 1, pts: ptsStr(all.map((q) => ({ x: m.x + (q.x - m.x) * 0.5 - 0.1 * Math.abs(q.x - m.x), y: m.y + (q.y - m.y) * 0.5 - 0.14 * Math.abs(q.y - m.y) }))), c: shade(col, tone(d) + 0.12), o: 1 });
  };
  begin();
  // The pelvis is lofted from seven rings on a smooth profile, so the hips round off instead of showing
  // corners: narrow at the crotch, widest at the hip bones, tapering into the waist. The female pelvis
  // flares wider at the hips and narrows more toward the waist.
  loft(fem
    ? [[-0.18, 11, 9.4, -1.2], [-0.12, 15, 10.6, -1.2], [-0.06, 17, 11.4, -1.2], [0, 17.4, 11.6, -1.1], [0.06, 16.6, 11.2, -0.9], [0.12, 14.8, 10.2, -0.4], [0.17, 13, 9.4, 0], [0.23, 11.4, 8.9, 0.2]]
    : [[-0.18, 10, 9, -1], [-0.12, 12.8, 10.2, -1], [-0.06, 14.2, 10.8, -1], [0, 14.6, 10.9, -1], [0.06, 14.2, 10.7, -0.8], [0.12, 13.4, 10, -0.4], [0.17, 12.8, 9.5, 0], [0.24, 12.3, 9.3, 0.3]], tint('pelvis'),
    fem ? [[-0.16, -1.2], [0.02, -1.2], [0.16, 0]] : [[-0.16, -1], [0.02, -1], [0.16, 0]], true);
  for (const k of [1, -1]) {
    // The glute is a rounded quadrant from the sacrum and the back of the iliac crest down to the back
    // of the thigh. Its upper circles ride the pelvis and its lower ones the thigh, so it wraps the hip
    // as it flexes. It keeps its volume: stretched long and flatter in a hinge or squat, shorter and
    // fuller at lockout, with an extra squeeze as the hip reaches full extension. Its upper edge slopes
    // down from the sacrum to the side of the hip, so the outline is rounded, not a square block.
    const Lg = J.s[k], tdir = norm(sub(Lg.knee, Lg.hip)), tback = perp(mul(fwH, -1), tdir) || mul(fwH, -1);
    const th = (d, b, sd) => add(add(add(Lg.hip, mul(tdir, d)), mul(tback, b)), mul(sideH, k * sd));
    const up = T(0.13, k * (fem ? 4.2 : 3.8), fem ? -8.2 : -7.8, 1), fold = th(fem ? 6.5 : 6, fem ? 5.2 : 4.6, fem ? -3.6 : -3.4);
    const ext = smooth(0.82, 1, dot(tdir, mul(u, -1))), len0 = fem ? 13.5 : 13;
    const sq = Math.max(0.86, Math.min(1.1, Math.sqrt(len0 / Math.max(6, dist(up, fold))))) * (1 + 0.06 * ext);
    const mid = mix(mix(up, fold, 0.5), th(1, fem ? 8.6 : 7.8, fem ? 0.4 : -0.4), 0.5);
    // The low circle covers the back of the pelvis down to the crotch, so the lower buttock is glute,
    // not a bare pelvis showing below it in a hinge.
    const gl = fem
      ? [[up, 5], [T(0.04, k * 10.6, -5.4, 1), 5.2], [mid, 7 * sq], [th(5.5, 3.8, 2.2), 5.5 * sq], [fold, 5.4 * sq], [T(-0.14, k * 6, -7.8, 1), 5.4]]
      : [[up, 4.6], [T(0.04, k * 9.4, -5.2, 1), 4.6], [mid, 6.4 * sq], [th(5.5, 3.4, 1.2), 5 * sq], [fold, 5 * sq], [T(-0.14, k * 5.4, -7.2, 1), 5]];
    formBlob('glutes', gl, norm(add(mul(fwH, -1), tback)));
    // The side of the hip (gluteus medius over the hip bone and trochanter) fills the step between the
    // pelvis and the top of the thigh. Its lower circle rides the thigh, so it follows the leg. It is
    // wider on the female build, so her hips read wider than the waist and the thighs.
    // It sorts 3 cm back, so where it meets the glute the glute (and its tint) lies over it.
    const hout = perp(mul(sideH, k), tdir) || mul(sideH, k), hl = dist(Lg.hip, Lg.knee);
    blob([[T(0.06, k * (fem ? 13 : 11.4), -1.8, 1), fem ? 4 : 3.2], [T(-0.05, k * (fem ? 13.6 : 11.8), -1.4, 1), fem ? 4.4 : 3.6],
      [add(add(Lg.hip, mul(tdir, 0.2 * hl)), mul(hout, fem ? 3.4 : 3)), fem ? 4.6 : 4.4]], tint('pelvis'), { free: true, hl: false, bias: -3 });
    muscle('abductors', T(0.1, k * 11.5, -2, 1), T(0.0, k * 12, -1.5, 1), [[0, 3.8], [1, 3.4]], mul(sideH, k));
  }
  end();
  const pelvisG = out[out.length - 1];
  // The waist ball sits inside the trunk: it shows in the gap between the pelvis and the rib cage
  // and is always drawn just behind both, so it never pops over the glutes or the lower back.
  begin();
  joint(T(0.27, 0, 0.5, 1), fem ? 7.4 : 8);
  end();
  const waistG = out[out.length - 1];
  const nAbs = out.length;
  begin();
  // The rectus is two flat columns either side of the midline, narrow at the pubis and widest under
  // the ribs, so it reads as a belly, not a pill stuck on the front.
  for (const k of [1, -1]) muscle('abs', T(0.1, k * 2.4, 6.2, 1), T(0.6, k * 3.6, 7.6), [[0, 2.2], [0.35, 3.2], [0.8, 3.6], [1, 3.2]], fwS);
  for (const k of [1, -1]) muscle('obliques', T(0.14, k * 9.5, 2, 1), T(0.5, k * 10.5, 3), [[0, 3.4], [0.5, 3.8], [1, 3]], norm(add(mul(sideS, k), mul(fwS, 0.4))));
  end();
  begin();
  // The rib cage starts low on the waist, so it meets the pelvis's top ring and the waist reads as one
  // smooth pinch between them, not a gap with the waist ball and the belly tints showing in it.
  // Its depth is taken from its original rings, so the draw order is unchanged.
  loft(fem ? [[0.29, 10.2, 8.6, 0.4], [0.38, 11, 9, 0.5], [0.62, 14, 10.5, 1], [0.85, 15, 9.5, 0.5], [0.99, 10.5, 6.8, 0]] : [[0.29, 11.4, 9.3, 0.4], [0.38, 13, 9.8, 0.5], [0.62, 16, 11.5, 1.5], [0.85, 17.5, 10.5, 0.8], [0.99, 11.5, 7.2, 0]], work.has('trunk') ? P.work : work.has('shoulders') ? P.work : P.body,
    fem ? [[0.38, 0.5], [0.62, 1], [0.85, 0.5], [0.99, 0]] : [[0.38, 0.5], [0.62, 1.5], [0.85, 0.8], [0.99, 0]]);
  // Seen from behind, the breast settles into the trunk (bIn 1), so it never shows past the back's
  // outline as a round lump at the side; side on and from the front it keeps its full rise.
  const bIn = fem ? 1 - smooth(-0.6, 0.1, dot(fwS, view)) : 0;
  for (const k of [1, -1]) {
    // Male pecs: a broad, flat plate from the breastbone to the shoulder, high on the rib cage.
    // Female: the breast is part of the body's shape, and a worked chest tints the pectoral above it.
    if (fem) { muscle('breast', T(0.67, k * 5.8, 8.2 - bIn * 3.4), T(0.65, k * 9.2, 7.6 - bIn * 3.4), [[0, 4.8], [0.5, 5.4], [1, 4.4]].map(([t, r]) => [t, r * (1 - bIn * 0.2)]), fwS, 'rise'); muscle('chest', T(0.86, k * 1.8, 7.4), T(0.87, k * 11.5, 5.6), [[0, 3], [0.45, 3.4], [1, 2.8]], fwS); }
    else {
      // The pectoral is a fan: the upper (clavicular) part along the collarbone, and the larger lower
      // (sternal) part rising from the breastbone toward the shoulder, so it reads as a chest, not a band.
      muscle('chest', T(0.84, k * 1.8, 8.4), T(0.86, k * 12.5, 6.2), [[0, 3.6], [0.45, 4], [1, 3.2]], fwS, true);
      muscle('chest', T(0.67, k * 2.2, 9), T(0.83, k * 12, 6.6), [[0, 3.4], [0.45, 4.4], [1, 3.4]], fwS, true);
    }
    // It starts above the glutes, so a lower-back tint never covers them.
    muscle('lower-back', T(0.17, k * 3.2, -7.6, 1), T(0.62, k * 3.4, -8.2), [[0, 2.8], [0.3, 3.3], [0.7, 3.1], [1, 2.3]], mul(fwS, -1));
    // The lat is a fan from the lower back and the side of the ribs to the arm just below the armpit,
    // so it follows the arm: long and narrow with the arm overhead, short and full with it pulled down.
    const La = J.s[k], aD = norm(sub(La.elbow, La.sh)), pit = add(add(add(La.sh, mul(aD, 5)), mul(fwS, -2.6)), mul(sideS, -k * 1.5));
    const lsq = Math.max(0.85, Math.min(1.12, Math.sqrt(26 / Math.max(10, dist(pit, T(0.36, k * 8, -6))))));
    formBlob('lats', [[pit, 2.6], [T(0.56, k * 12, -3.6), 3.2 * lsq], [T(0.3, k * 9.4, -5.4), 3 * lsq], [T(0.26, k * 3.6, -7.4), 2.6 * lsq], [T(0.6, k * 4.4, -7.8), 2.8 * lsq]], norm(add(mul(fwS, -1), mul(sideS, k * 0.8))), false);
    // Its outer edge wraps the side of the ribs under the armpit, so a worked lat also shows from the
    // front as the flare down the side of the trunk. That edge faces sideways and fades on its own.
    const latW = fem ? 0.87 : 1;
    formBlob('lats', [[pit, 2.4], [T(0.6, k * 13.2 * latW, -1.6), 2.6 * lsq * latW], [T(0.42, k * 11.8 * latW, -2.6), 1.6 * lsq]], norm(add(mul(sideS, k), mul(fwS, -0.25))), false);
    muscle('upper-back', T(0.86, k * 2.5, -7), T(0.76, k * 9, -6.6), [[0, 3.6], [0.5, 4.6], [1, 3.6]], mul(fwS, -1));
    muscle('traps', T(1.06, k * 2, -2.5), J.s[k].sh, [[0, 3.6], [0.5, 4.2], [1, 3]], norm(add(u, mul(fwS, -0.6))), true);
    muscle('traps', T(1.0, k * 2, -4.5), T(0.72, k * 4, -7), [[0, 3.4], [1, 2.2]], mul(fwS, -1));
  }
  end();
  waistG.d = Math.min(pelvisG.d, out[out.length - 1].d) - 0.05;
  // The belly tints lie on the surface of the trunk, so they draw just over the pelvis and the rib cage
  // (which now meet at the waist), never under them. They fade on their own as they turn away. Not when
  // the trunk points at the camera with the belly turned away (a pushup seen from the head end): there
  // the chest hides the belly.
  // A belly facing the camera (lying face up) always shows. Drawn on top they fade out toward the switch,
  // so it never pops them in or out.
  const kAb = Math.max(1 - smooth(0.3, 0.5, dot(u, view)), smooth(0.3, 0.55, dot(fwS, view)));
  if (out.length - nAbs === 2 && kAb > 0.02) {
    const ab = out[nAbs], r2 = (x) => Math.round(x * 100) / 100;
    ab.d = Math.max(ab.d, pelvisG.d, out[out.length - 1].d) + 0.02;
    if (kAb < 1) for (const it of ab.items) { it.s.o = r2(it.s.o * kAb); if (it.s.so != null) it.s.so = r2(it.s.so * kAb); }
  }
  // Neck, and the head as an egg with the chin forward, so it shows where the lifter looks.
  const hUp = norm(sub(J.head, J.shC)), face = perp(fwS, hUp) || fwS;
  begin();
  spindle(T(0.97, 0, 0), add(J.head, mul(hUp, -6)), [[0, 4.3], [1, 3.9]], P.body, { hl: false });
  end();
  begin();
  spindle(add(J.head, add(mul(hUp, 3), mul(face, -0.6))), add(J.head, add(mul(hUp, -4.5), mul(face, 2.6))), [[0, 8.4], [0.55, 7.8], [1, 5.4]], P.body);
  end();

  // Props, each piece sorted on its own.
  const capP = (a, b, r, c, bias = 0, line = false) => {
    begin();
    // Pieces at the same depth (seen side on) go nearer the eye on top, so their order holds.
    const A = pr(a), Bp = pr(b), d = (A.d + Bp.d) / 2 + bias + (pr.eye ? -0.002 * dist(mix(a, b, 0.5), pr.eye) : 0), w = r * (A.s + Bp.s), f = tone(d), seg = (x1, y1, x2, y2, ww, cc) => ({ line: 1, x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), w: r1(ww), c: cc });
    g.ds.push(d);
    if (line) push(0, d, seg(A.x, A.y, Bp.x, Bp.y, w + 2 * lw((A.s + Bp.s) / 2), P.line));
    push(1, d, seg(A.x, A.y, Bp.x, Bp.y, w, shade(c, f)));
    push(2, d, seg(A.x - w * 0.14, A.y - w * 0.16, Bp.x - w * 0.14, Bp.y - w * 0.16, w * 0.34, shade(c, f + 0.16)));
    end();
  };
  const ballP = (a, r, c, bias = 0) => { begin(); spindle(a, a, [[0, r]], c, { bias }); end(); };
  for (const p of J.props || []) drawProp(p, pr, out, capP, ballP, P);

  // A box goes just in front of every part it hides (a part whose lines of sight pass through the box), and behind everything when it hides nothing: a preacher pad in front of the
  // chest from the front, a bench over the far leg, a seat back over the back seen from behind.
  const boxes = out.filter((q) => q.box), parts = out.filter((q) => q.group && !q.box && q.p3?.length);
  if (boxes.length) {
    const lo = Math.min(...out.map((q) => q.d).filter(Number.isFinite));
    const total = parts.reduce((s, gp) => s + gp.p3.length, 0);
    for (const q of boxes) {
      let top = -Infinity, hid = 0;
      for (const gp of parts) {
        const n = gp.p3.filter((pt) => hides(q.box, pr.eye, pt)).length;
        hid += n;
        if (n && gp.d > top) top = gp.d;
      }
      q.d = (top > -Infinity ? top + 0.02 : lo - 1) + 1e-4 * q.own;
      // Gear that would hide much of the lifter (a cable stack seen from the front) turns see-through,
      // as a plate seen face on does, so the body still reads behind it.
      const o = Math.round(100 * (1 - 0.7 * smooth(0.2, 0.45, hid / total))) / 100;
      if (o < 1) for (const it of q.items) it.s.o = o;
    }
  }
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
    // Seen side on, the pieces tie in depth; the one nearer the eye along the bar goes on top, so their
    // order holds from frame to frame.
    const tie = (m) => (pr.eye ? -0.005 * Math.abs(dot(ax, sub(m, pr.eye))) : 0);
    for (let i = 0; i < n; i++) {
      const a = add(p.c, mul(ax, -half + (2 * half * i) / n)), e = add(p.c, mul(ax, -half + (2 * half * (i + 1)) / n));
      cap(a, e, 1.5, P.steel, -0.5 + tie(mix(a, e, 0.5)));
    }
    // A plate seen face on is half clear, so the legs behind it show, but its solid rim keeps it there.
    const f = Math.abs(dot(ax, pr.view)), o = r1(1 - 0.5 * smooth(0.55, 0.95, f)), so = 1;
    // The plates on each end are one group, drawn from the far one along the bar to the near one, so
    // two plates side by side never swap when they are seen edge on.
    for (const k of (p.plates || [70, 76]).length ? [1, -1] : []) {
      const cs = (p.plates || [70, 76]).map((z) => add(p.c, mul(ax, k * z)));
      if (pr.eye) cs.sort((x, y) => Math.abs(dot(ax, sub(y, pr.eye))) - Math.abs(dot(ax, sub(x, pr.eye))));
      const parts = cs.map((c) => plate(c, ax, p.r || 22.5, 5.5, o, pr, P, so));
      out.push({ group: 1, d: parts.reduce((t, q) => t + q.d, 0) / parts.length, items: parts.flatMap((q, i) => q.shapes.map((sh, j) => ({ L: i * 3 + j, d: q.d, s: sh }))) });
    }
  } else if (p.t === 'db') {
    const ax = p.axis, hr = p.r || 6.5;
    cap(add(p.c, mul(ax, -8)), add(p.c, mul(ax, 8)), 1.8, P.steel, -0.5); // under the fist, like a bar
    for (const k of [1, -1]) cap(add(p.c, mul(ax, k * 9)), add(p.c, mul(ax, k * 14)), hr, P.dbHead, 0, true);
  } else if (p.t === 'rod') {
    cap(p.a, p.b, p.r || 1.6, p.col || P.steel, p.bias || 0);
  } else if (p.t === 'ball') {
    ball(p.c, p.r, p.col || P.kit, p.bias || 0);
  } else if (p.t === 'box') {
    box(p, pr, out);
  }
}

function plate(c, ax, r, th, o, pr, P, so = 1) {
  const a1 = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), a2 = cross(ax, a1);
  const ring = [], f0 = [], f1 = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2, rim = add(c, add(mul(a1, r * Math.cos(a)), mul(a2, r * Math.sin(a))));
    const p0 = pr(add(rim, mul(ax, -th / 2))), p1 = pr(add(rim, mul(ax, th / 2)));
    ring.push(p0, p1); f0.push(p0); f1.push(p1);
  }
  // The face that shows is the one turned toward the camera itself. Depth alone can't tell when the
  // plate is edge on, and flipping between the two faces made the plates flicker.
  const c0 = pr(add(c, mul(ax, -th / 2))), c1 = pr(add(c, mul(ax, th / 2))), near = pr.eye ? dot(ax, sub(pr.eye, c)) > 0 : c1.d > c0.d;
  const d = (c0.d + c1.d) / 2, hub = near ? c1 : c0;
  return { d, shapes: [
    { poly: 1, pts: ptsStr(hull(ring)), c: shade(P.plate, -0.45), o },
    { poly: 1, pts: ptsStr(near ? f1 : f0), c: P.plate, o, s: P.plateEdge, so },
    { dot: 1, x: r1(hub.x), y: r1(hub.y), r: r1(3 * hub.s), c: P.steel },
  ] };
}

// A box: centre c, unit axes ax[3], half sizes h[3]. Drawn as its outline plus the faces turned to
// the camera. bias pushes it behind (negative) or in front of the body in the sort.
// Whether the line of sight from eye to pt passes through the box (or pt is inside it). The box is
// taken up to 2 cm smaller, so a foot or hand resting on it does not count.
function hides(bx, eye, pt) {
  const { c, ax } = bx, thin = Math.min(...bx.h), h = bx.h.map((x) => x - Math.min(2, 0.3 * thin));
  let t0 = 0, t1 = 0.999;
  for (let i = 0; i < 3; i++) {
    const e = dot(ax[i], sub(eye, c)), q = dot(ax[i], sub(pt, c)), dv = q - e;
    if (Math.abs(dv) < 1e-9) { if (Math.abs(e) > h[i]) return false; continue; }
    let a = (-h[i] - e) / dv, b = (h[i] - e) / dv;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  // A line of sight that only grazes an edge does not count.
  return (t1 - t0) * dist(eye, pt) > Math.min(3, thin);
}

function box(p, pr, out) {
  const { c, ax, h } = p, base = p.col || COLORS.kit;
  const corner = (i, j, k) => add(c, add(add(mul(ax[0], i * h[0]), mul(ax[1], j * h[1])), mul(ax[2], k * h[2])));
  const P = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) P.push(pr(corner(i, j, k)));
  // Its place in the sort is set once the body is drawn (see hides); own keeps boxes in depth order.
  const own = pr(c).d, d = own, items = [];
  items.push({ L: 0, d, s: { poly: 1, pts: ptsStr(hull(P)), c: shade(base, -0.3), o: 1 } });
  const light = [0.35, 0.8, 0.45];
  for (let a = 0; a < 3; a++) for (const sgn of [-1, 1]) {
    const n = mul(ax[a], sgn);
    if (dot(n, pr.view) <= 0.02) continue;
    const b1 = (a + 1) % 3, b2 = (a + 2) % 3, f = [];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = [0, 0, 0]; v[a] = sgn; v[b1] = i; v[b2] = j;
      f.push(pr(corner(v[0], v[1], v[2])));
    }
    items.push({ L: 1, d: d + 0.01, s: { poly: 1, pts: ptsStr(f), c: shade(base, Math.max(-0.25, Math.min(0.25, dot(n, norm(light)) * 0.3))), o: 1 } });
  }
  out.push({ group: 1, box: { c, ax, h }, own, d, items });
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
