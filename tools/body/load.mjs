// Reads the MakeHuman sources in tools/body/src into the app's frame: cm, x forward, y up, z to the
// lifter's right, soles on y = 0. Shared by build.mjs and the checks.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

// Body shape, as MakeHuman's macro sliders: young adult, a little more muscle and a little leaner
// than its average, like the reference figure. Ethnic mix at MakeHuman's default (a third each).
export const SHAPE = { male: { muscle: 1, weight: 0.5 }, female: { muscle: 0.85, weight: 0.5 } };
export const HEIGHT = 178; // the app's figure (js/figure.js B is built for 178 cm)

export function loadObj() {
  const v = [], faces = [];
  let g = '';
  for (const line of read('base.obj').split('\n')) {
    if (line.startsWith('v ')) { const p = line.split(/\s+/); v.push([+p[1], +p[2], +p[3]]); }
    else if (line.startsWith('g ')) g = line.slice(2).trim();
    else if (line.startsWith('f ') && g === 'body') faces.push(line.trim().split(/\s+/).slice(1).map((s) => parseInt(s, 10) - 1));
  }
  return { v, faces };
}

function target(f) {
  const d = new Map();
  for (const line of read(f).split('\n')) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/);
    if (p.length === 4) d.set(+p[0], [+p[1], +p[2], +p[3]]);
  }
  return d;
}

// Vertices of one build, in MakeHuman units and frame.
export function shaped(base, sex) {
  const { muscle, weight } = SHAPE[sex], v = base.map((p) => p.slice());
  const addT = (f, w) => { if (w) for (const [i, d] of target(f)) { v[i][0] += d[0] * w; v[i][1] += d[1] * w; v[i][2] += d[2] * w; } };
  for (const e of ['african', 'asian', 'caucasian']) addT(`e-${e}-${sex}.target`, 1 / 3);
  // Bilinear weights between the average and the max-muscle, min-weight corners.
  const mu = Math.max(0, (muscle - 0.5) * 2), lw = Math.max(0, (0.5 - weight) * 2);
  addT(`u-${sex}-maxmuscle-averageweight.target`, mu * (1 - lw));
  addT(`u-${sex}-averagemuscle-minweight.target`, (1 - mu) * lw);
  addT(`u-${sex}-maxmuscle-minweight.target`, mu * lw);
  return v;
}

export const skel = () => JSON.parse(read('default.mhskel'));
export const weights = () => JSON.parse(read('default_weights.mhw')).weights;

// MakeHuman faces +z with its left at +x; the app faces +x with its right at +z.
export const toApp = (p) => [p[2], p[1], -p[0]];
