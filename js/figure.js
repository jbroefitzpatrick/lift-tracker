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
function mixHex(a, b, t) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), ch = (n, o) => Math.round(((n >> o) & 255) * (1 - t) + ((y >> o) & 255) * t);
  return '#' + ((1 << 24) | (ch(x, 16) << 16) | (ch(x, 8) << 8) | ch(x, 0)).toString(16).slice(1);
}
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
  const tints = opts.tint, prime = new Set(opts.prime || []), second = new Set(opts.second || []), work = new Set(opts.work || []);
  const out = [], view = pr.view;
  const tone = (d) => Math.max(-0.3, Math.min(0.04, d / 300));
  const lw = (s) => Math.max(0.8, 1.15 * s);
  let g = null;
  // b breaks exact ties: left and right limbs in a mirrored pose sit at the same depth.
  // p3: points along the part, for telling whether a box (a bench, a pad) is in front of it.
  const begin = (b = 0, tag) => { g = { items: [], ds: [], b, p3: [], tag }; };
  // A group of tints only (abs and obliques) has no solid parts; it takes the depth of its pieces.
  const end = () => { if (g.items.length) { const ds = g.ds.length ? g.ds : g.items.map((it) => it.d); out.push({ group: 1, d: ds.reduce((a, b) => a + b, 0) / ds.length + g.b, items: g.items, p3: g.p3, bone: g.bone, tag: g.tag, r: g.r, face: g.face }); } g = null; };
  const push = (L, d, s) => g.items.push({ L, d, s });
  // A spindle: circles along a to b with radii prof [[t, r]], wrapped in one outline.
  // A profile entry [t, r, dir, off] sits off the axis by off cm toward dir (a muscle belly).
  const spindle = (a, b, prof, col, o = {}) => blob(prof.map(([t, r, v, off]) => [v ? add(mix(a, b, t), mul(v, off)) : mix(a, b, t), r]), col, o);
  // A blob: circles [[point, r]] wrapped in one outline (a spindle when the points lie on a line).
  const blob = (cs, col, o = {}) => {
    const C = cs.map(([p, r]) => { const q = pr(p); return { x: q.x, y: q.y, R: r * q.s, d: q.d, s: q.s }; });
    const ring = (k, dx, dy, skip) => {
      const pts = [];
      for (const c of skip ? C.filter((_, i) => !skip.includes(i)) : C) for (let i = 0; i < 24; i++) { const an = (i / 24) * Math.PI * 2; pts.push({ x: c.x + dx * c.R + c.R * k * Math.cos(an), y: c.y + dy * c.R + c.R * k * Math.sin(an) }); }
      return ptsStr(hull(pts));
    };
    // o.core: only the first core circles (the bone's axis) set the depth and the box points, so belly
    // circles that swell and shrink with the joint never move the part in the draw order.
    const nC = o.core || C.length, Cd = C.slice(0, nC);
    const d = Cd.reduce((s, c) => s + c.d, 0) / nC + (o.bias || 0), f = tone(d), w = lw(C[0].s), L = o.layer || 1;
    if (!o.free) { g.ds.push(d); for (const [p] of cs.slice(0, nC)) g.p3.push(p); }
    // o.lineSkip: circles the outline leaves out, so a part blends into its neighbour (the top of the
    // thigh into the hip, thigh and shin at the knee) instead of showing a round cap over it.
    const outer = ring(1, 0, 0);
    if (o.line !== false) push(0, d, { poly: 1, pts: o.lineSkip ? ring(1, 0, 0, o.lineSkip) : outer, c: P.line, o: 1, s: P.line, sw: r1(1.5 * w) });
    const op = o.op == null ? 1 : o.op;
    push(L, d, o.soft ? { poly: 1, pts: outer, c: shade(col, f), o: op, s: shade(col, f - 0.18), sw: r1(w * 0.4), so: op, m: o.m } : o.contour ? { poly: 1, pts: outer, c: shade(col, f), o: op, s: shade(col, f - 0.2), sw: r1(w * 0.55) } : { poly: 1, pts: outer, c: shade(col, f), o: op });
    if (o.hl !== false) { push(L + 0.5, d + 0.01, { poly: 1, pts: ring(0.62, -0.2, -0.22), c: shade(col, f + 0.07), o: op }); push(L + 0.6, d + 0.011, { poly: 1, pts: ring(0.34, -0.34, -0.36), c: shade(col, f + 0.15), o: op }); }
  };
  // A bent form: slices along a curved path, each one circle or a row of them (for a form wider than
  // it is deep), drawn as hulls of neighbouring slices, so it can curve
  // round a joint (one hull of them all would fill the inside of the bend). The outline sits under
  // every fill, so it shows only round the outside. o.lineFrom: the first pairs have no outline, so
  // the form runs into the part it grows from. A tint is mixed into the colour rather than laid on
  // at part opacity, so overlapping pieces don't band.
  const chain = (cs, col, o = {}) => {
    const C = cs.map((sl) => (typeof sl[1] === 'number' ? [sl] : sl).map(([p, r]) => { const q = pr(p); return { x: q.x, y: q.y, R: r * q.s, d: q.d, s: q.s }; }));
    const ring = (A, k, dx, dy) => { const pts = []; for (const c of A.flat()) for (let i = 0; i < 16; i++) { const an = (i / 16) * Math.PI * 2; pts.push({ x: c.x + dx * c.R + c.R * k * Math.cos(an), y: c.y + dy * c.R + c.R * k * Math.sin(an) }); } return ptsStr(hull(pts)); };
    const all = C.flat(), d = all.reduce((s, c) => s + c.d, 0) / all.length + (o.bias || 0), f = tone(d), w = lw(all[0].s), L = o.layer || 1;
    const fill = shade(o.mixWith ? mixHex(o.mixWith, col, o.op ?? 1) : col, f);
    if (!o.free) { g.ds.push(d); for (const sl of cs) g.p3.push(typeof sl[1] === 'number' ? sl[0] : sl[0][0]); }
    for (let i = 0; i + 1 < C.length; i++) {
      const A = [C[i], C[i + 1]], pts = ring(A, 1, 0, 0);
      if (o.line !== false && i >= (o.lineFrom || 0)) push(0, d, { poly: 1, pts, c: P.line, o: 1, s: P.line, sw: r1(1.5 * w) });
      push(L, d, { poly: 1, pts, c: fill, o: 1, s: fill, sw: 0.6, m: o.m });
      if (o.hl) push(L + 0.5, d + 0.01, { poly: 1, pts: ring(A, 0.58, -0.22, -0.24), c: shade(col, f + 0.06), o: 1, s: shade(col, f + 0.06), sw: 0.6 });
    }
  };
  // A joint fills the seam between two parts in the body colour, inside their outlines, so elbows,
  // knees and shoulders read as one smooth limb rather than balls.
  const joint = (c, r) => {
    const A = pr(c), R = r * A.s, d = A.d, f = tone(d);
    g.ds.push(d); g.p3.push(c);
    push(1, d - 0.01, { dot: 1, x: r1(A.x), y: r1(A.y), r: r1(R * 0.92), c: shade(P.body, f) });
  };
  // The colour a muscle is drawn in: opts.tint (a colour per muscle, for the body map), else main or
  // supporting work, else none.
  const colOf = (name) => (tints && tints[name]) || (prime.has(name) ? P.work : second.has(name) ? P.second : null);
  // A form muscle (calves, chest, upper traps, the shoulder cap, the female breast) is part of the
  // body's shape, drawn in the body colour with a soft contour. Its tint is a surface patch below.
  const muscle = (name, a, b, prof, dir, form) => { if (form) spindle(a, b, prof, P.body, { free: true, hl: true, contour: true }); };
  const tint = (part) => (work.has(part) ? P.work : P.body);

  // Muscle patches. A part's surface is a stack of rings: S.ring(t) gives the centre c, the outside
  // and front directions e1 and e2, and the half widths a and b. A muscle is an outline of (t, deg)
  // points on it: t along the part, deg round it (0 outside, 90 front, 180 inside, -90 back). Points
  // on the far side slide to the part's edge as seen, so a muscle wraps round the side without
  // showing through the body. Worked muscles fill in their colour; the others draw as faint lines
  // (opts.lines), so the body reads as muscled and every muscle can be tapped (data-m).
  const lines = opts.lines !== false;
  const surf = (R, deg) => {
    const a = deg * RAD, c = Math.cos(a), s = Math.sin(a);
    const n = norm(add(mul(R.e1, c / R.a), mul(R.e2, s / R.b)));
    return { p: add(add(R.c, add(mul(R.e1, R.a * c), mul(R.e2, R.b * s))), R.bump ? mul(n, R.bump(deg)) : [0, 0, 0]), n };
  };
  const wrapDeg = (x) => ((x % 360) + 540) % 360 - 180;
  // Corners are rounded first (two passes of corner cutting), so muscles have soft, organic outlines.
  const round2 = (poly) => { for (let n = 0; n < 2; n++) poly = poly.flatMap((p, i) => { const q = poly[(i + 1) % poly.length]; return [[0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]]; }); return poly; };
  const patch = (S, name, poly0, z = 1, noLine = false) => {
    const col = colOf(name);
    if (!col && !lines) return;
    const poly = round2(poly0), pts = [], edge = [], N = 2;
    // noLine: true, no outline; a number, no outline where the muscle is above that t (where it runs under another form).
    // The muscle's middle, round the part: a hidden point slides to the edge on the way back toward it, so
    // a muscle on the far side folds to a thin line at one edge rather than stretching across the limb.
    const mid = Math.atan2(poly0.reduce((a, p) => a + Math.sin(p[1] * RAD), 0), poly0.reduce((a, p) => a + Math.cos(p[1] * RAD), 0)) / RAD;
    let vis = -1, dsum = 0;
    for (let i = 0; i < poly.length; i++) {
      const [t0, a0] = poly[i], [t1, a1] = poly[(i + 1) % poly.length];
      for (let j = 0; j < N; j++) {
        const t = t0 + ((t1 - t0) * j) / N, R = S.ring(t);
        let deg = a0 + ((a1 - a0) * j) / N, q = surf(R, deg);
        const f = dot(q.n, view);
        vis = Math.max(vis, f);
        edge.push(f < 0.25 || (typeof noLine === 'number' && t < noLine));
        if (f < 0) {
          const A = dot(R.e1, view) / R.a, Bv = dot(R.e2, view) / R.b;
          if (Math.hypot(A, Bv) > 1e-6) {
            const s1 = Math.atan2(-A, Bv) / RAD, s2 = s1 + 180;
            const span = wrapDeg(mid - deg), on = (x) => { const w = wrapDeg(x - deg); return Math.sign(w) === Math.sign(span) && Math.abs(w) <= Math.abs(span); };
            deg = on(s1) && !on(s2) ? s1 : on(s2) && !on(s1) ? s2 : Math.abs(wrapDeg(mid - s1)) < Math.abs(wrapDeg(mid - s2)) ? s1 : s2;
            q = surf(R, deg);
          }
        }
        const Q = pr(add(q.p, mul(q.n, 0.2)));
        pts.push(Q); dsum += Q.d;
      }
    }
    if (vis < 0.15) return;
    const op = smooth(0.15, 0.32, vis), d = dsum / pts.length, w = lw(pts[0].s), f = tone(d);
    // The fill (clear when the muscle isn't coloured, so it can still be tapped), then a line along the
    // parts of its outline that face the camera: where it runs round the side of the body, the body's
    // own outline is its edge, so no line runs along or past it.
    const L = (col ? 2 : 1.8) + 0.01 * z;
    push(L, d, { poly: 1, pts: ptsStr(pts), c: col ? shade(col, f) : P.body, o: col ? r1(0.94 * op) : 0, m: name });
    let path = '', open = false;
    for (let i = 0; i <= pts.length; i++) {
      const j = i % pts.length, k2 = (i + 1) % pts.length;
      if (i < pts.length && !edge[j] && !edge[k2]) { path += (open ? 'L' : 'M') + r1(pts[j].x) + ' ' + r1(pts[j].y) + 'L' + r1(pts[k2].x) + ' ' + r1(pts[k2].y); open = true; } else open = false;
    }
    if (path && noLine !== true) push(L + 0.001, d, { path, pts: ptsStr(pts), s: col ? shade(col, f - 0.16) : shade(P.body, f - 0.16), sw: r1(w * (col ? 0.5 : 0.34)), so: r1((col ? 0.94 : 0.5) * op) });
  };
  // A groove (the tendon lines of the abs, the fold under the breast): a line on the surface through [t, deg] points, drawn
  // only where it faces the camera, in the same style as the muscle's own outline.
  const seam = (S, name, line, n = 6) => {
    const col = colOf(name);
    if (!col && !lines) return;
    let path = '', open = false, ds = 0, sc = 0;
    const qs = [];
    const steps = [];
    for (let j = 0; j + 1 < line.length; j++) for (let i = j ? 1 : 0; i <= n; i++) steps.push([line[j][0] + ((line[j + 1][0] - line[j][0]) * i) / n, line[j][1] + ((line[j + 1][1] - line[j][1]) * i) / n]);
    for (const [t, deg] of steps) {
      const R = S.ring(t), q = surf(R, deg);
      if (dot(q.n, view) < 0.3) { open = false; continue; }
      const Q = pr(add(q.p, mul(q.n, 0.25)));
      qs.push(Q); ds += Q.d; sc = Q.s;
      path += (open ? 'L' : 'M') + r1(Q.x) + ' ' + r1(Q.y); open = true;
    }
    if (qs.length < 2) return;
    const d = ds / qs.length, f = tone(d);
    push((col ? 2 : 1.8) + 0.03, d, { path, pts: ptsStr(qs), s: shade(col || P.body, f - 0.16), sw: r1(lw(sc) * (col ? 0.42 : 0.3)), so: col ? 0.85 : 0.45 });
  };
  // A limb's surface along a to b, from prof [[t, half width, half depth, centre forward]]; front toward fr, outside toward side.
  const interp = (prof, t) => {
    if (t <= prof[0][0]) return prof[0].slice(1);
    for (let i = 1; i < prof.length; i++) if (t <= prof[i][0]) { const [ta, ...va] = prof[i - 1], [tb, ...vb] = prof[i], x = (t - ta) / (tb - ta); return va.map((v, j) => v + (vb[j] - v) * x); }
    return prof[prof.length - 1].slice(1);
  };
  const limbS = (a, b, fr, side, prof) => {
    const ax = norm(sub(b, a)), e2 = perp(fr, ax) || perp(side, ax) || [1, 0, 0];
    let e1 = norm(cross(ax, e2));
    if (dot(e1, side) < 0) e1 = mul(e1, -1);
    return { ring: (t) => { const [ra, rb = ra, off = 0] = interp(prof, t); return { c: add(mix(a, b, t), mul(e2, off)), e1, e2, a: 0.95 * ra, b: 0.95 * rb }; } };
  };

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
    begin(k * 1e-3, 'foot' + k);
    spindle(add(L.heel, [0, 1, 0]), add(L.toe, [0, 0.6, 0]), [[0, 4], [0.35, 4.4], [1, 3]], P.shoe, { hl: false });
    joint(L.ankle, 3.6);
    end();
    // Shin, knee and calf
    begin(k * 1e-3, 'shin' + k);
    g.bone = [0, 0.25, 0.5, 0.75, 1].map((t) => mix(L.knee, L.ankle, t)); g.r = 4.6;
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
      [0.3 - 0.04 * cDn + 0.06 * cUp, (3.4 + 0.3 * cDn - 0.3 * cUp) * sm, shinFront, (1.4 + 0.4 * cDn - 0.5 * cUp) * sm],
      [0.34, 3.7 * sm, perp(mul(out_, -1), sdir) || mul(out_, -1), 1.5 * sm], [0.28, 3.6 * sm, perp(out_, sdir) || out_, 1.1 * sm]], tint('shin'), { core: 4, lineSkip: [0] });
    joint(L.knee, 4.9);
    patch(limbS(L.knee, L.ankle, shinFront, out_, [[0.05, 4.6 * sm, 4.8 * sm, 0], [0.3, 4.8 * sm, 5.6 * sm, -1.1], [0.5, 4.3 * sm, 5 * sm, -1], [0.7, 3.6 * sm, 3.8 * sm, -0.3], [0.92, 2.9 * sm, 3 * sm, 0]]),
      'calves', [[0.08, -70], [0.08, -112], [0.2, -160], [0.46, -168], [0.62, -148], [0.67, -118], [0.6, -98], [0.48, -88], [0.52, -62], [0.42, -32], [0.26, -16], [0.14, -34]]);
    muscle('calves', add(mix(L.knee, L.ankle, cTop), mul(shinFront, -calfOff)), add(mix(L.knee, L.ankle, cEnd), mul(shinFront, -1.4)), [[0, 3.6 * cs], [0.4 - 0.08 * cUp, 4.4 * cs], [1, 2.4]], mul(shinFront, -1), true);
    end();
    // Thigh
    begin(k * 1e-3, 'thigh' + k);
    g.bone = [0.15, 0.35, 0.55, 0.75, 0.95].map((t) => mix(L.hip, L.knee, t)); g.r = 7;
    const tdir = norm(sub(L.knee, L.hip)), front = norm(cross(sideH, tdir)), inner = perp(mul(out_, -1), tdir) || mul(out_, -1);
    const on = (t, v, r) => add(mix(L.hip, L.knee, t), mul(v, r));
    // Thigh muscles follow the knee and hip. The quads shorten and fill out at the front as the knee
    // straightens and lengthen as it bends. The hamstrings cross both joints: knee bend shortens them
    // (they bulge at the back, as in a leg curl), hip bend stretches them (long and flat in a hinge).
    const kBend = smooth(0.2, 2.2, Math.acos(Math.max(-1, Math.min(1, dot(tdir, sdir))))), hBend = smooth(0.3, 1.8, Math.acos(Math.max(-1, Math.min(1, -dot(tdir, u)))));
    const qs = 1 - kBend, hs = Math.max(-1, Math.min(1, kBend - 0.7 * hBend)), hsUp = Math.max(0, hs);
    // The female thigh is fuller at the top and outer hip and tapers to a slimmer knee, with a softer quad.
    const th = fem ? [8.3, 7.8, 5.7, 4.6, 0.92, 0.8] : [8, 7.6, 5.9, 4.9, 1, 1];
    spindle(L.hip, L.knee, [[0.06, th[0] * (1 - 0.1 * hBend)], [0.35, th[1]], [0.75, th[2]], [0.94, th[3]],
      [0.42 + 0.08 * kBend, (6.6 + 0.3 * qs) * th[4], front, (1.3 + 0.7 * qs) * th[5]],
      [0.5 - 0.08 * hsUp + 0.05 * Math.max(0, -hs), 6.2 + 0.4 * hsUp, mul(front, -1), 1.6 + 1.1 * hsUp - 0.4 * Math.max(0, -hs)],
      ...(fem ? [[0.22, 6.6, out_, 3.4], [0.26, 6.2, inner, 2.6]] : [])], tint('thigh'), { core: 4, lineSkip: [0, 3] });
    muscle('hamstrings', on(0.18 + 0.06 * hsUp, front, -2.6 - 0.8 * hsUp), on(0.86, front, -2), [[0, 4.4 * (1 + 0.08 * hs)], [0.45 - 0.05 * hsUp, 5 * (1 + 0.14 * hs)], [1, 3]], mul(front, -1));
    muscle('quads', on(0.2 + 0.04 * qs, front, (2.4 + 0.5 * qs) * th[5]), on(0.9, front, 2 * th[5]), [[0, 4.6 * (0.94 + 0.1 * qs) * th[4]], [0.55 - 0.08 * qs, 5 * (0.92 + 0.14 * qs) * th[4]], [1, 3.4 * th[4]]], front);
    muscle('adductors', on(0.12, inner, 3), on(0.62, inner, 2.6), [[0, 4.4], [0.4, 4.2], [1, 2.4]], inner);
    {
      const S = limbS(L.hip, L.knee, front, out_, [[0.04, th[0], th[0] + 0.4, 0], [0.35, th[1], th[1] + 0.6, 0.3], [0.75, th[2], th[2] + 0.4, 0.2], [0.95, th[3], th[3], 0]]);
      patch(S, 'quads', [[0.06, 80], [0.2, 128], [0.5, 140], [0.75, 150], [0.88, 160], [0.95, 122], [0.96, 90], [0.88, 55], [0.6, 14], [0.3, 18], [0.12, 42]]);
      patch(S, 'adductors', [[0.04, 165], [0.08, 210], [0.35, 205], [0.62, 180], [0.35, 160]]);
      // The hamstrings: narrow where they leave the sit bone under the buttock, broad over the back of the
      // thigh (the outer head stops short of the outside, where the iliotibial band runs), and split at the
      // knee into the outer tendon (biceps femoris, to the fibula) and the inner ones (semitendinosus and
      // semimembranosus), with the hollow behind the knee between them. Bending the knee gathers the belly
      // up the thigh; a hinge stretches it long. Its top follows the glute's lower border (the thigh's glute
      // patch ends at t 0.24 to 0.27), with no outline above t 0.3, so the fold under the buttock reads as its
      // top edge rather than an outlined cap, and it never lies over a glute tinted in another colour.
      const hm = 0.5 - 0.07 * hsUp, hn = 0.7 - 0.05 * hsUp;
      patch(S, 'hamstrings', [[0.25, -60], [0.3, -32], [hm, -20], [0.8, -22], [0.95, -28], [0.96, -46], [0.86, -62], [hn, -88], [0.86, -112], [0.96, -128], [0.96, -148], [0.8, -158], [hm, -160], [0.3, -150], [0.25, -124], [0.2, -92]], 1, 0.3);
      // The lower glute runs down the back and outside of the thigh to the femur, so its colour covers the
      // top of the thigh behind, where a hinge or squat shows it below the buttock. Drawn under the
      // buttock's own tint (z -5), so their join shows no line.
      // In deep hip flexion (a squat or deadlift setup) the thigh's round top, its first circle, stands out
      // behind the hip under the buttock, so the patch runs on round that ball (Sg: rings shrinking to its
      // pole) up to near its pole, and no chalk band shows under the glute. Upright the ball is inside the
      // pelvis and the patch starts at the hip as before.
      const r0 = th[0] * (1 - 0.1 * hBend), TLn = dist(L.hip, L.knee), fxT = smooth(0.9, -0.4, dot(mul(u, -1), tdir));
      const Sg = fxT > 0.02 ? limbS(L.hip, L.knee, front, out_, [...[0.96, 0.85, 0.62, 0.32].map((f) => { const d = f * r0; const rr = Math.sqrt(r0 * r0 - d * d) / 0.95 + 0.2; return [0.06 - d / TLn, rr, rr + 0.4, 0]; }), [0.06, r0 / 0.95 + 0.2, r0 / 0.95 + 0.6, 0], [0.35, th[1], th[1] + 0.6, 0.3], [0.75, th[2], th[2] + 0.4, 0.2]]) : S;
      const tTop = 0.02 + (0.06 - (0.9 * r0) / TLn - 0.02) * fxT;
      patch(Sg, 'glutes', [[tTop, -15 + 50 * fxT], [tTop, -170], [0.16, -172], [0.24, -140], [0.27, -95], [0.24, -50], [0.15, -18]], -5, true);
    }
    muscle('hip-flexors', add(T(0.1, k * 7, 7, 1), [0, 0, 0]), on(0.2, front, 4), [[0, 3.2], [1, 3]], fwH);
    {
    // The buttock, drawn with the thigh so the two outlines merge where they meet. It curves round
    // the back of the hip joint, from the sacrum and the back of the iliac crest down to the fold on
    // the back of the thigh. Its path bends with the hip: its top follows the pelvis and its foot the
    // thigh, so a squat or hinge stretches it round the hip, longer and flatter, and lockout gathers
    // it shorter and fuller. It starts inside the lower back with no outline, so it reads as the
    // body's own shape rather than a pad stuck on.
    const Lg = J.s[k], tdir = norm(sub(Lg.knee, Lg.hip)), tback = perp(mul(fwH, -1), tdir) || mul(fwH, -1), tpost = norm(cross(tdir, sideH));
    const Hc = Lg.hip, side = mul(sideH, k);
    const d0 = norm(add(mul(u, 0.8), mul(fwH, -1))), dm = norm(add(mul(fwH, -1), mul(add(tback, tpost), 0.5)));
    // Deep hip flexion (a squat or deadlift setup) stretches the glute thin over the back of the pelvis:
    // it flattens, its foot thins so it doesn't hang under the thigh as a knob, and it spreads over the
    // outer hip (the upper glute and medius), so seen from behind no bare thigh top shows beside it.
    const flex = smooth(0.9, -0.4, dot(mul(u, -1), tdir));
    // The foot runs down the back of the thigh (tpost, the thigh's own back; tback, from the pelvis, turns
    // toward the top of a flexed thigh), so in a deadlift setup seen from behind the glute covers the whole
    // buttock down to the hamstrings instead of leaving the thigh's top as two bare lobes under it.
    const d1 = norm(add(mul(tdir, 1.6), mul(tpost, 0.3 + 0.4 * flex)));
    const R0 = fem ? 7.2 : 6.8, Rm = (fem ? 6.4 : 5.6) * (1 - 0.18 * flex), R1 = 10;
    // A curve in direction and in distance from the hip: Rm is the distance at the middle, round the back.
    const Rc = 2 * Rm - (R0 + R1) / 2;
    const at = (t) => { const a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; return add(Hc, mul(norm(add(add(mul(d0, a), mul(dm, 1.3 * b)), mul(d1, c))), R0 * a + Rc * b + R1 * c)); };
    const N = 10, path = Array.from({ length: N + 1 }, (_, i) => at(i / N));
    let arc = 0; for (let i = 0; i < N; i++) arc += dist(path[i], path[i + 1]);
    const sq = Math.max(0.84, Math.min(1.08, Math.sqrt((fem ? 23 : 21) / Math.max(10, arc))));
    // Each slice is two circles, toward the sacrum and toward the outer hip, so the buttock is wide and
    // only moderately deep. Depth (the circles' radius) peaks round the back of the hip.
    const prof = fem ? [5, 5.8, 6.4, 6.8, 6.9, 6.7, 6.2, 5.6, 5.1, 4.7] : [4.6, 5.2, 5.7, 6, 6, 5.8, 5.4, 4.9, 4.5, 4.2];
    const wIn = fem ? 3.4 : 3, wOut = (fem ? 2.6 : 2.2) + 1.2 * flex;
    const pf = (i) => { const x = (i / N) * (prof.length - 1), j = Math.min(prof.length - 2, Math.floor(x)); return prof[j] + (prof[j + 1] - prof[j]) * (x - j); };
    const gl = path.map((p, i) => { const r = pf(i) * (1 - 0.08 * flex - 0.24 * flex * smooth(N - 4, N, i)) * (i > 0 && i < N ? sq : 1), taper = 1 - 0.3 * (1 - 0.5 * flex) * smooth(N - 3, N, i); const sl = [[add(p, mul(side, -wIn * taper)), r], [add(p, mul(side, wOut * taper)), r]];
      // Flexed, the glute bends round the hip: a third circle toward the hip's inner side fills the inside
      // of that bend, so the buttock seen from behind has no chalk notch at the cleft.
      if (flex > 0.05 && i > 1 && i < N - 1) sl.push([mix(sl[0][0], add(Hc, mul(side, -wIn)), 0.5 * flex), r * 0.9]); return sl; });
    const gcol = colOf('glutes');
    // How far it turns toward the camera: its back or its outer side, which wraps round the hip.
    g.face = Math.max(dot(dm, view), dot(norm(add(dm, mul(side, 0.9))), view));
    // Turned well away (seen from in front) it is hidden behind the pelvis and thighs: it isn't drawn,
    // so neither its tint nor its shape shows through them. Its tint fades out before that.
    if (g.face > -0.35) {
      // Turned toward the camera it lies over the thigh's fill and its highlights (layer 1.7): by mean depth
      // (its first slices are inside the lower back) a hinge seen from behind put the thigh top over it as a
      // bare ball under the buttock, and the thigh's highlights showed through it as chalk patches.
      chain(gl, P.body, { free: true, lineFrom: 4 + Math.round(3 * smooth(0.3, 0.85, g.face)), line: true, hl: !gcol && g.face > 0, layer: g.face > 0.05 ? 1.7 : 1 });
      // Its tint fades over a narrower, earlier range than it did, so edge on it still reads as blue (a pale
      // half tint read as a grey lump on the outer hip from a front three-quarter view), yet it is gone
      // before the shape is. Turned away it shares the fill's layer, just above the fill by depth, so the
      // thigh or pelvis in front hides it instead of the tint lying over them.
      const v = smooth(-0.25, 0.2, g.face), lay = g.face > 0.05 ? 2 : 1;
      if (gcol && v >= 0.03) chain(gl.map((sl) => sl.map(([p, r]) => [p, r * 0.99])), gcol, { layer: lay, bias: lay === 1 ? 0.002 : 0, line: false, free: true, mixWith: P.body, op: r1(0.92 * v), m: 'glutes' });
    }
    }
    end();
    // Upper arm: shoulder joint, deltoid heads, biceps and triceps
    begin(k * 1e-3, 'arm' + k);
    g.r = 4.6;
    g.bone = [0.4, 0.55, 0.7, 0.85, 1].map((t) => mix(L.sh, L.elbow, t));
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
    spindle(L.sh, L.elbow, [[0.1, 5.2 * am], [0.4, 5.1 * am], [0.9, 4.2 * am],
      [0.56 - 0.12 * eBend, (3.7 + 0.8 * eBend) * am, bend, (1.3 + 2 * eBend) * am],
      [0.42, (3.9 + 0.2 * eStr) * am, mul(bend, -1), (1.2 + 0.4 * eStr) * am]], tint('upper'), { core: 3 });
    joint(L.sh, 5.6);
    joint(L.elbow, 3.9);
    // Delt faces: with the arm pointing straight forward or out, the plain projections have no direction,
    // so they tip toward up (a raised arm's front faces the sky).
    const fwA = ref, outA = perp(add(outS, mul(u, dot(adir, outS))), adir) || perp(outS, adir) || outS;
    muscle('delts', add(L.sh, mul(u, 1.2)), mix(L.sh, L.elbow, 0.3), [[0, 5.8], [0.5, 5.4], [1, 4.4]], outA, true);
    muscle('front-delts', add(L.sh, add(mul(fwA, 2.6), mul(u, 1))), add(mix(L.sh, L.elbow, 0.28), mul(fwA, 2)), [[0, 4.2], [1, 3]], fwA);
    muscle('side-delts', add(L.sh, add(mul(outA, 2.6), mul(u, 1.5))), add(mix(L.sh, L.elbow, 0.3), mul(outA, 2)), [[0, 4.4], [1, 3]], outA);
    muscle('rear-delts', add(L.sh, add(mul(fwA, -2.6), mul(u, 1))), add(mix(L.sh, L.elbow, 0.28), mul(fwA, -2)), [[0, 4.2], [1, 3]], mul(fwA, -1));
    muscle('biceps', add(mix(L.sh, L.elbow, 0.3 + 0.06 * eBend), mul(bend, (1.8 + 0.9 * eBend) * am)), add(mix(L.sh, L.elbow, 0.86), mul(bend, 1.4 * am)), [[0, 2.8 * am], [0.28, (3.1 + 0.3 * eBend) * am], [0.5 - 0.12 * eBend, (3.3 + 0.6 * eBend) * am], [0.74, (3 + 0.2 * eBend) * am], [1, 2.4 * am]], bend);
    muscle('triceps', add(mix(L.sh, L.elbow, 0.22), mul(bend, -(1.8 + 0.2 * eStr) * am)), add(mix(L.sh, L.elbow, 0.88), mul(bend, -1.4 * am)), [[0, 3 * am], [0.45, (3.1 + 0.4 * eStr) * am], [1, 2.4 * am]], mul(bend, -1));
    {
      const S = limbS(L.sh, L.elbow, bend, outS, [[-0.14, 5.6 * am, 5.6 * am], [0.05, 6.1 * am, 6.1 * am], [0.3, 5.4 * am, 5.4 * am], [0.5, 4.9 * am, 5.1 * am], [0.9, 3.9 * am, 3.9 * am]]);
      patch(S, 'front-delts', [[-0.14, 75], [-0.05, 118], [0.2, 105], [0.42, 40], [0.15, 25], [-0.05, 40]]);
      patch(S, 'side-delts', [[-0.16, 0], [-0.05, 40], [0.2, 30], [0.45, 5], [0.2, -25], [-0.05, -35]]);
      patch(S, 'rear-delts', [[-0.14, -80], [-0.05, -125], [0.15, -120], [0.42, -20], [0.15, -30], [-0.05, -40]]);
      patch(S, 'biceps', [[0.22, 88], [0.4, 120], [0.62, 125], [0.86, 98], [0.86, 80], [0.62, 55], [0.4, 58]]);
      // The lat's end at the arm, below the armpit, so the lat fans out with the arm overhead.
      patch(S, 'lats', [[0.02, -170], [0.15, -200], [0.3, -180], [0.15, -155]], 0);
      patch(S, 'triceps', [[0.15, -90], [0.35, -140], [0.6, -148], [0.88, -100], [0.88, -80], [0.6, -30], [0.35, -38]]);
    }
    end();
    // Forearm, wrist and hand
    begin(k * 1e-3, 'fore' + k);
    g.r = 3.8;
    g.bone = [0, 0.25, 0.5, 0.75, 1].map((t) => mix(L.elbow, L.hand, t));
    const wrist = add(L.hand, mul(fdir, -5.5));
    // The forearm's flexor side faces the upper arm once the elbow bends (blended from the arm's front when
    // straight). Its upper belly (brachioradialis and flexors) swells and rides up toward the elbow as the
    // elbow closes, so the forearm tapers from a full top to a slim wrist; the back of it stays flatter.
    const ffr0 = perp(bend, fdir) || fwS, ffrB = perp(mul(adir, -1), fdir) || ffr0, ffr = norm(add(mul(ffr0, 1 - wb), mul(ffrB, wb)));
    spindle(L.elbow, wrist, [[0.08, 4.1 * am], [0.3, 4.4 * am], [0.95, 2.9 * am],
      [0.28 - 0.06 * eBend, (3.6 + 0.6 * eBend) * am, ffr, (1.2 + 1.1 * eBend) * am],
      [0.32, 3.7 * am, mul(ffr, -1), 0.9 * am]], tint('fore'), { core: 3, lineSkip: [0] });
    joint(wrist, 2.8);
    spindle(add(wrist, mul(fdir, 2.6)), add(L.hand, mul(fdir, 1.5)), [[0, 3.4], [0.6, 4], [1, 3.4]], P.body);
    const fside = perp(mul(bend, -1), fdir) || outS;
    patch(limbS(L.elbow, wrist, ffr, outS, [[0.05, 4.2 * am], [0.3, 4.5 * am], [0.95, 2.9 * am]]), 'forearms', [[0.03, 45], [0.15, 135], [0.45, 120], [0.8, 85], [0.8, 15], [0.45, -35], [0.15, -50]]);
    muscle('forearms', add(mix(L.elbow, wrist, 0.1), mul(fside, 1)), add(mix(L.elbow, wrist, 0.62), mul(fside, 0.6)), [[0, 3.4 * am], [0.4, 3.8 * am], [1, 2.4 * am]], fside);
    end();
  }

  // The trunk: one surface from the crotch to the base of the neck, lofted from oval rings
  // [t, half width, half depth, forward] (t: share of hips to shoulders). Each pair of rings is wrapped
  // on its own and all the outlines go under the fills, so the waist curves in with no seams. The
  // female trunk has wider hips, a narrower waist and narrower shoulders.
  const TR = fem
    ? [[-0.13, 12, 9, -0.6], [-0.08, 15.4, 10.6, -1.1], [-0.04, 17, 11.4, -1.2], [0.04, 17.2, 11.4, -1.1], [0.14, 15.6, 10.6, -0.6], [0.26, 12.4, 9, 0], [0.38, 12.6, 9.2, 0.3],
      [0.5, 13.6, 9.8, 0.7], [0.64, 14.6, 10.2, 1], [0.78, 15.4, 10, 0.9], [0.9, 15.8, 9, 0.4], [0.98, 13.8, 7.6, 0], [1.04, 9.4, 6.4, -0.5], [1.09, 6.2, 5.2, -0.7], [1.13, 5, 4.6, -0.8]]
    : [[-0.13, 10.8, 8.6, -0.5], [-0.08, 13.4, 10.2, -0.9], [-0.04, 14.6, 10.8, -1], [0.04, 14.6, 10.8, -0.9], [0.14, 13.8, 10.2, -0.5], [0.26, 13.2, 9.8, 0], [0.38, 13.8, 10.2, 0.4],
      [0.5, 15, 11, 0.9], [0.64, 16.4, 11.6, 1.4], [0.78, 17.6, 11.4, 1.2], [0.9, 17.8, 10.2, 0.6], [0.98, 15.6, 8.4, 0], [1.04, 10.6, 7.2, -0.6], [1.09, 7, 5.8, -0.8], [1.13, 5.6, 5.2, -0.9]];
  // Values between the profile's rings follow a smooth curve (Catmull-Rom), so the outline has no kinks.
  const curve = (prof, t) => {
    let i = 0;
    while (i < prof.length - 2 && t > prof[i + 1][0]) i++;
    const p0 = prof[Math.max(0, i - 1)], p1 = prof[i], p2 = prof[i + 1], p3 = prof[Math.min(prof.length - 1, i + 2)];
    const x = Math.max(0, Math.min(1, (t - p1[0]) / (p2[0] - p1[0]))), x2 = x * x, x3 = x2 * x;
    return p1.slice(1).map((v, j) => 0.5 * (2 * v + (-p0[j + 1] + p2[j + 1]) * x + (2 * p0[j + 1] - 5 * v + 4 * p2[j + 1] - p3[j + 1]) * x2 + (-p0[j + 1] + 3 * v - 3 * p2[j + 1] + p3[j + 1]) * x3));
  };
  // Below the hip joints the trunk's axis bends toward the thighs as the hips flex, so in a squat or
  // hinge the crotch sits between the thighs instead of trailing behind them like a tail.
  const thM = norm(add(sub(J.s[1].knee, J.s[1].hip), sub(J.s[-1].knee, J.s[-1].hip)));
  const crotchBend = 0.6 * smooth(0.95, 0.1, dot(mul(u, -1), thM));
  // Flexed, the back of the pelvis is the glutes' job: the bottom rings give up depth from behind (the
  // groin stays put), so in a hinge or squat the trunk doesn't stick out past the buttock as a box with
  // corners, and the buttock's round curve is the outline from the lower back to the thigh.
  const hipFlexT = smooth(0.9, -0.4, dot(mul(u, -1), thM));
  const trunkS = (k) => ({ ring: (t) => {
    let [hw, hd, fo] = curve(TR, t); const sd = norm(mix(sideH, sideS, smooth(0.15, 0.6, t)));
    { const s = 0.3 * hipFlexT * smooth(0.16, -0.06, t); fo += hd * s; hd *= 1 - s; }
    const ax = t < 0 && crotchBend > 0 ? norm(perp(mix(u, mul(thM, -1), crotchBend * smooth(0, -0.13, t)), sd) || u) : u, fw = norm(cross(ax, sd));
    const r = { c: add(add(J.hipC, mul(ax, t * TL)), mul(fw, fo)), e1: mul(sd, k), e2: fw, a: hw, b: hd };
    if (fem) {
      const x = (t - 0.665) / (t < 0.665 ? 0.055 : 0.095), gt = Math.exp(-x * x);
      if (gt > 0.01) r.bump = (deg) => { const a = wrapDeg(deg - 62) / 26, b = wrapDeg(deg - 118) / 26; return 2.9 * gt * (Math.exp(-a * a) + Math.exp(-b * b)); };
    } else {
      // The male pectoral plate: a low rise that starts at the pec's lower border and flattens toward the
      // collarbone, so the lower chest has a soft ledge and the pec faces a little down the body.
      const x = (t - 0.7) / (t < 0.7 ? 0.05 : 0.13), gt = Math.exp(-x * x);
      if (gt > 0.01) r.bump = (deg) => { const a = wrapDeg(deg - 56) / 30, b = wrapDeg(deg - 124) / 30; return 1.7 * gt * (Math.exp(-a * a) + Math.exp(-b * b)); };
    }
    return r;
  } });
  begin(0, 'trunk');
  {
    const S = trunkS(1), col = work.has('trunk') || work.has('shoulders') || work.has('pelvis') ? P.work : P.body;
    const t0 = TR[0][0], t1 = TR[TR.length - 1][0], n = fem ? 44 : 32, np = fem ? 36 : 24;
    const R = Array.from({ length: n + 1 }, (_, i) => {
      const t = t0 + ((t1 - t0) * i) / n, r = S.ring(t), pts = [], c = pr(r.c);
      for (let j = 0; j < np; j++) pts.push(pr(surf(r, (j / np) * 360).p));
      if (i % (fem ? 5 : 4) === 0) g.p3.push(r.c);
      // The highlight: each ring drawn in toward its centre and up to the left, thinning to nothing at
      // the crotch and the neck, so it runs down the trunk as one soft band.
      const hw = 0.5 * smooth(-0.2, 0, t) * smooth(1.04, 0.86, t);
      return { t, c, pts, hi: pts.map((q) => ({ x: c.x + (q.x - c.x) * hw - 0.12 * Math.abs(q.x - c.x), y: c.y + (q.y - c.y) * 0.9 })), hw };
    });
    // The trunk sorts by points low and a little behind the hips, so the thighs go in front
    // of it seen from the front and behind the glutes seen from the back.
    const dc = [-0.18, -0.06, 0.06].map((t) => pr(add(add(J.hipC, mul(u, t * TL)), mul(fwH, -3.5))));
    const d = dc.reduce((s, c) => s + c.d, 0) / dc.length, w = lw(R[0].c.s), f = tone(d);
    g.ds.push(d);
    for (let i = 0; i + 1 < R.length; i++) {
      const h = ptsStr(hull(R[i].pts.concat(R[i + 1].pts)));
      // No outline round the top rings, which run into the neck (a line there would cross it like a
      // collar), and a thinner one round the bottom rings, so where they cross a thigh they read as the
      // fold at the groin or under the buttock rather than a hard edge.
      if (R[i + 1].t < 1.06) push(0, d, { poly: 1, pts: h, c: P.line, o: 1, s: P.line, sw: r1((R[i].t < 0 ? 0.9 : 1.5) * w) });
      push(1, d, { poly: 1, pts: h, c: shade(col, f), o: 1, s: shade(col, f), sw: 0.6 });
      if (R[i].hw > 0.02 || R[i + 1].hw > 0.02) push(1.5, d + 0.01, { poly: 1, pts: ptsStr(hull(R[i].hi.concat(R[i + 1].hi))), c: shade(col, f + 0.07), o: 1, s: shade(col, f + 0.07), sw: 0.6 });
    }
  }
  const hUp = norm(sub(J.head, J.shC)), face = perp(fwS, hUp) || fwS;
  const neckS = () => spindle(T(0.97, 0, -0.6), add(J.head, add(mul(hUp, -6.4), mul(face, -0.8))), fem ? [[0, 5.1], [0.6, 4.5], [1, 4.6]] : [[0, 5.9], [0.6, 5.2], [1, 5.3]], P.body, { hl: false, free: true });
  for (const k of [1, -1]) {
    // Trunk muscles, drawn on the trunk's surface. The third number orders overlaps (traps over the
    // upper back, lats over the lower back).
    const S = trunkS(k);
    // The trunk's own buttock below the hips: tinted with the glute, so where the trunk covers the glute
    // form (the far side seen from behind) the colour still reads.
    patch(S, 'glutes', [[0.1, -88], [0.12, -40], [0.02, -12], [-0.1, -20], [-0.13, -60], [-0.12, -88]], 0);
    // The erectors: a column each side of the spine, narrow on the sacrum, thickest over the lumbar spine
    // and running on, thinner, up under the lats toward the ribs, rather than a short pointed leaf.
    patch(S, 'lower-back', [[0.01, -87], [0.58, -87], [0.6, -81], [0.5, -74], [0.3, -63], [0.14, -64], [0.04, -74]], 0);
    patch(S, 'lats', [[0.3, -86], [0.66, -87], [0.74, -66], [0.84, -36], [0.9, -6], [0.84, 12], [0.66, 9], [0.48, -6], [0.36, -40]], 1);
    patch(S, 'upper-back', [[0.68, -86], [0.7, -50], [0.84, -32], [0.92, -40], [0.9, -70], [0.84, -86]], 1);
    patch(S, 'traps', [[1.07, 72], [0.99, 50], [0.96, 12], [0.92, -15], [0.84, -50], [0.5, -88], [1.07, -88]], 2);
    patch(S, 'chest', fem
      ? [[0.95, 88], [0.615, 88], [0.585, 76], [0.57, 62], [0.585, 48], [0.625, 34], [0.7, 26], [0.8, 20], [0.87, 13], [0.92, 14], [0.95, 30], [0.97, 52], [0.97, 74]]
      : [[0.96, 88], [0.6, 88], [0.57, 72], [0.62, 50], [0.7, 34], [0.8, 22], [0.87, 13], [0.92, 14], [0.95, 30], [0.97, 52], [0.97, 74]], 1);
    patch(S, 'abs', [[0.04, 88.5], [0.04, 80], [0.2, 73], [0.45, 69], [0.6, 70], [0.63, 80], [0.63, 88.5]], 1);
    for (const t of [0.27, 0.4, 0.52]) seam(S, 'abs', [[t, 88.2], [t - 0.015, 70.5]]);
    if (fem) seam(S, 'chest', [[0.64, 36], [0.6, 48], [0.585, 62], [0.6, 76], [0.63, 84]], 3);
    patch(S, 'obliques', [[0.1, 66], [0.3, 70], [0.5, 68], [0.58, 50], [0.5, 18], [0.22, 8], [0.1, 28]], 0);
    patch(S, 'abductors', [[0.16, -12], [0.16, 20], [0, 24], [-0.1, 8], [-0.06, -22]], 1);
    patch(S, 'hip-flexors', [[0.12, 74], [0.12, 52], [-0.06, 42], [-0.14, 60]], 1);
  }
  end();
  const trunkG = out[out.length - 1];
  // Line of sight against the trunk decides which side of it each arm is drawn on: an arm whose bone
  // the trunk hides from the camera goes behind it, one in front of the trunk goes over it. (One depth
  // per part can put the far arm over the chest seen from an angle, or the near arm behind it.)
  let inTrunk;
  {
    const TS = trunkS(1), ta = TR[0][0], tb = TR[TR.length - 1][0];
    const inside = inTrunk = (p) => {
      const t = dot(sub(p, J.hipC), u) / TL;
      if (t < ta || t > tb) return false;
      const r = TS.ring(t), q = sub(p, r.c), x = dot(q, r.e1) / r.a, y = dot(q, r.e2) / r.b;
      return x * x + y * y < 0.85;
    };
    const sight = (p) => {
      if (inside(p)) return 0;
      for (let st = 1.5; st < 90; st += 1.5) if (inside(add(p, mul(view, st)))) return 1;
      for (let st = 1.5; st < 90; st += 1.5) if (inside(add(p, mul(view, -st)))) return -1;
      return 0;
    };
    const backOn = dot(mul(fwH, -1), view) > 0.3;
    for (const q of out) {
      if (!q.bone) continue;
      let hid = 0, fr = 0;
      for (const p of q.bone) { const v = sight(p); if (v > 0) hid++; else if (v < 0) fr++; }
      if (hid >= 2 && hid - fr >= 2 && q.d > trunkG.d) q.d = trunkG.d - 0.02;
      else if (fr >= 2 && fr - hid >= 2 && q.d < trunkG.d) q.d = trunkG.d + 0.02;
      // Seen from behind (the back of the pelvis toward the camera), a glute turned toward the camera is
      // the nearest part of the body there: its thigh goes over the trunk.
      if (backOn && q.face > 0 && q.d < trunkG.d + 0.02) { q.d = trunkG.d + 0.02 + 1e-4 * q.d; q.overTrunk = true; } // keeps the two thighs in depth order
    }
    // Limb against limb (crossed legs, a hand on a knee, an arm through the legs in a stretch): the same
    // test against a tube round each other limb's bone. Joined pairs (thigh and shin, arm and forearm)
    // are left to depth.
    const segD = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(1e-9, dot(ab, ab)))); return len(sub(p, add(a, mul(ab, t)))); };
    const limbs = out.filter((q) => q.bone && q.r && q.bone.length > 1);
    const tubeIn = (q) => (p) => { for (let i = 0; i + 1 < q.bone.length; i++) if (segD(p, q.bone[i], q.bone[i + 1]) < q.r * 0.9) return true; return false; };
    const joinedT = (a, b) => { const sa = a.slice(-2) === '-1' ? -1 : 1, sb = b.slice(-2) === '-1' ? -1 : 1, x = a.replace(/-?1$/, ''), y = b.replace(/-?1$/, '');
      return sa === sb && ((x === 'shin' && y === 'thigh') || (x === 'thigh' && y === 'shin') || (x === 'arm' && y === 'fore') || (x === 'fore' && y === 'arm')); };
    for (const A of limbs) for (const Bq of limbs) {
      if (A === Bq || joinedT(A.tag, Bq.tag)) continue;
      const inB = tubeIn(Bq);
      let hid = 0, fr = 0;
      for (const p of A.bone) {
        if (inB(p)) continue;
        let h = false, fw2 = false;
        for (let st = 1.5; st < 60 && !h; st += 1.5) h = inB(add(p, mul(view, st)));
        if (!h) for (let st = 1.5; st < 60 && !fw2; st += 1.5) fw2 = inB(add(p, mul(view, -st)));
        if (h) hid++; else if (fw2) fr++;
      }
      // An arm in front of a thigh (a hand hanging beside the hip, a dumbbell by the front thigh in a split
      // squat) often crosses only part of the thigh's tube, so 2 bone points bring the arm forward there. The
      // thigh itself keeps the stricter test (moving it back would put it under the trunk and its glute), and
      // so does the shin: a hand holding the shin in a stretch ties with it in depth and would flip.
      const need = /^(arm|fore)/.test(A.tag) && /^thigh/.test(Bq.tag) ? 2 : 3;
      if (hid >= need && hid - fr >= need && A.d > Bq.d) A.d = Bq.d - 0.004;
      else if (fr >= need && fr - hid >= need && A.d < Bq.d) A.d = Bq.d + 0.004;
    }
  }
  // The head: a featureless skull lofted from rings up its axis, shaped from the mannequin mesh: a round
  // cranium, the back of the skull over the neck, and a jaw that narrows forward and down to the chin, so
  // it shows where the lifter looks. Rings are [height from the chin, half width, half depth, forward].
  begin(0, 'head');
  g.bone = [J.head]; g.r = 9;
  {
    const hs = fem ? 0.94 : 1, side = norm(cross(hUp, face));
    const HP = [[0, 1.6, 1.4, 6.6], [1.4, 3.9, 3.4, 5.4], [3.4, 5.5, 5.6, 3.3], [6, 6.5, 7.9, 1.8], [9, 7.3, 9.2, 0.8], [12, 7.7, 9.7, 0.2],
      [15, 7.6, 9.5, -0.3], [18, 6.9, 8.4, -0.6], [20.2, 5.4, 6.6, -0.6], [21.6, 3.9, 4.6, -0.5], [22.4, 2.2, 2.6, -0.4], [22.8, 0.4, 0.4, -0.3]];
    const ring = (h) => { const [hw, hd, fo] = curve(HP, h); return { c: add(J.head, add(mul(hUp, (h - 13.4) * hs), mul(face, fo * hs))), e1: side, e2: face, a: hw * hs, b: hd * hs }; };
    const n = 22, R = [];
    for (let i = 0; i <= n; i++) {
      const h = (22.8 * i) / n, r = ring(h), c = pr(r.c), pts = [];
      for (let j = 0; j < 24; j++) pts.push(pr(surf(r, (j / 24) * 360).p));
      if (i % 4 === 2) g.p3.push(r.c);
      const hw = 0.5 * smooth(2, 7, h) * smooth(22.6, 17, h);
      R.push({ c, pts, hw, hi: pts.map((q) => ({ x: c.x + (q.x - c.x) * hw - 0.14 * Math.abs(q.x - c.x), y: c.y + (q.y - c.y) * hw - 0.1 * Math.abs(q.y - c.y) })) });
    }
    const d = pr(J.head).d, w = lw(pr(J.head).s), f = tone(d);
    g.ds.push(d);
    for (let i = 0; i < n; i++) {
      const hh = ptsStr(hull(R[i].pts.concat(R[i + 1].pts)));
      push(0, d, { poly: 1, pts: hh, c: P.line, o: 1, s: P.line, sw: r1(1.5 * w) });
      push(1, d, { poly: 1, pts: hh, c: shade(P.body, f), o: 1, s: shade(P.body, f), sw: 0.6 });
      if (R[i].hw > 0.02 || R[i + 1].hw > 0.02) push(1.5, d + 0.01, { poly: 1, pts: ptsStr(hull(R[i].hi.concat(R[i + 1].hi))), c: shade(P.body, f + 0.07), o: 1, s: shade(P.body, f + 0.07), sw: 0.6 });
    }
  }
  end();
  const headG = out[out.length - 1];
  // The neck rises out of the shoulders and into the underside of the skull, so it goes under both the
  // trunk and the head from every side (never over the head, as a part sorted with the trunk would be
  // when the chest is nearer, seen from the feet on a bench).
  begin(0, 'neck');
  neckS();
  end();
  out[out.length - 1].d = Math.min(trunkG.d, headG.d) - 0.01;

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
  // opts.probe: the parts in draw order with their bone points, and the trunk's inside test (tools/figures/overlap.mjs).
  if (opts.probe) { opts.probe.groups = out.filter((q) => q.group && q.tag).map((q) => ({ tag: q.tag, bone: q.bone, r: q.r, overTrunk: q.overTrunk })); opts.probe.inTrunk = inTrunk; opts.probe.view = view; }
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
  if (s.path) return `<path d="${s.path}" fill="none" stroke="${s.s}" stroke-width="${s.sw}" stroke-linecap="round" stroke-linejoin="round"${s.so != null && s.so < 1 ? ` stroke-opacity="${s.so}"` : ''}/>`;
  if (s.dot) return `<path d="M${s.x} ${s.y}L${s.x} ${s.y}" stroke="${s.c}" stroke-width="${2 * s.r}" stroke-linecap="round" fill="none"/>`;
  return `<path d="M${s.pts.replace(/ /g, 'L')}Z" fill="${s.c}" fill-opacity="${s.o}"${s.s ? ` stroke="${s.s}" stroke-width="${s.sw || 1.5}" stroke-linejoin="round"${s.so != null && s.so < 1 ? ` stroke-opacity="${s.so}"` : ''}` : ''}${s.m ? ` data-m="${s.m}"` : ''}/>`;
}
