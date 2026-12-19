// Turns MakeHuman's realistic body into the mannequin of the reference figure: a smooth head with no
// face, softened skin detail (no nipples, navel or knuckle creases), and arms as long as the app's
// skeleton so posing doesn't stretch them thin.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function neighbours(nV, tris) {
  const nb = Array.from({ length: nV }, () => new Set());
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    nb[a].add(b); nb[a].add(c); nb[b].add(a); nb[b].add(c); nb[c].add(a); nb[c].add(b);
  }
  return nb.map((s) => [...s]);
}

// Taubin smoothing (shrink, then grow back) weighted per vertex by amt (0 to 1).
export function smoothPositions(P, nb, amt, iters, lam = 0.5, mu = -0.53) {
  for (let it = 0; it < iters; it++) for (const f of [lam, mu]) {
    const avg = P.map((p, i) => {
      if (!amt[i] || !nb[i].length) return null;
      const c = [0, 0, 0];
      for (const j of nb[i]) { c[0] += P[j][0]; c[1] += P[j][1]; c[2] += P[j][2]; }
      return c.map((x) => x / nb[i].length);
    });
    for (let i = 0; i < P.length; i++) if (avg[i]) for (let a = 0; a < 3; a++) P[i][a] += f * amt[i] * (avg[i][a] - P[i][a]);
  }
}

// w(i, bone name) is the skin weight. J holds the rest joints ('<mh bone>.h' / '.t'), moved too.
export function sculpt(P, J, w, nb, upperLen, tris) {
  // Arms: lengthen the upper arm to upperLen. Everything below the elbow moves down the arm, the
  // upper arm stretches along its length.
  for (const s of ['R', 'L']) {
    const sh = J[`upperarm01.${s}.h`], el = J[`lowerarm01.${s}.h`], L0 = len(sub(el, sh)), a = sub(el, sh).map((x) => x / L0);
    const d = a.map((x) => x * (upperLen - L0));
    const lower = ['forearm1', 'forearm2', 'hand', ...[1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((j) => `f${f}-${j}`))].map((b) => `${b}.${s}`);
    for (let i = 0; i < P.length; i++) {
      const wl = lower.reduce((t, b) => t + w(i, b), 0), wu = w(i, `upperarm.${s}`);
      if (!wl && !wu) continue;
      const t = Math.max(0, Math.min(1, dot(sub(P[i], sh), a) / L0)), f = wl + wu * t;
      for (let k = 0; k < 3; k++) P[i][k] += d[k] * f;
    }
    for (const key of Object.keys(J)) {
      const m = key.match(/^([a-z0-9-]+)\.(R|L)\.[ht]$/);
      if (!m || m[2] !== s) continue;
      if (/^(lowerarm|wrist|metacarpal|finger)/.test(m[1])) J[key] = J[key].map((x, k) => x + d[k]);
      else if (m[1] === 'upperarm02') { const t = Math.max(0, Math.min(1, dot(sub(J[key], sh), a) / L0)); J[key] = J[key].map((x, k) => x + d[k] * t); }
    }
  }
  // Head: smoothed hard until the face is gone (a mannequin head), blending into the neck.
  const head = P.map((_, i) => sstep(0.35, 0.95, w(i, 'head')));
  // Shape the head as a mannequin's: a skull blended into a jaw, with no eyes, nose, mouth or ears.
  // Fitted to the skull's size, then each head vertex is moved onto that surface (by its head weight,
  // so it blends into the neck), relaxed and moved on again.
  const hv = P.map((p, i) => i).filter((i) => head[i] > 0.95);
  const lo = [0, 1, 2].map((a) => Math.min(...hv.map((i) => P[i][a]))), hi = [0, 1, 2].map((a) => Math.max(...hv.map((i) => P[i][a])));
  const H = hi[1] - lo[1], C = [(lo[0] + hi[0]) / 2 - 0.6, lo[1] + H * 0.6, 0];
  const R = [(hi[0] - lo[0]) / 2 * 0.98, H * 0.42, (hi[2] - lo[2]) / 2 * 0.86];
  const JC = [C[0] + R[0] * 0.28, C[1] - R[1] * 0.78, 0], JR = [R[0] * 0.68, R[1] * 0.52, R[2] * 0.7];
  const ell = (q, c, r) => { const d = [(q[0] - c[0]) / r[0], (q[1] - c[1]) / r[1], (q[2] - c[2]) / r[2]]; return (Math.hypot(...d) - 1) * Math.min(...r); };
  const sdf = (q) => { const a = ell(q, C, R), b = ell(q, JC, JR), k = 3, h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b * (1 - h) + a * h - k * h * (1 - h); };
  const onto = (q) => {
    for (let it = 0; it < 10; it++) {
      const d = sdf(q), e = 0.05, g = [0, 1, 2].map((a) => { const q2 = q.slice(); q2[a] += e; return (sdf(q2) - d) / e; }), gl = Math.hypot(...g) || 1;
      for (let a = 0; a < 3; a++) q[a] -= (g[a] / gl) * d;
    }
    return q;
  };
  for (let cyc = 0; cyc < 4; cyc++) {
    for (let i = 0; i < P.length; i++) {
      if (!head[i]) continue;
      const t = onto(P[i].slice());
      for (let a = 0; a < 3; a++) P[i][a] += (t[a] - P[i][a]) * head[i];
    }
    if (cyc < 3) smoothPositions(P, nb, head, 15);
  }
  // The head surface's own normals, so overlapping rims left from the face don't show as seams.
  const hn = new Int8Array(P.length * 3);
  for (let i = 0; i < P.length; i++) {
    if (head[i] < 0.05) continue;
    const q = P[i], d = sdf(q), e = 0.05, g = [0, 1, 2].map((a) => { const q2 = q.slice(); q2[a] += e; return (sdf(q2) - d) / e; }), gl = Math.hypot(...g) || 1;
    for (let a = 0; a < 3; a++) hn[i * 3 + a] = Math.round((g[a] / gl) * 127);
  }

  // Bulk, like the reference's athletic build: limbs and trunk thicker round their bones.
  const bulk = (name, a, b, k) => {
    const A = J[a], Bp = J[b], ax = sub(Bp, A), L = len(ax), u = ax.map((x) => x / L);
    for (let i = 0; i < P.length; i++) {
      const wt = w(i, name);
      if (!wt) continue;
      const d = sub(P[i], A), t = dot(d, u), r = sub(d, u.map((x) => x * t));
      for (let c = 0; c < 3; c++) P[i][c] += r[c] * (k - 1) * wt;
    }
  };
  for (const s of ['R', 'L']) {
    bulk('upperarm.' + s, `upperarm01.${s}.h`, `lowerarm01.${s}.h`, 1.16);
    bulk('forearm1.' + s, `lowerarm01.${s}.h`, `wrist.${s}.h`, 1.1);
    bulk('forearm2.' + s, `lowerarm01.${s}.h`, `wrist.${s}.h`, 1.06);
    bulk('thigh.' + s, `upperleg01.${s}.h`, `lowerleg01.${s}.h`, 1.15);
    bulk('shin.' + s, `lowerleg01.${s}.h`, `foot.${s}.h`, 1.12);
  }
  bulk('chest', 'spine05.h', 'neck01.h', 1.07);
  bulk('neck', 'neck01.h', 'head.h', 1.12);
  // Body: a light pass that takes off small skin detail but keeps the muscle forms. Hands and feet
  // keep their shape.
  const body = P.map((_, i) => {
    const ext = ['R', 'L'].reduce((t, s) => t + w(i, `hand.${s}`) + w(i, `foot.${s}`) + [1, 2, 3, 4, 5].reduce((u, f) => u + w(i, `f${f}-1.${s}`) + w(i, `f${f}-2.${s}`) + w(i, `f${f}-3.${s}`), 0), 0);
    return 0.8 * (1 - Math.min(1, ext));
  });
  smoothPositions(P, nb, body, 6);
  // Nipples and navel: smoothed flat.
  const hipY = (J['upperleg01.R.h'][1] + J['upperleg01.L.h'][1]) / 2;
  const belly = P.filter((p) => Math.abs(p[2]) < 2 && p[1] > hipY + 6 && p[1] < hipY + 22 && p[0] > 0);
  const navel = belly.length ? [Math.max(...belly.map((p) => p[0])), hipY + 13, 0] : null;
  const spots = [[J['breast.R.t'], 8], [J['breast.L.t'], 8], ...(navel ? [[navel, 5]] : [])];
  const spot = P.map((p) => Math.max(0, ...spots.map(([c, r]) => 1 - sstep(r * 0.5, r, len(sub(p, c))))));
  smoothPositions(P, nb, spot, 45);
  return { hn, hw: Uint8Array.from(head, (x) => Math.round(x * 255)) };
}

// Closes the eye and mouth openings (holes in the skin) with fans, so the smoothed head has no slits.
// Returns the triangles to add; the same for both builds.
export function closeHoles(tris, inHead, pos, centre) {
  const edges = new Map();
  for (let i = 0; i < tris.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = tris[i + j], b = tris[i + ((j + 1) % 3)], k = a < b ? a + ',' + b : b + ',' + a;
    edges.set(k, (edges.get(k) || 0) + 1);
  }
  // Boundary edges keep their triangle's direction; a hole's loop runs the other way. A vertex can
  // sit on two openings, so each edge is used once and loops are walked edge by edge.
  const out = new Map();
  for (let i = 0; i < tris.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = tris[i + j], b = tris[i + ((j + 1) % 3)], k = a < b ? a + ',' + b : b + ',' + a;
    if (edges.get(k) === 1 && inHead(a) && inHead(b)) { if (!out.has(b)) out.set(b, []); out.get(b).push(a); }
  }
  const add = [];
  for (const start of [...out.keys()]) {
    while (out.get(start)?.length) {
      const loop = [start];
      let v = out.get(start).pop();
      while (v !== start && loop.length < 400) {
        loop.push(v);
        const nx = out.get(v);
        if (!nx || !nx.length) { v = null; break; }
        v = nx.pop();
      }
      if (v !== start || loop.length < 3) continue;
    for (let i = 1; i < loop.length - 1; i++) {
      const [a, b, c] = [loop[0], loop[i], loop[i + 1]], A = pos[a], e1 = sub(pos[b], A), e2 = sub(pos[c], A);
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (dot(n, sub(A, centre)) >= 0) add.push(a, b, c); else add.push(a, c, b);
    }
    }
  }
  return add;
}
