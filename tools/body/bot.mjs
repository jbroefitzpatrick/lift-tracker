// The bodies from Mixamo's stock characters (tools/body/src/X Bot.fbx male, Y Bot.fbx female,
// downloaded by the user as FBX in T-pose; git-ignored). They come rigged and weighted by hand, so
// this keeps their weights and only maps Mixamo's bones onto the app's (tools/body/bones.mjs):
// arms lowered out of the T-pose with the rig's own skinning, the joint rings thinned, the frame
// turned to the app's (cm, x forward, y up, z to the lifter's right, soles on y = 0, 178 cm tall),
// and the limbs set to the app's lengths (mannequin.mjs reshape).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deps } from './mannequin-src.mjs';
import { reshape } from './mannequin.mjs';
import { BONES } from './bones.mjs';
import { HEIGHT } from './load.mjs';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src');
// sculpt: the sculpted mannequin (mannequin-36k.obj from sculpt-obj.mjs) rigged by Mixamo's auto-rigger,
// which gave its hands one finger chain: their weights and joints come from mannequin.mjs instead.
const FILES = { male: 'X Bot.fbx', female: 'Y Bot.fbx', sculpt: 'mannequin-36k_skel.fbx' };
const ARM_DOWN = 58;
const HEADS = { male: { scale: 0.86, back: 2 }, female: { scale: 0.84, back: 3.5 }, sculpt: { scale: 0.85, back: 7, down: 2.5 } }; // degrees the arms come down from the T-pose (the rest pose's arms hang about 30 out)

async function three() {
  const { url } = await deps();
  globalThis.self = globalThis; globalThis.window = globalThis;
  globalThis.document ||= { createElementNS: () => ({ style: {}, addEventListener() {}, getContext: () => null }) };
  const T = await import(url('three/build/three.module.js'));
  const { FBXLoader } = await import(url('three/examples/jsm/loaders/FBXLoader.js'));
  const { MeshoptSimplifier } = await import(url('meshoptimizer/index.js'));
  await MeshoptSimplifier.ready;
  return { T, FBXLoader, M: MeshoptSimplifier };
}

// Mixamo bone (without the mixamorig prefix) to app bone, per side.
function appBone(name) {
  const m = name.replace(/^mixamorig:?/, '');
  if (m === 'Hips' || m === 'Spine') return ['torso'];
  if (m === 'Spine1') return ['torso', 'chest'];
  if (m === 'Spine2') return ['chest'];
  if (m === 'Neck') return ['neck'];
  if (m === 'Head' || m === 'HeadTop_End') return ['head'];
  const r = m.match(/^(Left|Right)(.*)$/);
  if (!r) return ['torso'];
  const s = r[1] === 'Right' ? 'R' : 'L', p = r[2];
  const fing = p.match(/^Hand(Thumb|Index|Middle|Ring|Pinky)(\d)$/);
  if (fing) {
    const f = { Thumb: 1, Index: 2, Middle: 3, Ring: 4, Pinky: 5 }[fing[1]], j = Math.min(3, +fing[2]);
    return [`f${f}-${j}.${s}`];
  }
  const map = { Shoulder: 'chest', Arm: 'upperarm.' + s, ForeArm: 'forearm', Hand: 'hand.' + s, UpLeg: 'thigh.' + s, Leg: 'shin.' + s, Foot: 'foot.' + s, ToeBase: 'foot.' + s, Toe_End: 'foot.' + s };
  return [map[p] === 'forearm' ? 'forearm.' + s : map[p] || 'torso'];
}

export async function buildBot(sex, { ringTris = 5000, armDown = sex === 'sculpt' ? 0 : ARM_DOWN, hands = null } = {}) {
  const { T, FBXLoader, M } = await three();
  const buf = fs.readFileSync(path.join(SRC, FILES[sex]));
  const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  meshes.sort((a, b) => (/Surface/.test(a.name) ? -1 : 1) - (/Surface/.test(b.name) ? -1 : 1));
  // Each name can appear on more than one object: use the skinned meshes' own bones.
  const bones = {}, all = new Set();
  for (const m of meshes) for (const b of m.skeleton.bones) { all.add(b); bones[b.name.replace(/^mixamorig:?/, '')] ||= b; }
  const named = {}; // end points the skin's skeleton leaves out (Y Bot's fingertips, head top)
  g.traverse((o) => { named[o.name.replace(/^mixamorig:?/, '')] ||= o; });
  const bare = (b) => b.name.replace(/^mixamorig:?/, '');
  // The T-pose: every vertex in world space, every bone's world matrix.
  const v = new T.Vector3(), V0 = meshes.map((mesh) => {
    const pa = mesh.geometry.attributes.position, out = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    return out;
  });
  const before = new Map([...all].map((b) => [b, b.matrixWorld.clone()]));
  const armX = { Right: new T.Vector3().setFromMatrixPosition(bones.RightArm.matrixWorld).x, Left: new T.Vector3().setFromMatrixPosition(bones.LeftArm.matrixWorld).x };
  // Lower the arms (about the character's forward axis, Mixamo +Z).
  for (const b of all) {
    const n = bare(b), sgn = n === 'RightArm' ? 1 : n === 'LeftArm' ? -1 : 0;
    if (!sgn || (b.parent && bare(b.parent) === n)) continue; // a nested copy turns with its parent
    const pq = new T.Quaternion(); b.parent.getWorldQuaternion(pq);
    const qW = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), (sgn * armDown * Math.PI) / 180);
    b.quaternion.premultiply(pq.clone().invert().multiply(qW).multiply(pq));
  }
  g.updateMatrixWorld(true);
  const delta = new Map([...all].map((b) => [b, b.matrixWorld.clone().multiply(before.get(b).clone().invert())]));
  // The app moves no collarbone, so the outer shoulder the collarbone carries goes to the arm.
  const sm = (a0, a1, x) => { const t = Math.max(0, Math.min(1, (x - a0) / (a1 - a0))); return t * t * (3 - 2 * t); };
  // Bake each mesh (with those weights), weld its corners by position, keep its weights by app bone.
  const P = [], W = [], I = [], piece = [];
  for (const [mi, mesh] of meshes.entries()) {
    const G = mesh.geometry, pa = G.attributes.position, si = G.attributes.skinIndex, sw = G.attributes.skinWeight;
    const sk = mesh.skeleton.bones, weld = new Map(), base = P.length / 3, idx = [], v0 = V0[mi];
    for (let i = 0; i < pa.count; i++) {
      const x0 = v0[i * 3], y0 = v0[i * 3 + 1], z0 = v0[i * 3 + 2];
      const ws = [];
      for (let k = 0; k < 4; k++) { const ww = sw.getComponent(i, k); if (ww > 0) ws.push([sk[si.getComponent(i, k)], ww]); }
      // (Only where the arms were lowered here: on a body already in an A-pose it drags the chest.)
      if (armDown) for (const side of ['Right', 'Left']) {
        const sh = ws.find(([bb]) => bare(bb) === side + 'Shoulder');
        if (!sh) continue;
        const t = sm(Math.abs(armX[side]) - 7, Math.abs(armX[side]) - 1, Math.abs(x0)) * (Math.sign(x0) === Math.sign(armX[side]) ? 1 : 0);
        if (!t) continue;
        const move = sh[1] * t; sh[1] -= move;
        const arm = ws.find(([bb]) => bare(bb) === side + 'Arm');
        if (arm) arm[1] += move; else ws.push([bones[side + 'Arm'], move]);
      }
      v.set(0, 0, 0);
      const tmp = new T.Vector3();
      for (const [bb, ww] of ws) { tmp.set(x0, y0, z0).applyMatrix4(delta.get(bb) || delta.get(bones[bare(bb)])); v.addScaledVector(tmp, ww); }
      const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      let j = weld.get(key);
      if (j === undefined) {
        j = P.length / 3; weld.set(key, j); P.push(v.x, v.y, v.z); piece.push(mi);
        const w = {};
        for (const [bb, ww] of ws) { const ab = appBone(bb.name); for (const n of ab) w[n] = (w[n] || 0) + ww / ab.length; }
        W.push(w);
      }
      idx.push(j);
    }
    // The joint rings are dense for what they show: thin them.
    if (mi > 0) {
      const loc = Uint32Array.from(idx, (j) => j - base), Q = Float32Array.from(P.slice(base * 3));
      const [out] = M.simplify(loc, Q, 3, ringTris * 3, 0.02, []);
      for (const j of out) I.push(j + base);
    } else I.push(...idx);
  }
  // Drop the vertices no triangle uses any more.
  const used = new Int32Array(P.length / 3).fill(-1), keep = [];
  for (const j of I) if (used[j] < 0) { used[j] = keep.length; keep.push(j); }
  const nv = keep.length, tris = Uint32Array.from(I, (j) => used[j]);
  // App frame: x = Mixamo z (forward), y up, z = -Mixamo x (the character's right). Scale to HEIGHT.
  let lo = Infinity, hi = -Infinity;
  for (const j of keep) { lo = Math.min(lo, P[j * 3 + 1]); hi = Math.max(hi, P[j * 3 + 1]); }
  const sc = HEIGHT / (hi - lo), toApp = (x, y, z) => [z * sc, (y - lo) * sc, -x * sc];
  const bp = (n) => { const w = new T.Vector3(); (bones[n] || named[n]).getWorldPosition(w); return toApp(w.x, w.y, w.z); };
  const hipC = bp('Hips'), cx = hipC[0];
  const pos = new Float32Array(nv * 3);
  keep.forEach((j, i) => { const a = toApp(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); pos[i * 3] = a[0] - cx; pos[i * 3 + 1] = a[1]; pos[i * 3 + 2] = a[2]; });
  const J = {}, jp = (n) => { const a = bp(n); return [a[0] - cx, a[1], a[2]]; };
  for (const [s, M2] of [['R', 'Right'], ['L', 'Left']]) {
    J[`upperleg01.${s}.h`] = jp(M2 + 'UpLeg'); J[`lowerleg01.${s}.h`] = jp(M2 + 'Leg'); J[`foot.${s}.h`] = jp(M2 + 'Foot');
    J[`upperarm01.${s}.h`] = jp(M2 + 'Arm'); J[`lowerarm01.${s}.h`] = jp(M2 + 'ForeArm'); J[`wrist.${s}.h`] = jp(M2 + 'Hand');
    if (!hands) ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].forEach((F, f) => {
      for (let j = 1; j <= 3; j++) { J[`finger${f + 1}-${j}.${s}.h`] = jp(`${M2}Hand${F}${j}`); J[`finger${f + 1}-${j}.${s}.t`] = jp(`${M2}Hand${F}${j + 1}`); }
    });
  }
  let shorts = null, near = null;
  if (hands) {
    // Same mesh: line it up with the mannequin's (centroids), then each hand vertex takes the
    // mannequin's hand and finger weights from its nearest vertex, in proportion to how much of it
    // Mixamo gave the hand.
    const cA = [0, 0, 0], cB = [0, 0, 0], nH = hands.nv;
    for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) cA[a] += pos[i * 3 + a] / nv;
    for (let i = 0; i < nH; i++) for (let a = 0; a < 3; a++) cB[a] += hands.flat[i * 3 + a] / nH;
    const d = [cB[0] - cA[0], cB[1] - cA[1], cB[2] - cA[2]], cell = 1, grid = new Map();
    const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (let i = 0; i < nH; i++) { const k = key(hands.flat[i * 3], hands.flat[i * 3 + 1], hands.flat[i * 3 + 2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
    const isHand = (n) => /^(hand|f\d)/.test(n);
    shorts = new Float32Array(nv); near = new Int32Array(nv).fill(-1);
    keep.forEach((j, i) => {
      const w = W[j], wh = Object.entries(w).reduce((t, [n, x]) => t + (isHand(n) ? x : 0), 0);
      const x = pos[i * 3] + d[0], y = pos[i * 3 + 1] + d[1], z = pos[i * 3 + 2] + d[2];
      let best = -1, bd = Infinity;
      for (let r = 1; r <= 3 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        for (const m of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) || []) { const q = (hands.flat[m * 3] - x) ** 2 + (hands.flat[m * 3 + 1] - y) ** 2 + (hands.flat[m * 3 + 2] - z) ** 2; if (q < bd) { bd = q; best = m; } }
      }
      if (best < 0) return;
      shorts[i] = hands.shorts[best]; near[i] = best; // the sculpt's own shorts, from its waistband and hems
      if (!wh) return;
      const mw = {}; let ms = 0;
      for (let k = 0; k < 4; k++) { const n = BONES[hands.bi[best * 4 + k]], x8 = hands.bw[best * 4 + k] / 255; if (x8 && isHand(n)) { mw[n] = (mw[n] || 0) + x8; ms += x8; } }
      if (!ms) return;
      const nw = {};
      for (const [n, x2] of Object.entries(w)) if (!isHand(n)) nw[n] = x2;
      for (const [n, x2] of Object.entries(mw)) nw[n] = (nw[n] || 0) + (wh * x2) / ms;
      W[j] = nw;
    });
    for (const [n, p] of Object.entries(hands.Jflat)) if (n.startsWith('finger') || n.startsWith('wrist.')) J[n] = [p[0] - d[0], p[1] - d[1], p[2] - d[2]];
  }
  J['neck01.h'] = jp('Neck');
  const hd = jp('Head'), top = jp('HeadTop_End');
  J.headC = [(hd[0] + top[0]) / 2, (hd[1] + top[1]) / 2, 0];
  // App bones and weights (4 per vertex, bytes). The forearm splits into its two bones along its
  // length (forearm2 carries the twist at the wrist).
  const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
  const bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4);
  const segT = (p, a, b) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); };
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  keep.forEach((j, i) => {
    const w = { ...W[j] }, p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    for (const s of ['R', 'L']) {
      const f = w['forearm.' + s];
      if (f) { const t2 = smooth(0.2, 0.9, segT(p, J[`lowerarm01.${s}.h`], J[`wrist.${s}.h`])); w['forearm1.' + s] = f * (1 - t2); w['forearm2.' + s] = f * t2; delete w['forearm.' + s]; }
    }
    const top4 = Object.entries(w).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top4.reduce((a, [, x]) => a + x, 0) || 1;
    // Rounded, with what rounding leaves over given to the largest (a last weight of 255 - sum could
    // go below 0 and wrap round to 255).
    const r8 = top4.map(([, x]) => Math.round((x / sum) * 255));
    r8[0] += 255 - r8.reduce((t, x) => t + x, 0);
    top4.forEach(([n], k) => { bi[i * 4 + k] = B[n]; bw[i * 4 + k] = r8[k]; });
  });
  // Heel and toe: the back and front of each sole.
  for (const s of ['R', 'L']) {
    const k = s === 'R' ? 1 : -1, fb = B['foot.' + s];
    let heel = null, toe = null;
    for (let i = 0; i < nv; i++) {
      if (bi[i * 4] !== fb || pos[i * 3 + 1] > 2.5 || pos[i * 3 + 2] * k < 0) continue;
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      if (!heel || p[0] < heel[0]) heel = p;
      if (!toe || p[0] > toe[0]) toe = p;
    }
    J['heel.' + s] = heel; J['toe.' + s] = toe;
  }
  // Smooth normals over the welded surface.
  const nrm = new Float32Array(nv * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
    const e1 = [pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]], e2 = [pos[c * 3] - pos[a * 3], pos[c * 3 + 1] - pos[a * 3 + 1], pos[c * 3 + 2] - pos[a * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nrm[q * 3 + k] += n[k];
  }
  for (let i = 0; i < nv; i++) {
    // The sculpt's normals come from its full 1M-triangle surface (mannequin.mjs), smoother than these.
    if (near && near[i] >= 0) for (let k = 0; k < 3; k++) nrm[i * 3 + k] = hands.nrm[near[i] * 3 + k];
    const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) nrm[i * 3 + k] /= l;
  }
  // Mixamo's T-pose palms face down (the sculpt hangs its arms, palms in): each palm's direction turned with its hand.
  const palm = {};
  for (const [s, M2] of [['R', 'Right'], ['L', 'Left']]) { const d = new T.Vector3(0, -1, 0).transformDirection(delta.get(bones[M2 + 'Hand'])); palm[s] = hands ? [0, 0, s === 'R' ? -1 : 1] : [d.z, d.y, -d.x]; }
  return finishBody({ pos, tris, nrm, nv, J, bi, bw, palm, shorts }, sex);
}

// The rigged mesh to the app's body: limbs to the app's lengths (no slimming), the head smaller and
// back over the neck. src is the rigged rest mesh (buildBot's, or tools/body/sculpt-src.bin).
export function finishBody(src, sex) {
  const { tris, nrm, nv, bi, bw, palm, shorts } = src, J = JSON.parse(JSON.stringify(src.J));
  const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
  const rest = reshape(src.pos, nrm, nv, bi, bw, J, { upperarm: 1, forearm1: 1, forearm2: 1, thigh: 1, shin: 1 });
  // The bots' heads are big and sit forward of the head the figures plan for (bars pass in front of
  // the face in presses and over it in pull-ups): smaller, and back over the neck.
  const HEAD = HEADS[sex], hb = B.head, piv = [J['neck01.h'][0] + 0.35 * (J.headC[0] - J['neck01.h'][0]), J['neck01.h'][1] + 0.35 * (J.headC[1] - J['neck01.h'][1]), 0];
  for (let i = 0; i < nv; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (bi[i * 4 + k] === hb) w += bw[i * 4 + k] / 255;
    if (!w) continue;
    for (let a = 0; a < 3; a++) rest[i * 3 + a] += w * ((piv[a] + (rest[i * 3 + a] - piv[a]) * HEAD.scale - rest[i * 3 + a]) + (a === 0 ? -HEAD.back : 0));
  }
  J.headC = [piv[0] + (J.headC[0] - piv[0]) * HEAD.scale - HEAD.back, piv[1] + (J.headC[1] - piv[1]) * HEAD.scale, 0];
  // A shorter neck (the sculpt's head stood 2 to 3 cm higher over its shoulders than the bots'): the
  // head and the top of the neck come down, the neck taking it over its lower 10 cm.
  if (HEAD.down) {
    const nY = J['neck01.h'][1] - 2;
    for (let i = 0; i < nv; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (bi[i * 4 + k] === hb || bi[i * 4 + k] === B.neck) w += bw[i * 4 + k] / 255;
      const t = Math.max(0, Math.min(1, (rest[i * 3 + 1] - nY) / 10));
      if (w && t) rest[i * 3 + 1] -= HEAD.down * t * Math.min(1, w);
    }
    J.headC[1] -= HEAD.down;
  }
  trunkFront(rest, nrm, nv, bi, bw, J, B, SLIM[sex]);
  const sh2 = shorts && trimShorts(src.pos, nrm, nv, tris, shorts);
  softNormals(nrm, nv, tris, bi, B, SOFT[sex], sh2, rest);
  shoulderCap(rest, nv, bi, bw, J, B, CAP[sex]);
  armpits(rest, nv, tris, bi, bw, J, B, ARMPIT[sex]);
  return { pos: rest, tris, nrm, nv, J, bi, bw, palm, shorts: sh2, src };
}

// The sculpt's trunk is a bodybuilder's: its chest and belly stand 19 to 21 cm in front of the line
// through the shoulder and hip joints, where the bots' stand 14 to 18 (their backs are level), so
// bars sank 4 to 6 cm into it in benches, rows and the press's rack. Bring the front of the trunk in
// toward that line by `front` (the skin's trunk share of it, so arms and thighs are untouched), and
// turn the normals to match the flatter front. Then the thighs (below).
const SLIM = { sculpt: { front: 0.82, thigh: 0.86, trapsUp: 0.32, trapsDeep: 0.18, neckFront: 0.3 } };
function trunkFront(pos, nrm, nv, bi, bw, J, B, opt) {
  if (!opt) return;
  const sh = [0, 1, 2].map((k) => (J['upperarm01.R.h'][k] + J['upperarm01.L.h'][k]) / 2);
  const hp = [0, 1, 2].map((k) => (J['upperleg01.R.h'][k] + J['upperleg01.L.h'][k]) / 2);
  for (let i = 0; i < nv; i++) {
    let wt = 0;
    for (let k = 0; k < 4; k++) if (bi[i * 4 + k] === B.torso || bi[i * 4 + k] === B.chest) wt += bw[i * 4 + k] / 255;
    if (!wt) continue;
    const y = pos[i * 3 + 1], t = Math.max(0, Math.min(1, (y - hp[1]) / (sh[1] - hp[1]))), xc = hp[0] + (sh[0] - hp[0]) * t, d = pos[i * 3] - xc;
    if (d <= 0) continue;
    // Full at the front, easing in over the first 4 cm so the sides of the trunk do not crease.
    const f = 1 - (1 - opt.front) * wt * Math.min(1, d / 4);
    pos[i * 3] = xc + d * f;
    if (nrm) { const nx = nrm[i * 3] / f, l = Math.hypot(nx, nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1; nrm[i * 3] = nx / l; nrm[i * 3 + 1] /= l; nrm[i * 3 + 2] /= l; }
  }
  // Traps and shoulder tops: the sculpt's skin stands 12.7 cm above its shoulder joints (the bots' 7.4
  // and 8.8) and its neck base is 23 cm deep (16.5): a bodybuilder's traps, and bars sank into them in
  // squats and the press's rack. Lower the skin above the joints by `trapsUp` of its height and bring
  // its front and back in by `trapsDeep`, fading in from the side of the neck outward.
  if (opt.trapsUp) {
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const shY = (J['upperarm01.R.h'][1] + J['upperarm01.L.h'][1]) / 2, xc = (J['upperarm01.R.h'][0] + J['upperarm01.L.h'][0]) / 2;
    for (let i = 0; i < nv; i++) {
      if (bi[i * 4] === B.head) continue;
      const z = Math.abs(pos[i * 3 + 2]), dy = pos[i * 3 + 1] - shY, fz = sm(3, 12, z);
      if (!fz || dy < -6) continue;
      const fy = 1 - opt.trapsUp * fz, fx = 1 - opt.trapsDeep * fz * sm(-6, 1, dy);
      if (dy > 0) pos[i * 3 + 1] = shY + dy * fy;
      pos[i * 3] = xc + (pos[i * 3] - xc) * fx;
      if (nrm) {
        const m = [nrm[i * 3] / fx, nrm[i * 3 + 1] / (dy > 0 ? fy : 1), nrm[i * 3 + 2]], l = Math.hypot(...m) || 1;
        for (let k = 0; k < 3; k++) nrm[i * 3 + k] = m[k] / l;
      }
    }
  }
  // The throat and the top of the chest: the sculpt's stand 13.9 cm in front of the shoulder joints at
  // the collarbones (the male bot's 9.1), so the press's bar sank into them at the rack. Bring that
  // front in by `neckFront`, full between the collarbones and the throat, fading out over the pecs below
  // and the shoulders to the side.
  if (opt.neckFront) {
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const shY = (J['upperarm01.R.h'][1] + J['upperarm01.L.h'][1]) / 2, xc = (J['upperarm01.R.h'][0] + J['upperarm01.L.h'][0]) / 2;
    for (let i = 0; i < nv; i++) {
      if (bi[i * 4] === B.head) continue;
      const dy = pos[i * 3 + 1] - shY, z = Math.abs(pos[i * 3 + 2]), d = pos[i * 3] - xc;
      const g = opt.neckFront * sm(-8, 0, dy) * (1 - sm(10, 16, dy)) * (1 - sm(7, 13, z)) * Math.min(1, Math.max(0, d) / 4);
      if (g <= 0) continue;
      pos[i * 3] = xc + d * (1 - g);
      if (nrm) { const nx = nrm[i * 3] / (1 - g), l = Math.hypot(nx, nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1; nrm[i * 3] = nx / l; nrm[i * 3 + 1] /= l; nrm[i * 3 + 2] /= l; }
    }
  }
  // Thighs: the sculpt's are 25 cm deep against the bots' 18 (bars sank into them in deadlifts).
  // Bring them in round the femur by `thigh`, by the skin's thigh weight, fading in below the hip.
  if (opt.thigh) for (const s of ['R', 'L']) {
    const H = J[`upperleg01.${s}.h`], K = J[`lowerleg01.${s}.h`], th = B['thigh.' + s];
    const a = [0, 1, 2].map((k) => K[k] - H[k]), L = Math.hypot(...a), u = a.map((v) => v / L);
    for (let i = 0; i < nv; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (bi[i * 4 + k] === th) w += bw[i * 4 + k] / 255;
      if (!w) continue;
      const d = [0, 1, 2].map((k) => pos[i * 3 + k] - H[k]), t = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / L;
      const g = w * Math.max(0, Math.min(1, (t - 0.05) / 0.2)), f = 1 - (1 - opt.thigh) * g;
      if (f >= 1) continue;
      const r = [0, 1, 2].map((k) => d[k] - u[k] * t * L);
      for (let k = 0; k < 3; k++) pos[i * 3 + k] -= r[k] * (1 - f);
      if (nrm) {
        const n = [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]], na = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
        const m = [0, 1, 2].map((k) => (n[k] - u[k] * na) / f + u[k] * na), l = Math.hypot(...m) || 1;
        for (let k = 0; k < 3; k++) nrm[i * 3 + k] = m[k] / l;
      }
    }
  }
}

// Surface: the sculpt's normals come from its full 1M-triangle surface, with a bodybuilder's detail
// (veins, sharp ab ridges, deep cuts, grain) that reads as noise at phone size. Average them over the
// skin for `passes` (the shape stays, so the big forms still shade), hands and fingers left sharp, and
// the shorts and the skin just above their band (its ledge must keep its shading, or a strip of lit
// skin shows above the band).
const SOFT = { sculpt: { passes: 8, shape: 6 } };
function softNormals(nrm, nv, tris, bi, B, opt, shorts, pos) {
  if (!opt || !nrm) return;
  const nb = Array.from({ length: nv }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) for (const [a, b] of [[tris[t], tris[t + 1]], [tris[t + 1], tris[t + 2]], [tris[t + 2], tris[t]]]) { nb[a].add(b); nb[b].add(a); }
  const hand = new Set(Object.entries(B).filter(([n]) => /^(hand|f\d)/.test(n)).map(([, i]) => i));
  const keep = Uint8Array.from({ length: nv }, (_, i) => (hand.has(bi[i * 4]) || (shorts && shorts[i] > -0.6) ? 1 : 0));
  // The shape too: Taubin passes (shrink, then grow back, so the big forms keep their size) soften the
  // ridges and cuts in the silhouette. Hands and head stay as they are.
  if (opt.shape && pos) {
    const fixed = (i) => hand.has(bi[i * 4]) || bi[i * 4] === B.head;
    for (let it = 0; it < opt.shape; it++) for (const f of [0.5, -0.53]) {
      const Q = Float32Array.from(pos);
      for (let i = 0; i < nv; i++) {
        if (fixed(i) || !nb[i].size) continue;
        const c = [0, 0, 0];
        for (const j of nb[i]) for (let k = 0; k < 3; k++) c[k] += Q[j * 3 + k];
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = Q[i * 3 + k] + f * (c[k] / nb[i].size - Q[i * 3 + k]);
      }
    }
  }
  let N = Float32Array.from(nrm);
  for (let it = 0; it < opt.passes; it++) {
    const M = new Float32Array(N.length);
    for (let i = 0; i < nv; i++) {
      if (keep[i]) { for (let k = 0; k < 3; k++) M[i * 3 + k] = N[i * 3 + k]; continue; }
      const s = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
      for (const j of nb[i]) for (let k = 0; k < 3; k++) s[k] += N[j * 3 + k];
      const l = Math.hypot(...s) || 1;
      for (let k = 0; k < 3; k++) M[i * 3 + k] = s[k] / l;
    }
    N = M;
  }
  nrm.set(N);
}

// The sculpt's shoulder top: Mixamo's auto-rig gave the upper arm 20 to 60 percent of the skin up to 12 cm
// above the shoulder joint and 15 cm in toward the neck (the trap), where the bots' arm weight stops 4 to
// 6 cm above the joint. With the arm forward or up and rolled, that skin blended the arm's turn with the
// chest's and stood up in horns and tears. Fade the arm's weight there to the chest: full up to `lo` cm
// above the joint, none past `hi`, and none `in` cm toward the neck.
const CAP = { sculpt: { lo: 3, hi: 9, in: [4, 11] } };
function shoulderCap(pos, nv, bi, bw, J, B, opt) {
  if (!opt) return;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const [s, k] of [['R', 1], ['L', -1]]) {
    const sh = J[`upperarm01.${s}.h`], ua = B['upperarm.' + s], ch = B.chest;
    for (let i = 0; i < nv; i++) {
      const dy = pos[i * 3 + 1] - sh[1], lat = (pos[i * 3 + 2] - sh[2]) * k;
      if (dy <= opt.lo && lat > -opt.in[0]) continue;
      if (Math.hypot(pos[i * 3] - sh[0], dy, pos[i * 3 + 2] - sh[2]) > 20) continue;
      const keep = (1 - sm(opt.lo, opt.hi, dy)) * (1 - sm(opt.in[0], opt.in[1], -lat));
      let moved = 0, ci = -1;
      for (let j = 0; j < 4; j++) {
        if (bi[i * 4 + j] === ua && bw[i * 4 + j]) { const m = Math.round(bw[i * 4 + j] * (1 - keep)); bw[i * 4 + j] -= m; moved += m; }
        if (bi[i * 4 + j] === ch && bw[i * 4 + j]) ci = j;
      }
      if (!moved) continue;
      if (ci < 0) for (let j = 0; j < 4; j++) if (!bw[i * 4 + j]) { ci = j; bi[i * 4 + j] = ch; break; }
      if (ci < 0) { let lo = 0; for (let j = 1; j < 4; j++) if (bw[i * 4 + j] < bw[i * 4 + lo]) lo = j; moved += bw[i * 4 + lo]; bw[i * 4 + lo] = 0; bi[i * 4 + lo] = ch; ci = lo; }
      bw[i * 4 + ci] += moved;
    }
  }
}

// The armpit: the rest meshes hang the arm against the trunk, and their weights change from trunk to
// arm across a row or two of vertices where the inside of the arm meets the side of the chest. With
// the arm raised (presses, pull-ups, squats) that row became a sheet torn out between arm and trunk.
// Smooth the trunk and arm weights over the skin round the armpit (full within r of its deepest point,
// none past 2r), so the stretch spreads over the side of the chest and the inside of the arm, as the
// lats and the armpit skin take it. passes: smoothing passes; r: radius in cm.
const ARMPIT = { sculpt: { passes: 150, r: 13 }, male: { passes: 40, r: 7 }, female: { passes: 40, r: 7 } };
export function armpits(pos, nv, tris, bi, bw, J, B, opt) {
  if (!opt || !opt.passes) return;
  const nb = Array.from({ length: nv }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) for (const [a, b] of [[tris[t], tris[t + 1]], [tris[t + 1], tris[t + 2]], [tris[t + 2], tris[t]]]) { nb[a].add(b); nb[b].add(a); }
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const wOf = (i, b) => { let w = 0; for (let k = 0; k < 4; k++) if (bi[i * 4 + k] === b) w += bw[i * 4 + k] / 255; return w; };
  for (const s of ['R', 'L']) {
    const sh = J[`upperarm01.${s}.h`], ua = B['upperarm.' + s], trunk = [B.torso, B.chest];
    // The armpit's deepest point: where trunk and arm weights meet, well below the shoulder joint.
    let c = [0, 0, 0], n = 0;
    for (let i = 0; i < nv; i++) {
      const p = P(i), wu = wOf(i, ua), wt = wOf(i, B.torso) + wOf(i, B.chest);
      if (d3(p, sh) < 26 && sh[1] - p[1] > 8 && wu > 0.25 && wt > 0.25) { c = c.map((v, k) => v + p[k]); n++; }
    }
    if (!n) continue;
    c = c.map((v) => v / n);
    const bones = [ua, ...trunk], region = [], amt = new Float32Array(nv);
    for (let i = 0; i < nv; i++) {
      const d = d3(P(i), c), t = Math.max(0, Math.min(1, (d - opt.r) / opt.r)), a = 1 - t * t * (3 - 2 * t);
      if (a > 0) { region.push(i); amt[i] = a; }
    }
    // Weights of the three bones per vertex; the other bones' share stays as it is.
    let W = new Map(region.map((i) => [i, bones.map((b) => wOf(i, b))]));
    const get = (j) => W.get(j) || bones.map((b) => wOf(j, b));
    for (let it = 0; it < opt.passes; it++) {
      const next = new Map();
      for (const i of region) {
        const w = W.get(i), tot = w.reduce((a, b) => a + b, 0);
        if (tot < 1e-3) { next.set(i, w); continue; }
        const avg = [0, 0, 0];
        for (const j of nb[i]) { const v = get(j), tv = v.reduce((a, b) => a + b, 0) || 1; for (let k = 0; k < 3; k++) avg[k] += v[k] / tv; }
        const m = nb[i].size || 1;
        next.set(i, w.map((v, k) => (1 - 0.5 * amt[i]) * v + 0.5 * amt[i] * (avg[k] / m) * tot));
      }
      W = next;
    }
    // Write back: keep the other bones' weights, put the three back, then the four largest, summing to 255.
    for (const i of region) {
      const m = new Map();
      for (let k = 0; k < 4; k++) if (bw[i * 4 + k] && !bones.includes(bi[i * 4 + k])) m.set(bi[i * 4 + k], (m.get(bi[i * 4 + k]) || 0) + bw[i * 4 + k] / 255);
      W.get(i).forEach((v, k) => { if (v > 1e-4) m.set(bones[k], v); });
      const top = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0);
      let left = 255;
      for (let k = 0; k < 4; k++) {
        const e = top[k];
        const q = !e ? 0 : k === top.length - 1 ? left : Math.min(left, Math.round((255 * e[1]) / sum));
        bi[i * 4 + k] = e ? e[0] : 0; bw[i * 4 + k] = q; left -= q;
      }
    }
    console.log(`armpit ${s}: centre ${c.map((v) => v.toFixed(1)).join(' ')}, ${region.length} vertices`);
  }
}

// The sculpt's shorts field (taken from mannequin.mjs's planes on the full sculpt) ran 1 to 6 cm above
// the sculpted waistband, so a strip of skin above the band was drawn black, with a ragged edge. The
// band's top is a ledge (skin facing up) that sits lower at the front than the back: find it in 10
// degree steps round the waist, cut the field there, then smooth it over the skin so the waist edge
// and the hems are clean curves.
function trimShorts(pos, nrm, nv, tris, shorts) {
  const f = Float32Array.from(shorts), ang = (i) => (Math.atan2(Math.abs(pos[i * 3 + 2]), pos[i * 3]) * 180) / Math.PI;
  const ledge = new Array(19).fill(-Infinity);
  for (let i = 0; i < nv; i++) {
    const y = pos[i * 3 + 1];
    if (nrm[i * 3 + 1] > 0.6 && y > 99 && y < 106.5 && Math.abs(pos[i * 3 + 2]) < 22 && shorts[i] > 0) { const b = Math.round(ang(i) / 10); ledge[b] = Math.max(ledge[b], y); }
  }
  // The band rises from the front to the back: a ledge lower than the step before is the hip's, not the band's.
  for (let b = 1, last = -Infinity; b < 19; b++) if (ledge[b] > -Infinity) { if (ledge[b] < last - 0.5) ledge[b] = -Infinity; else last = ledge[b]; }
  // Steps with no ledge (the band is level with the belly there) take the nearest steps that have one.
  const have = ledge.map((y, b) => (y > -Infinity ? b : -1)).filter((b) => b >= 0);
  const top = ledge.map((y, b) => {
    if (y > -Infinity) return y;
    const lo = have.filter((h) => h < b).pop(), hi = have.find((h) => h > b);
    if (lo === undefined) return ledge[hi]; if (hi === undefined) return ledge[lo];
    return ledge[lo] + ((ledge[hi] - ledge[lo]) * (b - lo)) / (hi - lo);
  });
  if (process.env.DBG) console.log(ledge.map((y) => y.toFixed(1)).join(" "));
  const sm = top.map((_, b) => { let s = 0, w = 0; for (let d = -1; d <= 1; d++) { const k = Math.abs(b + d) > 18 ? 36 - Math.abs(b + d) : Math.abs(b + d); s += top[k] * (d ? 1 : 2); w += d ? 1 : 2; } return s / w; });
  for (let i = 0; i < nv; i++) {
    const y = pos[i * 3 + 1];
    if (y < 95 || y > 115) continue;
    const a = ang(i) / 10, b0 = Math.floor(a), t = a - b0, cut = sm[b0] + (sm[Math.min(18, b0 + 1)] - sm[b0]) * t + 0.2;
    f[i] = Math.min(f[i], Math.max(-1, Math.min(1, (cut - y) / 1.5)));
  }
  const nb = Array.from({ length: nv }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) for (let j = 0; j < 3; j++) { nb[tris[i + j]].add(tris[i + ((j + 1) % 3)]); nb[tris[i + ((j + 1) % 3)]].add(tris[i + j]); }
  let g = f;
  for (let it = 0; it < 8; it++) {
    const h = new Float32Array(nv);
    for (let i = 0; i < nv; i++) { let s = 0; for (const j of nb[i]) s += g[j]; h[i] = 0.5 * g[i] + 0.5 * (nb[i].size ? s / nb[i].size : g[i]); }
    g = h;
  }
  return g;
}
