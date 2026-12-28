// Wrong overlaps: a part drawn over another part that is in front of it, or under one it is in front of
// (the neck over the head, the far arm over the chest, the near leg behind the trunk). Each body part's
// bone is sampled and a line of sight from each point to the camera is tested against the trunk's
// surface and the other parts (round tubes on their bones). A part the line of sight passes through
// hides the point, so the part with the point must be drawn first; a part behind the point must be
// drawn after it. Pairs that join (thigh and shin, arm and forearm, head and neck) are skipped.
// node overlap.mjs [ids|keys|all] [build] [yawStep]   (yawStep: turn the camera all round in steps)
const root = new URL('../../js/', import.meta.url).href;
const F = await import(root + 'figure.js');
const { getLift, hasLift, LIFT_IDS } = await import(root + 'figure-lifts.js');
const { getSide, hasSide, SIDE_FOR } = await import(root + 'figure-side.js');
const { getMove, MOVE_FOR } = await import(root + 'figure-moves.js');
const arg = process.argv[2] || 'keys', build = process.argv[3] || 'male', step = +(process.argv[4] || 0);
const ids = arg === 'keys' ? LIFT_IDS : arg === 'all' ? [...new Set([...LIFT_IDS, ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR)])] : arg.split(',');
const get = (id) => (hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id));
const { add, mul, sub, dot } = F;
const segDist = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(1e-9, dot(ab, ab)))); const q = add(a, mul(ab, t)), d = sub(p, q); return Math.sqrt(dot(d, d)); };
const tube = (g) => (p) => { const b = g.bone; if (b.length === 1) { const d = sub(p, b[0]); return Math.sqrt(dot(d, d)) < g.r * 0.9; } for (let i = 0; i + 1 < b.length; i++) if (segDist(p, b[i], b[i + 1]) < g.r * 0.9) return true; return false; };
const side = (t) => t.replace(/-?1$/, '');
const joined = (a, b) => {
  const k = (t) => (t.endsWith('-1') ? -1 : t.endsWith('1') ? 1 : 0), A = side(a), B = side(b);
  const pair = (x, y) => (A === x && B === y) || (A === y && B === x);
  if (pair('head', 'neck') || pair('neck', 'trunk')) return true;
  return k(a) === k(b) && k(a) !== 0 && (pair('foot', 'shin') || pair('shin', 'thigh') || pair('arm', 'fore'));
};
let total = 0;
const rows = [];
for (const id of ids) {
  const L = get(id); if (!L) continue;
  const fr = L.frames(), fit = L.fit(), every = Math.max(1, Math.round(fr.length / 8));
  const views = step ? Array.from({ length: Math.round(360 / step) }, (_, i) => ['y' + i * step, i * step, 12]) : L.views;
  for (const [vn, yaw, pitch] of views) {
    const pr = F.camera({ yaw, pitch, w: 400, h: 300, center: fit.center, k: (0.46 * 300) / fit.R });
    const bad = new Map();
    for (let fi = 0; fi < fr.length; fi += every) {
      const probe = {};
      F.drawPose(fr[fi], pr, { prime: [], second: [], build, probe });
      const G = probe.groups, view = probe.view, idx = new Map(G.map((g, i) => [g.tag, i]));
      if (idx.has('neck') && idx.has('head') && idx.get('neck') > idx.get('head')) bad.set('neck drawn over head', (bad.get('neck drawn over head') || 0) + 1);
      const vol = G.map((g) => (g.tag === 'trunk' ? probe.inTrunk : g.bone && g.r ? tube(g) : null));
      for (let a = 0; a < G.length; a++) {
        const A = G[a];
        if (!A.bone || A.tag === 'neck' || A.tag === 'trunk') continue;
        for (let b = 0; b < G.length; b++) {
          if (a === b || !vol[b] || joined(A.tag, G[b].tag)) continue;
          const inB = vol[b];
          let hid = 0, front = 0;
          for (const p of A.bone) {
            if (inB(p)) continue;
            let h = false, f = false;
            for (let s = 1.5; s < 90 && !h; s += 1.5) h = inB(add(p, mul(view, s)));
            if (!h) for (let s = 1.5; s < 90 && !f; s += 1.5) f = inB(add(p, mul(view, -s)));
            if (h) hid++; else if (f) front++;
          }
          const need = Math.min(2, A.bone.length);
          let msg = null;
          // A thigh whose glute faces the camera from behind sits over the trunk on purpose (figure.js).
          if (A.overTrunk && G[b].tag === 'trunk') continue;
          if (hid >= need && hid > front && idx.get(A.tag) > idx.get(G[b].tag)) msg = `${A.tag} drawn over ${G[b].tag} (it is behind it)`;
          if (front >= need && front > hid && idx.get(A.tag) < idx.get(G[b].tag)) msg = `${A.tag} drawn under ${G[b].tag} (it is in front)`;
          if (msg) bad.set(msg, (bad.get(msg) || 0) + 1);
        }
      }
    }
    for (const [msg, n] of bad) { rows.push(`${id.padEnd(28)} ${String(vn).padEnd(9)} ${msg}, ${n} of ${Math.ceil(fr.length / every)} frames`); total++; }
  }
}
for (const r of rows) console.log(r);
console.log(total + ' wrong overlaps');
