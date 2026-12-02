/* Open Source PDF — Text & Office tools (batch 4) */
'use strict';

const SA = def => ({ standalone: true, custom: true, min: 0, noRun: true, fields: [], cat: 'text', badge: 'Free', async run() { return []; }, ...def });
const copyBtn = get => h('button', { type: 'button', class: 'btn', onclick: () => navigator.clipboard.writeText(get()).then(() => toast('Copied to clipboard'), () => toast('Copy failed')) }, '📋 Copy');
const dlBtn = (get, name, type = 'text/plain', label) => h('button', { type: 'button', class: 'btn', onclick: () => saveAs(new Blob([get()], { type }), name) }, '⬇ ' + (label || name));
const area = (attrs = {}) => h('textarea', { spellcheck: 'false', style: 'min-height:200px', ...attrs });
const bar = (...kids) => h('div', { class: 'toolbar' }, ...kids);
const pill = (label, fn) => h('button', { type: 'button', class: 'mini', style: 'padding:0 12px;height:34px', onclick: fn }, label);
const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- parsers / serializers ---------- */
function csvDelim(t) { const l = t.split('\n')[0] || ''; const c = { ',': (l.match(/,/g) || []).length, ';': (l.match(/;/g) || []).length, '\t': (l.match(/\t/g) || []).length }; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }
function csvParse(t, d = csvDelim(t)) {
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === d) { r.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; r.push(f); rows.push(r); r = []; f = ''; }
    else f += c;
  }
  if (f !== '' || r.length) { r.push(f); rows.push(r); } return rows.filter(x => x.some(c => c !== ''));
}
const csvCell = v => { v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function jsonToCsv(data) {
  if (!Array.isArray(data)) data = [data]; const keys = []; data.forEach(o => { if (o && typeof o === 'object') Object.keys(o).forEach(k => !keys.includes(k) && keys.push(k)); });
  if (!keys.length) return data.map(csvCell).join('\n');
  return [keys.map(csvCell).join(','), ...data.map(o => keys.map(k => csvCell(o?.[k])).join(','))].join('\n');
}
function csvToJson(t) { const rows = csvParse(t); if (!rows.length) return []; const [hd, ...rest] = rows; return rest.map(r => Object.fromEntries(hd.map((k, i) => { const v = r[i] ?? ''; return [k, /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v]; }))); }
function yamlScalar(v) { if (v === null) return 'null'; if (typeof v !== 'string') return String(v); return /[:#\n\[\]{},&*!|>'"%@`]|^\s|\s$|^(true|false|null|yes|no|~|-?\d)/i.test(v) || v === '' ? JSON.stringify(v) : v; }
function toYaml(v, ind = 0) {
  const pad = '  '.repeat(ind), isObj = x => x && typeof x === 'object';
  if (Array.isArray(v)) return v.length ? v.map(x => isObj(x) && Object.keys(x).length ? pad + '-\n' + toYaml(x, ind + 1) : pad + '- ' + (isObj(x) ? (Array.isArray(x) ? '[]' : '{}') : yamlScalar(x))).join('\n') : pad + '[]';
  if (isObj(v)) { const ks = Object.keys(v); return ks.length ? ks.map(k => isObj(v[k]) && Object.keys(v[k]).length ? `${pad}${yamlScalar(k)}:\n${toYaml(v[k], ind + 1)}` : `${pad}${yamlScalar(k)}: ${isObj(v[k]) ? (Array.isArray(v[k]) ? '[]' : '{}') : yamlScalar(v[k])}`).join('\n') : pad + '{}'; }
  return pad + yamlScalar(v);
}
const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;

/* ---------- simple multi-page PDF writer ---------- */
class PdfW {
  constructor(doc, { size = PAGE_SIZES.a4, margin = 48 } = {}) { this.doc = doc; this.size = size; this.m = margin; this.newPage(); }
  newPage() { this.page = this.doc.addPage(this.size); this.y = this.size[1] - this.m; }
  ensure(hh) { if (this.y - hh < this.m) this.newPage(); }
  wrap(text, font, size, maxW) {
    const out = [];
    for (const para of safeText(font, text).split('\n')) {
      if (!para.trim()) { out.push(''); continue; } let cur = '';
      for (const w of para.split(/\s+/)) { const t = cur ? cur + ' ' + w : w; if (font.widthOfTextAtSize(t, size) <= maxW || !cur) cur = t; else { out.push(cur); cur = w; } }
      out.push(cur);
    }
    return out;
  }
  text(str, { font, size = 10.5, color = PDFLib.rgb(.12, .12, .14), x = this.m, maxW, lead = 1.35, after = 0, align = 'left' } = {}) {
    maxW ??= this.size[0] - this.m - x;
    for (const l of this.wrap(str, font, size, maxW)) {
      this.ensure(size * lead); this.y -= size;
      if (l) { const w = font.widthOfTextAtSize(l, size); this.page.drawText(l, { x: align === 'right' ? x + maxW - w : x, y: this.y, size, font, color }); }
      this.y -= size * (lead - 1);
    }
    this.y -= after;
  }
  rule(color = PDFLib.rgb(.8, .8, .84), gap = 6) { this.y -= gap; this.page.drawLine({ start: { x: this.m, y: this.y }, end: { x: this.size[0] - this.m, y: this.y }, thickness: .8, color }); this.y -= gap; }
}
const hexSafe = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;

TOOLS.push(
/* ===================================================================== */
SA({
  id: 'word-counter', name: 'Word & Character Counter', icon: '🔢',
  desc: 'Live word, character, sentence and paragraph counts with reading time and top keywords. Paste text or open a TXT/PDF file.',
  async ui(ctx, root) {
    const ta = area({ placeholder: 'Type or paste your text here…', style: 'min-height:240px', oninput: update }), grid = h('div', { class: 'row2' }), kw = h('div', { class: 'help' });
    const file = h('input', { type: 'file', accept: '.txt,.md,.pdf,text/plain,application/pdf', onchange: async e => { const f = e.target.files[0]; if (!f) return; ta.value = f.name.toLowerCase().endsWith('.pdf') ? (await pagesText(new Item(f), () => {})).pages.map(p => p.join('\n')).join('\n\n') : await f.text(); update(); } });
    function update() {
      const t = ta.value, words = (t.match(/\S+/g) || []).length, st = [['Words', words], ['Characters', t.length], ['No spaces', t.replace(/\s/g, '').length], ['Sentences', (t.match(/[^.!?]+[.!?]+/g) || (t.trim() ? [1] : [])).length],
        ['Paragraphs', t.split(/\n\s*\n/).filter(s => s.trim()).length], ['Lines', t ? t.split('\n').length : 0], ['Reading time', Math.max(words ? 1 : 0, Math.round(words / 230)) + ' min'], ['Speaking time', Math.max(words ? 1 : 0, Math.round(words / 130)) + ' min']];
      grid.replaceChildren(...st.map(([k, v]) => h('div', { class: 'scanres', style: 'margin:0;text-align:center' }, h('div', { style: 'font-size:1.5rem;font-weight:700' }, String(v)), h('div', { class: 'sub' }, k))));
      const f = {}; (t.toLowerCase().match(/[a-zà-ÿ][a-zà-ÿ'-]{2,}/g) || []).filter(w => !STOP.has(w)).forEach(w => f[w] = (f[w] || 0) + 1);
      const top = Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 10); kw.textContent = top.length ? 'Top keywords: ' + top.map(([w, c]) => `${w} (${c})`).join(' · ') : '';
    }
    root.replaceChildren(h('div', { class: 'qr-form' }, ta, bar(file, copyBtn(() => ta.value), pill('Clear', () => { ta.value = ''; update(); })), grid, kw)); update();
  },
}),
SA({
  id: 'case-converter', name: 'Case Converter', icon: '🔠',
  desc: 'UPPERCASE, lowercase, Title Case, camelCase, snake_case, kebab-case and more — one click.',
  async ui(ctx, root) {
    const ta = area({ placeholder: 'Paste text here, then pick a case…' });
    const words = s => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    const small = new Set('a an and as at but by for if in nor of on or the to up via vs'.split(' '));
    const C = {
      'UPPERCASE': s => s.toUpperCase(), 'lowercase': s => s.toLowerCase(),
      'Title Case': s => s.toLowerCase().replace(/\b[\p{L}\p{N}'’]+/gu, (w, i) => i > 0 && small.has(w) ? w : w[0].toUpperCase() + w.slice(1)),
      'Sentence case': s => s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
      'camelCase': s => words(s).map((w, i) => i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()).join(''),
      'PascalCase': s => words(s).map(w => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(''),
      'snake_case': s => words(s).join('_').toLowerCase(), 'kebab-case': s => words(s).join('-').toLowerCase(), 'CONSTANT_CASE': s => words(s).join('_').toUpperCase(),
      'aLtErNaTiNg': s => [...s].map((c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase()).join(''), 'Reverse text': s => [...s].reverse().join(''),
      'URL slug': s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    };
    root.replaceChildren(h('div', { class: 'qr-form' }, ta, bar(...Object.entries(C).map(([k, f]) => pill(k, () => { ta.value = f(ta.value); }))), bar(copyBtn(() => ta.value), dlBtn(() => ta.value, 'text.txt'))));
  },
}),
SA({
  id: 'text-diff', name: 'Text Compare (Diff)', icon: '🆚',
  desc: 'Paste two versions of a text and see exactly what was added or removed — by line or by word.',
  async ui(ctx, root) {
    const a = area({ placeholder: 'Original text', style: 'min-height:170px', oninput: run }), b = area({ placeholder: 'Changed text', style: 'min-height:170px', oninput: run });
    const out = h('div', { class: 'scanres', style: 'white-space:pre-wrap;line-height:1.6;font-family:ui-monospace,Consolas,monospace;font-size:.88rem' }), sum = h('div', { class: 'sub' });
    const mode = h('select', { style: 'width:auto', onchange: run }, h('option', { value: 'line' }, 'Compare by lines'), h('option', { value: 'word' }, 'Compare by words'));
    function run() {
      const m = mode.value, A = m === 'line' ? a.value.split('\n') : a.value.split(/(\s+)/), B = m === 'line' ? b.value.split('\n') : b.value.split(/(\s+)/), ops = lineDiff(A, B);
      let add = 0, del = 0; out.replaceChildren(...ops.map(o => { const s = m === 'line' ? o.s + '\n' : o.s; if (o.t === '+') { add++; return h('span', { style: 'background:rgba(34,197,94,.28)' }, s); } if (o.t === '-') { del++; return h('span', { style: 'background:rgba(239,68,68,.28);text-decoration:line-through' }, s); } return document.createTextNode(s); }));
      sum.textContent = a.value === b.value ? 'Both texts are identical.' : `${add} added · ${del} removed ${m === 'line' ? 'lines' : 'tokens'}`;
    }
    root.replaceChildren(h('div', { class: 'qr-form' }, h('div', { class: 'row2' }, a, b), bar(mode), sum, out)); run();
  },
}),
SA({
  id: 'json-tools', name: 'JSON Formatter & Converter', icon: '🧾',
  desc: 'Format, minify, validate and sort JSON — and convert between JSON, CSV and YAML.',
  async ui(ctx, root) {
    const inp = area({ placeholder: '{"paste":"your JSON or CSV here"}', style: 'min-height:220px' }), out = area({ readonly: true, placeholder: 'Result appears here', style: 'min-height:220px' }), msg = h('div', { class: 'sub' });
    const indent = h('select', { style: 'width:auto' }, h('option', { value: '2' }, '2 spaces'), h('option', { value: '4' }, '4 spaces'), h('option', { value: '\t' }, 'Tab'));
    const go = (fn, ok = 'Done') => () => { try { const r = fn(inp.value); out.value = r; msg.style.color = ''; msg.textContent = '✔ ' + ok; } catch (e) { msg.style.color = 'var(--err)'; msg.textContent = '✖ ' + e.message; } };
    const parse = s => JSON.parse(s), ind = () => indent.value === '\t' ? '\t' : +indent.value;
    root.replaceChildren(h('div', { class: 'qr-form' }, h('div', { class: 'row2' }, inp, out),
      bar(pill('Format', go(s => JSON.stringify(parse(s), null, ind()), 'Formatted')), indent, pill('Minify', go(s => JSON.stringify(parse(s)), 'Minified')), pill('Sort keys', go(s => JSON.stringify(sortKeys(parse(s)), null, ind()), 'Keys sorted')), pill('Validate', go(s => { parse(s); return inp.value; }, 'Valid JSON'))),
      bar(pill('JSON → CSV', go(s => jsonToCsv(parse(s)), 'Converted to CSV')), pill('CSV → JSON', go(s => JSON.stringify(csvToJson(s), null, ind()), 'Converted to JSON')), pill('JSON → YAML', go(s => toYaml(parse(s)), 'Converted to YAML'))),
      msg, bar(copyBtn(() => out.value), dlBtn(() => out.value, 'result.txt'), pill('⇧ Use result as input', () => { inp.value = out.value; }))));
  },
}),
SA({
  id: 'text-cleaner', name: 'Text Cleaner & Line Tools', icon: '🧽',
  desc: 'Remove duplicate or blank lines, sort, trim, fix broken line breaks from PDFs, extract e-mails, links or numbers.',
  async ui(ctx, root) {
    const ta = area({ placeholder: 'Paste text here…', style: 'min-height:260px' }), info = h('div', { class: 'sub' }); let prev = '';
    const apply = fn => () => { prev = ta.value; ta.value = fn(ta.value); stat(); }, stat = () => { info.textContent = `${ta.value ? ta.value.split('\n').length : 0} lines · ${ta.value.length} characters`; };
    ta.addEventListener('input', stat);
    const uniq = s => [...new Set(s.split('\n'))].join('\n'), ex = rx => s => [...new Set(s.match(rx) || [])].join('\n');
    const ops = {
      'Trim lines': s => s.split('\n').map(l => l.trim()).join('\n'), 'Remove blank lines': s => s.split('\n').filter(l => l.trim()).join('\n'), 'Remove duplicate lines': uniq,
      'Sort A→Z': s => s.split('\n').sort((a, b) => a.localeCompare(b)).join('\n'), 'Sort Z→A': s => s.split('\n').sort((a, b) => b.localeCompare(a)).join('\n'), 'Reverse lines': s => s.split('\n').reverse().join('\n'),
      'Shuffle lines': s => { const a = s.split('\n'); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.join('\n'); },
      'Number lines': s => s.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n'), 'Collapse spaces': s => s.replace(/[ \t]+/g, ' '), 'Join into one line': s => s.replace(/\s*\n\s*/g, ' ').trim(),
      'Fix PDF line breaks': s => s.replace(/(\w)-\n(\w)/g, '$1$2').replace(/([^\n])\n(?!\n)/g, '$1 ').replace(/ {2,}/g, ' '),
      'Extract e-mails': ex(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g), 'Extract links': ex(/https?:\/\/[^\s<>"')]+/g), 'Extract numbers': ex(/-?\d+(?:[.,]\d+)?/g),
    };
    root.replaceChildren(h('div', { class: 'qr-form' }, ta, bar(...Object.entries(ops).map(([k, f]) => pill(k, apply(f)))), info, bar(pill('↶ Undo', () => { [ta.value, prev] = [prev, ta.value]; stat(); }), copyBtn(() => ta.value), dlBtn(() => ta.value, 'cleaned.txt')))); stat();
  },
}),
SA({
  id: 'encoder', name: 'Encoder / Decoder', icon: '🔐',
  desc: 'Base64, URL, HTML entities and hex — encode and decode text instantly (UTF-8 safe).',
  async ui(ctx, root) {
    const inp = area({ placeholder: 'Input', style: 'min-height:140px' }), out = area({ readonly: true, placeholder: 'Output', style: 'min-height:140px' }), msg = h('div', { class: 'sub' });
    const u8 = s => new TextEncoder().encode(s), b64e = s => btoa(String.fromCharCode(...u8(s))), b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
    const ent = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    const P = [['Base64', b64e, b64d], ['URL', encodeURIComponent, decodeURIComponent], ['HTML', s => s.replace(/[&<>"']/g, c => ent[c]), s => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent],
      ['Hex', s => [...u8(s)].map(b => b.toString(16).padStart(2, '0')).join(' '), s => new TextDecoder().decode(Uint8Array.from(s.trim().split(/\s+/), h2 => parseInt(h2, 16)))]];
    const go = fn => () => { try { out.value = fn(inp.value); msg.textContent = ''; } catch { msg.textContent = '✖ Could not process this input.'; } };
    root.replaceChildren(h('div', { class: 'qr-form' }, h('div', { class: 'row2' }, inp, out), ...P.map(([n, e, d]) => bar(h('b', { style: 'width:70px' }, n), pill('Encode', go(e)), pill('Decode', go(d)))), msg, bar(copyBtn(() => out.value), pill('⇧ Use output as input', () => { inp.value = out.value; }))));
  },
}),
SA({
  id: 'password-generator', name: 'Password Generator', icon: '🗝️', badge: 'Secure',
  desc: 'Create strong random passwords with your browser’s cryptographic random generator. Nothing is sent anywhere.',
  async ui(ctx, root) {
    const o = { len: 20, up: true, low: true, dig: true, sym: true, amb: false, n: 5 }, list = h('div'), meter = h('div', { class: 'sub' });
    const rnd = max => { const lim = Math.floor(0x100000000 / max) * max, a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % max; };
    function gen() {
      let set = ''; if (o.up) set += 'ABCDEFGHJKLMNPQRSTUVWXYZ' + (o.amb ? 'IO' : ''); if (o.low) set += 'abcdefghijkmnopqrstuvwxyz' + (o.amb ? 'l' : ''); if (o.dig) set += '23456789' + (o.amb ? '01' : ''); if (o.sym) set += '!@#$%^&*()-_=+[]{};:,.?';
      if (!set) { list.replaceChildren(h('div', { class: 'warn' }, 'Select at least one character type.')); return; }
      const bits = Math.round(o.len * Math.log2(set.length)); meter.textContent = `Strength ≈ ${bits} bits — ${bits < 50 ? 'weak' : bits < 80 ? 'good' : bits < 110 ? 'strong' : 'excellent'}`;
      list.replaceChildren(...Array.from({ length: o.n }, () => { const p = Array.from({ length: o.len }, () => set[rnd(set.length)]).join(''); return h('div', { class: 'scanres', style: 'margin:6px 0;display:flex;justify-content:space-between;gap:10px;align-items:center;font-family:ui-monospace,Consolas,monospace' }, h('span', {}, p), copyBtn(() => p)); }));
    }
    const chk = (k, l) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o[k], onchange: e => { o[k] = e.target.checked; gen(); } }), l);
    root.replaceChildren(h('div', { class: 'qr-form' }, ctl('Length: ' + o.len, h('input', { type: 'range', min: 6, max: 64, value: o.len, oninput: e => { o.len = +e.target.value; e.target.previousSibling.textContent = 'Length: ' + o.len; gen(); } })),
      h('div', { class: 'row2' }, chk('up', 'A–Z'), chk('low', 'a–z'), chk('dig', '0–9'), chk('sym', 'Symbols'), chk('amb', 'Allow look-alikes (O, 0, l, 1)')), meter, list, bar(pill('🔄 Generate new', gen)))); gen();
  },
}),
SA({
  id: 'read-aloud', name: 'Read Aloud (Text to Speech)', icon: '🔊',
  desc: 'Have your device read text or a PDF out loud with a voice, speed and pitch you choose. Great for proof-reading and accessibility.',
  async ui(ctx, root) {
    if (!('speechSynthesis' in window)) { root.replaceChildren(h('p', { class: 'warn' }, 'Your browser does not support speech synthesis.')); return; }
    const ta = area({ placeholder: 'Paste text here, or open a TXT / PDF file…', style: 'min-height:200px' }), vSel = h('select'), rate = h('input', { type: 'range', min: .5, max: 2, step: .1, value: 1 }), pitch = h('input', { type: 'range', min: .5, max: 2, step: .1, value: 1 });
    const prog = h('div', { class: 'bar' }, h('i')), file = h('input', { type: 'file', accept: '.txt,.md,.pdf', onchange: async e => { const f = e.target.files[0]; if (!f) return; ta.value = /\.pdf$/i.test(f.name) ? (await pagesText(new Item(f), () => {})).pages.map(p => p.join(' ')).join('\n\n') : await f.text(); } });
    const fill = () => { const v = speechSynthesis.getVoices(); vSel.replaceChildren(...v.map((x, i) => h('option', { value: i, selected: x.default }, `${x.name} (${x.lang})`))); }; fill(); speechSynthesis.onvoiceschanged = fill;
    let chunks = [], idx = 0, active = false;
    const stop = () => { active = false; speechSynthesis.cancel(); prog.firstChild.style.width = '0'; }; window.addEventListener('hashchange', stop, { once: true });
    function next() {
      if (!active || idx >= chunks.length) { active = false; prog.firstChild.style.width = idx >= chunks.length ? '100%' : '0'; return; }
      const u = new SpeechSynthesisUtterance(chunks[idx]), v = speechSynthesis.getVoices()[+vSel.value]; if (v) { u.voice = v; u.lang = v.lang; } u.rate = +rate.value; u.pitch = +pitch.value;
      u.onend = () => { idx++; prog.firstChild.style.width = (idx / chunks.length * 100) + '%'; next(); }; u.onerror = () => { active = false; }; speechSynthesis.speak(u);
    }
    const play = () => { stop(); const t = ta.value.replace(/\s+/g, ' ').trim(); if (!t) return toast('Add some text first'); chunks = t.match(/[^.!?。]+[.!?。]*\s*/g).reduce((a, s) => { if (a.length && a[a.length - 1].length + s.length < 220) a[a.length - 1] += s; else a.push(s); return a; }, []); idx = 0; active = true; next(); };
    root.replaceChildren(h('div', { class: 'qr-form' }, ta, bar(file), h('div', { class: 'row2' }, ctl('Voice', vSel), ctl('Speed', rate), ctl('Pitch', pitch)), prog, bar(h('button', { type: 'button', class: 'btn primary', onclick: play }, '▶ Play'), pill('⏸ Pause', () => speechSynthesis.pause()), pill('⏯ Resume', () => speechSynthesis.resume()), pill('⏹ Stop', stop))));
  },
}),
SA({
  id: 'markdown-editor', name: 'Markdown Editor', icon: '✍️',
  desc: 'Write Markdown with a live preview. Export to PDF, HTML or .md — or copy the HTML.',
  async ui(ctx, root) {
    const ta = area({ style: 'min-height:420px', oninput: debounce(render, 80) }); ta.value = '# My document\n\nStart typing **Markdown** on the left.\n\n## Features\n\n- Live preview\n- Tables, lists, code\n- Export to PDF\n\n| Tool | Cost |\n|---|---|\n| Open Source PDF | Free |\n\n> Everything stays in your browser.\n';
    const prev = h('div', { class: 'osp-doc', style: 'background:#fff;color:#111;border-radius:12px;padding:20px;min-height:420px;overflow:auto;border:1px solid var(--line)' }); const sty = h('style'); sty.textContent = DOC_CSS;
    const html = () => cleanHtml(mdToHtml(ta.value)); function render() { prev.innerHTML = html(); } render();
    const busy = async (fn, b) => { try { await fn(); } catch (e) { toast(e.message); } };
    root.replaceChildren(sty, h('div', { class: 'qr-form' }, bar(
      h('button', { type: 'button', class: 'btn primary', onclick: () => busy(async () => saveAs(await htmlToPdfImage(html(), {}), 'document.pdf')) }, '⬇ PDF (image)'), pill('🖨 PDF (selectable text)', () => htmlToPdfPrint(html())), dlBtn(() => ta.value, 'document.md', 'text/markdown', '.md'), dlBtn(() => `<!doctype html><meta charset="utf-8"><style>${DOC_CSS}</style><div class="osp-doc">${html()}</div>`, 'document.html', 'text/html', '.html'), copyBtn(html)),
      h('div', { class: 'row2', style: 'grid-template-columns:repeat(auto-fit,minmax(280px,1fr))' }, ta, prev)));
  },
}),
SA({
  id: 'invoice-maker', name: 'Invoice Generator', icon: '🧾', noRun: false, cta: '⬇ Create invoice PDF',
  desc: 'Create a professional invoice in a minute — line items, tax, discount, your logo — and download a clean PDF with selectable text.',
  async ui(ctx, root) {
    const S = ctx.state; S.v = { color: '#4f46e5', cur: 'USD', no: 'INV-001', date: new Date().toISOString().slice(0, 10), due: '', from: '', to: '', tax: 0, disc: 0, notes: 'Thank you for your business!', logo: null };
    S.items = [{ d: 'Design services', q: 1, p: 500 }]; S.get = () => S.v;
    const tot = h('div', { class: 'scanres', style: 'text-align:right;margin:0' }), rows = h('div', { style: 'display:grid;gap:8px' });
    const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: S.v.cur, currencyDisplay: ['USD', 'EUR', 'GBP', 'JPY'].includes(S.v.cur) ? 'symbol' : 'code' }).format(n).replace(/ /g, ' ');
    S.calc = () => { const sub = S.items.reduce((a, i) => a + (+i.q || 0) * (+i.p || 0), 0), disc = sub * (+S.v.disc || 0) / 100, tx = (sub - disc) * (+S.v.tax || 0) / 100; return { sub, disc, tx, total: sub - disc + tx }; };
    S.money = money;
    const totals = () => { const c = S.calc(); tot.innerHTML = ''; tot.append(h('div', {}, 'Subtotal: ' + money(c.sub)), c.disc ? h('div', {}, `Discount: −${money(c.disc)}`) : '', c.tx ? h('div', {}, `Tax: ${money(c.tx)}`) : '', h('div', { style: 'font-size:1.3rem;font-weight:700;margin-top:4px' }, 'Total: ' + money(c.total))); };
    const drawRows = () => { rows.replaceChildren(...S.items.map((it, i) => h('div', { style: 'display:grid;grid-template-columns:1fr 70px 100px auto;gap:6px;align-items:center' },
      h('input', { type: 'text', value: it.d, placeholder: 'Description', oninput: e => { it.d = e.target.value; } }), h('input', { type: 'number', value: it.q, min: 0, step: 'any', title: 'Qty', oninput: e => { it.q = e.target.value; totals(); } }), h('input', { type: 'number', value: it.p, min: 0, step: 'any', title: 'Unit price', oninput: e => { it.p = e.target.value; totals(); } }),
      h('button', { type: 'button', class: 'mini', title: 'Remove', onclick: () => { S.items.splice(i, 1); drawRows(); totals(); } }, '✕')))); };
    const f = (k, l, type = 'text', ex = {}) => ctl(l, h(type === 'textarea' ? 'textarea' : 'input', { type: type === 'textarea' ? null : type, value: S.v[k] ?? '', ...(type === 'textarea' ? { style: 'min-height:80px;font-family:inherit' } : {}), ...ex, oninput: e => { S.v[k] = e.target.value; totals(); } }, type === 'textarea' ? S.v[k] : null));
    const logo = h('input', { type: 'file', accept: 'image/*', onchange: async e => { const fl = e.target.files[0]; S.v.logo = fl ? await fileToPngBytes(fl) : null; } });
    root.replaceChildren(h('div', { class: 'qr-form' },
      h('div', { class: 'row2' }, f('no', 'Invoice number'), f('date', 'Date', 'date'), f('due', 'Due date', 'date'), ctl('Currency', h('select', { onchange: e => { S.v.cur = e.target.value; totals(); } }, ...['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY', 'SGD', 'AED', 'BRL', 'MXN', 'ZAR'].map(c => h('option', { value: c }, c))))),
      h('div', { class: 'row2' }, f('from', 'From (your name, address, tax ID…)', 'textarea'), f('to', 'Bill to (client name, address…)', 'textarea')),
      h('div', { class: 'field' }, h('label', {}, 'Items — description · qty · unit price'), rows, bar(pill('＋ Add item', () => { S.items.push({ d: '', q: 1, p: 0 }); drawRows(); }))),
      h('div', { class: 'row2' }, f('tax', 'Tax (%)', 'number', { min: 0, step: 'any' }), f('disc', 'Discount (%)', 'number', { min: 0, step: 'any' }), ctl('Accent colour', h('input', { type: 'color', value: S.v.color, oninput: e => { S.v.color = e.target.value; } })), ctl('Logo (optional)', logo)),
      f('notes', 'Notes / payment details', 'textarea'), tot)); drawRows(); totals();
  },
  async run({ state: S }) {
    const v = S.v; if (!S.items.some(i => i.d.trim())) throw new Error('Add at least one line item.');
    await lib('pdflib'); const P = PDFLib, doc = await P.PDFDocument.create(), f = await doc.embedFont(P.StandardFonts.Helvetica), b = await doc.embedFont(P.StandardFonts.HelveticaBold), W = new PdfW(doc, { margin: 48 }), M = 48, PW = 595.28, acc = hexRgb(hexSafe(v.color, '#4f46e5')), gray = P.rgb(.4, .4, .45);
    if (v.logo) { const im = await doc.embedPng(v.logo.bytes), k = Math.min(48 / v.logo.h, 160 / v.logo.w); W.page.drawImage(im, { x: M, y: W.y - v.logo.h * k, width: v.logo.w * k, height: v.logo.h * k }); }
    const top = W.y; W.text('INVOICE', { font: b, size: 26, color: acc, x: PW - M - 220, maxW: 220, align: 'right' }); const meta = [['No.', v.no], ['Date', v.date], v.due && ['Due', v.due]].filter(Boolean);
    meta.forEach(([k, val]) => W.text(`${k}  ${val}`, { font: f, size: 10, color: gray, x: PW - M - 220, maxW: 220, align: 'right' })); W.y = Math.min(W.y, top - 70) - 14;
    const y0 = W.y; W.text('FROM', { font: b, size: 8.5, color: gray, maxW: 230 }); W.text(v.from || '—', { font: f, size: 10.5, maxW: 230 }); const yA = W.y; W.y = y0;
    W.text('BILL TO', { font: b, size: 8.5, color: gray, x: PW / 2 + 10, maxW: 230 }); W.text(v.to || '—', { font: f, size: 10.5, x: PW / 2 + 10, maxW: 230 }); W.y = Math.min(W.y, yA) - 20;
    const colQ = PW - M - 200, colP = PW - M - 110, colA = PW - M, hdr = () => { W.ensure(30); W.page.drawRectangle({ x: M, y: W.y - 20, width: PW - 2 * M, height: 22, color: acc }); const t = (s, x, al) => { const w = b.widthOfTextAtSize(s, 9.5); W.page.drawText(s, { x: al ? x - w : x, y: W.y - 14, size: 9.5, font: b, color: P.rgb(1, 1, 1) }); }; t('Description', M + 8); t('Qty', colQ, 1); t('Unit price', colP, 1); t('Amount', colA - 8, 1); W.y -= 26; }; hdr();
    for (const it of S.items.filter(i => i.d.trim() || +i.p)) {
      const lines = W.wrap(it.d, f, 10, colQ - M - 70), hh = Math.max(1, lines.length) * 13.5 + 8; if (W.y - hh < W.m + 120) { W.newPage(); hdr(); }
      lines.forEach((l, i) => W.page.drawText(l, { x: M + 8, y: W.y - 12 - i * 13.5, size: 10, font: f, color: P.rgb(.1, .1, .12) }));
      const rt = (s, x) => { s = safeText(f, s); W.page.drawText(s, { x: x - f.widthOfTextAtSize(s, 10), y: W.y - 12, size: 10, font: f, color: P.rgb(.1, .1, .12) }); };
      rt(String(+it.q || 0), colQ); rt(S.money(+it.p || 0), colP); rt(S.money((+it.q || 0) * (+it.p || 0)), colA - 8);
      W.y -= hh; W.page.drawLine({ start: { x: M, y: W.y + 2 }, end: { x: PW - M, y: W.y + 2 }, thickness: .5, color: P.rgb(.85, .85, .88) });
    }
    const c = S.calc(); W.y -= 8; const line = (l, val, bold) => { W.ensure(22); const fn = bold ? b : f, sz = bold ? 12.5 : 10.5, s = safeText(fn, val); W.page.drawText(l, { x: colP - 70, y: W.y - sz, size: sz, font: fn, color: bold ? acc : gray }); W.page.drawText(s, { x: colA - 8 - fn.widthOfTextAtSize(s, sz), y: W.y - sz, size: sz, font: fn, color: bold ? acc : P.rgb(.1, .1, .12) }); W.y -= sz + 8; };
    line('Subtotal', S.money(c.sub)); if (c.disc) line(`Discount (${+v.disc}%)`, '-' + S.money(c.disc)); if (c.tx) line(`Tax (${+v.tax}%)`, S.money(c.tx)); line('TOTAL', S.money(c.total), true);
    if (v.notes.trim()) { W.y -= 14; W.text('NOTES', { font: b, size: 8.5, color: gray }); W.text(v.notes, { font: f, size: 10 }); }
    return [{ name: `invoice-${(v.no || 'draft').replace(/[^\w-]+/g, '_')}.pdf`, blob: pdfBlob(await doc.save()) }];
  },
}),
SA({
  id: 'resume-maker', name: 'Resume / CV Maker', icon: '📄', noRun: false, cta: '⬇ Create resume PDF',
  desc: 'Fill in a simple form and get a clean, ATS-friendly one-column resume as a PDF with real selectable text. Nothing is stored or uploaded.',
  async ui(ctx, root) {
    const S = ctx.state; S.v = { name: 'Alex Morgan', headline: 'Senior Product Designer', contact: 'alex@example.com · +1 555 123 4567 · New York, NY · linkedin.com/in/alexmorgan', summary: 'Designer with 8+ years of experience shipping accessible, data-informed products used by millions.',
      exp: 'Senior Product Designer — Acme Corp | 2021 – Present\n- Led redesign of the checkout flow, lifting conversion by 18%\n- Built and maintained the company design system\n\nProduct Designer — Globex | 2017 – 2021\n- Shipped 20+ features across web and mobile', edu: 'B.Des, Interaction Design — State University | 2013 – 2017', skills: 'Figma, Prototyping, User research, Design systems, HTML/CSS, Accessibility', extra: '', color: '#1f2937', font: 'Helvetica' };
    const f = (k, l, ta, rows) => ctl(l, h(ta ? 'textarea' : 'input', { ...(ta ? { style: `min-height:${rows || 90}px;font-family:ui-monospace,Consolas,monospace;font-size:.88rem` } : { type: 'text', value: S.v[k] }), oninput: e => { S.v[k] = e.target.value; } }, ta ? S.v[k] : null), ta);
    root.replaceChildren(h('div', { class: 'qr-form' }, h('div', { class: 'row2' }, f('name', 'Full name'), f('headline', 'Headline / job title')), f('contact', 'Contact line (separate with · )'), f('summary', 'Summary', 1, 70),
      f('exp', 'Experience — first line: Title — Company | Dates, then bullet lines starting with “-”. Blank line between jobs.', 1, 170), f('edu', 'Education (same format)', 1, 80), f('skills', 'Skills (comma-separated)'), f('extra', 'Projects / certifications / other (same format, optional)', 1, 90),
      h('div', { class: 'row2' }, ctl('Accent colour', h('input', { type: 'color', value: S.v.color, oninput: e => { S.v.color = e.target.value; } })), ctl('Font', h('select', { onchange: e => { S.v.font = e.target.value; } }, h('option', { value: 'Helvetica' }, 'Helvetica (modern)'), h('option', { value: 'TimesRoman' }, 'Times (classic)'))))));
  },
  async run({ state: S }) {
    const v = S.v; if (!v.name.trim()) throw new Error('Enter your name.');
    await lib('pdflib'); const P = PDFLib, doc = await P.PDFDocument.create(), fam = v.font === 'TimesRoman' ? ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic'] : ['Helvetica', 'HelveticaBold', 'HelveticaOblique'];
    const f = await doc.embedFont(P.StandardFonts[fam[0]]), b = await doc.embedFont(P.StandardFonts[fam[1]]), it = await doc.embedFont(P.StandardFonts[fam[2]]), W = new PdfW(doc, { margin: 50 }), acc = hexRgb(hexSafe(v.color, '#1f2937')), gray = P.rgb(.38, .4, .45);
    W.text(v.name, { font: b, size: 24, color: acc, after: 2 }); if (v.headline) W.text(v.headline, { font: f, size: 12.5, color: gray, after: 2 }); if (v.contact) W.text(v.contact, { font: f, size: 9.5, color: gray });
    const sec = t => { W.y -= 12; W.ensure(40); W.text(t.toUpperCase(), { font: b, size: 10.5, color: acc }); W.rule(acc, 3); };
    const blocks = txt => txt.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).forEach(bl => {
      const [head, ...rest] = bl.split('\n'), [l, r] = head.split('|').map(s => s.trim()); W.ensure(50);
      const sz = 10.8, rw = r ? f.widthOfTextAtSize(safeText(f, r), 9.5) : 0, y = W.y; W.text(l, { font: b, size: sz, maxW: W.size[0] - 2 * W.m - rw - 12 }); const yEnd = W.y;
      if (r) { W.page.drawText(safeText(f, r), { x: W.size[0] - W.m - rw, y: y - sz, size: 9.5, font: it, color: gray }); }
      W.y = yEnd; rest.forEach(line => { line = line.trim(); if (!line) return; if (/^[-•*]\s*/.test(line)) { const y2 = W.y; W.page.drawCircle({ x: W.m + 6, y: y2 - 8, size: 1.5, color: gray }); W.text(line.replace(/^[-•*]\s*/, ''), { font: f, size: 10, x: W.m + 14, lead: 1.4 }); } else W.text(line, { font: f, size: 10, lead: 1.4 }); }); W.y -= 6;
    });
    if (v.summary.trim()) { sec('Summary'); W.text(v.summary, { font: f, size: 10, lead: 1.45 }); }
    if (v.exp.trim()) { sec('Experience'); blocks(v.exp); } if (v.edu.trim()) { sec('Education'); blocks(v.edu); }
    if (v.skills.trim()) { sec('Skills'); W.text(v.skills.split(',').map(s => s.trim()).filter(Boolean).join('  •  '), { font: f, size: 10, lead: 1.5 }); } if (v.extra.trim()) { sec('Additional'); blocks(v.extra); }
    doc.setTitle(v.name + ' — Resume'); doc.setAuthor(v.name);
    return [{ name: v.name.trim().replace(/\s+/g, '-') + '-resume.pdf', blob: pdfBlob(await doc.save()) }];
  },
}),
/* ---------- file based ---------- */
{
  id: 'spreadsheet-convert', name: 'Spreadsheet Converter', cat: 'text', icon: '📊', accept: '.csv,.tsv,.xlsx,.xls,.ods,.json,.txt', badge: 'Free', hint: 'CSV, Excel, ODS or JSON — add one or many files',
  desc: 'Convert between CSV, Excel (.xlsx), OpenDocument (.ods), JSON and HTML tables.',
  fields: [{ key: 'out', label: 'Convert to', type: 'select', default: 'xlsx', options: [['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV'], ['json', 'JSON'], ['html', 'HTML table'], ['ods', 'OpenDocument (.ods)']] }],
  async run({ files, opts }) {
    const X = await lib('xlsx'), f = files[0], isJson = /\.json$/i.test(f.name); let wb;
    if (isJson) { const d = JSON.parse(await f.file.text()); wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(Array.isArray(d) ? d : [d]), 'Sheet1'); } else wb = X.read(await f.bytes(), { type: 'array' });
    const base = baseName(f.name);
    if (opts.out === 'xlsx' || opts.out === 'ods') return [{ name: `${base}.${opts.out}`, blob: new Blob([X.write(wb, { type: 'array', bookType: opts.out })]) }];
    return wb.SheetNames.map((n, i) => {
      const ws = wb.Sheets[n], suffix = wb.SheetNames.length > 1 ? '-' + n.replace(/[^\w-]+/g, '_') : '';
      const txt = opts.out === 'csv' ? X.utils.sheet_to_csv(ws) : opts.out === 'json' ? JSON.stringify(X.utils.sheet_to_json(ws, { defval: '' }), null, 2) : `<!doctype html><meta charset="utf-8"><style>table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}</style>${X.utils.sheet_to_html(ws, { header: '', footer: '' })}`;
      return { name: `${base}${suffix}.${opts.out}`, blob: new Blob([txt], { type: { csv: 'text/csv', json: 'application/json', html: 'text/html' }[opts.out] }) };
    });
  },
},
{
  id: 'word-to-text', name: 'Word to Text / HTML', cat: 'text', icon: '📘', accept: '.docx', badge: 'Free', hint: 'Add .docx files',
  desc: 'Extract the content of Word documents as plain text, clean HTML or Markdown.',
  fields: [{ key: 'out', label: 'Output format', type: 'select', default: 'txt', options: [['txt', 'Plain text (.txt)'], ['html', 'HTML (.html)'], ['md', 'Markdown (.md)']] }],
  async run({ files, opts }) {
    const m = await lib('mammoth'), f = files[0], ab = (await f.bytes()).slice().buffer, base = baseName(f.name); let txt, type = 'text/plain';
    if (opts.out === 'txt') txt = (await m.extractRawText({ arrayBuffer: ab })).value;
    else if (opts.out === 'html') { txt = `<!doctype html><meta charset="utf-8"><title>${esc(base)}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem}</style>${cleanHtml((await m.convertToHtml({ arrayBuffer: ab })).value)}`; type = 'text/html'; }
    else { try { txt = (await m.convertToMarkdown({ arrayBuffer: ab })).value; } catch { throw new Error('Markdown export is not available — try HTML or text.'); } type = 'text/markdown'; }
    return [{ name: `${base}.${opts.out}`, blob: new Blob([txt], { type }) }];
  },
}
);
