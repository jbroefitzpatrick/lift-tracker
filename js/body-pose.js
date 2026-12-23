// The 3D body (assets/body-male.bin from a sculpted mannequin, assets/body-female.bin from MakeHuman's
// CC0 mesh, both built by tools/body/build.mjs), posed from a figure's joints. One file per build. Each of the body's bones gets a frame from the joints (an axis and a reference
// direction that has the same meaning at rest and posed, such as the front of the knee), and the skin
// follows its bones by their weights. Limbs stretch along their length to the figure's segment
// lengths, so hands, feet, knees and elbows land exactly where the solved pose puts them.
// Pure math with no browser calls, so the checks can run it in node.
import { add, sub, mul, dot, cross, norm, len, mix, dist } from './figure.js';

export function parseBody(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const at = 4 + n, T = { Float32Array, Uint16Array, Uint8Array, Int8Array };
  const b = { ...head };
  for (const d of head.bufs) b[d.name] = new T[d.type](buf, at + d.off, d.n);
  b.boneIx = Object.fromEntries(head.bones.map((x, i) => [x, i]));
  b.rest = null;
  return b;
}

// ---- 3x4 transforms: [r00 r01 r02 t0, r10 r11 r12 t1, r20 r21 r22 t2] ----
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const apply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
const applyV = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2], m[4] * p[0] + m[5] * p[1] + m[6] * p[2], m[8] * p[0] + m[9] * p[1] + m[10] * p[2]];
function compose(a, b) { // a after b
  const o = new Array(12);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
    o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
  }
  return o;
}
// Rotation by deg about a unit axis through point c.
function rotAbout(axis, deg, c) {
  const k = norm(axis), a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), t = 1 - co, [x, y, z] = k;
  const R = [t * x * x + co, t * x * y - si * z, t * x * z + si * y, t * x * y + si * z, t * y * y + co, t * y * z - si * x, t * x * z - si * y, t * y * z + si * x, t * z * z + co];
  const m = [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0];
  const rc = applyV(m, c);
  m[3] = c[0] - rc[0]; m[7] = c[1] - rc[1]; m[11] = c[2] - rc[2];
  return m;
}
// An orthonormal frame: x along the axis, y the reference made square to it.
function frame(x, y) {
  x = norm(x);
  let yy = sub(y, mul(x, dot(y, x)));
  if (len(yy) < 1e-6) yy = Math.abs(x[1]) < 0.9 ? sub([0, 1, 0], mul(x, x[1])) : sub([1, 0, 0], mul(x, x[0]));
  yy = norm(yy);
  return [x, yy, cross(x, yy)];
}
// The transform taking rest frame F0 at H0 to frame F at H, stretched s along the axis.
let stats = null; // set by poseBody's opts.stats: bone stretch per pose, for the checks
function boneM(F0, H0, F, H, s = 1) {
  if (stats && s !== 1) stats.push(s);
  const m = new Array(12);
  for (let c = 0; c < 3; c++) {
    const e = [0, 0, 0]; e[c] = 1;
    const l = [dot(F0[0], e) * s, dot(F0[1], e), dot(F0[2], e)];
    const v = add(add(mul(F[0], l[0]), mul(F[1], l[1])), mul(F[2], l[2]));
    m[c] = v[0]; m[4 + c] = v[1]; m[8 + c] = v[2];
  }
  const r = applyV(m, H0);
  m[3] = H[0] - r[0]; m[7] = H[1] - r[1]; m[11] = H[2] - r[2];
  // For skinning: the stretch along the rest axis through the rest joint, then a rigid move.
  if (s !== 1) {
    m.str = { a: F0[0], h: H0, k: s - 1 };
    const g = new Array(12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g[i * 4 + j] = F[0][i] * F0[0][j] + F[1][i] * F0[1][j] + F[2][i] * F0[2][j];
    const rh = applyV(g, H0);
    g[3] = H[0] - rh[0]; g[7] = H[1] - rh[1]; g[11] = H[2] - rh[2];
    m.rig = g;
  }
  return m;
}
// A rigid 3x4 transform as a unit dual quaternion [w, x, y, z, dw, dx, dy, dz]. Bone matrices are
// rigid apart from their stretch (kept aside in m.str), so their 3x3 is a rotation.
function dualQuat(m) {
  const t = m[0] + m[5] + m[10];
  let w, x, y, z;
  if (t > 0) { const r = Math.sqrt(1 + t) * 2; w = r / 4; x = (m[9] - m[6]) / r; y = (m[2] - m[8]) / r; z = (m[4] - m[1]) / r; }
  else if (m[0] > m[5] && m[0] > m[10]) { const r = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; w = (m[9] - m[6]) / r; x = r / 4; y = (m[1] + m[4]) / r; z = (m[2] + m[8]) / r; }
  else if (m[5] > m[10]) { const r = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; w = (m[2] - m[8]) / r; x = (m[1] + m[4]) / r; y = r / 4; z = (m[6] + m[9]) / r; }
  else { const r = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; w = (m[4] - m[1]) / r; x = (m[2] + m[8]) / r; y = (m[6] + m[9]) / r; z = r / 4; }
  const l = Math.hypot(w, x, y, z); w /= l; x /= l; y /= l; z /= l;
  const tx = m[3], ty = m[7], tz = m[11];
  return [w, x, y, z, -0.5 * (tx * x + ty * y + tz * z), 0.5 * (tx * w + ty * z - tz * y), 0.5 * (-tx * z + ty * w + tz * x), 0.5 * (tx * y - ty * x + tz * w)];
}
// A dual quaternion flipped, if need be, onto the same half as ref (so the two blend the short way).
function alignQ(q, ref) { return q[0] * ref[0] + q[1] * ref[1] + q[2] * ref[2] + q[3] * ref[3] < 0 ? q.map((v) => -v) : q; }
// How much of the arm's roll the skin takes, by its place along the rest upper arm (0 shoulder, 1 elbow).
const smooth = (u) => { const t = Math.max(0, Math.min(1, (u - ROLL_FROM) / (ROLL_TO - ROLL_FROM))); return t * t * (3 - 2 * t); };
let GIRDLE = 18; // degrees the girdle turns up with the arm straight overhead
const sm01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// setGirdle and setRoll are for tuning (render.html girdle= and roll=); the app keeps the defaults.
export function setGirdle(d) { GIRDLE = d; }
// The roll fades in from 20% down the upper arm to past the elbow; ROLL_G gives the shoulder a share
// of it at every angle (0: none).
let ROLL_FROM = 0.2, ROLL_TO = 1.1, ROLL_G = 0, UP0 = 100, UP1 = 140;
// Overhead (the arm swung far from the chest) the arm's full roll reaches the shoulder too: the
// shortest swing from a hanging arm is no longer how a raised arm turns, and the deltoid needs the roll.
const up = (deg) => { const t = Math.max(0, Math.min(1, (deg - UP0) / (UP1 - UP0))); return t * t * (3 - 2 * t); };
export function setRoll(a, b, g = 0, u0 = 100, u1 = 140) { ROLL_FROM = a; ROLL_TO = b; ROLL_G = g; UP0 = u0; UP1 = u1; }
// The shortest turn taking unit a to unit b.
function turnFrom(a, b) {
  const c = cross(a, b), sn = len(c);
  if (sn < 1e-6) return ID;
  return rotAbout(c, (Math.atan2(sn, dot(a, b)) * 180) / Math.PI, [0, 0, 0]);
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const flatten = (v) => norm([v[0], 0, v[2]]);
// The front of a knee: from the bend when there is one, from the foot when the leg is straight.
function kneeFront(hip, knee, ankle, footFwd) {
  const d1 = norm(sub(knee, hip)), d2 = norm(sub(ankle, knee)), w = clamp01(len(cross(d1, d2)) / 0.25);
  return norm(add(mul(norm(sub(d1, d2)), w), mul(footFwd, 1 - w)));
}
// The point of an elbow (olecranon): from the bend, or behind the arm when it is straight.
function elbowBack(sh, el, wr, back) {
  const d1 = norm(sub(el, sh)), d2 = norm(sub(wr, el)), w = clamp01(len(cross(d1, d2)) / 0.25);
  return norm(add(mul(norm(sub(d1, d2)), w), mul(back, 1 - w)));
}

// How far the rack's hand turns from the forearm's line toward the bar (1: straight at it, which bent
// the wrist back about 90 degrees and tore the sculpt's wrist).
let RACK_BEND = 1;
export function setRackBend(v) { RACK_BEND = v; }
// Hand shapes. Curl is degrees per finger joint (thumb first); spread turns fingers apart.
export const GRIPS = {
  wrap: { curl: [[10, 30, 35], [30, 95, 62], [32, 97, 62], [34, 97, 62], [38, 95, 60]], swing: 55, thumb: 25 },
  flat: { curl: [[0, 5, 5], [-4, 2, 2], [-4, 2, 2], [-4, 2, 2], [-4, 2, 2]], thumb: 10 },
  cup: { curl: [[10, 15, 15], [30, 35, 25], [32, 38, 25], [34, 38, 25], [36, 38, 25]], thumb: 25 },
  relax: { curl: [[5, 10, 10], [18, 28, 18], [20, 30, 20], [22, 32, 20], [24, 32, 20]], thumb: 15 },
};

// Rest frames and points, worked out once.
function restOf(body) {
  if (body.rest) return body.rest;
  const J = body.joints, P = (n) => J[n];
  const R = { J };
  R.hipMid = mix(P('upperleg01.R.h'), P('upperleg01.L.h'), 0.5);
  R.shMid = mix(P('upperarm01.R.h'), P('upperarm01.L.h'), 0.5);
  R.side = norm(sub(P('upperleg01.R.h'), P('upperleg01.L.h')));
  R.torsoAx = sub(R.shMid, R.hipMid);
  R.torsoF = frame(R.torsoAx, R.side);
  R.shSide = norm(sub(P('upperarm01.R.h'), P('upperarm01.L.h')));
  R.chestF = frame(R.torsoAx, R.shSide);
  R.fwd = R.torsoF[2].slice(); // cross(up, right) is forward
  if (R.fwd[0] < 0) R.fwd = mul(R.fwd, -1);
  R.neck = P('neck01.h');
  R.headAx = sub(J.headC, R.neck);
  R.headF = frame(R.headAx, R.side);
  R.neckF = frame(add(norm(R.torsoAx), norm(R.headAx)), R.side);
  for (const s of ['R', 'L']) {
    const k = s === 'R' ? 1 : -1, sh = P(`upperarm01.${s}.h`), el = P(`lowerarm01.${s}.h`), wr = P(`wrist.${s}.h`);
    const i2 = P(`finger2-1.${s}.h`), i5 = P(`finger5-1.${s}.h`), kn = mix(i2, i5, 0.5);
    const back = norm(add(mul(R.fwd, -1), mul(R.side, 0.25 * k)));
    const ob = elbowBack(sh, el, wr, back);
    const hx = sub(kn, wr), across = sub(i2, i5), hF = frame(hx, across);
    // The palm faces where the relaxed fingers curl: the side the middle fingertip lies on.
    // A body whose fingers rest straight says which way its palms face (body.palm).
    const tip = P(`finger3-3.${s}.t`), palm = mul(hF[2], Math.sign(body.palm ? dot(body.palm[s], hF[2]) : dot(sub(tip, add(kn, mul(hF[0], dot(sub(tip, kn), hF[0])))), hF[2])) || 1);
    const hip = P(`upperleg01.${s}.h`), knee = P(`lowerleg01.${s}.h`), ank = P(`foot.${s}.h`);
    const heel = J['heel.' + s], toe = J['toe.' + s], ff = flatten(sub(toe, heel)), kf = kneeFront(hip, knee, ank, ff);
    R[s] = {
      sh, el, wr, kn, ob, palm, hF, back,
      uaF: frame(sub(el, sh), ob), uaL: dist(el, sh),
      fa1F: frame(sub(wr, el), ob), fa2F: frame(sub(wr, el), across), faL: dist(wr, el),
      hip, knee, ank, heel, toe,
      thF: frame(sub(knee, hip), kf), thL: dist(knee, hip),
      shF: frame(sub(ank, knee), kf), shL: dist(ank, knee),
      ftF: frame(sub(toe, heel), [0, 1, 0]),
      fingers: [1, 2, 3, 4, 5].map((f) => [1, 2, 3].map((j) => ({ h: P(`finger${f}-${j}.${s}.h`), t: P(`finger${f}-${j}.${s}.t`) }))),
      grips: {},
    };
  }
  // The shoulder girdle (collarbone and shoulder blade, which the rig has no bone for): a pivot near
  // the top of the breastbone, and how much of each vertex's chest weight rides on it, full round the
  // shoulder joint and none past 17 cm or toward the middle.
  const sm = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  R.gw = {};
  for (const s of ['R', 'L']) {
    const k = s === 'R' ? 1 : -1, sh = R[s].sh, sc = (R[s].sc = mix(R.shMid, sh, 0.15)), g = new Float32Array(body.nV);
    for (let i = 0; i < body.nV; i++) {
      const p = [body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]];
      g[i] = (1 - sm(7, 17, dist(p, sh))) * sm(0, 6, dot(sub(p, sc), R.shSide) * k);
    }
    R.gw[s] = g;
  }
  return (body.rest = R);
}

// Finger transforms in rest space (relative to the hand) for a grip, and the grip point: where a bar's
// axis sits in the closed hand (wrap), or the middle of the palm's skin (flat, cup, relax).
function gripOf(body, R, s, name, rb) {
  const key = name + '|' + rb, H = R[s];
  if (H.grips[key]) return H.grips[key];
  // A body may carry its own hand shapes, for both hands or one (name.R, name.L), and a more open one
  // for thick handles (name.thick, radius 1.8 cm and more).
  const G = body.grips?.[name + '.' + s] || (rb >= 1.8 && body.grips?.[name + '.thick']) || body.grips?.[name] || GRIPS[name] || GRIPS.relax, [hx, hy] = H.hF, pn = H.palm, out = {};
  for (let f = 0; f < 5; f++) {
    const ch = H.fingers[f];
    let M = ID;
    // Flex about the axis that turns the hand's line toward the palm (a finger that rests curled
    // has its tip off that line, so the tip can't decide it).
    const dir0 = f === 0 ? norm(sub(ch[2].t, ch[0].h)) : hx;
    let ax = hy;
    if (dot(cross(ax, dir0), pn) < 0) ax = mul(ax, -1);
    // The thumb first swings down toward the fingers (in the palm's plane), then turns in front of the
    // palm (opposition), and then curls like the fingers.
    if (f === 0 && (G.swing || G.thumb)) {
      const td = sub(ch[2].t, ch[0].h);
      let sx = pn;
      if (dot(cross(sx, td), hx) < 0) sx = mul(sx, -1);
      M = rotAbout(sx, G.swing || 0, ch[0].h);
      let ox = hx;
      if (dot(cross(ox, applyV(M, td)), pn) < 0) ox = mul(ox, -1);
      M = compose(rotAbout(ox, G.thumb || 0, ch[0].h), M);
    }
    for (let j = 0; j < 3; j++) {
      const piv = apply(M, ch[j].h);
      M = compose(rotAbout(applyV(M, ax), G.curl[f][j], piv), M);
      out[`f${f + 1}-${j + 1}`] = M;
    }
  }
  const kn = H.kn, palmIn = sub(kn, mul(hx, 3.2));
  out.g = name === 'wrap' ? wrapPoint(body, s, out, H, rb) : add(palmIn, mul(pn, name === 'flat' ? 1.4 : 2.6));
  return (H.grips[key] = out);
}

// Where a bar of radius rb sits in the closed hand: searched over the plane square to the bar (which
// runs along the knuckles), for the most skin touching the bar and none inside it.
function wrapPoint(body, s, fing, H, rb) {
  const B = body.boneIx, src = body.pos, hb = B['hand.' + s], ids = new Map();
  for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) ids.set(B[`f${f}-${j}.${s}`], fing[`f${f}-${j}`]);
  const pts = [];
  for (let i = 0; i < body.nV; i++) {
    let wh = 0, p = [0, 0, 0], any = false;
    for (let j = 0; j < 4; j++) {
      const b = body.bi[i * 4 + j], w = body.bw[i * 4 + j] / 255;
      if (!w) continue;
      const q = [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]], m = ids.get(b);
      if (m) any = true; else if (b !== hb) continue;
      wh += w; p = add(p, mul(m ? apply(m, q) : q, w));
    }
    if (wh > 0.6 && any !== undefined) pts.push(mul(p, 1 / wh));
  }
  const [hx, hy] = H.hF, pn = H.palm, kn = H.kn;
  // Points in the plane square to the bar: (along the hand, out from the palm).
  const uv = pts.map((p) => { const d = sub(p, kn); return [dot(d, hx), dot(d, pn), Math.abs(dot(d, hy))]; }).filter((q) => q[2] < 5);
  let best = null;
  // body.wrapMax: how far past the knuckles a bar may sit (long fingers close their ring further out).
  for (let x = -6; x <= (body.wrapMax ?? 10); x += 0.25) for (let z = rb; z <= 10; z += 0.25) {
    let touch = 0, cut = 0;
    for (const [u, v] of uv) { const d = Math.hypot(u - x, v - z); if (d < rb - 0.15) cut += rb - d; else if (d < rb + 1.0) touch++; }
    const sc = touch - 40 * cut;
    if (!best || sc > best.sc) best = { sc, x, z };
  }
  H.wrapScore = best.sc;
  return add(add(kn, mul(hx, best.x)), mul(pn, best.z));
}

// What each hand holds, from the figure's gear: a bar or rod (wrapped, index finger toward the
// middle), a dumbbell, or the floor (flat, fingers forward).
export function handsFor(J, opts = {}) {
  const out = {};
  for (const k of [1, -1]) {
    const L = J.s[k], f = norm(sub(L.hand, L.elbow));
    let grip = 'relax', across = null, rb = 1.4, hx = f;
    for (const p of J.props || []) {
      if ((p.t === 'bar' || p.t === 'rod') && !across) {
        // A bar across the body is measured from its middle, so each index finger points toward it
        // (measured from one end, both hands get one direction: a mixed grip).
        const a = p.t === 'rod' ? norm(sub(p.b, p.a)) : norm(p.axis || [0, 0, 1]), c = p.t === 'rod' ? (Math.abs(a[2]) > 0.7 ? mix(p.a, p.b, 0.5) : p.a) : p.c;
        const off = sub(L.hand, c), along = dot(off, a), d = len(sub(off, mul(a, along)));
        // sup: palms toward the lifter (chin-ups), index fingers outward.
        // Bars are gripped where the figure's hand is on them (the rack's hand sits 6 cm off), rods within 6.
        if (d < (p.t === 'bar' ? 4 : 6)) { grip = 'wrap'; rb = p.t === 'rod' ? p.r || 1.6 : 1.4; across = mul(a, (along > 0 ? -1 : 1) * (p.sup ? -1 : 1)); }
        // A bar resting just past the palm (the front squat's rack): the wrist bends back so the hand
        // points at the bar, the bar lies across the fingers and they curl over it.
        else if (d < 9 && p.t === 'bar') { grip = 'rack'; hx = norm(add(f, mul(norm(sub(add(c, mul(a, along)), L.hand)), RACK_BEND))); across = mul(a, along > 0 ? 1 : -1); }
      } else if (p.t === 'db' && !across && dist(L.hand, p.c) < 18) {
        const a = norm(p.axis);
        grip = 'wrap'; rb = 1.6;
        // Index finger to the front (neutral) or toward the middle.
        across = dot(a, [1, 0, 0]) > 0.3 || dot(a, [0, 1, 0]) > 0.3 ? a : mul(a, -k * Math.sign(a[2] || 1));
      }
    }
    if (!across && L.hand[1] < 4 && opts.floorHands !== false) {
      // Flat on the floor: fingers along a lying forearm, or forward when it stands up (push-ups).
      grip = 'flat'; hx = Math.abs(f[1]) < 0.7 ? flatten(f) : flatten(sub(J.head, J.hipC));
      const ac = norm(cross([0, 1, 0], hx));
      across = dot(ac, sub(J.hipC, L.hand)) >= 0 ? ac : mul(ac, -1);
    }
    if (!across) across = mul([0, 0, 1], -k);
    out[k] = { grip, across, rb, hx };
  }
  return out;
}

// The posed skin, in cm: Float32Array of xyz per vertex. With opts.normals (an array to fill) and a
// body that carries rest normals, the normals turn with their bones too.
export function poseBody(body, J, opts = {}) {
  const R = restOf(body), M = new Array(body.bones.length), B = body.boneIx;
  stats = opts.stats || null;
  const side = len(sub(J.s[1].hip, J.s[-1].hip)) > 1 ? norm(sub(J.s[1].hip, J.s[-1].hip)) : [0, 0, 1];
  const ax = sub(J.shC, J.hipC), tF = frame(ax, side);
  M[B.torso] = boneM(R.torsoF, R.hipMid, tF, J.hipC, len(ax) / len(R.torsoAx));
  // The rib cage follows the shoulder line, so a twist turns the chest against the hips.
  const sideS = len(sub(J.s[1].sh, J.s[-1].sh)) > 1 ? norm(sub(J.s[1].sh, J.s[-1].sh)) : side;
  M[B.chest] = boneM(R.chestF, R.hipMid, frame(ax, sideS), J.hipC, len(ax) / len(R.torsoAx));
  const T = M[B.torso], C = M[B.chest], N = apply(C, R.neck), fwd = norm(applyV(C, R.fwd));
  // Head: the figure's head point sits straight along the trunk when the head is neutral, so its
  // turn away from the trunk line turns the head, and half of that turns the neck.
  const hd0 = norm(sub(J.head, J.shC)), tilt = turnFrom(norm(ax), hd0), half = turnFrom(norm(ax), norm(add(norm(ax), hd0)));
  const tside = norm(applyV(C, R.side));
  M[B.head] = boneM(R.headF, R.neck, frame(applyV(tilt, applyV(C, R.headAx)), applyV(tilt, tside)), N);
  M[B.neck] = boneM(R.neckF, R.neck, frame(applyV(half, applyV(C, R.neckF[0])), applyV(half, tside)), N);
  const hands = opts.hands || handsFor(J, opts), GM = {};
  for (const k of [1, -1]) {
    const s = k === 1 ? 'R' : 'L', H = R[s], L = J.s[k], b = (n) => B[`${n}.${s}`];
    // Arm. The shoulder rides on the trunk, moved by any shrug the figure has.
    const shrug = sub(L.sh, add(J.shC, mul(sideS, k * 19)));
    const sh0 = add(apply(C, H.sh), len(shrug) < 10 ? shrug : [0, 0, 0]), el = L.elbow;
    // Shoulder rise: an arm raised toward overhead lifts the shoulder girdle, turning it up about the
    // chest's front axis round the breastbone, so the shoulder joint rises and the chest skin round it
    // follows (as the collarbone and shoulder blade do), instead of the armpit and trap tearing.
    const Cr = C.rig || C, upC = norm(applyV(Cr, R.torsoAx)), sc = add(apply(C, H.sc), sub(sh0, apply(C, H.sh)));
    const lift = GIRDLE * sm01((dot(norm(sub(el, sh0)), upC) - 0.1) / 0.85);
    const G = rotAbout(mul(fwd, -k), lift, sc), sh = apply(G, sh0);
    GM[s] = lift > 0.01 ? compose(G, Cr) : null;
    const hd = hands[k], g = gripOf(body, R, s, hd.grip === 'rack' ? 'cup' : hd.grip, hd.rb);
    const back = norm(add(mul(fwd, -1), mul(side, 0.25 * k)));
    // Hand first: its grip point goes on the figure's hand point, its axis along the forearm (or
    // flat on the floor), index finger along `across`.
    const hFt = frame(hd.grip === 'flat' || hd.grip === 'rack' ? hd.hx : norm(sub(L.hand, el)), hd.across);
    // In the rack the figure's hand point is the wrist (figure-lifts.js puts it a forearm from the elbow).
    const hM0 = boneM(H.hF, H.wr, hFt, [0, 0, 0]), gp = apply(hM0, g.g), wr = hd.grip === 'rack' ? L.hand : sub(L.hand, gp);
    const hM = boneM(H.hF, H.wr, hFt, wr);
    M[b('hand')] = hM;
    for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) M[b(`f${f}-${j}`)] = compose(hM, g[`f${f}-${j}`]);
    const ob = elbowBack(sh, el, wr, back);
    const uaS = dist(el, sh) / H.uaL, ua = boneM(H.uaF, H.sh, frame(sub(el, sh), ob), sh, uaS);
    // The arm's roll about its own length (the olecranon's turn) is taken by the skin near the elbow;
    // the skin round the shoulder takes only the arm's swing away from the chest, as the humerus
    // turns under the deltoid. Skin weighted to both chest and arm then blends two frames that differ
    // by the swing alone, so it does not tear when the arm is rolled far (back squat, overhead).
    const Gr = GM[s] || Cr, a0 = norm(applyV(Gr, H.uaF[0])), ad = norm(sub(el, sh)), swing = turnFrom(a0, ad);
    ua.sw = boneM(H.uaF, H.sh, frame(ad, applyV(swing, applyV(Gr, H.uaF[1]))), sh, uaS);
    ua.tw = { h: H.sh, a: H.uaF[0], L: H.uaL, g: up((Math.acos(Math.max(-1, Math.min(1, dot(a0, ad)))) * 180) / Math.PI) };
    M[b('upperarm')] = ua;
    M[b('forearm1')] = boneM(H.fa1F, H.el, frame(sub(wr, el), ob), el, dist(wr, el) / H.faL);
    M[b('forearm2')] = boneM(H.fa2F, H.el, frame(sub(wr, el), hFt[1]), el, dist(wr, el) / H.faL);
    // Leg. The hip joint rides on the pelvis.
    const hip = apply(T, H.hip), ff = flatten(sub(L.toe, L.heel)), kf = kneeFront(hip, L.knee, L.ankle, ff);
    M[b('thigh')] = boneM(H.thF, H.hip, frame(sub(L.knee, hip), kf), hip, dist(L.knee, hip) / H.thL);
    M[b('shin')] = boneM(H.shF, H.knee, frame(sub(L.ankle, L.knee), kf), L.knee, dist(L.ankle, L.knee) / H.shL);
    M[b('foot')] = boneM(H.ftF, H.ank, frame(sub(L.toe, L.heel), [0, 1, 0]), L.ankle);
  }
  // opts.mats: the head's transform for the renderer, and the chest and upper arms for the checks.
  if (opts.mats) { opts.mats.head = M[B.head]; opts.mats.ua = M[B['upperarm.R']]; opts.mats.uaL = M[B['upperarm.L']]; opts.mats.ch = M[B.chest]; }
  const src = body.pos, bi = body.bi, bw = body.bw, n = body.nV, out = opts.out || new Float32Array(n * 3);
  const rn = opts.normals && body.nrm, on = opts.normals;
  // Dual quaternion skinning: each vertex's bones blended as rigid moves (linear blending of
  // matrices pulls skin in toward a joint and folds it when the bones turn far apart). Stretch
  // along a bone is blended first, on its own.
  const DQ = M.map((m) => (m ? dualQuat(m.rig || m) : null));
  const SW = M.map((m) => (m && m.sw ? alignQ(dualQuat(m.sw.rig || m.sw), dualQuat(m.rig || m)) : null));
  const GQ = ['R', 'L'].map((s) => (GM[s] ? [R.gw[s], alignQ(dualQuat(GM[s]), DQ[B.chest])] : null)).filter(Boolean);
  for (let i = 0; i < n; i++) {
    let x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2];
    let sx = 0, sy = 0, sz = 0, W = 0, q0 = null;
    const d = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let j = 0; j < 4; j++) {
      const w8 = bw[i * 4 + j];
      if (!w8) continue;
      const b = bi[i * 4 + j], m = M[b], w = w8 / 255;
      let q = DQ[b];
      if (SW[b]) {
        const t = m.tw, f = smooth(((x - t.h[0]) * t.a[0] + (y - t.h[1]) * t.a[1] + (z - t.h[2]) * t.a[2]) / t.L), g = ROLL_G + (1 - ROLL_G) * t.g, ff = g + (1 - g) * f;
        q = q.map((v, k) => SW[b][k] * (1 - ff) + v * ff);
      }
      if (b === B.chest) for (const [gw, gq] of GQ) if (gw[i] > 0) { const u = gw[i]; q = q.map((v, k) => v * (1 - u) + gq[k] * u); }
      if (!q0) q0 = q; // the other bones blend the short way from this vertex's own first bone
      const st = m.str;
      if (st) { const e = ((x - st.h[0]) * st.a[0] + (y - st.h[1]) * st.a[1] + (z - st.h[2]) * st.a[2]) * st.k; sx += w * (x + st.a[0] * e); sy += w * (y + st.a[1] * e); sz += w * (z + st.a[2] * e); }
      else { sx += w * x; sy += w * y; sz += w * z; }
      const sg = q[0] * q0[0] + q[1] * q0[1] + q[2] * q0[2] + q[3] * q0[3] < 0 ? -w : w;
      for (let k = 0; k < 8; k++) d[k] += sg * q[k];
      W += w;
    }
    x = sx / W; y = sy / W; z = sz / W;
    const l = Math.hypot(d[0], d[1], d[2], d[3]);
    const qw = d[0] / l, qx = d[1] / l, qy = d[2] / l, qz = d[3] / l, ew = d[4] / l, ex = d[5] / l, ey = d[6] / l, ez = d[7] / l;
    // Rotate: v + 2 q x (q x v + w v); translate: 2 (w e - ew q + q x e).
    const rot = (vx, vy, vz) => {
      const cx = qy * vz - qz * vy + qw * vx, cy = qz * vx - qx * vz + qw * vy, cz = qx * vy - qy * vx + qw * vz;
      return [vx + 2 * (qy * cz - qz * cy), vy + 2 * (qz * cx - qx * cz), vz + 2 * (qx * cy - qy * cx)];
    };
    const r = rot(x, y, z);
    const tx = 2 * (qw * ex - ew * qx + qy * ez - qz * ey), ty = 2 * (qw * ey - ew * qy + qz * ex - qx * ez), tz = 2 * (qw * ez - ew * qz + qx * ey - qy * ex);
    out[i * 3] = r[0] + tx; out[i * 3 + 1] = r[1] + ty; out[i * 3 + 2] = r[2] + tz;
    if (rn) { const nn = rot(rn[i * 3], rn[i * 3 + 1], rn[i * 3 + 2]), nl = Math.hypot(nn[0], nn[1], nn[2]) || 1; on[i * 3] = nn[0] / nl; on[i * 3 + 1] = nn[1] / nl; on[i * 3 + 2] = nn[2] / nl; }
  }
  return out;
}

// Normals where the skin bends: the skinned normals (the body's rest normals turned with their bones)
// keep the sculpt's smooth shading, but where skin stretches, folds or twists (armpits, the underside of
// a raised arm, the front of the shoulder in a front squat) the surface turns away from them, and the
// light then lands as dark streaks and wrong shadows. There the normals of the posed surface take
// over: fully when the two differ by more than about 70 degrees, not at all within 30.
export function bendNormals(body, P, N) {
  const n = body.nV, T = body.tris, F = new Float32Array(n * 3);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { F[v] += fx; F[v + 1] += fy; F[v + 2] += fz; }
  }
  for (let i = 0; i < n * 3; i += 3) {
    const l = Math.hypot(F[i], F[i + 1], F[i + 2]);
    if (l < 1e-9) continue;
    const fx = F[i] / l, fy = F[i + 1] / l, fz = F[i + 2] / l, d = fx * N[i] + fy * N[i + 1] + fz * N[i + 2];
    const t = Math.max(0, Math.min(1, (BEND_HI - d) / (BEND_HI - BEND_LO))), k = t * t * (3 - 2 * t);
    if (!k) continue;
    const x = N[i] * (1 - k) + fx * k, y = N[i + 1] * (1 - k) + fy * k, z = N[i + 2] * (1 - k) + fz * k, m = Math.hypot(x, y, z) || 1;
    N[i] = x / m; N[i + 1] = y / m; N[i + 2] = z / m;
  }
  return N;
}
let BEND_HI = 0.87, BEND_LO = 0.34;
export function setBend(hi, lo) { BEND_HI = hi; BEND_LO = lo; } // for tuning (render.html bend=)

// Per-vertex muscle values for an exercise: [main, also worked], each in -1..1, positive inside.
export function muscleValues(body, prime = [], second = []) {
  const n = body.nV, nm = body.muscles.length, a = new Float32Array(n).fill(-1), b = new Float32Array(n).fill(-1);
  const ix = (list) => list.map((m) => body.muscles.indexOf(m)).filter((i) => i >= 0);
  const P = ix(prime), S = ix(second).filter((i) => !P.includes(i)), under = underShorts(body), sI = body.muscles.indexOf('shorts');
  // The shorts cover the skin under them: a muscle that lies outside them (abs, lats, quads)
  // stops at their edge. One that lies under them (glutes, hip muscles) stays, drawn on the cloth (figure-gl.js).
  const val = (v, m) => { const f = body.mfield[v * nm + m] / 127; return under.has(m) || sI < 0 ? f : Math.min(f, -body.mfield[v * nm + sI] / 127); };
  for (let v = 0; v < n; v++) {
    for (const m of P) a[v] = Math.max(a[v], val(v, m));
    for (const m of S) b[v] = Math.max(b[v], val(v, m));
  }
  return [a, b];
}

// The muscles that sit under the shorts: drawn on the cloth rather than cut off by it.
const UNDER_SHORTS = ['glutes', 'abductors', 'hip-flexors', 'adductors'];
function underShorts(body) {
  return (body.under ||= new Set(UNDER_SHORTS.map((m) => body.muscles.indexOf(m)).filter((i) => i >= 0)));
}

// The shorts alone (positive on them): the shader lays them over any muscle under them.
export function shortsValues(body) {
  const nm = body.muscles.length, sI = body.muscles.indexOf('shorts'), a = new Float32Array(body.nV).fill(-1);
  if (sI >= 0) for (let v = 0; v < body.nV; v++) a[v] = body.mfield[v * nm + sI] / 127;
  return a;
}

// Clothes: shorts, and a sports top on the female build.
export function clothValues(body) {
  const sex = body.sex;
  const n = body.nV, nm = body.muscles.length, a = new Float32Array(n), sI = body.muscles.indexOf('shorts'), tI = body.muscles.indexOf('top');
  for (let v = 0; v < n; v++) a[v] = Math.max(body.mfield[v * nm + sI], sex === 'female' ? body.mfield[v * nm + tI] : -127) / 127;
  return a;
}

// After the mesh's normals are worked out: the head takes the smooth normals of its mannequin shape
// (turned with the head), blended by how much of the vertex belongs to the head.
export function headNormals(body, headM, nrm) {
  const hn = body.hn, hw = body.hw;
  if (!hn || !hw) return;
  for (let i = 0; i < body.nV; i++) {
    const w = hw[i] / 255;
    if (!w) continue;
    const x = hn[i * 3] / 127, y = hn[i * 3 + 1] / 127, z = hn[i * 3 + 2] / 127, m = headM;
    let X = m[0] * x + m[1] * y + m[2] * z, Y = m[4] * x + m[5] * y + m[6] * z, Z = m[8] * x + m[9] * y + m[10] * z;
    X = nrm[i * 3] * (1 - w) + X * w; Y = nrm[i * 3 + 1] * (1 - w) + Y * w; Z = nrm[i * 3 + 2] * (1 - w) + Z * w;
    const l = Math.hypot(X, Y, Z) || 1;
    nrm[i * 3] = X / l; nrm[i * 3 + 1] = Y / l; nrm[i * 3 + 2] = Z / l;
  }
}
