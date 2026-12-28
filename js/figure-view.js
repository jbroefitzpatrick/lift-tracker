// Exercise figures in the app: <lift-figure ex="id"> draws an exercise's 3D figure as SVG.
//   still: one frame, for thumbnails. controls: the view switch, play and pause, and the cue.
//   big: the enlarged figure on the exercise screen, playing and turnable, with nothing around it.
//   Thumbnails move too, from a strip of poses built once (see stripUrl).
// The element owns its contents (morph leaves them alone), and the heavy work happens off the
// render path: a key lift is solved the first time it's shown, one figure at a time when idle.
import { camera, drawPose, drawGuides, shapeSvg, COLORS } from './figure.js';
import { getLift, hasLift } from './figure-lifts.js';
import { getMove, MOVE_FOR, MOVE_IDS } from './figure-moves.js';
import { getSide, hasSide } from './figure-side.js';
import { seg } from './ui-kit.js';
import { BANK } from './bank.js';

const MOVE_SET = new Set([...Object.keys(MOVE_FOR), ...MOVE_IDS]);
export const hasFigure = (id) => !!id && (hasLift(id) || hasSide(id) || MOVE_SET.has(id));

// Key lifts first, then the side-view figures, then the older simple moves.
const specs = new Map();
const specOf = (id) => {
  if (!specs.has(id)) specs.set(id, hasLift(id) ? getLift(id) : hasSide(id) ? getSide(id) : getMove(id));
  return specs.get(id);
};

// One SVG per frame and view, built once.
const W = 400, H = 300, TW = 120;
const svgs = new Map();
let build = 'male';
// The figure's build follows the sex given in About, male when it isn't given. A change redraws
// the figures on screen.
export function setFigureBuild(sex) {
  const b = sex === 'female' ? 'female' : 'male';
  if (b === build) return;
  build = b;
  svgs.clear();
  for (const u of strips.values()) URL.revokeObjectURL(u);
  strips.clear();
  for (const el of document.querySelectorAll('lift-figure')) if (el.drawn) { el.shown = -1; el.draw(); }
}
// Framing for one view: the figure's bounds over the whole rep, centred, and shrunk only when they
// would run past the edge. Measured once per view, so the figure doesn't drift while it moves.
const framings = new Map(), turnFrames = new Map();
function bounds(shapes, box) {
  for (const s of shapes) {
    if (s.line) for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) grow(box, x, y, s.w / 2);
    else if (s.dot) grow(box, s.x, s.y, s.r);
    else for (const q of s.pts.split(' ')) { const [x, y] = q.split(','); grow(box, +x, +y, 1); }
  }
}
function grow(b, x, y, r) { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); }
// Points that reach furthest in a frame, with their size in cm: joints and the ends of its gear.
// Only used to pick which frames to draw.
function reach(J) {
  const pts = [[J.head, 10], [J.hipC, 15], [J.shC, 17]];
  for (const k of [1, -1]) { const L = J.s[k]; pts.push([L.toe, 4], [L.heel, 4], [L.knee, 6], [L.hand, 4], [L.elbow, 5], [L.sh, 6]); }
  for (const p of J.props || []) {
    if (p.t === 'bar') { const ax = p.axis || [0, 0, 1], h = (p.len ?? 220) / 2, r = p.r || 22.5; for (const k of [-1, 1]) for (const [dy, z] of [[0, h], [r, 73], [-r, 73]]) pts.push([[p.c[0] + ax[0] * k * z, p.c[1] + ax[1] * k * z + dy, p.c[2] + ax[2] * k * z], 2]); }
    else if (p.t === 'rod') pts.push([p.a, (p.r || 1.6) + 1], [p.b, (p.r || 1.6) + 1]);
    else if (p.t === 'db') for (const k of [-1, 1]) pts.push([p.c.map((v, i) => v + p.axis[i] * k * 14), p.r || 7]);
    else if (p.t === 'box') for (const i of [-1, 1]) for (const j of [-1, 1]) for (const l of [-1, 1]) pts.push([p.c.map((v, n) => v + p.ax[0][n] * i * p.h[0] + p.ax[1][n] * j * p.h[1] + p.ax[2][n] * l * p.h[2]), 0]);
    else if (p.c) pts.push([p.c, p.r || 5]);
  }
  return pts;
}
// The frame: drawn bounds of every pose, found by drawing only the frames that reach furthest left,
// right, up and down (picked from their joints and gear), so a new angle is quick to frame.
function fitBox(L, pr, w, h) {
  const frames = L.frames(), box = [1e9, 1e9, -1e9, -1e9];
  const ext = frames.map((J) => { const e = [1e9, 1e9, -1e9, -1e9]; for (const [q, r] of reach(J)) { const p = pr(q); grow(e, p.x, p.y, r * p.s); } return e; });
  const pick = new Set([0, 1, 2, 3].map((k) => ext.reduce((m, e, i) => ((k < 2 ? e[k] < ext[m][k] : e[k] > ext[m][k]) ? i : m), 0)));
  for (const i of pick) bounds(drawPose(frames[i], pr, {}), box);
  const m = w > 200 ? 10 : 4, s = Math.min(1, (w - 2 * m) / (box[2] - box[0]), (h - 2 * m) / (box[3] - box[1]));
  return [w / 2 - s * (box[0] + box[2]) / 2, h / 2 - s * (box[1] + box[3]) / 2, s];
}
const fitStr = ([tx, ty, s]) => `translate(${Math.round(tx * 10) / 10} ${Math.round(ty * 10) / 10}) scale(${Math.round(s * 1000) / 1000})`;
function framing(L, view, w, h, pr) {
  const key = `${L.id}|${view}|${w}`;
  if (!framings.has(key)) framings.set(key, fitStr(fitBox(L, pr, w, h)));
  return framings.get(key);
}
// A figure turned by hand: any yaw. The framing is measured every 20 degrees and blended between,
// so the figure doesn't jump as it turns.
const camFor = (L, yaw, pitch, w, h) => { const fit = L.fit(); return camera({ yaw, pitch, w, h, center: fit.center, k: (Math.min(w, h) * 0.46) / fit.R }); };
function turnFit(L, yaw, pitch) {
  const at = (a) => {
    const key = `${L.id}|${a}|${pitch}`;
    if (!turnFrames.has(key)) turnFrames.set(key, fitBox(L, camFor(L, a, pitch, W, H), W, H));
    return turnFrames.get(key);
  };
  const a0 = Math.floor(yaw / 20) * 20, t = (yaw - a0) / 20, f0 = at(((a0 % 360) + 360) % 360), f1 = at((((a0 + 20) % 360) + 360) % 360);
  return f0.map((v, i) => v + (f1[i] - v) * t);
}
function turnSvg(L, yaw, pitch, i, ex) {
  const pr = camFor(L, yaw, pitch, W, H), frames = L.frames(), b = BANK[ex];
  const shapes = drawPose(frames[i], pr, b ? { prime: b.primary, second: b.secondary, build } : { work: L.work, build });
  const g = drawGuides(pr, L.guides(frames)), parts = [`<g transform="${fitStr(turnFit(L, yaw, pitch))}">`];
  if (g.floor) parts.push(`<polygon points="${g.floor}" fill="${COLORS.floor}" stroke="${COLORS.floorEdge}"/>`);
  for (const s of shapes) parts.push(shapeSvg(s));
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${parts.join('')}</g></svg>`;
}
function frameSvg(L, view, i, still, ex) {
  const key = `${ex}|${build}|${view}|${i}|${still ? 1 : 0}`;
  if (svgs.has(key)) return svgs.get(key);
  const w = still ? TW : W, h = still ? TW : H;
  const out = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${frameInner(L, view, i, still, ex)}</svg>`;
  if (svgs.size > 600) svgs.clear(); // about 30 KB a frame
  svgs.set(key, out);
  return out;
}
function frameInner(L, view, i, still, ex) {
  const w = still ? TW : W, h = still ? TW : H, v = L.views[view] || L.views[0], fit = L.fit(), frames = L.frames();
  const pr = camera({ yaw: v[1], pitch: v[2], w, h, center: fit.center, k: (Math.min(w, h) * (still ? 0.5 : 0.46)) / fit.R });
  const b = BANK[ex], shapes = drawPose(frames[i], pr, b ? { prime: b.primary, second: b.secondary, build } : { work: L.work, build });
  const g = drawGuides(pr, L.guides(frames));
  const parts = [`<g transform="${framing(L, view, w, h, pr)}">`];
  if (g.floor) parts.push(`<polygon points="${g.floor}" fill="${COLORS.floor}" stroke="${COLORS.floorEdge}"/>`);
  for (const s of shapes) parts.push(shapeSvg(s));
  return parts.join('') + '</g>';
}
const stillView = (L) => Math.max(0, L.views.findIndex((v) => v[0] === 'Angle'));

// Work queue: one figure per idle slice, so a list of thumbnails never blocks a tap.
const queue = [];
let busy = false;
const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 30));
function pump() {
  if (busy || !queue.length) return;
  busy = true;
  idle(() => {
    const el = queue.shift();
    try { if (el.isConnected) el.draw(); } catch (err) { console.error(err); }
    busy = false;
    pump();
  });
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const REP_MS = 2600;
let lastView = 0; // a new player opens on the view picked last

class LiftFigure extends HTMLElement {
  static get observedAttributes() { return ['ex']; }
  connectedCallback() {
    if (this.playing == null) this.playing = !reduce.matches;
    this.schedule();
  }
  disconnectedCallback() { this.stop(); this.io?.disconnect(); this.io = null; }
  attributeChangedCallback(name, was, now) { if (was !== now && this.isConnected && this.drawn) this.schedule(); }
  schedule() {
    const id = this.getAttribute('ex');
    if (!hasFigure(id)) return;
    // Built already: draw now. Otherwise wait for an idle moment.
    if (specs.has(id)) this.draw();
    else if (!queue.includes(this)) { queue.push(this); pump(); }
  }
  draw() {
    const id = this.getAttribute('ex'), L = specOf(id);
    if (!L) return;
    this.L = L; this.drawn = true;
    const n = L.frames().length - 1;
    if (this.hasAttribute('still')) {
      this.innerHTML = frameSvg(L, stillView(L), Math.round(n * (L.stillAt ?? 0.5)), true, id);
      thumbWatch(this);
      return;
    }
    if (this.builtFor !== id) {
      this.builtFor = id; this.shown = -1;
      this.view = Math.min(this.view ?? lastView, L.views.length - 1);
      const controls = this.hasAttribute('controls'), big = this.hasAttribute('big');
      this.yaw = null;
      this.innerHTML = `<div class="fig-stage${controls || big ? ' fig-turn' : ''}" role="img" aria-label="${L.name}. ${L.sub}"></div>${controls ? `<div class="fig-bar">${seg('fig-view', null, L.views.map((v, i) => [String(i), v[0]]), String(this.view), { label: 'View', cls: 'small-seg' })}${L.still ? '' : '<button type="button" class="mini fig-play" data-a="fig-play"></button>'}</div><p class="fig-cue">${L.sub}</p><p class="fig-cue">Drag the figure to turn it</p>${BANK[id] ? `<p class="fig-key"><i style="background:${COLORS.work}"></i>Main muscles<i style="background:${COLORS.second}"></i>Also worked</p>` : ''}` : ''}`;
    }
    this.stage = this.querySelector('.fig-stage');
    if ((this.hasAttribute('controls') || this.hasAttribute('big')) && !this.stage.turnable) this.turnable();
    this.syncBar();
    this.show(this.phase || 0);
    if (!this.io && 'IntersectionObserver' in window) {
      this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.start(); else this.stop(); });
      this.io.observe(this);
    } else this.start();
  }
  // Frame at phase t (0 to 1 over one rep): there and back, or round and round for a cycle.
  show(t) {
    const L = this.L, n = L.frames().length - 1;
    const p = L.loop ? t % 1 : 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
    const i = Math.round(p * n);
    const vk = this.yaw == null ? this.view : 'y' + this.yaw;
    if (i === this.shown && vk === this.shownView) return;
    this.shown = i; this.shownView = vk;
    this.stage.innerHTML = this.yaw == null ? frameSvg(L, this.view, i, false, this.builtFor) : turnSvg(L, this.yaw, this.pitch, i, this.builtFor);
  }
  // Drag the figure sideways to turn it to any angle; the view buttons go back to a set view. A
  // vertical drag still scrolls the page.
  turnable() {
    const st = this.stage;
    st.turnable = true;
    let x0 = 0, yaw0 = 0, id = null, moved = false;
    st.addEventListener('pointerdown', (e) => {
      if (!this.L || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const v = this.L.views[this.view] || this.L.views[0];
      id = e.pointerId; x0 = e.clientX; moved = false;
      yaw0 = this.yaw ?? v[1];
      if (this.yaw == null) this.pitch = v[2];
    });
    st.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) { moved = true; try { st.setPointerCapture(id); } catch {} }
      this.turnTo(yaw0 - dx * (360 / Math.max(240, st.clientWidth * 1.6)));
    });
    // A drag that turned the figure is not also a tap (a tap on the big figure makes it small).
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!moved) return;
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      st.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => st.removeEventListener('click', eat, { capture: true }), 400);
    };
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);
    if (this.hasAttribute('big')) return; // it sits in a button: the button takes the focus
    st.tabIndex = 0;
    st.setAttribute('aria-label', `${this.L.name}. ${this.L.sub}. Drag or use the arrow keys to turn the figure.`);
    st.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const v = this.L.views[this.view] || this.L.views[0];
      if (this.yaw == null) this.pitch = v[2];
      this.turnTo((this.yaw ?? v[1]) + (e.key === 'ArrowLeft' ? 15 : -15));
    });
  }
  turnTo(yaw) {
    // Leaving a set view keeps its pitch.
    if (this.yaw == null || this.pitch == null) this.pitch = (this.L.views[this.view] || this.L.views[0])[2];
    this.yaw = Math.round(((yaw % 360) + 360) % 360);
    this.show(this.phase || 0);
    this.syncBar();
  }
  start() {
    if (!this.playing || this.raf || !this.L || this.L.still || this.hasAttribute('still')) return;
    let last = performance.now();
    const step = (now) => {
      this.phase = ((this.phase || 0) + (now - last) / (this.L.ms || REP_MS)) % 1; last = now;
      this.show(this.phase);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  toggle() { this.playing = !this.playing; if (this.playing) this.start(); else this.stop(); this.syncBar(); }
  setView(v) {
    this.view = lastView = Math.min(+v || 0, this.L.views.length - 1);
    this.yaw = null; this.shown = -1; this.show(this.phase || 0); this.syncBar();
  }
  syncBar() {
    for (const b of this.querySelectorAll('[data-a="fig-view"]')) { const on = this.yaw == null && +b.dataset.v === this.view; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    const play = this.querySelector('.fig-play');
    if (play) { play.textContent = this.playing ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(!this.playing)); }
  }
}
// Moving thumbnails. Every pose of the rep is drawn once into one strip image, side by side, and a CSS
// animation steps through it, so after that one-off build the browser moves it with no script at all.
// Strips are built one at a time when the thumbnail first comes on screen; until then, and with
// reduced motion, the thumbnail shows its still pose.
const STRIP_N = 16, stripN = (L) => (L.ms ? Math.round((STRIP_N * L.ms) / REP_MS) : STRIP_N);
const strips = new Map();
function stripUrl(L, id) {
  const key = `${id}|${build}`;
  if (strips.has(key)) return strips.get(key);
  const n = L.frames().length - 1, view = stillView(L), tiles = [], SN = stripN(L);
  for (let k = 0; k < SN; k++) {
    const t = k / SN, p = L.loop ? t : 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
    tiles.push(`<g transform="translate(${k * TW} 0)">${frameInner(L, view, Math.round(p * n), true, id)}</g>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TW * SN} ${TW}" width="${TW * SN}" height="${TW}">${tiles.join('')}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  strips.set(key, url);
  return url;
}
const stripQueue = [];
let stripBusy = false;
function stripPump() {
  if (stripBusy || !stripQueue.length) return;
  stripBusy = true;
  idle(() => {
    const el = stripQueue.shift();
    try { if (el.isConnected && el.L && el.hasAttribute('still')) el.innerHTML = `<img class="fig-strip" alt="" src="${stripUrl(el.L, el.getAttribute('ex'))}" style="width:${stripN(el.L) * 100}%;animation-duration:${el.L.ms || REP_MS}ms;animation-timing-function:steps(${stripN(el.L)})">`; } catch (err) { console.error(err); }
    stripBusy = false;
    stripPump();
  });
}
let thumbIO = null;
function thumbWatch(el) {
  if (reduce.matches || el.L.still || el.hasAttribute('nomove') || !('IntersectionObserver' in window)) return;
  thumbIO ||= new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { thumbIO.unobserve(e.target); stripQueue.push(e.target); }
    stripPump();
  });
  thumbIO.observe(el);
}

if (!window.customElements.get('lift-figure')) window.customElements.define('lift-figure', LiftFigure);

// Markup: a thumbnail, or the player with its controls.
// moving false: one still pose, for lists where only one figure should move.
export const figureThumb = (id, moving = true) => `<lift-figure ex="${id}" still${moving ? '' : ' nomove'}></lift-figure>`;
export const figurePlayer = (id) => `<lift-figure class="fig-player" ex="${id}" controls></lift-figure>`;
export const figureBig = (id) => `<lift-figure ex="${id}" big></lift-figure>`;
export const figureActions = {
  'fig-view': (d, el) => el.closest('lift-figure')?.setView(d.v),
  'fig-play': (d, el) => el.closest('lift-figure')?.toggle(),
};
