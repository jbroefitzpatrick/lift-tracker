// Writes the sculpted mannequin (base.usdz, cut to 36k triangles, fingers straightened) as an OBJ for
// Mixamo's auto-rigger: node --max-old-space-size=6000 tools/body/sculpt-obj.mjs
// Out: tools/body/src/mannequin-36k.obj, in Mixamo's axes (Y up, facing +Z, cm, the figure's right
// on -X) and its own proportions (before the limbs are set to the app's lengths).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMale } from './mannequin.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src', 'mannequin-36k.obj');
const m = await buildMale();
const P = m.flat, N = m.nrm, lines = ['# Sculpted mannequin, 36k triangles, for Mixamo auto-rigging'];
// App frame (x forward, y up, z right) to Mixamo's (x left, y up, z forward).
for (let i = 0; i < m.nv; i++) lines.push(`v ${(-P[i * 3 + 2]).toFixed(4)} ${P[i * 3 + 1].toFixed(4)} ${P[i * 3].toFixed(4)}`);
for (let i = 0; i < m.nv; i++) lines.push(`vn ${(-N[i * 3 + 2]).toFixed(4)} ${N[i * 3 + 1].toFixed(4)} ${N[i * 3].toFixed(4)}`);
// The axis swap mirrors nothing (x' = -z, z' = x is a turn), so the winding stays.
for (let t = 0; t < m.tris.length; t += 3) { const [a, b, c] = [m.tris[t] + 1, m.tris[t + 1] + 1, m.tris[t + 2] + 1]; lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`); }
fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`${OUT}: ${m.nv} vertices, ${m.tris.length / 3} triangles`);
