// Every piece of text the app shows, as a spreadsheet you can edit, and a way to put your edits back.
//
//   node tools/copy.mjs export   writes docs/copy.csv (open it in Excel, Numbers or Google Sheets)
//   node tools/copy.mjs apply    writes each row's "New text" into the code, then exports again
//
// In the sheet, fill in "New text" on any row you want to change and leave the rest blank. Values the
// app fills in (a weight, a day, a name) show as {1}, {2} and so on: keep each one somewhere in your
// new text. Save as CSV (in Excel: "CSV UTF-8"). One row covers every place that exact text appears
// in that file. Exercise names, foods, form cues and study citations are data, not copy, so they're
// not in the sheet. The Review column holds notes on lines worth a look; export keeps it, and keeps
// any New text you haven't applied yet, as long as that line's text hasn't changed.
// First time: run `npm install` in tools/.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const acorn = require('acorn');
const walk = require('acorn-walk');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const CSV = path.join(ROOT, 'docs', 'copy.csv');
const SKIP = new Set(['bank.js', 'bank-extra.js', 'foods.js', 'exercise-info.js', 'exercise-info-extra.js', 'exercise-rank.js', 'test-sample.js', 'science.js', 'qr.js', 'crypto.js', 'icons.js', 'brand.js', 'body.js', 'drag.js', 'swipe.js', 'gestures.js', 'morph.js', 'chart.js', 'trophy-art.js', 'import-apps.js', 'import-fitbod.js', 'import-activities.js']);
const COLUMNS = ['Review', 'Screen', 'Where in the code', 'What it is', 'Text', 'New text', 'File'];
const rowKey = (r) => `${String(r.File || '').split(':')[0]}\u0000${r.Text}`;

// Which part of the app a file draws.
const SCREENS = {
  'app.js': 'Across the app', 'screen-workout.js': 'Train', 'ui-train.js': 'Train', 'screen-plan.js': 'Plan', 'ui-plantools.js': 'Plan: tools',
  'screen-builder.js': 'Plan builder', 'builder.js': 'Plan builder', 'sport.js': 'Plan builder: sport', 'activities.js': 'Plan builder: activities',
  'screen-progress.js': 'Progress', 'ui-goals.js': 'Progress: goals', 'big-goal.js': 'Progress: goals', 'ui-streak.js': 'Progress: streak', 'streak.js': 'Progress: streak',
  'ui-food.js': 'Food', 'nutrition.js': 'Food', 'ui-people.js': 'People', 'card.js': 'People', 'post-highlight.js': 'People', 'trophies.js': 'People: trophies',
  'ui-account.js': 'Settings: account', 'account.js': 'Settings: account', 'sync.js': 'Settings: account', 'ui-cloud.js': 'Settings: backup', 'cloud.js': 'Settings: backup',
  'store.js': 'Saving and backups', 'ui-extra.js': 'Exercise info, gyms and backups', 'ui-event.js': 'Plan: race or meet', 'event-plan.js': 'Plan: race or meet',
  'ui-year.js': 'Plan: year', 'year.js': 'Plan: year', 'ui-pain.js': 'Recovery: pain', 'pain.js': 'Recovery: pain', 'recovery.js': 'Recovery', 'fatigue.js': 'Recovery',
  'ui-focus.js': 'Plan: focus lifts', 'blocks.js': 'Plan: blocks', 'ui-exercise.js': 'Exercise editor', 'engine.js': 'Workout targets', 'conditioning.js': 'Cardio and conditioning',
  'cardio.js': 'Cardio and conditioning', 'cardio-bank.js': 'Cardio and conditioning', 'health.js': 'Apple Health', 'tour.js': 'First-run tour', 'programs.js': 'Ready-made plans',
  'maxes.js': 'Max test', 'records.js': 'Records', 'review.js': 'Weekly review', 'week.js': 'Adjust week', 'week-shape.js': 'Adjust week', 'warmcool.js': 'Warm-up and cool-down',
  'core.js': 'Core', 'variety.js': 'Variety', 'goals.js': 'Muscle goals', 'push.js': 'Notifications', 'import-apps.js': 'Imports', 'import-fitbod.js': 'Imports',
  'import-activities.js': 'Imports', 'gym.js': 'Gyms and plates', 'equipment.js': 'Gyms and plates', 'units.js': 'Units', 'plan.js': 'Exercise types',
  'estimate.js': 'Estimated maxes', 'lift-metrics.js': 'Estimated maxes', 'tuning.js': 'Estimated maxes', 'groups.js': 'Muscle groups', 'ui-kit.js': 'Shared controls',
};

// ---------- Reading the code ----------

const clean = (s) => s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
// Code that lives in strings: CSS, selectors, headers.
const isCode = (t) => /cubic-bezier|\d(px|ms)\b|\d\.\d+s\b|^Bearer |^[#.[][\w-]|\[data-|:(hover|focus|not)\(|^[a-z-]+:\s?[\w#-]|;[a-z-]+:|^[\w-]+=|:\/\/|^#\{/.test(t);
const isText = (t) => !isCode(t) && t.length >= 2 && /[A-Za-z]{2}/.test(t.replace(/\{\d+\}/g, '')) && !/^[\w.#:\-[\]="'>*,()/{}]+$/.test(t) && !/^(https?:|data:|#[0-9a-f]{3,8}$|[a-z]+(-[a-z]+)+$)/i.test(t);

// What a run of text is, from the tag around it.
function kindFromTag(tag) {
  const cls = (tag.match(/class="([^"]*)"/) || [, ''])[1];
  const name = (tag.match(/^<\s*([a-z0-9]+)/i) || [, ''])[1].toLowerCase();
  if (/help-text/.test(cls)) return 'Help text (behind ?)';
  if (/pick-sub|opt-sub|bld-opt-sub|sub\b|subtitle/.test(cls)) return 'Subtitle under a title';
  if (/flag|notice|banner|warn/.test(cls)) return 'Notice';
  if (name === 'h1') return 'Screen title';
  if (name === 'h2') return 'Sheet or section title';
  if (name === 'h3' || /sheet-h|group-title/.test(cls)) return 'Heading';
  if (name === 'button' || name === 'a' || /btn|chip|list-row|mini/.test(cls)) return 'Button or row';
  if (name === 'option') return 'Menu option';
  if (name === 'label' || name === 'span' && /field/.test(tag)) return 'Label';
  if (name === 'b' || name === 'strong') return 'Bold text';
  if (name === 'p' || name === 'li') return 'Paragraph';
  return 'Text';
}
// What a plain string is, from the code around it.
function kindFromCode(parents) {
  for (let i = parents.length - 2; i >= 0; i--) {
    const p = parents[i];
    if (p.type === 'CallExpression' || p.type === 'NewExpression') {
      const c = p.callee; const n = c.type === 'MemberExpression' ? c.property.name : c.name;
      if (n === 'toast') return 'Pop-up message (toast)';
      if (n === 'ask' || n === 'confirm') return 'Confirmation question';
      if (n === 'Error') return 'Error message';
      if (n === 'push' || n === 'unshift') return 'Message';
      if (n === 'openSheet') return 'Sheet content';
    }
    if (p.type === 'Property' && p.key) {
      const k = p.key.name || p.key.value;
      if (/^(name|label|short|title)$/.test(k)) return 'Option name';
      if (/^(desc|sub|fit|eg|line|head|body|help|hint)$/.test(k)) return 'Option description';
      if (k === 't') return 'Explanation';
      if (k === 'text' || k === 'msg') return 'Message';
      if (k === 'note') return 'Exercise note';
      return 'Text';
    }
  }
  return 'Text';
}
// The function or action this text belongs to, for finding it in the code.
function whereFrom(parents) {
  for (let i = parents.length - 2; i >= 0; i--) {
    const p = parents[i];
    if (p.type === 'Property' && p.key && /^['"]?[a-z]+(-[a-z0-9]+)+/.test(p.key.value || '')) return `action ${p.key.value}`;
    if (p.type === 'FunctionDeclaration' && p.id) return p.id.name;
    if (p.type === 'VariableDeclarator' && p.id?.name && /Function/.test(p.init?.type || '')) return p.id.name;
    if (p.type === 'Property' && p.key?.name && /Function/.test(p.value?.type || '')) return p.key.name;
  }
  return '';
}

function scan() {
  const rows = new Map(); // file + text -> row
  for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((x) => x.endsWith('.js') && !SKIP.has(x)).sort()) {
    const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
    const add = (text, kind, node, parents) => {
      if (!isText(text)) return;
      const key = `${f}\u0000${text}`;
      if (rows.has(key)) return;
      rows.set(key, { Screen: SCREENS[f] || 'Other', 'Where in the code': whereFrom(parents), 'What it is': kind, Text: text, 'New text': '', File: `js/${f}:${node.loc.start.line}` });
    };
    walk.fullAncestor(ast, (node, _s, parents) => {
      let raw;
      if (node.type === 'Literal' && typeof node.value === 'string') raw = node.value;
      else if (node.type === 'TemplateLiteral') { let n = 0; raw = node.quasis.map((q) => q.value.cooked ?? '').reduce((a, q, i) => (i ? `${a}{${++n}}${q}` : q), ''); }
      else return;
      if (parents.some((p) => p.type === 'ImportDeclaration' || p.type === 'ExportNamedDeclaration' && p.source)) return;
      const hasTags = /<[a-z!/]/i.test(raw);
      if (!hasTags) { add(clean(raw), kindFromCode(parents), node, parents); return; }
      // Markup: each run of text between tags, labelled by its tag; plus visible attribute text.
      const parts = raw.split(/(<[^>]*>)/);
      let tag = '';
      for (const part of parts) {
        if (part.startsWith('<')) {
          if (!part.startsWith('</')) tag = part;
          for (const [, attr, v] of part.matchAll(/(placeholder|aria-label|title|alt)="([^"]*)"/g)) add(clean(v), attr === 'placeholder' ? 'Field placeholder (gray hint)' : 'Screen-reader label', node, parents);
          continue;
        }
        add(clean(part), kindFromTag(tag), node, parents);
      }
    });
  }
  // A template's runs of text keep their own {n} numbering inside the run.
  return [...rows.values()].map((r) => { let n = 0; return { ...r, Text: r.Text.replace(/\{\d+\}/g, () => `{${++n}}`) }; });
}

// ---------- CSV ----------

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
function writeCsv(rows) {
  fs.mkdirSync(path.dirname(CSV), { recursive: true });
  const lines = [COLUMNS.map(esc).join(','), ...rows.map((r) => COLUMNS.map((c) => esc(r[c])).join(','))];
  fs.writeFileSync(CSV, `\ufeff${lines.join('\r\n')}\r\n`);
}
function readCsv() {
  const s = fs.readFileSync(CSV, 'utf8').replace(/^\ufeff/, '');
  const out = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) out.push(row); row = []; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  const head = out.shift();
  return out.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
// A fresh export that keeps Review notes and unapplied New text from the sheet already on disk.
// applied: keys of rows just written into the code, whose New text is done with.
function exportMerged(applied = new Set()) {
  const old = new Map(fs.existsSync(CSV) ? readCsv().map((r) => [rowKey(r), r]) : []);
  const rows = scan();
  for (const r of rows) {
    const o = old.get(rowKey(r));
    if (!o) continue;
    r.Review = o.Review || '';
    if (!applied.has(rowKey(r))) r['New text'] = o['New text'] || '';
  }
  writeCsv(rows);
  return rows;
}

// ---------- Applying edits ----------

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function pattern(text) {
  // Text as the code may spell it: ${...} for each value, flexible spaces, escaped quotes, &amp;.
  return text.split(/(\{\d+\})/).map((p) => (/^\{\d+\}$/.test(p) ? '(\\$\\{(?:[^{}]|\\{[^{}]*\\})*\\})'
    : reEsc(p).replace(/\s+/g, '\\s+').replace(/'/g, "(?:\\\\'|&#39;|')").replace(/"/g, '(?:\\\\"|&quot;|")').replace(/&/g, '(?:&amp;|&)'))).join('');
}
function apply() {
  const rows = readCsv().filter((r) => (r['New text'] || '').trim());
  if (!rows.length) return console.log('No rows have New text. Nothing to do.');
  let done = 0; const failed = []; const applied = new Set();
  const fail = (r, why) => { failed.push(`${r.File}: ${why}`); };
  for (const r of rows) {
    const file = path.join(ROOT, (r.File || '').split(':')[0]);
    const want = r['New text'].trim();
    const slots = (t) => (t.match(/\{\d+\}/g) || []).sort().join();
    if (slots(r.Text) !== slots(want)) { fail(r, `keep the same {n} values (${slots(r.Text) || 'none'})`); continue; }
    if (!fs.existsSync(file)) { fail(r, 'file not found'); continue; }
    let src = fs.readFileSync(file, 'utf8');
    const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
    const literals = [];
    walk.full(ast, (n) => { if ((n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral') literals.push(n); });
    const re = new RegExp(pattern(r.Text), 'g');
    const hits = [];
    for (const m of src.matchAll(re)) {
      const lit = literals.find((n) => n.start < m.index && n.end > m.index + m[0].length);
      if (lit) hits.push({ m, lit });
    }
    if (!hits.length) { fail(r, 'text not found (changed since the export?)'); continue; }
    for (const { m, lit } of hits.reverse()) {
      const values = m.slice(1); // the ${...} parts, in order
      const quote = lit.type === 'TemplateLiteral' ? '`' : src[lit.start];
      const escText = (t) => (quote === '`' ? t.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') : t.replace(/\\/g, '\\\\').replace(new RegExp(quote, 'g'), `\\${quote}`));
      const out = want.split(/(\{\d+\})/).map((p) => { const k = /^\{(\d+)\}$/.exec(p); return k ? values[+k[1] - 1] : escText(p); }).join('');
      src = src.slice(0, m.index) + out + src.slice(m.index + m[0].length);
    }
    fs.writeFileSync(file, src);
    applied.add(rowKey(r));
    done++;
  }
  console.log(`Applied ${done} of ${rows.length} rows.`);
  for (const f of failed) console.log('  Not applied: ' + f);
  // Export again: applied rows now show their new text; rows that failed keep what you typed.
  exportMerged(applied);
  console.log(`docs/copy.csv exported again.${failed.length ? ' Rows that failed still have your New text.' : ''}`);
}

const cmd = process.argv[2];
if (cmd === 'export') { const rows = exportMerged(); console.log(`docs/copy.csv: ${rows.length} rows, ${rows.filter((r) => r.Review).length} with a review note.`); }
else if (cmd === 'apply') apply();
else console.log('Usage: node tools/copy.mjs export | apply');
