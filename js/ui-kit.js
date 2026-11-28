// Shared bits of markup: segmented controls and chip rows. One copy, so every screen draws them
// the same way and a native port has one place to swap them.
// options: { value: label } or [[value, label], ...]. data: extra data-* attributes on each button.
const list = (options) => (Array.isArray(options) ? options : Object.entries(options));
const dataAttrs = (data) => Object.entries(data).map(([k, v]) => ` data-${k}="${v}"`).join('');
const keyAttr = (key) => (key == null ? '' : ` data-k="${key}"`);
const same = (a, b) => String(a ?? '') === String(b);

// One choice of a few, as a segmented control.
export function seg(action, key, options, cur, { label = '', cls = '', data = {} } = {}) {
  return `<div class="segmented${cls ? ` ${cls}` : ''}" role="radiogroup"${label ? ` aria-label="${label}"` : ''}>${list(options).map(([v, l]) => {
    const on = same(cur, v);
    return `<button class="${on ? 'on' : ''}" data-a="${action}"${keyAttr(key)} data-v="${v}"${dataAttrs(data)} role="radio" aria-checked="${on}">${l}</button>`;
  }).join('')}</div>`;
}

// A row of chips: one choice, or several with multi. match compares a current value with an option.
// wrap: false keeps them on one line that scrolls sideways (filters above a list).
export function chips(action, key, options, cur, { multi = false, match = same, data = {}, wrap = true } = {}) {
  return `<div class="chips${wrap ? ' wrap' : ''}">${list(options).map(([v, l]) => {
    const on = multi ? (cur || []).some((c) => match(c, v)) : match(cur, v);
    return `<button class="chip ${on ? 'on' : ''}" data-a="${action}"${keyAttr(key)} data-v="${v}"${multi ? ' data-multi="1"' : ''}${dataAttrs(data)} aria-pressed="${on}">${l}</button>`;
  }).join('')}</div>`;
}
