// Builds the app's body files, one per build: run tools/body/fetch.sh once (and put the mannequin in
// tools/body/src/base.usdz), then node tools/body/build.mjs [male|female]. Writes
// assets/body-male.bin (the sculpted mannequin, mannequin.mjs) and assets/body-female.bin
// (MakeHuman's CC0 base mesh, below).
//
// Each file holds the skin as triangles, skin weights on the app's bones (js/body-pose.js poses those
// from the figure's joints), rest joints and the muscle fields (one signed value per vertex and
// muscle, positive inside).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadObj, shaped, skel, weights, toApp, HEIGHT } from './load.mjs';
import { muscleFields, MUSCLE_NAMES } from './muscles.mjs';
import { sculpt, neighbours, closeHoles } from './sculpt.mjs';
import { BONES } from './bones.mjs';
import { writeBody } from './pack.mjs';
import { buildMale } from './mannequin.mjs';
import { buildBot, finishBody } from './bot.mjs';

// The app's upper arm (js/figure.js B.upper), shoulder to elbow: the mesh's arm is lengthened to it.
const UPPER = 31;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = (sex) => path.join(ROOT, 'assets', `body-${sex}.bin`);
const report = (sex, nV, nT, bytes) => console.log(`${path.relative(ROOT, OUT(sex))}: ${nV} vertices, ${nT} triangles, ${(bytes / 1024).toFixed(0)} KB`);

const FACE = /^(eye|jaw|levator|oculi|orbicularis|oris|risorius|special0[3-6]|temporalis|tongue)/;
function boneOf(mh) {
  const [n, s] = mh.split('.');
  if (n === 'head' || FACE.test(n)) return 'head';
  if (/^neck/.test(n)) return 'neck';
  // The trunk in two: the pelvis and low back follow the hips, the rib cage the shoulders (twists).
  if (/^spine0[123]$/.test(n)) return 'chest';
  if (!s) return 'torso'; // root, lower spine, special01
  if (/^(clavicle|shoulder01|breast)$/.test(n)) return 'chest';
  if (n === 'pelvis') return 'torso';
  if (/^upperarm/.test(n)) return `upperarm.${s}`;
  if (n === 'lowerarm01') return `forearm1.${s}`;
  if (n === 'lowerarm02') return `forearm2.${s}`;
  if (n === 'wrist' || /^metacarpal/.test(n)) return `hand.${s}`;
  let m = n.match(/^finger(\d)-(\d)$/);
  if (m) return `f${m[1]}-${m[2]}.${s}`;
  if (/^upperleg/.test(n)) return `thigh.${s}`;
  if (/^lowerleg/.test(n)) return `shin.${s}`;
  if (n === 'foot' || /^toe/.test(n)) return `foot.${s}`;
  throw new Error('No bone for ' + mh);
}

function buildFemale() {
  const { v: base, faces } = loadObj(), S = skel(), W = weights();
  // Skin vertices only, renumbered.
  const used = [...new Set(faces.flat())].sort((a, b) => a - b), map = new Map(used.map((o, i) => [o, i]));
  const tris = [];
  for (const f of faces) { const q = f.map((o) => map.get(o)); tris.push(q[0], q[1], q[2], q[0], q[2], q[3]); }

  // Shapes in app cm, soles on the floor, scaled to the app's height.
  const shapes = {}, joints = {};
  for (const sex of ['male', 'female']) {
    const all = shaped(base, sex).map(toApp);
    let lo = Infinity, hi = -Infinity, cx = 0, cz = 0;
    for (const o of used) { lo = Math.min(lo, all[o][1]); hi = Math.max(hi, all[o][1]); }
    const k = HEIGHT / (hi - lo);
    const jp = (name) => { const ids = S.joints[name], c = [0, 0, 0]; for (const i of ids) for (let a = 0; a < 3; a++) c[a] += all[i][a] / ids.length; return c; };
    const hipMid = [0, 1, 2].map((a) => (jp('upperleg01.L____head')[a] + jp('upperleg01.R____head')[a]) / 2);
    cx = hipMid[0]; cz = hipMid[2];
    const T = (p) => [(p[0] - cx) * k, (p[1] - lo) * k, (p[2] - cz) * k];
    shapes[sex] = used.map((o) => T(all[o]));
    const J = {};
    for (const b of Object.keys(S.bones)) { J[b + '.h'] = T(jp(S.bones[b].head)); J[b + '.t'] = T(jp(S.bones[b].tail)); }
    joints[sex] = J;
  }

  // Weights, collapsed onto the app's bones, four per vertex.
  const acc = used.map(() => new Map());
  for (const [mh, list] of Object.entries(W)) {
    const b = BONES.indexOf(boneOf(mh));
    if (b < 0) throw new Error('Bone missing ' + mh);
    for (const [o, w] of list) { const i = map.get(o); if (i == null) continue; acc[i].set(b, (acc[i].get(b) || 0) + w); }
  }
  const nV = used.length, bi = new Uint8Array(nV * 4), bw = new Uint8Array(nV * 4);
  let unweighted = 0;
  for (let i = 0; i < nV; i++) {
    let top = [...acc[i]].sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (!top.length) { unweighted++; top = [[0, 1]]; }
    const sum = top.reduce((s, [, w]) => s + w, 0);
    // Quantise to bytes that still add to 255.
    let left = 255;
    top.forEach(([b, w], j) => { const q = j === top.length - 1 ? left : Math.round((w / sum) * 255); bi[i * 4 + j] = b; bw[i * 4 + j] = q; left -= q; });
  }

  const wOf = (i, b) => { for (let j = 0; j < 4; j++) if (bi[i * 4 + j] === b) return bw[i * 4 + j] / 255; return 0; };
  // The mannequin head: drop the skin that faces into the head (mouth, eye sockets, backs of the
  // ears), then close the openings that leaves.
  const hb0 = BONES.indexOf('head'), inHead = (i) => wOf(i, hb0) > 0.5, M0 = shapes.male;
  const hc = [0, 0, 0]; let hn = 0;
  for (let i = 0; i < nV; i++) if (wOf(i, hb0) > 0.9) { for (let a = 0; a < 3; a++) hc[a] += M0[i][a]; hn++; }
  for (let a = 0; a < 3; a++) hc[a] /= hn;
  const keep = [];
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    if (wOf(a, hb0) > 0.8 && wOf(b, hb0) > 0.8 && wOf(c, hb0) > 0.8) {
      const A = M0[a], e1 = [0, 1, 2].map((k) => M0[b][k] - A[k]), e2 = [0, 1, 2].map((k) => M0[c][k] - A[k]);
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const cen = [0, 1, 2].map((k) => (A[k] + M0[b][k] + M0[c][k]) / 3 - hc[k]);
      if (n[0] * cen[0] + n[1] * cen[1] + n[2] * cen[2] < 0) continue;
    }
    keep.push(a, b, c);
  }
  const dropped = (tris.length - keep.length) / 3;
  tris.length = 0; tris.push(...keep);
  const holes = closeHoles(tris, inHead, M0, hc);
  tris.push(...holes);
  console.log(`head: ${dropped} inward faces dropped, ${holes.length / 3} fill faces`);
  const nb = neighbours(nV, tris);
  const hns = {};
  for (const sex of ['male', 'female']) hns[sex] = sculpt(shapes[sex], joints[sex], (i, name) => wOf(i, BONES.indexOf(name)), nb, UPPER);

  // Points the posing needs that no MakeHuman joint gives: head centre, heel and toe tip.
  for (const sex of ['male', 'female']) {
    const P = shapes[sex], J = joints[sex], hb = BONES.indexOf('head');
    const c = [0, 0, 0]; let n = 0;
    for (let i = 0; i < nV; i++) if (wOf(i, hb) > 0.9) { for (let a = 0; a < 3; a++) c[a] += P[i][a]; n++; }
    J.headC = c.map((x) => x / n);
    for (const s of ['R', 'L']) {
      const fb = BONES.indexOf('foot.' + s), ids = [];
      for (let i = 0; i < nV; i++) if (wOf(i, fb) > 0.5) ids.push(i);
      const sole = Math.min(...ids.map((i) => P[i][1]));
      const low = ids.filter((i) => P[i][1] < sole + 2.5);
      const heel = low.reduce((m, i) => (P[i][0] < P[m][0] ? i : m)), toe = ids.reduce((m, i) => (P[i][0] > P[m][0] ? i : m));
      J['heel.' + s] = P[heel].slice(); J['toe.' + s] = P[toe].slice(); J['sole.' + s] = [sole];
    }
  }

  const fields = muscleFields({ pos: shapes.male, joints: joints.male, bi, bw, BONES, tris });

  const bytes = writeBody(OUT('female'), {
    sex: 'female', bones: BONES, muscles: MUSCLE_NAMES, joints: joints.female,
    bufs: { pos: new Float32Array(shapes.female.flat()), tris: new Uint16Array(tris), bi, bw, mfield: fields, hn: hns.female.hn, hw: hns.female.hw },
    extra: { license: 'Body mesh from MakeHuman (makehumancommunity.org), CC0 1.0' },
  });
  report('female', nV, tris.length / 3, bytes);
  if (unweighted) console.log(`${unweighted} unweighted`);
}

async function male() {
  const m = await buildMale();
  const pos = Array.from({ length: m.nv }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]);
  const fields = muscleFields({ pos, joints: m.J, bi: m.bi, bw: m.bw, BONES, tris: m.tris, nrm: m.nrm, smooth: 14 });
  // The shorts are part of the sculpt: their field comes from its waistband and hems.
  const nm = MUSCLE_NAMES.length, si = MUSCLE_NAMES.indexOf('shorts'), ti = MUSCLE_NAMES.indexOf('top');
  for (let i = 0; i < m.nv; i++) { fields[i * nm + si] = Math.round(m.shorts[i] * 127); fields[i * nm + ti] = -127; }
  const nrm = Int8Array.from(m.nrm, (x) => Math.round(x * 127));
  const bytes = writeBody(OUT('male'), {
    sex: 'male', bones: BONES, muscles: MUSCLE_NAMES, joints: m.J,
    bufs: { pos: m.pos, nrm, tris: new Uint16Array(m.tris), bi: m.bi, bw: m.bw, mfield: fields },
    // The mannequin's fingers are thick: the app's wrap (js/body-pose.js GRIPS) closes them into a
    // solid fist, so it bends them less, leaving room for bars and handles of 1.4 to 2 cm radius in
    // both hands (checked with the deadlift, hangs, chin-ups and dips).
    extra: { grips: { wrap: { curl: [[10, 30, 35], [40, 50, 30], [42, 50, 30], [44, 50, 30], [48, 50, 30]], swing: 55, thumb: 25 } } },
  });
  report('male', m.nv, m.tris.length / 3, bytes);
}

// Mixamo's X Bot and Y Bot (bot.mjs): their own rig and weights.
const WRAP = { male: 65, female: 80 };
// The sculpt's thick fingers: searched (2026-12-23) for the most skin round a 1.4 and 1.6 cm bar in
// both hands with none inside it. The fingers bend most at the knuckles so the ring closes round the
// bar under the palm; a small thumb swing keeps the thumb out of that ring, round the bar's far side.
const SCULPT_WRAP = { curl: [[10, 30, 30], [80, 60, 60], [82, 60, 60], [84, 60, 60], [88, 60, 60]], swing: 40, thumb: 15 };
// Handles of 1.8 cm radius and more (hack squat, dip bars): the same search, a more open ring.
const SCULPT_THICK = { curl: [[10, 30, 30], [80, 45, 45], [82, 45, 45], [84, 45, 45], [88, 45, 45]], swing: 40, thumb: 15 };
// Each body's rigged rest mesh, kept in tools/body/<which>-src.bin (committed) so that the cloud
// passes, which have none of the sources, can rebuild and refine every body. Built from the sources in
// the git-ignored tools/body/src when they are there (the user's computer): Mixamo's X Bot and Y Bot
// FBX files, and for the sculpt base.usdz with Mixamo's rig of it (mannequin-36k_skel.fbx). Add
// 'cached' (build.mjs male cached) to start from the kept file anyway.
const SOURCES = { male: ['X Bot.fbx'], female: ['Y Bot.fbx'], sculpt: ['base.usdz', 'mannequin-36k_skel.fbx'] };
const SRC_BIN = (which) => path.join(ROOT, `tools/body/${which}-src.bin`);
async function rigged(which) {
  const have = SOURCES[which].every((n) => fs.existsSync(path.join(ROOT, 'tools/body/src', n)));
  if (have && process.argv[3] !== 'cached') {
    const m = await buildBot(which, which === 'sculpt' ? { hands: await buildMale() } : {}), s = m.src;
    writeBody(SRC_BIN(which), { sex: which === 'female' ? 'female' : 'male', bones: BONES, muscles: [], joints: s.J, bufs: { pos: Float32Array.from(s.pos), nrm: Float32Array.from(s.nrm), tris: new Uint16Array(s.tris), bi: s.bi, bw: s.bw, shorts: s.shorts ? Float32Array.from(s.shorts) : null }, extra: { palm: s.palm } });
    return m;
  }
  const { parseBody } = await import('file:///' + path.join(ROOT, 'js/body-pose.js').replace(/\\/g, '/'));
  const b = fs.readFileSync(SRC_BIN(which)), s = parseBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  return finishBody({ pos: s.pos, nrm: Float32Array.from(s.nrm), tris: s.tris, nv: s.nV, J: s.joints, bi: s.bi, bw: s.bw, palm: s.palm, shorts: s.shorts || null }, which);
}

// sculpt: the sculpted mannequin with Mixamo's rig (bot.mjs), written to body-sculpt.bin to compare.
async function bot(which) {
  const sex = which === 'sculpt' ? 'male' : which;
  const m = await rigged(which);
  const pos = Array.from({ length: m.nv }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]);
  // The sculpt's mesh is denser than the bots': more passes for the same clean edge.
  const fields = muscleFields({ pos, joints: m.J, bi: m.bi, bw: m.bw, BONES, tris: m.tris, nrm: m.nrm, smooth: which === 'sculpt' ? 12 : 6 });
  const nm = MUSCLE_NAMES.length, ti = MUSCLE_NAMES.indexOf('top'), si = MUSCLE_NAMES.indexOf('shorts');
  if (sex === 'male') for (let i = 0; i < m.nv; i++) fields[i * nm + ti] = -127;
  if (m.shorts) for (let i = 0; i < m.nv; i++) fields[i * nm + si] = Math.round(m.shorts[i] * 127);
  const bytes = writeBody(OUT(which), {
    sex, bones: BONES, muscles: MUSCLE_NAMES, joints: m.J,
    bufs: { pos: m.pos, nrm: Int8Array.from(m.nrm, (x) => Math.round(x * 127)), tris: new Uint16Array(m.tris), bi: m.bi, bw: m.bw, mfield: fields },
    // Wrap fitted to each bot's hand: closed round bars of 1.4 cm and rods of 1.6 cm in both hands.
    extra: { palm: m.palm, wrapMax: 4, grips: which === 'sculpt' ? { wrap: SCULPT_WRAP, 'wrap.thick': SCULPT_THICK } : { wrap: { curl: [[10, 30, 35], ...[0, 2, 4, 8].map((d) => [35 + d, WRAP[which], WRAP[which] / 2])], swing: 55, thumb: 15 } } },
  });
  report(which, m.nv, m.tris.length / 3, bytes);
}

// node build.mjs [male|female] builds the bots; 'mannequin' and 'makehuman' the older bodies.
const which = process.argv[2];
if (which === 'mannequin') await male();
else if (which === 'sculpt') await bot('sculpt');
else if (which === 'makehuman') buildFemale();
else for (const sex of ['male', 'female']) if (!which || which === sex) await bot(sex);
