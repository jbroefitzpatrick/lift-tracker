// Builds js/mistakes.js from tools/figures/clip-map.json (app exercise to TalkToFit clip, matched by
// hand) and the TalkToFit catalog. Rerun after changing clip-map.json, then rerun pose-ref.mjs.
//   node tools/figures/mistakes-gen.mjs
import fs from 'fs';
import { fileURLToPath } from 'url';
const here = fileURLToPath(new URL('./', import.meta.url)), out = here + '../../js/mistakes.js';
const DATA = 'https://cdn.jsdelivr.net/gh/cihataykas/talktofit-3d-exercises@bb23e63eb1ffb52d192842584e12abadb783ffe4/data';
const cat = await (await fetch(DATA + '/catalog.json')).json();
const lib = Object.fromEntries((Array.isArray(cat) ? cat : cat.exercises).map((e) => [e.id, e]));
const fix = { 'Only half of the way': 'Stops halfway', 'Only half of the way down': 'Stops halfway down', 'Elbows bend, it becomes a pushdown': 'Elbows bend into a pushdown' };
const map = {};
for (const m of Object.entries(JSON.parse(fs.readFileSync(here + 'clip-map.json', 'utf8'))).map(([a, b]) => [null, a, b])) {
  const e = lib[m[2]]; if (!e) { console.error('missing', m[2]); continue; }
  const seen = new Set(), list = [];
  for (const x of e.mistakes) {
    if (x.label === 'Rushing the reps') continue;
    const label = fix[x.label] || x.label;
    if (seen.has(label)) continue; seen.add(label);
    let r = x.region;
    if (r === 'back' && /^Lower back/.test(label)) r = 'lowback';
    if (r === 'back' && /^Upper back/.test(label)) r = 'upback';
    list.push([label, r]);
  }
  if (list.length) map[m[1]] = list;
}
const lines = Object.entries(map).map(([k, v]) => `  '${k}': [${v.map(([l, r]) => `['${l.replace(/'/g, "\\'")}', '${r}']`).join(', ')}],`);
const head = `// Common form mistakes per exercise, listed on the How-to sheet. Each keeps the body region where it
// shows, for a later figure that acts out the mistake.
// Labels and regions come from TalkToFit 3D Exercises (github.com/cihataykas/talktofit-3d-exercises),
// matched to this app's exercises by hand. A few labels are reworded. Generic tempo advice is left out.
//
// MIT License. Copyright (c) 2026 Mustafa Cihat Aykas.
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
// associated documentation files (the "Software"), to deal in the Software without restriction,
// including without limitation the rights to use, copy, modify, merge, publish, distribute,
// sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions: The above copyright notice and this
// permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
// NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
// DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
// OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;
fs.writeFileSync(out, (head + `export const MISTAKES = {\n${lines.join('\n')}\n};\n\nexport const mistakesFor = (id) => MISTAKES[id] || null;\n`).replace(/\n/g, '\r\n'));
console.log(Object.keys(map).length, 'exercises');
