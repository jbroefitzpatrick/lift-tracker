// Writes one build's body file (assets/body-<sex>.bin), read by js/body-pose.js parseBody: a uint32
// length, a JSON head (bones, muscles, joints and the buffers' places), then the buffers, each
// 4-byte aligned.
import fs from 'node:fs';
import path from 'node:path';

export function writeBody(file, { sex, bufs, joints, bones, muscles, extra = {} }) {
  const head = { v: 2, sex, nV: bufs.pos.length / 3, nT: bufs.tris.length / 3, bones, muscles, joints: {}, bufs: [], ...extra };
  const r = (x) => Math.round(x * 100) / 100;
  for (const k in joints) head.joints[k] = joints[k].map(r);
  const list = Object.entries(bufs).filter(([, a]) => a);
  let off = 0;
  for (const [name, a] of list) { head.bufs.push({ name, type: a.constructor.name, off, n: a.length }); off += Math.ceil(a.byteLength / 4) * 4; }
  let hj = Buffer.from(JSON.stringify(head));
  hj = Buffer.concat([hj, Buffer.alloc((4 - ((hj.length + 4) % 4)) % 4, 32)]);
  const out = Buffer.alloc(4 + hj.length + off);
  out.writeUInt32LE(hj.length, 0); hj.copy(out, 4);
  list.forEach(([, a], i) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, 4 + hj.length + head.bufs[i].off));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  return out.length;
}
