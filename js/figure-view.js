// Exercise figures in the app: <lift-figure ex="id"> draws an exercise's 3D figure as SVG.
//   still: one frame, for thumbnails. controls: the view switch, play and pause, and the cue.
// The element owns its contents (morph leaves them alone), and the heavy work happens off the
// render path: a key lift is solved the first time it's shown, one figure at a time when idle.
import { camera, drawPose, drawGuides, shapeSvg, COLORS } from './figure.js';
import { getLift, hasLift } from './figure-lifts.js';
import { getMove, MOVE_FOR, MOVE_IDS } from './figure-moves.js';
import { seg } from './ui-kit.js';
import { BANK } from './bank.js';

const MOVE_SET = new Set([...Object.keys(MOVE_FOR), ...MOVE_IDS]);
export const hasFigure = (id) => !!id && (hasLift(id) || MOVE_SET.has(id));

const specs = new Map();
const specOf = (id) => {
  if (!specs.has(id)) specs.set(id, hasLift(id) ? getLift(id) : getMove(id));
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
  for (const el of document.querySelectorAll('lift-figure')) if (el.drawn) { el.shown = -1; el.draw(); }
}
function frameSvg(L, view, i, still, ex) {
  const key = `${ex}|${build}|${view}|${i}|${still ? 1 : 0}`;
  if (svgs.has(key)) return svgs.get(key);
  const w = still ? TW : W, h = still ? TW : H, v = L.views[view] || L.views[0], fit = L.fit(), frames = L.frames();
  const pr = camera({ yaw: v[1], pitch: v[2], w, h, center: fit.center, k: (Math.min(w, h) * (still ? 0.5 : 0.46)) / fit.R });
  const b = BANK[ex], shapes = drawPose(frames[i], pr, b ? { prime: b.primary, second: b.secondary, build } : { work: L.work, build });
  const g = drawGuides(pr, L.guides(frames));
  const parts = [];
  if (g.floor) parts.push(`<polygon points="${g.floor}" fill="${COLORS.floor}" stroke="${COLORS.floorEdge}"/>`);
  for (const s of shapes) parts.push(shapeSvg(s));
  const out = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${parts.join('')}</svg>`;
  if (svgs.size > 600) svgs.clear(); // about 30 KB a frame
  svgs.set(key, out);
  return out;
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
    if (this.hasAttribute('still')) { this.innerHTML = frameSvg(L, stillView(L), Math.round(n / 2), true, id); return; }
    if (this.builtFor !== id) {
      this.builtFor = id; this.shown = -1;
      this.view = Math.min(this.view ?? lastView, L.views.length - 1);
      const controls = this.hasAttribute('controls');
      this.innerHTML = `<div class="fig-stage" role="img" aria-label="${L.name}. ${L.sub}"></div>${controls ? `<div class="fig-bar">${seg('fig-view', null, L.views.map((v, i) => [String(i), v[0]]), String(this.view), { label: 'View', cls: 'small-seg' })}<button type="button" class="mini fig-play" data-a="fig-play"></button></div><p class="fig-cue">${L.sub}</p>${BANK[id] ? `<p class="fig-key"><i style="background:${COLORS.work}"></i>Main muscles<i style="background:${COLORS.second}"></i>Also worked</p>` : ''}` : ''}`;
    }
    this.stage = this.querySelector('.fig-stage');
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
    if (i === this.shown && this.view === this.shownView) return;
    this.shown = i; this.shownView = this.view;
    this.stage.innerHTML = frameSvg(L, this.view, i, false, this.builtFor);
  }
  start() {
    if (!this.playing || this.raf || !this.L || this.hasAttribute('still')) return;
    let last = performance.now();
    const step = (now) => {
      this.phase = ((this.phase || 0) + (now - last) / REP_MS) % 1; last = now;
      this.show(this.phase);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  toggle() { this.playing = !this.playing; if (this.playing) this.start(); else this.stop(); this.syncBar(); }
  setView(v) {
    this.view = lastView = Math.min(+v || 0, this.L.views.length - 1);
    this.shown = -1; this.show(this.phase || 0); this.syncBar();
  }
  syncBar() {
    for (const b of this.querySelectorAll('[data-a="fig-view"]')) { const on = +b.dataset.v === this.view; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    const play = this.querySelector('.fig-play');
    if (play) { play.textContent = this.playing ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(!this.playing)); }
  }
}
if (!window.customElements.get('lift-figure')) window.customElements.define('lift-figure', LiftFigure);

// Markup: a thumbnail, or the player with its controls.
export const figureThumb = (id) => `<lift-figure ex="${id}" still></lift-figure>`;
export const figurePlayer = (id) => `<lift-figure class="fig-player" ex="${id}" controls></lift-figure>`;
export const figureActions = {
  'fig-view': (d, el) => el.closest('lift-figure')?.setView(d.v),
  'fig-play': (d, el) => el.closest('lift-figure')?.toggle(),
};
