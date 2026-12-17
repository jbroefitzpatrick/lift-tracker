// Simple exercise figures as side-view angle chains. Each exercise is a set of keyframes of
// segment angles in the side plane (x forward, y up), interpolated angle by angle, so no segment
// ever changes length. Where a hand or foot has to stay put (on the floor, a bar, a platform) the
// limb is solved to that point with two-bone IK, which also keeps its lengths. The output is the
// same joint set the key lifts use, so drawPose draws it as the manikin with its muscles.
//
// Angles are degrees: 0 points forward (+x), 90 up, -90 down, 180 back. Pose fields:
//   trunk (hip to shoulders), neck (shoulders to head, default trunk), thigh, shin, foot (ankle
//   to toe), upper, fore. upperRel and foreRel give the arm relative to the trunk and upper arm.
//   A trailing F (thighF, shinF, toeAtF ...) sets the far side; otherwise both sides match.
//   at: where def.anchor sits ([x, y]); the anchor is hip, sh, knee, elbow, ankle or toe.
//   toeAt / ankleAt: plant the foot (the leg is solved to it). handAt [x, y, out]: plant the hand,
//   out is how far outside the shoulder (cm). handRel [along, forward, out]: the hand placed from the
//   shoulder along the trunk and toward the chest, so it moves with the body. elbowPole / kneePole
//   [x, y, out]: bend direction (with handRel, elbowPole is [along, forward, out] too). A target out
//   of reach leaves the limb straight and short of it, never stretched.
//   footZ, handZ: stance and grip width beyond hips and shoulders (cm).
import { B, RAD, add, sub, mul, norm, ik, gripAxis, clearFrames } from './figure.js';

const N = 40;
const dir = (a) => [Math.cos(a * RAD), Math.sin(a * RAD), 0];
// A segment of length l at angle a, leaning dz sideways over its length without getting longer.
const seg = (a, l, dz = 0) => mul(norm(add(dir(a), [0, 0, dz / l])), l);
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const STAND = { trunk: 90, thigh: -90, shin: -90, foot: 0, upper: -90, fore: -90 };
const HIP_UP = B.ankleH + B.shin + B.thigh; // hip height standing

// Every key gets every field (carried forward, then back), so nothing pops or stretches between keys.
function fill(keys) {
  keys = keys.map((k) => ({ ...k }));
  const names = new Set(keys.flatMap((k) => Object.keys(k)));
  for (const n of names) {
    let last;
    for (const k of keys) { if (k[n] === undefined) k[n] = last; else last = k[n]; }
    const first = keys.find((k) => k[n] !== undefined)[n];
    for (const k of keys) if (k[n] === undefined) k[n] = first;
  }
  return keys;
}

// Monotone cubic through the keys (no overshoot, flat where neighbours are equal), so a planted
// foot held across two keys stays still. Two keys: straight line (the player eases the rep).
function curve(xs, ys) {
  const n = xs.length;
  if (n === 2) return (x) => ys[0] + (ys[1] - ys[0]) * Math.max(0, Math.min(1, (x - xs[0]) / (xs[1] - xs[0])));
  const h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) continue;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
function sampler(def) {
  const keys = fill(def.keys), xs = keys.map((k) => k.p), out = {};
  for (const n of Object.keys(keys[0])) {
    if (n === 'p') continue;
    const v0 = keys[0][n];
    if (Array.isArray(v0)) {
      const parts = v0.map((_, j) => curve(xs, keys.map((k) => k[n][j] ?? 0)));
      out[n] = (p) => parts.map((f) => f(p));
    } else if (typeof v0 === 'number') out[n] = curve(xs, keys.map((k) => k[n]));
    else out[n] = () => v0;
  }
  return (p) => Object.fromEntries(Object.entries(out).map(([n, f]) => [n, f(p)]));
}

// One pose from sampled fields.
function solve(def, k, zs) {
  const tr = k.trunk, u = dir(tr), fw = [u[1] * zs, -u[0] * zs, 0];
  const v = (n, s) => (s === -1 && k[n + 'F'] !== undefined ? k[n + 'F'] : k[n]);
  const footVec = (a) => add(mul(dir(a), B.footFwd), mul(dir(a - 90 * zs), 3.4));
  const z = (s, w) => [0, 0, s * zs * w];
  // Place the body by its anchor, found by running the chain from a hip at the origin.
  const sh0 = mul(u, B.torso);
  const fk = (s) => {
    const lz = (v('footZ', s) ?? 2) / 2, hip = z(s, B.hipHalf), knee = add(hip, mul(seg(v('thigh', s), B.thigh, lz), 1)), ankle = add(knee, seg(v('shin', s), B.shin, lz));
    const upper = v('upperRel', s) !== undefined ? tr + v('upperRel', s) : v('upper', s);
    const fore = v('foreRel', s) !== undefined ? upper + v('foreRel', s) : v('fore', s);
    const hz = (v('handZ', s) ?? 0) / 2, elbow = add(add(sh0, z(s, B.shHalf)), seg(upper, B.upper, hz));
    return { hip, knee, ankle, toe: add(ankle, footVec(v('foot', s))), elbow, hand: add(elbow, seg(fore, B.fore, hz)), upper, fore, hz };
  };
  const near = fk(1), a = def.anchor || 'hip';
  const ref = a === 'hip' ? [0, 0, 0] : a === 'sh' ? sh0 : near[a];
  const at = k.at || [0, HIP_UP];
  const hipC = [at[0] - ref[0], at[1] - ref[1], 0], shC = add(hipC, sh0);
  const head = add(shC, mul(dir(k.neck ?? tr), B.neck));
  const s = {};
  for (const side of [1, -1]) {
    const f = fk(side), hip = add(hipC, z(side, B.hipHalf)), fz = B.hipHalf + (v('footZ', side) ?? 2);
    let knee, ankle;
    const toeAt = v('toeAt', side), ankleAt = v('ankleAt', side);
    if (toeAt || ankleAt) {
      ankle = toeAt ? sub([toeAt[0], toeAt[1], 0], footVec(v('foot', side))) : [ankleAt[0], ankleAt[1], 0];
      ankle[2] = side * zs * fz;
      const kp = v('kneePole', side), pole = kp ? [kp[0], kp[1], side * zs * (kp[2] || 0)] : fw;
      knee = ik(hip, ankle, B.thigh, B.shin, pole);
      ankle = add(knee, mul(norm(sub(ankle, knee)), B.shin)); // short of an unreachable target, never stretched
    } else {
      const lz = (fz - B.hipHalf) / 2;
      knee = add(hip, seg(v('thigh', side), B.thigh, side * zs * lz));
      ankle = add(knee, seg(v('shin', side), B.shin, side * zs * lz));
    }
    const fd = v('foot', side), heel = add(add(ankle, mul(dir(fd), -B.footBack)), mul(dir(fd - 90 * zs), 3)), toe = add(ankle, footVec(fd));
    const sh = add(shC, z(side, B.shHalf));
    let elbow, hand;
    const handAt = v('handAt', side), handRel = v('handRel', side);
    if (handRel) {
      hand = add(add(add(sh, mul(u, handRel[0])), mul(fw, handRel[1])), z(side, handRel[2] || 0));
      const ep = v('elbowPole', side) || [0, -1, 0.3];
      elbow = ik(sh, hand, B.upper, B.fore, add(add(mul(u, ep[0]), mul(fw, ep[1])), z(side, ep[2] || 0)));
      hand = add(elbow, mul(norm(sub(hand, elbow)), B.fore));
    } else if (handAt) {
      hand = [handAt[0], handAt[1], side * zs * (B.shHalf + (handAt[2] ?? v('handZ', side) ?? 0))];
      const ep = v('elbowPole', side), pole = ep ? [ep[0], ep[1], side * zs * (ep[2] || 0)] : add(mul(fw, -1), z(side, 0.3));
      elbow = ik(sh, hand, B.upper, B.fore, pole);
      hand = add(elbow, mul(norm(sub(hand, elbow)), B.fore));
    } else {
      elbow = add(sh, seg(f.upper, B.upper, side * zs * f.hz));
      hand = add(elbow, seg(f.fore, B.fore, side * zs * f.hz));
    }
    s[side] = { hip, knee, ankle, heel, toe, sh, elbow, hand };
  }
  return { hipC, shC, head, u, fw, s };
}

// ---------- Props ----------
const box = (c, h, opt = {}) => ({ t: 'box', c, ax: opt.ax || I3, h, col: opt.col, bias: opt.bias ?? -400 });
const tilted = (c, h, deg, opt = {}) => box(c, h, { ...opt, ax: [dir(deg), dir(deg + 90), [0, 0, 1]] });
const mid = (J) => mul(add(J.s[1].hand, J.s[-1].hand), 0.5);
// A machine roller across both legs: at a joint, moved along the foot (along) and up the shin (up).
const roller = (J, joint, along, up) => {
  const at = (k) => { const L = J.s[k], fd = norm(sub(L.toe, L.heel)), sd = norm(sub(L.knee, L.ankle)); return add(add(L[joint], mul(fd, along)), mul(sd, up)); };
  return { t: 'rod', a: add(at(1), [0, 0, 6 * Math.sign(J.s[1].hip[2])]), b: add(at(-1), [0, 0, -6 * Math.sign(J.s[1].hip[2])]), r: 4.5, col: '#4a4c52', bias: 0 };
};
const G = {
  db: (J) => [1, -1].map((k) => ({ t: 'db', c: J.s[k].hand, axis: gripAxis(J, k) })),
  // Neutral grip: the handle square to the forearm, in the side plane.
  dbn: (J) => [1, -1].map((k) => ({ t: 'db', c: J.s[k].hand, axis: gripAxis(J, k, true) })),
  // Machine handles: short grips across the hands, on a frame behind the seat.
  handles: (J) => [1, -1].map((k) => { const h = J.s[k].hand; return { t: 'rod', a: add(h, [-7, 0, 0]), b: add(h, [7, 0, 0]), r: 1.6, col: '#4a4c52' }; }),
  db1: (J) => [{ t: 'db', c: mid(J), axis: [0, 1, 0], r: 7 }],
  bar: (J) => [{ t: 'bar', c: mid(J), axis: [0, 0, 1], len: 130, plates: [52], r: 15 }],
  cable: (J, from, opt = {}) => {
    const m = mid(J), out = [{ t: 'rod', a: from, b: m, r: 0.6, col: '#8b8e93' }, box(from, [3, 3, 3], { col: '#55585e', bias: 0 })];
    if (opt.rope) out.push({ t: 'rod', a: J.s[1].hand, b: J.s[-1].hand, r: 1.2, col: '#c9b27c' });
    else out.push({ t: 'rod', a: add(J.s[1].hand, [0, 0, 4 * Math.sign(J.s[1].hand[2] - J.s[-1].hand[2])]), b: add(J.s[-1].hand, [0, 0, -4 * Math.sign(J.s[1].hand[2] - J.s[-1].hand[2])]), r: 1.3 });
    return out;
  },
  rodZ: (x, y, half = 60, r = 1.8) => ({ t: 'rod', a: [x, y, -half], b: [x, y, half], r, bias: -60 }),
  stack: (x, top = 215) => box([x, top / 2, 0], [8, top / 2, 18], { col: '#3a3c41' }),
  seat: (x, y, w = 18) => box([x, y - 4, 0], [w, 4, 16]),
};

// ---------- The movements ----------
// p is the phase (0 to 1). loop: goes round (keys end where they start); otherwise the player plays
// it there and back. still: one pose.
const hang = (sh) => [sh[0] + 2, sh[1] - (B.upper + B.fore) + 1, 2];
const DEFS = {
  // Arms
  curl: {
    name: 'Curl', sub: 'Elbows still at the sides', anchor: 'ankle', views: 'side',
    keys: [{ p: 0, ...STAND, at: [0, B.ankleH], upper: -94, fore: -86 }, { p: 1, upper: -84, fore: 68 }],
    props: (J, k, o) => (o.gear === 'cable' ? G.cable(J, [32, 8, 0]) : o.gear === 'bar' ? G.bar(J) : o.gear === 'hammer' ? G.dbn(J) : G.db(J)),
  },
  pushdown: {
    name: 'Pushdown', sub: 'Elbows pinned, push to straight arms', anchor: 'ankle',
    keys: [{ p: 0, ...STAND, at: [0, B.ankleH], trunk: 84, upper: -98, fore: 12, handZ: -12 }, { p: 1, upper: -94, fore: -84 }],
    props: (J, k, o) => [...G.cable(J, [36, 205, 0], { rope: o.rope }), G.stack(46)],
  },
  'overhead-ext': {
    name: 'Overhead extension', sub: 'Upper arms still by the head', anchor: 'ankle',
    keys: [{ p: 0, ...STAND, at: [0, B.ankleH], upper: 96, fore: 236, handZ: -15 }, { p: 1, upper: 94, fore: 92 }],
    props: (J) => G.db1(J),
  },
  'seated-press': {
    name: 'Seated press', sub: 'Press overhead, back on the pad', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 50], trunk: 92, thigh: 2, shin: -88, foot: 0, handAt: [3, 147, 14], elbowPole: [0.1, -1, 0.6] },
      { p: 1, handAt: [1, 205, 4] },
    ],
    props: (J, k, o) => [G.seat(4, 41), box([-14, 98, 0], [4, 34, 15], { ax: [dir(2), dir(92), [0, 0, 1]] }), ...(o.gear === 'machine' ? G.handles(J) : G.db(J))],
  },
  'db-bench': {
    name: 'DB bench press', sub: 'Lower to the chest, press up', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 57], trunk: 180, neck: 180, thighF: -24, shinF: -90, thigh: -24, shin: -90, foot: 0, toeAt: [62, 3.6], handAt: [-49, 72, 12], elbowPole: [0, -1, 1] },
      { p: 1, handAt: [-50, 120, 3] },
    ],
    props: (J) => [box([-20, 22, 0], [48, 22, 15]), ...G.db(J)],
  },
  'incline-db': {
    name: 'DB incline press', sub: 'Press up over the upper chest', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 54], trunk: 135, neck: 120, toeAt: [58, 3.6], foot: 0, handAt: [-34, 106, 12], elbowPole: [0.3, -1, 1] },
      { p: 1, handAt: [-28, 152, 3] },
    ],
    props: (J) => [box([10, 22, 0], [14, 22, 15]), tilted([-29, 65, 0], [40, 4, 15], 135), ...G.db(J)],
  },
  pulldown: {
    name: 'Lat pulldown', sub: 'Pull the bar to the upper chest', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 52], trunk: 98, thigh: 0, shin: -92, foot: 0, handAt: [0, 212, 22], elbowPole: [0, -1, 1] },
      { p: 1, trunk: 104, handAt: [4, 148, 22] },
    ],
    props: (J) => [G.seat(2, 43), box([34, 62, 0], [5, 4, 14], { bias: 0 }), { t: 'rod', a: [J.s[1].hand[0], J.s[1].hand[1], -46], b: [J.s[1].hand[0], J.s[1].hand[1], 46], r: 1.4 }, { t: 'rod', a: mid(J), b: [mid(J)[0], 240, 0], r: 0.6, col: '#8b8e93' }],
  },
  chinup: {
    name: 'Chin-up', sub: 'Pull the chin over the bar', anchor: 'hip',
    keys: [
      { p: 0, at: [-4, 113], trunk: 92, neck: 92, thigh: -98, shin: -112, foot: -60, handAt: [2, 230, 2], elbowPole: [1, -0.6, 0] },
      { p: 1, at: [-8, 158], trunk: 96, thigh: -100, shin: -116 },
    ],
    props: () => [G.rodZ(2, 232)],
  },
  'cable-row': {
    name: 'Seated cable row', sub: 'Chest up, pull to the belly', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 46], trunk: 78, neck: 82, toeAt: [86, 44], foot: 80, kneePole: [0.2, 1, 0], handAt: [74, 84, 2], elbowPole: [-1, -0.3, 0.5] },
      { p: 1, trunk: 96, neck: 96, handAt: [20, 80, 4] },
    ],
    props: (J) => [G.seat(-2, 37, 26), box([91, 34, 0], [2, 16, 16], { ax: [dir(170), dir(80), [0, 0, 1]] }), ...G.cable(J, [130, 80, 0], { rope: false }), G.stack(140, 150)],
  },
  dip: {
    name: 'Dip', sub: 'Lower until the upper arms are level', anchor: 'sh',
    keys: [
      { p: 0, at: [2, 178], trunk: 86, neck: 88, thigh: -100, shin: -150, foot: -110, handAt: [4, 118, 4], elbowPole: [-1, 0, 0] },
      { p: 1, at: [-6, 140], trunk: 76, neck: 80 },
    ],
    props: () => [1, -1].flatMap((k) => [{ t: 'rod', a: [-14, 116, k * 25], b: [45, 116, k * 25], r: 2, bias: -30 }, box([40, 58, k * 25], [2, 58, 2], { col: '#55585e' })]),
  },
  // Legs
  'leg-extension': {
    name: 'Leg extension', sub: 'Straighten the knees, then lower slowly', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 62], trunk: 102, thigh: 0, shin: -98, foot: -8, upper: -86, fore: -40, handZ: 6 },
      { p: 1, shin: -6, foot: 84 },
    ],
    props: (J) => [G.seat(14, 53, 24), box([-24, 98, 0], [4, 30, 16], { ax: [dir(12), dir(102), [0, 0, 1]] }), roller(J, 'ankle', 9, 6)],
  },
  'seated-ham-curl': {
    name: 'Seated hamstring curl', sub: 'Curl the heels under the seat', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 62], trunk: 98, thigh: 0, shin: -8, foot: 82, upper: -84, fore: -30, handZ: 6 },
      { p: 1, shin: -100, foot: -10 },
    ],
    props: (J) => [G.seat(14, 53, 24), box([-16, 98, 0], [4, 30, 16], { ax: [dir(8), dir(98), [0, 0, 1]] }), { t: 'rod', a: add(J.s[1].knee, [-8, 10, 0]), b: add(J.s[-1].knee, [-8, 10, 0]), r: 4, col: '#4a4c52', bias: 0 }, roller(J, 'ankle', -9, 6)],
  },
  'lying-ham-curl': {
    name: 'Lying hamstring curl', sub: 'Hips down, curl the heels up', anchor: 'hip', face: 'down',
    keys: [
      { p: 0, at: [0, 68], trunk: 180, neck: 186, thigh: -4, shin: -2, foot: -86, upper: -96, fore: -60 },
      { p: 1, shin: 118, foot: 30 },
    ],
    props: (J) => [box([-10, 28, 0], [62, 28, 15]), roller(J, 'ankle', -9, 6)],
  },
  'standing-calf': {
    name: 'Standing calf raise', sub: 'Rise onto the toes, lower the heels', anchor: 'toe',
    keys: [{ p: 0, ...STAND, at: [18, 13], foot: 12, upper: -90, fore: -88 }, { p: 1, foot: -38 }],
    props: () => [box([20, 4.5, 0], [10, 4.5, 26])],
  },
  'seated-calf': {
    name: 'Seated calf raise', sub: 'Lift the knees by rising onto the toes', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 52], trunk: 92, foot: 14, toeAt: [58, 13.4], kneePole: [0.3, 1, 0], upper: -70, fore: -20 },
      { p: 1, foot: -32 },
    ],
    props: (J) => [G.seat(2, 43), box([58, 5, 0], [9, 5, 22]), { t: 'rod', a: add(J.s[1].knee, [-4, 9, 0]), b: add(J.s[-1].knee, [-4, 9, 0]), r: 4, col: '#4a4c52', bias: 0 }],
  },
  'leg-press': {
    name: 'Leg press', sub: 'Lower the sled with control, press through the heels', anchor: 'hip',
    keys: [
      { p: 0, at: [0, 46], trunk: 132, neck: 120, foot: 132, toeAt: [44, 104], kneePole: [0.2, 1, 0], upper: -60, fore: -20 },
      { p: 1, toeAt: [80, 140] },
    ],
    props: (J) => {
      const t = J.s[1].toe, hl = J.s[1].heel, c = add(mul(add(t, hl), 0.5), mul(dir(42), 6));
      return [
        box([-6, 33, 0], [26, 4, 18], { ax: [dir(-8), dir(82), [0, 0, 1]] }),
        tilted([-33, 61, 0], [30, 4, 18], 132),
        { t: 'box', c: [c[0], c[1], 0], ax: [dir(132), dir(42), [0, 0, 1]], h: [20, 2, 30], col: '#55585e', bias: 400 },
        ...[1, -1].map((k) => ({ t: 'rod', a: [20, 59, k * 34], b: [104, 135, k * 34], r: 2, col: '#55585e', bias: -300 })),
      ];
    },
  },
  lunge: {
    name: 'Lunge', sub: 'Drop the back knee toward the floor', anchor: 'hip',
    keys: [
      { p: 0, at: [6, 90], trunk: 90, toeAt: [58, 3.6], foot: 0, toeAtF: [-48, 3.6], footF: -52, footZ: 4, upper: -90, fore: -88 },
      { p: 1, at: [4, 52] },
    ],
    props: (J, k, o) => (o.gear === 'db' ? G.dbn(J) : []),
  },
  // Core
  plank: {
    name: 'Plank', sub: 'Body straight from head to heels', anchor: 'elbow', face: 'down', still: true,
    keys: [{ p: 0, at: [0, 5], trunk: 8, neck: 12, thigh: 188, shin: 188, foot: -32, upper: -90, fore: -2, handZ: -8 }],
  },
  crunch: {
    name: 'Crunch', sub: 'Curl the shoulders up, lower back stays down', anchor: 'hip', face: 'up',
    keys: [
      { p: 0, at: [0, 11], trunk: 178, neck: 180, toeAt: [58, 3.6], foot: 0, kneePole: [0, 1, 0], handRel: [14, 9, -7], elbowPole: [-0.4, 0.3, 1] },
      { p: 1, trunk: 148, neck: 140 },
    ],
  },
  'cable-crunch': {
    name: 'Cable crunch', sub: 'Curl the ribs toward the hips', anchor: 'knee',
    keys: [
      { p: 0, at: [0, 6], trunk: 78, neck: 70, thigh: -88, shin: 180, foot: 182, handRel: [20, 9, 3], elbowPole: [-0.6, 1, 0.4] },
      { p: 1, trunk: 26, neck: 0 },
    ],
    props: (J) => [...G.cable(J, [52, 205, 0], { rope: true }), G.stack(62)],
  },
  'hanging-raise': {
    name: 'Hanging leg raise', sub: 'Lift the legs without swinging', anchor: 'sh',
    keys: [
      { p: 0, at: [0, 172], trunk: 92, neck: 92, thigh: -90, shin: -92, foot: -70, handAt: [2, 234, 4], elbowPole: [1, 0, 0] },
      { p: 1, thigh: 4, shin: 0, foot: 70, trunk: 98 },
    ],
    props: () => [G.rodZ(2, 236)],
  },
  // Plyometrics and conditioning: loops
  'squat-jump': {
    name: 'Squat jump', sub: 'Squat, jump, land soft', anchor: 'hip', loop: true,
    keys: [
      { p: 0, at: [0, 93], trunk: 90, neck: 90, toeAt: [21, 3.6], foot: 0, upper: -90, fore: -90 },
      { p: 0.25, at: [-8, 58], trunk: 50, neck: 70, upper: -140, fore: -130 },
      { p: 0.375, at: [0, 104], trunk: 84, neck: 88, toeAt: [21, 3.6], foot: -40, upper: 40, fore: 50 },
      { p: 0.475, at: [2, 119], trunk: 92, neck: 92, toeAt: [22, 16], foot: -40, upper: 80, fore: 88 },
      { p: 0.575, at: [0, 104], trunk: 86, neck: 88, toeAt: [21, 10], foot: -24, upper: 30, fore: 40 },
      { p: 0.65, at: [-4, 76], trunk: 66, neck: 80, toeAt: [21, 3.6], foot: 0, upper: 0, fore: 10 },
      { p: 1, at: [0, 93], trunk: 90, neck: 90, upper: -90, fore: -90 },
    ],
  },
  'tuck-jump': {
    name: 'Tuck jump', sub: 'Jump and drive the knees up', anchor: 'hip', loop: true,
    keys: [
      { p: 0, at: [0, 93], trunk: 90, neck: 90, toeAt: [21, 3.6], foot: 0, upper: -90, fore: -90 },
      { p: 0.2, at: [-6, 66], trunk: 64, neck: 76, upper: -130, fore: -120 },
      { p: 0.325, at: [0, 104], trunk: 86, neck: 88, toeAt: [21, 3.6], foot: -40, upper: 40, fore: 60 },
      { p: 0.425, at: [0, 120], trunk: 92, neck: 92, toeAt: [21, 18], foot: -40, upper: 20, fore: 50 },
      { p: 0.5, at: [0, 128], trunk: 88, neck: 90, toeAt: [14, 75], foot: -30, upper: -20, fore: 40 },
      { p: 0.6, at: [0, 116], trunk: 90, neck: 90, toeAt: [21, 16], foot: -40, upper: -60, fore: -40 },
      { p: 0.7, at: [-2, 100], trunk: 84, neck: 88, toeAt: [21, 9], foot: -20, upper: -30, fore: -20 },
      { p: 0.8, at: [-4, 76], trunk: 66, neck: 80, toeAt: [21, 3.6], foot: 0, upper: -10, fore: 0 },
      { p: 1, at: [0, 93], trunk: 90, neck: 90, upper: -90, fore: -90 },
    ],
  },
  'box-jump': {
    name: 'Box jump', sub: 'Jump onto the box, land soft, step down', anchor: 'hip', loop: true,
    keys: [
      { p: 0, at: [0, 93], trunk: 90, neck: 90, toeAt: [21, 3.6], foot: 0, upper: -90, fore: -90 },
      { p: 0.15, at: [-8, 62], trunk: 54, neck: 72, upper: -150, fore: -140 },
      { p: 0.25, at: [2, 100], trunk: 80, neck: 86, toeAt: [21, 3.6], foot: -40, upper: 50, fore: 60 },
      { p: 0.29, at: [7, 107], trunk: 82, neck: 87, toeAt: [21.5, 10], foot: -38, upper: 60, fore: 70 },
      { p: 0.325, at: [14, 114], trunk: 84, neck: 88, toeAt: [30, 20], foot: -36, upper: 70, fore: 80 },
      { p: 0.45, at: [36, 124], trunk: 74, neck: 84, toeAt: [58, 68], foot: -10, upper: 30, fore: 44 },
      { p: 0.55, at: [52, 104], trunk: 56, neck: 76, toeAt: [74, 53.6], foot: 0, upper: 0, fore: 10 },
      { p: 0.7, at: [54, 144], trunk: 90, neck: 90, upper: -90, fore: -90 },
      { p: 0.8, at: [34, 132], trunk: 88, toeAt: [50, 62], foot: 0 },
      { p: 0.9, at: [2, 90], trunk: 86, toeAt: [21, 3.6], foot: 0 },
      { p: 1, at: [0, 93], trunk: 90 },
    ],
    props: () => [box([62, 25, 0], [22, 25, 30], { col: '#55585e' })],
  },
  'broad-jump': {
    name: 'Broad jump', sub: 'Swing, jump forward, land in a squat', anchor: 'hip', loop: true,
    keys: [
      { p: 0, at: [-60, 93], trunk: 90, neck: 90, toeAt: [-39, 3.6], foot: 0, upper: -90, fore: -90 },
      { p: 0.18, at: [-70, 62], trunk: 46, neck: 70, upper: -150, fore: -140 },
      { p: 0.28, at: [-52, 98], trunk: 62, neck: 78, toeAt: [-39, 3.6], foot: -40, upper: 60, fore: 70 },
      { p: 0.32, at: [-44, 104], trunk: 64, neck: 79, toeAt: [-38, 10], foot: -40 },
      { p: 0.4, at: [-20, 112], trunk: 68, neck: 82, toeAt: [-8, 22], foot: -36 },
      { p: 0.52, at: [10, 116], trunk: 70, neck: 84, toeAt: [38, 49], foot: -10, upper: 50, fore: 60 },
      { p: 0.6, at: [34, 86], trunk: 58, neck: 78, toeAt: [80, 12], foot: -6, upper: 30, fore: 36 },
      { p: 0.675, at: [42, 66], trunk: 48, neck: 72, toeAt: [81, 3.6], foot: 0, upper: 10, fore: 16 },
      { p: 0.825, at: [60, 93], trunk: 90, neck: 90, upper: -90, fore: -90 },
      { p: 1, at: [60, 93] },
    ],
  },
  burpee: {
    name: 'Burpee', sub: 'Squat, kick back to a plank, jump up', anchor: 'hip', loop: true,
    keys: [
      { p: 0, at: [0, 93], trunk: 90, neck: 90, toeAt: [21, 3.6], foot: 0, handAt: [2, 83, 2], elbowPole: [-1, 0, 0.3], kneePole: [1, 0, 0] },
      { p: 0.15, at: [-10, 42], trunk: 30, neck: 56, handAt: [44, 4.4, 2] },
      { p: 0.2, toeAt: [21, 12], foot: -10 },
      { p: 0.275, at: [-9, 48], trunk: 24, neck: 30, toeAt: [-76, 12], foot: -40 },
      { p: 0.325, at: [-8, 50], trunk: 19, neck: 22, toeAt: [-78, 3.6], foot: -50 },
      { p: 0.475, toeAt: [-78, 3.6] },
      { p: 0.525, toeAt: [-76, 12], foot: -40 },
      { p: 0.6, at: [-9, 46], trunk: 26, neck: 40, toeAt: [19, 12], foot: -10 },
      { p: 0.65, at: [-10, 42], trunk: 30, neck: 56, toeAt: [21, 3.6], foot: 0, handAt: [44, 4.4, 2] },
      { p: 0.75, at: [0, 100], trunk: 88, neck: 90, foot: -40, handAt: [10, 160, 2] },
      { p: 0.8, at: [0, 116], trunk: 94, neck: 92, toeAt: [21, 20], foot: -40, handAt: [2, 226, 2] },
      { p: 0.9, at: [0, 88], trunk: 86, neck: 88, toeAt: [21, 3.6], foot: 0, handAt: [6, 84, 2] },
      { p: 1, at: [0, 93], trunk: 90, neck: 90, handAt: [2, 83, 2] },
    ],
  },
  inchworm: {
    name: 'Inchworm', sub: 'Walk the hands out to a plank and back', anchor: 'hip', loop: true,
    keys: [
      { p: 0, at: [0, 93], trunk: 90, neck: 90, toeAt: [21, 3.6], foot: 0, handAt: [2, 83, 2], elbowPole: [-1, 0, 0.3], kneePole: [1, 0, 0] },
      { p: 0.15, at: [0, 93.5], trunk: -42, neck: -60, handAt: [66, 4.4, 2] },
      { p: 0.175, at: [5.7, 93.3], trunk: -41.4, neck: -60, handAt: [68, 12, 2] },
      { p: 0.3, at: [34.3, 92.8], trunk: -37, neck: -60, foot: -17, handAt: [83, 12, 2] },
      { p: 0.325, at: [40, 91], trunk: -36, neck: -60, foot: -20, handAt: [86, 4.4, 2] },
      { p: 0.35, handAt: [86, 4.4, 2] },
      { p: 0.375, at: [54.9, 86], trunk: -20.3, neck: -36.6, foot: -28.6, handAt: [89, 12, 2] },
      { p: 0.475, at: [84.6, 61.6], trunk: 11.1, neck: 10.3, foot: -45.7, handAt: [137, 12, 2] },
      { p: 0.5, at: [92, 50], trunk: 19, neck: 22, foot: -50, handAt: [140, 4.4, 2] },
      { p: 0.525, at: [84.6, 61.6], trunk: 11.1, neck: 10.3, foot: -45.7, handAt: [137, 12, 2] },
      { p: 0.625, at: [54.9, 86], trunk: -20.3, neck: -36.6, foot: -28.6, handAt: [89, 12, 2] },
      { p: 0.65, at: [40, 91], trunk: -36, neck: -60, foot: -20, handAt: [86, 4.4, 2] },
      { p: 0.675, handAt: [86, 4.4, 2] },
      { p: 0.7, at: [34.3, 92.8], trunk: -37, neck: -60, foot: -17, handAt: [83, 12, 2] },
      { p: 0.825, at: [5.7, 93.3], trunk: -41.4, neck: -60, foot: -2, handAt: [68, 12, 2] },
      { p: 0.85, at: [0, 93.5], trunk: -42, neck: -60, foot: 0, handAt: [66, 4.4, 2] },
      { p: 1, at: [0, 93], trunk: 90, neck: 90, handAt: [2, 83, 2] },
    ],
  },
};
// Variants built from the movements above.
{
  // One leg presses; the other rests folded, clear of the sled.
  const lp = DEFS['leg-press'];
  DEFS['leg-press-1'] = { ...lp, name: 'Single-leg press', sub: 'One foot on the platform, press through the heel', keys: lp.keys.map((k, i) => (i ? k : { ...k, toeAtF: null, thighF: 64, shinF: -50, footF: 10 })) };
  // Walk out, one push-up at the plank, walk back.
  const iw = DEFS.inchworm.keys, out = iw.filter((k) => k.p <= 0.5), back = iw.filter((k) => k.p > 0.5), top = iw.find((k) => k.p === 0.5);
  DEFS.walkout = {
    ...DEFS.inchworm, name: 'Walkout push-up', sub: 'Walk out to a plank, push up, walk back',
    keys: [
      ...out.map((k) => ({ ...k, p: k.p * 0.84 })),
      { p: 0.5, at: [97, 27], trunk: 3.4, neck: 6, handAt: [140, 4.4, 2] },
      { ...top, p: 0.58 },
      ...back.map((k) => ({ ...k, p: 0.58 + (k.p - 0.5) * 0.84 })),
    ],
  };
}

// Exercises drawn with these: [movement, options].
export const SIDE_FOR = {
  'db-curl': ['curl', { gear: 'db' }], 'bb-curl': ['curl', { gear: 'bar' }], 'hammer-curl': ['curl', { gear: 'hammer' }], 'cable-curl': ['curl', { gear: 'cable' }],
  'cable-pushdown': ['pushdown'], 'rope-pushdown': ['pushdown', { rope: true }], 'db-overhead-ext': ['overhead-ext'],
  'db-shoulder-press': ['seated-press'], 'machine-shoulder-press': ['seated-press', { gear: 'machine' }],
  'db-bench': ['db-bench'], 'db-incline-bench': ['incline-db'], 'lat-pulldown': ['pulldown'], chinup: ['chinup'], 'cable-row': ['cable-row'], dip: ['dip'],
  'leg-extension': ['leg-extension'], 'seated-ham-curl': ['seated-ham-curl'], 'lying-ham-curl': ['lying-ham-curl'],
  'standing-calf': ['standing-calf'], 'seated-calf': ['seated-calf'], 'leg-press': ['leg-press'], 'single-leg-press': ['leg-press-1'], 'walking-lunge': ['lunge', { gear: 'db' }],
  plank: ['plank'], crunch: ['crunch'], 'cable-crunch': ['cable-crunch'], 'hanging-leg-raise': ['hanging-raise'],
  'squat-jump': ['squat-jump'], 'tuck-jump': ['tuck-jump'], 'box-jump': ['box-jump'], 'broad-jump': ['broad-jump'], burpee: ['burpee'],
  inchworm: ['inchworm'], 'walkout-pushup': ['walkout'],
};
export const SIDE_IDS = Object.keys(DEFS);
export const hasSide = (id) => !!SIDE_FOR[id];

const VIEWS = [['Side', 0, 8], ['Angle', 40, 14]];
const made = {};
export function getSide(id) {
  if (made[id]) return made[id];
  const [mid, opt = {}] = SIDE_FOR[id] || (DEFS[id] ? [id] : []);
  if (!mid) return null;
  const def = DEFS[mid], at = sampler(def), u0 = Math.cos(def.keys[0].trunk * RAD);
  const zs = (def.face === 'down' && u0 < 0) || (def.face === 'up' && u0 > 0) ? -1 : 1;
  const pose = (p) => { const k = at(p), J = solve(def, k, zs); J.mk = (Q) => (def.props ? def.props(Q, k, opt) : []); J.props = J.mk(J); return J; };
  const frames = def.still ? [pose(0)] : Array.from({ length: N + 1 }, (_, i) => pose(i / N));
  clearFrames(frames);
  const pts = [];
  for (const J of frames) { pts.push(J.head, J.hipC, J.shC); for (const s of [1, -1]) { const L = J.s[s]; pts.push(L.toe, L.heel, L.knee, L.hand, L.elbow); } }
  // The gear in the side plane too (bars, seats, the stack), so none of it is cut off.
  const flat = (q) => [q[0], q[1], 0];
  for (const P of frames[0].props.concat(frames[Math.floor(frames.length / 2)].props)) {
    if (P.t === 'rod') pts.push(flat(P.a), flat(P.b));
    else if (P.t === 'box') for (const sx of [-1, 1]) for (const sy of [-1, 1]) pts.push(flat(add(add(P.c, mul(P.ax[0], sx * P.h[0])), mul(P.ax[1], sy * P.h[1]))));
    else if (P.c) pts.push(flat(P.c));
  }
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i])));
  const center = mul(add(lo, hi), 0.5), R = Math.max(...pts.map((q) => Math.hypot(q[0] - center[0], q[1] - center[1], q[2] - center[2]))) + 10;
  const floor = [Math.min(lo[0], -40) - 15, Math.max(hi[0], 40) + 15, -55, 55];
  return (made[id] = {
    id, move: mid, side: true, name: def.name, sub: def.sub, views: VIEWS, loop: !!def.loop, still: !!def.still, work: [],
    frames: () => frames, at: (p) => frames[def.still ? 0 : Math.round(Math.max(0, Math.min(1, p)) * N)],
    fit: () => ({ center, R }),
    guides: () => ({ floor, path: frames.map((J) => J.s[1].hand) }),
    checks: () => [],
  });
}
