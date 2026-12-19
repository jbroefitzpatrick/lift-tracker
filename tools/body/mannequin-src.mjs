// Reads the male mannequin (tools/body/src/base.usdz, a static 1M-triangle mesh exported from
// Blender) into the app's frame: cm, x forward, y up, z to the lifter's right, soles on y = 0,
// 178 cm tall, centred between the hips' x and z. The parse is slow, so the result is cached in
// tools/body/src/mannequin-hi.bin. Needs three.js (for its USDC parser) and meshoptimizer, which
// deps() installs in a temp folder the way three.sh does.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HEIGHT } from './load.mjs';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src');
const USDZ = path.join(SRC, 'base.usdz'), CACHE = path.join(SRC, 'mannequin-hi.bin');

export async function deps() {
  const T = path.join(os.tmpdir(), 'three-build');
  if (!fs.existsSync(path.join(T, 'node_modules/meshoptimizer')) || !fs.existsSync(path.join(T, 'node_modules/three'))) {
    fs.mkdirSync(T, { recursive: true });
    execSync('npm i --silent --no-save three@0.187.0 meshoptimizer esbuild', { cwd: T, stdio: 'inherit' });
  }
  const url = (p) => 'file:///' + path.join(T, 'node_modules', p).replace(/\\/g, '/');
  return { url };
}

// The first stored file in a zip (a usdz stores its layer uncompressed).
function unzipFirst(buf, ext) {
  let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const method = buf.readUInt16LE(o + 8), size = buf.readUInt32LE(o + 18), nl = buf.readUInt16LE(o + 26), xl = buf.readUInt16LE(o + 28);
    const name = buf.toString('utf8', o + 30, o + 30 + nl), at = o + 30 + nl + xl;
    if (name.endsWith(ext)) { if (method) throw new Error('compressed usdz entry'); return buf.subarray(at, at + size); }
    o = at + size;
  }
  throw new Error('no ' + ext + ' in usdz');
}

export async function loadMannequin() {
  if (fs.existsSync(CACHE) && fs.statSync(CACHE).mtimeMs > fs.statSync(USDZ).mtimeMs) {
    const B = fs.readFileSync(CACHE), nv = B.readUInt32LE(0), nt = B.readUInt32LE(4);
    const P = new Float32Array(B.buffer.slice(B.byteOffset + 8, B.byteOffset + 8 + nv * 12));
    const I = new Uint32Array(B.buffer.slice(B.byteOffset + 8 + nv * 12, B.byteOffset + 8 + nv * 12 + nt * 12));
    return { P, I };
  }
  const { url } = await deps();
  const { USDCParser } = await import(url('three/examples/jsm/loaders/usd/USDCParser.js'));
  const usdc = unzipFirst(fs.readFileSync(USDZ), '.usdc');
  const { specsByPath: S } = new USDCParser().parseData(usdc.buffer.slice(usdc.byteOffset, usdc.byteOffset + usdc.byteLength));
  const mesh = Object.keys(S).find((k) => k.endsWith('.points')).slice(0, -7);
  const src = S[mesh + '.points'].fields.default, I = Uint32Array.from(S[mesh + '.faceVertexIndices'].fields.default);
  if (S[mesh + '.faceVertexCounts'].fields.default.some((c) => c !== 3)) throw new Error('mannequin: triangles only');
  // Blender: z up, the figure faces -y with its right at -x.
  const n = src.length / 3, P = new Float32Array(n * 3);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, src[i * 3 + 2]); hi = Math.max(hi, src[i * 3 + 2]); }
  const k = HEIGHT / (hi - lo);
  for (let i = 0; i < n; i++) { P[i * 3] = -src[i * 3 + 1] * k; P[i * 3 + 1] = (src[i * 3 + 2] - lo) * k; P[i * 3 + 2] = -src[i * 3] * k; }
  // Centre x and z on the body between 85 and 100 cm (the hips).
  let cx = 0, cz = 0, m = 0;
  for (let i = 0; i < n; i++) if (P[i * 3 + 1] > 85 && P[i * 3 + 1] < 100 && Math.abs(P[i * 3 + 2]) < 22) { cx += P[i * 3]; cz += P[i * 3 + 2]; m++; }
  cx /= m; cz /= m;
  for (let i = 0; i < n; i++) { P[i * 3] -= cx; P[i * 3 + 2] -= cz; }
  fs.writeFileSync(CACHE, Buffer.concat([Buffer.from(new Uint32Array([n, I.length / 3]).buffer), Buffer.from(P.buffer), Buffer.from(I.buffer)]));
  return { P, I };
}
