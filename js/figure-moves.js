// Simple exercise figures: the same body as the key lifts, posed from two keyframes per movement
// (joint angles or hand and foot targets) instead of solved from form rules, and not checked.
// One movement covers a family of exercises; MOVE_FOR maps exercise ids to a movement and its gear.
import { RAD, B, add, sub, mul, norm, mix, tilt, rot, ik, flatFoot, footDir, girdles, gripAxis, clearFrames } from './figure.js';

const N = 40;
const STAND = B.shin + B.thigh - 0.15;
const PY = B.ankleH + Math.sqrt(STAND ** 2 - (14 - B.hipHalf) ** 2); // hip height standing
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const box = (c, h, bias, ax = I3) => ({ t: 'box', c, ax, h, bias });
function lerp(a, b, t) {
  if (typeof a === 'number') return a + (b - a) * t;
  if (Array.isArray(a)) return a.map((x, i) => lerp(x, b[i], t));
  if (a && typeof a === 'object') { const o = {}; for (const k of Object.keys(a)) o[k] = k in b ? lerp(a[k], b[k], t) : a[k]; return o; }
  return a;
}
const mirror = (v, s) => [v[0], v[1], v[2] * s];

// Frame parameters at p: base merged with a and b, numbers and arrays interpolated. A movement with
// f (p => parameters) is posed by that instead, for motions two keyframes can't make (cycles).
// keys: three or more keyframes in turn (looping back to the first when loop is set).
function params(m, p, alt) {
  const out = { ...m.base };
  // mid: an optional halfway key (a press keeps the forearms upright by holding the hands wide).
  for (const k of Object.keys(m.a || {})) out[k] = m.mid && k in m.mid ? (p < 0.5 ? lerp(m.a[k], m.mid[k], 2 * p) : lerp(m.mid[k], m.b[k], 2 * p - 1)) : lerp(m.a[k], m.b[k], p);
  // One arm at a time: the right arm does a rep in the first half of the loop, the left in the second.
  if (alt && m.a?.arms) {
    const arm = (k, sd) => m[k].arms[sd] || m[k].arms, s = (q) => (q > 0 && q < 1 ? (1 - Math.cos(2 * Math.PI * q)) / 2 : 0);
    out.arms = { 1: lerp(arm('a', 1), arm('b', 1), s(2 * p)), [-1]: lerp(arm('a', -1), arm('b', -1), s(2 * p - 1)) };
  }
  if (m.keys) {
    const n = m.keys.length, segs = m.loop ? n : n - 1, x = Math.min(segs - 1e-9, p * segs), i = Math.floor(x), t = (1 - Math.cos(Math.PI * (x - i))) / 2;
    const a = { ...out, ...m.keys[i] }, b = { ...out, ...m.keys[(i + 1) % n] };
    for (const k of Object.keys(a)) out[k] = k in b ? lerp(a[k], b[k], t) : a[k];
    blendLimbs(out, a, b, t);
  }
  if (m.f) Object.assign(out, m.f(p, out));
  return out;
}
// Two keys that pose a limb differently (a planted foot and leg angles, a hand target and arm
// angles, hip and shoulder roots) can't be blended number by number: that holds one pose and then
// snaps. Those limbs blend in the world instead, from both keys' bodies: the hand or foot moves in a
// line and the elbow or knee keeps its side.
const shape = (v) => (v ? Object.keys(v).sort().join() : '');
function blendLimbs(out, a, b, t) {
  if (a.spin || b.spin || a.ground != null || b.ground != null) return;
  let Ja, Jb;
  const bodies = () => { if (!Ja) { Ja = body(a); Jb = body(b); } };
  const bend = (J, sd, mid, end, top) => norm(sub(J.s[sd][mid], mix(J.s[sd][top], J.s[sd][end], 0.5)));
  if (('root' in a) !== ('root' in b)) { bodies(); out.root = lerp(Ja.hipC, Jb.hipC, t); delete out.sh; }
  for (const [part, end, mid, top, toe] of [['legs', 'ankle', 'knee', 'hip', 1], ['arms', 'hand', 'elbow', 'sh', 0]]) {
    const res = {};
    for (const sd of [1, -1]) {
      const la = a[part] && (a[part][sd] || a[part]), lb = b[part] && (b[part][sd] || b[part]);
      if (shape(la) === shape(lb)) { res[sd] = la && lerp(la, lb, t); continue; }
      bodies();
      const w = (key) => mirror(lerp(Ja.s[sd][key], Jb.s[sd][key], t), sd), pole = mirror(lerp(bend(Ja, sd, mid, end, top), bend(Jb, sd, mid, end, top), t), sd);
      res[sd] = toe ? { ankle: w('ankle'), toe: w('toe'), pole } : { handW: w('hand'), poleW: pole };
    }
    // Per side even when the shapes match: one key may pose both sides alike and the next each side.
    if (a[part] || b[part]) out[part] = { 1: res[1] || {}, [-1]: res[-1] || {} };
  }
}
// Done one arm at a time (as bank.js ALTERNATING): the figure alternates too.
const ALT = new Set(['db-curl', 'incline-db-curl', 'hammer-curl', 'cross-body-hammer-curl', 'incline-hammer-curl', 'zottman-curl']);
const wave = (p, k = 1) => Math.sin(2 * Math.PI * p * k);

// Body from parameters.
//   t: trunk angle from upright (+ forward, 90 face down, -90 face up). root: hip centre, or sh: shoulder centre.
//   legs: { ankle: world (right side, mirrored), pole, out } planted, or { thigh, shin, foot } angles from
//     straight down toward +x (world), each [flex, out].
//   arms: { upper, fore } angles in the trunk's frame (0 down the body, 90 forward, 180 overhead) as
//     [flex, out]; or { hand: [forward, up, out] from the shoulder in the trunk's frame, pole }; or
//     { handW: world point (right side, mirrored), pole }.
//   bend: trunk leans sideways (deg, toward the right side). twist: shoulders turn about the trunk
//     (deg, right shoulder forward), and the arms turn with them. shrug: shoulders raised (cm).
//   spin: { axis, deg, about } turns the whole figure afterwards (lying on a side, side plank).
function body(k) {
  const t = k.t * RAD, fw0 = [Math.cos(t), -Math.sin(t), 0];
  const u = k.bend ? rot(tilt(k.t), fw0, -k.bend) : tilt(k.t), side0 = norm(sub([0, 0, 1], mul(u, u[2])));
  const sideT = k.twist ? rot(side0, u, -k.twist) : side0, fw = k.twist ? rot(fw0, u, -k.twist) : fw0;
  const hipC = k.root ? [k.root[0], k.root[1], k.root[2] || 0] : sub([k.sh[0], k.sh[1], k.sh[2] || 0], mul(u, B.torso));
  // A shrug lifts the shoulder joints only: the trunk, neck and head stay put.
  const shC = add(hipC, mul(u, B.torso)), gh = girdles(hipC, shC), gs = girdles(hipC, shC, sideT), s = {}, up = mul(u, k.shrug || 0);
  const g = { 1: { hip: gh[1].hip, sh: add(gs[1].sh, up) }, [-1]: { hip: gh[-1].hip, sh: add(gs[-1].sh, up) } };
  const inBody = (v, side) => add(add(mul(fw, v[0]), mul(u, v[1])), mul(sideT, v[2] * side));
  const dirBody = (f, a, side) => norm(add(mul(add(mul(u, -Math.cos(f * RAD)), mul(fw, Math.sin(f * RAD))), Math.cos(a * RAD)), mul(sideT, side * Math.sin(a * RAD))));
  const dirW = (f, a, side) => norm([Math.sin(f * RAD) * Math.cos(a * RAD), -Math.cos(f * RAD) * Math.cos(a * RAD), side * Math.sin(a * RAD)]);
  for (const side of [1, -1]) {
    const L = (k.legs && (k.legs[side] || k.legs)) || {}, A = (k.arms && (k.arms[side] || k.arms)) || {};
    const hip = g[side].hip, sh = g[side].sh, r = { hip, sh };
    if (L.ankle) {
      r.ankle = mirror(L.ankle, side);
      r.knee = ik(r.ankle, hip, B.shin, B.thigh, mirror(L.pole || [1, 0, 0.25], side));
      // Out of reach: the thigh keeps its length and the foot stops at full reach (the shin follows).
      const kh = sub(r.knee, hip); r.knee = add(hip, mul(norm(kh), B.thigh));
      const reachA = add(r.knee, mul(norm(sub(r.ankle, r.knee)), B.shin)), dA = sub(reachA, r.ankle);
      r.ankle = reachA;
      if (L.toe) { r.toe = add(mirror(L.toe, side), dA); r.heel = add(r.ankle, add(mul(norm(sub(r.ankle, r.toe)), B.footBack), [0, -2, 0])); }
      else { const f = flatFoot(r.ankle, L.footDir ? norm(mirror(L.footDir, side)) : footDir(side, L.out ?? 8)); r.heel = f.heel; r.toe = f.toe; }
    } else {
      const th = L.thigh || [0, 3], sn = L.shin || th, ft = L.foot || [sn[0] + 90, 0];
      r.knee = add(hip, mul(dirW(th[0], th[1], side), B.thigh));
      r.ankle = add(r.knee, mul(dirW(sn[0], sn[1], side), B.shin));
      const fd = dirW(ft[0], ft[1], side);
      r.toe = add(r.ankle, mul(fd, B.footFwd)); r.heel = add(r.ankle, mul(fd, -B.footBack));
    }
    if (A.upper) {
      r.elbow = add(sh, mul(dirBody(A.upper[0], A.upper[1], side), B.upper));
      r.hand = add(r.elbow, mul(dirBody(A.fore[0], A.fore[1], side), B.fore));
    } else {
      r.hand = A.handW ? mirror(A.handW, side) : add(sh, inBody(A.hand || [0, -60, 3], side));
      r.elbow = ik(sh, r.hand, B.upper, B.fore, A.poleW ? mirror(A.poleW, side) : inBody(A.pole || [0, -1, 1], side));
      // Out of reach: the arm straightens toward the target and the hand stops at full reach.
      r.hand = add(r.elbow, mul(norm(sub(r.hand, r.elbow)), B.fore));
    }
    s[side] = r;
  }
  const head = add(shC, mul(norm(add(u, mul(fw, k.look ?? 0.15))), B.neck));
  const J = { hipC, shC, head, s, u, fw, k };
  if (k.spin) {
    const { axis, deg, about = hipC } = k.spin, tf = (p) => add(about, rot(sub(p, about), axis, deg));
    for (const key of ['hipC', 'shC', 'head']) J[key] = tf(J[key]);
    for (const side of [1, -1]) for (const key of Object.keys(s[side])) s[side][key] = tf(s[side][key]);
    J.u = rot(u, axis, deg); J.fw = rot(fw, axis, deg);
  }
  // ground: move the whole figure so its lowest hand, foot or knee sits this high off the floor.
  if (k.ground != null) {
    let lo = Infinity;
    for (const side of [1, -1]) for (const key of ['toe', 'heel', 'knee', 'hand', 'elbow']) lo = Math.min(lo, J.s[side][key][1] - (key === 'knee' ? B.r.knee : key === 'elbow' ? B.r.upper : 3));
    lo = Math.min(lo, J.hipC[1] - B.r.pelvis, J.shC[1] - B.r.trunk);
    const dy = k.ground - lo, mv = (q) => [q[0], q[1] + dy, q[2]];
    for (const key of ['hipC', 'shC', 'head']) J[key] = mv(J[key]);
    for (const side of [1, -1]) for (const key of Object.keys(s[side])) s[side][key] = mv(s[side][key]);
  }
  return J;
}

// ---------- Gear ----------
const SHORT_BAR = { len: 125, plates: [44, 49], r: 13 };
const HANDLE = { len: 60, plates: [], r: 1 };
function gear(J, G) {
  const out = [], hR = J.s[1].hand, hL = J.s[-1].hand, mid = mix(hR, hL, 0.5);
  for (const item of G || []) {
    const [kind, opt = {}] = Array.isArray(item) ? item : [item];
    if (kind === 'db') {
      for (const side of opt.one ? [1] : [1, -1]) {
        out.push({ t: 'db', c: J.s[side].hand, axis: gripAxis(J, side, opt.neutral) });
      }
    } else if (kind === 'db1') {
      out.push({ t: 'db', c: mid, axis: opt.axis || [0, 1, 0], r: 8 });
    } else if (kind === 'bar') {
      const b = opt.kind === 'olympic' ? {} : opt.kind === 'handle' ? HANDLE : SHORT_BAR;
      out.push({ t: 'bar', c: mid, len: b.len, plates: b.plates, r: b.r });
    } else if (kind === 'cable') {
      // One cable to the middle of a bar or rope, one per hand, or (both) one per hand from mirrored anchors.
      const pairs = opt.both ? [[hR, opt.anchor], [hL, mirror(opt.anchor, -1)]] : opt.one ? [[hR, opt.anchor]] : opt.rope || opt.bar ? [[mid, opt.anchor]] : [[hR, opt.anchor], [hL, opt.anchor]];
      for (const [e, a] of pairs) {
        out.push({ t: 'rod', a: e, b: a, r: 0.6, col: '#8b8e93' });
        out.push({ t: 'box', c: a, ax: I3, h: [3, 3, 3], col: '#55585e', bias: 0 });
      }
      if (opt.rope) out.push({ t: 'rod', a: hR, b: hL, r: 1.2, col: '#c9b27c' });
      else if (opt.bar) out.push({ t: 'rod', a: add(mid, [0, 0, -opt.bar]), b: add(mid, [0, 0, opt.bar]), r: 1.4 });
    } else if (kind === 'box') out.push({ ...box(opt.c, opt.h, opt.bias ?? -400, opt.ax), col: opt.col });
    else if (kind === 'rod') out.push({ t: 'rod', a: opt.a, b: opt.b, r: opt.r || 1.6, col: opt.col, bias: opt.bias });
    else if (kind === 'sled') {
      // Foot plate under both soles, square to the press.
      const d = norm(opt.dir), c = add(mix(J.s[1].toe, J.s[-1].toe, 0.5), mul(d, 3)), q = norm([-d[1], d[0], 0]);
      out.push(box(c, [2, 24, 32], 0, [d, q, [0, 0, 1]]));
    } else if (kind === 'ball' || kind === 'roller') {
      // At a fixed point, or following a joint (both sides' midpoint) plus an offset.
      const at = opt.at === 'hands' ? mid : opt.at ? mix(J.s[1][opt.at], J.s[-1][opt.at], 0.5) : null;
      const c = at ? add([at[0], at[1], 0], opt.d || [0, 0, 0]) : opt.c;
      if (kind === 'ball') out.push({ t: 'ball', c, r: opt.r || 33, col: opt.col || '#4a4c52', bias: opt.bias ?? -300 });
      else out.push({ t: 'rod', a: add(c, [0, 0, -24]), b: add(c, [0, 0, 24]), r: opt.r || 7, col: '#6e7178', bias: opt.bias ?? -300 });
    } else if (kind === 'trap') {
      // Trap bar: a frame around the lifter with the handles at the sides and the plates outside.
      const y = mid[1], x = mid[0], rod = (a, b, r = 1.5) => out.push({ t: 'rod', a, b, r });
      for (const k of [1, -1]) { rod([x - 12, y, k * 28], [x + 12, y, k * 28]); rod([x - 30, y, k * 34], [x + 30, y, k * 34]); rod([x, y, k * 34], [x, y, k * 80]); }
      rod([x - 30, y, -34], [x - 30, y, 34]); rod([x + 30, y, -34], [x + 30, y, 34]);
      out.push({ t: 'bar', c: [x, y, 0], len: 0, plates: [62, 68], r: 22.5 });
    } else if (kind === 'cuff') {
      // An ankle cuff on a low cable: the right ankle to the anchor.
      out.push({ t: 'rod', a: J.s[1].ankle, b: opt.anchor, r: 0.6, col: '#8b8e93' });
      out.push({ t: 'box', c: opt.anchor, ax: I3, h: [3, 3, 3], col: '#55585e', bias: 0 });
    } else if (kind === 'band') out.push({ t: 'rod', a: opt.from === 'hands' ? hR : opt.a, b: opt.from === 'hands' ? hL : opt.b, r: 0.8, col: '#c9b27c', bias: 0 });
    else if (kind === 'pad') out.push({ t: 'rod', a: add(J.s[1][opt.at], [0, opt.dy || 0, 8]), b: add(J.s[-1][opt.at], [0, opt.dy || 0, -8]), r: opt.r || 4, col: '#4a4c52' });
  }
  return out;
}

// ---------- Movements ----------
const standLegs = { ankle: [0, B.ankleH, 14], pole: [1, 0, 0.2] };
const STANDING = { root: [0, PY], t: 2, legs: standLegs };
const seated = (seatY = 47, feetX = 40) => ({ root: [0, seatY + 10], t: 0, legs: { ankle: [feetX, B.ankleH, 20], pole: [0.3, 1, 0.3] } });
const benchFlat = [box([-35, 40.5, 0], [55, 2.5, 14]), box([-35, 19, 0], [30, 19, 8])].map((b) => ['box', { c: b.c, h: b.h }]);
const SUPINE = { root: [0, 53], t: -90, look: 0, legs: { ankle: [42, B.ankleH, 28], pole: [0.2, 1, 0.3], out: 20 } };
const inclineBench = (deg) => {
  const tt = -(90 - deg), u = tilt(tt), n = [Math.cos(tt * RAD), -Math.sin(tt * RAD), 0], hip = [0, 55, 0];
  return [
    ['box', { c: add(sub(hip, mul(n, 12.5)), mul(u, 40)), h: [40, 2.5, 14], ax: [u, n, [0, 0, 1]] }],
    ['box', { c: [14, 42.5, 0], h: [20, 2.5, 14] }], ['box', { c: [4, 20, 0], h: [8, 20, 8] }],
  ];
};
const seat = (y = 47, back = true) => [['box', { c: [2, y - 2.5, 0], h: [20, 2.5, 18] }], ['box', { c: [2, (y - 5) / 2, 0], h: [8, (y - 5) / 2, 8] }], ...(back ? [['box', { c: [-16, y + 32, 0], h: [2.5, 32, 16], bias: -500 }]] : [])];

const MOVES = {
  curl: { name: 'Curl', sub: 'Upper arms still', work: ['fore'], phases: ['Up', 'Down'],
    base: STANDING, a: { arms: { upper: [4, 8], fore: [8, 8] } }, b: { arms: { upper: [8, 8], fore: [148, 8] } } },
  'preacher-curl': { name: 'Preacher curl', sub: 'Arms on the pad', work: ['fore'], phases: ['Up', 'Down'],
    base: { ...seated(52), t: 8, gear: [['box', { c: [32, 88, 0], h: [16, 2, 20], ax: [[Math.cos(45 * RAD), -Math.sin(45 * RAD), 0], [Math.sin(45 * RAD), Math.cos(45 * RAD), 0], [0, 0, 1]] }], ['box', { c: [36, 40, 0], h: [6, 40, 6] }], ...seat(52, false)] },
    a: { arms: { upper: [50, 10], fore: [62, 10] } }, b: { arms: { upper: [50, 10], fore: [160, 10] } } },
  pushdown: { name: 'Pushdown', sub: 'Elbows at the sides', work: ['fore'], phases: ['Down', 'Up'],
    base: { ...STANDING, t: 10 }, a: { arms: { upper: [10, 6], fore: [122, 6] } }, b: { arms: { upper: [10, 6], fore: [8, 6] } } },
  'overhead-ext': { name: 'Overhead extension', sub: 'Elbows up, lower behind the head', work: ['fore'], phases: ['Down', 'Up'],
    base: { ...STANDING, t: 0 }, a: { arms: { upper: [172, 8], fore: [178, 4] } }, b: { arms: { upper: [165, 8], fore: [318, 4] } } },
  skullcrusher: { name: 'Lying extension', sub: 'Upper arms still', work: ['fore'], phases: ['Down', 'Up'],
    base: { ...SUPINE, gear: benchFlat }, a: { arms: { upper: [100, 8], fore: [95, 6] } }, b: { arms: { upper: [110, 8], fore: [226, 6] } } },
  kickback: { name: 'Kickback', sub: 'Upper arm along the body', work: ['fore'], phases: ['Back', 'In'],
    base: { root: [-18, 82], t: 62, look: 0.6, legs: { ankle: [0, B.ankleH, 14], pole: [1, 0, 0.2] } },
    a: { arms: { upper: [-8, 6], fore: [95, 6] } }, b: { arms: { upper: [-8, 6], fore: [-4, 6] } } },
  'lateral-raise': { name: 'Lateral raise', sub: 'Lift out to the side', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: STANDING, a: { arms: { upper: [12, 10], fore: [16, 10] } }, b: { arms: { upper: [12, 90], fore: [16, 88] } } },
  'front-raise': { name: 'Front raise', sub: 'Lift to shoulder height', work: ['shoulders'], phases: ['Up', 'Down'],
    base: STANDING, a: { arms: { upper: [6, 10], fore: [10, 10] } }, b: { arms: { upper: [88, 10], fore: [92, 10] } } },
  'seated-press': { name: 'Seated shoulder press', sub: 'Press overhead', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: { ...seated(47), t: -4, gear: seat(47) }, a: { arms: { hand: [6, 6, 27], pole: [0, -1, 0.3] } }, mid: { arms: { hand: [5, 36, 26], pole: [0, -1, 0.3] } }, b: { arms: { hand: [3, 64, 6], pole: [0, -1, 0.3] } } },
  'db-bench': { name: 'Dumbbell press', sub: 'Lower to the chest', work: ['trunk', 'upper', 'shoulders'], phases: ['Down', 'Up'],
    base: { ...SUPINE, gear: benchFlat }, a: { arms: { hand: [64, -3, 5], pole: [-1, -0.3, 0.3] } }, mid: { arms: { hand: [37, -5, 26], pole: [-1, -0.3, 0.3] } }, b: { arms: { hand: [9, -6, 26], pole: [-1, -0.3, 0.3] } } },
  'incline-db': { name: 'Incline dumbbell press', sub: 'Bench at 35 degrees', work: ['trunk', 'upper', 'shoulders'], phases: ['Down', 'Up'],
    base: { root: [0, 55], t: -55, look: 0, legs: { ankle: [45, B.ankleH, 28], pole: [0.2, 1, 0.3], out: 20 }, gear: inclineBench(35) },
    a: { arms: { hand: [64, -2, 5], pole: [-1, -0.3, 0.3] } }, mid: { arms: { hand: [37, -3, 26], pole: [-1, -0.3, 0.3] } }, b: { arms: { hand: [9, -3, 26], pole: [-1, -0.3, 0.3] } } },
  'machine-press': { name: 'Chest press machine', sub: 'Press straight out', work: ['trunk', 'upper', 'shoulders'], phases: ['Out', 'In'],
    base: { ...seated(47), t: -8, gear: seat(47) }, a: { arms: { hand: [8, -6, 22], pole: [-1, -0.2, 1] } }, b: { arms: { hand: [63, -8, 11], pole: [-1, -0.2, 1] } } },
  fly: { name: 'Fly', sub: 'Slight bend in the elbows', work: ['trunk', 'shoulders'], phases: ['In', 'Out'],
    base: { ...seated(47), t: -6, gear: seat(47) }, a: { arms: { upper: [85, 72], fore: [88, 55] } }, b: { arms: { upper: [85, 12], fore: [88, -4] } } },
  'cable-fly': { name: 'Cable fly', sub: 'Hands meet in front of the chest', work: ['trunk', 'shoulders'], phases: ['In', 'Out'],
    base: { root: [0, PY - 2], t: 14, legs: { 1: { ankle: [16, B.ankleH, 12] }, [-1]: { ankle: [-22, B.ankleH, 12], toe: [-6, 3, 12] } } },
    a: { arms: { upper: [100, 75], fore: [100, 58] } }, b: { arms: { upper: [82, 8], fore: [84, -8] } } },
  'rear-fly': { name: 'Rear delt fly', sub: 'Arms out wide', work: ['shoulders', 'upper'], phases: ['Out', 'In'],
    base: { ...seated(47), t: 6, gear: [...seat(47, false), ['box', { c: [24, 100, 0], h: [3, 22, 16] }]] }, a: { arms: { upper: [88, 6], fore: [88, 0] } }, b: { arms: { upper: [88, 84], fore: [88, 80] } } },
  'face-pull': { name: 'Face pull', sub: 'Pull to the face, elbows high', work: ['shoulders', 'upper'], phases: ['In', 'Out'],
    base: STANDING, a: { arms: { hand: [64, 6, 4], pole: [0, 0.4, 1] } }, b: { arms: { hand: [10, 18, 24], pole: [-0.3, 0.5, 1] } } },
  pulldown: { name: 'Pulldown', sub: 'Bar to the upper chest', work: ['upper', 'shoulders', 'trunk'], phases: ['Down', 'Up'],
    base: { ...seated(47, 22), t: -14, gear: [...seat(47, false)] }, a: { t: -12, arms: { hand: [12, 63, 32], pole: [0, -1, 1] } }, b: { t: -20, arms: { hand: [15, -4, 30], pole: [0, -1, 1] } } },
  chinup: { name: 'Chinup', sub: 'Palms toward you, chin over the bar', work: ['upper', 'shoulders', 'trunk'], phases: ['Up', 'Down'],
    base: { t: -6, legs: { thigh: [8, 2], shin: [-25, 2] } }, a: { sh: [0, 166], arms: { handW: [0, 230, 22], pole: [0.6, -1, 0.3] } }, b: { sh: [-12, 214], t: -14, arms: { handW: [0, 230, 22], pole: [0.6, -1, 0.3] } } },
  'cable-row': { name: 'Seated cable row', sub: 'Pull to the stomach, chest up', work: ['upper', 'shoulders', 'trunk'], phases: ['In', 'Out'],
    base: { root: [0, 50], t: 6, legs: { ankle: [70, 24, 15], pole: [0, 1, 0.2], footDir: [0.3, 1, 0] }, gear: [['box', { c: [0, 22, 0], h: [26, 22, 16] }], ['box', { c: [76, 20, 0], h: [3, 20, 22] }]] },
    a: { t: 14, arms: { hand: [62, -15, 4], pole: [-1, 0, 0.4] } }, b: { t: -6, arms: { hand: [10, -24, 10], pole: [-1, 0, 0.4] } } },
  'db-row': { name: 'One-arm dumbbell row', sub: 'Pull to the hip', work: ['upper', 'shoulders', 'trunk'], phases: ['Up', 'Down'],
    base: { root: [-10, 86], t: 78, look: 0.7, legs: { 1: { ankle: [4, B.ankleH, 22] }, [-1]: { ankle: [-66, 46, 12], pole: [0.4, -1, 0], footDir: [-1, -0.1, 0] } }, gear: [['box', { c: [-12, 20, -12], h: [55, 20, 14] }]] },
    a: { arms: { 1: { hand: [64, 0, 4], pole: [-0.2, -1, 0.3] }, [-1]: { handW: [42, 45, 12], pole: [-0.2, -1, 0.3] } } },
    b: { arms: { 1: { hand: [14, -24, 8], pole: [-0.2, -1, 0.3] }, [-1]: { handW: [42, 45, 12], pole: [-0.2, -1, 0.3] } } } },
  'leg-extension': { name: 'Leg extension', sub: 'Straighten the knees', work: ['thigh'], phases: ['Up', 'Down'],
    base: { root: [0, 58], t: -10, arms: { hand: [10, -50, 24], pole: [-1, 0, 0.3] }, gear: [...seat(48)] },
    a: { legs: { thigh: [90, 5], shin: [-6, 5], foot: [84, 5] } }, b: { legs: { thigh: [90, 5], shin: [84, 5], foot: [170, 5] } } },
  'seated-ham-curl': { name: 'Seated leg curl', sub: 'Bend the knees under the seat', work: ['thigh'], phases: ['Down', 'Up'],
    base: { root: [0, 58], t: -10, arms: { hand: [10, -50, 24], pole: [-1, 0, 0.3] }, gear: [...seat(48)] },
    a: { legs: { thigh: [90, 5], shin: [86, 5], foot: [170, 5] } }, b: { legs: { thigh: [90, 5], shin: [-12, 5], foot: [80, 5] } } },
  'lying-ham-curl': { name: 'Lying leg curl', sub: 'Heels toward the glutes', work: ['thigh'], phases: ['Up', 'Down'],
    base: { root: [0, 62], t: 96, look: 0.4, arms: { upper: [80, 22], fore: [140, 18] }, gear: [['box', { c: [10, 49, 0], h: [70, 3, 16] }], ['box', { c: [10, 23, 0], h: [10, 23, 8] }]] },
    a: { legs: { thigh: [-88, 4], shin: [-90, 4], foot: [0, 4] } }, b: { legs: { thigh: [-88, 4], shin: [-200, 4], foot: [-110, 4] } } },
  'standing-calf': { name: 'Calf raise', sub: 'Up onto the toes', work: ['shin'], phases: ['Up', 'Down'],
    base: { t: 2, arms: { upper: [6, 10], fore: [8, 10] } },
    a: { root: [0, PY], legs: { ankle: [0, B.ankleH, 14], toe: [16, 3, 16] } }, b: { root: [0, PY + 9], legs: { ankle: [0, B.ankleH + 9, 14], toe: [16, 3, 16] } } },
  'seated-calf': { name: 'Seated calf raise', sub: 'Lift the knees with the toes', work: ['shin'], phases: ['Up', 'Down'],
    base: { root: [0, 57], t: 0, arms: { hand: [42, -30, 14], pole: [-1, 0, 0.5] }, gear: [...seat(47, false)] },
    a: { legs: { ankle: [42, B.ankleH, 14], toe: [58, 3, 15], pole: [0, 1, 0] } }, b: { legs: { ankle: [42, B.ankleH + 9, 14], toe: [58, 3, 15], pole: [0, 1, 0] } } },
  'leg-press': { name: 'Leg press', sub: 'Lower until the knees bend past 90 degrees', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { root: [0, 48], t: -52, look: 0, arms: { hand: [18, -40, 22], pole: [-1, 0, 0.5] }, gear: [['box', { c: [-34, 58, 0], h: [2.5, 34, 22], ax: [[Math.cos(38 * RAD), Math.sin(38 * RAD), 0], [-Math.sin(38 * RAD), Math.cos(38 * RAD), 0], [0, 0, 1]].map((v) => v) }], ['box', { c: [4, 36, 0], h: [20, 3, 22] }]] },
    a: { legs: { ankle: [64, 104, 16], pole: [0, 1, 0.3], footDir: [-0.7, 0.7, 0] } }, b: { legs: { ankle: [36, 79, 16], pole: [0, 1, 0.3], footDir: [-0.7, 0.7, 0] } } },
  lunge: { name: 'Lunge', sub: 'Back knee toward the floor', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { t: 6, arms: { upper: [4, 8], fore: [6, 8] } },
    a: { root: [-14, PY - 4], legs: { 1: { ankle: [16, B.ankleH, 11] }, [-1]: { ankle: [-52, 12, 11], toe: [-36, 3, 11], pole: [0.5, -1, 0] } } },
    b: { root: [-16, 52], legs: { 1: { ankle: [16, B.ankleH, 11] }, [-1]: { ankle: [-52, 12, 11], toe: [-36, 3, 11], pole: [0.5, -1, 0] } } } },
  dip: { name: 'Dip', sub: 'Lower until the upper arms are level', work: ['trunk', 'upper', 'shoulders'], phases: ['Down', 'Up'],
    base: { look: 0.3, legs: { thigh: [12, 2], shin: [-55, 2] }, gear: [['rod', { a: [-25, 132, 26], b: [35, 132, 26], r: 2 }], ['rod', { a: [-25, 132, -26], b: [35, 132, -26], r: 2 }]] },
    a: { t: 6, sh: [2, 197], arms: { handW: [4, 134, 26], pole: [-1, 0, 0.2] } }, b: { t: 20, sh: [-4, 160], arms: { handW: [4, 134, 26], pole: [-1, 0, 0.2] } } },
  plank: { name: 'Plank', sub: 'Straight line from head to heels', work: ['trunk', 'pelvis'], phases: ['Hold', 'Hold'],
    base: { t: 79.5, look: 0.6, sh: [0, 36], legs: { ankle: [-135.9, 10.8, 9], toe: [-139, 2, 9], pole: [0, -1, 0] }, arms: { handW: [33, 4, 10], pole: [1, 0, 0] } }, a: {}, b: {} },
  crunch: { name: 'Crunch', sub: 'Lift the shoulders, low back stays down', work: ['trunk'], phases: ['Up', 'Down'],
    base: { root: [0, 12], look: 0.3, legs: { ankle: [40, B.ankleH, 12], pole: [0, 1, 0.2] } },
    a: { t: -88, arms: { hand: [10, 8, -6], pole: [0, -1, 1] } }, b: { t: -56, arms: { hand: [10, 8, -6], pole: [0, -1, 1] } } },
  'cable-crunch': { name: 'Cable crunch', sub: 'Curl the ribs toward the hips', work: ['trunk'], phases: ['Down', 'Up'],
    base: { root: [0, 52], look: 0.4, legs: { thigh: [8, 6], shin: [-82, 6], foot: [-95, 6] } },
    a: { t: 22, arms: { hand: [10, 22, 6], pole: [1, -0.4, 0.4] } }, b: { t: 78, arms: { hand: [10, 22, 6], pole: [1, -0.4, 0.4] } } },
  'hanging-raise': { name: 'Hanging leg raise', sub: 'Lift the legs without swinging', work: ['pelvis', 'thigh', 'trunk'], phases: ['Up', 'Down'],
    base: { sh: [0, 168], arms: { handW: [0, 230, 26], pole: [0, 0, 1] }, gear: [['rod', { a: [0, 230, -70], b: [0, 230, 70], r: 1.6 }]] },
    a: { t: 0, legs: { thigh: [4, 2], shin: [4, 2], foot: [60, 2] } }, b: { t: -12, legs: { thigh: [96, 2], shin: [96, 2], foot: [150, 2] } } },
};

// ---------- More movements: upper body ----------
// A box along the trunk (a pad or bench under a leaning body): trunk angle t, hip point, how far along
// the trunk its middle sits, and its length.
const padAlong = (t, hip, at, half, below = 14.5) => {
  const u = tilt(t), n = [Math.cos(t * RAD), -Math.sin(t * RAD), 0];
  return ['box', { c: add(add(hip, mul(u, at)), mul(n, below)), h: [half, 2.5, 14], ax: [u, n, [0, 0, 1]], col: '#5c5f66' }];
};
// A chest-supported bench: the pad under a trunk leaning t degrees forward, and its post.
const chestBench = (t, hip) => {
  const pad = padAlong(t, hip, 24, 28), c = pad[1].c;
  return [pad, ['box', { c: [c[0] - 6, (c[1] - 8) / 2, 0], h: [5, (c[1] - 8) / 2, 5] }], ['box', { c: [c[0] - 6, 3, 0], h: [28, 3, 18] }]];
};
const STAND_WIDE = { root: [0, PY - 1], t: 2, legs: { ankle: [0, B.ankleH, 18], pole: [1, 0, 0.3], out: 12 } };
const HINGE = (t, x = -14, y = PY - 8) => ({ root: [x, y], t, look: 0.5, legs: { ankle: [0, B.ankleH, 15], pole: [1, 0, 0.2] } });
Object.assign(MOVES, {
  'db-fly': { name: 'Dumbbell fly', sub: 'Wide arc, elbows soft', work: ['trunk', 'shoulders'], phases: ['Down', 'Up'],
    base: { ...SUPINE, gear: benchFlat }, a: { arms: { upper: [90, 6], fore: [90, 2] } }, b: { arms: { upper: [92, 78], fore: [92, 66] } } },
  'incline-fly': { name: 'Incline dumbbell fly', sub: 'Bench at 35 degrees, wide arc', work: ['trunk', 'shoulders'], phases: ['Down', 'Up'],
    base: { root: [0, 55], t: -55, look: 0, legs: { ankle: [45, B.ankleH, 28], pole: [0.2, 1, 0.3], out: 20 }, gear: inclineBench(35) },
    a: { arms: { upper: [90, 6], fore: [90, 2] } }, b: { arms: { upper: [92, 78], fore: [92, 66] } } },
  'low-cable-fly': { name: 'Low-to-high cable fly', sub: 'Hands sweep up to meet at chest height', work: ['trunk', 'shoulders'], phases: ['Up', 'Down'],
    base: { root: [0, PY - 2], t: 6, legs: { 1: { ankle: [16, B.ankleH, 12] }, [-1]: { ankle: [-22, B.ankleH, 12], toe: [-6, 3, 12] } } },
    a: { arms: { upper: [25, 55], fore: [25, 45] } }, b: { arms: { upper: [100, 12], fore: [100, -2] } } },
  'upright-row': { name: 'Upright row', sub: 'Elbows lead, up to chest height', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: STANDING, a: { arms: { upper: [6, 6], fore: [10, -10] } }, b: { arms: { upper: [88, 74], fore: [10, -76] } } },
  'bent-rear-fly': { name: 'Bent-over rear delt fly', sub: 'Chest down, arms out wide', work: ['shoulders', 'upper'], phases: ['Out', 'In'],
    base: HINGE(68), a: { arms: { upper: [68, 8], fore: [68, 4] } }, b: { arms: { upper: [72, 82], fore: [72, 76] } } },
  'cable-rear-fly': { name: 'Cable rear delt fly', sub: 'Arms at shoulder height, pull out wide', work: ['shoulders', 'upper'], phases: ['Out', 'In'],
    base: STANDING, a: { arms: { upper: [90, -18], fore: [90, -22] } }, b: { arms: { upper: [90, 85], fore: [90, 85] } } },
  'y-raise': { name: 'Y-raise', sub: 'Arms up and out in a Y', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: STANDING, a: { arms: { upper: [12, 18], fore: [12, 18] } }, b: { arms: { upper: [150, 36], fore: [150, 36] } } },
  'incline-y-raise': { name: 'Incline Y-raise', sub: 'Chest on the bench, arms up in a Y', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: { root: [-24, 86], t: 50, look: 0.4, legs: { ankle: [-44, B.ankleH, 14], pole: [1, 0, 0.2] }, gear: chestBench(50, [-24, 86, 0]) },
    a: { arms: { upper: [50, 12], fore: [50, 12] } }, b: { arms: { upper: [170, 34], fore: [170, 34] } } },
  shrug: { name: 'Shrug', sub: 'Shoulders straight up, then down', work: ['shoulders'], phases: ['Up', 'Down'],
    base: STANDING, a: { shrug: 0, arms: { upper: [2, 9], fore: [2, 9] } }, b: { shrug: 7, arms: { upper: [2, 9], fore: [2, 9] } } },
  'chest-row': { name: 'Chest-supported row', sub: 'Chest on the bench, pull the elbows back', work: ['upper', 'shoulders', 'trunk'], phases: ['Up', 'Down'],
    base: { root: [-24, 86], t: 50, look: 0.4, legs: { ankle: [-44, B.ankleH, 14], pole: [1, 0, 0.2] }, gear: chestBench(50, [-24, 86, 0]) },
    a: { arms: { upper: [50, 10], fore: [50, 10] } }, b: { arms: { upper: [-45, 20], fore: [48, 10] } } },
  'straight-arm-pulldown': { name: 'Straight-arm pulldown', sub: 'Arms straight, sweep down to the thighs', work: ['upper', 'trunk'], phases: ['Down', 'Up'],
    base: { ...STANDING, t: 22, root: [-6, PY - 2] }, a: { arms: { upper: [118, 8], fore: [122, 8] } }, b: { arms: { upper: [20, 8], fore: [22, 8] } } },
  pullover: { name: 'Pullover', sub: 'Arms over the head and back', work: ['upper', 'trunk'], phases: ['Back', 'Over'],
    base: { ...SUPINE, gear: benchFlat }, a: { arms: { upper: [92, -12], fore: [98, -20] } }, b: { arms: { upper: [168, -12], fore: [178, -20] } } },
  'incline-curl': { name: 'Incline curl', sub: 'Lying back, arms hang behind the body', work: ['fore'], phases: ['Up', 'Down'],
    base: { root: [0, 55], t: -45, look: 0.2, legs: { ankle: [45, B.ankleH, 22], pole: [0.2, 1, 0.3], out: 15 }, gear: inclineBench(45) },
    a: { arms: { upper: [-45, 8], fore: [-42, 8] } }, b: { arms: { upper: [-40, 8], fore: [95, 8] } } },
  'concentration-curl': { name: 'Concentration curl', sub: 'Elbow against the inner thigh', work: ['fore'], phases: ['Up', 'Down'],
    base: { root: [0, 57], t: 38, look: 0.6, legs: { ankle: [42, B.ankleH, 30], pole: [0.3, 1, 0.6], out: 25 }, gear: seat(47, false) },
    a: { arms: { 1: { upper: [38, -14], fore: [40, -14] }, [-1]: { hand: [30, -45, -2], pole: [0, -1, 1] } } },
    b: { arms: { 1: { upper: [38, -14], fore: [168, -18] }, [-1]: { hand: [30, -45, -2], pole: [0, -1, 1] } } } },
  'cross-curl': { name: 'Cross-body hammer curl', sub: 'Curl across toward the other shoulder', work: ['fore'], phases: ['Up', 'Down'], alt: true,
    base: STANDING, a: { arms: { upper: [4, 8], fore: [8, 8] } }, b: { arms: { upper: [10, 0], fore: [135, -42] } } },
  'machine-tri-ext': { name: 'Triceps extension machine', sub: 'Arms on the pad, push the hands down', work: ['fore'], phases: ['Down', 'Up'],
    base: { ...seated(52), t: 8, gear: [['box', { c: [32, 88, 0], h: [16, 2, 20], ax: [[Math.cos(45 * RAD), -Math.sin(45 * RAD), 0], [Math.sin(45 * RAD), Math.cos(45 * RAD), 0], [0, 0, 1]] }], ['box', { c: [36, 40, 0], h: [6, 40, 6] }], ...seat(52, false)] },
    a: { arms: { upper: [50, 10], fore: [160, 10] } }, b: { arms: { upper: [50, 10], fore: [62, 10] } } },
  'seated-dip': { name: 'Seated dip machine', sub: 'Press the handles down to the sides', work: ['fore', 'trunk'], phases: ['Down', 'Up'],
    base: { ...seated(47), t: 4, gear: seat(47) }, a: { arms: { upper: [-28, 14], fore: [68, 10] } }, b: { arms: { upper: [-6, 12], fore: [-4, 12] } } },
  'seated-ohp': { name: 'Seated overhead press', sub: 'Bar from the collarbones to overhead', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: { ...seated(47), t: -4, gear: seat(47) }, a: { arms: { hand: [12, 4, 13], pole: [0.3, -1, 0.3] } }, mid: { arms: { hand: [8, 36, 15], pole: [0.25, -1, 0.15] } }, b: { arms: { hand: [3, 63, 12], pole: [0, -1, 0.1] } } },
  'machine-lat-raise': { name: 'Machine lateral raise', sub: 'Lift out to the side, elbows bent', work: ['shoulders'], phases: ['Up', 'Down'],
    base: { ...seated(47), t: 0, gear: seat(47, false) }, a: { arms: { upper: [8, 12], fore: [80, 8] } }, b: { arms: { upper: [10, 85], fore: [80, 80] } } },
  'inverted-row': { name: 'Inverted row', sub: 'Body straight, chest to the bar', work: ['upper', 'shoulders', 'trunk'], phases: ['Up', 'Down'],
    base: { look: 0.1, gear: [['rod', { a: [8, 95, -70], b: [8, 95, 70], r: 1.6 }]] },
    a: { t: -77, sh: [6, 32], legs: { thigh: [77, 3], shin: [77, 3], foot: [170, 3] }, arms: { handW: [8, 95, 30], pole: [1, -1, 0.4] } },
    b: { t: -60, sh: [6, 78], legs: { thigh: [60, 3], shin: [60, 3], foot: [150, 3] }, arms: { handW: [8, 95, 30], pole: [1, -1, 0.6] } } },
  'iso-row': { name: 'Machine row', sub: 'Chest on the pad, pull the handles back', work: ['upper', 'shoulders', 'trunk'], phases: ['In', 'Out'],
    base: { ...seated(47, 36), t: 6, gear: [...seat(47, false), ['box', { c: [28, 100, 0], h: [3, 20, 14] }]] }, a: { arms: { hand: [63, -11, 6], pole: [-1, 0, 0.4] } }, b: { arms: { hand: [12, -20, 12], pole: [-1, 0, 0.4] } } },
});

// ---------- More movements: lower body ----------
const FLOOR_UP = { root: [0, 11], t: -90, look: 0.25, legs: { ankle: [36, B.ankleH, 14], pole: [0, 1, 0.25] }, arms: { handW: [-2, 3, 26], pole: [0, 1, 0.3] } };
// Lying face up with the hips lifted off the floor: shoulders at sh, trunk tilted head-down.
const bridgeAt = (lift, shX = -36, shY = 11) => ({ sh: [shX, shY], t: -90 - lift });
const squatLegs = (z = 18, out = 16) => ({ ankle: [0, B.ankleH, z], pole: [1, 0, 0.35], out });
Object.assign(MOVES, {
  squat: { name: 'Squat', sub: 'Hips back and down, chest up', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { legs: squatLegs() }, a: { root: [0, PY - 1], t: 3, arms: { upper: [10, 8], fore: [12, 8] } }, b: { root: [-14, 50], t: 32, arms: { upper: [88, 6], fore: [90, 4] } } },
  'db-squat': { name: 'Dumbbell squat', sub: 'Weights at the sides, hips back and down', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { legs: squatLegs() }, a: { root: [0, PY - 1], t: 3, arms: { upper: [3, 9], fore: [3, 9] } }, b: { root: [-12, 52], t: 30, arms: { upper: [30, 12], fore: [30, 12] } } },
  'sumo-squat': { name: 'Sumo squat', sub: 'Wide stance, toes out, weight between the legs', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { legs: { ankle: [0, B.ankleH, 34], pole: [0.6, 0, 1], out: 38 } }, a: { root: [0, PY - 6], t: 2, arms: { upper: [6, -6], fore: [6, -10] } }, b: { root: [-6, 47], t: 18, arms: { upper: [16, -12], fore: [16, -14] } } },
  'wall-sit': { name: 'Wall sit', sub: 'Back on the wall, thighs level', work: ['thigh'], phases: ['Hold', 'Hold'],
    base: { root: [0, 52], t: 0, look: 0, legs: { ankle: [44, B.ankleH, 16], pole: [0, 1, 0.3] }, arms: { upper: [6, 10], fore: [40, 10] }, gear: [['box', { c: [-15, 80, 0], h: [3, 80, 50], bias: -600 }]] }, a: {}, b: {} },
  'step-up': { name: 'Step-up', sub: 'Drive through the front foot onto the box', work: ['thigh', 'pelvis'], phases: ['Up', 'Down'],
    base: { t: 6, arms: { upper: [3, 9], fore: [3, 9] }, gear: [['box', { c: [32, 22.5, 0], h: [22, 22.5, 28] }]] },
    a: { root: [-6, PY - 6], legs: { 1: { ankle: [30, 52, 11] }, [-1]: { ankle: [-20, B.ankleH, 11] } } },
    b: { root: [26, 47 + PY - 2], legs: { 1: { ankle: [30, 52, 11] }, [-1]: { ankle: [22, 66, 11], pole: [1, 0, 0.2] } } } },
  'sumo-deadlift': { name: 'Sumo deadlift', sub: 'Wide stance, hands inside the knees, chest up', work: ['thigh', 'pelvis', 'trunk'], phases: ['Up', 'Down'],
    base: { legs: { ankle: [0, B.ankleH, 36], pole: [0.5, 0, 1], out: 40 } },
    a: { root: [-22, 58], t: 42, look: 0.4, arms: { upper: [42, 0], fore: [42, 0] } }, b: { root: [0, B.ankleH + Math.sqrt(STAND ** 2 - (36 - B.hipHalf) ** 2) - 0.4], t: 0, look: 0.15, arms: { upper: [9, 0], fore: [9, 0] } } },
  'trap-deadlift': { name: 'Trap bar deadlift', sub: 'Stand in the frame, push the floor away', work: ['thigh', 'pelvis', 'trunk'], phases: ['Up', 'Down'],
    base: { legs: { ankle: [0, B.ankleH, 14], pole: [1, 0, 0.2] } },
    a: { root: [-18, 66], t: 36, look: 0.4, arms: { upper: [36, 9], fore: [36, 9] } }, b: { root: [0, PY], t: 1, look: 0.15, arms: { upper: [1, 9], fore: [1, 9] } } },
  'single-leg-rdl': { name: 'Single-leg RDL', sub: 'Hinge on one leg, back leg in line with the body', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { look: 0.4 },
    a: { root: [0, PY - 3], t: 2, arms: { upper: [2, 8], fore: [2, 8] }, legs: { 1: { ankle: [2, B.ankleH, 10], pole: [1, 0, 0.1] }, [-1]: { thigh: [-4, 3], shin: [-8, 3], foot: [80, 3] } } },
    b: { root: [-12, PY - 8], t: 78, arms: { upper: [78, 8], fore: [78, 8] }, legs: { 1: { ankle: [2, B.ankleH, 10], pole: [1, 0, 0.1] }, [-1]: { thigh: [-84, 3], shin: [-86, 3], foot: [6, 3] } } } },
  'glute-bridge': { name: 'Glute bridge', sub: 'Drive the hips up, squeeze at the top', work: ['pelvis', 'thigh'], phases: ['Up', 'Down'],
    base: { ...FLOOR_UP, root: undefined, legs: { ankle: [38, B.ankleH, 14], pole: [0, 1, 0.25] } }, a: { ...bridgeAt(0) }, b: { ...bridgeAt(24) } },
  'sl-bridge': { name: 'Single-leg glute bridge', sub: 'One foot down, the other leg straight', work: ['pelvis', 'thigh'], phases: ['Up', 'Down'],
    base: { ...FLOOR_UP, root: undefined, legs: { 1: { ankle: [38, B.ankleH, 12], pole: [0, 1, 0.25] }, [-1]: { thigh: [120, 2], shin: [120, 2], foot: [200, 2] } } }, a: { ...bridgeAt(0) }, b: { ...bridgeAt(24) } },
  'sl-hip-thrust': { name: 'Single-leg hip thrust', sub: 'Upper back on the bench, one foot down', work: ['pelvis', 'thigh'], phases: ['Up', 'Down'],
    base: { look: 0.3, arms: { handW: [-38, 45, 30], pole: [0, -1, 0.3] }, legs: { 1: { ankle: [40, B.ankleH, 12], pole: [0, 1, 0.25] }, [-1]: { thigh: [120, 2], shin: [120, 2], foot: [200, 2] } }, gear: [['box', { c: [-50, 20.5, 0], h: [10, 20.5, 55] }]] },
    a: { sh: [-43, 52], t: -50 }, b: { sh: [-43, 52], t: -92 } },
  'pull-through': { name: 'Pull-through', sub: 'Hinge back, then drive the hips through', work: ['pelvis', 'thigh'], phases: ['Back', 'Through'],
    base: { look: 0.4, legs: { ankle: [0, B.ankleH, 20], pole: [1, 0, 0.3], out: 12 } },
    a: { root: [-14, PY - 8], t: 70, arms: { upper: [100, -6], fore: [100, -8] } }, b: { root: [0, PY - 1], t: 0, arms: { upper: [-4, -6], fore: [-4, -8] } } },
  'good-morning': { name: 'Good morning', sub: 'Hinge at the hips, back flat', work: ['pelvis', 'thigh', 'trunk'], phases: ['Down', 'Up'],
    base: { look: 0.4, legs: { ankle: [0, B.ankleH, 15], pole: [1, 0, 0.2] }, arms: { hand: [-7, 5, 30], pole: [-0.2, -1, 0.5] } },
    a: { root: [0, PY - 1], t: 2 }, b: { root: [-16, PY - 6], t: 76 } },
  'kickback-stand': { name: 'Standing glute kickback', sub: 'Push one leg straight back', work: ['pelvis'], phases: ['Back', 'In'],
    base: { root: [-4, PY - 3], t: 22, look: 0.4, arms: { handW: [42, 108, 18], pole: [0, -1, 0.5] } },
    a: { legs: { 1: { thigh: [8, 3], shin: [-25, 3], foot: [60, 3] }, [-1]: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } } },
    b: { legs: { 1: { thigh: [-38, 3], shin: [-48, 3], foot: [40, 3] }, [-1]: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } } } },
  'standing-leg-curl': { name: 'Standing leg curl', sub: 'Heel up toward the glutes', work: ['thigh'], phases: ['Up', 'Down'],
    base: { root: [-2, PY - 2], t: 12, look: 0.2, arms: { handW: [40, 118, 18], pole: [0, -1, 0.5] } },
    a: { legs: { 1: { thigh: [2, 3], shin: [2, 3], foot: [92, 3] }, [-1]: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } } },
    b: { legs: { 1: { thigh: [6, 3], shin: [-115, 3], foot: [-30, 3] }, [-1]: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } } } },
  'ball-leg-curl': { name: 'Stability ball leg curl', sub: 'Hips up, roll the ball in with the heels', work: ['thigh', 'pelvis'], phases: ['In', 'Out'],
    base: { ...FLOOR_UP, root: undefined, ...bridgeAt(20), gear: [['ball', { at: 'ankle', d: [4, -31, 0], r: 30 }]] },
    a: { legs: { ankle: [72, 64, 8], pole: [0, 1, 0.2], footDir: [0.3, 1, 0] } },
    b: { ...bridgeAt(34), legs: { ankle: [42, 64, 8], pole: [0, 1, 0.2], footDir: [0.3, 1, 0] } } },
  'seated-adduction': { name: 'Hip adductor machine', sub: 'Squeeze the knees together', work: ['thigh'], phases: ['In', 'Out'],
    base: { root: [0, 58], t: -8, arms: { hand: [10, -50, 24], pole: [-1, 0, 0.3] }, gear: [...seat(48)] },
    a: { legs: { thigh: [88, 38], shin: [8, 30], foot: [92, 30] } }, b: { legs: { thigh: [88, 4], shin: [8, 4], foot: [92, 4] } } },
  'seated-abduction': { name: 'Hip abductor machine', sub: 'Push the knees out', work: ['pelvis'], phases: ['Out', 'In'],
    base: { root: [0, 58], t: -8, arms: { hand: [10, -50, 24], pole: [-1, 0, 0.3] }, gear: [...seat(48)] },
    a: { legs: { thigh: [88, 4], shin: [8, 4], foot: [92, 4] } }, b: { legs: { thigh: [88, 40], shin: [8, 32], foot: [92, 32] } } },
  'standing-abduction': { name: 'Standing hip abduction', sub: 'Lift the leg out to the side', work: ['pelvis'], phases: ['Out', 'In'],
    base: { root: [0, PY - 2], t: 2, arms: { 1: { upper: [4, 8], fore: [4, 8] }, [-1]: { handW: [8, 108, -40], pole: [0, -1, -0.5] } } },
    a: { legs: { 1: { thigh: [0, 4], shin: [0, 4], foot: [92, 4] }, [-1]: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } } },
    b: { legs: { 1: { thigh: [0, 36], shin: [0, 36], foot: [92, 30] }, [-1]: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } } } },
  'calf-press': { name: 'Leg press calf raise', sub: 'Legs straight, press with the toes', work: ['shin'], phases: ['Out', 'In'],
    base: { root: [0, 48], t: -52, look: 0, arms: { hand: [18, -40, 22], pole: [-1, 0, 0.5] }, gear: [['box', { c: [-34, 58, 0], h: [2.5, 34, 22], ax: [[Math.cos(38 * RAD), Math.sin(38 * RAD), 0], [-Math.sin(38 * RAD), Math.cos(38 * RAD), 0], [0, 0, 1]] }], ['box', { c: [4, 36, 0], h: [20, 3, 22] }]] },
    // Legs nearly straight and still: the ankles do the work, toes pushing the plate away.
    a: { legs: { thigh: [130, 5], shin: [137, 5], foot: [200, 5] } }, b: { legs: { thigh: [130, 5], shin: [137, 5], foot: [160, 5] } } },
  'lateral-lunge': { name: 'Lateral lunge', sub: 'Step wide, sit back on one leg', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { look: 0.3, legs: { 1: { ankle: [0, B.ankleH, 44], pole: [1, 0, 0.6], out: 15 }, [-1]: { ankle: [0, B.ankleH, 44], pole: [1, 0, 0], out: 10 } } },
    a: { root: [0, PY - 12, 0], t: 4, arms: { upper: [8, 8], fore: [10, 8] } }, b: { root: [-12, 56, 22], t: 34, arms: { upper: [80, 6], fore: [82, 4] } } },
  'curtsy-lunge': { name: 'Curtsy lunge', sub: 'Step back and across, back knee down', work: ['thigh', 'pelvis'], phases: ['Down', 'Up'],
    base: { t: 6, arms: { upper: [4, 8], fore: [6, 8] } },
    a: { root: [-6, PY - 4], legs: { 1: { ankle: [8, B.ankleH, 12] }, [-1]: { ankle: [-24, B.ankleH, 2], toe: [-8, 3, 0], pole: [0.5, -1, 0] } } },
    b: { root: [-10, 54], legs: { 1: { ankle: [8, B.ankleH, 12] }, [-1]: { ankle: [-46, 12, -22], toe: [-30, 3, -16], pole: [0.5, -1, 0] } } } },
});

// ---------- More movements: core ----------
const QUAD = { root: [0, 49], t: 67, look: 0.6, legs: { thigh: [0, 4], shin: [-90, 4], foot: [-80, 4] }, arms: { handW: [47, 4, 18], pole: [-1, 0, 0] } };
const FLOOR_DOWN = { root: [0, 12], t: 90, look: 0.5, legs: { thigh: [-90, 3], shin: [-90, 3], foot: [-60, 3] } };
const CROSSED = { upper: [25, -25], fore: [118, -72] }; // arms crossed on the chest
const BEHIND_HEAD = { upper: [150, 70], fore: [215, 40] };
const tableTop = { thigh: [180, 4], shin: [90, 4], foot: [150, 4] };
Object.assign(MOVES, {
  situp: { name: 'Sit-up', sub: 'Curl all the way up, feet down', work: ['trunk'], phases: ['Up', 'Down'],
    base: { ...FLOOR_UP, arms: CROSSED }, a: { t: -90 }, b: { t: -22 } },
  'decline-situp': { name: 'Decline sit-up', sub: 'Feet hooked, curl up', work: ['trunk'], phases: ['Up', 'Down'],
    base: { root: [0, 60], look: 0.3, arms: CROSSED, legs: { ankle: [44, 50, 12], pole: [0, 1, 0.2], footDir: [0.5, 1, 0] },
      gear: [padAlong(-110, [0, 60, 0], 20, 52, -13), // under the back: the far side of the trunk from the chest
      ['rod', { a: [50, 54, -16], b: [50, 54, 16], r: 4.5, col: '#6e7178', bias: 0 }], ['box', { c: [0, 22, 0], h: [8, 22, 8] }]] },
    a: { t: -110 }, b: { t: -35 } },
  'mcgill-curl-up': { name: 'McGill curl-up', sub: 'Lift the head and shoulders a little, back stays still', work: ['trunk'], phases: ['Up', 'Down'],
    base: { ...FLOOR_UP, root: [0, 11], arms: { handW: [2, 4, 8], pole: [0, 1, 0.3] }, legs: { 1: { ankle: [36, B.ankleH, 14], pole: [0, 1, 0.25] }, [-1]: { thigh: [90, 2], shin: [90, 2], foot: [180, 2] } } },
    a: { t: -90 }, b: { t: -80 } },
  'leg-raise': { name: 'Leg raise', sub: 'Legs straight, low back down', work: ['pelvis', 'trunk'], phases: ['Up', 'Down'],
    base: { ...FLOOR_UP, root: [0, 11], t: -90 }, a: { legs: { thigh: [94, 2], shin: [94, 2], foot: [184, 2] } }, b: { legs: { thigh: [178, 2], shin: [178, 2], foot: [268, 2] } } },
  'reverse-crunch': { name: 'Reverse crunch', sub: 'Curl the hips off the floor', work: ['trunk', 'pelvis'], phases: ['Up', 'Down'],
    base: { ...FLOOR_UP }, a: { root: [0, 11], t: -90, legs: tableTop }, b: { root: [-4, 20], t: -112, legs: { thigh: [222, 4], shin: [130, 4], foot: [190, 4] } } },
  'v-up': { name: 'V-up', sub: 'Hands and feet meet over the hips', work: ['trunk', 'pelvis'], phases: ['Up', 'Down'],
    base: { root: [0, 11], look: 0.3 }, a: { t: -90, legs: { thigh: [92, 2], shin: [92, 2], foot: [180, 2] }, arms: { upper: [178, 4], fore: [178, 4] } },
    b: { t: -38, legs: { thigh: [138, 2], shin: [138, 2], foot: [220, 2] }, arms: { upper: [118, 6], fore: [118, 6] } } },
  'flutter-kick': { name: 'Flutter kicks', sub: 'Small fast kicks, low back down', work: ['pelvis', 'trunk'], phases: ['Kick', 'Kick'], loop: true,
    base: { ...FLOOR_UP, t: -84 },
    f: (p) => { const w = 12 * wave(p, 2); return { legs: { 1: { thigh: [106 + w, 3], shin: [106 + w, 3], foot: [196 + w, 3] }, [-1]: { thigh: [106 - w, 3], shin: [106 - w, 3], foot: [196 - w, 3] } } }; } },
  'scissor-kick': { name: 'Scissor kicks', sub: 'Cross the legs over and back', work: ['pelvis', 'trunk'], phases: ['Kick', 'Kick'], loop: true,
    base: { ...FLOOR_UP, t: -84 },
    f: (p) => { const w = 14 * wave(p); return { legs: { 1: { thigh: [112, w], shin: [112, w], foot: [200, w] }, [-1]: { thigh: [108, -w], shin: [108, -w], foot: [196, -w] } } }; } },
  'leg-pull-in': { name: 'Seated leg pull-in', sub: 'Lean back on the hands, knees to the chest', work: ['trunk', 'pelvis'], phases: ['In', 'Out'],
    base: { root: [0, 11], t: -42, look: 0.2, arms: { handW: [-28, 3, 24], pole: [-1, 0, 0.3] } },
    a: { legs: { thigh: [102, 2], shin: [100, 2], foot: [190, 2] } }, b: { legs: { thigh: [150, 2], shin: [55, 2], foot: [140, 2] } } },
  'hollow-hold': { name: 'Hollow hold', sub: 'Low back pressed down, arms and legs long', work: ['trunk'], phases: ['Hold', 'Hold'],
    base: { root: [0, 11], t: -78, look: 0.3, legs: { thigh: [102, 2], shin: [102, 2], foot: [190, 2] }, arms: { upper: [172, 6], fore: [172, 6] } }, a: {}, b: {} },
  'dead-bug': { name: 'Dead bug', sub: 'Reach one arm and the other leg long', work: ['trunk'], phases: ['Out', 'In'],
    base: { root: [0, 11], t: -90, look: 0.3 },
    a: { legs: { 1: tableTop, [-1]: tableTop }, arms: { 1: { upper: [90, 6], fore: [90, 6] }, [-1]: { upper: [90, 6], fore: [90, 6] } } },
    b: { legs: { 1: tableTop, [-1]: { thigh: [100, 4], shin: [100, 4], foot: [190, 4] } }, arms: { 1: { upper: [172, 6], fore: [172, 6] }, [-1]: { upper: [90, 6], fore: [90, 6] } } } },
  'crunch-machine': { name: 'Ab crunch machine', sub: 'Curl the chest toward the hips', work: ['trunk'], phases: ['Down', 'Up'],
    base: { root: [0, 57], look: 0.4, legs: { ankle: [40, B.ankleH, 16], pole: [0.3, 1, 0.3] }, arms: { hand: [10, 22, 0], pole: [0.5, -0.4, 1] }, gear: seat(47) },
    a: { t: 0 }, b: { t: 38 } },
  'ball-crunch': { name: 'Ball crunch', sub: 'Back over the ball, curl up', work: ['trunk'], phases: ['Up', 'Down'],
    base: { root: [6, 58], look: 0.3, legs: { ankle: [46, B.ankleH, 18], pole: [0.2, 1, 0.3] }, arms: CROSSED, gear: [['ball', { c: [-8, 31, 0], r: 31 }]] },
    a: { t: -100 }, b: { t: -55 } },
  rollout: { name: 'Rollout', sub: 'Roll out with a flat back, then pull back in', work: ['trunk', 'upper'], phases: ['Out', 'In'],
    base: { look: 0.5, legs: { thigh: [0, 4], shin: [-90, 4], foot: [-80, 4] }, ground: 0 },
    a: { root: [-6, 49], t: 36, arms: { upper: [36, 6], fore: [36, 6] } }, b: { root: [16, 38], t: 76, arms: { upper: [150, 6], fore: [150, 6] } } },
  'pallof-press': { name: 'Pallof press', sub: 'Press straight out, do not turn', work: ['trunk'], phases: ['Out', 'In'],
    base: { ...STAND_WIDE }, a: { arms: { hand: [16, -26, -14], pole: [0, -1, 0.5] } }, b: { arms: { hand: [59, -20, -15], pole: [0, -1, 0.5] } } },
  woodchop: { name: 'Woodchop', sub: 'High to low across the body, turn through the trunk', work: ['trunk'], phases: ['Down', 'Up'],
    base: { ...STAND_WIDE, look: 0.3 }, a: { twist: -40, root: [0, PY - 2], arms: { hand: [48, 24, -16], pole: [0, -1, 0.3] } }, b: { twist: 42, root: [0, PY - 9], t: 14, arms: { hand: [46, -34, -16], pole: [0, -1, 0.3] } } },
  'russian-twist': { name: 'Russian twist', sub: 'Lean back, turn side to side', work: ['trunk'], phases: ['Turn', 'Turn'], loop: true,
    base: { root: [0, 11], t: -45, look: 0.25, legs: { thigh: [128, 6], shin: [70, 6], foot: [150, 6] } },
    f: (p) => ({ twist: 38 * wave(p), arms: { hand: [36, -24, -15], pole: [0, -1, 0.4] } }) },
  'side-bend': { name: 'Side bend', sub: 'Bend straight to the side, not forward', work: ['trunk'], phases: ['Down', 'Up'],
    base: { ...STANDING, arms: { 1: { upper: [0, 6], fore: [0, 6] }, [-1]: { upper: [10, 30], fore: [120, -50] } } }, a: { bend: 0 }, b: { bend: 22 } },
  'shoulder-tap': { name: 'Plank shoulder taps', sub: 'Hips still, tap the other shoulder', work: ['trunk'], phases: ['Tap', 'Tap'], loop: true,
    base: { t: 70, look: 0.6, sh: [0, 64], legs: { ankle: [-126, 10.8, 16], toe: [-129, 2, 16], pole: [0, -1, 0] } },
    f: (p) => {
      // The hand lifts off the floor (plant, in the trunk's frame) and travels to the other shoulder.
      const plant = { hand: [58.4, -14.9, -1], pole: [-1, 0, 0] }, tap = { hand: [16, -6, -30], pole: [0.3, -1, 0] }, w = wave(p);
      const go = (x) => { const e = Math.max(0, Math.min(1, (x - 0.15) / 0.6)); return lerp(plant, tap, e * e * (3 - 2 * e)); };
      return { arms: { 1: go(w), [-1]: go(-w) } };
    } },
  'side-plank': { name: 'Side plank', sub: 'Hips up, body in one line', work: ['trunk', 'pelvis'], phases: ['Hold', 'Hold'],
    base: { root: [0, PY], t: 0, look: 0.1, legs: { thigh: [0, 3], shin: [0, 3], foot: [92, 3] }, arms: { 1: { upper: [0, 88], fore: [90, 20] }, [-1]: { upper: [0, 10], fore: [0, 10] } },
      spin: { axis: [1, 0, 0], deg: 74, about: [0, PY, 0] }, ground: 0 }, a: {}, b: {}, views: [['Front', 90, 10], ['Above', 60, 45], ['Angle', 125, 18]] },
  'bird-dog': { name: 'Bird dog', sub: 'Reach one arm and the other leg long, back flat', work: ['trunk', 'pelvis'], phases: ['Out', 'In'],
    base: { ...QUAD, legs: undefined, arms: undefined },
    a: { legs: { 1: QUAD.legs, [-1]: QUAD.legs }, arms: { 1: QUAD.arms, [-1]: QUAD.arms } },
    b: { legs: { 1: QUAD.legs, [-1]: { thigh: [-88, 3], shin: [-88, 3], foot: [-20, 3] } }, arms: { 1: { handW: [100, 74, 14], pole: [0, -1, 0] }, [-1]: QUAD.arms } } },
  superman: { name: 'Superman', sub: 'Lift the arms, chest and legs off the floor', work: ['trunk', 'pelvis'], phases: ['Up', 'Down'],
    base: { ...FLOOR_DOWN }, a: { t: 90, arms: { upper: [178, 18], fore: [178, 18] }, legs: { thigh: [-90, 3], shin: [-90, 3], foot: [-60, 3] } },
    b: { t: 76, arms: { upper: [192, 18], fore: [192, 18] }, legs: { thigh: [-100, 3], shin: [-102, 3], foot: [-70, 3] } } },
  'back-extension': { name: 'Back extension', sub: 'Lower with a flat back, lift to a straight line', work: ['trunk', 'pelvis'], phases: ['Down', 'Up'],
    base: { root: [0, 98], look: 0.4, arms: CROSSED, legs: { ankle: [-58, 36, 14], pole: [0, -1, 0.2], footDir: [0.6, -0.8, 0] },
      gear: [['box', { c: [-4, 78, 0], h: [12, 3, 23], ax: [[Math.cos(47 * RAD), Math.sin(47 * RAD), 0], [-Math.sin(47 * RAD), Math.cos(47 * RAD), 0], [0, 0, 1]] }], ['box', { c: [-62, 26, 0], h: [10, 2, 18] }], ['box', { c: [-36, 48, 0], h: [34, 3, 6], ax: [[Math.cos(40 * RAD), Math.sin(40 * RAD), 0], [-Math.sin(40 * RAD), Math.cos(40 * RAD), 0], [0, 0, 1]] }]] },
    a: { t: 45 }, b: { t: 150 } },
  'back-ext-machine': { name: 'Back extension machine', sub: 'Lean back against the pad', work: ['trunk'], phases: ['Back', 'Forward'],
    base: { root: [0, 57], look: 0.3, legs: { ankle: [40, B.ankleH, 16], pole: [0.3, 1, 0.3] }, arms: CROSSED, gear: seat(47, false) }, a: { t: 45 }, b: { t: -4 } },
});

// ---------- More movements: cardio, carries, jumps and circuits ----------
// One gait cycle at p: thighs swing about hipFwd by amp, knees fold most early in the swing, arms swing
// opposite the legs. The figure is set on the floor by its lowest point (ground).
function gait(p, o) {
  const legs = {}, arms = {};
  for (const sd of [1, -1]) {
    const ph = 2 * Math.PI * (p * (o.k || 1) + (sd === 1 ? 0 : 0.5));
    const th = (o.hipFwd ?? 0) + (o.lift ? o.lift * Math.max(0, Math.sin(ph)) : o.amp * Math.sin(ph));
    const kf = (o.k0 ?? 6) + o.knee * Math.max(0, Math.cos(ph + (o.kPh ?? 0.5))) ** 2;
    legs[sd] = { thigh: [th, 3], shin: [th - kf, 3], foot: [th - kf + 90 + (o.toe ?? 0), 3] };
    const ar = -(o.arm ?? 0) * Math.sin(ph);
    arms[sd] = o.arms || { upper: [ar, 9], fore: [ar + (o.elbow ?? 15), 9] };
  }
  return { legs, arms, t: o.t ?? 5, root: [0, PY + (o.bob || 0) * Math.abs(Math.cos(2 * Math.PI * p * (o.k || 1)))], ground: o.air ? o.air * Math.max(0, Math.sin(4 * Math.PI * p)) : 0 };
}
const RUN = { amp: 38, hipFwd: 8, knee: 95, arm: 45, elbow: 85, t: 10, air: 4 };
const SPRINT = { amp: 50, hipFwd: 14, knee: 120, arm: 60, elbow: 80, t: 18, air: 6 };
const WALK = { amp: 22, hipFwd: 2, knee: 45, k0: 4, arm: 18, elbow: 12, t: 3 };
const BIKE = [6, 80]; // pedal axle (x, y) from the hips
const pedal = (p, sd) => { const a = 2 * Math.PI * p + (sd === 1 ? 0 : Math.PI); return [BIKE[0] + 30 + 17 * Math.cos(a), BIKE[1] - 52 - 17 * Math.sin(a), 13]; }; // over the top and forward, as seen from the right
const bikeGear = [['box', { c: [0, 75, 0], h: [12, 3, 9] }], ['rod', { a: [0, 73, 0], b: [38, 12, 0], r: 2.5, col: '#4a4c52' }], ['rod', { a: [38, 12, 0], b: [64, 112, 0], r: 2.5, col: '#4a4c52' }], ['rod', { a: [64, 112, -24], b: [64, 112, 24], r: 1.6 }], ['box', { c: [36, 4, 0], h: [44, 4, 22] }]];
const plyoArms = (f) => ({ upper: [f, 10], fore: [f + 20, 10] });
Object.assign(MOVES, {
  run: { name: 'Run', sub: 'Tall, relaxed, quick feet', work: ['thigh', 'shin', 'pelvis'], phases: ['Stride', 'Stride'], loop: true, f: (p) => gait(p, RUN) },
  sprint: { name: 'Sprint', sub: 'Drive the knees, pump the arms', work: ['thigh', 'pelvis', 'shin'], phases: ['Stride', 'Stride'], loop: true, f: (p) => gait(p, SPRINT) },
  'hill-sprint': { name: 'Hill sprint', sub: 'Lean into the hill, drive the knees', work: ['thigh', 'pelvis', 'shin'], phases: ['Stride', 'Stride'], loop: true, f: (p) => gait(p, { ...SPRINT, t: 26, hipFwd: 24 }) },
  walk: { name: 'Walk', sub: 'Steady pace, tall posture', work: ['thigh', 'shin'], phases: ['Step', 'Step'], loop: true, f: (p) => gait(p, WALK) },
  'incline-walk': { name: 'Incline walk', sub: 'Steady pace up the slope, hands off the rails', work: ['thigh', 'shin', 'pelvis'], phases: ['Step', 'Step'], loop: true, f: (p) => gait(p, { ...WALK, t: 10, hipFwd: 12 }) },
  carry: { name: 'Carry', sub: 'Tall and braced, short steady steps', work: ['fore', 'shoulders', 'trunk'], phases: ['Step', 'Step'], loop: true, f: (p) => gait(p, { ...WALK, amp: 16, arms: { upper: [0, 10], fore: [0, 10] } }) },
  'suitcase-carry': { name: 'Suitcase carry', sub: 'Weight in one hand, stay level', work: ['trunk', 'fore'], phases: ['Step', 'Step'], loop: true,
    f: (p) => { const g = gait(p, { ...WALK, amp: 16 }); g.arms = { 1: { upper: [0, 10], fore: [0, 10] }, [-1]: { upper: [6, 25], fore: [6, 25] } }; return g; } },
  'sled-push': { name: 'Sled push', sub: 'Low lean, arms long, drive the legs', work: ['thigh', 'pelvis', 'shin'], phases: ['Drive', 'Drive'], loop: true,
    f: (p) => ({ ...gait(p, { amp: 30, hipFwd: 40, knee: 80, k0: 20, t: 55 }), arms: { upper: [75, 12], fore: [80, 12] } }) },
  bike: { name: 'Bike', sub: 'Smooth circles, steady cadence', work: ['thigh', 'shin'], phases: ['Pedal', 'Pedal'], loop: true,
    base: { root: [0, 87], t: 30, look: 0.4, arms: { handW: [64, 110, 20], pole: [0, -1, 0.5] }, gear: bikeGear },
    f: (p) => ({ legs: { 1: { ankle: pedal(p, 1), pole: [1, 0.2, 0.15] }, [-1]: { ankle: pedal(p, -1), pole: [1, 0.2, 0.15] } } }) },
  'air-bike': { name: 'Air bike', sub: 'Push and pull the handles as you pedal', work: ['thigh', 'shoulders', 'upper'], phases: ['Pedal', 'Pedal'], loop: true,
    base: { root: [0, 87], t: 16, look: 0.3, gear: bikeGear.slice(0, 2).concat([['box', { c: [36, 4, 0], h: [44, 4, 22] }]]) },
    f: (p) => { const legs = {}, arms = {}; for (const sd of [1, -1]) { const ph = 2 * Math.PI * p + (sd === 1 ? 0 : Math.PI); legs[sd] = { ankle: pedal(p, sd), pole: [1, 0.2, 0.15] }; arms[sd] = { handW: [48 - 12 * Math.cos(ph), 116, 22], pole: [0, -1, 0.6] }; } return { legs, arms }; } },
  rower: { name: 'Rower', sub: 'Legs, then body, then arms. Reverse to return', work: ['thigh', 'pelvis', 'upper', 'trunk'], phases: ['Drive', 'Return'], loop: true,
    base: { look: 0.2, legs: { ankle: [58, 14, 12], pole: [0, 1, 0.2], footDir: [0.6, 1, 0] }, gear: [['box', { c: [20, 4, 0], h: [80, 4, 10] }], ['box', { c: [66, 14, 0], h: [3, 10, 16] }], ['cable', { anchor: [92, 30, 0], bar: 26 }]] },
    keys: [
      { root: [8, 22], t: 25, arms: { handW: [78, 30, 24], pole: [0, -1, 0.6] } },
      { root: [-26, 22], t: 18, arms: { handW: [44, 32, 24], pole: [0, -1, 0.6] } },
      { root: [-42, 22], t: -22, arms: { handW: [14, 42, 22], pole: [-1, 0, 1] } },
      { root: [-30, 22], t: 22, arms: { handW: [52, 32, 24], pole: [0, -1, 0.6] } },
    ] },
  'ski-erg': { name: 'SkiErg', sub: 'Pull down hard with a hip hinge', work: ['upper', 'trunk', 'fore'], phases: ['Pull', 'Return'], loop: true,
    base: { legs: { ankle: [0, B.ankleH, 14], pole: [1, 0, 0.2] }, gear: [['box', { c: [60, 110, 0], h: [6, 110, 20] }]] },
    keys: [
      { root: [0, PY - 2], t: 4, arms: { upper: [165, 15], fore: [170, 15] } },
      { root: [-12, PY - 12], t: 50, arms: { upper: [10, 12], fore: [8, 12] } },
    ] },
  'stair-climber': { name: 'Stair climber', sub: 'Full steps, hands light on the rails', work: ['thigh', 'pelvis', 'shin'], phases: ['Step', 'Step'], loop: true,
    base: { t: 10, arms: { handW: [30, 100, 26], pole: [0, -1, 0.6] }, gear: [['box', { c: [24, 100, 26], h: [8, 2, 2] }], ['box', { c: [24, 100, -26], h: [8, 2, 2] }]] },
    f: (p) => { const legs = {}; let lo = 1e9; for (const sd of [1, -1]) { const h = 10 + 22 * (0.5 + 0.5 * Math.sin(2 * Math.PI * p + (sd === 1 ? 0 : Math.PI))); legs[sd] = { ankle: [10 + h * 0.3, h, 12], pole: [1, 0, 0.2] }; lo = Math.min(lo, h); } return { legs, root: [-4, lo + PY - B.ankleH - 1] }; } },
  elliptical: { name: 'Elliptical', sub: 'Long smooth strides, push and pull the handles', work: ['thigh', 'pelvis'], phases: ['Stride', 'Stride'], loop: true,
    base: { t: 6, root: [0, PY + 20] },
    f: (p) => { const legs = {}, arms = {}; for (const sd of [1, -1]) { const a = 2 * Math.PI * p + (sd === 1 ? 0 : Math.PI); legs[sd] = { ankle: [6 + 22 * Math.cos(a), 26 + 7 * Math.sin(a), 13], pole: [1, 0, 0.2] }; arms[sd] = { handW: [32 - 12 * Math.cos(a), 110, 24], pole: [0, -1, 0.6] }; } return { legs, arms }; } },
  'jump-rope': { name: 'Jump rope', sub: 'Small hops on the balls of the feet', work: ['shin'], phases: ['Hop', 'Hop'], loop: true,
    base: { t: 3, legs: { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] } },
    f: (p) => { const h = 6 * Math.max(0, Math.sin(2 * Math.PI * p)); return { root: [0, PY - 3 + h], legs: { ankle: [0, B.ankleH + h, 11], toe: [16, 3 + h * 0.4, 11], pole: [1, 0, 0.2] }, arms: { upper: [8, 18], fore: [35 + 15 * Math.cos(2 * Math.PI * p), 45] } }; } },
  'pogo-hop': { name: 'Pogo hops', sub: 'Stiff ankles, quick bounces', work: ['shin'], phases: ['Hop', 'Hop'], loop: true,
    base: { t: 3 }, f: (p) => { const h = 12 * Math.max(0, Math.sin(2 * Math.PI * p)); return { root: [0, PY - 2 + h], legs: { ankle: [0, B.ankleH + h, 12], toe: [16, 3 + h * 0.5, 12], pole: [1, 0, 0.2] }, arms: { upper: [20, 10], fore: [80, 10] } }; } },
  'squat-jump': { name: 'Squat jump', sub: 'Sit back, jump straight up, land soft', work: ['thigh', 'pelvis', 'shin'], phases: ['Jump', 'Land'], loop: true,
    keys: [
      { root: [0, PY - 2], t: 3, legs: { ankle: [0, B.ankleH, 16], toe: [16, 3, 16], pole: [1, 0, 0.3] }, arms: plyoArms(10) },
      { root: [-12, 58], t: 32, legs: { ankle: [0, B.ankleH, 16], toe: [16, 3, 16], pole: [1, 0, 0.3] }, arms: plyoArms(-30) },
      { root: [0, PY + 28], t: 0, legs: { ankle: [2, B.ankleH + 30, 16], toe: [10, 16 + 14, 16], pole: [1, 0, 0.3] }, arms: plyoArms(160) },
    ] },
  'tuck-jump': { name: 'Tuck jump', sub: 'Jump and pull the knees to the chest', work: ['thigh', 'pelvis', 'trunk'], phases: ['Jump', 'Land'], loop: true,
    keys: [
      { root: [0, 80], t: 25, legs: { ankle: [0, B.ankleH, 16], toe: [16, 3, 16], pole: [1, 0, 0.3] }, arms: plyoArms(-20) },
      { root: [0, PY + 30], t: 10, legs: { thigh: [100, 8], shin: [-20, 8], foot: [60, 8] }, arms: plyoArms(70) },
    ] },
  'box-jump': { name: 'Box jump', sub: 'Swing, jump, land soft on the whole foot', work: ['thigh', 'pelvis', 'shin'], phases: ['Jump', 'Step down'], loop: true,
    base: { gear: [['box', { c: [60, 25, 0], h: [22, 25, 30] }]] },
    keys: [
      { root: [0, PY - 2], t: 3, legs: { ankle: [0, B.ankleH, 15], toe: [16, 3, 15], pole: [1, 0, 0.3] }, arms: plyoArms(10) },
      { root: [-12, 64], t: 35, legs: { ankle: [0, B.ankleH, 15], toe: [16, 3, 15], pole: [1, 0, 0.3] }, arms: plyoArms(-35) },
      { root: [30, 118], t: 20, legs: { ankle: [42, 66, 15], toe: [56, 62, 15], pole: [1, 0, 0.3] }, arms: plyoArms(150) },
      { root: [48, 110], t: 30, legs: { ankle: [58, 50 + B.ankleH, 15], toe: [74, 53, 15], pole: [1, 0, 0.3] }, arms: plyoArms(80) },
      { root: [58, 50 + PY - 2], t: 3, legs: { ankle: [58, 50 + B.ankleH, 15], toe: [74, 53, 15], pole: [1, 0, 0.3] }, arms: plyoArms(10) },
    ] },
  'broad-jump': { name: 'Broad jump', sub: 'Swing the arms, jump forward, stick the landing', work: ['thigh', 'pelvis', 'shin'], phases: ['Jump', 'Land'], loop: true,
    keys: [
      { root: [-40, PY - 2], t: 3, legs: { ankle: [-40, B.ankleH, 15], toe: [-24, 3, 15], pole: [1, 0, 0.3] }, arms: plyoArms(10) },
      { root: [-52, 62], t: 40, legs: { ankle: [-40, B.ankleH, 15], toe: [-24, 3, 15], pole: [1, 0, 0.3] }, arms: plyoArms(-40) },
      { root: [0, 104], t: 25, legs: { thigh: [40, 6], shin: [-10, 6], foot: [70, 6] }, arms: plyoArms(150) },
      { root: [30, 62], t: 40, legs: { ankle: [44, B.ankleH, 15], toe: [60, 3, 15], pole: [1, 0, 0.3] }, arms: plyoArms(60) },
    ] },
  'lateral-bound': { name: 'Lateral bound', sub: 'Push off sideways, land on the other leg', work: ['pelvis', 'thigh'], phases: ['Bound', 'Bound'], loop: true,
    base: { t: 22, look: 0.3 },
    keys: [
      { root: [0, 70, 30], legs: { 1: { ankle: [2, B.ankleH, 34], pole: [1, 0, 0.1] }, [-1]: { thigh: [20, -8], shin: [-50, -8], foot: [30, -8] } }, arms: { 1: plyoArms(-20), [-1]: plyoArms(60) } },
      { root: [0, 92, 0], legs: { thigh: [20, 10], shin: [-20, 10], foot: [60, 10] }, arms: plyoArms(20) },
      { root: [0, 70, -30], legs: { [-1]: { ankle: [2, B.ankleH, 34], pole: [1, 0, 0.1] }, 1: { thigh: [20, -8], shin: [-50, -8], foot: [30, -8] } }, arms: { [-1]: plyoArms(-20), 1: plyoArms(60) } },
      { root: [0, 92, 0], legs: { thigh: [20, 10], shin: [-20, 10], foot: [60, 10] }, arms: plyoArms(20) },
    ] },
  'jumping-jack': { name: 'Jumping jacks', sub: 'Feet out as the arms go up', work: ['shin', 'shoulders'], phases: ['Out', 'In'], loop: true,
    keys: [
      { root: [0, PY - 1], t: 2, legs: { ankle: [0, B.ankleH, 10], toe: [16, 3, 10], pole: [1, 0, 0.2] }, arms: { upper: [0, 8], fore: [0, 8] } },
      { root: [0, PY - 3], t: 2, legs: { ankle: [0, B.ankleH, 40], toe: [14, 3, 46], pole: [1, 0, 0.6] }, arms: { upper: [0, 170], fore: [0, 175] } },
    ] },
  'high-knees': { name: 'High knees', sub: 'Knees to hip height, quick feet', work: ['pelvis', 'thigh', 'shin'], phases: ['Step', 'Step'], loop: true,
    f: (p) => { const g = gait(p, { lift: 92, hipFwd: -4, knee: 95, k0: 4, kPh: -1.57, arm: 40, elbow: 85, t: 2 }); return g; } },
  'butt-kick': { name: 'Butt kicks', sub: 'Heels up to the glutes, quick feet', work: ['thigh', 'shin'], phases: ['Kick', 'Kick'], loop: true,
    f: (p) => gait(p, { amp: 8, hipFwd: 0, knee: 130, k0: 5, kPh: 0, arm: 35, elbow: 85, t: 6 }) },
  'a-skip': { name: 'A-skip', sub: 'Drive one knee up, quick step down', work: ['pelvis', 'shin'], phases: ['Skip', 'Skip'], loop: true,
    f: (p) => gait(p, { lift: 80, hipFwd: -2, knee: 85, k0: 4, kPh: -1.57, arm: 45, elbow: 85, t: 4, air: 5 }) },
  carioca: { name: 'Carioca', sub: 'Step sideways, crossing in front then behind', work: ['pelvis', 'thigh'], phases: ['Cross', 'Cross'], loop: true,
    base: { root: [0, PY - 4], t: 6, arms: { upper: [10, 40], fore: [40, 40] } },
    f: (p) => { const w = wave(p); return { twist: 25 * w, legs: { 1: { ankle: [10 * w, B.ankleH, 12 - 26 * Math.max(0, w)], pole: [1, 0, 0.2] }, [-1]: { ankle: [-10 * w, B.ankleH, 12 - 26 * Math.max(0, -w)], pole: [1, 0, 0.2] } } }; } },
  'skater-jump': { name: 'Skater jump', sub: 'Leap side to side, back leg swings behind', work: ['pelvis', 'thigh'], phases: ['Leap', 'Leap'], loop: true,
    base: { t: 40, look: 0.4 },
    keys: [
      { root: [0, 66, 34], legs: { 1: { ankle: [4, B.ankleH, 40], pole: [1, 0, 0.1] }, [-1]: { thigh: [-30, -30], shin: [-70, -30], foot: [10, -30] } }, arms: { 1: plyoArms(40), [-1]: plyoArms(-10) }, twist: -20 },
      { root: [0, 66, -34], legs: { [-1]: { ankle: [4, B.ankleH, 40], pole: [1, 0, 0.1] }, 1: { thigh: [-30, -30], shin: [-70, -30], foot: [10, -30] } }, arms: { [-1]: plyoArms(40), 1: plyoArms(-10) }, twist: 20 },
    ] },
  'mountain-climber': { name: 'Mountain climbers', sub: 'Hips low, drive the knees in turn', work: ['trunk', 'pelvis'], phases: ['Drive', 'Drive'], loop: true,
    base: { t: 70, look: 0.6, sh: [0, 64], arms: { handW: [6, 4, 18], pole: [-1, 0, 0] } },
    // The foot leaves the floor gently, lifts a little on the way in and stops under the hips, clear of the floor.
    f: (p) => {
      const legs = {};
      for (const sd of [1, -1]) {
        const s = Math.max(0, Math.sin(2 * Math.PI * p + (sd === 1 ? 0 : Math.PI))), w = s * s * (3 - 2 * s), up = [0, 8 * Math.sin(Math.PI * w), 0];
        legs[sd] = { ankle: add(lerp([-126, 10.8, 14], [-44, 14, 16], w), up), toe: add(lerp([-129, 2, 14], [-50, 6, 16], w), up), pole: lerp([0, -1, 0], [1, -0.3, 0], w) };
      }
      return { legs };
    } },
  'bear-crawl': { name: 'Bear crawl', sub: 'Knees just off the floor, opposite hand and foot move', work: ['trunk', 'shoulders', 'thigh'], phases: ['Step', 'Step'], loop: true,
    base: { root: [0, 56], t: 82, look: 0.6 },
    f: (p) => { const legs = {}, arms = {}; for (const sd of [1, -1]) { const ph = 2 * Math.PI * p + (sd === 1 ? 0 : Math.PI), x = 8 * Math.sin(ph), up = 5 * Math.max(0, Math.cos(ph)); legs[sd] = { ankle: [-20 + x, B.ankleH + up, 14], toe: [-6 + x, 3 + up, 14], pole: [1, 0, 0.2] }; arms[sd] = { handW: [48 - x, 4 + up, 18], pole: [-1, 0, 0] }; } return { legs, arms }; } },
  burpee: { name: 'Burpee', sub: 'Squat, kick back, chest down, jump up', work: ['thigh', 'trunk', 'upper'], phases: ['Down', 'Up'], loop: true,
    keys: [
      { root: [0, PY - 1], t: 3, legs: { ankle: [0, B.ankleH, 14], toe: [16, 3, 14], pole: [1, 0, 0.3] }, arms: plyoArms(10) },
      { root: [-6, 48], t: 70, legs: { ankle: [0, B.ankleH, 14], toe: [16, 3, 14], pole: [1, 0.4, 0.3] }, arms: { handW: [44, 4, 20], pole: [-1, 0, 0.2] } },
      { sh: [48, 54], t: 72, legs: { ankle: [-74, 10.8, 14], toe: [-77, 2, 14], pole: [0, -1, 0] }, arms: { handW: [44, 4, 20], pole: [-1, 0, 0.2] } },
      { sh: [52, 16], t: 88, legs: { ankle: [-74, 10.8, 14], toe: [-77, 2, 14], pole: [0, -1, 0] }, arms: { handW: [44, 4, 20], pole: [-1, 0, 0.6] } },
      { root: [-6, 48], t: 70, legs: { ankle: [0, B.ankleH, 14], toe: [16, 3, 14], pole: [1, 0.4, 0.3] }, arms: { handW: [44, 4, 20], pole: [-1, 0, 0.2] } },
      { root: [0, PY + 22], t: 0, legs: { ankle: [0, B.ankleH + 24, 14], toe: [10, 3 + 14, 14], pole: [1, 0, 0.3] }, arms: { upper: [170, 12], fore: [175, 12] } },
    ] },
  'kb-swing': { name: 'Kettlebell swing', sub: 'Snap the hips, arms just guide the bell', work: ['pelvis', 'thigh', 'trunk'], phases: ['Swing', 'Back'], loop: true,
    base: { legs: { ankle: [0, B.ankleH, 20], pole: [1, 0, 0.35], out: 15 }, look: 0.4 },
    keys: [{ root: [-20, PY - 14], t: 62, arms: { upper: [-6, 4], fore: [-6, 4] } }, { root: [0, PY - 1], t: -2, arms: { upper: [90, 4], fore: [90, 4] } }] },
  thruster: { name: 'Thruster', sub: 'Front squat, then drive the weight overhead', work: ['thigh', 'pelvis', 'shoulders'], phases: ['Down', 'Up'], loop: true,
    base: { legs: squatLegs(), look: 0.2 },
    keys: [
      { root: [0, PY - 1], t: 2, arms: { hand: [4, 62, 14], pole: [0, -1, 1] } },
      { root: [0, PY - 1], t: 2, arms: { hand: [14, 2, 16], pole: [0.6, -1, 0.6] } },
      { root: [-12, 52], t: 24, arms: { hand: [14, 2, 16], pole: [0.6, -1, 0.6] } },
    ] },
  'wall-ball': { name: 'Wall ball', sub: 'Squat with the ball, drive up and throw high', work: ['thigh', 'pelvis', 'shoulders'], phases: ['Down', 'Throw'], loop: true,
    base: { legs: squatLegs(), look: 0.35, gear: [['ball', { at: 'hands', d: [8, 0, 0], r: 12, col: '#5c5f66', bias: 200 }], ['box', { c: [80, 150, 0], h: [3, 150, 60], bias: -600 }]] },
    keys: [
      { root: [0, PY - 1], t: 2, arms: { hand: [24, 6, 10], pole: [0, -1, 1] } },
      { root: [-12, 52], t: 26, arms: { hand: [24, 6, 10], pole: [0, -1, 1] } },
      { root: [0, PY - 1], t: 0, arms: { hand: [20, 70, 12], pole: [0, -1, 1] } },
    ] },
  'ball-slam': { name: 'Medicine ball slam', sub: 'Reach tall, then slam the ball down hard', work: ['upper', 'trunk', 'pelvis'], phases: ['Slam', 'Lift'], loop: true,
    base: { legs: squatLegs(18, 12), look: 0.5, gear: [['ball', { at: 'hands', d: [8, 0, 0], r: 12, col: '#5c5f66', bias: 200 }]] },
    keys: [{ root: [0, PY - 1], t: 0, arms: { hand: [8, 72, 12], pole: [0, -1, 1] } }, { root: [-16, 62], t: 62, arms: { hand: [40, -30, 12], pole: [0, -1, 1] } }] },
  'battle-ropes': { name: 'Battle ropes', sub: 'Quarter squat, fast alternating waves', work: ['shoulders', 'fore', 'trunk'], phases: ['Wave', 'Wave'], loop: true,
    base: { root: [-8, PY - 12], t: 14, legs: squatLegs(20, 12), gear: [['band', { from: 'hands' }]] },
    f: (p) => { const arms = {}; for (const sd of [1, -1]) { const w = Math.sin(2 * Math.PI * 2 * p + (sd === 1 ? 0 : Math.PI)); arms[sd] = { hand: [40, -28 + 16 * w, 16], pole: [0, -1, 1] }; } return { arms }; } },
  'bench-dip': { name: 'Bench dip', sub: 'Hands on the bench, lower until the elbows bend 90 degrees', work: ['fore', 'shoulders'], phases: ['Down', 'Up'],
    base: { t: -4, look: 0.2, legs: { ankle: [70, B.ankleH, 14], pole: [0, 1, 0.2] }, arms: { handW: [-14, 46, 20], pole: [-1, 0, 0.2] }, gear: [['box', { c: [-30, 22, 0], h: [22, 22, 30] }]] },
    a: { root: [6, 57] }, b: { root: [4, 35] } },
  'knee-pushup': { name: 'Pushup on knees', sub: 'Body straight from knees to head', work: ['trunk', 'upper', 'shoulders'], phases: ['Down', 'Up'],
    base: { look: 0.6, legs: { thigh: [-60, 3], shin: [-90, 3], foot: [-80, 3] }, arms: { handW: [32, 3, 24], pole: [-0.3, -1, 0.8] } },
    a: { sh: [30, 67], t: 55 }, b: { sh: [37, 20], t: 78 } },
  inchworm: { name: 'Inchworm', sub: 'Fold down, walk the hands out to a plank, walk back', work: ['thigh', 'trunk', 'shoulders'], phases: ['Out', 'Back'], loop: true,
    base: { look: 0.6 },
    keys: [
      { root: [-4, PY - 1], t: 2, legs: { ankle: [0, B.ankleH, 12], toe: [16, 3, 12], pole: [1, 0, 0.1] }, arms: { handW: [2, 80, 22], pole: [-1, 0, 0.3] } },
      { root: [-16, PY - 8], t: 118, legs: { ankle: [0, B.ankleH, 12], toe: [16, 3, 12], pole: [1, 0, 0.1] }, arms: { handW: [28, 4, 18], pole: [-1, 0, 0] } },
      { root: [-6, PY - 26], t: 100, legs: { ankle: [0, B.ankleH, 12], toe: [12, 2, 12], pole: [1, 0, 0.1] }, arms: { handW: [80, 4, 18], pole: [-1, 0, 0] } },
      { root: [10, 40], t: 74, legs: { ankle: [-4, 10.8, 12], toe: [-1, 2, 12], pole: [0, -1, 0] }, arms: { handW: [112, 4, 18], pole: [-1, 0, 0] } },
    ] },
});

// ---------- More movements: warm-ups, stretches and foam rolling ----------
// Lying on the left side: posed face up, then turned about the body's long axis so the right side is on top.
const SIDE = { root: [0, 30], t: -90, look: 0, spin: { axis: [1, 0, 0], deg: -90, about: [0, 30, 0] }, ground: 0 };
const KNEEL = (front = 40) => ({ root: [0, 52], t: 0, legs: { 1: { ankle: [front, B.ankleH, 13], pole: [1, 0, 0.2] }, [-1]: { thigh: [-15, 3], shin: [-88, 3], foot: [-80, 3] } } });
const SIT = { root: [0, 12], look: 0.3, legs: { thigh: [88, 4], shin: [88, 4], foot: [178, 4] } };
const LUNGE_LOW = { root: [0, 46], t: 55, look: 0.5, legs: { 1: { ankle: [55, B.ankleH, 16], pole: [1, 0, 0.3] }, [-1]: { ankle: [-74, 10.8, 12], toe: [-77, 2, 12], pole: [0, -1, 0] } } };
const ONE_LEG = { ankle: [0, B.ankleH, 11], pole: [1, 0, 0.2] };
const ROLLER = (x, y = 8, z = 0, r = 8) => ['rod', { a: [x, y, z - 24], b: [x, y, z + 24], r, col: '#6e7178', bias: -300 }];
const WALL = (x) => ['box', { c: [x, 110, 0], h: [3, 110, 60], bias: -600 }];
const STRAIGHT = { upper: [0, 8], fore: [0, 8] };
const QLEG = QUAD.legs, QARM = QUAD.arms;
const LEG_DOWN = { thigh: [0, 3], shin: [0, 3], foot: [90, 3] };
const LEG_FLAT = { thigh: [90, 3], shin: [90, 3], foot: [180, 3] };
Object.assign(MOVES, {
  'leg-swing': { name: 'Leg swings', sub: 'Swing one leg forward and back, hand on a wall', work: ['pelvis', 'thigh'], phases: ['Swing', 'Swing'], loop: true,
    base: { root: [0, PY - 2], t: 2, arms: { 1: { upper: [10, 10], fore: [20, 10] }, [-1]: { handW: [6, 120, -50], pole: [0, -1, -0.5] } } },
    f: (p) => { const th = 40 * wave(p); return { legs: { 1: { thigh: [th, 4], shin: [th - 6, 4], foot: [th + 84, 4] }, [-1]: ONE_LEG } }; } },
  'arm-circle': { name: 'Arm circles', sub: 'Arms out to the sides, small circles', work: ['shoulders'], phases: ['Circle', 'Circle'], loop: true,
    base: STANDING, f: (p) => { const a = 2 * Math.PI * p, v = [90 + 14 * Math.sin(a), 84 + 14 * Math.cos(a)]; return { arms: { upper: v, fore: v } }; } },
  'pull-apart': { name: 'Band pull-apart', sub: 'Arms straight, pull the band to the chest', work: ['shoulders', 'upper'], phases: ['Apart', 'In'],
    base: { ...STANDING, gear: [['band', { from: 'hands' }]] }, a: { arms: { upper: [90, 8], fore: [90, 8] } }, b: { arms: { upper: [90, 77], fore: [90, 77] } } },
  'scap-pushup': { name: 'Scapular pushup', sub: 'Arms straight, let the chest sink, then push it away', work: ['upper', 'shoulders'], phases: ['Down', 'Up'],
    base: { t: 70, look: 0.6, legs: { ankle: [-126, 10.8, 16], toe: [-129, 2, 16], pole: [0, -1, 0] }, arms: { handW: [6, 4, 18], pole: [-1, 0, 0] } }, a: { sh: [0, 64] }, b: { sh: [0, 58] } },
  'external-rotation': { name: 'External rotation', sub: 'Elbow at the side, turn the hand out', work: ['shoulders'], phases: ['Out', 'In'],
    base: { ...STANDING }, a: { arms: { 1: { upper: [0, 4], fore: [90, -15] }, [-1]: STRAIGHT } }, b: { arms: { 1: { upper: [0, 4], fore: [90, 70] }, [-1]: STRAIGHT } } },
  'spanish-squat': { name: 'Spanish squat hold', sub: 'Band behind the knees, shins upright, sit back', work: ['thigh'], phases: ['Hold', 'Hold'],
    base: { root: [-30, 60], t: 6, legs: { ankle: [0, B.ankleH, 16], pole: [1, 0, 0.3] }, arms: { upper: [90, 6], fore: [90, 6] }, gear: [['band', { a: [6, 52, -24], b: [70, 52, -24] }], ['band', { a: [6, 52, 24], b: [70, 52, 24] }], ['box', { c: [72, 52, 0], h: [3, 52, 30] }]] }, a: {}, b: {} },
  tke: { name: 'Terminal knee extension', sub: 'Band behind the knee, straighten it fully', work: ['thigh'], phases: ['Straighten', 'Bend'],
    base: { t: 4, arms: STRAIGHT, legs: { 1: { ankle: [30, B.ankleH, 13], pole: [1, 0, 0.2] }, [-1]: { ankle: [-12, B.ankleH, 12], toe: [4, 3, 12], pole: [1, 0, 0.2] } }, gear: [['band', { a: [26, 50, 13], b: [90, 50, 13] }], ['box', { c: [92, 50, 0], h: [3, 50, 20] }]] },
    a: { root: [12, PY - 10] }, b: { root: [6, PY - 3] } },
  clamshell: { name: 'Clamshell', sub: 'On your side, feet together, open the top knee', work: ['pelvis'], phases: ['Open', 'Close'],
    base: { ...SIDE, arms: { upper: [100, 0], fore: [100, 0] } },
    a: { legs: { 1: { thigh: [135, 0], shin: [45, 0], foot: [135, 0] }, [-1]: { thigh: [135, 0], shin: [45, 0], foot: [135, 0] } } },
    b: { legs: { 1: { thigh: [135, 42], shin: [45, 0], foot: [135, 0] }, [-1]: { thigh: [135, 0], shin: [45, 0], foot: [135, 0] } } } },
  'side-abduction': { name: 'Side-lying hip abduction', sub: 'On your side, lift the top leg', work: ['pelvis'], phases: ['Up', 'Down'],
    base: { ...SIDE, arms: { upper: [100, 0], fore: [100, 0] } },
    a: { legs: { 1: LEG_FLAT, [-1]: LEG_FLAT } }, b: { legs: { 1: { thigh: [90, 38], shin: [90, 38], foot: [180, 38] }, [-1]: LEG_FLAT } } },
  'side-adduction': { name: 'Side-lying hip adduction', sub: 'Top foot in front, lift the bottom leg', work: ['thigh'], phases: ['Up', 'Down'],
    base: { ...SIDE, arms: { upper: [100, 0], fore: [100, 0] } },
    a: { legs: { 1: { thigh: [140, -15], shin: [50, -15], foot: [140, -15] }, [-1]: LEG_FLAT } },
    b: { legs: { 1: { thigh: [140, -15], shin: [50, -15], foot: [140, -15] }, [-1]: { thigh: [90, -22], shin: [90, -22], foot: [180, -22] } } } },
  'wrist-work': { name: 'Wrist work', sub: 'Forearm on the thigh, move only the hand', work: ['fore'], phases: ['Up', 'Down'],
    base: { ...seated(47), t: 25, gear: seat(47, false) }, a: { arms: { upper: [25, 6], fore: [85, 4] } }, b: { arms: { upper: [25, 6], fore: [95, 4] } } },
  'forearm-stretch': { name: 'Forearm stretch', sub: 'Arm straight, pull the fingers back gently', work: ['fore'], phases: ['Hold', 'Hold'],
    base: { ...STANDING, arms: { 1: { upper: [90, 0], fore: [90, 0] }, [-1]: { hand: [62, -2, -16], pole: [0, -1, 1] } } }, a: {}, b: {} },
  'quad-rock': { name: 'Rocking on all fours', sub: 'Shift forward and back over the hands', work: ['fore', 'shoulders'], phases: ['Forward', 'Back'],
    base: { ...QUAD }, a: { root: [-4, 49] }, b: { root: [10, 49] } },
  'chin-tuck': { name: 'Chin tuck', sub: 'Draw the chin straight back', work: ['shoulders'], phases: ['Back', 'Relax'], base: { ...STANDING, arms: STRAIGHT }, a: { look: 0.3 }, b: { look: -0.15 } },
  'band-walk': { name: 'Lateral band walk', sub: 'Quarter squat, small steps to the side', work: ['pelvis'], phases: ['Step', 'Step'], loop: true,
    base: { t: 18, arms: { upper: [40, 10], fore: [80, 10] } },
    f: (p) => { const w = wave(p); return { root: [-8, PY - 12, 6 * w], legs: { 1: { ankle: [0, B.ankleH, 22 + 8 * w], pole: [1, 0, 0.4] }, [-1]: { ankle: [0, B.ankleH, 22 - 8 * w], pole: [1, 0, 0.4] } } }; } },
  hang: { name: 'Hang', sub: 'Hang from the bar, then pull the shoulders down', work: ['upper', 'fore'], phases: ['Down', 'Up'],
    base: { t: 0, look: 0.1, legs: { thigh: [3, 3], shin: [3, 3], foot: [93, 3] }, arms: { handW: [2, 228, 30], pole: [-0.2, 0, 1] }, gear: [['rod', { a: [2, 230, -70], b: [2, 230, 70], r: 1.6 }]] },
    a: { sh: [0, 163] }, b: { sh: [0, 169] } },
  'hip-circle': { name: 'Hip circles', sub: 'Hands on the hips, draw big circles', work: ['pelvis'], phases: ['Circle', 'Circle'], loop: true,
    base: { t: 2, legs: { ankle: [0, B.ankleH, 18], pole: [1, 0, 0.3] }, arms: { hand: [-2, -42, 10], pole: [-1, 0, 1] } },
    f: (p) => { const a = 2 * Math.PI * p; return { root: [5 * Math.cos(a), PY - 4, 5 * Math.sin(a)], t: 2 - 6 * Math.cos(a), bend: -6 * Math.sin(a) }; } },
  'hip-car': { name: 'Hip CARs', sub: 'Knee up, out and around in a slow circle', work: ['pelvis'], phases: ['Circle', 'Circle'], loop: true,
    base: { root: [0, PY - 2], t: 4, arms: { 1: { upper: [20, 40], fore: [30, 40] }, [-1]: { handW: [6, 120, -50], pole: [0, -1, -0.5] } } },
    f: (p) => { const a = 2 * Math.PI * p, fl = 55 + 35 * Math.cos(a), out = 35 + 35 * Math.sin(a); return { legs: { 1: { thigh: [fl, out], shin: [fl - 90, out], foot: [fl, out] }, [-1]: ONE_LEG } }; } },
  'shoulder-car': { name: 'Shoulder CARs', sub: 'One arm, slow full circle, ribs still', work: ['shoulders'], phases: ['Circle', 'Circle'], loop: true,
    base: { ...STANDING }, f: (p) => { const a = 2 * Math.PI * p, v = [90 - 90 * Math.cos(a), 10 + 25 * Math.sin(a)]; return { arms: { 1: { upper: v, fore: v }, [-1]: STRAIGHT } }; } },
  'ankle-rock': { name: 'Ankle rocks', sub: 'Half kneeling, drive the knee over the toes, heel down', work: ['shin'], phases: ['Forward', 'Back'],
    base: { ...KNEEL(34), arms: { upper: [30, 10], fore: [70, 10] } }, a: { root: [0, 52] }, b: { root: [12, 50] } },
  'ankle-circle': { name: 'Ankle circles', sub: 'Draw slow circles with the foot', work: ['shin'], phases: ['Circle', 'Circle'], loop: true,
    base: { root: [0, 57], t: 0, arms: { upper: [10, 10], fore: [30, 10] }, gear: seat(47) },
    f: (p) => { const a = 2 * Math.PI * p; return { legs: { 1: { thigh: [80, 5], shin: [55, 5], foot: [145 + 18 * Math.cos(a), 5 + 18 * Math.sin(a)] }, [-1]: { ankle: [40, B.ankleH, 18], pole: [0.3, 1, 0.3] } } }; } },
  'open-book': { name: 'Open book', sub: 'On your side, knees bent, open the top arm across', work: ['upper', 'trunk'], phases: ['Open', 'Close'],
    base: { ...SIDE, legs: { thigh: [135, 0], shin: [45, 0], foot: [135, 0] } },
    a: { twist: 0, arms: { 1: { upper: [90, -20], fore: [90, -20] }, [-1]: { upper: [90, 0], fore: [90, 0] } } },
    b: { twist: 40, arms: { 1: { upper: [90, 100], fore: [90, 100] }, [-1]: { upper: [90, 0], fore: [90, 0] } } } },
  'knee-hug': { name: 'Knee hug', sub: 'Pull one knee to the chest, stand tall', work: ['pelvis'], phases: ['Up', 'Down'],
    base: { root: [0, PY - 2], t: 2 },
    a: { legs: { 1: LEG_DOWN, [-1]: ONE_LEG }, arms: { upper: [0, 8], fore: [0, -20] } },
    b: { legs: { 1: { thigh: [125, 4], shin: [-5, 4], foot: [70, 4] }, [-1]: ONE_LEG }, arms: { upper: [55, 12], fore: [110, -20] } } },
  dislocate: { name: 'Band pass-through', sub: 'Arms straight and wide, over the head and back', work: ['shoulders'], phases: ['Over', 'Back'],
    base: { ...STANDING, gear: [['band', { from: 'hands' }]] }, a: { arms: { upper: [10, 45], fore: [10, 45] } }, b: { arms: { upper: [205, 45], fore: [205, 45] } } },
  'wall-slide': { name: 'Wall slides', sub: 'Back and arms on the wall, slide the arms up', work: ['shoulders', 'upper'], phases: ['Up', 'Down'],
    base: { root: [6, PY - 4], t: 0, look: 0.1, legs: { ankle: [16, B.ankleH, 14], pole: [1, 0, 0.2] }, gear: [WALL(-14)] },
    a: { arms: { upper: [0, 88], fore: [180, 20] } }, b: { arms: { upper: [150, 40], fore: [160, 30] } } },
  ytw: { name: 'Prone Y-T-W', sub: 'Face down, lift the arms in a Y, a T, then a W', work: ['shoulders', 'upper'], phases: ['Lift', 'Lift'], loop: true,
    base: { ...FLOOR_DOWN, look: 0.2 },
    keys: [{ arms: { upper: [195, 35], fore: [195, 35] } }, { arms: { upper: [-90, 78], fore: [-90, 78] } }, { arms: { upper: [-30, 55], fore: [205, 25] } }] },
  'arm-open': { name: 'Arms open', sub: 'Arms forward, then open wide and squeeze the shoulder blades', work: ['upper', 'shoulders'], phases: ['Open', 'In'], loop: true,
    base: STANDING, keys: [{ arms: { upper: [90, -20], fore: [90, -20] } }, { arms: { upper: [90, 105], fore: [90, 105] } }] },
  'scap-squeeze': { name: 'Shoulder blade squeeze', sub: 'Elbows bent, pull them back and together', work: ['upper'], phases: ['Squeeze', 'Relax'],
    base: STANDING, a: { arms: { upper: [-10, 15], fore: [80, 10] } }, b: { arms: { upper: [-45, 22], fore: [60, 15] } } },
  'thread-needle': { name: 'Thread the needle', sub: 'On all fours, reach one arm under and turn', work: ['upper', 'trunk'], phases: ['Under', 'Open'],
    base: { ...QUAD, legs: QLEG },
    a: { twist: 0, arms: { 1: { upper: [110, 0], fore: [110, 0] }, [-1]: QARM } },
    b: { twist: -55, arms: { 1: { upper: [95, -75], fore: [95, -75] }, [-1]: QARM } } },
  'reach-open': { name: 'Reach and open', sub: 'On all fours, turn and reach one arm to the ceiling', work: ['upper', 'trunk'], phases: ['Open', 'Close'],
    base: { ...QUAD, legs: QLEG },
    a: { twist: 0, arms: { 1: { upper: [90, 10], fore: [150, 10] }, [-1]: QARM } }, b: { twist: 55, arms: { 1: { upper: [90, 90], fore: [90, 90] }, [-1]: QARM } } },
  'lunge-reach': { name: 'Lunge with reach', sub: 'Deep lunge, hand inside the foot, turn and reach up', work: ['pelvis', 'thigh', 'trunk'], phases: ['Reach', 'Down'],
    base: { ...LUNGE_LOW },
    a: { twist: 0, arms: { 1: { handW: [56, 4, -2], pole: [0, 0, 1] }, [-1]: { handW: [56, 4, 20], pole: [0, 0, 1] } } },
    b: { twist: 70, arms: { 1: { upper: [90, 88], fore: [90, 88] }, [-1]: { handW: [56, 4, 20], pole: [0, 0, 1] } } } },
  'lunge-twist': { name: 'Lunge with twist', sub: 'Lunge, then turn the chest over the front leg', work: ['thigh', 'trunk'], phases: ['Turn', 'Back'],
    base: { root: [0, 54], t: 2, legs: { 1: { ankle: [40, B.ankleH, 13], pole: [1, 0, 0.2] }, [-1]: { thigh: [-18, 3], shin: [-82, 3], foot: [-60, 3] } }, arms: { upper: [90, 0], fore: [90, 0] } },
    a: { twist: 0 }, b: { twist: 50 } },
  'hip-airplane': { name: 'Hip airplane', sub: 'Hinge on one leg, turn the hips open and back', work: ['pelvis'], phases: ['Open', 'Close'],
    base: { root: [-12, PY - 8], t: 70, look: 0.4, arms: { upper: [70, 70], fore: [70, 70] }, legs: { 1: { ankle: [2, B.ankleH, 10], pole: [1, 0, 0.1] }, [-1]: { thigh: [-80, 3], shin: [-84, 3], foot: [4, 3] } } },
    a: { twist: 0 }, b: { twist: -40 } },
  'leg-cradle': { name: 'Leg cradle', sub: 'Lift the shin across, hug it to the chest', work: ['pelvis'], phases: ['Up', 'Down'],
    base: { root: [0, PY - 2], t: 4 },
    a: { legs: { 1: LEG_DOWN, [-1]: ONE_LEG }, arms: { upper: [0, 8], fore: [0, -20] } },
    b: { legs: { 1: { thigh: [95, 30], shin: [80, -70], foot: [150, -40] }, [-1]: ONE_LEG }, arms: { upper: [60, 10], fore: [110, -30] } } },
  'toy-soldier': { name: 'Straight-leg kicks', sub: 'Kick one straight leg up, reach the opposite hand', work: ['thigh', 'pelvis'], phases: ['Kick', 'Kick'], loop: true,
    base: { root: [0, PY - 2], t: 4 },
    keys: [
      { legs: { 1: { thigh: [80, 3], shin: [80, 3], foot: [170, 3] }, [-1]: LEG_DOWN }, arms: { 1: STRAIGHT, [-1]: { upper: [100, -15], fore: [100, -15] } } },
      { legs: { 1: LEG_DOWN, [-1]: LEG_DOWN }, arms: { 1: STRAIGHT, [-1]: STRAIGHT } },
      { legs: { [-1]: { thigh: [80, 3], shin: [80, 3], foot: [170, 3] }, 1: LEG_DOWN }, arms: { [-1]: STRAIGHT, 1: { upper: [100, -15], fore: [100, -15] } } },
      { legs: { 1: LEG_DOWN, [-1]: LEG_DOWN }, arms: { 1: STRAIGHT, [-1]: STRAIGHT } },
    ] },
  neck: { name: 'Neck mobility', sub: 'Slow, gentle range in every direction', work: ['shoulders'], phases: ['Move', 'Move'], loop: true,
    base: { ...STANDING, arms: STRAIGHT }, f: (p) => ({ look: 0.15 + 0.45 * Math.cos(2 * Math.PI * p), shrug: 1 + Math.sin(2 * Math.PI * p) }) },
  'cuban-rotation': { name: 'Cuban rotation', sub: 'Elbows out at shoulder height, turn the forearms up', work: ['shoulders'], phases: ['Up', 'Down'],
    base: STANDING, a: { arms: { upper: [20, 85], fore: [0, 30] } }, b: { arms: { upper: [20, 85], fore: [180, 30] } } },
  'squat-reach': { name: 'Squat with rotation', sub: 'Deep squat, turn and reach one arm up', work: ['thigh', 'trunk'], phases: ['Reach', 'Back'],
    base: { root: [-14, 50], t: 30, legs: squatLegs() },
    a: { twist: 0, arms: { 1: { upper: [88, 6], fore: [90, 4] }, [-1]: { upper: [88, 6], fore: [90, 4] } } },
    b: { twist: 50, arms: { 1: { upper: [90, 88], fore: [90, 88] }, [-1]: { upper: [70, -10], fore: [80, -20] } } } },
  'roller-extension': { name: 'Upper-back extension', sub: 'Roller under the upper back, extend over it', work: ['upper', 'trunk'], phases: ['Over', 'Up'],
    base: { root: [0, 13], look: 0.3, legs: { ankle: [38, B.ankleH, 14], pole: [0, 1, 0.25] }, arms: BEHIND_HEAD, gear: [ROLLER(-34)] }, a: { t: -50 }, b: { t: -69 } },
  'kneel-sink': { name: 'Kneeling bench stretch', sub: 'Elbows on the bench, sink the chest', work: ['upper', 'trunk'], phases: ['Sink', 'Up'],
    base: { root: [0, 49], look: 0.4, legs: QLEG, arms: { upper: [170, 14], fore: [250, 14] }, gear: [['box', { c: [85, 21, 0], h: [22, 21, 30] }]] }, a: { t: 75 }, b: { t: 100 } },
  'couch-stretch': { name: 'Couch stretch', sub: 'Back shin up the wall, hips forward', work: ['pelvis', 'thigh'], phases: ['Hold', 'Hold'],
    base: { t: 2, look: 0.2, arms: { upper: [10, 10], fore: [40, 10] }, legs: { 1: { ankle: [44, B.ankleH, 13], pole: [1, 0, 0.2] }, [-1]: { thigh: [-10, 3], shin: [-176, 3], foot: [-176, 3] } }, gear: [WALL(-22)] },
    a: { root: [0, 49] }, b: { root: [6, 48] } },
  'kneel-hip-flexor': { name: 'Half-kneeling hip flexor stretch', sub: 'Tuck the hips, shift forward', work: ['pelvis', 'thigh'], phases: ['Forward', 'Back'],
    base: { ...KNEEL(44), arms: { hand: [-2, -42, 10], pole: [-1, 0, 1] } }, a: { root: [0, 52] }, b: { root: [12, 50] } },
  'seated-fold': { name: 'Seated forward fold', sub: 'Legs straight, reach for the toes', work: ['thigh'], phases: ['Fold', 'Up'],
    base: { ...SIT }, a: { t: -8, arms: { upper: [60, 10], fore: [60, 10] } }, b: { t: 55, arms: { upper: [100, 8], fore: [100, 8] } } },
  'lying-hamstring': { name: 'Lying hamstring stretch', sub: 'Pull one straight leg up', work: ['thigh'], phases: ['Up', 'Down'],
    base: { root: [0, 11], t: -90, look: 0.3, arms: { upper: [95, 12], fore: [130, 12] } },
    a: { legs: { 1: { thigh: [140, 3], shin: [140, 3], foot: [230, 3] }, [-1]: LEG_FLAT } },
    b: { legs: { 1: { thigh: [175, 3], shin: [175, 3], foot: [265, 3] }, [-1]: LEG_FLAT } } },
  pigeon: { name: 'Pigeon stretch', sub: 'Front shin across, back leg long, fold forward', work: ['pelvis'], phases: ['Fold', 'Up'],
    base: { root: [0, 26], look: 0.5, legs: { 1: { thigh: [80, -15], shin: [80, -85], foot: [170, -60] }, [-1]: { thigh: [-73, 3], shin: [-76, 3], foot: [-10, 3] } }, ground: 0 },
    a: { t: 15, arms: { handW: [34, 4, 22], pole: [-1, 0, 0.3] } }, b: { t: 75, arms: { handW: [80, 4, 22], pole: [-1, 0, 0.3] } } },
  'calf-stretch': { name: 'Calf stretch', sub: 'Hands on the wall, back heel down', work: ['shin'], phases: ['Lean', 'Back'],
    base: { look: 0.2, arms: { handW: [62, 130, 22], pole: [0, -1, 0.6] }, legs: { 1: { ankle: [22, B.ankleH, 13], pole: [1, 0, 0.2] }, [-1]: { ankle: [-46, B.ankleH, 13], pole: [1, 0, 0.2] } }, gear: [WALL(68)] },
    a: { root: [-10, PY - 8], t: 14 }, b: { root: [0, PY - 10], t: 20 } },
  'calf-stretch-bent': { name: 'Bent-knee calf stretch', sub: 'Back heel down, bend the back knee', work: ['shin'], phases: ['Sink', 'Up'],
    base: { look: 0.2, arms: { handW: [62, 120, 22], pole: [0, -1, 0.6] }, legs: { 1: { ankle: [16, B.ankleH, 13], pole: [1, 0, 0.2] }, [-1]: { ankle: [-26, B.ankleH, 13], pole: [1, 0, 0.2] } }, gear: [WALL(68)] },
    a: { root: [-4, PY - 8], t: 10 }, b: { root: [-2, PY - 18], t: 12 } },
  '90-90': { name: '90/90 hip switch', sub: 'Both knees bent to 90 degrees, rotate side to side', work: ['pelvis'], phases: ['Switch', 'Switch'], loop: true,
    base: { root: [0, 12], t: 0, look: 0.3, arms: { handW: [-28, 4, 22], pole: [-1, 0, 0.3] } },
    keys: [
      { twist: -25, legs: { 1: { ankle: [30, B.ankleH, -16], pole: [0.5, 0.2, 1] }, [-1]: { ankle: [-36, B.ankleH, 30], pole: [0, 0.2, 1] } } },
      // Between sides both knees come up, feet wide, so the legs swing over instead of folding under.
      { twist: 0, legs: { 1: { ankle: [8, B.ankleH, 40], pole: [0.3, 1, 0.3] }, [-1]: { ankle: [8, B.ankleH, 40], pole: [0.3, 1, 0.3] } } },
      { twist: 25, legs: { [-1]: { ankle: [30, B.ankleH, -16], pole: [0.5, 0.2, 1] }, 1: { ankle: [-36, B.ankleH, 30], pole: [0, 0.2, 1] } } },
      { twist: 0, legs: { 1: { ankle: [8, B.ankleH, 40], pole: [0.3, 1, 0.3] }, [-1]: { ankle: [8, B.ankleH, 40], pole: [0.3, 1, 0.3] } } },
    ] },
  'chest-stretch': { name: 'Chest stretch', sub: 'Forearm on the frame, step through gently', work: ['trunk', 'shoulders'], phases: ['Lean', 'Back'],
    base: { t: 4, legs: { 1: { ankle: [24, B.ankleH, 12], pole: [1, 0, 0.2] }, [-1]: { ankle: [-20, B.ankleH, 12], pole: [1, 0, 0.2] } }, arms: { 1: { upper: [20, 90], fore: [180, 0] }, [-1]: STRAIGHT } },
    a: { root: [0, PY - 4], twist: 0 }, b: { root: [8, PY - 6], twist: -20 } },
  'corner-stretch': { name: 'Corner chest stretch', sub: 'Forearms on both walls, lean in', work: ['trunk', 'shoulders'], phases: ['Lean', 'Back'],
    base: { legs: { ankle: [-10, B.ankleH, 12], pole: [1, 0, 0.2] }, arms: { upper: [20, 90], fore: [180, 0] } },
    a: { root: [-8, PY - 4], t: 4 }, b: { root: [4, PY - 6], t: 10 } },
  'child-pose': { name: "Child's pose", sub: 'Sit back on the heels, arms long', work: ['upper', 'trunk'], phases: ['Reach', 'Relax'],
    base: { root: [0, 18], look: 0.6, legs: { thigh: [77, 10], shin: [-95, 10], foot: [-170, 10] }, ground: 0 },
    a: { t: 95, arms: { upper: [175, 12], fore: [175, 12] } }, b: { t: 105, arms: { upper: [185, 12], fore: [185, 12] } } },
  'cat-cow': { name: 'Cat-cow', sub: 'Round the back, then arch it, slowly', work: ['trunk'], phases: ['Round', 'Arch'],
    base: { ...QUAD, legs: QLEG, arms: QARM }, a: { t: 62, look: 1.3, shrug: -2 }, b: { t: 72, look: -0.2, shrug: 2 } },
  'cross-body': { name: 'Cross-body shoulder stretch', sub: 'Pull one arm across the chest', work: ['shoulders'], phases: ['Hold', 'Hold'],
    base: { ...STANDING, arms: { 1: { upper: [90, -75], fore: [90, -80] }, [-1]: { upper: [30, -10], fore: [100, -60] } } }, a: {}, b: {} },
  butterfly: { name: 'Butterfly stretch', sub: 'Soles together, knees out, lean forward', work: ['thigh'], phases: ['Lean', 'Up'],
    base: { root: [0, 12], look: 0.4, legs: { ankle: [28, B.ankleH, 6], pole: [0.2, 1, 1.4], footDir: [0.3, 0, -1] }, arms: { handW: [30, 10, 10], pole: [0, -1, 1] } }, a: { t: 0 }, b: { t: 35 } },
  frog: { name: 'Frog stretch', sub: 'Knees wide, rock the hips back', work: ['thigh'], phases: ['Back', 'Forward'],
    base: { look: 0.5, t: 75, legs: { thigh: [0, 70], shin: [-90, 70], foot: [-80, 70] }, arms: { handW: [44, 4, 16], pole: [-1, 0, 0] }, ground: 0 }, a: { root: [0, 30] }, b: { root: [-12, 30] } },
  'triceps-stretch': { name: 'Overhead triceps stretch', sub: 'Hand down the back, ease the elbow down', work: ['fore'], phases: ['Hold', 'Hold'],
    base: { ...STANDING, arms: { 1: { upper: [170, 10], fore: [-15, -10] }, [-1]: { upper: [120, -40], fore: [195, -60] } } }, a: {}, b: {} },
  'quad-stretch': { name: 'Standing quad stretch', sub: 'Heel to the glute, knees together', work: ['thigh'], phases: ['Hold', 'Hold'],
    base: { root: [0, PY - 2], t: 3, legs: { 1: { thigh: [-5, 3], shin: [-168, 3], foot: [-120, 3] }, [-1]: ONE_LEG }, arms: { 1: { upper: [-35, 14], fore: [-60, 10] }, [-1]: { upper: [40, 40], fore: [40, 40] } } }, a: {}, b: {} },
  'figure-four': { name: 'Figure-four stretch', sub: 'Ankle over the knee, pull the leg in', work: ['pelvis'], phases: ['In', 'Out'],
    base: { root: [0, 11], t: -90, look: 0.3, arms: { upper: [100, 10], fore: [150, 10] } },
    a: { legs: { [-1]: { thigh: [130, 0], shin: [45, 0], foot: [130, 0] }, 1: { thigh: [130, 50], shin: [95, -70], foot: [150, -30] } } },
    b: { legs: { [-1]: { thigh: [160, 0], shin: [70, 0], foot: [160, 0] }, 1: { thigh: [160, 50], shin: [120, -70], foot: [180, -30] } } } },
  'spinal-twist': { name: 'Seated spinal twist', sub: 'One knee up and across, turn toward it', work: ['trunk'], phases: ['Turn', 'Back'],
    base: { root: [0, 12], look: 0.3, t: -4, legs: { 1: { ankle: [28, B.ankleH, -16], pole: [0, 1, 0] }, [-1]: SIT.legs } },
    a: { twist: 0, arms: { 1: { handW: [-24, 4, 18], pole: [-1, 0, 0.5] }, [-1]: { upper: [60, -20], fore: [90, -20] } } },
    b: { twist: 50, arms: { 1: { handW: [-24, 4, 18], pole: [-1, 0, 0.5] }, [-1]: { upper: [70, -40], fore: [80, -40] } } } },
  cobra: { name: 'Cobra stretch', sub: 'Hips down, press the chest up', work: ['trunk'], phases: ['Up', 'Down'],
    base: { root: [0, 12], look: 0.1, legs: FLOOR_DOWN.legs, arms: { handW: [30, 4, 22], pole: [-1, 0, 0.6] } }, a: { t: 88 }, b: { t: 35 } },
  sphinx: { name: 'Sphinx stretch', sub: 'Forearms down, chest up, hips on the floor', work: ['trunk'], phases: ['Hold', 'Hold'],
    base: { root: [0, 12], t: 60, look: 0.1, legs: FLOOR_DOWN.legs, arms: { handW: [70, 4, 14], pole: [0, -1, 0] } }, a: {}, b: {} },
  'down-dog': { name: 'Downward dog', sub: 'Hips high, heels toward the floor', work: ['thigh', 'shin', 'shoulders'], phases: ['Hold', 'Hold'],
    base: { look: -0.4, legs: { ankle: [-44, B.ankleH, 12], pole: [1, 0, 0.1] }, arms: { handW: [78, 4, 20], pole: [-1, 0, 0] } }, a: { root: [0, PY - 14], t: 132 }, b: { root: [-4, PY - 12], t: 136 } },
  'side-stretch': { name: 'Side stretch', sub: 'Reach one arm over and lean', work: ['trunk', 'upper'], phases: ['Lean', 'Up'],
    base: { root: [0, PY - 2], t: 2, legs: { ankle: [0, B.ankleH, 16], pole: [1, 0, 0.2] } },
    a: { bend: 0, arms: { 1: STRAIGHT, [-1]: { upper: [175, -10], fore: [175, -10] } } }, b: { bend: 24, arms: { 1: STRAIGHT, [-1]: { upper: [175, -25], fore: [175, -30] } } } },
  'lat-stretch': { name: 'Standing lat stretch', sub: 'Both arms up, lean to one side', work: ['upper'], phases: ['Lean', 'Up'],
    base: { root: [0, PY - 2], t: 2, legs: { ankle: [0, B.ankleH, 14], pole: [1, 0, 0.2] }, arms: { upper: [175, -6], fore: [175, -10] } }, a: { bend: 0 }, b: { bend: 20 } },
  'knee-to-chest': { name: 'Knee-to-chest stretch', sub: 'Lying down, hug one knee in', work: ['pelvis', 'trunk'], phases: ['In', 'Out'],
    base: { root: [0, 11], t: -90, look: 0.3 },
    a: { legs: { 1: { thigh: [140, 6], shin: [50, 6], foot: [140, 6] }, [-1]: LEG_FLAT }, arms: { upper: [90, 12], fore: [110, 12] } },
    b: { legs: { 1: { thigh: [185, 6], shin: [80, 6], foot: [170, 6] }, [-1]: LEG_FLAT }, arms: { upper: [70, 12], fore: [130, -20] } } },
  'biceps-stretch': { name: 'Wall biceps stretch', sub: 'Arm straight behind on the wall, turn away', work: ['fore', 'shoulders'], phases: ['Turn', 'Back'],
    base: { root: [0, PY - 2], t: 2, legs: { ankle: [0, B.ankleH, 14], pole: [1, 0, 0.2] } },
    a: { twist: 0, arms: { 1: { upper: [-35, 55], fore: [-35, 55] }, [-1]: STRAIGHT } }, b: { twist: -25, arms: { 1: { upper: [-45, 60], fore: [-45, 60] }, [-1]: STRAIGHT } } },
  sleeper: { name: 'Sleeper stretch', sub: 'On your side, push the bottom forearm down', work: ['shoulders'], phases: ['Down', 'Up'],
    base: { ...SIDE, legs: { thigh: [130, 0], shin: [50, 0], foot: [130, 0] } },
    a: { arms: { [-1]: { upper: [90, 0], fore: [180, 0] }, 1: { upper: [60, -40], fore: [100, -60] } } },
    b: { arms: { [-1]: { upper: [90, 0], fore: [110, -60] }, 1: { upper: [60, -40], fore: [100, -70] } } } },
  'adductor-rock': { name: 'Adductor rock-back', sub: 'On all fours, one leg out, sit the hips back', work: ['thigh'], phases: ['Back', 'Forward'],
    base: { look: 0.6, arms: QARM, legs: { 1: { thigh: [0, 56], shin: [0, 56], foot: [90, 56] }, [-1]: QLEG } }, a: { root: [0, 49], t: 67 }, b: { root: [-16, 46], t: 55 } },
  'standing-fold': { name: 'Standing forward fold', sub: 'Knees soft, let the upper body hang', work: ['thigh', 'trunk'], phases: ['Down', 'Up'],
    base: { legs: { ankle: [0, B.ankleH, 12], pole: [1, 0, 0.1] }, look: 0.5 }, a: { root: [0, PY - 2], t: 2, arms: STRAIGHT }, b: { root: [-12, PY - 6], t: 120, arms: { upper: [165, 8], fore: [165, 8] } } },
  // Foam rolling
  'roll-quads': { name: 'Foam roll quads', sub: 'Face down on the forearms, roll hip to knee', work: ['thigh'], phases: ['Roll', 'Roll'],
    base: { t: 82, look: 0.4, legs: { thigh: [-88, 4], shin: [-93, 4], foot: [-30, 4] }, arms: { hand: [27, 26, 8], pole: [1, 0, 0.2] }, gear: [ROLLER(-22, 9)] },
    a: { root: [-8, 24] }, b: { root: [14, 24] } },
  'roll-hamstrings': { name: 'Foam roll hamstrings', sub: 'Hands behind, roll from the hips to the knees', work: ['thigh'], phases: ['Roll', 'Roll'],
    base: { t: -40, look: 0.3, legs: { thigh: [86, 3], shin: [88, 3], foot: [170, 3] }, arms: { hand: [8, -58, 8], pole: [1, 0, 0.3] }, gear: [ROLLER(22, 8)] },
    a: { root: [-8, 24] }, b: { root: [10, 24] } },
  'roll-calves': { name: 'Foam roll calves', sub: 'Hands behind, roll ankle to knee', work: ['shin'], phases: ['Roll', 'Roll'],
    base: { t: -40, look: 0.3, legs: { thigh: [92, 3], shin: [92, 3], foot: [170, 3] }, arms: { hand: [8, -58, 8], pole: [1, 0, 0.3] }, gear: [ROLLER(64, 8)] },
    a: { root: [-8, 18] }, b: { root: [10, 18] } },
  'roll-glutes': { name: 'Foam roll glutes', sub: 'Sit on the roller, ankle over the knee, lean to that side', work: ['pelvis'], phases: ['Roll', 'Roll'],
    base: { t: -30, look: 0.3, legs: { [-1]: { ankle: [40, B.ankleH, 14], pole: [0, 1, 0.2] }, 1: { thigh: [100, 50], shin: [95, -75], foot: [160, -40] } }, arms: { hand: [8, -52, 10], pole: [1, 0, 0.3] }, gear: [ROLLER(0, 8)] },
    a: { root: [-4, 26] }, b: { root: [6, 26] } },
  'roll-upper-back': { name: 'Foam roll upper back', sub: 'Hips up, roll between the shoulder blades', work: ['upper'], phases: ['Roll', 'Roll'],
    base: { look: 0.4, t: -100, legs: { ankle: [36, B.ankleH, 14], pole: [0, 1, 0.25] }, arms: CROSSED, gear: [ROLLER(-36, 8)] },
    a: { sh: [-46, 26] }, b: { sh: [-28, 26] } },
  'roll-lats': { name: 'Foam roll lats', sub: 'On your side, roller under the armpit', work: ['upper'], phases: ['Roll', 'Roll'],
    base: { ...SIDE, ground: 9, legs: { 1: { thigh: [130, 0], shin: [50, 0], foot: [130, 0] }, [-1]: LEG_FLAT }, arms: { [-1]: { upper: [175, 0], fore: [175, 0] }, 1: { upper: [90, 0], fore: [90, 0] } }, gear: [ROLLER(-30, 8, 0)] },
    a: { root: [0, 30] }, b: { root: [10, 30] } },
  'roll-adductors': { name: 'Foam roll inner thighs', sub: 'Face down, one leg out to the side on the roller', work: ['thigh'], phases: ['Roll', 'Roll'],
    base: { t: 82, look: 0.4, legs: { 1: { thigh: [-10, 92], shin: [-95, 80], foot: [-60, 75] }, [-1]: { thigh: [-88, 4], shin: [-93, 4], foot: [-30, 4] } }, arms: { hand: [27, 26, 8], pole: [1, 0, 0.2] }, gear: [['rod', { a: [-50, 8, 40], b: [10, 8, 40], r: 8, col: '#6e7178', bias: -300 }]] },
    a: { root: [-4, 22] }, b: { root: [6, 22] } },
});

// ---------- More movements: last core and glute moves ----------
Object.assign(MOVES, {
  'bicycle-crunch': { name: 'Bicycle crunch', sub: 'Elbow toward the opposite knee, other leg long', work: ['trunk', 'pelvis'], phases: ['Twist', 'Twist'], loop: true,
    base: { root: [0, 11], t: -62, look: 0.3, arms: BEHIND_HEAD },
    f: (p) => {
      const w = wave(p), bentR = Math.max(0, w), bentL = Math.max(0, -w), leg = (b) => ({ thigh: [100 + 40 * b, 3], shin: [100 - 40 * b, 3], foot: [190 - 30 * b, 3] });
      return { twist: -35 * w, legs: { 1: leg(bentR), [-1]: leg(bentL) } };
    } },
  'toe-touch': { name: 'Toe touches', sub: 'Legs straight up, reach the hands to the toes', work: ['trunk'], phases: ['Up', 'Down'],
    base: { root: [0, 11], look: 0.3, legs: { thigh: [178, 3], shin: [178, 3], foot: [268, 3] } },
    a: { t: -90, arms: { upper: [175, 8], fore: [175, 8] } }, b: { t: -58, arms: { upper: [150, 8], fore: [150, 8] } } },
  'oblique-crunch': { name: 'Oblique crunch', sub: 'Knees to one side, curl up toward the hip', work: ['trunk'], phases: ['Up', 'Down'],
    base: { root: [0, 11], look: 0.3, arms: BEHIND_HEAD, legs: { 1: { thigh: [135, -45], shin: [45, -45], foot: [135, -45] }, [-1]: { thigh: [135, -40], shin: [45, -40], foot: [135, -40] } } },
    a: { t: -90, bend: 0 }, b: { t: -72, bend: 14 } },
  'heel-touch': { name: 'Alternating heel touch', sub: 'Shoulders up, reach side to side for the heels', work: ['trunk'], phases: ['Reach', 'Reach'], loop: true,
    base: { ...FLOOR_UP, t: -74, arms: { upper: [10, 10], fore: [10, 10] } }, f: (p) => ({ bend: 16 * wave(p) }) },
  'donkey-kick': { name: 'Donkey kick', sub: 'On all fours, push one heel to the ceiling', work: ['pelvis'], phases: ['Up', 'Down'],
    base: { ...QUAD, legs: undefined }, a: { legs: { 1: QUAD.legs, [-1]: QUAD.legs } },
    b: { legs: { 1: { thigh: [-88, 4], shin: [-178, 4], foot: [-95, 4] }, [-1]: QUAD.legs } } },
  'fire-hydrant': { name: 'Fire hydrant', sub: 'On all fours, lift one bent knee out to the side', work: ['pelvis'], phases: ['Out', 'In'],
    base: { ...QUAD, legs: undefined }, a: { legs: { 1: QUAD.legs, [-1]: QUAD.legs } },
    b: { legs: { 1: { thigh: [0, 72], shin: [-90, 12], foot: [-80, 12] }, [-1]: QUAD.legs } } },
});

// A bar across the upper back: the hands hold it just outside the shoulders (as in the good morning).
const BACK_BAR = { hand: [-7, 5, 30], pole: [-0.2, -1, 0.5] };
MOVES['lunge-bar'] = { ...MOVES.lunge, base: { ...MOVES.lunge.base, arms: BACK_BAR } };
MOVES['calf-bar'] = { ...MOVES['standing-calf'], base: { ...MOVES['standing-calf'].base, arms: BACK_BAR } };
// A bar or dumbbell held across the hips through a glute bridge.
const hipHold = (out) => ({ ...MOVES['glute-bridge'], base: { ...MOVES['glute-bridge'].base, arms: { hand: [15, -B.torso + 3, out], pole: [0.4, 0, 1] } } });
MOVES['bridge-bar'] = hipHold(24);
MOVES['bridge-db'] = hipHold(9);

// Gear and setup for each exercise: [movement, extra gear]. The gear's anchor points follow the
// movement's own positions.
const CABLE_LOW = [60, 12, 0], CABLE_HIGH = [38, 195, 0];
export const MOVE_FOR = {
  'db-curl': ['curl', [['db']]], 'bb-curl': ['curl', [['bar']]], 'ez-curl': ['curl', [['bar']]], 'hammer-curl': ['curl', [['db', { neutral: 1 }]]],
  'cable-curl': ['curl', [['cable', { anchor: CABLE_LOW, rope: 0, bar: 22 }]]], 'reverse-curl': ['curl', [['bar']]], 'kb-curl': ['curl', [['db']]],
  'rope-hammer-curl': ['curl', [['cable', { anchor: CABLE_LOW, rope: 1 }]]], 'band-curl': ['curl', []],
  'preacher-curl': ['preacher-curl', [['bar']]], 'ez-preacher-curl': ['preacher-curl', [['bar']]], 'db-preacher-curl': ['preacher-curl', [['db', { one: 1 }]]], 'machine-curl': ['preacher-curl', []],
  'cable-pushdown': ['pushdown', [['cable', { anchor: CABLE_HIGH, bar: 22 }]]], 'rope-pushdown': ['pushdown', [['cable', { anchor: CABLE_HIGH, rope: 1 }]]],
  'reverse-pushdown': ['pushdown', [['cable', { anchor: CABLE_HIGH, bar: 22 }]]], 'band-pushdown': ['pushdown', []],
  'db-overhead-ext': ['overhead-ext', [['db1']]], 'ez-overhead-ext': ['overhead-ext', [['bar']]], 'overhead-cable-ext': ['overhead-ext', [['cable', { anchor: [-60, 40, 0], rope: 1 }]]],
  skullcrusher: ['skullcrusher', [['bar']]], 'db-skullcrusher': ['skullcrusher', [['db', { neutral: 1 }]]],
  'db-kickback': ['kickback', [['db', { neutral: 1 }]]], 'cable-kickback-tri': ['kickback', [['cable', { anchor: [60, 30, 22], one: 1 }]]],
  'db-lat-raise': ['lateral-raise', [['db']]], 'seated-db-lat-raise': ['lateral-raise', [['db']]], 'cable-lat-raise': ['lateral-raise', [['cable', { anchor: [16, 10, -40], one: 1 }]]],
  'band-lat-raise': ['lateral-raise', []],
  'db-front-raise': ['front-raise', [['db']]], 'cable-front-raise': ['front-raise', [['cable', { anchor: [-30, 10, 0], rope: 1 }]]], 'plate-front-raise': ['front-raise', [['db1', { axis: [1, 0, 0] }]]],
  'db-shoulder-press': ['seated-press', [['db']]], 'arnold-press': ['seated-press', [['db', { neutral: 1 }]]], 'machine-shoulder-press': ['seated-press', []],
  'db-single-arm-press': ['seated-press', [['db', { one: 1 }]]], 'kb-press': ['seated-press', [['db', { one: 1 }]]],
  'db-bench': ['db-bench', [['db']]], 'db-decline-bench': ['db-bench', [['db']]], 'db-incline-bench': ['incline-db', [['db']]],
  'machine-chest-press': ['machine-press', []], 'cable-chest-press': ['machine-press', []], 'plate-chest-press': ['machine-press', []], 'incline-machine-press': ['machine-press', []],
  'machine-fly': ['fly', []], 'cable-fly': ['cable-fly', [['cable', { anchor: [-10, 185, 70], both: 1 }]]], 'high-low-cable-fly': ['cable-fly', [['cable', { anchor: [-10, 185, 70], both: 1 }]]],
  'rear-delt-fly': ['rear-fly', []], 'face-pull': ['face-pull', [['cable', { anchor: [110, 160, 0], rope: 1 }]]], 'band-face-pull': ['face-pull', []],
  'lat-pulldown': ['pulldown', [['cable', { anchor: [14, 230, 0], bar: 45 }]]], 'wide-grip-pulldown': ['pulldown', [['cable', { anchor: [14, 230, 0], bar: 50 }]]],
  'close-grip-pulldown': ['pulldown', [['cable', { anchor: [14, 230, 0], bar: 45 }]]], 'underhand-pulldown': ['pulldown', [['cable', { anchor: [14, 230, 0], bar: 45 }]]],
  'machine-pulldown': ['pulldown', []], 'band-lat-pulldown': ['pulldown', []],
  chinup: ['chinup', [['rod', { a: [0, 230, -70], b: [0, 230, 70], sup: 1 }]]], 'weighted-chinup': ['chinup', [['rod', { a: [0, 230, -70], b: [0, 230, 70], sup: 1 }]]],
  'neutral-pullup': ['chinup', [['rod', { a: [0, 230, -70], b: [0, 230, 70] }]]],
  'cable-row': ['cable-row', [['cable', { anchor: [80, 30, 0], bar: 12 }]]], 'wide-cable-row': ['cable-row', [['cable', { anchor: [80, 30, 0], bar: 30 }]]],
  'band-row': ['cable-row', []], 'machine-row': ['cable-row', []], 'low-row-machine': ['cable-row', []],
  'db-row': ['db-row', [['db', { one: 1, neutral: 1 }]]], 'kb-row': ['db-row', [['db', { one: 1, neutral: 1 }]]],
  'leg-extension': ['leg-extension', [['pad', { at: 'ankle', dy: 4 }]]], 'single-leg-extension': ['leg-extension', [['pad', { at: 'ankle', dy: 4 }]]],
  'seated-ham-curl': ['seated-ham-curl', [['pad', { at: 'ankle', dy: -4 }]]], 'lying-ham-curl': ['lying-ham-curl', [['pad', { at: 'ankle', dy: 4 }]]],
  'standing-calf': ['standing-calf', []], 'bw-calf-raise': ['standing-calf', []], 'smith-calf': ['calf-bar', [['bar', { kind: 'olympic' }]]], 'bb-calf-raise': ['calf-bar', [['bar', { kind: 'olympic' }]]], 'single-leg-calf': ['standing-calf', [['db', { one: 1 }]]],
  'seated-calf': ['seated-calf', [['pad', { at: 'knee', dy: 7 }]]],
  'leg-press': ['leg-press', [['sled', { dir: [0.75, 0.66, 0] }]]], 'single-leg-press': ['leg-press', [['sled', { dir: [0.75, 0.66, 0] }]]],
  'walking-lunge': ['lunge', [['db', { neutral: 1 }]]], 'reverse-lunge': ['lunge', [['db', { neutral: 1 }]]], 'bodyweight-lunge': ['lunge', []], 'bb-lunge': ['lunge-bar', [['bar', { kind: 'olympic' }]]],
  dip: ['dip', []], 'weighted-dip': ['dip', []], 'assisted-dip': ['dip', []],
  plank: ['plank', []], 'weighted-plank': ['plank', []],
  crunch: ['crunch', []], 'cable-crunch': ['cable-crunch', [['cable', { anchor: [30, 190, 0], rope: 1 }]]],
  'hanging-leg-raise': ['hanging-raise', []], 'hanging-knee-raise': ['hanging-raise', []],
  // Upper body
  'db-incline-fly': ['incline-fly', [['db']]], 'db-fly': ['db-fly', [['db']]],
  'low-high-cable-fly': ['low-cable-fly', [['cable', { anchor: [-10, 12, 70], both: 1 }]]], 'incline-cable-fly': ['low-cable-fly', [['cable', { anchor: [-10, 12, 70], both: 1 }]]],
  'db-rear-delt-fly': ['bent-rear-fly', [['db']]], 'cable-rear-delt-fly': ['cable-rear-fly', [['cable', { anchor: [70, 150, -50], both: 1 }]]],
  'cable-y-raise': ['y-raise', [['cable', { anchor: [30, 12, -40], both: 1 }]]], 'incline-y-raise': ['incline-y-raise', [['db']]],
  'upright-row': ['upright-row', [['bar', { kind: 'olympic' }]]], 'db-upright-row': ['upright-row', [['db']]],
  'smith-ohp': ['seated-ohp', [['bar', { kind: 'olympic' }]]], 'seated-ohp': ['seated-ohp', [['bar', { kind: 'olympic' }]]],
  'single-arm-pulldown': ['pulldown', [['cable', { anchor: [14, 230, 0], one: 1 }]]], 'single-arm-cable-row': ['cable-row', [['cable', { anchor: [80, 30, 20], one: 1 }]]],
  'chest-supported-db-row': ['chest-row', [['db', { neutral: 1 }]]], 'db-rear-delt-row': ['chest-row', [['db']]], 'chest-supported-tbar': ['chest-row', [['bar', { kind: 'handle' }]]],
  'db-pullover': ['pullover', [['db1']]], 'straight-arm-pulldown': ['straight-arm-pulldown', [['cable', { anchor: [50, 210, 0], bar: 25 }]]],
  'bb-shrug': ['shrug', [['bar', { kind: 'olympic' }]]], 'db-shrug': ['shrug', [['db', { neutral: 1 }]]], 'smith-shrug': ['shrug', [['bar', { kind: 'olympic' }]]],
  'trap-bar-shrug': ['shrug', [['trap']]], 'cable-shrug': ['shrug', [['cable', { anchor: CABLE_LOW, bar: 25 }]]],
  'incline-db-curl': ['incline-curl', [['db']]], 'concentration-curl': ['concentration-curl', [['db', { one: 1 }]]], 'cross-body-hammer-curl': ['cross-curl', [['db', { neutral: 1 }]]],
  'cable-tri-ext': ['pushdown', [['cable', { anchor: CABLE_HIGH, one: 1 }]]], 'machine-dip': ['seated-dip', []], 'machine-tri-ext': ['machine-tri-ext', []],
  'machine-lat-raise': ['machine-lat-raise', []], 'inverted-row': ['inverted-row', []], 'iso-row': ['iso-row', []],
  // Lower body
  'air-squat': ['squat', []], 'banded-squat': ['squat', []], 'db-squat': ['db-squat', [['db', { neutral: 1 }]]],
  'db-sumo-squat': ['sumo-squat', [['db1']]], 'wall-sit': ['wall-sit', []], 'step-up': ['step-up', [['db', { neutral: 1 }]]], 'step-up-bw': ['step-up', []],
  'sumo-deadlift': ['sumo-deadlift', [['bar', { kind: 'olympic' }]]], 'trap-bar-deadlift': ['trap-deadlift', [['trap']]], 'single-leg-rdl': ['single-leg-rdl', [['db', { neutral: 1 }]]],
  'bw-split-squat': ['lunge', []], 'bb-split-squat': ['lunge-bar', [['bar', { kind: 'olympic' }]]], 'smith-split-squat': ['lunge-bar', [['bar', { kind: 'olympic' }]]], 'bb-walking-lunge': ['lunge-bar', [['bar', { kind: 'olympic' }]]],
  'glute-bridge': ['glute-bridge', []], 'bb-glute-bridge': ['bridge-bar', [['bar', { kind: 'olympic' }]]], 'db-glute-bridge': ['bridge-db', [['db1', { axis: [0, 0, 1] }]]],
  'single-leg-glute-bridge': ['sl-bridge', []], 'glute-bridge-march': ['sl-bridge', []], 'single-leg-hip-thrust': ['sl-hip-thrust', []],
  'cable-pull-through': ['pull-through', [['cable', { anchor: [-70, 12, 0], rope: 1 }]]], 'band-pull-through': ['pull-through', []],
  'good-morning': ['good-morning', [['bar', { kind: 'olympic' }]]], 'band-good-morning': ['good-morning', []], 'hip-hinge-drill': ['good-morning', []],
  'cable-kickback': ['kickback-stand', [['cuff', { anchor: [46, 12, 11] }]]], 'glute-kickback-machine': ['kickback-stand', []],
  'standing-ham-curl': ['standing-leg-curl', []], 'cable-leg-curl': ['standing-leg-curl', [['cuff', { anchor: [46, 12, 11] }]]], 'ball-ham-curl': ['ball-leg-curl', []],
  'hip-adductor': ['seated-adduction', []], 'hip-abductor': ['seated-abduction', []], 'cable-hip-abduction': ['standing-abduction', [['cuff', { anchor: [40, 14, -60] }]]],
  'calf-press': ['calf-press', [['sled', { dir: [0.74, 0.67, 0] }]]], 'lateral-lunge': ['lateral-lunge', []], 'lateral-lunge-stretch': ['lateral-lunge', []], 'curtsy-lunge': ['curtsy-lunge', []],
  'vertical-leg-raise': ['hanging-raise', []],
  // Core
  'ab-crunch-machine': ['crunch-machine', []], 'weighted-decline-situp': ['decline-situp', [['db1', { axis: [1, 0, 0] }]]], 'decline-crunch': ['decline-situp', []],
  'weighted-situp': ['situp', [['db1', { axis: [1, 0, 0] }]]], 'ab-wheel': ['rollout', []], 'ball-rollout': ['rollout', []],
  'cable-woodchop': ['woodchop', [['cable', { anchor: [40, 200, -70], rope: 1 }]]], 'band-woodchop': ['woodchop', []],
  'weighted-russian-twist': ['russian-twist', [['db1', { axis: [1, 0, 0] }]]], 'db-side-bend': ['side-bend', [['db', { one: 1, neutral: 1 }]]],
  'cable-oblique-crunch': ['side-bend', [['cable', { anchor: CABLE_LOW, one: 1 }]]], 'band-pallof': ['pallof-press', []],
  'weighted-back-ext': ['back-extension', [['db1', { axis: [1, 0, 0] }]]], 'plank-shoulder-tap': ['shoulder-tap', []],
  'bicycle-crunch': ['bicycle-crunch', []], 'toe-touch-crunch': ['toe-touch', []], 'oblique-crunch': ['oblique-crunch', []], 'heel-touch': ['heel-touch', []],
  'donkey-kick': ['donkey-kick', []], 'fire-hydrant': ['fire-hydrant', []],
  'side-lying-abduction': ['side-abduction', []], 'side-lying-adduction': ['side-adduction', []],
  // Carries, cardio and circuits
  'farmers-carry': ['carry', [['db', { neutral: 1 }]]], 'suitcase-carry': ['suitcase-carry', [['db', { one: 1, neutral: 1 }]]], 'sled-push': ['sled-push', [['box', { c: [92, 30, 0], h: [16, 30, 26] }]]],
  'run-sprint': ['sprint', []], 'hill-sprint': ['hill-sprint', []], 'shuttle-run': ['sprint', []],
  'run-interval': ['run', []], 'run-repeat': ['run', []], 'run-tempo': ['run', []], 'run-easy': ['run', []], 'run-long': ['run', []], 'run-5k': ['run', []],
  'incline-walk': ['incline-walk', []], 'warmup-cardio': ['bike', []],
  'bike-sprint': ['bike', []], 'bike-interval': ['bike', []], 'assault-bike-cal': ['air-bike', []], 'row-interval': ['rower', []], 'ski-interval': ['ski-erg', []],
  'stair-climber': ['stair-climber', []], 'elliptical-interval': ['elliptical', []],
  'jump-rope': ['jump-rope', [['band', { a: [0, 2, -40], b: [0, 2, 40] }]]], 'pogo-hop': ['pogo-hop', []], 'box-jump': ['box-jump', []], 'broad-jump': ['broad-jump', []],
  'squat-jump': ['squat-jump', []], 'tuck-jump': ['tuck-jump', []], 'lateral-bound': ['lateral-bound', []], 'skater-jump': ['skater-jump', []],
  burpee: ['burpee', []], 'mountain-climber': ['mountain-climber', []], 'jumping-jack': ['jumping-jack', []], 'high-knees': ['high-knees', []],
  'butt-kick': ['butt-kick', []], 'a-skip': ['a-skip', []], carioca: ['carioca', []], 'bear-crawl': ['bear-crawl', []],
  'kb-swing': ['kb-swing', [['db1', { axis: [0, 0, 1] }]]], 'db-thruster': ['thruster', [['db', { neutral: 1 }]]], 'wall-ball': ['wall-ball', []],
  'med-ball-slam': ['ball-slam', []], 'battle-ropes': ['battle-ropes', []], 'bench-dip': ['bench-dip', []], 'knee-pushup': ['knee-pushup', []],
  inchworm: ['inchworm', []], 'walkout-pushup': ['inchworm', []],
  // Warm-ups and prehab
  'leg-swing': ['leg-swing', []], 'arm-circle': ['arm-circle', []], 'band-pull-apart': ['pull-apart', []], 'scap-pushup': ['scap-pushup', []],
  'band-external-rotation': ['external-rotation', []], 'spanish-squat-hold': ['spanish-squat', []], tke: ['tke', []], clamshell: ['clamshell', []],
  'wrist-ext-eccentric': ['wrist-work', [['db', { one: 1 }]]], 'wrist-circle': ['wrist-work', []], 'forearm-stretch': ['forearm-stretch', []], 'wrist-rock': ['quad-rock', []],
  'calf-raise-slow': ['standing-calf', []], 'chin-tuck': ['chin-tuck', []], 'lateral-band-walk': ['band-walk', []],
  'scap-pull': ['hang', []], 'dead-hang': ['hang', []], 'hip-circle': ['hip-circle', []], 'hip-car': ['hip-car', []], 'shoulder-car': ['shoulder-car', []],
  'ankle-rock': ['ankle-rock', []], 'ankle-circle': ['ankle-circle', []], 'open-book': ['open-book', []], 'knee-hug-walk': ['knee-hug', []],
  'band-dislocate': ['dislocate', []], 'wall-slide': ['wall-slide', []], 'prone-ytw': ['ytw', []],
  'arm-swing': ['arm-open', []], 'chest-expansion': ['arm-open', []], 'scap-squeeze': ['scap-squeeze', []], 'band-row-light': ['cable-row', []],
  'cuban-rotation': ['cuban-rotation', []], 'reach-open': ['reach-open', []], 'spiderman-lunge': ['lunge-reach', []], 'stretch-wgs': ['lunge-reach', []],
  'lunge-twist': ['lunge-twist', []], 'hip-airplane': ['hip-airplane', []], 'leg-cradle': ['leg-cradle', []], 'toy-soldier': ['toy-soldier', []],
  'neck-circle': ['neck', []], 'neck-stretch': ['neck', []], 'squat-rotation': ['squat-reach', []], 'pushup-rotation': ['shoulder-tap', []],
  // Stretches
  'stretch-couch': ['couch-stretch', []], 'kneeling-hip-flexor': ['kneel-hip-flexor', []], 'hip-flexor-rock': ['kneel-hip-flexor', []],
  'stretch-hamstring': ['seated-fold', []], 'seated-forward-fold': ['seated-fold', []], 'lying-hamstring': ['lying-hamstring', []],
  'stretch-pigeon': ['pigeon', []], 'stretch-calf': ['calf-stretch', []], 'bent-knee-calf': ['calf-stretch-bent', []], 'stretch-9090': ['90-90', []],
  'stretch-chest': ['chest-stretch', [['box', { c: [-6, 110, -34], h: [6, 110, 3] }]]], 'corner-pec-stretch': ['corner-stretch', []],
  'stretch-child': ['child-pose', []], 'stretch-thread': ['thread-needle', []], 'stretch-catcow': ['cat-cow', []], 'stretch-crossbody': ['cross-body', []],
  'stretch-butterfly': ['butterfly', []], 'stretch-frog': ['frog', []], 'stretch-triceps': ['triceps-stretch', []], 'stretch-quad': ['quad-stretch', []],
  'stretch-figure4': ['figure-four', []], 'stretch-spinal-twist': ['spinal-twist', []], 'stretch-cobra': ['cobra', []], 'sphinx-stretch': ['sphinx', []],
  'stretch-down-dog': ['down-dog', []], 'side-stretch': ['side-stretch', []], 'overhead-lat-stretch': ['lat-stretch', []], 'knee-to-chest': ['knee-to-chest', []],
  'stretch-biceps': ['biceps-stretch', []], 'sleeper-stretch': ['sleeper', []], 'adductor-rockback': ['adductor-rock', []], 'standing-forward-fold': ['standing-fold', []],
  'stretch-lat': ['kneel-sink', []], 'bench-tspine': ['kneel-sink', []], 'tspine-extension': ['roller-extension', []],
  // Foam rolling
  'roll-quads': ['roll-quads', []], 'roll-hamstrings': ['roll-hamstrings', []], 'roll-calves': ['roll-calves', []], 'roll-glutes': ['roll-glutes', []],
  'roll-upper-back': ['roll-upper-back', []], 'roll-lats': ['roll-lats', []], 'roll-adductors': ['roll-adductors', []],
};

const VIEWS = [['Side', 0, 8], ['Front', 90, 8], ['Angle', 40, 14]];
const made = {};

// A figure spec for an exercise id (or a movement id), in the same shape as the key lifts.
export function getMove(id) {
  if (made[id]) return made[id];
  const [mid, extra] = MOVE_FOR[id] || (MOVES[id] ? [id, []] : []);
  if (!mid) return null;
  const m = MOVES[mid], alt = !!m.alt || ALT.has(id);
  const frames = Array.from({ length: N + 1 }, (_, i) => {
    const k = params(m, i / N, alt), J = body(k);
    J.mk = (Q) => gear(Q, [...(k.gear || []), ...extra]);
    J.props = J.mk(J);
    return J;
  });
  clearFrames(frames);
  const pts = [];
  for (const J of frames) { pts.push(J.head, J.hipC, J.shC); for (const s of [1, -1]) { const L = J.s[s]; pts.push(L.toe, L.heel, L.knee, L.hand, L.elbow); } }
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i])));
  const center = mul(add(lo, hi), 0.5), R = Math.max(...pts.map((q) => Math.hypot(q[0] - center[0], q[1] - center[1], q[2] - center[2]))) + 10;
  const floor = [Math.min(lo[0], -40) - 15, Math.max(hi[0], 40) + 15, -55, 55];
  return (made[id] = {
    id, move: mid, name: m.name, sub: m.sub, work: m.work, phases: m.phases, views: m.views || VIEWS, loop: !!m.loop || alt, stillAt: alt ? 0.25 : 0.5,
    frames: () => frames, at: (p) => frames[Math.round(Math.max(0, Math.min(1, p)) * N)],
    fit: () => ({ center, R }),
    guides: () => ({ floor: lo[1] > 100 ? null : floor, path: frames.map((J) => J.s[1].hand) }),
    checks: () => [],
  });
}
export const MOVE_IDS = Object.keys(MOVES);
