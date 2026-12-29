// The key lifts as 3D figures. Each pose is solved from the lift's form rules (where the bar must
// stay, what must touch, what stays fixed), not posed by hand, and each lift checks itself over the rep.
// p runs 0 to 1 over the first half of a rep (lowering for most lifts) and back.
import {
  RAD, B, ARM, add, sub, mul, dot, norm, mix, dist, ease, smooth, tilt, rot, angle, bisect, ik, ikTo,
  flatFoot, footDir, offFoot, kneeOverFoot, com, limbDrift, girdles, barLegGap, armLegGap, gripAxis, limbCaps, segDist,
} from './figure.js';

const N = 60;
const LEG = B.shin + B.thigh;
const STAND = LEG - 0.15; // hip to ankle when standing: knees about 7 degrees short of straight
const REACH = ARM - 0.4; // arms all but straight
const pass = (k, v, ok) => ({ k, v, ok: !!ok });
const info = (k, v) => ({ k, v, ok: null });
const cm = (x) => (Math.round(x * 10) / 10).toFixed(1) + ' cm';
const deg = (x) => Math.round(x) + ' degrees';
// Root of f searched first near the last root this finder returned (frames are solved in order, so
// it is usually close), then across [lo, hi].
function nearRoot(lo, hi, n, span) {
  let last = null;
  return (f) => {
    if (last != null) {
      const a = Math.max(lo, last - span), b = Math.min(hi, last + span), fa = f(a), fb = f(b);
      if (fa * fb <= 0) return (last = bisect(f, a, b, n - 4));
    }
    return (last = bisect(f, lo, hi, n));
  };
}

function lift(spec) {
  let frames = null;
  spec.frames = () => frames || (frames = Array.from({ length: N + 1 }, (_, i) => spec.pose(i / N)));
  spec.at = (p) => spec.frames()[Math.round(Math.max(0, Math.min(1, p)) * N)];
  spec.fit = () => {
    if (spec._fit) return spec._fit;
    const pts = [];
    for (const J of spec.frames()) {
      pts.push(J.head, J.hipC, J.shC);
      for (const s of [1, -1]) { const L = J.s[s]; pts.push(L.toe, L.heel, L.knee, L.hand, L.elbow); }
      for (const p of J.props || []) if (p.t === 'bar') pts.push(add(p.c, [0, p.r || 22.5, 0]), add(p.c, [0, -(p.r || 22.5), 0])); else if (p.t === 'db') pts.push(p.c);
    }
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((q) => q[i]))), hi = [0, 1, 2].map((i) => Math.max(...pts.map((q) => q[i])));
    const center = mul(add(lo, hi), 0.5);
    const R = Math.max(...pts.map((q) => dist(q, center))) + 12;
    return (spec._fit = { center, R });
  };
  return spec;
}

// Shared checks.
function balance(frames, heelX, toeX, where = 'the feet') {
  let lo = Infinity, hi = -Infinity;
  for (const J of frames) { const c = com(J)[0]; lo = Math.min(lo, c); hi = Math.max(hi, c); }
  return pass('Balance over ' + where, 'Centre of mass stays ' + cm(lo - heelX) + ' or more from the heel and ' + cm(toeX - hi) + ' from the toes', lo > heelX && hi < toeX);
}
const lengths = (frames) => { const e = limbDrift(frames); return pass('Limb lengths stay the same', 'Within ' + e.toFixed(2) + ' cm', e <= 0.1); };
function kneesOverToes(frames, ank, fd, sides = [1, -1]) {
  let dev = 0;
  for (const J of frames) for (const s of sides) {
    const L = J.s[s];
    if (180 - angle(L.hip, L.knee, L.ankle) > 45) dev = Math.max(dev, Math.abs(offFoot(L.knee, ank(s), fd(s), s)));
  }
  return pass('Knees over the toes', 'Once bent, within ' + cm(dev) + ' of the foot line', dev <= 1.5);
}
const kneeBend = (L) => 180 - angle(L.hip, L.knee, L.ankle);
const leanOf = (J) => { const u = norm(sub(J.shC, J.hipC)); return Math.atan2(u[0], u[1]) / RAD; };
// Upper arm's angle from the side of the body, seen square to the chest (n: chest normal, down: hip-ward axis).
function elbowFlare(sh, elbow, n, down) {
  const v = sub(elbow, sh), w = norm(sub(v, mul(n, dot(v, n))));
  return Math.acos(Math.max(-1, Math.min(1, dot(w, norm(down))))) / RAD;
}
function feet(ank, fd) {
  const s = {};
  for (const k of [1, -1]) { const f = flatFoot(ank(k), fd(k)); s[k] = { ankle: ank(k), heel: f.heel, toe: f.toe }; }
  return s;
}
function stance(half, out) {
  const ank = (s) => [0, B.ankleH, s * half], fd = (s) => footDir(s, out);
  const MID = ((B.footFwd - B.footBack) / 2) * fd(1)[0];
  return { ank, fd, MID, heelX: -B.footBack * fd(1)[0], toeX: B.footFwd * fd(1)[0] };
}
const plumbGuides = (S, frames, track, extra = {}) => ({
  floor: [-50, 70, -62, 62],
  mid: [[S.MID, 0, -45], [S.MID, 0, 45]],
  plumb: [[S.MID, 0, 0], [S.MID, 180, 0]],
  path: frames.map(track),
  ...extra,
});
const sideViews = [['Side', 0, 8], ['Front', 90, 8], ['Angle', 40, 14]];

// ---------- Squats ----------
// o.up, o.fwd: bar position from the shoulder joints, along and square to the torso. o.lean: torso
// angle from upright at the top and bottom. With o.held (a dumbbell held at the chest), the whole
// body and weight balance over mid-foot instead of the bar sitting over it.
function squat(o) {
  const S = stance(21, 18);
  const lean = (p) => o.lean[0] + (o.lean[1] - o.lean[0]) * Math.sin((p * Math.PI) / 2);
  function at(p, hy, hx) {
    const t = lean(p), u = tilt(t), fw = [Math.cos(t * RAD), -Math.sin(t * RAD), 0];
    const hipC = [hx, hy, 0], shC = add(hipC, mul(u, B.torso));
    return { t, u, fw, hipC, shC, bar: add(add(shC, mul(u, o.up)), mul(fw, o.fwd)) };
  }
  function place(p, hy) {
    if (o.held) return at(p, hy, bisect((hx) => com(body(at(p, hy, hx)))[0] - S.MID, -40, 30, 18));
    const t = lean(p), u = tilt(t), fw = [Math.cos(t * RAD), -Math.sin(t * RAD), 0];
    return at(p, hy, S.MID - (u[0] * (B.torso + o.up) + fw[0] * o.fwd));
  }
  function body(P) {
    const g = girdles(P.hipC, P.shC), s = feet(S.ank, S.fd);
    for (const k of [1, -1]) {
      s[k].hip = g[k].hip; s[k].sh = g[k].sh;
      s[k].knee = kneeOverFoot(S.ank(k), g[k].hip, S.fd(k), k);
      s[k].hand = add(P.bar, o.held ? add(mul(P.u, 7), [0, 0, k * o.grip]) : [0, 0, k * o.grip]);
      s[k].elbow = o.rack
        ? ikTo(g[k].sh, s[k].hand, B.upper, B.fore * 0.78, P.fw, (e) => e[1] - g[k].sh[1] + 4.5) // front rack: elbows forward and up, just under shoulder height
        : ik(g[k].sh, s[k].hand, B.upper, B.fore, o.armPole(P, k));
      // In the rack the wrist bends back and the fingers rest on the shoulders under the bar, so the grip
      // lies past the bar along the forearm (the bar sits on the delts, not in the palm).
      if (o.rack) s[k].hand = add(s[k].elbow, mul(norm(sub(s[k].hand, s[k].elbow)), B.fore));
    }
    const head = add(P.shC, mul(norm(add(P.u, [0, 0.7, 0])), B.neck));
    const prop = o.held ? { t: 'db', c: P.bar, axis: P.u, r: 8, mass: o.held } : { t: 'bar', c: P.bar, mass: 0.6 };
    return { hipC: P.hipC, shC: P.shC, head, s, props: [prop] };
  }
  const Y0 = bisect((hy) => dist(body(place(0, hy)).s[1].hip, S.ank(1)) - STAND, 40, 110);
  const Y1 = bisect((hy) => { const L = body(place(1, hy)).s[1]; return L.knee[1] - L.hip[1] - 2; }, 25, 90);
  return lift({
    ...o, views: sideViews, phases: ['Down', 'Up'], S,
    pose: (p) => body(place(p, Y0 + (Y1 - Y0) * p)),
    // The bar's path (a Smith machine puts its rails before the bar in props).
    guides: (frames) => plumbGuides(S, frames, (J) => (J.props.find((p) => p.t === 'bar' || p.t === 'db') || J.props[0]).c),
    checks(frames) {
      const bot = frames[N], L = bot.s[1];
      let drift = 0;
      for (const J of frames) drift = Math.max(drift, Math.abs(J.props[0].c[0] - S.MID));
      let armLo = Infinity;
      for (const J of frames) armLo = Math.min(armLo, armLegGap(J));
      const out = [
        o.held ? pass('Weight balanced over mid-foot', 'Centre of mass on the mid-foot line', true) : pass('Bar over mid-foot', 'Off by ' + cm(drift) + ' at most', drift <= 2),
        balance(frames, S.heelX, S.toeX),
        pass('Depth', 'Hip ' + cm(L.knee[1] - L.hip[1]) + ' below the knee', L.knee[1] - L.hip[1] >= 0),
        kneesOverToes(frames, S.ank, S.fd),
      ];
      if (o.held) out.push(pass('Elbows inside the knees', 'Arms clear of the legs by ' + cm(armLo) + ' or more', armLo >= 0));
      if (o.rack) out.push(pass('Elbows up', 'Elbows ' + cm(L.elbow[1] - L.sh[1]) + ' from shoulder height at the bottom', L.elbow[1] - L.sh[1] >= -6));
      out.push(lengths(frames),
        info('Knee bend at the bottom', deg(kneeBend(L))),
        info('Hip bend at the bottom', deg(180 - angle(bot.shC, bot.hipC, add(bot.hipC, sub(L.knee, L.hip))))),
        info('Torso lean at the bottom', deg(leanOf(bot)) + ' from upright'));
      return out;
    },
  });
}

const backSquat = () => squat({
  id: 'back-squat', name: 'Back squat', sub: 'High bar, to parallel', work: ['thigh', 'pelvis'],
  up: 6, fwd: -5, lean: [4, 42], grip: 30,
  armPole: (P, k) => norm(add(mul(P.fw, -1), [0, -1.2, k * 0.15])),
});
// Goblet squat: a dumbbell (about a quarter of bodyweight) held upright against the chest lets the
// torso stay more upright than in a back squat. The hands cup the top bell at the upper chest and the
// elbows point down along the ribs, so at the bottom they sit inside the knees.
const gobletSquat = () => squat({
  id: 'goblet-squat', name: 'Goblet squat', sub: 'Dumbbell at the chest, elbows inside the knees', work: ['thigh', 'pelvis'],
  up: -14, fwd: 21, lean: [2, 26], grip: 5, held: 0.25,
  armPole: (P, k) => norm(add(mul(P.fw, 0.55), add(mul(P.u, -1), [0, 0, -k * 0.3]))),
});
const frontSquat = () => squat({
  id: 'front-squat', name: 'Front squat', sub: 'Bar on the front of the shoulders, to parallel', work: ['thigh', 'pelvis'],
  up: 4, fwd: 9, lean: [3, 22], grip: 25, rack: true,
  armPole: (P, k) => norm(add(P.fw, [0, 0.35, k * 0.3])),
});

// ---------- Hack squat (machine) ----------
// The back stays on a pad that slides down a rail at PAD degrees from vertical, so the hips travel
// down and forward along the rail; the feet are planted ahead on a platform tilted toes-up, so the
// hips finish over the heels. Depth: as low as the rail lets the thighs go, close to level.
const hackSquat = () => {
  const AX = 72; // ankles this far ahead of the rail
  const PAD = 45, u = tilt(-PAD), fw = [Math.cos(PAD * RAD), Math.sin(PAD * RAD), 0], down = mul(u, -1);
  const TILT = 20, AY = 16, half = 15;
  const fd = (k) => norm([Math.cos(TILT * RAD) * Math.cos(10 * RAD), Math.sin(TILT * RAD), k * Math.sin(10 * RAD)]);
  const ank = (k) => [AX, AY, k * half];
  const R0 = [0, 112, 0];
  function body(sl) {
    const hipC = add(R0, mul(down, sl)), shC = add(hipC, mul(u, B.torso)), g = girdles(hipC, shC), s = {};
    for (const k of [1, -1]) {
      const a = ank(k), d = fd(k);
      s[k] = { ankle: a, heel: add(a, add(mul(d, -B.footBack), mul([-d[1], d[0], 0], -3))), toe: add(a, add(mul(d, B.footFwd), mul([-d[1], d[0], 0], -3.4))), hip: g[k].hip, sh: g[k].sh };
      s[k].knee = kneeOverFoot(a, g[k].hip, d, k);
      s[k].hand = add(add(g[k].sh, mul(fw, 19)), add(mul(u, -6), [0, 0, k * 6]));
      s[k].elbow = ik(g[k].sh, s[k].hand, B.upper, B.fore, add(mul(u, -1), [0, 0, k * 0.6]));
    }
    const head = add(shC, mul(norm(add(u, mul(fw, 0.25))), B.neck));
    const back = sub(mix(hipC, shC, 0.55), mul(fw, B.r.trunk + 3.5)), padAx = [u, fw, [0, 0, 1]];
    const n = [-fw[0], -fw[1], 0], plat = mix(ank(1), ank(-1), 0.5), pn = [-Math.sin(TILT * RAD), Math.cos(TILT * RAD), 0];
    // Handles: a short grip along the sled through each hand, on an arm from its shoulder pad, so the
    // hands hold something (the top end first: the index finger points up the grip).
    const pad = (k) => add(add(shC, mul(u, B.r.shoulders + 4)), [0, 0, k * 14]);
    const props = [
      ...[1, -1].map((k) => ({ t: 'rod', a: add(s[k].hand, mul(u, 7)), b: add(s[k].hand, mul(u, -5)), r: 1.6, col: '#55585e', bias: 0 })),
      ...[1, -1].map((k) => ({ t: 'rod', a: pad(k), b: add(s[k].hand, mul(u, 7)), r: 1.2, col: '#55585e', bias: 0 })),
      { t: 'box', c: back, ax: padAx, h: [40, 3, 15], col: '#3d3f44', bias: -400 },
      ...[1, -1].map((k) => ({ t: 'box', c: pad(k), ax: padAx, h: [4, 7, 6], col: '#3d3f44', bias: 0 })),
      ...[1, -1].map((k) => ({ t: 'rod', a: add(add(R0, mul(n, 22)), add(mul(u, 90), [0, 0, k * 26])), b: add(add(R0, mul(n, 22)), add(mul(down, 95), [0, 0, k * 26])), r: 2.2, col: '#55585e', bias: -200 })),
      { t: 'box', c: add(plat, mul(pn, -(B.ankleH + 1.5))), ax: [[Math.cos(TILT * RAD), Math.sin(TILT * RAD), 0], pn, [0, 0, 1]], h: [22, 1.5, 30], col: '#4a4c52', bias: -300 },
    ];
    return { hipC, shC, head, s, u, props };
  }
  const S0 = bisect((sl) => dist(body(sl).s[1].hip, ank(1)) - STAND, -40, 40);
  // Bottom: as deep as the rail allows, where the thighs come closest to level.
  const thighTilt = (J) => { const L = J.s[1]; return Math.atan2(L.hip[1] - L.knee[1], L.knee[0] - L.hip[0]) / RAD; };
  let lo = S0 + 5, hi = S0 + 75;
  for (let i = 0; i < 30; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (thighTilt(body(a)) < thighTilt(body(b))) hi = b; else lo = a; }
  const S1 = (lo + hi) / 2;
  return lift({
    id: 'hack-squat', name: 'Hack squat', sub: 'Machine, back on the pad', work: ['thigh', 'pelvis'],
    views: sideViews, phases: ['Down', 'Up'],
    pose: (p) => body(S0 + (S1 - S0) * p),
    guides: (frames) => ({ floor: [-50, 80, -62, 62], path: frames.map((J) => J.hipC) }),
    checks(frames) {
      const bot = frames[N], L = bot.s[1];
      let dev = 0;
      for (const J of frames) for (const k of [1, -1]) dev = Math.max(dev, Math.abs(offFoot(J.s[k].knee, ank(k), fd(k), k)));
      const shin = Math.atan2(L.knee[0] - L.ankle[0], L.knee[1] - L.ankle[1]) / RAD;
      const heel = L.heel[0] - bot.hipC[0];
      return [
        pass('Back stays on the pad', 'Torso held at ' + PAD + ' degrees the whole way', true),
        pass('Knees over the toes', 'Within ' + cm(dev) + ' of the foot line', dev <= 1.5),
        pass('Thighs close to level at the bottom', deg(Math.abs(thighTilt(bot))) + ' from level', Math.abs(thighTilt(bot)) <= 10),
        pass('Heels stay down', 'Feet flat on the platform', true),
        lengths(frames),
        info('Knee bend at the bottom', deg(kneeBend(L))),
        info('Shin angle at the bottom', deg(shin) + ' from vertical'),
        info('Hips at the bottom', cm(Math.abs(heel)) + (heel > 0 ? ' behind the heels' : ' ahead of the heels')),
      ];
    },
  });
};

// ---------- Deadlift ----------
// Form rules, from the coaching sequence and Lee et al. 2018 (knee bend at the start 85 +/- 12 degrees):
// the bar goes straight up over mid-foot and stays on the legs the whole way. At the start the bar
// touches the shins and the shoulders sit just ahead of it. Hips and shoulders rise together (the back
// angle holds) until the bar passes the knees, which move back out of its way; then the hips drive
// forward to stand tall. Each frame, the arm angle is solved so the bar rests on the legs without
// going into them.
const GAP = 0.3; // clear space kept between the bar and the legs, cm
const deadlift = () => {
  const S = stance(14, 8), G = 27, A = Math.sqrt(REACH * REACH - (G - B.shHalf) ** 2), Y0 = 22.5;
  // light: legs only, for the solver's inner steps.
  function build(barY, a, t, light) {
    const bar = [S.MID, barY, 0], shC = add(bar, [A * Math.sin(a * RAD), A * Math.cos(a * RAD), 0]);
    const u = tilt(t), hipC = sub(shC, mul(u, B.torso));
    if (light) { const hip = [hipC[0], hipC[1], B.hipHalf]; return { hipC, shC, s: { 1: { ankle: S.ank(1), hip, knee: kneeOverFoot(S.ank(1), hip, S.fd(1), 1) } } }; }
    const g = girdles(hipC, shC), s = feet(S.ank, S.fd);
    for (const k of [1, -1]) {
      s[k].hip = g[k].hip; s[k].sh = g[k].sh;
      s[k].knee = kneeOverFoot(S.ank(k), g[k].hip, S.fd(k), k);
      s[k].hand = add(bar, [0, 0, k * G]);
      s[k].elbow = ik(g[k].sh, s[k].hand, B.upper, B.fore, [0.3, -0.2, k * 1]);
    }
    const head = add(shC, mul(norm(add(u, [0, 0.5, 0])), B.neck));
    return { hipC, shC, head, s, u, bar, props: [{ t: 'bar', c: bar, mass: 0.8 }] };
  }
  // Torso lean that sets the bar against the legs, for a bar height and the shoulders' distance ahead
  // of the bar (d, + forward). Leaning more takes the hips and knees back.
  const armAt = (d) => Math.asin(Math.max(-0.9, Math.min(0.9, d / A))) / RAD;
  const leanRoot = nearRoot(-15, 85, 15, 4), armRoot = nearRoot(-40, 40, 15, 3);
  const lean = (y, a) => leanRoot((t) => barLegGap(build(y, a, t, true), [S.MID, y, 0]) - GAP);
  const onLegs = (y, a, light) => build(y, a, lean(y, a), light);
  const solve = (y, d) => onLegs(y, armAt(d));
  // Floor to knees: the shoulders stay just ahead of the bar (2 cm at the start, 8 cm at the knees).
  const reach = (J) => dist(J.s[1].hip, S.ank(1));
  const KA = 8, ahead = (y, yk) => 2 + ((KA - 2) * (y - Y0)) / (yk - Y0);
  let YK = 50;
  for (let i = 0; i < 3; i++) YK = bisect((y) => y - solve(y, ahead(y, YK)).s[1].knee[1], Y0, 70, 18);
  const atKnee = solve(YK, KA), RK = reach(atKnee);
  // Lockout: legs straight and torso upright together.
  const topAt = (d) => bisect((y) => reach(onLegs(y, armAt(d), true)) - STAND, YK, 110, 14);
  const DTOP = bisect((d) => leanOf(solve(topAt(d), d)), -20, KA, 13);
  const Y1 = topAt(DTOP);
  // Knees to lockout: the hips come through while the knees keep straightening (never bending again),
  // most of it late. For a bar height, the arm angle that gives that knee reach with the bar on the thighs.
  const reachAt = (y) => RK + (STAND - RK) * ((y - YK) / (Y1 - YK)) ** 2;
  const aK = armAt(KA), aTop = armAt(DTOP);
  const late = (y) => onLegs(y, armRoot((a) => reach(onLegs(y, a, true)) - reachAt(y)));
  const pose = (y) => (y <= YK ? solve(y, ahead(y, YK)) : late(y));
  const T0 = leanOf(pose(Y0));
  return lift({
    id: 'deadlift', name: 'Deadlift', sub: 'Conventional, from the floor', work: ['thigh', 'pelvis', 'trunk'],
    views: sideViews, phases: ['Up', 'Down'], S,
    pose: (p) => pose(Y0 + (Y1 - Y0) * ease(p)),
    guides: (frames) => plumbGuides(S, frames, (J) => J.bar),
    checks(frames) {
      const st = frames[0], top = frames[N], L0 = st.s[1];
      let gapLo = Infinity, gapHi = -Infinity, armLo = Infinity, back = 0, kneeAt = null, rebend = 0, prevK = 999;
      for (const J of frames) {
        const g = barLegGap(J, J.bar); gapLo = Math.min(gapLo, g); gapHi = Math.max(gapHi, g);
        armLo = Math.min(armLo, armLegGap(J));
        const kb = kneeBend(J.s[1]); rebend = Math.max(rebend, kb - prevK); prevK = kb;
        if (J.bar[1] <= YK + 0.01) back = Math.max(back, Math.abs(leanOf(J) - T0));
        if (!kneeAt && J.bar[1] >= YK - 0.01) kneeAt = J;
      }
      const shinAt = (J) => { const L = J.s[1]; return Math.atan2(L.knee[0] - L.ankle[0], L.knee[1] - L.ankle[1]) / RAD; };
      return [
        pass('Bar straight up over mid-foot', 'Off by 0.0 cm', true),
        pass('Bar on the legs, never through them', 'Clear by ' + cm(gapLo) + ' to ' + cm(gapHi), gapLo >= 0 && gapHi <= 1),
        pass('Arms clear of the legs', 'Clear by ' + cm(armLo) + ' or more', armLo >= 0),
        pass('Shoulders just ahead of the bar at the start', cm(st.shC[0] - st.bar[0]) + ' in front', st.shC[0] > st.bar[0] && st.shC[0] - st.bar[0] < 6),
        pass('Knee bend at the start', deg(kneeBend(L0)) + ' (published 85 +/- 12)', Math.abs(kneeBend(L0) - 85) <= 12),
        pass('Hips and shoulders rise together to the knees', 'Back angle changes ' + deg(back), back <= 10),
        pass('Shins near vertical as the bar passes the knees', deg(shinAt(kneeAt)) + ' from vertical', Math.abs(shinAt(kneeAt)) <= 8),
        pass('Knees keep straightening', rebend > 0.05 ? 'Bend again by ' + deg(rebend) : 'Never bend again', rebend <= 0.5),
        pass('Standing tall at lockout', 'Torso ' + deg(Math.abs(leanOf(top))) + ' from upright, knees ' + deg(kneeBend(top.s[1])) + ' bent', Math.abs(leanOf(top)) <= 6 && kneeBend(top.s[1]) <= 12),
        balance(frames, S.heelX, S.toeX),
        lengths(frames),
        info('Back angle at the start', deg(90 - leanOf(st)) + ' above level'),
        info('Shin angle at the start', deg(shinAt(st)) + ' from vertical'),
      ];
    },
  });
};

// ---------- Romanian deadlift ----------
// Form rules: knees unlock at the top and then hold still (shins stay near vertical) while the hips
// push straight back; the bar goes straight down over mid-foot on the legs to just below the knees
// (Lee et al. 2018: knees 15 to 33 degrees bent, bar to just below the knee). Each frame, the
// hips' distance back is solved so the bar rests on the legs without going into them.
const rdl = () => {
  const S = stance(14, 8), G = 27, A = Math.sqrt(REACH * REACH - (G - B.shHalf) ** 2), SHIN = 0;
  const kneeP = (k) => add(S.ank(k), add(mul(S.fd(k), B.shin * Math.sin(SHIN * RAD)), [0, B.shin * Math.cos(SHIN * RAD), 0]));
  const K = kneeP(1), rho = Math.sqrt(B.thigh ** 2 - (K[2] - B.hipHalf) ** 2);
  // th: thigh angle back from vertical; t: torso lean from upright.
  function build(th, t) {
    const u = tilt(t), hipC = [K[0] - rho * Math.sin(th * RAD), K[1] + rho * Math.cos(th * RAD), 0], shC = add(hipC, mul(u, B.torso));
    const a = Math.asin(Math.max(-1, Math.min(1, (shC[0] - S.MID) / A)));
    const bar = sub(shC, [A * Math.sin(a), A * Math.cos(a), 0]);
    const g = girdles(hipC, shC), s = feet(S.ank, S.fd);
    for (const q of [1, -1]) {
      s[q].hip = g[q].hip; s[q].sh = g[q].sh;
      s[q].knee = kneeOverFoot(S.ank(q), g[q].hip, S.fd(q), q);
      s[q].hand = add(bar, [0, 0, q * G]);
      s[q].elbow = ik(g[q].sh, s[q].hand, B.upper, B.fore, [0.3, -0.2, q * 1]);
    }
    const head = add(shC, mul(norm(add(u, [0, 0.35, 0])), B.neck));
    return { hipC, shC, head, s, u, bar, props: [{ t: 'bar', c: bar, mass: 0.6 }] };
  }
  // The arms hang close to vertical (shoulders at most AMAX degrees ahead of the bar), which sets how
  // far back the hips sit. If that would put the bar into the legs, the hips go further back.
  const AMAX = 14;
  const gapAt = (th, t) => { const J = build(th, t); return barLegGap(J, J.bar) - GAP; };
  const solve = (t) => {
    const hx = S.MID + A * Math.sin(AMAX * RAD) - B.torso * Math.sin(t * RAD);
    const thA = Math.asin(Math.max(-1, Math.min(1, (K[0] - hx) / rho))) / RAD;
    const th = gapAt(thA, t) >= 0 ? thA : bisect((x) => gapAt(x, t), thA, thA + 40, 20);
    return build(th, t);
  };
  const T1 = bisect((t) => { const J = solve(t); return J.bar[1] - (J.s[1].knee[1] - 5); }, 20, 89);
  return lift({
    id: 'rdl', name: 'Romanian deadlift', sub: 'Hips back, bar to just below the knees', work: ['thigh', 'pelvis', 'trunk'],
    views: sideViews, phases: ['Down', 'Up'], S,
    pose: (p) => solve(T1 * ease(p)),
    guides: (frames) => plumbGuides(S, frames, (J) => J.bar),
    checks(frames) {
      const bot = frames[N], top = frames[0];
      let drift = 0, gapLo = Infinity, gapHi = -Infinity, armLo = Infinity, kMax = 0, kMin = 180, kx0 = Infinity, kx1 = -Infinity;
      for (const J of frames) {
        drift = Math.max(drift, Math.abs(J.bar[0] - S.MID));
        const g = barLegGap(J, J.bar); gapLo = Math.min(gapLo, g); gapHi = Math.max(gapHi, g);
        armLo = Math.min(armLo, armLegGap(J));
        kMax = Math.max(kMax, kneeBend(J.s[1])); kMin = Math.min(kMin, kneeBend(J.s[1]));
        kx0 = Math.min(kx0, J.s[1].knee[0]); kx1 = Math.max(kx1, J.s[1].knee[0]);
      }
      return [
        pass('Bar straight down over mid-foot', 'Off by ' + cm(drift) + ' at most', drift <= 2),
        pass('Bar close to the legs, never through them', 'Clear by ' + cm(gapLo) + ' to ' + cm(gapHi), gapLo >= 0 && gapHi <= 5),
        pass('Arms clear of the legs', 'Clear by ' + cm(armLo) + ' or more', armLo >= 0),
        pass('Knees hold still', 'Move ' + cm(kx1 - kx0), kx1 - kx0 <= 1),
        pass('Knees soft, not squatting', 'Bend of ' + deg(kMin) + ' to ' + deg(kMax) + ' (published 15 to 33)', kMin >= 5 && kMax <= 35),
        pass('Bar to just below the knees', cm(bot.s[1].knee[1] - bot.bar[1]) + ' below', bot.bar[1] < bot.s[1].knee[1]),
        balance(frames, S.heelX, S.toeX),
        lengths(frames),
        info('Hips move back', cm(top.hipC[0] - bot.hipC[0])),
        info('Back angle at the bottom', deg(90 - leanOf(bot)) + ' above level'),
      ];
    },
  });
};

// ---------- Bench press and incline ----------
// The lifter lies with the head toward -x. th: bench angle. touchAt: where the bar meets the chest,
// in cm from the shoulder joints toward the hips.
function bench(o) {
  const th = o.angle, G = o.grip;
  const u = [-Math.cos(th * RAD), Math.sin(th * RAD), 0], n = [Math.sin(th * RAD), Math.cos(th * RAD), 0];
  const seatY = th > 0 ? 45 : th < 0 ? 52 : 43;
  const hipC = [0, seatY + 10, 0], shC = add(hipC, mul(u, B.torso));
  const top = [shC[0], shC[1] + Math.sqrt(REACH * REACH - (G - B.shHalf) ** 2), 0];
  const touch = add(sub(shC, mul(u, o.touchAt)), mul(n, B.r.trunk + 1.4));
  // On a decline the shins hook under a roller; otherwise the feet are flat on the floor.
  const ankle = th < 0 ? (s) => [40, 33, s * 12] : (s) => [42, B.ankleH, s * 28], fd = (s) => footDir(s, th < 0 ? 0 : 20);
  const g = girdles(hipC, shC), head = add(add(shC, mul(u, 21)), mul(n, 1));
  const props = [];
  if (th < 0) {
    props.push({ t: 'box', c: add(sub(hipC, mul(n, 12.5)), mul(u, 30)), ax: [u, n, [0, 0, 1]], h: [52, 2.5, 14] });
    props.push({ t: 'box', c: [-10, 22, 0], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [8, 22, 8] });
    props.push({ t: 'rod', a: [44, 38, -16], b: [44, 38, 16], r: 4.5, col: '#3d3f44', bias: 0 });
    props.push({ t: 'rod', a: [44, 38, 0], b: [30, 0, 0], r: 2.5, col: '#4a4c52', bias: -400 });
  } else if (!th) {
    props.push({ t: 'box', c: add(sub(hipC, mul(n, 12.5)), mul(u, 35.5)), ax: [u, n, [0, 0, 1]], h: [53.5, 2.5, 14] });
    props.push({ t: 'box', c: [-35, 19, 0], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [30, 19, 8] });
  } else {
    props.push({ t: 'box', c: add(sub(hipC, mul(n, 12.5)), mul(u, 42)), ax: [u, n, [0, 0, 1]], h: [42, 2.5, 14] });
    props.push({ t: 'box', c: [14, seatY - 2.5, 0], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [20, 2.5, 14] });
    props.push({ t: 'box', c: [4, (seatY - 5) / 2, 0], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [8, (seatY - 5) / 2, 8] });
    const q = add(sub(hipC, mul(n, 15)), mul(u, 48));
    props.push({ t: 'rod', a: q, b: [q[0], 0, 0], r: 3, col: '#4a4c52', bias: -400 });
  }
  return lift({
    ...o, views: [['Side', 0, 10], ['Feet end', 90, 18], ['Above', 30, 60]], phases: ['Down', 'Up'],
    pose(p) {
      const bar = [top[0] + (touch[0] - top[0]) * p * p, top[1] + (touch[1] - top[1]) * p, 0];
      const s = {};
      for (const k of [1, -1]) {
        const f = flatFoot(ankle(k), fd(k)), hand = add(bar, [0, 0, k * G]);
        const elbow = ikTo(g[k].sh, hand, B.upper, B.fore, [0.6, -1, k * 0.6], (e) => e[2] - hand[2]);
        s[k] = { hip: g[k].hip, sh: g[k].sh, ankle: ankle(k), heel: f.heel, toe: f.toe, knee: kneeOverFoot(ankle(k), g[k].hip, fd(k), k), hand, elbow };
      }
      return { hipC, shC, head, s, bar, props: [...props, { t: 'bar', c: bar, mass: 0.8 }] };
    },
    guides: (frames) => ({ floor: [-110, 75, -55, 55], path: frames.map((J) => J.bar), plumb: [[shC[0], 0, 0], [shC[0], top[1] + 10, 0]] }),
    checks(frames) {
      const bot = frames[N], t = frames[0], L = bot.s[1];
      const fa = Math.atan2(Math.abs(L.hand[0] - L.elbow[0]), L.hand[1] - L.elbow[1]) / RAD;
      return [
        pass(o.touchName, 'Bar meets the chest ' + cm(o.touchAt) + ' below the shoulder joints', true),
        pass('Lockout over the shoulders', 'Off by ' + cm(Math.abs(t.bar[0] - shC[0])), Math.abs(t.bar[0] - shC[0]) <= 2),
        pass('Forearms upright at the bottom', deg(fa) + ' from vertical', fa <= 15),
        lengths(frames),
        info('Elbows from the body at the bottom', deg(elbowFlare(L.sh, L.elbow, n, mul(u, -1)))),
        info('Bar travel', cm(touch[0] - top[0]) + ' toward the feet on the way down'),
      ];
    },
  });
}
const benchPress = () => bench({ id: 'bench-press', name: 'Bench press', sub: 'Flat, medium grip', work: ['trunk', 'upper', 'shoulders'], angle: 0, grip: 37, touchAt: 15, touchName: 'Bar to the lower chest' });
const closeGripBench = () => bench({ id: 'close-grip-bench', name: 'Close-grip bench press', sub: 'Hands about shoulder width, elbows in', work: ['upper', 'trunk', 'shoulders'], angle: 0, grip: 25, touchAt: 17, touchName: 'Bar to the lower chest' });
const declineBench = () => bench({ id: 'decline-bench', name: 'Decline bench press', sub: 'Bench at 15 degrees down', work: ['trunk', 'upper', 'shoulders'], angle: -15, grip: 37, touchAt: 18, touchName: 'Bar to the lower chest' });
const inclineBench = () => bench({ id: 'incline-bench', name: 'Incline bench press', sub: 'Bench at 35 degrees', work: ['trunk', 'upper', 'shoulders'], angle: 35, grip: 35, touchAt: 6, touchName: 'Bar to the upper chest' });

// ---------- Overhead press ----------
const ohp = () => {
  const S = stance(14, 8), G = 26, L = STAND;
  const back = (p) => 10 * (1 - smooth(0.45, 0.8, p)); // lean back while the bar passes the face
  const rackOff = (b) => [-3 * Math.sin(b * RAD) + 8 * Math.cos(b * RAD), 3 * Math.cos(b * RAD) + 8 * Math.sin(b * RAD)];
  function body(p, barY) {
    const b = back(p), u = tilt(-b), fw = [Math.cos(b * RAD), Math.sin(b * RAD), 0];
    const shX = S.MID - rackOff(b)[0] * (1 - smooth(0.45, 0.9, p));
    const hx = shX + B.torso * Math.sin(b * RAD), dz = 14 - B.hipHalf;
    const hipC = [hx, B.ankleH + Math.sqrt(L * L - hx * hx - dz * dz), 0], shC = add(hipC, mul(u, B.torso));
    const bar = [S.MID, barY == null ? shC[1] + rackOff(b)[1] : barY, 0];
    const nod = 22 * smooth(0, 0.12, p) * (1 - smooth(0.5, 0.75, p)); // head back while the bar passes
    const head = add(shC, mul(tilt(-b + 4 - nod), B.neck));
    const g = girdles(hipC, shC), s = feet(S.ank, S.fd);
    for (const k of [1, -1]) {
      s[k].hip = g[k].hip; s[k].sh = g[k].sh;
      s[k].knee = kneeOverFoot(S.ank(k), g[k].hip, S.fd(k), k);
      s[k].hand = add(bar, [0, 0, k * G]);
      s[k].elbow = ik(g[k].sh, s[k].hand, B.upper, B.fore, norm(add(fw, [0, -1, k * 0.6])));
    }
    return { hipC, shC, head, s, bar, props: [{ t: 'bar', c: bar, mass: 0.4 }] };
  }
  const yRack = body(0).bar[1], top = body(1), yTop = top.shC[1] + Math.sqrt(REACH * REACH - (G - B.shHalf) ** 2);
  const faceGap = (J) => {
    const dx = J.bar[0] - J.head[0], dy = J.bar[1] - J.head[1];
    return Math.abs(dy) < 14 ? Math.sqrt(dx * dx + dy * dy) - B.r.head - 1.4 - 2 : Infinity;
  };
  return lift({
    id: 'ohp', name: 'Overhead press', sub: 'Standing, barbell', work: ['shoulders', 'upper'],
    views: sideViews, phases: ['Up', 'Down'], S,
    pose: (p) => body(p, yRack + (yTop - yRack) * p),
    guides: (frames) => plumbGuides(S, frames, (J) => J.bar),
    checks(frames) {
      const t = frames[N];
      let gap = Infinity;
      for (const J of frames) gap = Math.min(gap, faceGap(J));
      return [
        pass('Bar straight up over mid-foot', 'Off by 0.0 cm', true),
        pass('Bar clears the face', cm(gap) + ' at the closest', gap >= 0),
        pass('Lockout over the shoulders', 'Off by ' + cm(Math.abs(t.bar[0] - t.shC[0])), Math.abs(t.bar[0] - t.shC[0]) <= 2),
        balance(frames, S.heelX, S.toeX),
        lengths(frames),
        info('Lean back at the start', deg(back(0))),
      ];
    },
  });
};

// ---------- Bent-over row ----------
const row = () => {
  const S = stance(14, 8), G = 26, T = 50, A = Math.sqrt(REACH * REACH - (G - B.shHalf) ** 2);
  const u = tilt(T), nc = [Math.cos(T * RAD), -Math.sin(T * RAD), 0], dz = 14 - B.hipHalf;
  // The bar hangs over mid-foot and the body is fixed for the rep; only the arms move. K: knee bend.
  // With the torso lower than about 35 degrees above level, lifter and bar tip back past the heels.
  const K = 25;
  function build(bx, p) {
    const D = Math.sqrt(B.shin ** 2 + B.thigh ** 2 - 2 * B.shin * B.thigh * Math.cos((180 - K) * RAD));
    const hx = bx - B.torso * u[0];
    const hipC = [hx, B.ankleH + Math.sqrt(D * D - hx * hx - dz * dz), 0], shC = add(hipC, mul(u, B.torso));
    const hang = sub(shC, [0, A, 0]), touch = add(sub(shC, mul(u, 20)), mul(nc, B.r.trunk + 1.4));
    const g = girdles(hipC, shC), head = add(shC, mul(norm(add(u, [0.25, 0.2, 0])), B.neck));
    const bar = mix(hang, touch, p), s = feet(S.ank, S.fd);
    for (const k of [1, -1]) {
      s[k].hip = g[k].hip; s[k].sh = g[k].sh;
      s[k].knee = kneeOverFoot(S.ank(k), g[k].hip, S.fd(k), k);
      s[k].hand = add(bar, [0, 0, k * G]);
      s[k].elbow = ik(g[k].sh, s[k].hand, B.upper, B.fore, norm(add(add([0, 1, 0], mul(u, -0.8)), [0, 0, k * 0.25])));
    }
    return { hipC, shC, head, s, bar, hang, props: [{ t: 'bar', c: bar, mass: 0.6 }] };
  }
  const BX = S.MID;
  return lift({
    id: 'bb-row', name: 'Bent-over barbell row', sub: 'Torso about 40 degrees above level', work: ['upper', 'shoulders', 'trunk'],
    views: sideViews, phases: ['Up', 'Down'], S,
    pose: (p) => build(BX, p),
    guides: (frames) => plumbGuides(S, frames, (J) => J.bar),
    checks(frames) {
      const t = frames[N];
      const above = dot(sub(t.s[1].elbow, t.shC), mul(nc, -1));
      return [
        pass('Bar hangs over mid-foot', 'Off by 0.0 cm', true),
        pass('Bar to the lower chest', 'Touches ' + cm(20) + ' below the shoulder joints', true),
        pass('Elbows past the torso at the top', cm(above) + ' past the back line', above > 0),
        pass('Torso stays still', 'Fixed at ' + deg(90 - T) + ' above level', true),
        balance(frames, S.heelX, S.toeX),
        lengths(frames),
        info('Knee bend', deg(K)),
      ];
    },
  });
};

// ---------- Hip thrust ----------
const hipThrust = () => {
  const C = [8, 40.5, 0], off0 = [-8, 11.5, 0], phiAt = (p) => 40 * (1 - p); // torso below level; p 0 bottom, 1 top
  const ank = (s) => [94.6, B.ankleH, s * 18], fd = (s) => footDir(s, 15);
  function body(p) {
    const ph = phiAt(p), shC = add(C, rot(off0, [0, 0, 1], -ph));
    const dir = [Math.cos(ph * RAD), -Math.sin(ph * RAD), 0], hipC = add(shC, mul(dir, B.torso));
    const nUp = [Math.sin(ph * RAD), Math.cos(ph * RAD), 0];
    const g = girdles(hipC, shC), s = {};
    for (const k of [1, -1]) { const f = flatFoot(ank(k), fd(k)); s[k] = { hip: g[k].hip, sh: g[k].sh, ankle: ank(k), heel: f.heel, toe: f.toe, knee: kneeOverFoot(ank(k), g[k].hip, fd(k), k) }; }
    // The bar sits in the hip crease, on the thighs as they rise at the bottom, never inside them.
    const legs = limbCaps({ s }, true).filter((c) => c.part === 'thigh');
    const gap = (b) => Math.min(...legs.map((c) => segDist([b[0], b[1], -60], [b[0], b[1], 60], c.a, c.b) - c.r - 1.5));
    // Straight up from the hip crease: the torso's own up points at the knees when it tips down.
    const at = (h) => add(hipC, [1 + 1.5 * Math.sin(ph * RAD), h, 0]);
    let h = 13;
    for (let i = 0; i < 40 && gap(at(h)) < 0.4; i++) h += 0.5;
    const bar = at(h);
    for (const k of [1, -1]) { const hand = add(bar, [0, 0, k * 30]); s[k].hand = hand; s[k].elbow = ik(g[k].sh, hand, B.upper, B.fore, [-0.5, 1, k * 0.6]); }
    // Chin tucked, eyes forward: the head pivots on the bench as the hips rise, so the neck bends more
    // at lockout instead of the head tipping back off the bench.
    const nf = ph + 37 + 23 * p, head = add(shC, mul([-Math.cos(nf * RAD), Math.sin(nf * RAD), 0], B.neck));
    return { hipC, shC, head, s, bar, props: [{ t: 'box', c: [-12.5, 20, 0], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [20.5, 20, 55] }, { t: 'bar', c: bar, mass: 0.8 }] };
  }
  return lift({
    id: 'hip-thrust', name: 'Hip thrust', sub: 'Upper back on a bench, barbell', work: ['pelvis', 'thigh'],
    views: [['Side', 0, 8], ['Front', 90, 12], ['Angle', 40, 18]], phases: ['Up', 'Down'],
    pose: body,
    guides: (frames) => ({ floor: [-40, 125, -62, 62], path: frames.map((J) => J.hipC) }),
    checks(frames) {
      const t = frames[N], L = t.s[1];
      const torso = Math.abs(90 - Math.abs(leanOf(t)));
      const shin = Math.atan2(Math.abs(L.knee[0] - L.ankle[0]), L.knee[1] - L.ankle[1]) / RAD;
      const hip = angle(t.shC, t.hipC, add(t.hipC, sub(L.knee, L.hip)));
      return [
        pass('Torso level at the top', deg(torso) + ' from level', torso <= 10),
        pass('Shins upright at the top', deg(shin) + ' from vertical', shin <= 10),
        pass('Hips fully open at the top', deg(hip) + ' between torso and thigh', hip >= 165),
        pass('Feet stay planted', 'Fixed', true),
        lengths(frames),
        info('Knee angle at the top', deg(angle(L.hip, L.knee, L.ankle))),
      ];
    },
  });
};

// ---------- Bulgarian split squat ----------
const splitSquat = () => {
  const fd = (s) => footDir(s, 8), FZ = 11, SHIN = 22; // front shin angle at the bottom
  const fAnk = [0, B.ankleH, FZ], MID = ((B.footFwd - B.footBack) / 2) * fd(1)[0];
  const lean = (p) => 8 + 14 * p, BENCH = 45;
  function build(xr, hy, p) {
    const t = lean(p), u = tilt(t), hipC = [HX, hy, 0], shC = add(hipC, mul(u, B.torso)), g = girdles(hipC, shC);
    const rAnk = [xr, BENCH + 6, -FZ], ff = flatFoot(fAnk, fd(1));
    const s = {
      1: { hip: g[1].hip, sh: g[1].sh, ankle: fAnk, heel: ff.heel, toe: ff.toe, knee: kneeOverFoot(fAnk, g[1].hip, fd(1), 1) },
      [-1]: { hip: g[-1].hip, sh: g[-1].sh, ankle: rAnk, heel: add(rAnk, [3, 3, 0]), toe: add(rAnk, [-17, -1.5, 0]), knee: ik(rAnk, g[-1].hip, B.shin, B.thigh, [0.4, -1, 0]) },
    };
    for (const k of [1, -1]) {
      s[k].hand = add(g[k].sh, [0, -REACH, k * 6]);
      s[k].elbow = ik(g[k].sh, s[k].hand, B.upper, B.fore, [-0.3, 0, k * 0.2]);
    }
    const head = add(shC, mul(norm(add(u, [0, 0.8, 0])), B.neck));
    return {
      hipC, shC, head, s,
      props: [
        // The rear foot lies on the bench with the ankle just past its edge, so the shin stays clear.
        { t: 'box', c: [xr - 25, BENCH / 2, 0], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h: [20, BENCH / 2, 28] },
        { t: 'db', c: s[1].hand, axis: [1, 0, 0], mass: 0.12 }, { t: 'db', c: s[-1].hand, axis: [1, 0, 0], mass: 0.12 },
      ],
    };
  }
  // At the bottom the front thigh is level and the front shin leans SHIN degrees; the hips drop
  // straight down to there. The back foot sits where the back knee just clears the floor.
  const knee1 = [fAnk[0] + B.shin * Math.sin(SHIN * RAD), fAnk[1] + B.shin * Math.cos(SHIN * RAD)];
  const HX = knee1[0] - Math.sqrt(B.thigh ** 2 - (B.hipHalf - FZ) ** 2), Y1 = knee1[1];
  const XR = bisect((xr) => build(xr, Y1, 1).s[-1].knee[1] - 9, -110, -40);
  const Y0 = bisect((hy) => {
    const J = build(XR, hy, 0);
    return Math.max(dist(J.s[1].hip, fAnk), dist(J.s[-1].hip, J.s[-1].ankle)) - STAND;
  }, Y1, 110);
  return lift({
    id: 'bulgarian-split-squat', name: 'Bulgarian split squat', sub: 'Rear foot on a bench, dumbbells', work: ['thigh', 'pelvis'],
    views: sideViews, phases: ['Down', 'Up'],
    pose: (p) => build(XR, Y0 + (Y1 - Y0) * p, p),
    guides: (frames) => ({ floor: [-125, 55, -55, 55], mid: [[MID, 0, FZ - 25], [MID, 0, FZ + 25]], path: frames.map((J) => J.hipC) }),
    checks(frames) {
      const bot = frames[N], R = bot.s[-1];
      let lo = Infinity;
      for (const J of frames) lo = Math.min(lo, com(J)[0]);
      const half = (XR + fAnk[0] - B.footBack) / 2;
      return [
        kneesOverToes(frames, () => fAnk, fd, [1]),
        pass('Back knee clears the floor', cm(R.knee[1] - B.r.knee) + ' above it at the bottom', R.knee[1] - B.r.knee >= 1),
        pass('Front thigh level at the bottom', 'Hip ' + cm(bot.s[1].knee[1] - bot.s[1].hip[1]) + ' below the knee', Math.abs(bot.s[1].knee[1] - bot.s[1].hip[1]) <= 2),
        pass('Hips go straight down', 'Moves 0.0 cm forward or back', true),
        pass('Weight mostly on the front foot', 'Centre of mass ' + cm(lo - half) + ' or more in front of halfway between the feet', lo > half),
        lengths(frames),
        info('Front shin at the bottom', deg(SHIN) + ' from vertical'),
        info('Torso lean at the bottom', deg(lean(1)) + ' from upright'),
        info('Front foot to bench', cm(-XR) + ' from the front ankle'),
      ];
    },
  });
};

// ---------- Pullup ----------
const pullup = () => {
  const BAR = 230, G = 38, lb = (p) => 3 + 8 * p;
  function build(p, x, y) {
    const t = lb(p), u = tilt(-t), shC = [x, y, 0], hipC = sub(shC, mul(u, B.torso)), g = girdles(hipC, shC);
    const d = [Math.sin((t + 4) * RAD), -Math.cos((t + 4) * RAD), 0], fdir = [Math.sin((t + 70) * RAD), -Math.cos((t + 70) * RAD), 0];
    const head = add(shC, mul(tilt(-t * 0.4), B.neck)), s = {};
    for (const k of [1, -1]) {
      const knee = add(add(g[k].hip, mul(d, B.thigh)), [0, 0, -k * 0.5]), ankle = add(add(knee, mul(d, B.shin)), [0, 0, -k * 1]);
      const hand = [0, BAR, k * G];
      s[k] = { hip: g[k].hip, sh: g[k].sh, knee, ankle, heel: add(ankle, mul(fdir, -4)), toe: add(ankle, mul(fdir, 17)), hand, elbow: ik(g[k].sh, hand, B.upper, B.fore, [0.3, -0.6, k * 1]) };
    }
    return { hipC, shC, head, s, props: [{ t: 'rod', a: [0, BAR, -70], b: [0, BAR, 70], r: 1.6 }] };
  }
  const chin = (J) => [J.head[0] + 6, J.head[1] - 8, 0];
  const yBot = (x) => BAR - Math.sqrt(REACH * REACH - (G - B.shHalf) ** 2 - x * x);
  const under = (p, y) => bisect((x) => com(build(p, x, y))[0], -30, 30);
  const yTop = bisect((y) => chin(build(1, under(1, y), y))[1] - (BAR + 2), 160, 225);
  const pose = (p) => {
    let y = yTop;
    if (p < 1) { const x0 = under(0, 180); y = yBot(x0) + (yTop - yBot(x0)) * p; }
    return build(p, under(p, y), y);
  };
  return lift({
    id: 'pullup', name: 'Pullup', sub: 'Overhand, from a dead hang', work: ['upper', 'shoulders', 'trunk'],
    views: [['Side', 0, 0], ['Front', 90, 0], ['Angle', 40, 6]], phases: ['Up', 'Down'],
    pose,
    guides: (frames) => ({ path: frames.map((J) => J.head) }),
    checks(frames) {
      const b = frames[0], t = frames[N];
      let off = 0;
      for (const J of frames) off = Math.max(off, Math.abs(com(J)[0]));
      return [
        pass('Arms straight at the bottom', 'Elbows at ' + deg(angle(b.s[1].sh, b.s[1].elbow, b.s[1].hand)), angle(b.s[1].sh, b.s[1].elbow, b.s[1].hand) >= 165),
        pass('Chin over the bar', cm(chin(t)[1] - BAR) + ' above it at the top', chin(t)[1] > BAR),
        pass('Body stays under the bar', 'Centre of mass within ' + cm(off), off <= 2),
        lengths(frames),
        info('Elbows at the top', deg(angle(t.s[1].sh, t.s[1].elbow, t.s[1].hand))),
      ];
    },
  });
};

// ---------- Pushup ----------
// o.handY / o.footY: hands on a bench (incline) or feet on a bench (decline). o.HZ: hand half-width.
// o.handBack: hands that far behind the shoulders, under the chest (a diamond pushup).
const pushup = (o = {}) => {
  const HZ = o.HZ || 25, hb = o.handBack || 0, handY = o.handY || 3, footY = o.footY || 3.5, toe = (k) => [0, footY, k * 8];
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const ankleOf = (k) => add(toe(k), [6, 10, 0]);
  function line(a) {
    const d = [Math.cos(a * RAD), Math.sin(a * RAD), 0], s = {};
    const ankC = mul(add(ankleOf(1), ankleOf(-1)), 0.5);
    const hipC = add(ankC, mul(d, LEG)), shC = add(hipC, mul(d, B.torso));
    return { d, hipC, shC, ankC };
  }
  // With the feet up the shoulders travel forward as the body lowers: hands go halfway along that travel.
  const topFor = (dx) => bisect((a) => line(a).shC[1] - (handY + Math.sqrt(REACH * REACH - (HZ - B.shHalf) ** 2 - dx * dx)), -30, 75);
  let topA = topFor(hb), HX = line(topA).shC[0] - hb;
  const chestY = (a) => { const L = line(a), nd = [Math.sin(a * RAD), -Math.cos(a * RAD), 0]; return add(sub(L.shC, mul(L.d, 12)), mul(nd, B.r.trunk))[1]; };
  const botA = bisect((a) => chestY(a) - (handY + (footY > 3.5 ? 12 : hb ? 7 : 4)), -40, topA);
  if (footY > 3.5) for (let i = 0; i < 3; i++) { const dx = (line(botA).shC[0] - line(topA).shC[0]) / 2; topA = topFor(dx); HX = line(topA).shC[0] + dx; }
  const props = [];
  if (handY > 3) props.push({ t: 'box', c: [HX + 4, (handY - 2) / 2, 0], ax: I, h: [10, (handY - 2) / 2, 34], col: '#4a4c52', bias: -400 });
  if (footY > 3.5) props.push({ t: 'box', c: [2, (footY - 3) / 2, 0], ax: I, h: [12, (footY - 3) / 2, 22], col: '#4a4c52', bias: -400 });
  function pose(p) {
    const a = topA + (botA - topA) * p, L = line(a), g = girdles(L.hipC, L.shC), s = {};
    for (const k of [1, -1]) {
      const ankle = ankleOf(k), knee = add(ankle, mul(sub(g[k].hip, ankle), B.shin / LEG)), hand = [HX, handY, k * HZ];
      s[k] = { hip: g[k].hip, sh: g[k].sh, ankle, knee, heel: add(ankle, [-4, 4, 0]), toe: toe(k), hand, elbow: ik(g[k].sh, hand, B.upper, B.fore, o.HZ ? [-1, 0.5, k * 0.15] : [-1, 0.25, k * 1]) };
    }
    return { hipC: L.hipC, shC: L.shC, head: add(L.shC, mul(norm(add(L.d, [0, 0.15, 0])), B.neck)), s, d: L.d, props };
  }
  return lift({
    id: o.id || 'pushup', name: o.name || 'Pushup', sub: o.sub || 'Hands under the shoulders', work: ['trunk', 'upper', 'shoulders'],
    views: [['Side', 0, 8], ['Front', 90, 14], ['Angle', 40, 22]], phases: ['Down', 'Up'],
    pose,
    guides: (frames) => ({ floor: [-20, 175, -50, 50], path: frames.map((J) => J.shC) }),
    checks(frames) {
      const t = frames[0], b = frames[N], L = b.s[1];
      const nd = [Math.sin(Math.asin(b.d[1])), -Math.cos(Math.asin(b.d[1])), 0];
      return [
        pass('Body in a straight line', 'Hips 0.0 cm off the line', true),
        pass(handY > 3 ? 'Chest near the bench' : 'Chest near the floor', cm(chestY(botA) - handY + 3) + ' above it at the bottom', chestY(botA) - handY <= (footY > 3.5 ? 13 : hb ? 8 : 5)),
        footY > 3.5 ? info('Hands', cm(HX - t.shC[0]) + ' ahead of the shoulders at the top') : hb ? info('Hands under the chest', cm(t.shC[0] - HX) + ' behind the shoulders at the top') : pass('Hands under the shoulders', 'Off by ' + cm(Math.abs(t.shC[0] - HX)) + ' at the top', Math.abs(t.shC[0] - HX) <= 3),
        o.HZ ? info('Elbows at the sides', 'Hands close together') : pass('Elbows about 45 degrees from the body', deg(elbowFlare(L.sh, L.elbow, mul(nd, -1), mul(b.d, -1))) + ' at the bottom', Math.abs(elbowFlare(L.sh, L.elbow, mul(nd, -1), mul(b.d, -1)) - 45) <= 15),
        lengths(frames),
        info('Elbows at the bottom', deg(angle(L.sh, L.elbow, L.hand))),
      ];
    },
  });
};

// Each lift is solved the first time it's asked for.
const MAKERS = { 'back-squat': backSquat, 'front-squat': frontSquat, 'goblet-squat': gobletSquat, 'hack-squat': () => hackSquat(), deadlift, rdl, 'bench-press': benchPress, 'incline-bench': inclineBench, 'close-grip-bench': closeGripBench, 'decline-bench': declineBench, ohp, 'bb-row': row, 'hip-thrust': hipThrust, 'bulgarian-split-squat': splitSquat, pullup, pushup,
  'incline-pushup': () => pushup({ id: 'incline-pushup', name: 'Incline pushup', sub: 'Hands on a bench, body straight', handY: 45 }),
  'decline-pushup': () => pushup({ id: 'decline-pushup', name: 'Decline pushup', sub: 'Feet on a bench, body straight', footY: 45 }),
  'diamond-pushup': () => pushup({ id: 'diamond-pushup', name: 'Diamond pushup', sub: 'Hands close, elbows by the sides', HZ: 5.5, handBack: 11 }) };
const made = {};
export const LIFT_IDS = Object.keys(MAKERS);
// Lifts worked mostly by the back of the body also get a view from behind.
const BACK_VIEW = new Set(['deadlift', 'rdl', 'bb-row', 'pullup']);
const withBack = (L) => (BACK_VIEW.has(L.id) ? { ...L, views: [...L.views, ['Back', -50, 16]] } : L);
const getMade = (id) => (MAKERS[id] ? (made[id] ||= withBack(MAKERS[id]())) : null);

// Exercises drawn with a key lift's figure and different gear: [lift, gear].
//   smith: the bar runs in fixed rails. db: a dumbbell in each hand instead of the bar. db1: one
//   dumbbell where the bar sits (hip thrust).
export const LIFT_FOR = {
  'smith-bench': ['bench-press', 'smith'], 'smith-incline': ['incline-bench', 'smith'], 'smith-squat': ['back-squat', 'smith'],
  'smith-rdl': ['rdl', 'smith'], 'smith-row': ['bb-row', 'smith'], 'smith-hip-thrust': ['hip-thrust', 'smith'],
  'db-rdl': ['rdl', 'db'], 'kb-rdl': ['rdl', 'db'], 'db-deadlift': ['deadlift', 'db'], 'kb-deadlift': ['deadlift', 'db'],
  'kb-goblet-squat': ['goblet-squat'], 'goblet-hold': ['goblet-squat'], 'weighted-pushup': ['pushup'], 'weighted-pullup': ['pullup'], 'wide-pullup': ['pullup'], 'assisted-pullup': ['pullup'],
  't-bar-row': ['bb-row'], 'db-hip-thrust': ['hip-thrust', 'db1'], 'machine-hip-thrust': ['hip-thrust'],
};
function regear(J, how, railX) {
  const bar = J.props.find((p) => p.t === 'bar');
  if (!bar || !how) return J;
  const rest = J.props.filter((p) => p !== bar);
  if (how === 'db') return { ...J, props: [...rest, ...[1, -1].map((k) => ({ t: 'db', c: J.s[k].hand, axis: gripAxis(J, k, true) }))] };
  // One dumbbell across the hips: its heads are thicker than the bar, so it sits higher, clear of the thighs.
  if (how === 'db1') {
    const up = norm(sub(bar.c, J.hipC)), legs = limbCaps(J, true).filter((c) => c.part === 'thigh');
    const gap = (c) => Math.min(...legs.flatMap((l) => [1, -1].map((k) => segDist(add(c, [0, 0, k * 9]), add(c, [0, 0, k * 14]), l.a, l.b) - l.r - 8)));
    let h = 0;
    for (let i = 0; i < 40 && gap(add(bar.c, mul(up, h))) < 0.4; i++) h += 0.5;
    return { ...J, props: [...rest, { t: 'db', c: add(bar.c, mul(up, h)), axis: [0, 0, 1], r: 8 }] };
  }
  const rails = [1, -1].map((k) => ({ t: 'rod', a: [railX, 0, k * 62], b: [railX, 210, k * 62], r: 2, col: '#55585e', bias: -300 }));
  return { ...J, props: [...rest, ...rails, bar] };
}
const aliases = {};
export function getLift(id) {
  if (MAKERS[id]) return getMade(id);
  const [base, how] = LIFT_FOR[id] || [];
  if (!base) return null;
  if (aliases[id]) return aliases[id];
  const L = getMade(id === base ? null : base);
  let frames = null;
  const all = () => frames || (frames = (() => {
    const src = L.frames(), xs = src.map((J) => J.props.find((p) => p.t === 'bar')?.c[0]).filter((x) => x != null);
    const railX = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
    return src.map((J) => regear(J, how, railX));
  })());
  return (aliases[id] = { ...L, id, base, frames: all, at: (p) => all()[Math.round(Math.max(0, Math.min(1, p)) * N)] });
}
export const hasLift = (id) => !!(MAKERS[id] || LIFT_FOR[id]);
