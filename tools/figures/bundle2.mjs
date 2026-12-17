// Bundle the figure modules into one plain script, each module in its own scope.
import fs from 'fs';
const root = process.env.ROOT || new URL('../../js/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const files = ['figure', 'figure-lifts', 'figure-moves', 'figure-side'];
const v = (f) => 'M_' + f.replace(/-/g, '_');
let out = '(function () {\n';
for (const f of files) {
  let src = fs.readFileSync(root + f + '.js', 'utf8');
  const names = [...src.matchAll(/^export (?:const|function|let) (\w+)/gm)].map((m) => m[1]);
  src = src.replace(/^import \{([\s\S]*?)\} from '\.\/([\w-]+)\.js';/gm, (_, list, from) => `const {${list}} = ${v(from)};`);
  src = src.replace(/^export (const|function|let) /gm, '$1 ');
  out += `const ${v(f)} = (function () {\n${src}\nreturn { ${names.join(', ')} };\n})();\n`;
}
out += `return Object.assign({}, ${files.map(v).join(', ')});\n})()`;
fs.writeFileSync(process.argv[2], process.argv[3] === 'global' ? 'window.FIG = ' + out + ';\n' : out);
