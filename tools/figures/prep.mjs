// Builds out/fig-bundle.js and out/muscles.js for the render pages (kb, kl, strip, strip2, fr2, gd).
// Usage: node tools/figures/prep.mjs   (rerun after every change to js/figure*.js)
import fs from 'fs';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
const here = fileURLToPath(new URL('./', import.meta.url));
fs.mkdirSync(here + 'out', { recursive: true });
execSync(`node "${here}bundle2.mjs" "${here}out/fig-bundle.js" global`);
const { BANK } = await import(new URL('../../js/bank.js', import.meta.url).href);
const MUS = Object.fromEntries(Object.entries(BANK).map(([id, b]) => [id, [b.primary || [], b.secondary || []]]));
fs.writeFileSync(here + 'out/muscles.js', 'window.MUS=' + JSON.stringify(MUS) + ';\n');
console.log('out/fig-bundle.js and out/muscles.js ready');
