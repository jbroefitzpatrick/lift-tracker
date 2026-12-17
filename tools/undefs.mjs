// Names a module uses but never declares or imports (likely mistakes after moving code).
import fs from 'node:fs';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
const GLOBALS = new Set(['window', 'document', 'navigator', 'location', 'history', 'console', 'Math', 'Date', 'JSON', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Set', 'Map', 'Promise', 'Error', 'TypeError', 'RegExp', 'Intl', 'isNaN', 'isFinite', 'parseInt', 'parseFloat', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage', 'sessionStorage', 'fetch', 'URL', 'URLSearchParams', 'Blob', 'File', 'FileReader', 'Image', 'Event', 'CustomEvent', 'matchMedia', 'getComputedStyle', 'crypto', 'TextEncoder', 'TextDecoder', 'atob', 'btoa', 'encodeURIComponent', 'decodeURIComponent', 'Infinity', 'NaN', 'undefined', 'globalThis', 'structuredClone', 'alert', 'confirm', 'prompt', 'Notification', 'IntersectionObserver', 'ResizeObserver', 'MutationObserver', 'HTMLElement', 'Element', 'Node', 'AudioContext', 'webkitAudioContext', 'performance', 'queueMicrotask', 'Symbol', 'WeakMap', 'Uint8Array', 'DataView', 'ArrayBuffer', 'Response', 'Request', 'Headers', 'screen', 'arguments']);
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, 'utf8');
  const ast = acorn.parse(src, { ecmaVersion: 2023, sourceType: 'module' });
  const declared = new Set();
  const addPat = (p) => { if (!p) return; if (p.type === 'Identifier') declared.add(p.name); else if (p.type === 'AssignmentPattern') addPat(p.left); else if (p.type === 'RestElement') addPat(p.argument); else if (p.type === 'ArrayPattern') p.elements.forEach(addPat); else if (p.type === 'ObjectPattern') p.properties.forEach((pr) => addPat(pr.type === 'RestElement' ? pr.argument : pr.value)); };
  walk.full(ast, (n) => {
    if (n.type === 'ImportSpecifier' || n.type === 'ImportDefaultSpecifier' || n.type === 'ImportNamespaceSpecifier') declared.add(n.local.name);
    if (n.type === 'VariableDeclarator') addPat(n.id);
    if ((n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ClassDeclaration') && n.id) declared.add(n.id.name);
    if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression') n.params.forEach(addPat);
    if (n.type === 'CatchClause' && n.param) addPat(n.param);
  });
  const bad = new Set();
  walk.fullAncestor(ast, (x, anc) => {
    if (x.type !== 'Identifier') return;
    const p = anc[anc.length - 2];
    if (p && p.type === 'MemberExpression' && p.property === x && !p.computed) return;
    if (p && p.type === 'Property' && p.key === x && !p.computed && !p.shorthand) return;
    if (p && (p.type === 'MethodDefinition' || p.type === 'LabeledStatement' || p.type === 'BreakStatement' || p.type === 'ContinueStatement')) return;
    if (p && (p.type === 'ImportSpecifier' || p.type === 'ExportSpecifier')) return;
    if (!declared.has(x.name) && !GLOBALS.has(x.name)) bad.add(x.name);
  });
  console.log(f.split('/').pop(), bad.size ? [...bad].join(', ') : 'all names resolved');
}
