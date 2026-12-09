/* Open Source PDF — batch 6: visual tools (sign, crop, forms, tables, scanner), bookmarks, links, viewer, EPUB, data extraction */
'use strict';

/* ---------- shared: interactive page preview (rect / point picking, overlay drawing, zoom, paging) ---------- */
async function pageViewer(item, { mode = 'none', maxW = 740, overlay, onRect, onPoint, onPage, zoomable = false } = {}) {
  const doc = await openPdfjs(item), S = { doc, page: 1, scale: 1, n: doc.numPages, zoom: 1, w: 0, h: 0 };
  const base = h('canvas'), ov = h('canvas', { class: 'ov' }), wrap = h('div', { class: 'ed-wrap' }, base, ov), stage = h('div', { class: 'ed-stage', style: 'max-height:78vh;overflow:auto;width:100%' }, wrap);
  const lbl = h('span', { class: 'sub' }), pageIn = h('input', { type: 'number', min: 1, max: S.n, value: 1, style: 'width:70px', onchange: e => go(+e.target.value) });
  async function render() {
    const pg = await doc.getPage(S.page), v1 = pg.getViewport({ scale: 1 }); S.w = v1.width; S.h = v1.height; S.scale = Math.min(2.4, maxW / v1.width) * S.zoom;
    const vp = pg.getViewport({ scale: S.scale }); base.width = ov.width = Math.ceil(vp.width); base.height = ov.height = Math.ceil(vp.height);
    const bx = base.getContext('2d', { willReadFrequently: true }); bx.fillStyle = '#fff'; bx.fillRect(0, 0, base.width, base.height); await pg.render({ canvasContext: bx, viewport: vp }).promise;
    lbl.textContent = `of ${S.n}`; pageIn.value = S.page; redraw(); onPage && onPage(S.page);
  }
  function redraw(extra) { const x = ov.getContext('2d'); x.clearRect(0, 0, ov.width, ov.height); overlay && overlay(x, S.page, S.scale, S); extra && extra(x); }
  const pos = e => { const r = ov.getBoundingClientRect(); return [(e.clientX - r.left) * ov.width / r.width / S.scale, (e.clientY - r.top) * ov.height / r.height / S.scale]; };
  let d0 = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  ov.addEventListener('pointerdown', e => { if (e.button) return; const p = pos(e); if (mode === 'point') { onPoint && onPoint(p[0], p[1], S.page); return; } if (mode === 'rect') { ov.setPointerCapture(e.pointerId); d0 = p; } });
  ov.addEventListener('pointermove', e => { if (!d0) return; const [x, y] = pos(e); redraw(c => { c.setLineDash([6, 4]); c.lineWidth = 2; c.strokeStyle = '#4f46e5'; c.fillStyle = 'rgba(79,70,229,.15)'; const rx = Math.min(x, d0[0]) * S.scale, ry = Math.min(y, d0[1]) * S.scale, rw = Math.abs(x - d0[0]) * S.scale, rh = Math.abs(y - d0[1]) * S.scale; c.fillRect(rx, ry, rw, rh); c.strokeRect(rx, ry, rw, rh); }); });
  ov.addEventListener('pointerup', e => { if (!d0) return; const [x, y] = pos(e), x0 = clamp(Math.min(x, d0[0]), 0, S.w), y0 = clamp(Math.min(y, d0[1]), 0, S.h), x1 = clamp(Math.max(x, d0[0]), 0, S.w), y1 = clamp(Math.max(y, d0[1]), 0, S.h); d0 = null; if (x1 - x0 > 4 && y1 - y0 > 4) onRect && onRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, S.page); else redraw(); });
  ov.addEventListener('pointercancel', () => { d0 = null; redraw(); }); ov.style.cursor = mode === 'none' ? 'default' : 'crosshair';
  async function go(n) { n = clamp(Math.round(n) || 1, 1, S.n); if (n === S.page && base.width) { pageIn.value = n; return; } S.page = n; await render(); }
  const zoom = f => async () => { S.zoom = clamp(S.zoom * f, .4, 3); await render(); };
  const nav = h('div', { class: 'toolbar' }, h('button', { type: 'button', class: 'mini', onclick: () => go(S.page - 1) }, '◀'), pageIn, lbl, h('button', { type: 'button', class: 'mini', onclick: () => go(S.page + 1) }, '▶'),
    zoomable && h('span', { class: 'sep' }), zoomable && h('button', { type: 'button', class: 'mini', onclick: zoom(1 / 1.2), title: 'Zoom out' }, '－'), zoomable && h('button', { type: 'button', class: 'mini', onclick: zoom(1.2), title: 'Zoom in' }, '＋'));
  await render();
  return { el: h('div', {}, nav, stage), S, go, render, redraw, base, ov, stage, nav };
}
/* text matches with positions in PDF user space (uses canvas metrics for accurate sub-string widths) */
const _mx = document.createElement('canvas').getContext('2d');
function findMatches(tc, rx) {
  const out = [];
  for (const it of tc.items) {
    if (!it.str) continue; const size = Math.hypot(it.transform[2], it.transform[3]), fam = tc.styles[it.fontName]?.fontFamily || 'sans-serif'; _mx.font = `100px ${fam}`;
    const full = _mx.measureText(it.str).width || 1; rx.lastIndex = 0; let m;
    while ((m = rx.exec(it.str)) && m[0]) { out.push({ x: it.transform[4] + it.width * _mx.measureText(it.str.slice(0, m.index)).width / full, y: it.transform[5], w: it.width * _mx.measureText(m[0]).width / full, size, text: m[0] }); }
  }
  return out;
}
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SIGFONTS = ["'Brush Script MT','Segoe Script','Lucida Handwriting',cursive", "'Snell Roundhand','Apple Chancery','Segoe Script',cursive", "'Segoe Print','Bradley Hand','Comic Sans MS',cursive", "italic 'Times New Roman',Georgia,serif"];

/* ---------- replace older tools with the upgraded versions ---------- */
const replaceTool = t => { const i = TOOLS.findIndex(x => x.id === t.id); i >= 0 ? TOOLS.splice(i, 1, t) : TOOLS.push(t); };

replaceTool({
  id: 'sign', name: 'Sign PDF', cat: 'edit', icon: '✍️', accept: '.pdf,application/pdf', custom: true, badge: 'Visual',
  desc: 'Draw, type or upload your signature, then click on the page to place it — as many times as you need. Add initials to every page and today’s date.',
  fields: [],
  async ui(ctx, root) {
    const S = ctx.state; Object.assign(S, { places: [], mode: 'draw', color: '#111111', name: '', font: 0, up: null, wPct: 26, date: false, last: null });
    const pad = makeSigPad(), typed = document.createElement('canvas'); typed.width = 1040; typed.height = 340;
    const paintTyped = () => { const x = typed.getContext('2d'); x.clearRect(0, 0, 1040, 340); x.fillStyle = S.color; x.textBaseline = 'middle'; let sz = 190; const fam = SIGFONTS[S.font]; do { x.font = `${sz}px ${fam}`; sz -= 6; } while (x.measureText(S.name || ' ').width > 980 && sz > 30); x.fillText(S.name, 30, 170); };
    const getSig = () => {
      let src; if (S.mode === 'draw') { if (pad.isBlank()) return null; src = pad; } else if (S.mode === 'type') { if (!S.name.trim()) return null; paintTyped(); src = typed; } else { if (!S.up) return null; const c = document.createElement('canvas'); c.width = S.up.width; c.height = S.up.height; c.getContext('2d').drawImage(S.up, 0, 0); src = c; }
      const t = document.createElement('canvas'); t.width = src.width; t.height = src.height; const x = t.getContext('2d'); x.drawImage(src, 0, 0);
      if (S.mode !== 'upload') { x.globalCompositeOperation = 'source-in'; x.fillStyle = S.color; x.fillRect(0, 0, t.width, t.height); }
      return trimCanvas(t);
    };
    S.getSig = getSig;
    const v = await pageViewer(ctx.files[0], { mode: 'point', zoomable: true,
      overlay: (x, page, s) => S.places.filter(p => p.page === page).forEach(p => { x.drawImage(p.cv, p.x * s, p.y * s, p.w * s, p.h * s); x.strokeStyle = 'rgba(79,70,229,.6)'; x.setLineDash([4, 3]); x.strokeRect(p.x * s, p.y * s, p.w * s, p.h * s); }),
      onPoint: (px, py, page) => { const sig = getSig(); if (!sig) return toast('Create your signature first (draw, type or upload)'); const w = v.S.w * S.wPct / 100, hh = w * sig.height / sig.width; S.last = { page, x: Math.max(0, px - w / 2), y: Math.max(0, py - hh / 2), w, h: hh, cv: sig }; S.places.push(S.last); v.redraw(); } });
    const tabs = h('div', { class: 'seg' }), boxes = {};
    const show = m => { S.mode = m; Object.entries(boxes).forEach(([k, b]) => b.hidden = k !== m); [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m))); };
    [['draw', '✍ Draw'], ['type', 'Aa Type'], ['upload', '🖼 Upload']].forEach(([m, l]) => tabs.append(h('button', { type: 'button', 'data-m': m, 'aria-pressed': String(m === 'draw'), onclick: () => show(m) }, l)));
    boxes.draw = h('div', {}, pad, h('div', { class: 'toolbar' }, h('button', { type: 'button', class: 'mini', style: 'padding:0 12px', onclick: () => pad.clearPad() }, 'Clear pad')));
    boxes.type = h('div', { hidden: true }, ctl('Your name', h('input', { type: 'text', placeholder: 'Type your name', oninput: e => { S.name = e.target.value; paintTyped(); preview(); } })), h('div', { class: 'seg', style: 'margin-top:8px' }, ...SIGFONTS.map((f, i) => h('button', { type: 'button', 'aria-pressed': String(i === 0), style: `font-family:${f.replace(/^italic /, '')};font-style:${/^italic/.test(f) ? 'italic' : 'normal'}`, onclick: e => { S.font = i; [...e.currentTarget.parentNode.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, 'Signature ' + (i + 1)))));
    boxes.upload = h('div', { hidden: true }, ctl('Signature image (PNG with transparent background works best)', h('input', { type: 'file', accept: 'image/*', onchange: async e => { const f = e.target.files[0]; S.up = f ? await loadImageAny(f) : null; } })));
    const preview = () => {};
    const col = h('input', { type: 'color', value: S.color, oninput: e => { S.color = e.target.value; pad.setColor(S.color); } });
    const everyPage = () => { const l = S.last; if (!l) return toast('Place the signature or initials once first'); for (let p = 1; p <= v.S.n; p++) if (p !== l.page) S.places.push({ ...l, page: p }); v.redraw(); toast(`Added to all ${v.S.n} pages`); };
    root.replaceChildren(h('div', { class: 'qr-form' }, tabs, boxes.draw, boxes.type, boxes.upload,
      h('div', { class: 'row2' }, ctl('Ink colour', col), ctl('Size: ' + S.wPct + '% of page width', h('input', { type: 'range', min: 6, max: 70, value: S.wPct, oninput: e => { S.wPct = +e.target.value; e.target.parentNode.firstChild.textContent = 'Size: ' + S.wPct + '% of page width'; } }))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { S.date = e.target.checked; } }), 'Add today’s date under each signature'),
      h('p', { class: 'help' }, '👇 Click on the page below to place your signature. Place it again anywhere else for more spots.'),
      bar(pill('↶ Undo last', () => { S.places.pop(); v.redraw(); }), pill('Clear all', () => { S.places = []; v.redraw(); }), pill('📑 Copy last to every page (initials)', everyPage)), v.el));
  },
  async run({ files, state: S }) {
    if (!S.places.length) throw new Error('Click on the page to place your signature first.');
    const doc = await loadDoc(files[0]), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), cache = new Map();
    for (const p of S.places) {
      let img = cache.get(p.cv); if (!img) cache.set(p.cv, img = await doc.embedPng(await blobBytes(await canvasBlob(p.cv))));
      const pg = doc.getPage(p.page - 1), H = viewSize(pg).height; viewOn(pg); pg.drawImage(img, { x: p.x, y: H - p.y - p.h, width: p.w, height: p.h });
      if (S.date) pg.drawText(new Date().toLocaleDateString(), { x: p.x, y: H - p.y - p.h - 11, size: 9, font, color: PDFLib.rgb(.3, .3, .3) });
      viewOff(pg);
    }
    return [{ name: baseName(files[0].name) + '-signed.pdf', blob: pdfBlob(await doc.save()) }];
  },
});

replaceTool({
  id: 'crop', name: 'Crop PDF', cat: 'organize', icon: '✂', accept: '.pdf,application/pdf', custom: true, badge: 'Visual',
  desc: 'Drag a box on the page to choose what to keep — applied to every page (or the ones you pick) — or enter exact margins in millimetres.',
  fields: [
    { key: 'mode', label: 'Crop method', type: 'select', default: 'visual', options: [['visual', 'Draw the area to keep'], ['margins', 'Enter margins (mm)']] },
    { key: 'top', label: 'Top (mm)', type: 'number', default: 10, min: 0, showIf: o => o.mode === 'margins' }, { key: 'bottom', label: 'Bottom (mm)', type: 'number', default: 10, min: 0, showIf: o => o.mode === 'margins' },
    { key: 'left', label: 'Left (mm)', type: 'number', default: 10, min: 0, showIf: o => o.mode === 'margins' }, { key: 'right', label: 'Right (mm)', type: 'number', default: 10, min: 0, showIf: o => o.mode === 'margins' },
    PAGES_FIELD('all', 'Apply to pages'),
  ],
  async ui(ctx, root) {
    const S = ctx.state; S.rect = null;
    const v = await pageViewer(ctx.files[0], { mode: 'rect', overlay: (x, page, s, vs) => { if (!S.rect) return; const r = S.rect, X = r.fx * vs.w * s, Y = r.fy * vs.h * s, W = r.fw * vs.w * s, H = r.fh * vs.h * s; x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, x.canvas.width, Y); x.fillRect(0, Y + H, x.canvas.width, x.canvas.height - Y - H); x.fillRect(0, Y, X, H); x.fillRect(X + W, Y, x.canvas.width - X - W, H); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(X, Y, W, H); },
      onRect: (r, page) => { S.rect = { fx: r.x / v.S.w, fy: r.y / v.S.h, fw: r.w / v.S.w, fh: r.h / v.S.h }; v.redraw(); } });
    root.replaceChildren(h('p', { class: 'help' }, '👇 Drag on the page to select the area to KEEP. The same proportions are applied to all selected pages. (Ignored if you choose “Enter margins”.)'), v.el, bar(pill('Reset selection', () => { S.rect = null; v.redraw(); })));
  },
  async run({ files, opts, state: S }) {
    const doc = await loadDoc(files[0]), pages = parseRange(opts.pages, doc.getPageCount());
    if (opts.mode === 'visual' && !S.rect) throw new Error('Drag a box on the preview to choose the area to keep.');
    pages.forEach(i => {
      const p = doc.getPage(i), { x, y, width, height } = p.getMediaBox();
      if (opts.mode === 'visual') { const r = S.rect, vs = viewSize(p), q = vpRect(p, r.fx * vs.width, r.fy * vs.height, r.fw * vs.width, r.fh * vs.height); p.setCropBox(x + q.x, y + q.y, q.width, q.height); }
      else { const l = opts.left * MM, rr = opts.right * MM, t = opts.top * MM, b = opts.bottom * MM; if (l + rr >= width || t + b >= height) throw new Error('Crop is larger than the page.'); p.setCropBox(x + l, y + b, width - l - rr, height - t - b); }
    });
    return [{ name: baseName(files[0].name) + '-cropped.pdf', blob: pdfBlob(await doc.save()) }];
  },
});

TOOLS.push(
/* ============================ bookmarks ============================ */
{
  id: 'add-bookmarks', name: 'Add Bookmarks (Table of Contents)', cat: 'edit', icon: '🔖', accept: '.pdf,application/pdf', custom: true, badge: 'New',
  desc: 'Create a clickable bookmark outline for navigation. Type your own, or auto-detect headings from the text.', fields: [],
  async ui(ctx, root) {
    const S = ctx.state, doc = await openPdfjs(ctx.files[0]); S.n = doc.numPages;
    const ta = area({ style: 'min-height:240px', placeholder: 'One bookmark per line:  Title | page\nIndent with two spaces for sub-sections:\n\nIntroduction | 1\n  Background | 2\nChapter 1 | 5' });
    S.ta = ta;
    const detect = async () => {
      const lines = []; const sizes = {};
      for (let p = 1; p <= doc.numPages; p++) { const ls = (await pageLines(await doc.getPage(p))).map(r => ({ t: lineText(r).trim(), h: Math.round(r.h), p })); ls.forEach(l => { sizes[l.h] = (sizes[l.h] || 0) + l.t.length; }); lines.push(...ls); }
      const body = +Object.entries(sizes).sort((a, b) => b[1] - a[1])[0]?.[0] || 12, heads = lines.filter(l => l.h / body >= 1.25 && l.t.length > 2 && l.t.length < 90 && /[A-Za-z]/.test(l.t));
      const lv = [...new Set(heads.map(l => l.h))].sort((a, b) => b - a); ta.value = heads.map(l => '  '.repeat(Math.min(2, lv.indexOf(l.h))) + l.t + ' | ' + l.p).join('\n');
      toast(heads.length ? `Found ${heads.length} headings` : 'No clear headings found — type your own');
    };
    root.replaceChildren(h('p', { class: 'help' }, `${doc.numPages} pages. Format: “Title | page number”, indent sub-items with two spaces.`), ta, bar(pill('✨ Auto-detect headings', detect), pill('Clear', () => { ta.value = ''; })));
  },
  async run({ files, state: S }) {
    const items = []; const stack = [];
    for (const raw of S.ta.value.split('\n')) {
      if (!raw.trim()) continue; const indent = Math.floor((raw.match(/^[ \t]*/)[0].replace(/\t/g, '  ').length) / 2), i = raw.lastIndexOf('|'); if (i < 0) throw new Error(`Line “${raw.trim()}” needs “| page”.`);
      const title = raw.slice(0, i).trim(), page = +raw.slice(i + 1); if (!title || !(page >= 1 && page <= S.n)) throw new Error(`Bad bookmark: “${raw.trim()}” (pages are 1–${S.n}).`);
      const node = { title, page, children: [] }; const lvl = Math.min(indent, stack.length); stack.length = lvl; (lvl ? stack[lvl - 1].children : items).push(node); stack.push(node);
    }
    if (!items.length) throw new Error('Add at least one bookmark.');
    const doc = await loadDoc(files[0]), ctx = doc.context, pages = doc.getPages(), P = PDFLib; let total = 0;
    const make = (list, parent) => {
      const refs = list.map(() => ctx.nextRef()); let cnt = list.length;
      list.forEach((it, i) => {
        const d = ctx.obj({ Title: P.PDFHexString.fromText(it.title), Parent: parent, Dest: [pages[it.page - 1].ref, P.PDFName.of('Fit')] }); if (i) d.set(P.PDFName.of('Prev'), refs[i - 1]); if (i < list.length - 1) d.set(P.PDFName.of('Next'), refs[i + 1]);
        if (it.children.length) { const c = make(it.children, refs[i]); d.set(P.PDFName.of('First'), c.first); d.set(P.PDFName.of('Last'), c.last); d.set(P.PDFName.of('Count'), P.PDFNumber.of(c.count)); cnt += c.count; }
        ctx.assign(refs[i], d);
      }); return { first: refs[0], last: refs[refs.length - 1], count: cnt };
    };
    const rootRef = ctx.nextRef(), r = make(items, rootRef); total = r.count;
    ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: r.first, Last: r.last, Count: P.PDFNumber.of(total) })); doc.catalog.set(P.PDFName.of('Outlines'), rootRef); doc.catalog.set(P.PDFName.of('PageMode'), P.PDFName.of('UseOutlines'));
    return [{ name: baseName(files[0].name) + '-bookmarked.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
/* ============================ links ============================ */
{
  id: 'add-links', name: 'Add Links to PDF', cat: 'edit', icon: '🔗', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Make web addresses and e-mails clickable, and turn any phrase into a link to a website or another page of the document.',
  fields: [
    { key: 'auto', label: 'Make URLs and e-mail addresses clickable', type: 'checkbox', default: true, wide: true },
    { key: 'map', label: 'Phrases to link — one per line:  phrase => https://…  or  phrase => #page', type: 'textarea', default: '', wide: true, help: 'Example:  our pricing => https://example.com/pricing   or   see the summary => #3' },
    { key: 'ul', label: 'Draw a blue underline under links', type: 'checkbox', default: true },
  ],
  async run({ files, opts, progress, ...ctx }) {
    const maps = opts.map.split('\n').map(l => l.split('=>').map(s => s.trim())).filter(a => a.length === 2 && a[0] && a[1]);
    if (!opts.auto && !maps.length) throw new Error('Turn on automatic links or add at least one phrase.');
    const pj = await openPdfjs(files[0]), doc = await loadDoc(files[0]), P = PDFLib, c = doc.context, rules = [];
    if (opts.auto) rules.push([/https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/g, m => m], [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, m => 'mailto:' + m], [/\bwww\.[^\s<>"')\]]+[^\s<>"')\].,;:!?]/g, m => 'https://' + m]);
    maps.forEach(([ph, url]) => rules.push([new RegExp(reEsc(ph), 'gi'), () => url]));
    let n = 0;
    for (let i = 1; i <= pj.numPages; i++) {
      const tc = await (await pj.getPage(i)).getTextContent(), page = doc.getPage(i - 1);
      for (const [rx, mk] of rules) for (const m of findMatches(tc, rx)) {
        const url = mk(m.text), rect = [m.x - 1, m.y - m.size * .2, m.x + m.w + 1, m.y + m.size * .9], internal = /^#(\d+)$/.exec(url);
        if (internal && (+internal[1] < 1 || +internal[1] > pj.numPages)) continue;
        const d = c.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...(internal ? { Dest: [doc.getPage(+internal[1] - 1).ref, P.PDFName.of('Fit')] } : { A: { Type: 'Action', S: 'URI', URI: P.PDFString.of(url) } }) });
        page.node.addAnnot(c.register(d)); n++;
        if (opts.ul) page.drawLine({ start: { x: m.x, y: m.y - m.size * .12 }, end: { x: m.x + m.w, y: m.y - m.size * .12 }, thickness: .7, color: P.rgb(.1, .3, .85) });
      }
      progress(i / pj.numPages, `Page ${i} of ${pj.numPages}`);
    }
    ctx.setNote(n ? `Added ${n} clickable link${n > 1 ? 's' : ''}.` : 'No matching text found (scanned PDFs need OCR first).');
    return [{ name: baseName(files[0].name) + '-linked.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
/* ============================ form builder ============================ */
{
  id: 'form-builder', name: 'Create Fillable Form', cat: 'edit', icon: '📝', accept: '.pdf,application/pdf', custom: true, badge: 'New',
  desc: 'Turn any PDF into a fillable form: drag boxes where answers go — text fields, checkboxes, dropdowns, radio buttons.',
  fields: [],
  async ui(ctx, root) {
    const S = ctx.state; S.fields = []; let type = 'text';
    const list = h('div', { style: 'display:grid;gap:4px;margin-top:8px' }), name = h('input', { type: 'text', placeholder: 'Field name (optional)' }), opts = h('input', { type: 'text', placeholder: 'Options, comma-separated', hidden: true });
    const sel = h('select', { style: 'width:auto', onchange: e => { type = e.target.value; opts.hidden = !['dropdown', 'radio'].includes(type); opts.placeholder = type === 'radio' ? 'Label of this radio button' : 'Options, comma-separated'; } },
      ...[['text', 'Text box'], ['multiline', 'Multi-line text'], ['checkbox', 'Checkbox'], ['dropdown', 'Dropdown'], ['radio', 'Radio button (same name = one group)']].map(([v, l]) => h('option', { value: v }, l)));
    const drawList = () => list.replaceChildren(...S.fields.map((f, i) => h('div', { class: 'file', style: 'padding:6px 10px' }, h('div', { class: 'meta' }, h('div', { class: 'name' }, `${f.name}`), h('div', { class: 'sub' }, `${f.type} · page ${f.page}`)), h('button', { type: 'button', class: 'mini', onclick: () => { S.fields.splice(i, 1); drawList(); v.redraw(); } }, '✕'))));
    const v = await pageViewer(ctx.files[0], { mode: 'rect', overlay: (x, page, s) => S.fields.filter(f => f.page === page).forEach(f => { x.fillStyle = 'rgba(79,70,229,.15)'; x.strokeStyle = '#4f46e5'; x.setLineDash([]); x.lineWidth = 1.5; x.fillRect(f.r.x * s, f.r.y * s, f.r.w * s, f.r.h * s); x.strokeRect(f.r.x * s, f.r.y * s, f.r.w * s, f.r.h * s); x.fillStyle = '#4f46e5'; x.font = '11px sans-serif'; x.fillText(f.name, f.r.x * s + 3, f.r.y * s - 3); }),
      onRect: (r, page) => { const nm = name.value.trim() || `${type}_${S.fields.length + 1}`; S.fields.push({ type, name: nm, page, r, options: opts.value.split(',').map(s => s.trim()).filter(Boolean) }); name.value = ''; drawList(); v.redraw(); } });
    root.replaceChildren(h('p', { class: 'help' }, '👇 Choose a field type, then drag a box on the page where the answer should go.'), bar(sel, name, opts), v.el, list);
  },
  async run({ files, state: S }) {
    if (!S.fields.length) throw new Error('Drag at least one field onto the page.');
    const doc = await loadDoc(files[0]), form = doc.getForm(), P = PDFLib, used = new Set(), groups = {}, bc = P.rgb(.25, .3, .75);
    for (const f of S.fields) {
      const pg = doc.getPage(f.page - 1), base = { ...vpRect(pg, f.r.x, f.r.y, f.r.w, f.r.h), borderWidth: 1, borderColor: bc };
      let nm = f.name; if (f.type !== 'radio') { let k = 2; while (used.has(nm)) nm = `${f.name}_${k++}`; used.add(nm); }
      if (f.type === 'text' || f.type === 'multiline') { const t = form.createTextField(nm); if (f.type === 'multiline') t.enableMultiline(); t.addToPage(pg, base); }
      else if (f.type === 'checkbox') { const s = Math.min(f.r.w, f.r.h); form.createCheckBox(nm).addToPage(pg, { ...base, width: s, height: s }); }
      else if (f.type === 'dropdown') { const d = form.createDropdown(nm); d.addOptions(f.options.length ? f.options : ['Option 1', 'Option 2']); d.addToPage(pg, base); }
      else { const g = groups[nm] ??= form.createRadioGroup(nm), s = Math.min(f.r.w, f.r.h); g.addOptionToPage(f.options[0] || `Choice ${g.getOptions().length + 1}`, pg, { ...base, width: s, height: s }); }
    }
    return [{ name: baseName(files[0].name) + '-form.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
/* ============================ table extractor ============================ */
{
  id: 'extract-table', name: 'Extract Table from PDF', cat: 'from', icon: '📊', accept: '.pdf,application/pdf', custom: true, badge: 'Visual',
  desc: 'Draw a box around a table on the page and export it to Excel or CSV. Apply the same box to every page for multi-page tables.',
  fields: [
    { key: 'scope', label: 'Pages', type: 'select', default: 'one', options: [['one', 'Only the page where I drew the box'], ['all', 'Every page, same box (multi-page table)']] },
    { key: 'out', label: 'Export as', type: 'select', default: 'xlsx', options: [['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV']] },
    { key: 'gap', label: 'Column gap sensitivity', type: 'range', default: 12, min: 4, max: 40, help: 'Lower = more columns.' },
  ],
  async ui(ctx, root) {
    const S = ctx.state; S.sel = null;
    const v = await pageViewer(ctx.files[0], { mode: 'rect', overlay: (x, page, s) => { if (S.sel && S.sel.page === page) { const r = S.sel.r; x.strokeStyle = '#059669'; x.lineWidth = 2; x.fillStyle = 'rgba(5,150,105,.15)'; x.fillRect(r.x * s, r.y * s, r.w * s, r.h * s); x.strokeRect(r.x * s, r.y * s, r.w * s, r.h * s); } }, onRect: (r, page) => { S.sel = { r, page, H: v.S.h }; v.redraw(); } });
    root.replaceChildren(h('p', { class: 'help' }, '👇 Drag a box around the table (include all columns and rows you want).'), v.el);
  },
  async run({ files, opts, state: S, progress, ...ctx }) {
    if (!S.sel) throw new Error('Drag a box around the table first.');
    const doc = await openPdfjs(files[0]), pages = opts.scope === 'all' ? [...Array(doc.numPages).keys()].map(i => i + 1) : [S.sel.page], aoa = [], { r } = S.sel;
    for (let k = 0; k < pages.length; k++) {
      const pg = await doc.getPage(pages[k]), vp = pg.getViewport({ scale: 1 }), A = vp.convertToPdfPoint(r.x, r.y), B = vp.convertToPdfPoint(r.x + r.w, r.y + r.h);   // preview box -> PDF space (handles rotated pages)
      const bx0 = Math.min(A[0], B[0]), bx1 = Math.max(A[0], B[0]), y0 = Math.min(A[1], B[1]), y1 = Math.max(A[1], B[1]);
      const rows = await pageLines(pg, it => { const cx = it.transform[4] + it.width / 2, cy = it.transform[5]; return cx >= bx0 && cx <= bx1 && cy >= y0 && cy <= y1; });
      rows.forEach(row => { const cells = rowToCells(row, +opts.gap); aoa.push(cells.map(c => /^-?[\d,]+(\.\d+)?$/.test(c) && /\d/.test(c) ? Number(c.replace(/,/g, '')) : c)); });
      progress((k + 1) / pages.length, `Page ${pages[k]}`);
    }
    if (!aoa.length) throw new Error('No text found inside that box. For scanned pages, run OCR first.');
    ctx.setNote(`Extracted ${aoa.length} rows (up to ${Math.max(...aoa.map(a => a.length))} columns).`);
    if (opts.out === 'csv') return [{ name: baseName(files[0].name) + '-table.csv', blob: new Blob([aoa.map(r => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' }) }];
    const X = await lib('xlsx'), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Table');
    return [{ name: baseName(files[0].name) + '-table.xlsx', blob: new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })]) }];
  },
},
/* ============================ viewer ============================ */
SA({
  id: 'pdf-viewer', name: 'PDF Viewer & Reader', cat: 'analyze', icon: '📖', badge: 'New',
  desc: 'Open and read any PDF right here: zoom, search with highlights, night mode and quick page jumps. Nothing is uploaded.',
  async ui(ctx, root) {
    const S = ctx.state; S.matches = []; S.mi = -1; S.dark = false; S.q = '';
    const host = h('div'), file = h('input', { type: 'file', accept: '.pdf,application/pdf', onchange: e => e.target.files[0] && open(e.target.files[0]) });
    root.replaceChildren(h('div', { class: 'qr-form' }, ctl('Open a PDF', file), host));
    async function open(f) {
      host.replaceChildren(h('span', { class: 'sub' }, 'Loading…')); const item = new Item(f), cache = {};
      const info = h('span', { class: 'sub' }), q = h('input', { type: 'text', placeholder: 'Search in document…', style: 'max-width:240px', onkeydown: e => { if (e.key === 'Enter') search(e.shiftKey ? -1 : 1); } });
      const v = await pageViewer(item, { mode: 'none', zoomable: true, maxW: 820, overlay: (x, page, s, vs) => S.matches.forEach((m, i) => { if (m.page !== page) return; x.fillStyle = i === S.mi ? 'rgba(255,140,0,.55)' : 'rgba(255,235,59,.5)'; x.fillRect(m.x * s, (vs.h - m.y - m.size * .9) * s, m.w * s, m.size * 1.15 * s); }) });
      async function search(dir) {
        const t = q.value.trim(); if (!t) { S.matches = []; S.mi = -1; info.textContent = ''; v.redraw(); return; }
        if (t !== S.q) { S.q = t; S.matches = []; S.mi = -1; info.textContent = 'Searching…'; const rx = new RegExp(reEsc(t), 'gi'); for (let p = 1; p <= v.S.n; p++) { const tc = cache[p] ??= await (await v.S.doc.getPage(p)).getTextContent(); findMatches(tc, rx).forEach(m => S.matches.push({ ...m, page: p })); } }
        if (!S.matches.length) { info.textContent = 'No matches'; v.redraw(); return; }
        S.mi = (S.mi + dir + S.matches.length) % S.matches.length; info.textContent = `${S.mi + 1} / ${S.matches.length}`; await v.go(S.matches[S.mi].page); v.redraw();
        const m = S.matches[S.mi]; v.stage.scrollTo({ top: Math.max(0, (v.S.h - m.y - 80) * v.S.scale - 120), behavior: 'smooth' });
      }
      const dark = h('button', { type: 'button', class: 'mini', style: 'padding:0 10px', onclick: () => { S.dark = !S.dark; v.base.style.filter = S.dark ? 'invert(1) hue-rotate(180deg)' : ''; } }, '🌙 Night');
      v.nav.append(h('span', { class: 'sep' }), q, pill('▲', () => search(-1)), pill('▼', () => search(1)), info, h('span', { class: 'sep' }), dark, pill('🖨 Print / save', () => window.open(URL.createObjectURL(f), '_blank')));
      host.replaceChildren(v.el);
    }
  },
}),
/* ============================ document scanner ============================ */
{
  id: 'doc-scanner', name: 'Document Scanner (Photo → PDF)', cat: 'to', icon: '📸', multiple: true, custom: true, capture: true, accept: 'image/*', badge: 'New', hint: 'Take or choose photos of paper documents',
  desc: 'Straighten photos of paper: drag the four corners onto the page edges, flatten the perspective, clean up the lighting and save as one PDF.',
  fields: [
    { key: 'mode', label: 'Clean-up', type: 'select', default: 'contrast', options: [['none', 'Original colours'], ['contrast', 'Whiten paper & boost text'], ['bw', 'Black & white (smallest files)']] },
    { key: 'size', label: 'Page size', type: 'select', default: 'a4', options: [['a4', 'A4'], ['letter', 'Letter'], ['auto', 'Match the scan']] },
  ],
  async ui(ctx, root) {
    const S = ctx.state; S.imgs = []; S.i = 0;
    for (const it of ctx.files) { const bm = await loadImageAny(it.file); S.imgs.push({ src: bm, name: it.name, c: null }); }
    const view = h('canvas', { style: 'max-width:100%;touch-action:none;border:1px solid var(--line);border-radius:8px;background:#222;cursor:crosshair' }), lbl = h('span', { class: 'sub' });
    const defCorners = im => { const w = im.src.width, hh = im.src.height, m = .05; return [[w * m, hh * m], [w * (1 - m), hh * m], [w * (1 - m), hh * (1 - m)], [w * m, hh * (1 - m)]]; };
    S.imgs.forEach(im => im.c = defCorners(im));
    let k = 1, drag = -1;
    const draw = () => {
      const im = S.imgs[S.i], w = im.src.width, hh = im.src.height; k = Math.min(1, 700 / w); view.width = Math.round(w * k); view.height = Math.round(hh * k);
      const x = view.getContext('2d'); x.drawImage(im.src, 0, 0, view.width, view.height); const c = im.c.map(p => [p[0] * k, p[1] * k]);
      x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.rect(0, 0, view.width, view.height); x.moveTo(c[0][0], c[0][1]); c.slice(1).forEach(p => x.lineTo(p[0], p[1])); x.closePath(); x.fill('evenodd');
      x.strokeStyle = '#22d3ee'; x.lineWidth = 2; x.beginPath(); x.moveTo(c[0][0], c[0][1]); c.slice(1).forEach(p => x.lineTo(p[0], p[1])); x.closePath(); x.stroke(); c.forEach(p => { x.fillStyle = '#22d3ee'; x.beginPath(); x.arc(p[0], p[1], 9, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.stroke(); });
      lbl.textContent = `Photo ${S.i + 1} of ${S.imgs.length} — ${im.name}`;
    };
    const pt = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) * view.width / r.width / k, (e.clientY - r.top) * view.height / r.height / k]; };
    view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); const [x, y] = pt(e), c = S.imgs[S.i].c; let best = 1e9; c.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; drag = i; } }); c[drag] = [x, y]; draw(); });
    view.addEventListener('pointermove', e => { if (drag < 0) return; const [x, y] = pt(e), im = S.imgs[S.i]; im.c[drag] = [Math.max(0, Math.min(im.src.width, x)), Math.max(0, Math.min(im.src.height, y))]; draw(); });
    const end = () => { drag = -1; }; view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
    const rot = () => { const im = S.imgs[S.i], c = document.createElement('canvas'); c.width = im.src.height; c.height = im.src.width; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(im.src, 0, 0); im.src = c; im.c = defCorners(im); draw(); };
    root.replaceChildren(h('p', { class: 'help' }, '👇 Drag each cyan corner onto a corner of the paper. Use ⟳ if the photo is sideways.'), bar(pill('◀ Previous', () => { S.i = (S.i + S.imgs.length - 1) % S.imgs.length; draw(); }), lbl, pill('Next ▶', () => { S.i = (S.i + 1) % S.imgs.length; draw(); }), pill('⟳ Rotate', rot), pill('Reset corners', () => { const im = S.imgs[S.i]; im.c = defCorners(im); draw(); })), view); draw();
  },
  async run({ files, opts, state: S, progress }) {
    await lib('pdflib'); const out = await PDFLib.PDFDocument.create();
    for (let n = 0; n < S.imgs.length; n++) {
      const im = S.imgs[n]; let cv = warpQuad(im.src, im.c); if (opts.mode !== 'none') cleanDoc(cv, opts.mode);
      const jpg = await out.embedJpg(await blobBytes(await canvasBlob(cv, 'image/jpeg', opts.mode === 'bw' ? .8 : .88))), asp = cv.height / cv.width;
      let [W, H] = opts.size === 'auto' ? [595.28, 595.28 * asp] : PAGE_SIZES[opts.size], s = Math.min(W / cv.width, H / cv.height), w = cv.width * s, hh = cv.height * s;
      out.addPage([W, H]).drawImage(jpg, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh }); progress((n + 1) / S.imgs.length, `Page ${n + 1} of ${S.imgs.length}`);
    }
    return [{ name: 'scan.pdf', blob: pdfBlob(await out.save()) }];
  },
},
/* ============================ EPUB ============================ */
{
  id: 'epub-to-pdf', name: 'EPUB to PDF', cat: 'to', icon: '📚', accept: '.epub', hint: 'Add an .epub e-book',
  desc: 'Convert e-books to PDF. For long books choose the “selectable text” method, which handles any length.',
  fields: CONVERT_FIELDS(false).map(f => f.key === 'method' ? { ...f, default: 'print' } : f),
  async run(ctx) {
    const JSZip = await lib('jszip'), z = await JSZip.loadAsync(await ctx.files[0].bytes()), xml = s => new DOMParser().parseFromString(s, 'application/xml');
    const cont = xml(await z.file('META-INF/container.xml').async('string')), opfPath = cont.querySelector('rootfile').getAttribute('full-path'), opf = xml(await z.file(opfPath).async('string')), dir = opfPath.includes('/') ? opfPath.replace(/[^/]*$/, '') : '';
    const man = {}; opf.querySelectorAll('manifest > item').forEach(i => { man[i.getAttribute('id')] = i.getAttribute('href'); });
    const norm = p => { const out = []; p.split('/').forEach(s => { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); }); return out.join('/'); };
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };
    let html = ''; const spine = [...opf.querySelectorAll('spine > itemref')];
    for (let i = 0; i < spine.length; i++) {
      const href = man[spine[i].getAttribute('idref')]; if (!href) continue; const f = z.file(decodeURIComponent(norm(dir + href))); if (!f) continue;
      const doc = new DOMParser().parseFromString(await f.async('string'), 'text/html'), base = norm(dir + href).replace(/[^/]*$/, '');
      for (const img of doc.querySelectorAll('img')) { const src = img.getAttribute('src'); if (!src || /^data:|^https?:/.test(src)) continue; const e = z.file(decodeURIComponent(norm(base + src))); if (e) img.setAttribute('src', `data:${mime[src.split('.').pop().toLowerCase()] || 'image/png'};base64,` + await e.async('base64')); else img.remove(); }
      html += `<section>${doc.body ? doc.body.innerHTML : ''}</section>`; ctx.progress((i + 1) / spine.length, `Reading chapter ${i + 1} of ${spine.length}`);
    }
    if (!html) throw new Error('Could not read any chapters from this EPUB (DRM-protected books are not supported).');
    return deliverHtml(ctx, html, baseName(ctx.files[0].name));
  },
},
{
  id: 'pdf-to-epub', name: 'PDF to EPUB', cat: 'from', icon: '📕', accept: '.pdf,application/pdf', hint: 'Works best with text-based PDFs (books, articles)',
  desc: 'Turn a text PDF into a reflowable EPUB e-book with chapters detected from headings — readable on any e-reader or phone.',
  fields: [{ key: 'title', label: 'Book title (optional)', type: 'text', default: '' }, { key: 'author', label: 'Author (optional)', type: 'text', default: '' }],
  async run({ files, opts, progress, ...ctx }) {
    const JSZip = await lib('jszip'), doc = await openPdfjs(files[0]), pages = [], sizes = {};
    for (let i = 1; i <= doc.numPages; i++) { const ls = (await pageLines(await doc.getPage(i))).map(r => ({ t: lineText(r).trim(), h: Math.round(r.h), y: r.y })); pages.push(ls); ls.forEach(l => { sizes[l.h] = (sizes[l.h] || 0) + l.t.length; }); progress(i / doc.numPages * .8, `Page ${i} of ${doc.numPages}`); }
    const body = +Object.entries(sizes).sort((a, b) => b[1] - a[1])[0]?.[0] || 12, chapters = []; let cur = null, para = [];
    const flush = () => { if (para.length) { (cur ??= { title: 'Start', html: '' }).html += `<p>${esc(para.join(' ').replace(/(\w)- (\w)/g, '$1$2'))}</p>\n`; para = []; } };
    const start = t => { flush(); cur = { title: t, html: `<h1>${esc(t)}</h1>\n` }; chapters.push(cur); };
    pages.forEach((ls, pi) => ls.forEach((l, i) => { const ratio = l.h / body, prev = ls[i - 1]; if (!l.t) return;
      if (ratio >= 1.45 && l.t.length < 90) start(l.t); else if (ratio >= 1.2 && l.t.length < 90) { flush(); (cur ??= (chapters.push({ title: 'Start', html: '' }), chapters[chapters.length - 1])).html += `<h2>${esc(l.t)}</h2>\n`; }
      else { if (prev && prev.y - l.y > l.h * 1.7) flush(); if (!cur) { cur = { title: 'Start', html: '' }; chapters.push(cur); } para.push(l.t); } }));
    flush(); const real = chapters.filter(c => c.html.replace(/<[^>]+>/g, '').trim());
    if (!real.length) throw new Error('No text found — scanned PDFs need OCR first.');
    if (real.length === 1 && doc.numPages > 12) { /* no headings: split into 10-page-ish parts */ real.length = 0; const all = chapters.map(c => c.html).join(''), parts = all.split('</p>\n').filter(Boolean), per = Math.ceil(parts.length / Math.ceil(doc.numPages / 10)); for (let i = 0; i < parts.length; i += per) real.push({ title: `Part ${real.length + 1}`, html: parts.slice(i, i + per).join('</p>\n') + '</p>\n' }); }
    const title = opts.title || baseName(files[0].name), id = 'urn:uuid:' + crypto.randomUUID(), z = new JSZip(), xh = (t, b) => `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><meta charset="utf-8"/><title>${esc(t)}</title><style>body{font-family:serif;line-height:1.5}h1,h2{font-family:sans-serif}</style></head><body>${b}</body></html>`;
    z.file('mimetype', 'application/epub+zip', { compression: 'STORE' }); z.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    real.forEach((c, i) => z.file(`OEBPS/ch${i + 1}.xhtml`, xh(c.title, c.html.replace(/<br>/g, '<br/>'))));
    z.file('OEBPS/nav.xhtml', xh('Contents', `<nav epub:type="toc"><h1>Contents</h1><ol>${real.map((c, i) => `<li><a href="ch${i + 1}.xhtml">${esc(c.title)}</a></li>`).join('')}</ol></nav>`));
    z.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${id}</dc:identifier><dc:title>${esc(title)}</dc:title>${opts.author ? `<dc:creator>${esc(opts.author)}</dc:creator>` : ''}<dc:language>en</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${real.map((c, i) => `<item id="c${i + 1}" href="ch${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${real.map((c, i) => `<itemref idref="c${i + 1}"/>`).join('')}</spine></package>`);
    ctx.setNote(`${real.length} chapter${real.length > 1 ? 's' : ''} created.`);
    return [{ name: baseName(files[0].name) + '.epub', blob: await z.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE' }) }];
  },
},
/* ============================ AI: data extraction & alt text ============================ */
{
  id: 'invoice-extract', name: 'Extract Invoice / Receipt Data', cat: 'ai', icon: '🧾', accept: '.pdf,application/pdf', badge: 'AI',
  desc: 'Pull the vendor, invoice number, dates, tax and total out of invoices and receipts into JSON and CSV. Rules first; optional on-device AI fills any gaps.',
  fields: [{ key: 'ai', label: 'Use on-device AI to fill missing fields (downloads a ~65 MB model once)', type: 'checkbox', default: false, wide: true }],
  async run({ files, opts, progress, ...ctx }) {
    const { pages } = await pagesText(files[0], (p, m) => progress(p * .5, m)), lines = pages.flat().map(l => l.trim()).filter(Boolean), text = lines.join('\n'), out = {};
    const num = '([\\d]{1,3}(?:[,.\\s]\\d{3})*(?:[.,]\\d{2})|\\d+(?:[.,]\\d{2})?)', cur = text.match(/(USD|EUR|GBP|INR|AUD|CAD|CHF|JPY|AED|SGD)|([$€£₹¥])/);
    const toNum = s => { s = s.replace(/\s/g, ''); const c = s.lastIndexOf(','), d = s.lastIndexOf('.'); return +(c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')); };
    const money = re => { const m = lines.map(l => (/sub\s*total/i.test(l) ? null : l.match(re))).filter(Boolean); return m.length ? toNum(m[m.length - 1][1]) : null; };
    out.currency = cur ? ({ '$': 'USD', '€': 'EUR', '£': 'GBP', '₹': 'INR', '¥': 'JPY' }[cur[0]] || cur[0]) : null;
    const gap = '[^\\n]{0,30}?', notPct = '(?![\\d%]|\\s*%)';
    out.total = money(new RegExp('(?:grand\\s*total|total\\s*due|amount\\s*due|balance\\s*due|total\\s*amount|amount\\s*payable)' + gap + num + notPct, 'i')) ?? money(new RegExp('\\btotal\\b' + gap + num + notPct, 'i'));
    out.subtotal = (() => { const m = lines.map(l => l.match(new RegExp('sub\\s*total' + gap + num + notPct, 'i'))).filter(Boolean); return m.length ? toNum(m[0][1]) : null; })();
    out.tax = money(new RegExp('(?:vat|gst|igst|cgst|sgst|sales\\s*tax|tax)\\b' + gap + num + notPct, 'i'));
    const tok = '([A-Z0-9][A-Z0-9\\-\\/]*\\d[A-Z0-9\\-\\/]*)', inv = text.match(new RegExp('(?:invoice|inv|bill|receipt|order)\\s*(?:no\\.?|number|num|#|id)\\s*[:#.\\-]?\\s*' + tok, 'i')) || text.match(new RegExp('(?:invoice|receipt)\\s*[:#]\\s*' + tok, 'i')); out.invoice_number = inv ? inv[1] : null;
    const dre = /(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|(?:\d{1,2}\s+)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(?:\d{1,2},?\s+)?\d{4})/i;
    const dueLine = lines.find(l => /due/i.test(l) && dre.test(l)), dateLine = lines.find(l => dre.test(l) && !/due/i.test(l)); out.date = dateLine ? dateLine.match(dre)[1] : null; out.due_date = dueLine ? dueLine.match(dre)[1] : null;
    out.vendor = lines.find(l => l.length > 2 && l.length < 60 && /[A-Za-z]{3}/.test(l) && !/invoice|receipt|bill to|tax|date|page \d/i.test(l)) || null;
    out.email = (text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/) || [null])[0]; out.phone = (text.match(/\+?\d[\d\s().-]{8,}\d/) || [null])[0]; out.website = (text.match(/https?:\/\/[^\s]+|www\.[^\s]+/) || [null])[0];
    if (opts.ai) {
      const qa = await aiPipe('question-answering', 'Xenova/distilbert-base-cased-distilled-squad', { dtype: 'q8' }, progress), ctxt = text.slice(0, 3500), Q = { vendor: 'Which company issued this document?', invoice_number: 'What is the invoice number?', date: 'What is the invoice date?', due_date: 'What is the due date?', total: 'What is the total amount due?' };
      for (const [k, q] of Object.entries(Q)) if (out[k] == null) { const r = await qa(q, ctxt); if (r.score > .2) out[k] = k === 'total' && /[\d]/.test(r.answer) ? toNum(r.answer.replace(/[^\d.,]/g, '')) : r.answer.trim(); progress(.6 + .08 * Object.keys(Q).indexOf(k), 'Asking the AI…'); }
    }
    const found = Object.values(out).filter(v => v != null).length; ctx.setNote(Object.entries(out).map(([k, v]) => `${k}: ${v ?? '—'}`).join('\n'));
    if (found < 2) ctx.setNote('Could not recognise much text. If this is a scan, run OCR first.\n' + (ctx.note || ''));
    const csv = Object.keys(out).map(csvCell).join(',') + '\n' + Object.values(out).map(csvCell).join(',');
    return [{ name: baseName(files[0].name) + '-data.json', blob: new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }) }, { name: baseName(files[0].name) + '-data.csv', blob: new Blob([csv], { type: 'text/csv' }) }];
  },
},
{
  id: 'image-alt-text', name: 'AI Image Alt-Text Generator', cat: 'ai', icon: '🏷️', accept: IMG_ACCEPT, badge: 'AI', hint: 'Add one or many images',
  desc: 'Describe images automatically for accessibility and SEO with an open captioning model that runs on your device.', fields: [],
  async run({ files, progress }) {
    progress(.02, 'Loading captioning model (~250 MB, first time only)…'); const cap = await aiPipe('image-to-text', 'Xenova/vit-gpt2-image-captioning', { dtype: 'q8' }, progress), f = files[0], url = URL.createObjectURL(f.file);
    try { progress(.8, 'Describing…'); const r = await cap(url, { max_new_tokens: 40 }), t = (r[0].generated_text || '').trim(); return [{ name: baseName(f.name) + '-alt.txt', blob: new Blob([t.charAt(0).toUpperCase() + t.slice(1) + '\n'], { type: 'text/plain' }) }]; }
    finally { URL.revokeObjectURL(url); }
  },
}
);

/* ---------- scanner helpers: perspective warp + clean-up ---------- */
function warpQuad(src, c, maxDim = 2200, ratio = 0) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let W0 = (d(c[0], c[1]) + d(c[3], c[2])) / 2, H0 = (d(c[0], c[3]) + d(c[1], c[2])) / 2;
  if (ratio) { const area = W0 * H0; W0 = Math.sqrt(area * ratio); H0 = W0 / ratio; }   // force an output shape (A4, square, card…) with the same pixel count
  const k = Math.min(1, maxDim / Math.max(W0, H0)), w = Math.max(2, Math.round(W0 * k)), hh = Math.max(2, Math.round(H0 * k));
  const sc = document.createElement('canvas'); sc.width = src.width; sc.height = src.height; const sx = sc.getContext('2d', { willReadFrequently: true }); sx.drawImage(src, 0, 0); const sd = sx.getImageData(0, 0, sc.width, sc.height).data, SW = sc.width, SH = sc.height;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = c, dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, hh2 = 0, a, b, cc = x0, dd, e, f = y0;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x3 - x0; dd = y1 - y0; e = y3 - y0; }
  else { const den = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / den; hh2 = (dx1 * dy3 - dx3 * dy1) / den; a = x1 - x0 + g * x1; b = x3 - x0 + hh2 * x3; dd = y1 - y0 + g * y1; e = y3 - y0 + hh2 * y3; }
  const out = document.createElement('canvas'); out.width = w; out.height = hh; const ox = out.getContext('2d'), od = ox.createImageData(w, hh), o = od.data;
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
    const u = i / (w - 1), v = j / (hh - 1), z = g * u + hh2 * v + 1, X = (a * u + b * v + cc) / z, Y = (dd * u + e * v + f) / z, xi = Math.floor(X), yi = Math.floor(Y), p = (j * w + i) * 4;
    if (xi < 0 || yi < 0 || xi >= SW - 1 || yi >= SH - 1) { o[p] = o[p + 1] = o[p + 2] = 255; o[p + 3] = 255; continue; }
    const fx = X - xi, fy = Y - yi, q = (yi * SW + xi) * 4;
    for (let ch = 0; ch < 3; ch++) o[p + ch] = (sd[q + ch] * (1 - fx) + sd[q + 4 + ch] * fx) * (1 - fy) + (sd[q + SW * 4 + ch] * (1 - fx) + sd[q + SW * 4 + 4 + ch] * fx) * fy; o[p + 3] = 255;
  }
  ox.putImageData(od, 0, 0); return out;
}
function cleanDoc(c, mode, thr = 165) {
  const w = c.width, hh = c.height, x = c.getContext('2d'), sm = document.createElement('canvas'); sm.width = Math.max(1, w >> 4); sm.height = Math.max(1, hh >> 4); sm.getContext('2d').drawImage(c, 0, 0, sm.width, sm.height);
  const bg = document.createElement('canvas'); bg.width = w; bg.height = hh; const bx = bg.getContext('2d', { willReadFrequently: true }); bx.filter = 'blur(6px)'; bx.drawImage(sm, 0, 0, w, hh);
  const b = bx.getImageData(0, 0, w, hh).data, d = x.getImageData(0, 0, w, hh), p = d.data;
  for (let k = 0; k < p.length; k += 4) { const lum = p[k] * .299 + p[k + 1] * .587 + p[k + 2] * .114, bl = Math.max(60, b[k] * .299 + b[k + 1] * .587 + b[k + 2] * .114), n = Math.min(255, lum * 255 / bl); if (mode === 'bw') p[k] = p[k + 1] = p[k + 2] = n < thr ? 0 : 255; else { const f = n / Math.max(1, lum); p[k] = Math.min(255, p[k] * f); p[k + 1] = Math.min(255, p[k + 1] * f); p[k + 2] = Math.min(255, p[k + 2] * f); const l2 = (p[k] + p[k + 1] + p[k + 2]) / 3, s = l2 > 200 ? 1.15 : 1; p[k] = Math.min(255, (p[k] - 128) * 1.25 * s + 140); p[k + 1] = Math.min(255, (p[k + 1] - 128) * 1.25 * s + 140); p[k + 2] = Math.min(255, (p[k + 2] - 128) * 1.25 * s + 140); } }
  x.putImageData(d, 0, 0);
}
