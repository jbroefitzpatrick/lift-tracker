// The 3D body figure, drawn with WebGL (three.js, bundled in js/vendor/three.js by tools/body/three.sh).
// A GLFigure draws one exercise spec (a key lift from figure-lifts.js) into its own canvas: the
// posed body from body-pose.js, worked muscles painted on the skin, and simple gear. Loaded only when
// a figure opens; figure-view.js falls back to the SVG figure without WebGL.
import * as THREE from './vendor/three.js';
import { parseBody, poseBody, muscleValues, clothValues, shortsValues, headNormals, bendNormals } from './body-pose.js';
import { add, sub, mul, norm, len, cross, dot } from './figure.js';

// Plate look: a light matte body, worked muscles in one strong colour.
export const GL_COLORS = { skin: '#d9d9d6', cloth: '#2e3035', work: '#1f5fbf', second: '#9fb6d6', steel: '#c9cbcd', plate: '#3c3f45', kit: '#55585e', floor: '#26272b', floorEdge: '#36383c' };

// One body file per build, each fetched the first time it's wanted.
const bodyP = {};
// sculpt: a trial body the tool pages can load (tools/body/build.mjs sculpt); the app uses male and female.
export const loadBody = (sex = 'male') => (bodyP[sex] ||= fetch(new URL(`../assets/body-${sex === 'female' || sex === 'sculpt' ? sex : 'male'}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error('body ' + r.status); return r.arrayBuffer(); }).then(parseBody));

export function glOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// Skin: the standard material with two per-vertex muscle fields mixed into its colour. The fields
// are signed (positive inside), so the edge is drawn where they cross zero, sharp at any size.
function skinMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: GL_COLORS.skin, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.workC = { value: new THREE.Color(GL_COLORS.work) };
    sh.uniforms.secondC = { value: new THREE.Color(GL_COLORS.second) };
    sh.uniforms.clothC = { value: new THREE.Color(GL_COLORS.cloth) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float mA;\nattribute float mB;\nattribute float mC;\nattribute float mS;\nvarying float vA;\nvarying float vB;\nvarying float vC;\nvarying float vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = mA; vB = mB; vC = mC; vS = mS;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 workC;\nuniform vec3 secondC;\nuniform vec3 clothC;\nvarying float vA;\nvarying float vB;\nvarying float vC;\nvarying float vS;\nfloat edge(float v){ float w = max(fwidth(v), 1e-4); return smoothstep(-w, w, v); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, clothC, edge(vC));\ndiffuseColor.rgb = mix(diffuseColor.rgb, secondC, edge(vB));\ndiffuseColor.rgb = mix(diffuseColor.rgb, workC, edge(vA));\ndiffuseColor.rgb = mix(diffuseColor.rgb, mix(clothC, diffuseColor.rgb, 0.6), edge(vS));');
  };
  return m;
}

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.1, ...o });
// A cylinder from a to b.
function rod(a, b, r, m, seg = 20) {
  const d = sub(b, a), L = len(d), g = new THREE.CylinderGeometry(r, r, L, seg), me = new THREE.Mesh(g, m);
  me.position.set(...add(a, mul(d, 0.5)));
  me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(d)));
  return me;
}

// Gear, rebuilt per frame from the figure's props (they move with the lift). Bars and dumbbells as
// in figure.js (plate radius r, plates from 73 cm out), boxes and rods as given.
function gearGroup(props, M, noPlates) {
  const g = new THREE.Group();
  for (const p of props || []) {
    if (p.t === 'bar') {
      const a = norm(p.axis || [0, 0, 1]), h = (p.len ?? 220) / 2, r = p.r || 22.5;
      g.add(rod(add(p.c, mul(a, -h)), add(p.c, mul(a, h)), 1.4, M.steel));
      for (const k of noPlates ? [] : [-1, 1]) {
        g.add(rod(add(p.c, mul(a, k * 63)), add(p.c, mul(a, k * 66)), 3.2, M.steel));
        g.add(rod(add(p.c, mul(a, k * 66)), add(p.c, mul(a, k * 106)), 2.5, M.steel));
        g.add(rod(add(p.c, mul(a, k * 67)), add(p.c, mul(a, k * 73)), r, M.plate, 40));
        g.add(rod(add(p.c, mul(a, k * 73.2)), add(p.c, mul(a, k * 78)), r * 0.86, M.plate, 40));
      }
    } else if (p.t === 'db') {
      const a = norm(p.axis), r = p.r || 7;
      g.add(rod(add(p.c, mul(a, -14)), add(p.c, mul(a, 14)), 1.6, M.steel));
      for (const k of [-1, 1]) g.add(rod(add(p.c, mul(a, k * 7.5)), add(p.c, mul(a, k * 14)), r, M.plate, 24));
    } else if (p.t === 'rod') {
      g.add(rod(p.a, p.b, p.r || 1.6, M.steel));
    } else if (p.t === 'box') {
      const me = new THREE.Mesh(new THREE.BoxGeometry(2 * p.h[0], 2 * p.h[1], 2 * p.h[2]), M.kit);
      const [ax, ay, az] = p.ax;
      me.matrixAutoUpdate = false;
      me.matrix.set(ax[0], ay[0], az[0], p.c[0], ax[1], ay[1], az[1], p.c[1], ax[2], ay[2], az[2], p.c[2], 0, 0, 0, 1);
      g.add(me);
    }
  }
  return g;
}

// One renderer for every figure on the page (browsers allow only a few WebGL contexts): each figure
// renders into its canvas and copies the picture out (see draw).
let shared = null;
export function sharedRenderer() {
  if (shared) return shared;
  const r = (shared = makeRenderer(document.createElement('canvas'), false));
  r.domElement.addEventListener('webglcontextlost', () => { shared = null; });
  return r;
}
function makeRenderer(canvas, keep) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!keep });
  r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  return r;
}

export class GLFigure {
  // spec: a key lift (frames(), fit(), guides()). body: one build's body (loadBody). canvas: draw
  // there with its own renderer, or null to use the shared one through draw(). opts: { prime, second, keep }
  constructor(canvas, body, spec, opts = {}) {
    this.canvas = canvas; this.body = body; this.L = spec;
    this.own = !!canvas;
    this.renderer = canvas ? makeRenderer(canvas, opts.keep) : sharedRenderer();
    const sc = (this.scene = new THREE.Scene());
    sc.add(new THREE.HemisphereLight(0xffffff, 0x50525a, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.9); this.key = key; sc.add(key); sc.add(key.target);
    const rim = new THREE.DirectionalLight(0xffffff, 0.7); this.rim = rim; sc.add(rim); sc.add(rim.target);
    this.cam = new THREE.PerspectiveCamera(30, 4 / 3, 10, 3000);
    // Body mesh.
    const geo = (this.geo = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(body.nV * 3), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setIndex(new THREE.BufferAttribute(body.tris, 1));
    this.setMuscles(opts.prime, opts.second);
    this.setCloth();
    this.skin = new THREE.Mesh(geo, skinMaterial());
    sc.add(this.skin);
    this.M = { steel: mat(GL_COLORS.steel, { metalness: 0.6, roughness: 0.35 }), plate: mat(GL_COLORS.plate), kit: mat(GL_COLORS.kit, { roughness: 0.8 }) };
    // Floor from the lift's guides.
    const gd = spec.guides ? spec.guides(spec.frames()) : {};
    if (gd.floor) {
      const [x0, x1, z0, z1] = gd.floor, fl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ color: GL_COLORS.floor, roughness: 1 }));
      fl.rotation.x = -Math.PI / 2; fl.position.set((x0 + x1) / 2, -0.05, (z0 + z1) / 2);
      sc.add(fl);
    }
    this.cache = new Map(); this.shown = -1;
  }
  setMuscles(prime, second) {
    const [a, b] = muscleValues(this.body, prime || [], second || []);
    this.geo.setAttribute('mA', new THREE.BufferAttribute(a, 1));
    this.geo.setAttribute('mB', new THREE.BufferAttribute(b, 1));
  }
  setCloth() {
    this.geo.setAttribute('mC', new THREE.BufferAttribute(clothValues(this.body), 1));
    this.geo.setAttribute('mS', new THREE.BufferAttribute(shortsValues(this.body), 1));
  }
  // Positions and normals for frame i, kept once made.
  frame(i) {
    let f = this.cache.get(i);
    if (!f) {
      const J = this.L.frames()[i];
      // Normals: the body's own (from the full sculpt, turned with the bones, and the posed surface's
      // where the skin bends far from them), or worked out from the posed mesh.
      const mats = {}, n = this.body.nrm ? new Float32Array(this.body.nV * 3) : null, p = poseBody(this.body, J, { mats, normals: n });
      if (n) f = { p, n: bendNormals(this.body, p, n), J };
      else {
        this.pos.array.set(p); this.pos.needsUpdate = true;
        this.geo.computeVertexNormals();
        headNormals(this.body, mats.head, this.geo.attributes.normal.array);
        f = { p, n: this.geo.attributes.normal.array.slice(), J };
      }
      if (this.cache.size > 140) this.cache.clear();
      this.cache.set(i, f);
    }
    return f;
  }
  show(i) {
    if (i === this.shown) return;
    const f = this.frame(i);
    this.pos.array.set(f.p); this.pos.needsUpdate = true;
    if (!this.geo.attributes.normal) this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.body.nV * 3), 3));
    this.geo.attributes.normal.array.set(f.n); this.geo.attributes.normal.needsUpdate = true;
    this.geo.computeBoundingSphere();
    if (this.gear) { this.scene.remove(this.gear); this.gear.traverse((o) => o.geometry?.dispose()); }
    this.gear = gearGroup(f.J.props, this.M, this.noPlates); this.scene.add(this.gear);
    this.shown = i;
  }
  // Camera as the app's figures: yaw 0 looks at the lifter's right side, 90 from in front. The
  // camera sits where the SVG figure's does and aims and zooms to fit the whole rep (body and gear)
  // for this angle, measured once per 10 degrees.
  view(yaw, pitch, w, h) {
    const fit = this.L.fit(), y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
    const v = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], D = 420;
    const cam = this.cam, asp = w / h;
    let C = fit.center, E = add(C, mul(v, D)), aim = C, half;
    if (this.focus) { C = this.focus(this.L.frames()[this.shown]); E = add(C, mul(v, D)); aim = C; half = Math.atan(fit.R / (this.zoom || 1) / D); }
    else {
      const b = this.bounds(Math.round(yaw / 10) * 10, pitch, v, E);
      const f = mul(v, -1), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), xc = (b[0] + b[1]) / 2, yc = (b[2] + b[3]) / 2;
      aim = add(E, add(f, add(mul(r, xc), mul(u, yc))));
      half = Math.atan(Math.max((b[3] - b[2]) / 2, (b[1] - b[0]) / 2 / asp) * 1.07);
    }
    cam.aspect = asp;
    cam.fov = (2 * half * 180) / Math.PI;
    cam.position.set(...E);
    cam.up.set(0, 1, 0);
    cam.lookAt(...aim);
    cam.updateProjectionMatrix();
    // Key light from above and to the camera's left, a rim light from behind.
    const right = norm(cross(v, [0, 1, 0]));
    this.key.position.set(...add(C, add(add(mul(v, 300), mul(right, 220)), [0, 320, 0])));
    this.key.target.position.set(...C);
    this.rim.position.set(...add(C, add(mul(v, -300), [0, 200, 0])));
    this.rim.target.position.set(...C);
  }
  // Into its own canvas (sized by CSS, at the screen's pixel ratio).
  // Extent of the rep seen from E (unit view direction v toward the camera), as tangents
  // [left, right, bottom, top]: joints with the body's size round them, and the gear's ends.
  bounds(yaw, pitch, v, E) {
    const key = yaw + '|' + pitch;
    this.fits ||= new Map();
    if (this.fits.has(key)) return this.fits.get(key);
    const f = mul(v, -1), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), b = [Infinity, -Infinity, Infinity, -Infinity];
    const grow = (P, rad) => {
      const d = sub(P, E), z = dot(d, f), x = dot(d, r) / z, y = dot(d, u) / z, e = rad / z;
      b[0] = Math.min(b[0], x - e); b[1] = Math.max(b[1], x + e); b[2] = Math.min(b[2], y - e); b[3] = Math.max(b[3], y + e);
    };
    const frames = this.L.frames();
    for (let i = 0; i < frames.length; i += 3) {
      const J = frames[i];
      grow(J.head, 13); grow(J.hipC, 16); grow(J.shC, 18);
      for (const k of [1, -1]) { const L = J.s[k]; for (const [q, rad] of [[L.toe, 4], [L.heel, 5], [L.knee, 7], [L.hand, 6], [L.elbow, 6], [L.sh, 8], [L.hip, 10]]) grow(q, rad); }
      for (const P of J.props || []) {
        if (P.t === 'bar') { const a = norm(P.axis || [0, 0, 1]), h = (P.len ?? 220) / 2, rr = P.r || 22.5; for (const k of [-1, 1]) { grow(add(P.c, mul(a, k * h)), 3); grow(add(P.c, mul(a, k * 75)), rr); } }
        else if (P.t === 'db') for (const k of [-1, 1]) grow(add(P.c, mul(norm(P.axis), k * 14)), P.r || 7);
        else if (P.t === 'rod') { grow(P.a, 2); grow(P.b, 2); }
        else if (P.t === 'box') for (const i1 of [-1, 1]) for (const j1 of [-1, 1]) for (const l1 of [-1, 1]) grow(add(P.c, add(mul(P.ax[0], i1 * P.h[0]), add(mul(P.ax[1], j1 * P.h[1]), mul(P.ax[2], l1 * P.h[2])))), 0);
      }
    }
    this.fits.set(key, b);
    return b;
  }
  render(i, yaw, pitch) {
    const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || c.width, h = c.clientHeight || c.height;
    this.paint(i, yaw, pitch, Math.round(w * dpr), Math.round(h * dpr));
  }
  // With the shared renderer: draws w by h device pixels and returns the canvas to copy from (copy
  // before yielding: the picture isn't kept).
  draw(i, yaw, pitch, w, h) {
    if (!shared || this.renderer !== shared) this.renderer = sharedRenderer();
    this.paint(i, yaw, pitch, w, h);
    return this.renderer.domElement;
  }
  paint(i, yaw, pitch, w, h) {
    const r = this.renderer, c = r.domElement;
    if (c.width !== w || c.height !== h) r.setSize(w, h, false);
    this.show(i);
    this.view(yaw, pitch, w, h);
    r.render(this.scene, this.cam);
  }
  dispose() {
    this.geo.dispose(); this.skin.material.dispose();
    for (const m of Object.values(this.M)) m.dispose();
    this.gear?.traverse((o) => o.geometry?.dispose());
    if (this.own) { this.renderer.dispose(); this.renderer.forceContextLoss?.(); }
    this.cache.clear();
  }
}
