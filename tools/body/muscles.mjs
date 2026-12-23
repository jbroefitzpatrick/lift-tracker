// Muscle and clothing fields on the rest body (male shape, same topology for both builds). Each field
// is a signed value per vertex, positive inside, zero on the edge, stored as int8 (127 = deep inside).
// Shapes are written in body landmarks so they follow the mesh: trunk muscles by height, distance
// from the midline and which way the skin faces; limb muscles by place along the bone and the angle
// round it (0 front, 90 outside, -90 inside, 180 back).
import { MUSCLE_ORDER } from './muscle-order.mjs';

export const MUSCLE_NAMES = MUSCLE_ORDER;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixv = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = a - b; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

// An ellipse field: 1 at the centre, 0 on the edge, negative outside.
const ell = (...pairs) => { let s = 0; for (const [v, c, h] of pairs) s += ((v - c) / h) ** 2; return 1 - Math.sqrt(s); };
const or = (...f) => Math.max(...f);
const and = (...f) => Math.min(...f);

function normals(pos, tris) {
  const n = pos.map(() => [0, 0, 0]);
  for (let i = 0; i < tris.length; i += 3) {
    const a = pos[tris[i]], b = pos[tris[i + 1]], c = pos[tris[i + 2]], f = cross(sub(b, a), sub(c, a));
    for (const j of [tris[i], tris[i + 1], tris[i + 2]]) for (let k = 0; k < 3; k++) n[j][k] += f[k];
  }
  return n.map(norm);
}

// nrm: the mesh's own normals if it has better ones (the mannequin's, from its full sculpt). smooth:
// passes over the skin; a denser mesh needs more for the same width.
export function muscleFields({ pos, joints: J, bi, bw, BONES, tris, nrm, smooth = 6 }) {
  const nV = pos.length, N = nrm ? Array.from({ length: nV }, (_, i) => [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]]) : normals(pos, tris);
  const w = (i, name) => { const b = BONES.indexOf(name); let s = 0; for (let j = 0; j < 4; j++) if (bi[i * 4 + j] === b) s += bw[i * 4 + j] / 255; return s; };
  const wAny = (i, names) => names.reduce((s, n) => s + w(i, n), 0);
  const shY = J['upperarm01.R.h'][1], hipY = J['upperleg01.R.h'][1], neckY = J['neck01.h'][1], kneeY = J['lowerleg01.R.h'][1];
  const TL = shY - hipY; // about 47 cm
  // Limb coordinates: t along head to tail, angle round from the front (90 = away from the midline).
  function limb(p, s, head, tail, front) {
    const k = s === 'R' ? 1 : -1, H = J[`${head}.${s}.h`], T = J[tail.includes('.') ? tail : `${tail}.${s}.h`] || J[`${tail}.${s}.h`];
    const a = norm(sub(T, H)), L = len(sub(T, H)), d = sub(p, H), t = dot(d, a) / L;
    const r = sub(d, a.map((x) => x * t * L));
    const f = norm(sub(front, a.map((x) => x * dot(front, a)))), out = norm(cross(a, f));
    // out may point inward on one side: make +90 the outside (away from the midline, +z for R).
    const o = out[2] * k >= 0 ? out : out.map((x) => -x);
    return { t, ang: (Math.atan2(dot(r, o), dot(r, f)) * 180) / Math.PI, r: len(r) };
  }
  const fields = {};
  for (const m of MUSCLE_NAMES) fields[m] = new Float32Array(nV).fill(-1);
  for (let i = 0; i < nV; i++) {
    const p = pos[i], n = N[i], s = p[2] >= 0 ? 'R' : 'L', k = s === 'R' ? 1 : -1;
    const Z = Math.abs(p[2]), Y = p[1], h = (Y - hipY) / TL; // h: 0 at the hip joints, 1 at the shoulders
    const nf = n[0], nb = -n[0], nside = n[2] * k; // facing front, back, outward
    const trunk = wAny(i, ['torso', 'chest', 'neck']), thigh = w(i, 'thigh.' + s), shin = w(i, 'shin.' + s);
    const uarm = w(i, 'upperarm.' + s), farm = w(i, 'forearm1.' + s) + w(i, 'forearm2.' + s);
    const F = fields;
    // ---- Trunk ----
    if (trunk + thigh > 0.25 && Y > hipY - 22 && Y < neckY + 6) {
      // Chest: one slab each side from the sternum to the armpit, under the collarbone, its lower edge
      // rising from the bottom of the sternum to the front of the armpit.
      const low = shY - 19 + Math.max(0, Z - 4) * 0.55, top = shY + 2 - Math.max(0, Z - 10) * 0.35;
      F.chest[i] = and(nf - 0.1, (Y - low) / 1.6, (top - Y) / 1.6, (Z - 1.2) / 0.8, (17 - Z) / 1.6);
      // Abs: two columns either side of the midline, from the pubis to under the chest.
      F.abs[i] = and(nf - 0.3, ell([Z, 4.5, 6.2 - 2.2 * smoothstep(hipY - 6, hipY + 20, Y)], [Y, hipY + 16, 22]) , (Z - 0.6) / 1.2, (shY - 20 + Z * 0.2 - Y) / 2);
      // Obliques: the sides of the waist, between the abs and the lats.
      F.obliques[i] = and(ell([Z, 12.5, 6], [Y, hipY + 17, 16]), nf + 0.35, nside + 0.1, 0.85 - nb);
      // Lats: a wing from the low spine up and out to the armpit. Its inner edge runs up the spine
      // and then out along the bottom of the shoulder blade; its outer edge wraps the side of the rib cage.
      const zIn = Y < shY - 21 ? 2.5 : 2.5 + (Y - (shY - 21)) * 0.8;
      F.lats[i] = and((Z - zIn) / 1.5, (Y - (hipY + 9)) / 2, (shY - 5 - Y) / 1.5, 0.3 - nf, nb + 0.55);
      // Upper back: rhomboids and mid traps, between the shoulder blades.
      F['upper-back'][i] = and(nb - 0.35, ell([Z, 7, 7.5], [Y, shY - 6, 8.5]));
      // Traps: a kite from the neck to the shoulders and down the spine.
      const trapW = Y > shY ? 13 - (Y - shY) * 0.65 : 4 + (Y - (shY - 22)) * 0.42;
      F.traps[i] = and(nb + 0.25, (trapW - Z) / 2.5, (Y - (shY - 22)) / 2, (neckY + 5 - Y) / 2, Y > shY - 2 ? 1 : nb - 0.2);
      // Lower back: the spinal erectors, two columns in the small of the back, from the sacrum up to the
      // lower ribs, as wide at the waistband as higher up (an ellipse centred low left only its narrow
      // top showing above the shorts), tapering to a rounded top.
      F['lower-back'][i] = and(nb - 0.2, (Z - 0.6) / 0.8, (7.5 - Z) / 1.2, (Y - (hipY - 2)) / 2, ell([Z, 4, 5.5], [Y, hipY + 20, 17]));
      // Glutes: from the back of the pelvis to the fold under the buttock.
      F.glutes[i] = and(nb + 0.05, ell([Z, 7, 11], [Y, hipY - 5, 15]), 1.1 - nside * 0.9);
      // Abductors: glute medius and the hip's outer side, above the thigh.
      F.abductors[i] = and(nside - 0.35, ell([Y, hipY + 3, 9], [nf, -0.05, 0.7]), (Z - 9) / 2);
      // Hip flexors: the front of the hip crease, below the belt line.
      F['hip-flexors'][i] = and(nf - 0.3, ell([Z, 9.5, 4.5], [Y, hipY - 1, 7]));
    }
    // ---- Shoulders ----
    const sh = J[`upperarm01.${s}.h`], ds = len(sub(p, sh));
    if (ds < 15 && Y > shY - 16 && (trunk + uarm) > 0.3) {
      const cap = and(ell([ds, 0, 13.5]), (Z - 13.5) / 1.5, (Y - (shY - 14 + Math.max(0, Z - 20) * 0.4)) / 2);
      F['front-delts'][i] = and(cap, (nf - 0.2) / 0.5, 0.95 - nside);
      F['side-delts'][i] = and(cap, (nside - 0.25) / 0.5, 0.75 - Math.abs(n[0]));
      F['rear-delts'][i] = and(cap, (nb - 0.2) / 0.5, 0.95 - nside);
    }
    // ---- Arms ----
    if (uarm > 0.4) {
      const c = limb(p, s, 'upperarm01', 'lowerarm01', [1, 0, 0]);
      F.biceps[i] = and(ell([c.t, 0.55, 0.36], [angDiff(c.ang, -5), 0, 62]), (c.t - 0.18) / 0.08);
      F.triceps[i] = and(ell([c.t, 0.5, 0.45], [angDiff(c.ang, 180), 0, 78]), (c.t - 0.1) / 0.08);
    }
    if (farm > 0.4) {
      const c = limb(p, s, 'lowerarm01', 'wrist', [1, 0, 0]);
      F.forearms[i] = and(ell([c.t, 0.32, 0.4]), c.t / 0.05, 0.75 - c.t);
    }
    // ---- Legs ----
    if (thigh > 0.35) {
      const c = limb(p, s, 'upperleg01', 'lowerleg01', [1, 0, 0]), a = c.ang;
      // Quads: the front, with the inner teardrop low down.
      F.quads[i] = or(ell([c.t, 0.53, 0.42], [angDiff(a, 8), 0, 72]), ell([c.t, 0.83, 0.13], [angDiff(a, -55), 0, 35]));
      // Hamstrings: the back of the thigh, reaching round the outside (biceps femoris) to the quads' edge.
      F.hamstrings[i] = and(ell([c.t, 0.55, 0.44], [angDiff(a, 168), 0, 74]), (c.t - 0.16) / 0.08);
      F.adductors[i] = ell([c.t, 0.2, 0.42], [angDiff(a, -95), 0, 36 - 20 * Math.max(0, c.t)]);
      F['hip-flexors'][i] = or(F['hip-flexors'][i], and(ell([c.t, 0.05, 0.16], [angDiff(a, -18), 0, 32]), nf - 0.2));
    }
    if (shin > 0.4) {
      const c = limb(p, s, 'lowerleg01', 'foot', [1, 0, 0]);
      F.calves[i] = and(ell([c.t, 0.3, 0.32], [angDiff(c.ang, 180), 0, 80]), (c.t - 0.03) / 0.05);
    }
    // ---- Clothes: shorts to mid thigh, and a sports top (worn by the female build) ----
    // The clothes' edges are planes in rest space: their fields ramp over 8 cm (not 1.5), so on the bots'
    // large triangles the drawn edge falls inside each triangle where the plane does, instead of
    // zigzagging along triangle edges between saturated vertices.
    F.shorts[i] = and((hipY + 9 - Y) / 8, thigh > 0.35 ? (0.44 - limb(p, s, 'upperleg01', 'lowerleg01', [1, 0, 0]).t) / 0.18 : (Y - (hipY - 30)) / 8, (trunk + thigh - 0.3) * 4);
    F.top[i] = and((Y - (shY - 26 + 3 * (Z < 6 ? 1 - Z / 6 : 0))) / 6, (shY + 4 - Y) / 6, (trunk - 0.2) * 4, (Z < 14 && Y > shY - 3) ? (Z > 9 ? 1 : (Y < shY - 1 ? 1 : -1)) : 1, (17.5 - Z) / 6);
  }
  // Smooth each field over the skin, so its zero line (the drawn edge) is a clean curve rather than
  // following the mesh's edges.
  const nb = Array.from({ length: nV }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) for (let j = 0; j < 3; j++) { nb[tris[i + j]].add(tris[i + ((j + 1) % 3)]); nb[tris[i + ((j + 1) % 3)]].add(tris[i + j]); }
  const nbl = nb.map((x) => [...x]);
  for (const m of MUSCLE_NAMES) {
    // Clamped first: a term far outside its bound (a width limit 10 cm away gives -10) would otherwise
    // pull the edge inward as the passes average it in, and narrow muscles shrank to strips.
    let f = fields[m].map((v) => Math.max(-1, Math.min(1, v)));
    // The clothes' fields are already smooth ramps from planes; averaging over an uneven mesh only bends them.
    for (let it = 0; it < (m === 'shorts' || m === 'top' ? 0 : smooth); it++) {
      const g = new Float32Array(nV);
      for (let i = 0; i < nV; i++) { let t = 0; for (const j of nbl[i]) t += f[j]; g[i] = 0.4 * f[i] + 0.6 * (nbl[i].length ? t / nbl[i].length : f[i]); }
      f = g;
    }
    fields[m] = f;
  }
  const out = new Int8Array(nV * MUSCLE_NAMES.length);
  MUSCLE_NAMES.forEach((m, j) => { const f = fields[m]; for (let i = 0; i < nV; i++) out[i * MUSCLE_NAMES.length + j] = Math.round(Math.max(-1, Math.min(1, f[i])) * 127); });
  return out;
}
