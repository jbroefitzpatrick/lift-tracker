// Builds out/viewer.html: every exercise with a figure, the app's own figure code inlined.
// Usage: node tools/figures/viewer.mjs
import fs from 'fs';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
const here = fileURLToPath(new URL('./', import.meta.url));
fs.mkdirSync(here + 'out', { recursive: true });
const js = new URL('../../js/', import.meta.url).href;
execSync(`node "${here}bundle2.mjs" "${here}out/fig.js" global`);
const { BANK } = await import(js + 'bank.js');
const { EX_INFO } = await import(js + 'exercise-info.js');
const { EXTRA_STEPS } = await import(js + 'exercise-info-extra.js');
const STEPS = JSON.parse(fs.readFileSync(new URL('../../js/exercise-steps.json', import.meta.url), 'utf8'));
const { LIFT_IDS, hasLift } = await import(js + 'figure-lifts.js');
const { hasSide, SIDE_FOR } = await import(js + 'figure-side.js');
const { MOVE_FOR } = await import(js + 'figure-moves.js');
const ids = [...new Set([...LIFT_IDS, ...Object.keys(SIDE_FOR), ...Object.keys(MOVE_FOR)])].filter((id) => BANK[id]);
const kind = (id) => (hasLift(id) ? 'Key lifts' : hasSide(id) ? 'Side-view figures' : 'Simple figures');
const clean = (s) => (s || '').replace(/–/g, ' to ');
const ex = ids.map((id) => {
  const b = BANK[id], info = EX_INFO[id] || {};
  return { id, name: b.name, kind: kind(id), prime: b.primary || [], second: b.secondary || [], cues: clean(info.cues).split(' · ').filter(Boolean), steps: (EXTRA_STEPS[id] || STEPS[id] || []).map(clean) };
}).sort((a, b) => ['Key lifts', 'Side-view figures', 'Simple figures'].indexOf(a.kind) - ['Key lifts', 'Side-view figures', 'Simple figures'].indexOf(b.kind) || a.name.localeCompare(b.name));
const tpl = fs.readFileSync(here + 'viewer-page.html', 'utf8');
const out = tpl.replace('/*FIG*/', () => fs.readFileSync(here + 'out/fig.js', 'utf8')).replace('/*EX*/', () => JSON.stringify(ex).replace(/</g, '\\u003c'));
fs.writeFileSync(here + 'out/viewer.html', out);
console.log(ex.length, 'exercises', (out.length / 1024).toFixed(0) + ' KB', ex.filter((e) => !e.cues.length).length, 'without cues');
