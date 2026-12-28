// Reference joint angles from the TalkToFit 3D Exercises motion clips (MIT, recorded-style motion for
// about 700 exercises), for the app exercises matched to a clip in clip-map.json.
// Writes tools/figures/pose-ref.json, which pose-check.mjs compares our SVG figures against.
//   node tools/figures/pose-ref.mjs        (downloads about 60 MB of clips once, into out/clips)
// Only needs rerunning when clip-map.json changes. The output is committed, so passes don't download.
//
// Clip format (TalkToFit web/src/player/asset.ts and skin.ts): "TTF1", the payload offset, a JSON
// header, then sections. Section <form> (here "good") holds, per key and per joint, a 3x4 matrix that
// takes a rest-pose point to its posed place. Keys run from the start of the rep to its far end.
// Units are metres, y up. The rig's skin weights give the joint centres: the middle of the vertices
// shared by two bones (thigh and shin for the knee).
import fs from 'fs';
import { fileURLToPath } from 'url';

const here = fileURLToPath(new URL('./', import.meta.url));
const DATA = 'https://cdn.jsdelivr.net/gh/cihataykas/talktofit-3d-exercises@bb23e63eb1ffb52d192842584e12abadb783ffe4/data';
const cache = here + 'out/clips/';
fs.mkdirSync(cache, { recursive: true });
const map = JSON.parse(fs.readFileSync(here + 'clip-map.json', 'utf8'));

async function get(rel) {
  const file = cache + rel.replace(/\//g, '_');
  if (!fs.existsSync(file)) {
    const r = await fetch(`${DATA}/${rel}`);
    if (!r.ok) throw new Error(`${r.status} for ${rel}`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const b = fs.readFileSync(file);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
const floats = (bytes, start, span) => new Float32Array(bytes, start + span[0], span[1] / 4);

// Vector helpers
const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const mul = (a, s) => a.map((x) => x * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(...a);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const deg = (r) => (r * 180) / Math.PI;
const ang = (a, b, c) => { const u = norm(sub(a, b)), v = norm(sub(c, b)); return deg(Math.acos(Math.max(-1, Math.min(1, dot(u, v))))); };

// Rest pose of a joint (skin.ts makeJoint): a rotation as three columns, and an origin.
function restOf(name, rig) {
  const female = rig.endsWith('-female'), open = rig.includes('-palm-'), h = female ? 1.71 : 1.82;
  const s = name.endsWith('L') ? -1 : 1, at = (x, y, z) => [s * x * h, y * h, z * h];
  if (!name.startsWith('grip')) return { cols: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], origin: [0, 0, 0] };
  const along = norm([s * (open ? 0.38 : female ? 0.43 : 0.35), -1, open ? 0.12 : 0.1]);
  const side = norm(cross(along, [0, 0, open ? -1 : 1])), third = cross(side, along);
  const cols = [side, along, third], rot = (v) => add(add(mul(cols[0], v[0]), mul(cols[1], v[1])), mul(cols[2], v[2]));
  return { cols, origin: add(female ? at(0.184, 0.541, 0) : at(0.212, 0.52, -0.004), rot([0, 0.09, open ? 0 : 0.015])) };
}

// Joint centres in the rest pose, from the rig's skin weights.
const rigs = new Map();
async function rigCentres(rig) {
  if (rigs.has(rig)) return rigs.get(rig);
  const header = JSON.parse(Buffer.from(await get(`rigs/${rig}.json`)).toString());
  const bytes = await get(`rigs/${rig}.bin`), L = header.layout;
  const spans = new Uint8Array(bytes, L.spans[0], L.spans[1]), bones = new Uint8Array(bytes, L.bones[0], L.bones[1]);
  const bind = new Float32Array(bytes, L.bind[0], L.bind[1] / 4), names = header.joints;
  const rest = names.map((n) => restOf(n, rig));
  const sums = new Map(), add3 = (key, p) => { const s = sums.get(key) || [0, 0, 0, 0]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; sums.set(key, s); };
  for (let i = 0, c = 0; i < spans.length; i++) {
    let p = [0, 0, 0]; const ws = {};
    for (let j = 0; j < spans[i]; j++, c++) {
      const R = rest[bones[c]], b = [bind[4 * c], bind[4 * c + 1], bind[4 * c + 2]], w = bind[4 * c + 3];
      p = add(p, add(add(add(mul(R.cols[0], b[0]), mul(R.cols[1], b[1])), mul(R.cols[2], b[2])), mul(R.origin, w)));
      ws[names[bones[c]]] = (ws[names[bones[c]]] || 0) + w;
    }
    const top = Object.entries(ws).sort((a, b) => b[1] - a[1]);
    if (top.length >= 2 && top[1][1] >= 0.3) add3([top[0][0], top[1][0]].sort().join('+'), p);
    if (top[0][1] > 0.95) add3(top[0][0], p);
  }
  const mid = (k) => { const s = sums.get(k); return s ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : null; };
  const pair = (a, b) => mid([a, b].sort().join('+'));
  const C = { head: ['head', mid('head')], neck: ['chest', pair('chest', 'head')] };
  for (const s of ['L', 'R']) {
    C['hip' + s] = ['thigh' + s, pair('pelvis', 'thigh' + s)];
    C['knee' + s] = ['shin' + s, pair('thigh' + s, 'shin' + s)];
    C['ankle' + s] = ['foot' + s, pair('shin' + s, 'foot' + s)];
    C['toe' + s] = ['foot' + s, mid('foot' + s)];
    C['sh' + s] = ['upper' + s, pair('chest', 'upper' + s)];
    C['elbow' + s] = ['fore0' + s, pair('upper' + s, 'fore0' + s)];
    C['wrist' + s] = ['fore2' + s, pair('fore2' + s, 'grip' + s)];
  }
  for (const [k, v] of Object.entries(C)) if (!v[1]) throw new Error(`${rig}: no centre for ${k}`);
  const out = { names, C };
  rigs.set(rig, out);
  return out;
}

// Joint places at one key of a path.
function poseAt(samples, n, key, names, C) {
  const P = {};
  for (const [k, [bone, p]] of Object.entries(C)) {
    const a = 12 * (n * key + names.indexOf(bone)), m = samples;
    P[k] = [0, 1, 2].map((r) => m[a + 4 * r] * p[0] + m[a + 4 * r + 1] * p[1] + m[a + 4 * r + 2] * p[2] + m[a + 4 * r + 3]);
  }
  return P;
}

// The measures pose-check.mjs compares, in degrees and cm. Flexion angles: 0 is straight.
export function measures(P) {
  const hipC = mul(add(P.hipL, P.hipR), 0.5), shC = mul(add(P.shL, P.shR), 0.5);
  const r = {};
  for (const s of ['L', 'R']) {
    r['knee' + s] = 180 - ang(P['hip' + s], P['knee' + s], P['ankle' + s]);
    r['hip' + s] = 180 - ang(shC, P['hip' + s], P['knee' + s]);
    r['elbow' + s] = 180 - ang(P['sh' + s], P['elbow' + s], P['wrist' + s]);
    r['shoulder' + s] = ang(hipC, P['sh' + s], P['elbow' + s]);
  }
  r.lean = deg(Math.acos(Math.max(-1, Math.min(1, norm(sub(shC, hipC))[1]))));
  return r;
}
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));

export const PHASES = [0, 0.25, 0.5, 0.75, 1];
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = {}, byClip = new Map();
  const ids = Object.keys(map);
  let done = 0;
  for (const id of ids) {
    const clip = map[id];
    try {
      if (!byClip.has(clip)) {
        const bytes = await get(`clips/${clip}-male.bin`), view = new DataView(bytes), start = view.getUint32(4, true);
        const h = JSON.parse(Buffer.from(bytes, 8, start - 8).toString());
        const { names, C } = await rigCentres(h.rig);
        const samples = floats(bytes, start, h.layout[h.paths.good]), n = names.length, keys = samples.length / (12 * n);
        const phases = PHASES.map((t) => round(measures(poseAt(samples, n, Math.round(t * (keys - 1)), names, C))));
        // The bar's height over the rep, when the clip has one bar.
        const barKey = h.paths.good + 'Bar', bar = h.layout[barKey] ? floats(bytes, start, h.layout[barKey]) : null;
        const ref = { clip, phases };
        if (bar) ref.barY = PHASES.map((t) => Math.round(bar[3 * Math.round(t * (keys - 1)) + 1] * 100));
        byClip.set(clip, ref);
      }
      out[id] = byClip.get(clip);
    } catch (err) { console.error(id, clip, err.message); }
    if (++done % 25 === 0) console.log(done, 'of', ids.length);
  }
  const lines = Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
  fs.writeFileSync(here + 'pose-ref.json', `{\n${lines.join(',\n')}\n}\n`);
  console.log('pose-ref.json:', Object.keys(out).length, 'exercises');
}
