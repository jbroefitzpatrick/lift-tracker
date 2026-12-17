const t0 = Date.now();
const { LIFT_IDS, getLift } = await import(new URL('../../js/figure-lifts.js', import.meta.url).href);
console.log('import', Date.now() - t0, 'ms');
for (const id of LIFT_IDS) {
  const t = Date.now(); const L = getLift(id); const ch = L.checks(L.frames());
  console.log(`\n== ${L.name} (${Date.now() - t} ms)`);
  for (const c of ch) console.log(`  ${c.ok === true ? 'PASS' : c.ok === false ? 'FAIL' : '    '} ${c.k}: ${c.v}`);
}
console.log('total', Date.now() - t0, 'ms');
