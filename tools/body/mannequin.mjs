// The male build from the sculpted mannequin (tools/body/src/base.usdz, see mannequin-src.mjs): a
// static mesh with no skeleton, so this works one out. Steps:
//   1. Decimate to about 36k triangles (meshoptimizer), keeping more detail in the hands, and give
//      each kept vertex the smooth normal of the full mesh round it (rest normals, posed with the bones).
//   2. Find the joints from the shape: the arms and legs are cut off by height (below the armpits and
//      the crotch they are separate pieces of skin), and the joints placed in their cross sections.
//      The fingers come from their tips (geodesic maxima from the wrist) and the line down each one.
//   3. Weights: each vertex to the bone of its part, then blended over the skin (wider at the shoulders
//      and hips), four per vertex.
//   4. Limbs lengthened along their bones to the app's segment lengths, and slimmed round them toward
//      the app's limb sizes (the motion keeps bars clear of the app's limbs, not the sculpt's).
import { loadMannequin, deps } from './mannequin-src.mjs';
import { BONES } from './bones.mjs';

const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
};
V.norm = (a) => V.mul(a, 1 / (V.len(a) || 1));
V.mix = (a, b, t) => V.add(a, V.mul(V.sub(b, a), t));
const { sub, add, mul, dot, cross, len, norm, mix } = V;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// App segment lengths (js/figure.js B): the rest limbs are lengthened to these.
const LEN = { thigh: 43.6, shin: 43.8, upper: 32, fore: 25.5 };
// Slimming round each bone (1 keeps the sculpt).
const SLIM0 = { 'upperarm': 0.86, 'forearm1': 0.88, 'forearm2': 0.9, 'thigh': 0.92, 'shin': 0.92 };

const at = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

function faceNormals(P, I, nv) {
  const N = new Float32Array(nv * 3);
  for (let f = 0; f < I.length; f += 3) {
    const a = I[f] * 3, b = I[f + 1] * 3, c = I[f + 2] * 3;
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = cross(e1, e2);
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k];
  }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  return N;
}

// 1. Decimate. Returns low positions, triangles, and normals taken from the full mesh.
async function decimate(P, I, target) {
  const { url } = await deps();
  const { MeshoptSimplifier: M } = await import(url('meshoptimizer/index.js'));
  await M.ready;
  const n = P.length / 3, Q = Float32Array.from(P);
  // Hands count 2.4 times their size in the error, so they keep about that much more detail.
  for (const k of [1, -1]) {
    const c = [0, 0, 0]; let m = 0;
    const inHand = (i) => P[i * 3 + 2] * k > 23 && P[i * 3 + 1] < 97 && P[i * 3 + 1] > 55;
    for (let i = 0; i < n; i++) if (inHand(i)) { for (let a = 0; a < 3; a++) c[a] += P[i * 3 + a]; m++; }
    for (let a = 0; a < 3; a++) c[a] /= m;
    for (let i = 0; i < n; i++) if (inHand(i)) for (let a = 0; a < 3; a++) Q[i * 3 + a] = c[a] + (P[i * 3 + a] - c[a]) * 2.4;
  }
  const [idx] = M.simplify(I, Q, 3, target * 3, 1, []);
  const map = new Int32Array(n).fill(-1), orig = [];
  for (const i of idx) if (map[i] < 0) { map[i] = orig.length; orig.push(i); }
  const nv = orig.length, pos = new Float32Array(nv * 3);
  orig.forEach((o, j) => pos.set(P.subarray(o * 3, o * 3 + 3), j * 3));
  const tris = Uint32Array.from(idx, (i) => map[i]);
  // Normals: each full-mesh vertex adds its normal to the nearest kept vertex facing the same way.
  const NH = faceNormals(P, I, n), NL = faceNormals(pos, tris, nv), acc = new Float32Array(nv * 3);
  const cell = 1.5, key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`, grid = new Map();
  for (let j = 0; j < nv; j++) { const k = key(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(j); }
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= 3 && best < 0; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        const L = grid.get(`${cx + a},${cy + b},${cz + c}`);
        if (L) for (const j of L) {
          if (NH[i * 3] * NL[j * 3] + NH[i * 3 + 1] * NL[j * 3 + 1] + NH[i * 3 + 2] * NL[j * 3 + 2] < 0.2) continue;
          const d = (pos[j * 3] - x) ** 2 + (pos[j * 3 + 1] - y) ** 2 + (pos[j * 3 + 2] - z) ** 2;
          if (d < bd) { bd = d; best = j; }
        }
      }
    }
    if (best >= 0) for (let a = 0; a < 3; a++) acc[best * 3 + a] += NH[i * 3 + a];
  }
  for (let j = 0; j < nv; j++) {
    const l = Math.hypot(acc[j * 3], acc[j * 3 + 1], acc[j * 3 + 2]);
    if (l < 1e-6) { acc[j * 3] = NL[j * 3]; acc[j * 3 + 1] = NL[j * 3 + 1]; acc[j * 3 + 2] = NL[j * 3 + 2]; } else for (let a = 0; a < 3; a++) acc[j * 3 + a] /= l;
  }
  return { pos, tris, nrm: acc, nv };
}

function adjacency(nv, tris) {
  const s = Array.from({ length: nv }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) for (let j = 0; j < 3; j++) { const a = tris[i + j], b = tris[i + ((j + 1) % 3)]; s[a].add(b); s[b].add(a); }
  return s.map((x) => [...x]);
}
// Connected pieces of the vertices that pass keep(i).
function pieces(nv, nb, keep) {
  const id = new Int32Array(nv).fill(-1), out = [];
  for (let i = 0; i < nv; i++) {
    if (id[i] >= 0 || !keep(i)) continue;
    const list = [i]; id[i] = out.length;
    for (let q = 0; q < list.length; q++) for (const j of nb[list[q]]) if (id[j] < 0 && keep(j)) { id[j] = out.length; list.push(j); }
    out.push(list);
  }
  return out;
}
// Geodesic distance over the mesh's edges from the given sources, within allowed vertices.
function dijkstra(pos, nb, sources, allowed, maxD = Infinity) {
  const n = pos.length / 3, d = new Float64Array(n).fill(Infinity), heap = [];
  const push = (v, dv) => { heap.push([dv, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (const s of sources) { d[s] = 0; push(s, 0); }
  while (heap.length) {
    const [dv, v] = pop();
    if (dv > d[v]) continue;
    for (const j of nb[v]) {
      if (allowed && !allowed(j)) continue;
      const nd = dv + Math.hypot(pos[v * 3] - pos[j * 3], pos[v * 3 + 1] - pos[j * 3 + 1], pos[v * 3 + 2] - pos[j * 3 + 2]);
      if (nd < d[j] && nd <= maxD) { d[j] = nd; push(j, nd); }
    }
  }
  return d;
}
const centroid = (pos, ids) => { const c = [0, 0, 0]; for (const i of ids) for (let a = 0; a < 3; a++) c[a] += pos[i * 3 + a]; return ids.length ? mul(c, 1 / ids.length) : null; };
const slab = (pos, ids, y, h = 0.7) => ids.filter((i) => Math.abs(pos[i * 3 + 1] - y) < h);

// 2. Parts and joints.
function findParts(pos, nb, nv) {
  const Y = (i) => pos[i * 3 + 1], Z = (i) => pos[i * 3 + 2];
  // Armpit: the highest cut at which each arm is a piece of its own.
  let yArm = 0;
  for (let y = 126; y > 100; y -= 0.5) {
    const ps = pieces(nv, nb, (i) => Y(i) < y).filter((p) => p.length > 50);
    if (ps.length >= 3) { yArm = y - 0.5; break; }
  }
  const below = pieces(nv, nb, (i) => Y(i) < yArm).sort((a, b) => b.length - a.length);
  const armPieces = below.slice(1, 3);
  const arm = {};
  for (const p of armPieces) arm[centroid(pos, p)[2] > 0 ? 'R' : 'L'] = new Set(p);
  // Crotch: the highest cut at which the legs part (arms left out).
  const inArm = (i) => arm.R.has(i) || arm.L.has(i);
  let yLeg = 0;
  for (let y = 90; y > 55; y -= 0.5) {
    const ps = pieces(nv, nb, (i) => Y(i) < y && !inArm(i)).filter((p) => p.length > 50);
    if (ps.length >= 2) { yLeg = y - 0.5; break; }
  }
  const legs = pieces(nv, nb, (i) => Y(i) < yLeg && !inArm(i)).sort((a, b) => b.length - a.length).slice(0, 2);
  const leg = {};
  for (const p of legs) leg[centroid(pos, p)[2] > 0 ? 'R' : 'L'] = new Set(p);
  return { yArm, yLeg, arm, leg, Y, Z };
}

function findJoints(pos, nrm, nb, nv, parts, hi) {
  const { yArm, yLeg, arm, leg } = parts, J = {}, info = {};
  const all = [...Array(nv).keys()];
  for (const s of ['R', 'L']) {
    const k = s === 'R' ? 1 : -1, L = [...leg[s]], A = [...arm[s]];
    // Leg: ankle and knee in their cross sections, the hip joint above the crotch.
    const ank = centroid(pos, slab(pos, L, 13)); ank[1] = 8;
    const knee = centroid(pos, slab(pos, L, 50)); knee[1] = 50;
    const legC = centroid(pos, slab(pos, L, yLeg - 6));
    const yHip = yLeg + 10, zHip = k * 0.8 * Math.abs(legC[2]);
    const band = slab(pos, all, yHip, 1).filter((i) => Math.abs(pos[i * 3 + 2] - zHip) < 3 && !arm.R.has(i) && !arm.L.has(i));
    const xs = band.map((i) => pos[i * 3]), xF = Math.max(...xs), xB = Math.min(...xs);
    J[`upperleg01.${s}.h`] = [xF - 0.42 * (xF - xB), yHip, zHip];
    J[`lowerleg01.${s}.h`] = knee;
    J[`foot.${s}.h`] = ank;
    // Heel and toe: the back and front of the foot near the sole.
    const foot = L.filter((i) => pos[i * 3 + 1] < 6);
    const sole = Math.min(...foot.map((i) => pos[i * 3 + 1]));
    const low = foot.filter((i) => pos[i * 3 + 1] < sole + 2.5);
    const heel = low.reduce((m, i) => (pos[i * 3] < pos[m * 3] ? i : m)), toe = foot.reduce((m, i) => (pos[i * 3] > pos[m * 3] ? i : m));
    J[`heel.${s}`] = at(pos, heel); J[`toe.${s}`] = at(pos, toe);
    // Arm: centre line from its cross sections. The wrist is the narrowest one above the hand.
    const width = (ids) => { if (ids.length < 12) return Infinity; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const i of ids) { x0 = Math.min(x0, pos[i * 3]); x1 = Math.max(x1, pos[i * 3]); z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2]); } return (x1 - x0) * (z1 - z0); };
    let yW = 0, best = Infinity;
    for (let y = 86; y <= 100; y += 0.5) { const w = width(slab(pos, A, y, 1)); if (w < best) { best = w; yW = y; } }
    const wr = centroid(pos, slab(pos, A, yW, 1));
    // Shoulder: the line through the upper arm's sections, up to 5.5 cm under the top of the shoulder.
    // Shoulder: in the section through the deltoids 6 cm above the armpit, 8.5 cm in from the outside
    // of the arm, midway front to back; 5.5 cm under the top of the shoulder there.
    const cap = slab(pos, all, yArm + 6, 1).filter((i) => pos[i * 3 + 2] * k > 0);
    const zOut = Math.max(...cap.map((i) => pos[i * 3 + 2] * k)), zJ = zOut - 8.5;
    const capX = cap.filter((i) => Math.abs(pos[i * 3 + 2] * k - zJ) < 2).map((i) => pos[i * 3]);
    const xJ = (Math.max(...capX) + Math.min(...capX)) / 2;
    const top = Math.max(...all.filter((i) => Math.abs(pos[i * 3 + 2] * k - zJ) < 2 && Math.abs(pos[i * 3] - xJ) < 3).map((i) => pos[i * 3 + 1]));
    const sh = [xJ, top - 5.5, k * zJ];
    const yE = sh[1] - (sh[1] - wr[1]) * 0.55;
    const el = centroid(pos, slab(pos, A, yE, 1));
    J[`upperarm01.${s}.h`] = sh; J[`lowerarm01.${s}.h`] = el; J[`wrist.${s}.h`] = wr;
    info[s] = { yW, A };
    fingers(hi, J, s, yW, wr);
  }
  // Trunk and head.
  const mid = all.filter((i) => Math.abs(pos[i * 3 + 2]) < 3);
  const neckSlab = slab(pos, all, 150, 0.6).filter((i) => Math.abs(pos[i * 3 + 2]) < 10);
  J['neck01.h'] = centroid(pos, neckSlab); J['neck01.h'][2] = 0;
  const head = all.filter((i) => pos[i * 3 + 1] > 160);
  J.headC = centroid(pos, head); J.headC[2] = 0;
  void mid;
  return { J, info };
}

// Fingers, found on the full mesh (the decimated fingertips run together): tips are the hand's
// geodesic maxima from the wrist; each finger's line is the centre of the rings at equal distance from
// its tip, and its joints sit along that line at typical proportions.
function fingers(hi, J, s, yW, wr) {
  const k = s === 'R' ? 1 : -1, { P, I } = hi, n = P.length / 3;
  // The hand as its own small mesh: the piece of the box round it that holds the wrist.
  const inBox = (i) => P[i * 3 + 2] * k > 22 && P[i * 3 + 1] < yW + 1 && P[i * 3 + 1] > 55;
  const loc = new Int32Array(n).fill(-1), ids = [];
  for (let i = 0; i < n; i++) if (inBox(i)) { loc[i] = ids.length; ids.push(i); }
  const pos = new Float32Array(ids.length * 3);
  ids.forEach((o, j) => pos.set(P.subarray(o * 3, o * 3 + 3), j * 3));
  const t2 = [];
  for (let f = 0; f < I.length; f += 3) { const a = loc[I[f]], b = loc[I[f + 1]], c = loc[I[f + 2]]; if (a >= 0 && b >= 0 && c >= 0) t2.push(a, b, c); }
  const nb = adjacency(ids.length, t2);
  const src = [...Array(ids.length).keys()].filter((i) => pos[i * 3 + 1] > yW);
  const piece = pieces(ids.length, nb, () => true).find((p) => p.includes(src[0]));
  const handSet = new Set(piece), hand = piece;
  const dW = dijkstra(pos, nb, src.filter((i) => handSet.has(i)), (j) => handSet.has(j));
  const far = Math.max(...hand.map((i) => dW[i]));
  // Tips: the farthest point within 2.5 cm over the skin round them (the field has small noisy peaks).
  const peaks = hand.filter((i) => dW[i] > 0.4 * far && nb[i].every((j) => dW[j] <= dW[i])).sort((a, b) => dW[b] - dW[a]);
  let picked = [], th = null;
  for (const ball of [1.5, 1, 0.6]) {
    const cands = peaks.filter((t) => { const d = dijkstra(pos, nb, [t], (j) => handSet.has(j), ball); return hand.every((j) => !(d[j] < Infinity) || dW[j] <= dW[t]); });
    // The four fingers are the farthest; the thumb is the farthest of the rest that is well away from them.
    picked = [];
    // Side by side across the hand (along x, the palms facing in).
    for (const t of cands) if (dW[t] > 0.78 * far && picked.length < 4 && picked.every((p) => Math.abs(pos[t * 3] - pos[p * 3]) > 1.3)) picked.push(t);
    let dF = picked.map((t) => dijkstra(pos, nb, [t], (j) => handSet.has(j)));
    // A fingertip pressed against its neighbour makes no clear peak: then the strongest small peak
    // beside the others, on the same piece of the hand as them.
    if (picked.length === 3) {
      const t = peaks.find((t) => dW[t] > 0.78 * far && picked.every((p) => Math.abs(pos[t * 3] - pos[p * 3]) > 1.3) && dF.some((d) => d[t] < 6));
      if (t != null) { picked.push(t); dF = picked.map((q) => dijkstra(pos, nb, [q], (j) => handSet.has(j))); }
    }
    th = cands.find((t) => !picked.includes(t) && dF.every((d) => d[t] > 6));
    if (picked.length === 4 && th != null) break;
  }
  picked.push(th);
  let tips;
  tips = picked.slice(0, 5);
  // The thumb is the one nearest the wrist along the skin; the others run index to little finger
  // from the front (+x) back.
  const thumb = tips.reduce((m, t) => (dW[t] < dW[m] ? t : m));
  const rest = tips.filter((t) => t !== thumb).sort((a, b) => pos[b * 3] - pos[a * 3]);
  const order = [thumb, ...rest];
  const dT = order.map((t) => dijkstra(pos, nb, [t], (j) => handSet.has(j)));
  const owner = (i) => { let m = 0; for (let f = 1; f < 5; f++) if (dT[f][i] < dT[m][i]) m = f; return m; };
  const middleLen = dW[order[2]];
  // Lengths from the knuckle (MCP; for the thumb its base, CMC) to the tip, and the bones' shares.
  const FL = [0.62, 0.55, 0.6, 0.57, 0.46].map((x) => x * middleLen), SHARE = [[0.45, 0.3, 0.25], [0.5, 0.28, 0.22], [0.5, 0.28, 0.22], [0.5, 0.28, 0.22], [0.5, 0.28, 0.22]];
  const own = hand.map(owner);
  // Up the hand: from the four fingertips' middle to the wrist.
  const up = norm(sub(wr, centroid(pos, order.slice(1))));
  for (let f = 0; f < 5; f++) {
    const mine = hand.filter((_, q) => own[q] === f);
    // Centre line: ring centroids every 0.5 cm from the tip, while the rings are clearly round the
    // finger (three quarters of its length); straight on from there to the knuckle.
    const line = [at(pos, order[f])], reach = 0.75 * FL[f];
    for (let d = 0.5; d <= reach + 0.01; d += 0.5) {
      const ring = mine.filter((i) => Math.abs(dT[f][i] - d) < 0.3);
      line.push(ring.length ? centroid(pos, ring) : line[line.length - 1]);
    }
    const arc = [0];
    for (let i = 1; i < line.length; i++) arc.push(arc[i - 1] + len(sub(line[i], line[i - 1])));
    const n0 = line.length - 1, back = Math.max(0, n0 - 6), dir = norm(sub(line[n0], line[back]));
    const pointAt = (a) => { for (let i = 1; i < line.length; i++) if (arc[i] >= a) return mix(line[i - 1], line[i], (a - arc[i - 1]) / (arc[i] - arc[i - 1] || 1)); return add(line[n0], mul(dir, a - arc[n0])); };
    const total = FL[f], [s1, s2] = SHARE[f];
    // The knuckle: up the hand from the middle joint (the finger's own line bends into the palm there).
    const pip = pointAt(total * (1 - s1));
    let base = f === 0 ? pointAt(total) : add(pip, mul(up, total * s1));
    // The knuckle in the middle of the hand's thickness (across the palm, about the z axis here).
    const col = hand.filter((i) => Math.hypot(pos[i * 3] - base[0], pos[i * 3 + 1] - base[1]) < 0.9).map((i) => pos[i * 3 + 2]);
    if (col.length > 4) base = [base[0], base[1], (Math.max(...col) + Math.min(...col)) / 2];
    const pts = [base, pointAt(total * (1 - s1)), pointAt(total * (1 - s1 - s2)), line[0]];
    for (let j = 1; j <= 3; j++) { J[`finger${f + 1}-${j}.${s}.h`] = pts[j - 1]; J[`finger${f + 1}-${j}.${s}.t`] = pts[j]; }
  }
}

const segDist = (p, a, b) => { const ab = sub(b, a), t = clamp01(dot(sub(p, a), ab) / (dot(ab, ab) || 1)); return { d: len(sub(p, add(a, mul(ab, t)))), t }; };

// 3. Weights: each vertex to the bone of its part (soft between the pelvis and the rib cage), then
// blended over the skin: a little everywhere, more round the shoulders, hips and neck. The hands'
// edges are shorter (more detail), so the same blending stays tighter on the fingers.
function weights(pos, nb, nv, parts, J) {
  const NB = BONES.length, B = Object.fromEntries(BONES.map((b, i) => [b, i])), W = new Float32Array(nv * NB);
  const hipY = (J['upperleg01.R.h'][1] + J['upperleg01.L.h'][1]) / 2, shY = (J['upperarm01.R.h'][1] + J['upperarm01.L.h'][1]) / 2;
  const ySplit = hipY + 0.45 * (shY - hipY);
  const P = (i) => at(pos, i);
  for (let i = 0; i < nv; i++) {
    const p = P(i), y = p[1], s = p[2] >= 0 ? 'R' : 'L', k = s === 'R' ? 1 : -1, b = (n) => B[`${n}.${s}`];
    const S = J[`upperarm01.${s}.h`], E = J[`lowerarm01.${s}.h`], Wr = J[`wrist.${s}.h`];
    const H = J[`upperleg01.${s}.h`], K = J[`lowerleg01.${s}.h`], A = J[`foot.${s}.h`];
    let one = -1;
    if (parts.arm[s].has(i)) {
      const nE = norm(add(norm(sub(E, S)), norm(sub(Wr, E))));
      const mcp = centroid2([2, 3, 4, 5].map((f) => J[`finger${f}-1.${s}.h`]));
      const nW = norm(add(norm(sub(Wr, E)), norm(sub(mcp, Wr))));
      if (dot(sub(p, E), nE) < 0) one = b('upperarm');
      else if (dot(sub(p, Wr), nW) < 0) one = b('forearm1');
      else {
        // Hand: the nearest finger bone, or the palm (wrist to each knuckle).
        let best = { d: Infinity, bone: b('hand') };
        for (let f = 1; f <= 5; f++) {
          if (f > 1) { const q = segDist(p, Wr, J[`finger${f}-1.${s}.h`]); if (q.d < best.d) best = { d: q.d, bone: b('hand') }; }
          for (let j = 1; j <= 3; j++) { const q = segDist(p, J[`finger${f}-${j}.${s}.h`], J[`finger${f}-${j}.${s}.t`]); if (q.d < best.d) best = { d: q.d, bone: b(`f${f}-${j}`) }; }
        }
        one = best.bone;
      }
    } else if (parts.leg[s].has(i) || (y < H[1] - 3 + 0.8 * Math.max(0, k * p[2] - Math.abs(H[2])) && y < H[1] + 6)) {
      const nK = norm(add(norm(sub(K, H)), norm(sub(A, K))));
      if (dot(sub(p, K), nK) < 0) one = b('thigh');
      else if (dot(sub(p, A), norm(sub(A, K))) < 0) one = b('shin');
      else one = b('foot');
    } else if (y > parts.yArm - 1 && y < S[1] + 9 && k * p[2] > k * S[2] - (y < S[1] - 4 ? 2 : 5) && dot(sub(p, S), norm([0, -0.35, k])) > -2) {
      // The arm above the armpit and the deltoid's cap; the chest and back round the armpit stay
      // with the rib cage.
      one = b('upperarm');
    } else if (y > 157 - 0.2 * p[0]) one = B.head;
    else if (y > 147 + 0.4 * Math.abs(p[2])) one = B.neck;
    if (one >= 0) W[i * NB + one] = 1;
    else { const c = smooth(ySplit - 9, ySplit + 9, y); W[i * NB + B.chest] = c; W[i * NB + B.torso] = 1 - c; }
  }
  // Blend: Jacobi steps, everywhere, then only near the shoulders, hips and neck.
  const step = (near) => {
    const nw = W.slice();
    for (let i = 0; i < nv; i++) {
      if (near && !near(i)) continue;
      const L = nb[i];
      for (let c = 0; c < NB; c++) { let t = 0; for (const j of L) t += W[j * NB + c]; nw[i * NB + c] = 0.5 * W[i * NB + c] + 0.5 * t / L.length; }
    }
    W.set(nw);
  };
  for (let it = 0; it < 8; it++) step();
  // The arm below the armpit stays out of the shoulder's blending (but for a band at the armpit),
  // or the chest's weight seeps round the armpit into the upper arm and the arm shears in poses.
  const armLow = (i) => (parts.arm.R.has(i) || parts.arm.L.has(i)) && pos[i * 3 + 1] < parts.yArm - 3;
  const near = (pts, r) => (i) => !armLow(i) && pts.some((q) => len(sub(P(i), q)) < r);
  const sh = near([J['upperarm01.R.h'], J['upperarm01.L.h']], 18), hp = near([J['upperleg01.R.h'], J['upperleg01.L.h']], 17), nk = near([J['neck01.h']], 12);
  for (let it = 0; it < 36; it++) step(sh);
  for (let it = 0; it < 24; it++) step(hp);
  for (let it = 0; it < 10; it++) step(nk);
  for (let i = 0; i < nv; i++) {
    if (!armLow(i)) continue;
    let keep = 0;
    for (let c = 0; c < NB; c++) { if (!/^(upperarm|forearm|hand|f\d)/.test(BONES[c])) W[i * NB + c] = 0; else keep += W[i * NB + c]; }
    if (keep > 0) for (let c = 0; c < NB; c++) W[i * NB + c] /= keep;
  }
  // The forearm turns along its length: its weight split between the elbow half and the wrist half.
  for (let i = 0; i < nv; i++) for (const s of ['R', 'L']) {
    const f1 = B['forearm1.' + s], f2 = B['forearm2.' + s], tot = W[i * NB + f1] + W[i * NB + f2];
    if (!tot) continue;
    const t = segDist(P(i), J[`lowerarm01.${s}.h`], J[`wrist.${s}.h`]).t, w2 = smooth(0.2, 0.9, t);
    W[i * NB + f1] = tot * (1 - w2); W[i * NB + f2] = tot * w2;
  }
  // Four per vertex, as bytes adding to 255.
  const bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    const top = [];
    for (let c = 0; c < NB; c++) if (W[i * NB + c] > 0.004) top.push([c, W[i * NB + c]]);
    top.sort((x, y) => y[1] - x[1]);
    const t4 = top.slice(0, 4), sum = t4.reduce((a, [, w]) => a + w, 0);
    let left = 255;
    t4.forEach(([c, w], j) => { const q = j === t4.length - 1 ? left : Math.round((w / sum) * 255); bi[i * 4 + j] = c; bw[i * 4 + j] = q; left -= q; });
  }
  return { bi, bw };
}
const centroid2 = (pts) => mul(pts.reduce((a, b) => add(a, b), [0, 0, 0]), 1 / pts.length);

// 4. Limbs to the app's lengths and sizes. Each vertex moves by its bones' moves, weighted: a bone
// stretched along its length carries everything below it with it, and slimming draws the skin in
// toward the bone's line.
export function reshape(pos, nrm, nv, bi, bw, J, SLIM = SLIM0) {
  const B = Object.fromEntries(BONES.map((b, i) => [b, i])), moves = new Map();
  const chainJ = { R: [], L: [] };
  for (const s of ['R', 'L']) {
    const H = J[`upperleg01.${s}.h`], K = J[`lowerleg01.${s}.h`], A = J[`foot.${s}.h`];
    const S = J[`upperarm01.${s}.h`], E = J[`lowerarm01.${s}.h`], Wr = J[`wrist.${s}.h`];
    const aT = norm(sub(K, H)), dT = LEN.thigh - len(sub(K, H)), aS = norm(sub(A, K)), dS = LEN.shin - len(sub(A, K));
    const aU = norm(sub(E, S)), dU = LEN.upper - len(sub(E, S)), aF = norm(sub(Wr, E)), dF = LEN.fore - len(sub(Wr, E));
    const thighM = mul(aT, dT), shinM = add(thighM, mul(aS, dS)), upM = mul(aU, dU), foreM = add(upM, mul(aF, dF));
    // Per bone: (p) => offset, and the line it slims toward.
    moves.set(B['thigh.' + s], { off: (p) => mul(thighM, segDist(p, H, K).t), line: [H, K], slim: SLIM.thigh });
    moves.set(B['shin.' + s], { off: (p) => add(thighM, mul(mul(aS, dS), segDist(p, K, A).t)), line: [K, A], slim: SLIM.shin });
    moves.set(B['foot.' + s], { off: () => shinM });
    moves.set(B['upperarm.' + s], { off: (p) => mul(upM, segDist(p, S, E).t), line: [S, E], slim: SLIM.upperarm });
    moves.set(B['forearm1.' + s], { off: (p) => add(upM, mul(mul(aF, dF), segDist(p, E, Wr).t)), line: [E, Wr], slim: SLIM.forearm1 });
    moves.set(B['forearm2.' + s], { off: (p) => add(upM, mul(mul(aF, dF), segDist(p, E, Wr).t)), line: [E, Wr], slim: SLIM.forearm2 });
    for (const b of BONES) if (b.endsWith('.' + s) && (b.startsWith('hand') || b.startsWith('f'))) if (!moves.has(B[b])) moves.set(B[b], { off: () => foreM });
    chainJ[s] = { thighM, shinM, upM, foreM };
  }
  const out = new Float32Array(pos.length);
  for (let i = 0; i < nv; i++) {
    const p = at(pos, i);
    let q = [0, 0, 0];
    for (let j = 0; j < 4; j++) {
      const w = bw[i * 4 + j] / 255;
      if (!w) continue;
      const m = moves.get(bi[i * 4 + j]);
      let r = p;
      if (m?.line && m.slim !== 1) { const { t } = segDist(p, m.line[0], m.line[1]), c = add(m.line[0], mul(sub(m.line[1], m.line[0]), t)); r = add(c, mul(sub(p, c), m.slim)); }
      if (m) r = add(r, m.off(p));
      q = add(q, mul(r, w));
    }
    out.set(q, i * 3);
  }
  // Joints follow.
  for (const s of ['R', 'L']) {
    const c = chainJ[s];
    J[`lowerleg01.${s}.h`] = add(J[`lowerleg01.${s}.h`], c.thighM);
    for (const n of [`foot.${s}.h`, `heel.${s}`, `toe.${s}`]) J[n] = add(J[n], c.shinM);
    J[`lowerarm01.${s}.h`] = add(J[`lowerarm01.${s}.h`], c.upM);
    for (const n of Object.keys(J)) if (n.startsWith('wrist.' + s) || (n.startsWith('finger') && n.includes('.' + s + '.'))) J[n] = add(J[n], c.foreM);
  }
  // Floor the soles again.
  let lo = Infinity;
  for (let i = 0; i < nv; i++) lo = Math.min(lo, out[i * 3 + 1]);
  for (let i = 0; i < nv; i++) out[i * 3 + 1] -= lo;
  for (const n of Object.keys(J)) J[n] = [J[n][0], J[n][1] - lo, J[n][2]];
  void nrm;
  return out;
}

// The fingers straightened (the sculpt's hands rest half closed; the app's grips bend from a flat
// hand). Each finger joint's bend toward the palm is turned back, the skin following its bones by
// weight as in posing, and the joints with it. The thumb keeps its shape.
function straightenFingers(pos, nrm, nv, bi, bw, J) {
  const B = Object.fromEntries(BONES.map((b, i) => [b, i]));
  const rot = (axis, deg, c) => { // 3x4, about a unit axis through c
    const [x, y, z] = axis, a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), t = 1 - co;
    const R = [t * x * x + co, t * x * y - si * z, t * x * z + si * y, t * x * y + si * z, t * y * y + co, t * y * z - si * x, t * x * z - si * y, t * y * z + si * x, t * z * z + co];
    return (p) => { const d = sub(p, c); return add(c, [R[0] * d[0] + R[1] * d[1] + R[2] * d[2], R[3] * d[0] + R[4] * d[1] + R[5] * d[2], R[6] * d[0] + R[7] * d[1] + R[8] * d[2]]); };
  };
  const T = new Map(), moved = {};
  for (const s of ['R', 'L']) {
    const wr = J[`wrist.${s}.h`], mcp = (f) => J[`finger${f}-1.${s}.h`];
    const down = norm(sub(centroid2([2, 3, 4, 5].map(mcp)), wr));
    let across = sub(mcp(2), mcp(5)); across = norm(sub(across, mul(down, dot(across, down))));
    // Palm side: where the middle fingertip lies off the hand's line.
    const tip3 = J[`finger3-3.${s}.t`], off = sub(tip3, add(mcp(3), mul(down, dot(sub(tip3, mcp(3)), down))));
    const palm = norm(sub(off, mul(across, dot(off, across))));
    // Turning by +deg about ax brings the line toward the palm.
    const ax = dot(cross(across, down), palm) > 0 ? across : mul(across, -1);
    for (let f = 2; f <= 5; f++) {
      const pts = [1, 2, 3].map((j) => J[`finger${f}-${j}.${s}.h`]).concat([J[`finger${f}-3.${s}.t`]]);
      let into = down, chain = (p) => p;
      const fs2 = [];
      for (let j = 0; j < 3; j++) {
        const piv = chain(pts[j]), out = sub(chain(pts[j + 1]), piv);
        const o = norm(sub(out, mul(ax, dot(out, ax))));
        const ang = (Math.atan2(dot(cross(into, o), ax), dot(into, o)) * 180) / Math.PI;
        const r = rot(ax, -ang, piv), prev = chain;
        chain = (p) => r(prev(p));
        fs2.push(chain);
        into = down;
      }
      for (let j = 0; j < 3; j++) T.set(B[`f${f}-${j + 1}.${s}`], fs2[j]);
      moved[`${s}${f}`] = fs2;
    }
  }
  const out = Float32Array.from(pos);
  for (let i = 0; i < nv; i++) {
    let any = false, q = [0, 0, 0], m = [0, 0, 0];
    const p = at(pos, i), pn = add(p, at(nrm, i));
    for (let j = 0; j < 4; j++) { const w = bw[i * 4 + j] / 255; if (!w) continue; const t = T.get(bi[i * 4 + j]); if (t) any = true; q = add(q, mul(t ? t(p) : p, w)); m = add(m, mul(t ? t(pn) : pn, w)); }
    if (any) { out.set(q, i * 3); nrm.set(norm(sub(m, q)), i * 3); }
  }
  for (const s of ['R', 'L']) for (let f = 2; f <= 5; f++) {
    const fs2 = moved[`${s}${f}`];
    J[`finger${f}-2.${s}.h`] = fs2[0](J[`finger${f}-2.${s}.h`]);
    J[`finger${f}-3.${s}.h`] = fs2[1](J[`finger${f}-3.${s}.h`]);
    J[`finger${f}-3.${s}.t`] = fs2[2](J[`finger${f}-3.${s}.t`]);
    J[`finger${f}-1.${s}.t`] = J[`finger${f}-2.${s}.h`]; J[`finger${f}-2.${s}.t`] = J[`finger${f}-3.${s}.h`];
  }
  return out;
}

// Shorts: between the waistband's top edge and the hems, as planes fitted to those edges (the
// upward face of the band, the downward face of each hem).
function shortsField(pos, nrm, nv, parts) {
  const arm = (i) => parts.arm.R.has(i) || parts.arm.L.has(i);
  const fit = (ids) => { // y = a + b x + c z, least squares
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
    for (const i of ids) { const r = [1, pos[i * 3], pos[i * 3 + 2]], y = pos[i * 3 + 1]; for (let a = 0; a < 3; a++) { v[a] += r[a] * y; for (let b = 0; b < 3; b++) M[a][b] += r[a] * r[b]; } }
    for (let a = 0; a < 3; a++) M[a][a] += 1e-3;
    // Solve by Cramer's rule.
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(M), c = [0, 1, 2].map((k) => det(M.map((row, r) => row.map((x, cc) => (cc === k ? v[r] : x)))) / D);
    return (p) => c[0] + c[1] * p[0] + c[2] * p[2];
  };
  const ids = [...Array(nv).keys()].filter((i) => !arm(i));
  const waist = fit(ids.filter((i) => nrm[i * 3 + 1] > 0.6 && pos[i * 3 + 1] > 103.5 && pos[i * 3 + 1] < 107.5 && Math.abs(pos[i * 3 + 2]) < 22));
  const hem = {};
  for (const k of [1, -1]) hem[k] = fit(ids.filter((i) => nrm[i * 3 + 1] < -0.7 && pos[i * 3 + 1] > 66 && pos[i * 3 + 1] < 73 && pos[i * 3 + 2] * k > 0));
  const f = new Float32Array(nv).fill(-1);
  for (const i of ids) { const p = at(pos, i), k = p[2] >= 0 ? 1 : -1; f[i] = Math.max(-1, Math.min(1, Math.min(waist(p) + 1 - p[1], p[1] - hem[k](p)) / 0.6)); } // waist + 1: the band's lip in too
  return f;
}

export async function buildMale({ target = 36000 } = {}) {
  const { P, I } = await loadMannequin();
  const { pos, tris, nrm, nv } = await decimate(P, I, target);
  const nb = adjacency(nv, tris);
  const parts = findParts(pos, nb, nv);
  const { J } = findJoints(pos, nrm, nb, nv, parts, { P, I });
  const shorts = shortsField(pos, nrm, nv, parts);
  const { bi, bw } = weights(pos, nb, nv, parts, J);
  const flat = straightenFingers(pos, nrm, nv, bi, bw, J);
  const Jflat = JSON.parse(JSON.stringify(J)); // before reshape moves them
  const rest = reshape(flat, nrm, nv, bi, bw, J);
  return { pos: rest, pos0: pos, flat, Jflat, tris, nrm, nv, nb, parts, J, bi, bw, shorts };
}
