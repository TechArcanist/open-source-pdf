/* Open Source PDF — tool definitions.
   Each tool: { id, name, desc, cat, icon, accept, multiple, min, hint, fields[], run(ctx), onFiles?(ctx), ui?(ctx, root) }
   run() returns [{ name, blob }] (and may set ctx.note = "message"). */
'use strict';

const CATS = [
  ['all', 'All tools'], ['ai', 'AI (free, on-device)'], ['organize', 'Organize'], ['optimize', 'Optimize'],
  ['to', 'Convert to PDF'], ['from', 'Convert from PDF'], ['edit', 'Edit & Annotate'], ['analyze', 'Analyze & Extract'], ['security', 'Security'], ['text', 'Text & Office'], ['utility', 'QR, Barcode & Images'],
];
const CAT_COLOR = { ai: '#8b5cf6', text: '#ca8a04', utility: '#e11d48', analyze: '#0d9488', organize: 'var(--c-organize)', optimize: 'var(--c-optimize)', to: 'var(--c-to)', from: 'var(--c-from)', edit: 'var(--c-edit)', security: 'var(--c-security)' };

/* ---------- shared utilities ---------- */
const hexRgb = hex => { const n = parseInt(hex.slice(1), 16); return PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
const loadDoc = async (item, extra) => { await lib('pdflib'); return PDFLib.PDFDocument.load(await item.bytes(), { ignoreEncryption: true, updateMetadata: false, ...extra }); };
/* Pages that carry a /Rotate flag (very common in phone scans) are shown turned on screen, but PDF drawing uses the unturned page.
   viewSize/viewOn/viewOff let tools draw in "what you see" coordinates (origin bottom-left of the displayed page); vpRect converts
   a rectangle picked on the on-screen preview (origin top-left) into real PDF coordinates. */
const pageRot = p => ((p.getRotation().angle % 360) + 360) % 360;
const viewSize = p => { const { width, height } = p.getSize(); return pageRot(p) % 180 ? { width: height, height: width } : { width, height }; };
const viewOn = p => { const r = pageRot(p); if (!r) return; const { width: W, height: H } = p.getSize(); p.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(...(r === 90 ? [0, 1, -1, 0, W, 0] : r === 180 ? [-1, 0, 0, -1, W, H] : [0, -1, 1, 0, 0, H]))); };
const viewOff = p => { if (pageRot(p)) p.pushOperators(PDFLib.popGraphicsState()); };
const vpToPdf = (p, vx, vy) => { const { width: W, height: H } = p.getSize(), r = pageRot(p); return r === 90 ? [vy, vx] : r === 180 ? [W - vx, vy] : r === 270 ? [W - vy, H - vx] : [vx, H - vy]; };
const vpRect = (p, x, y, w, h) => { const a = vpToPdf(p, x, y), b = vpToPdf(p, x + w, y + h); return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) }; };
function safeText(font, text) {
  let set; try { set = new Set(font.getCharacterSet()); } catch { /* fall back to latin-1 */ }
  return [...text].map(c => { const cp = c.codePointAt(0); if (c === '\t') return '    '; if (c === '\n') return c; return (set ? set.has(cp) : cp < 256) ? c : '?'; }).join('');
}
const hasUnsafe = (font, text) => safeText(font, text).replace(/\n/g, '') !== text.replace(/\n/g, '').replace(/\t/g, '    ');
function stampText(page, font, text, pos, size, color, margin) {
  const { width, height } = viewSize(page);
  const w = font.widthOfTextAtSize(text, size);
  const [v, hz] = pos.split('-');
  const x = hz === 'left' ? margin : hz === 'right' ? width - margin - w : (width - w) / 2;
  const y = v === 'top' ? height - margin - size : margin;
  viewOn(page); page.drawText(text, { x, y, size, font, color }); viewOff(page);
}
const POS6 = [['bottom-center', 'Bottom center'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top-center', 'Top center'], ['top-right', 'Top right'], ['top-left', 'Top left']];
const PAGES_FIELD = (def = 'all', label = 'Pages') => ({ key: 'pages', label, type: 'text', default: def, help: 'e.g. 1-3, 5, 8-  ·  odd · even · last' });
const FONTS = [['Helvetica', 'Helvetica (sans)'], ['TimesRoman', 'Times (serif)'], ['Courier', 'Courier (mono)']];

async function pdfPageCount(item) { try { return (await loadDoc(item)).getPageCount(); } catch { return null; } }

/* re-render a PDF through pdf.js into a fresh image-based PDF (compress / grayscale / unlock / repair fallback) */
async function rebuildRaster(item, { scale = 1.5, quality = 0.7, gray = false, invisibleText = false, progress, password, process } = {}) {
  await lib('pdflib');
  const doc = await openPdfjs(item, password);
  const out = await PDFLib.PDFDocument.create();
  const font = invisibleText ? await out.embedFont(PDFLib.StandardFonts.Helvetica) : null;
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp1 = page.getViewport({ scale: 1 });
    const c = await renderPage(doc, i, scale);
    if (process) process(c);
    if (gray) {
      const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let k = 0; k < p.length; k += 4) { const g = p[k] * 0.299 + p[k + 1] * 0.587 + p[k + 2] * 0.114; p[k] = p[k + 1] = p[k + 2] = g; }
      x.putImageData(d, 0, 0);
    }
    const img = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', quality)));
    const np = out.addPage([vp1.width, vp1.height]);
    np.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    if (invisibleText) {
      const tc = await page.getTextContent();
      for (const it of tc.items) {
        const t = safeText(font, it.str || '').replace(/\n/g, ' ');
        if (!t.trim()) continue;
        const size = Math.max(1, Math.hypot(it.transform[0], it.transform[1]));
        const [vx, vy] = vp1.convertToViewportPoint(it.transform[4], it.transform[5]);
        try { np.drawText(t, { x: vx, y: vp1.height - vy, size, font, opacity: 0 }); } catch { /* skip glyph issues */ }
      }
    }
    progress && progress(i / doc.numPages, `Page ${i} of ${doc.numPages}`);
    page.cleanup();
  }
  return pdfBlob(await out.save());
}

/* signature pad: returns a canvas with .isBlank() */
function makeSigPad() {
  const c = h('canvas', { class: 'sigpad', width: 1040, height: 340 });
  const x = c.getContext('2d'); x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#111';
  let drawing = false, dirty = false;
  const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener('pointerdown', e => { drawing = true; c.setPointerCapture(e.pointerId); const [a, b] = pt(e); x.beginPath(); x.moveTo(a, b); x.lineTo(a + .1, b + .1); x.stroke(); dirty = true; });
  c.addEventListener('pointermove', e => { if (!drawing) return; const [a, b] = pt(e); x.lineTo(a, b); x.stroke(); });
  const end = () => { drawing = false; };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  c.isBlank = () => !dirty;
  c.clearPad = () => { x.clearRect(0, 0, c.width, c.height); dirty = false; };
  c.setColor = col => { x.strokeStyle = col; };
  return c;
}
/* crop transparent borders and return {canvas} */
function trimCanvas(c) {
  const x = c.getContext('2d'), { width: w, height: hgt } = c, d = x.getImageData(0, 0, w, hgt).data;
  let x0 = w, y0 = hgt, x1 = 0, y1 = 0;
  for (let y = 0; y < hgt; y++) for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return c;
  const pad = 6, o = document.createElement('canvas');
  o.width = x1 - x0 + 1 + pad * 2; o.height = y1 - y0 + 1 + pad * 2;
  o.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
  return o;
}
async function loadImageAny(file) {
  try { return await createImageBitmap(file); } catch {
    const url = URL.createObjectURL(file);
    try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Unsupported image: ' + file.name)); i.src = url; }); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
}
async function fileToPngBytes(file) {
  const bmp = await loadImageAny(file), c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
  return { bytes: await blobBytes(await canvasBlob(c)), w: c.width, h: c.height, bitmap: bmp };
}
function textToPngCanvas(text, size, color) {
  const k = 3, c = document.createElement('canvas'), x = c.getContext('2d');
  const lines = text.split('\n'); x.font = `${size * k}px Helvetica, Arial, "Noto Sans", sans-serif`;
  c.width = Math.ceil(Math.max(...lines.map(l => x.measureText(l).width)) + 4); c.height = Math.ceil(lines.length * size * k * 1.25 + 4);
  x.font = `${size * k}px Helvetica, Arial, "Noto Sans", sans-serif`; x.fillStyle = color; x.textBaseline = 'top';
  lines.forEach((l, i) => x.fillText(l, 2, 2 + i * size * k * 1.25));
  return { c, w: c.width / k, h: c.height / k };
}

/* ---------- docx writer (hand-rolled, no dependency beyond JSZip) ---------- */
async function buildDocx(blocks) {
  const JSZip = await lib('jszip'), z = new JSZip();
  const p = t => `<w:p><w:r><w:t xml:space="preserve">${esc(t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')}</w:t></w:r></w:p>`;
  const body = blocks.map(b => b === '\f' ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : p(b)).join('');
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
}

/* ---------- html-ish conversion shared by Word/HTML/Markdown/Excel -> PDF ---------- */
const CONVERT_FIELDS = (landscape = false) => [
  { key: 'method', label: 'Output method', type: 'select', default: 'image', options: [['image', 'Exact look (image-based, downloads a file)'], ['print', 'Selectable text (opens your browser “Save as PDF” dialog)']] },
  { key: 'size', label: 'Page size', type: 'select', default: 'a4', options: [['a4', 'A4'], ['letter', 'Letter'], ['legal', 'Legal'], ['a3', 'A3'], ['a5', 'A5']], showIf: o => o.method === 'image' },
  { key: 'landscape', label: 'Landscape', type: 'checkbox', default: landscape, showIf: o => o.method === 'image' },
  { key: 'margin', label: 'Margin (mm)', type: 'number', default: 12, min: 0, max: 50, showIf: o => o.method === 'image' },
];
async function deliverHtml(ctx, html, name) {
  html = cleanHtml(html);
  if (ctx.opts.method === 'print') {
    htmlToPdfPrint(html);
    ctx.setNote('Your browser’s print dialog opened — choose “Save as PDF” as the destination to get a PDF with selectable text.');
    return [];
  }
  const blob = await htmlToPdfImage(html, { size: ctx.opts.size, marginMm: +ctx.opts.margin, landscape: ctx.opts.landscape, progress: ctx.progress });
  return [{ name: name + '.pdf', blob }];
}

/* ---------- image extraction helper ---------- */
function pdfjsImageToCanvas(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  if (img.bitmap) { x.drawImage(img.bitmap, 0, 0); return c; }
  if (!img.data) return null;
  const out = x.createImageData(img.width, img.height), o = out.data, d = img.data, n = img.width * img.height;
  if (d.length === n * 4) o.set(d);
  else if (d.length === n * 3) for (let i = 0, j = 0; i < n; i++) { o[j++] = d[i * 3]; o[j++] = d[i * 3 + 1]; o[j++] = d[i * 3 + 2]; o[j++] = 255; }
  else if (d.length === n) for (let i = 0; i < n; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = d[i]; o[i * 4 + 3] = 255; }
  else if (d.length === Math.ceil(img.width / 8) * img.height) {
    const stride = Math.ceil(img.width / 8);
    for (let y = 0; y < img.height; y++) for (let xx = 0; xx < img.width; xx++) { const v = (d[y * stride + (xx >> 3)] >> (7 - (xx & 7)) & 1) ? 255 : 0, k = (y * img.width + xx) * 4; o[k] = o[k + 1] = o[k + 2] = v; o[k + 3] = 255; }
  } else return null;
  x.putImageData(out, 0, 0); return c;
}

/* ====================================================================== */
const TOOLS = [
/* ------------------------------ ORGANIZE ------------------------------ */
{
  id: 'merge', name: 'Merge PDF', cat: 'organize', icon: '🧩', multiple: true, min: 2, accept: '.pdf,application/pdf', reorder: true,
  desc: 'Combine several PDFs into one. Drag files (or use the arrows) to set the order.',
  hint: 'Add two or more PDF files',
  fields: [],
  async run({ files, progress }) {
    await lib('pdflib');
    const out = await PDFLib.PDFDocument.create();
    for (let i = 0; i < files.length; i++) {
      const src = await loadDoc(files[i]);
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
      progress((i + 1) / files.length, `Merged ${i + 1} of ${files.length}`);
    }
    return [{ name: 'merged.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'split', name: 'Split PDF', cat: 'organize', icon: '✂️', accept: '.pdf,application/pdf',
  desc: 'Split a PDF by page ranges, every N pages, or into single pages.',
  fields: [
    { key: 'mode', label: 'Split mode', type: 'select', default: 'ranges', options: [['ranges', 'Custom ranges (one file per range)'], ['every', 'Every N pages'], ['each', 'Every page (one file each)']] },
    { key: 'ranges', label: 'Ranges', type: 'text', default: '1-3, 4-6', help: 'Separate ranges with commas. Each range becomes its own PDF.', showIf: o => o.mode === 'ranges' },
    { key: 'n', label: 'Pages per file', type: 'number', default: 5, min: 1, showIf: o => o.mode === 'every' },
  ],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), total = src.getPageCount(), base = baseName(files[0].name);
    let groups;
    if (opts.mode === 'each') groups = [...Array(total).keys()].map(i => [i]);
    else if (opts.mode === 'every') { const n = Math.max(1, +opts.n | 0); groups = []; for (let i = 0; i < total; i += n) groups.push([...Array(Math.min(n, total - i)).keys()].map(k => i + k)); }
    else groups = opts.ranges.split(',').map(s => s.trim()).filter(Boolean).map(r => parseRange(r, total));
    const res = [];
    for (let g = 0; g < groups.length; g++) {
      const out = await PDFLib.PDFDocument.create();
      (await out.copyPages(src, groups[g])).forEach(p => out.addPage(p));
      const lab = groups[g].length === 1 ? `page-${groups[g][0] + 1}` : `pages-${groups[g][0] + 1}-${groups[g][groups[g].length - 1] + 1}`;
      res.push({ name: `${base}-${lab}.pdf`, blob: pdfBlob(await out.save()) });
      progress((g + 1) / groups.length, `Created ${g + 1} of ${groups.length}`);
    }
    return res;
  },
},
{
  id: 'remove-pages', name: 'Remove Pages', cat: 'organize', icon: '🗑️', accept: '.pdf,application/pdf',
  desc: 'Delete unwanted pages from a PDF.',
  fields: [PAGES_FIELD('', 'Pages to remove')],
  async run({ files, opts }) {
    const doc = await loadDoc(files[0]), total = doc.getPageCount();
    const kill = new Set(parseRange(opts.pages, total));
    if (kill.size >= total) throw new Error('You cannot remove every page.');
    [...kill].sort((a, b) => b - a).forEach(i => doc.removePage(i));
    return [{ name: baseName(files[0].name) + '-trimmed.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'extract-pages', name: 'Extract Pages', cat: 'organize', icon: '📑', accept: '.pdf,application/pdf',
  desc: 'Pull selected pages out into a new PDF (order is kept as you type it).',
  fields: [PAGES_FIELD('1-3', 'Pages to extract')],
  async run({ files, opts }) {
    const src = await loadDoc(files[0]), idx = parseRange(opts.pages, src.getPageCount());
    const out = await PDFLib.PDFDocument.create();
    (await out.copyPages(src, idx)).forEach(p => out.addPage(p));
    return [{ name: baseName(files[0].name) + '-extract.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'organize', name: 'Organize Pages', cat: 'organize', icon: '🗂️', accept: '.pdf,application/pdf', custom: true,
  desc: 'See every page as a thumbnail. Drag to reorder, rotate, delete, or insert blank pages.',
  fields: [],
  async ui(ctx, root) {
    const S = ctx.state, doc = await openPdfjs(ctx.files[0]);
    S.pages = [...Array(doc.numPages).keys()].map(i => ({ i, rot: 0, canvas: null }));
    S.total = doc.numPages;
    const grid = h('div', { class: 'pgrid' });
    const bar = h('div', { class: 'toolbar' },
      h('button', { type: 'button', class: 'mini', onclick: () => { S.pages.reverse(); draw(); } }, '⇅ Reverse'),
      h('button', { type: 'button', class: 'mini', onclick: () => { S.pages.forEach(p => p.rot = (p.rot + 90) % 360); draw(); } }, '↻ Rotate all'),
      h('button', { type: 'button', class: 'mini', onclick: () => { S.pages = [...S.pages.filter(p => !p.blank)].sort((a, b) => a.i - b.i).map(p => ({ ...p, rot: 0 })); draw(); } }, '↺ Reset'),
      h('span', { class: 'sub', id: 'pg-count' }));
    root.replaceChildren(bar, grid);
    let dragIdx = null;
    function draw() {
      grid.replaceChildren();
      $('#pg-count', root).textContent = S.pages.length + ' pages';
      S.pages.forEach((p, idx) => {
        const box = h('div', { class: 'pgbox' });
        if (p.blank) box.append(h('div', { style: 'width:90px;height:125px;background:#fff;border:1px dashed #999;display:grid;place-items:center;color:#999;font-size:.75rem' }, 'blank'));
        else if (p.canvas) { p.canvas.style.transform = `rotate(${p.rot}deg)`; box.append(p.canvas); }
        const card = h('div', { class: 'pg', draggable: 'true' }, box, h('div', { class: 'no' }, p.blank ? 'Blank' : 'Page ' + (p.i + 1)),
          h('div', { class: 'pgb' },
            h('button', { type: 'button', class: 'mini', title: 'Rotate left', onclick: () => { p.rot = (p.rot + 270) % 360; draw(); } }, '↺'),
            h('button', { type: 'button', class: 'mini', title: 'Rotate right', onclick: () => { p.rot = (p.rot + 90) % 360; draw(); } }, '↻'),
            h('button', { type: 'button', class: 'mini', title: 'Insert blank page after', onclick: () => { S.pages.splice(idx + 1, 0, { blank: true, rot: 0 }); draw(); } }, '＋'),
            h('button', { type: 'button', class: 'mini', title: 'Delete', onclick: () => { S.pages.splice(idx, 1); draw(); } }, '🗑')));
        card.addEventListener('dragstart', () => { dragIdx = idx; card.classList.add('dragging'); });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
        card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('over'); });
        card.addEventListener('dragleave', () => card.classList.remove('over'));
        card.addEventListener('drop', e => { e.preventDefault(); if (dragIdx == null || dragIdx === idx) return; const [m] = S.pages.splice(dragIdx, 1); S.pages.splice(idx, 0, m); dragIdx = null; draw(); });
        grid.append(card);
      });
    }
    draw();
    for (const p of [...S.pages]) { p.canvas = await renderPage(doc, p.i + 1, 0.35); draw(); }
  },
  async run({ files, state, progress }) {
    if (!state.pages?.length) throw new Error('The document would have no pages.');
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create();
    const { width: bw, height: bh } = src.getPage(0).getSize();
    for (let k = 0; k < state.pages.length; k++) {
      const p = state.pages[k];
      if (p.blank) { const pg = out.addPage([bw, bh]); if (p.rot) pg.setRotation(PDFLib.degrees(p.rot)); continue; }
      const [cp] = await out.copyPages(src, [p.i]);
      cp.setRotation(PDFLib.degrees((cp.getRotation().angle + p.rot) % 360));
      out.addPage(cp);
      progress((k + 1) / state.pages.length);
    }
    return [{ name: baseName(files[0].name) + '-organized.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'rotate', name: 'Rotate PDF', cat: 'organize', icon: '🔄', accept: '.pdf,application/pdf',
  desc: 'Rotate all pages, or only the ones you choose.',
  fields: [
    { key: 'angle', label: 'Rotation', type: 'select', default: '90', options: [['90', '90° clockwise'], ['180', '180°'], ['270', '90° counter-clockwise']] },
    PAGES_FIELD('all'),
  ],
  async run({ files, opts }) {
    const doc = await loadDoc(files[0]);
    parseRange(opts.pages, doc.getPageCount()).forEach(i => { const p = doc.getPage(i); p.setRotation(PDFLib.degrees((p.getRotation().angle + +opts.angle) % 360)); });
    return [{ name: baseName(files[0].name) + '-rotated.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'crop', name: 'Crop PDF', cat: 'organize', icon: '✂', accept: '.pdf,application/pdf',
  desc: 'Trim margins from the pages by entering how much to cut from each side.',
  fields: [
    { key: 'top', label: 'Top (mm)', type: 'number', default: 10, min: 0 }, { key: 'bottom', label: 'Bottom (mm)', type: 'number', default: 10, min: 0 },
    { key: 'left', label: 'Left (mm)', type: 'number', default: 10, min: 0 }, { key: 'right', label: 'Right (mm)', type: 'number', default: 10, min: 0 },
    PAGES_FIELD('all'),
  ],
  async run({ files, opts }) {
    const doc = await loadDoc(files[0]);
    parseRange(opts.pages, doc.getPageCount()).forEach(i => {
      const p = doc.getPage(i), { x, y, width, height } = p.getMediaBox();
      const l = opts.left * MM, r = opts.right * MM, t = opts.top * MM, b = opts.bottom * MM;
      if (l + r >= width || t + b >= height) throw new Error('Crop is larger than the page.');
      p.setCropBox(x + l, y + b, width - l - r, height - t - b);
    });
    return [{ name: baseName(files[0].name) + '-cropped.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'reverse', name: 'Reverse Pages', cat: 'organize', icon: '⏪', accept: '.pdf,application/pdf',
  desc: 'Flip the page order of a PDF (last page becomes first).', fields: [],
  async run({ files }) {
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create();
    (await out.copyPages(src, src.getPageIndices().reverse())).forEach(p => out.addPage(p));
    return [{ name: baseName(files[0].name) + '-reversed.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'resize', name: 'Resize Page Size', cat: 'organize', icon: '📐', accept: '.pdf,application/pdf',
  desc: 'Fit every page onto a standard paper size (A4, Letter…), scaling content to fit.',
  fields: [
    { key: 'size', label: 'New page size', type: 'select', default: 'a4', options: [['a4', 'A4'], ['letter', 'Letter'], ['legal', 'Legal'], ['a3', 'A3'], ['a5', 'A5']] },
    { key: 'orient', label: 'Orientation', type: 'select', default: 'auto', options: [['auto', 'Keep each page’s orientation'], ['portrait', 'Portrait'], ['landscape', 'Landscape']] },
  ],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create(), n = src.getPageCount();
    const emb = await out.embedPdf(src, src.getPageIndices());
    emb.forEach((e, i) => {
      let [w, h2] = PAGE_SIZES[opts.size];
      const land = opts.orient === 'auto' ? e.width > e.height : opts.orient === 'landscape';
      if (land) [w, h2] = [h2, w];
      const s = Math.min(w / e.width, h2 / e.height);
      out.addPage([w, h2]).drawPage(e, { x: (w - e.width * s) / 2, y: (h2 - e.height * s) / 2, width: e.width * s, height: e.height * s });
      progress((i + 1) / n);
    });
    return [{ name: baseName(files[0].name) + '-' + opts.size + '.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'nup', name: 'Multiple Pages per Sheet', cat: 'organize', icon: '🔲', accept: '.pdf,application/pdf',
  desc: 'Place 2, 4, 6 or 9 pages on one sheet — great for handouts and saving paper.',
  fields: [
    { key: 'per', label: 'Pages per sheet', type: 'select', default: '2', options: [['2', '2 (1×2)'], ['4', '4 (2×2)'], ['6', '6 (2×3)'], ['9', '9 (3×3)']] },
    { key: 'size', label: 'Sheet size', type: 'select', default: 'a4', options: [['a4', 'A4'], ['letter', 'Letter'], ['a3', 'A3']] },
    { key: 'border', label: 'Draw border around pages', type: 'checkbox', default: true },
  ],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create(), n = src.getPageCount();
    const per = +opts.per, [cols, rows] = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }[per];
    let [W, H] = PAGE_SIZES[opts.size]; if (per === 2 || per === 6) [W, H] = [H, W];
    const emb = await out.embedPdf(src, src.getPageIndices()), m = 18, cw = (W - m * (cols + 1)) / cols, ch = (H - m * (rows + 1)) / rows;
    let sheet;
    emb.forEach((e, i) => {
      const k = i % per; if (k === 0) sheet = out.addPage([W, H]);
      const c = k % cols, r = Math.floor(k / cols), s = Math.min(cw / e.width, ch / e.height);
      const w = e.width * s, hh = e.height * s, x = m + c * (cw + m) + (cw - w) / 2, y = H - m - (r + 1) * ch - r * m + (ch - hh) / 2;
      sheet.drawPage(e, { x, y, width: w, height: hh });
      if (opts.border) sheet.drawRectangle({ x, y, width: w, height: hh, borderColor: PDFLib.rgb(.6, .6, .6), borderWidth: .5 });
      progress((i + 1) / n);
    });
    return [{ name: baseName(files[0].name) + `-${per}up.pdf`, blob: pdfBlob(await out.save()) }];
  },
},

/* ------------------------------ OPTIMIZE ------------------------------ */
{
  id: 'compress', name: 'Compress PDF', cat: 'optimize', icon: '🗜️', accept: '.pdf,application/pdf',
  desc: 'Make PDFs smaller. “Light” keeps text and quality; “Strong” re-renders pages as images for the biggest savings.',
  fields: [
    { key: 'level', label: 'Compression level', type: 'select', default: 'light', options: [['light', 'Light — lossless, keeps text selectable'], ['medium', 'Medium — images, good quality (~110 DPI)'], ['strong', 'Strong — images, smallest file (~72 DPI)'], ['target', 'Target size — shrink until under a size limit']] },
    { key: 'targetMb', label: 'Target size (MB)', type: 'number', default: 1, min: 0.05, step: 0.05, help: 'Great for email and upload limits. Pages become images.', showIf: o => o.level === 'target' },
  ],
  async run({ files, opts, progress, ...ctx }) {
    const f = files[0];
    let blob;
    if (opts.level === 'target') {
      const limit = opts.targetMb * 1048576;
      const steps = [[1.5, .72], [1.25, .6], [1, .5], [.85, .42], [.7, .34], [.55, .28]];
      for (let i = 0; i < steps.length; i++) {
        blob = await rebuildRaster(f, { scale: steps[i][0], quality: steps[i][1], progress: (p, m) => progress((i + p) / steps.length, `Attempt ${i + 1}/${steps.length} · ${m || ''}`) });
        if (blob.size <= limit) break;
      }
      if (blob.size > limit) ctx.setNote(`Could not reach ${opts.targetMb} MB — this is the smallest result (${fmtSize(blob.size)}).`);
    } else if (opts.level === 'light') {
      const doc = await loadDoc(f);
      ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer'].forEach(k => doc['set' + k](k === 'Keywords' ? [] : ''));
      blob = pdfBlob(await doc.save({ useObjectStreams: true, addDefaultPage: false }));
    } else blob = await rebuildRaster(f, { scale: opts.level === 'medium' ? 1.5 : 1, quality: opts.level === 'medium' ? 0.72 : 0.5, progress });
    return [{ name: baseName(f.name) + '-compressed.pdf', blob, compareTo: f.size, orig: f }];
  },
},
{
  id: 'repair', name: 'Repair PDF', cat: 'optimize', icon: '🩹', accept: '.pdf,application/pdf',
  desc: 'Try to recover a damaged or oddly-structured PDF by rebuilding it page by page.',
  fields: [],
  async run({ files, progress, ...ctx }) {
    const f = files[0];
    try {
      const src = await loadDoc(f, { throwOnInvalidObject: false }), out = await PDFLib.PDFDocument.create();
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
      if (!out.getPageCount()) throw new Error('empty');
      return [{ name: baseName(f.name) + '-repaired.pdf', blob: pdfBlob(await out.save()) }];
    } catch {
      ctx.setNote('The structure could not be repaired directly, so pages were re-rendered as images instead.');
      return [{ name: baseName(f.name) + '-repaired.pdf', blob: await rebuildRaster(f, { scale: 2, quality: 0.85, invisibleText: true, progress }) }];
    }
  },
},
{
  id: 'ocr', name: 'OCR PDF', cat: 'optimize', icon: '🔍', accept: '.pdf,application/pdf,image/*', multiple: false,
  desc: 'Recognize text in scanned PDFs or images. Get a searchable PDF (original pages kept) or a plain-text file.',
  fields: [
    { key: 'lang', label: 'Document language', type: 'select', default: 'eng', options: [['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese'], ['nld', 'Dutch'], ['tur', 'Turkish'], ['pol', 'Polish'], ['rus', 'Russian (text output)'], ['hin', 'Hindi (text output)'], ['ara', 'Arabic (text output)'], ['chi_sim', 'Chinese Simplified (text output)'], ['jpn', 'Japanese (text output)'], ['kor', 'Korean (text output)'], ['ben', 'Bengali (text output)']] },
    { key: 'out', label: 'Output', type: 'select', default: 'pdf', options: [['pdf', 'Searchable PDF'], ['txt', 'Plain text (.txt)']] },
    PAGES_FIELD('all'),
  ],
  async run({ files, opts, progress }) {
    const f = files[0], latin = ['eng', 'spa', 'fra', 'deu', 'ita', 'por', 'nld', 'tur', 'pol'].includes(opts.lang);
    if (opts.out === 'pdf' && !latin) throw new Error('A searchable PDF layer supports Latin-script languages. Choose “Plain text” output for this language.');
    const T = await lib('tesseract'); await lib('pdflib');
    progress(0.02, 'Loading OCR engine & language data…');
    const worker = await T.createWorker(opts.lang, 1, { logger: m => { if (m.status === 'recognizing text') progress(null, `Recognizing… ${Math.round(m.progress * 100)}%`); } });
    try {
      let doc, srcPdf = null;
      if (f.isPdf) { doc = await openPdfjs(f); srcPdf = await loadDoc(f).catch(() => null); }
      const total = doc ? doc.numPages : 1, idx = doc ? parseRange(opts.pages, total) : [0];
      const out = opts.out === 'pdf' ? await PDFLib.PDFDocument.create() : null;
      const font = out ? await out.embedFont(PDFLib.StandardFonts.Helvetica) : null;
      let text = '';
      for (let k = 0; k < idx.length; k++) {
        const pn = idx[k] + 1; const scale = 2.2;
        let canvas, pw, ph, pdfPage = null;
        if (doc) { const pg = await doc.getPage(pn); const vp = pg.getViewport({ scale: 1 }); pw = vp.width; ph = vp.height; canvas = await renderPage(doc, pn, scale); }
        else { const im = await loadImageAny(f.file); canvas = document.createElement('canvas'); canvas.width = im.width; canvas.height = im.height; canvas.getContext('2d').drawImage(im, 0, 0); pw = im.width * .75; ph = im.height * .75; }
        const { data } = await worker.recognize(canvas);
        text += (idx.length > 1 ? `\n\n----- Page ${pn} -----\n\n` : '') + data.text;
        if (out) {
          let page;
          if (srcPdf) { [page] = await out.copyPages(srcPdf, [pn - 1]); out.addPage(page); }
          else { page = out.addPage([pw, ph]); const im = await out.embedJpg(await blobBytes(await canvasBlob(canvas, 'image/jpeg', .9))); page.drawImage(im, { x: 0, y: 0, width: pw, height: ph }); }
          const { width: W, height: H } = page.getSize(), sx = W / canvas.width, sy = H / canvas.height;
          for (const w of data.words || []) {
            const t = safeText(font, w.text).replace(/\n/g, ' ').trim(); if (!t) continue;
            const bw = (w.bbox.x1 - w.bbox.x0) * sx, bh = (w.bbox.y1 - w.bbox.y0) * sy;
            const size = Math.max(1, Math.min(bh * 1.05, bw / Math.max(1, font.widthOfTextAtSize(t, 1)) * 1.0));
            try { page.drawText(t, { x: w.bbox.x0 * sx, y: H - w.bbox.y1 * sy + bh * 0.2, size, font, opacity: 0 }); } catch { /* ignore */ }
          }
        }
        progress((k + 1) / idx.length, `Page ${k + 1} of ${idx.length}`);
      }
      if (opts.out === 'txt') return [{ name: baseName(f.name) + '-ocr.txt', blob: new Blob([text.trim()], { type: 'text/plain' }) }];
      return [{ name: baseName(f.name) + '-ocr.pdf', blob: pdfBlob(await out.save()) }];
    } finally { await worker.terminate(); }
  },
},
{
  id: 'grayscale', name: 'PDF to Grayscale', cat: 'optimize', icon: '🌑', accept: '.pdf,application/pdf',
  desc: 'Convert colour PDFs to black & white (greyscale) — ideal for printing.',
  fields: [{ key: 'q', label: 'Quality', type: 'select', default: '2', options: [['1.5', 'Standard (~108 DPI)'], ['2', 'High (~144 DPI)'], ['3', 'Print (~216 DPI)']] }],
  async run({ files, opts, progress }) {
    return [{ name: baseName(files[0].name) + '-gray.pdf', blob: await rebuildRaster(files[0], { scale: +opts.q, quality: 0.85, gray: true, invisibleText: true, progress }) }];
  },
},
{
  id: 'flatten', name: 'Flatten PDF', cat: 'optimize', icon: '📎', accept: '.pdf,application/pdf',
  desc: 'Turn fillable form fields into regular page content so they can no longer be edited.',
  fields: [],
  async run({ files, ...ctx }) {
    const doc = await loadDoc(files[0]);
    const form = doc.getForm(), n = form.getFields().length;
    form.flatten();
    ctx.setNote(n ? `Flattened ${n} form field${n > 1 ? 's' : ''}.` : 'This PDF had no form fields — nothing needed flattening.');
    return [{ name: baseName(files[0].name) + '-flattened.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'metadata', name: 'Edit PDF Metadata', cat: 'optimize', icon: '🏷️', batch: false, accept: '.pdf,application/pdf',
  desc: 'View and change title, author, subject and keywords — or strip them all for privacy.',
  fields: [
    { key: 'title', label: 'Title', type: 'text', default: '' }, { key: 'author', label: 'Author', type: 'text', default: '' },
    { key: 'subject', label: 'Subject', type: 'text', default: '' }, { key: 'keywords', label: 'Keywords (comma-separated)', type: 'text', default: '' },
    { key: 'creator', label: 'Creator', type: 'text', default: '' }, { key: 'producer', label: 'Producer', type: 'text', default: '' },
    { key: 'clear', label: 'Remove all metadata', type: 'checkbox', default: false, wide: true },
  ],
  async onFiles({ files, setOpt }) {
    const d = await loadDoc(files[0]);
    setOpt('title', d.getTitle() || ''); setOpt('author', d.getAuthor() || ''); setOpt('subject', d.getSubject() || '');
    setOpt('keywords', d.getKeywords() || ''); setOpt('creator', d.getCreator() || ''); setOpt('producer', d.getProducer() || '');
  },
  async run({ files, opts }) {
    const d = await loadDoc(files[0]), c = opts.clear;
    d.setTitle(c ? '' : opts.title); d.setAuthor(c ? '' : opts.author); d.setSubject(c ? '' : opts.subject);
    d.setKeywords(c ? [] : opts.keywords.split(',').map(s => s.trim()).filter(Boolean));
    d.setCreator(c ? '' : opts.creator); d.setProducer(c ? '' : opts.producer);
    return [{ name: baseName(files[0].name) + '-meta.pdf', blob: pdfBlob(await d.save({ updateFieldAppearances: false })) }];
  },
},

/* ------------------------------ TO PDF ------------------------------ */
{
  id: 'images-to-pdf', name: 'Image to PDF', cat: 'to', icon: '🖼️', multiple: true, accept: 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.svg', reorder: true,
  desc: 'Turn JPG, PNG, WebP, GIF, BMP or AVIF images into a single PDF.', hint: 'Add one or more images',
  fields: [
    { key: 'size', label: 'Page size', type: 'select', default: 'a4', options: [['fit', 'Same as image'], ['a4', 'A4'], ['letter', 'Letter'], ['legal', 'Legal'], ['a5', 'A5']] },
    { key: 'orient', label: 'Orientation', type: 'select', default: 'auto', options: [['auto', 'Automatic'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], showIf: o => o.size !== 'fit' },
    { key: 'margin', label: 'Margin (mm)', type: 'number', default: 0, min: 0, max: 60 },
    { key: 'small', label: 'Reduce file size (JPEG, 80%)', type: 'checkbox', default: false },
  ],
  run: imagesToPdf,
},
{
  id: 'scan-to-pdf', name: 'Scan to PDF', cat: 'to', icon: '📷', multiple: true, capture: true, accept: 'image/*', reorder: true,
  desc: 'On a phone, snap photos of paper documents with your camera and save them as one PDF.', hint: 'Tap to take photos (or choose pictures)',
  fields: [
    { key: 'size', label: 'Page size', type: 'select', default: 'a4', options: [['fit', 'Same as photo'], ['a4', 'A4'], ['letter', 'Letter']] },
    { key: 'orient', label: 'Orientation', type: 'select', default: 'portrait', options: [['auto', 'Automatic'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], showIf: o => o.size !== 'fit' },
    { key: 'margin', label: 'Margin (mm)', type: 'number', default: 5, min: 0, max: 60 },
    { key: 'small', label: 'Reduce file size (JPEG, 80%)', type: 'checkbox', default: true },
  ],
  run: imagesToPdf,
},
{
  id: 'text-to-pdf', name: 'Text to PDF', cat: 'to', icon: '📝', accept: '.txt,.log,.csv,.json,.xml,.md,.js,.py,.css,.html,text/*', min: 0, optionalFiles: true,
  desc: 'Convert a text file — or text you paste — into a clean, paginated PDF.', hint: 'Choose a text file or paste text below',
  fields: [
    { key: 'text', label: 'Or paste your text here', type: 'textarea', default: '', wide: true },
    { key: 'font', label: 'Font', type: 'select', default: 'Helvetica', options: FONTS },
    { key: 'size', label: 'Font size (pt)', type: 'number', default: 11, min: 6, max: 40 },
    { key: 'page', label: 'Page size', type: 'select', default: 'a4', options: [['a4', 'A4'], ['letter', 'Letter'], ['legal', 'Legal']] },
    { key: 'margin', label: 'Margin (mm)', type: 'number', default: 20, min: 5, max: 60 },
    { key: 'num', label: 'Add page numbers', type: 'checkbox', default: true },
  ],
  async run({ files, opts, progress }) {
    await lib('pdflib');
    let text = opts.text || '';
    if (files.length) text = (await Promise.all(files.map(f => f.file.text()))).join('\n\n');
    if (!text.trim()) throw new Error('Choose a text file or paste some text.');
    const doc = await PDFLib.PDFDocument.create(), font = await doc.embedFont(PDFLib.StandardFonts[opts.font]);
    const [W, H] = PAGE_SIZES[opts.page], m = opts.margin * MM, size = +opts.size, lh = size * 1.35, maxW = W - 2 * m;
    const lines = [];
    for (const raw of safeText(font, text.replace(/\r/g, '')).split('\n')) {
      if (!raw) { lines.push(''); continue; }
      let cur = '';
      for (const word of raw.split(/(\s+)/)) {
        if (font.widthOfTextAtSize(cur + word, size) <= maxW) { cur += word; continue; }
        if (cur.trim()) { lines.push(cur.trimEnd()); cur = ''; }
        let w = word.trimStart();
        while (font.widthOfTextAtSize(w, size) > maxW) { let k = w.length; while (k > 1 && font.widthOfTextAtSize(w.slice(0, k), size) > maxW) k--; lines.push(w.slice(0, k)); w = w.slice(k); }
        cur = w;
      }
      lines.push(cur.trimEnd());
    }
    const perPage = Math.max(1, Math.floor((H - 2 * m) / lh));
    const pages = Math.max(1, Math.ceil(lines.length / perPage));
    for (let p = 0; p < pages; p++) {
      const page = doc.addPage([W, H]);
      lines.slice(p * perPage, (p + 1) * perPage).forEach((l, i) => l && page.drawText(l, { x: m, y: H - m - size - i * lh, size, font }));
      if (opts.num) { const t = `${p + 1} / ${pages}`; page.drawText(t, { x: (W - font.widthOfTextAtSize(t, 9)) / 2, y: m / 2.2, size: 9, font, color: PDFLib.rgb(.45, .45, .45) }); }
      progress((p + 1) / pages);
    }
    return [{ name: (files[0] ? baseName(files[0].name) : 'text') + '.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'word-to-pdf', name: 'Word to PDF', cat: 'to', icon: '📘', accept: '.docx', hint: 'Add a .docx file',
  desc: 'Convert Word documents (.docx) to PDF, keeping headings, lists, tables and images.',
  fields: CONVERT_FIELDS(false),
  async run(ctx) {
    const m = await lib('mammoth');
    const r = await m.convertToHtml({ arrayBuffer: (await ctx.files[0].bytes()).slice().buffer });
    return deliverHtml(ctx, r.value, baseName(ctx.files[0].name));
  },
},
{
  id: 'excel-to-pdf', name: 'Excel / CSV to PDF', cat: 'to', icon: '📗', accept: '.xlsx,.xls,.csv,.ods', hint: 'Add an Excel, ODS or CSV file',
  desc: 'Convert spreadsheets to PDF. Every sheet becomes a section of the document.',
  fields: CONVERT_FIELDS(true),
  async run(ctx) {
    const X = await lib('xlsx');
    const wb = X.read(await ctx.files[0].bytes(), { type: 'array' });
    const html = wb.SheetNames.map(n => `<h2>${esc(n)}</h2>${X.utils.sheet_to_html(wb.Sheets[n], { header: '', footer: '' })}`).join('');
    return deliverHtml(ctx, html, baseName(ctx.files[0].name));
  },
},
{
  id: 'html-to-pdf', name: 'HTML to PDF', cat: 'to', icon: '🌐', accept: '.html,.htm,text/html', min: 0, optionalFiles: true, hint: 'Choose an HTML file or paste HTML below',
  desc: 'Render HTML (a file or pasted code) to PDF. Scripts are removed for safety.',
  fields: [{ key: 'html', label: 'Or paste HTML here', type: 'textarea', default: '<h1>Hello PDF</h1>\n<p>Edit me, then press <b>Run</b>.</p>', wide: true }, ...CONVERT_FIELDS(false)],
  async run(ctx) {
    const html = ctx.files.length ? await ctx.files[0].file.text() : ctx.opts.html;
    if (!html.trim()) throw new Error('Provide an HTML file or paste some HTML.');
    return deliverHtml(ctx, html, ctx.files[0] ? baseName(ctx.files[0].name) : 'page');
  },
},
{
  id: 'markdown-to-pdf', name: 'Markdown to PDF', cat: 'to', icon: '⬇️', accept: '.md,.markdown,.txt', min: 0, optionalFiles: true, hint: 'Choose a .md file or paste Markdown below',
  desc: 'Turn Markdown (README files, notes, docs) into a nicely formatted PDF.',
  fields: [{ key: 'md', label: 'Or paste Markdown here', type: 'textarea', default: '# Hello\n\nWrite **Markdown** here.\n\n- Lists\n- Tables\n- `code`', wide: true }, ...CONVERT_FIELDS(false)],
  async run(ctx) {
    const md = ctx.files.length ? await ctx.files[0].file.text() : ctx.opts.md;
    if (!md.trim()) throw new Error('Provide a Markdown file or paste some Markdown.');
    return deliverHtml(ctx, mdToHtml(md), ctx.files[0] ? baseName(ctx.files[0].name) : 'document');
  },
},

/* ------------------------------ FROM PDF ------------------------------ */
{
  id: 'pdf-to-jpg', name: 'PDF to JPG', cat: 'from', icon: '🖼', accept: '.pdf,application/pdf',
  desc: 'Convert every page (or chosen pages) of a PDF into JPG images.',
  fields: [
    { key: 'dpi', label: 'Resolution', type: 'select', default: '150', options: [['72', 'Screen (72 DPI)'], ['150', 'Good (150 DPI)'], ['200', 'High (200 DPI)'], ['300', 'Print (300 DPI)']] },
    { key: 'q', label: 'JPG quality', type: 'range', default: 90, min: 40, max: 100 },
    PAGES_FIELD('all'),
  ],
  run: ctx => pdfToImages(ctx, 'jpg'),
},
{
  id: 'pdf-to-png', name: 'PDF to PNG', cat: 'from', icon: '🏞️', accept: '.pdf,application/pdf',
  desc: 'Convert PDF pages into lossless PNG images (optionally with transparent background).',
  fields: [
    { key: 'dpi', label: 'Resolution', type: 'select', default: '150', options: [['72', 'Screen (72 DPI)'], ['150', 'Good (150 DPI)'], ['200', 'High (200 DPI)'], ['300', 'Print (300 DPI)']] },
    { key: 'transparent', label: 'Transparent background', type: 'checkbox', default: false },
    PAGES_FIELD('all'),
  ],
  run: ctx => pdfToImages(ctx, 'png'),
},
{
  id: 'pdf-to-text', name: 'PDF to Text', cat: 'from', icon: '🔤', accept: '.pdf,application/pdf',
  desc: 'Extract all the text from a PDF into a plain .txt file.',
  fields: [{ key: 'sep', label: 'Add “Page N” separators', type: 'checkbox', default: true }, PAGES_FIELD('all')],
  async run({ files, opts, progress, ...ctx }) {
    const doc = await openPdfjs(files[0]), idx = parseRange(opts.pages, doc.numPages);
    let out = '';
    for (let k = 0; k < idx.length; k++) {
      const lines = await pageLines(await doc.getPage(idx[k] + 1));
      if (opts.sep && idx.length > 1) out += `\n----- Page ${idx[k] + 1} -----\n\n`;
      out += lines.map(lineText).join('\n') + '\n';
      progress((k + 1) / idx.length, `Page ${k + 1} of ${idx.length}`);
    }
    if (!out.replace(/[-\s]|Page \d+/g, '')) ctx.setNote('No text found — this looks like a scanned PDF. Run it through “OCR PDF” first.');
    return [{ name: baseName(files[0].name) + '.txt', blob: new Blob([out.trim() + '\n'], { type: 'text/plain' }) }];
  },
},
{
  id: 'pdf-to-word', name: 'PDF to Word', cat: 'from', icon: '📘', accept: '.pdf,application/pdf',
  desc: 'Convert a PDF into an editable Word (.docx) document — text and paragraphs are extracted.',
  fields: [{ key: 'breaks', label: 'Keep page breaks', type: 'checkbox', default: true }],
  async run({ files, opts, progress, ...ctx }) {
    const doc = await openPdfjs(files[0]), blocks = []; let chars = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      const paras = toParagraphs(await pageLines(await doc.getPage(i)));
      paras.forEach(p => { chars += p.length; blocks.push(p); });
      if (opts.breaks && i < doc.numPages) blocks.push('\f');
      progress(i / doc.numPages, `Page ${i} of ${doc.numPages}`);
    }
    if (!chars) ctx.setNote('No text found — this looks like a scanned PDF. Run it through “OCR PDF” (text output) first.');
    return [{ name: baseName(files[0].name) + '.docx', blob: await buildDocx(blocks.length ? blocks : ['']) }];
  },
},
{
  id: 'pdf-to-excel', name: 'PDF to Excel', cat: 'from', icon: '📗', accept: '.pdf,application/pdf',
  desc: 'Extract tables and tabular text from a PDF into an Excel (.xlsx) workbook.',
  fields: [{ key: 'one', label: 'Put all pages on one sheet', type: 'checkbox', default: true }, { key: 'gap', label: 'Column gap sensitivity', type: 'range', default: 12, min: 4, max: 40, help: 'Lower = more columns.' }],
  async run({ files, opts, progress, ...ctx }) {
    const X = await lib('xlsx'), doc = await openPdfjs(files[0]), wb = X.utils.book_new(); let all = [], rows = 0;
    const num = s => /^-?[\d,]+(\.\d+)?$/.test(s) && /\d/.test(s) ? Number(s.replace(/,/g, '')) : s;
    for (let i = 1; i <= doc.numPages; i++) {
      const aoa = (await pageLines(await doc.getPage(i))).map(r => {
        const cells = rowToCells(r, +opts.gap);
        return cells.map(num);
      });
      rows += aoa.length;
      if (opts.one) all = all.concat(aoa); else X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Page ' + i);
      progress(i / doc.numPages, `Page ${i} of ${doc.numPages}`);
    }
    if (opts.one) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(all), 'PDF');
    if (!rows) ctx.setNote('No text found — this looks like a scanned PDF. Run it through “OCR PDF” first.');
    const buf = X.write(wb, { type: 'array', bookType: 'xlsx' });
    return [{ name: baseName(files[0].name) + '.xlsx', blob: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }];
  },
},
{
  id: 'pdf-to-pptx', name: 'PDF to PowerPoint', cat: 'from', icon: '📙', accept: '.pdf,application/pdf',
  desc: 'Turn each PDF page into a PowerPoint slide (page image, with text added to the speaker notes).',
  fields: [{ key: 'dpi', label: 'Image resolution', type: 'select', default: '150', options: [['110', 'Standard (110 DPI)'], ['150', 'Good (150 DPI)'], ['200', 'High (200 DPI)']] }],
  async run({ files, opts, progress }) {
    const P = await lib('pptx'), doc = await openPdfjs(files[0]);
    const pres = new P(), vp = (await doc.getPage(1)).getViewport({ scale: 1 }), w = vp.width / 72, hh = vp.height / 72;
    pres.defineLayout({ name: 'PDF', width: w, height: hh }); pres.layout = 'PDF';
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await renderPage(doc, i, opts.dpi / 72), s = pres.addSlide();
      s.addImage({ data: c.toDataURL('image/jpeg', 0.88), x: 0, y: 0, w, h: hh });
      const t = (await pageLines(await doc.getPage(i))).map(lineText).join('\n'); if (t) s.addNotes(t);
      progress(i / doc.numPages, `Slide ${i} of ${doc.numPages}`);
    }
    return [{ name: baseName(files[0].name) + '.pptx', blob: await pres.write({ outputType: 'blob' }) }];
  },
},
{
  id: 'pdf-to-html', name: 'PDF to HTML', cat: 'from', icon: '🌐', accept: '.pdf,application/pdf',
  desc: 'Convert a PDF into a clean, self-contained HTML web page.',
  fields: [],
  async run({ files, progress }) {
    const doc = await openPdfjs(files[0]); let body = '';
    for (let i = 1; i <= doc.numPages; i++) {
      body += `<section><h2>Page ${i}</h2>${toParagraphs(await pageLines(await doc.getPage(i))).map(p => `<p>${esc(p)}</p>`).join('')}</section>\n`;
      progress(i / doc.numPages, `Page ${i} of ${doc.numPages}`);
    }
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(baseName(files[0].name))}</title><style>body{font:16px/1.65 system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#222}section{border-bottom:1px solid #ddd;padding-bottom:1rem;margin-bottom:1.5rem}h2{font-size:.85rem;color:#888;text-transform:uppercase;letter-spacing:.06em}</style><body>${body}</body></html>`;
    return [{ name: baseName(files[0].name) + '.html', blob: new Blob([html], { type: 'text/html' }) }];
  },
},
{
  id: 'extract-images', name: 'Extract Images', cat: 'from', icon: '🎞️', accept: '.pdf,application/pdf',
  desc: 'Pull out every embedded picture from a PDF as separate PNG files.',
  fields: [{ key: 'min', label: 'Ignore images smaller than (px)', type: 'number', default: 50, min: 0 }, PAGES_FIELD('all')],
  async run({ files, opts, progress, ...ctx }) {
    const doc = await openPdfjs(files[0]), idx = parseRange(opts.pages, doc.numPages), OPS = pdfjsLib.OPS, res = [], seen = new Set();
    for (let k = 0; k < idx.length; k++) {
      const page = await doc.getPage(idx[k] + 1), ops = await page.getOperatorList();
      for (let j = 0; j < ops.fnArray.length; j++) {
        const fn = ops.fnArray[j]; let img = null, key = null;
        if (fn === OPS.paintImageXObject || fn === OPS.paintJpegXObject) {
          key = ops.argsArray[j][0]; if (seen.has(key + '@' + idx[k])) continue; seen.add(key + '@' + idx[k]);
          img = await new Promise(r => { const store = key.startsWith('g_') ? page.commonObjs : page.objs; try { store.get(key, r); } catch { r(null); } });
        } else if (fn === OPS.paintInlineImageXObject) img = ops.argsArray[j][0];
        if (!img || img.width < opts.min || img.height < opts.min) continue;
        const c = pdfjsImageToCanvas(img); if (!c) continue;
        res.push({ name: `${baseName(files[0].name)}-p${idx[k] + 1}-img${res.length + 1}.png`, blob: await canvasBlob(c) });
      }
      progress((k + 1) / idx.length, `Page ${k + 1} of ${idx.length} · ${res.length} images`);
    }
    if (!res.length) ctx.setNote('No embedded images were found (the pages may be vector graphics or scans stored in an unsupported format). Try “PDF to JPG” instead.');
    return res;
  },
},

/* ------------------------------ EDIT ------------------------------ */
{
  id: 'edit', name: 'Edit PDF', cat: 'edit', icon: '✏️', accept: '.pdf,application/pdf', custom: true, badge: 'Editor',
  desc: 'Add text, highlights, whiteout, redaction boxes, drawings, images and signatures directly on your pages.',
  fields: [
    { key: 'flatten', label: 'Flatten pages to images when saving (makes redaction permanent)', type: 'checkbox', default: false, wide: true },
  ],
  ui: editorUI,
  run: editorSave,
},
{
  id: 'sign', name: 'Sign PDF', cat: 'edit', icon: '✍️', accept: '.pdf,application/pdf',
  desc: 'Draw your signature (or upload an image) and stamp it onto the page you choose.',
  fields: [
    { key: 'sig', label: 'Draw your signature', type: 'signature', wide: true },
    { key: 'sigfile', label: 'Or upload a signature image (PNG with transparent background works best)', type: 'file', accept: 'image/*', wide: true },
    { key: 'sigcolor', label: 'Ink colour', type: 'color', default: '#111111' },
    PAGES_FIELD('last', 'Pages to sign'),
    { key: 'pos', label: 'Position', type: 'select', default: 'bottom-right', options: [['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['bottom-center', 'Bottom center'], ['middle-center', 'Center'], ['top-right', 'Top right'], ['top-left', 'Top left']] },
    { key: 'width', label: 'Signature width (% of page)', type: 'range', default: 28, min: 8, max: 70 },
    { key: 'date', label: 'Add today’s date under the signature', type: 'checkbox', default: false },
  ],
  async run({ files, opts }) {
    let png, aspect;
    if (opts.sigfile) { const r = await fileToPngBytes(opts.sigfile); png = r.bytes; aspect = r.h / r.w; }
    else if (opts.sig && !opts.sig.isBlank()) {
      const src = opts.sig, tmp = document.createElement('canvas'); tmp.width = src.width; tmp.height = src.height;
      const x = tmp.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = opts.sigcolor; x.fillRect(0, 0, tmp.width, tmp.height);
      const t = trimCanvas(tmp); png = await blobBytes(await canvasBlob(t)); aspect = t.height / t.width;
    } else throw new Error('Draw your signature or upload an image first.');
    const doc = await loadDoc(files[0]), img = await doc.embedPng(png), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    parseRange(opts.pages, doc.getPageCount()).forEach(i => {
      const p = doc.getPage(i), { width: W, height: H } = viewSize(p), w = W * opts.width / 100, hh = w * aspect, m = 36;
      const [v, hz] = opts.pos.split('-');
      const x = hz === 'left' ? m : hz === 'right' ? W - m - w : (W - w) / 2, y = v === 'top' ? H - m - hh : v === 'middle' ? (H - hh) / 2 : m + (opts.date ? 14 : 0);
      viewOn(p); p.drawImage(img, { x, y, width: w, height: hh });
      if (opts.date) p.drawText(new Date().toLocaleDateString(), { x, y: y - 12, size: 9, font, color: PDFLib.rgb(.3, .3, .3) });
      viewOff(p);
    });
    return [{ name: baseName(files[0].name) + '-signed.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'page-numbers', name: 'Add Page Numbers', cat: 'edit', icon: '🔢', accept: '.pdf,application/pdf',
  desc: 'Number your pages with a custom format, position, size and starting number.',
  fields: [
    { key: 'fmt', label: 'Format', type: 'text', default: 'Page {n} of {total}', help: 'Use {n} for the number and {total} for page count.' },
    { key: 'pos', label: 'Position', type: 'select', default: 'bottom-center', options: POS6 },
    { key: 'start', label: 'First number', type: 'number', default: 1 },
    { key: 'size', label: 'Font size', type: 'number', default: 11, min: 6, max: 48 },
    { key: 'color', label: 'Colour', type: 'color', default: '#333333' },
    { key: 'skipFirst', label: 'Skip the first page', type: 'checkbox', default: false },
    PAGES_FIELD('all'),
  ],
  run: ctx => stampPages(ctx, o => o.fmt, null),
},
{
  id: 'header-footer', name: 'Header & Footer', cat: 'edit', icon: '📰', accept: '.pdf,application/pdf',
  desc: 'Add a running header and/or footer with text, dates and page numbers.',
  fields: [
    { key: 'header', label: 'Header text', type: 'text', default: '{filename}', help: 'Placeholders: {n} {total} {date} {filename}' },
    { key: 'footer', label: 'Footer text', type: 'text', default: 'Page {n} of {total}' },
    { key: 'align', label: 'Alignment', type: 'select', default: 'center', options: [['center', 'Center'], ['left', 'Left'], ['right', 'Right']] },
    { key: 'size', label: 'Font size', type: 'number', default: 10, min: 6, max: 36 },
    { key: 'color', label: 'Colour', type: 'color', default: '#444444' },
    PAGES_FIELD('all'),
  ],
  run: ctx => stampPages(ctx, null, true),
},
{
  id: 'watermark', name: 'Add Watermark', cat: 'edit', icon: '💧', accept: '.pdf,application/pdf',
  desc: 'Stamp text or an image across your pages — single, centred or tiled.',
  fields: [
    { key: 'text', label: 'Watermark text', type: 'text', default: 'CONFIDENTIAL' },
    { key: 'img', label: 'Or watermark image (overrides text)', type: 'file', accept: 'image/*' },
    { key: 'size', label: 'Text size', type: 'number', default: 64, min: 8, max: 300 },
    { key: 'color', label: 'Colour', type: 'color', default: '#ff0000' },
    { key: 'opacity', label: 'Opacity (%)', type: 'range', default: 25, min: 5, max: 100 },
    { key: 'rotate', label: 'Rotation (°)', type: 'number', default: 45, min: -180, max: 180 },
    { key: 'layout', label: 'Layout', type: 'select', default: 'center', options: [['center', 'Single, centered'], ['tile', 'Tiled across page']] },
    { key: 'under', label: 'Place behind page content', type: 'checkbox', default: false },
    PAGES_FIELD('all'),
  ],
  async run({ files, opts }) {
    const doc = await loadDoc(files[0]), font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    let img = null, ia = 1;
    if (opts.img) { const r = await fileToPngBytes(opts.img); img = await doc.embedPng(r.bytes); ia = r.h / r.w; }
    else if (!opts.text.trim()) throw new Error('Enter watermark text or choose an image.');
    const text = img ? '' : safeText(font, opts.text), color = hexRgb(opts.color), op = opts.opacity / 100, rad = opts.rotate * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const pages = parseRange(opts.pages, doc.getPageCount());
    for (const i of pages) {
      const p = doc.getPage(i), { width: W, height: H } = viewSize(p); viewOn(p);
      const bw = img ? W * 0.5 : font.widthOfTextAtSize(text, opts.size), bh = img ? W * 0.5 * ia : opts.size;
      const place = (cx, cy) => {
        if (img) {
          const x = cx - (bw / 2) * cos + (bh / 2) * sin, y = cy - (bw / 2) * sin - (bh / 2) * cos;
          p.drawImage(img, { x, y, width: bw, height: bh, rotate: PDFLib.degrees(opts.rotate), opacity: op });
        } else {
          const x = cx - (bw / 2) * cos + (bh / 3) * sin, y = cy - (bw / 2) * sin - (bh / 3) * cos;
          p.drawText(text, { x, y, size: opts.size, font, color, opacity: op, rotate: PDFLib.degrees(opts.rotate) });
        }
      };
      if (opts.layout === 'center') place(W / 2, H / 2);
      else { const sx = bw * 1.5 + 30, sy = bh * 3 + 40; for (let y = 0, r = 0; y < H + sy; y += sy, r++) for (let x = (r % 2) * sx / 2; x < W + sx; x += sx) place(x, y); }
      viewOff(p);
      if (opts.under) { /* pdf-lib appends; move the newly added content stream to the front so it sits behind the page */
        try { const arr = p.node.Contents(); if (arr && arr.size && arr.size() > 1) { const last = arr.get(arr.size() - 1); arr.remove(arr.size() - 1); arr.insert(0, last); } } catch { /* leave on top */ }
      }
    }
    return [{ name: baseName(files[0].name) + '-watermarked.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'redact', name: 'Redact PDF', cat: 'edit', icon: '⬛', accept: '.pdf,application/pdf', badge: 'Permanent',
  desc: 'Permanently black out words or phrases wherever they appear. Pages are flattened to images so the hidden text is truly gone.',
  fields: [
    { key: 'words', label: 'Words / phrases to redact (one per line)', type: 'textarea', default: '', wide: true },
    { key: 'regex', label: 'Treat lines as regular expressions', type: 'checkbox', default: false },
    { key: 'dpi', label: 'Output quality', type: 'select', default: '2', options: [['1.5', 'Standard (~108 DPI)'], ['2', 'High (~144 DPI)'], ['3', 'Print (~216 DPI)']] },
  ],
  async run({ files, opts, progress, ...ctx }) {
    const terms = opts.words.split('\n').map(s => s.trim()).filter(Boolean);
    if (!terms.length) throw new Error('Enter at least one word or phrase to redact.');
    await lib('pdflib'); const doc = await openPdfjs(files[0]), out = await PDFLib.PDFDocument.create(); let hits = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i), vp = page.getViewport({ scale: opts.dpi }), c = await renderPage(doc, i, +opts.dpi), x = c.getContext('2d');
      const tc = await page.getTextContent(); x.fillStyle = '#000'; const mx = document.createElement('canvas').getContext('2d');
      const items = tc.items;
      for (const parts of matchRanges(tc, terms, { regex: opts.regex })) {
        for (const [k, [la, lb]] of parts) {
          const it = items[k], size = Math.hypot(it.transform[2], it.transform[3]) || 10, fam = tc.styles[it.fontName]?.fontFamily || 'sans-serif', str = [...it.str].join('');
          mx.font = `100px ${fam}`; const tot = mx.measureText(str).width || 1, a = it.width * mx.measureText(str.slice(0, la)).width / tot, w = it.width * mx.measureText(str.slice(la, lb)).width / tot;
          const pad = Math.max(1.5, size * 0.15);   // safety margin so no partial glyphs peek out
          const [x1, y1] = vp.convertToViewportPoint(it.transform[4] + (la === 0 ? -pad : a - pad / 2), it.transform[5] - size * 0.3);
          const [x2, y2] = vp.convertToViewportPoint(it.transform[4] + (lb >= str.length ? it.width + pad : a + w + pad / 2), it.transform[5] + size * 0.95);
          x.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        }
        hits++;
      }
      const vp1 = page.getViewport({ scale: 1 }), img = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', .9)));
      out.addPage([vp1.width, vp1.height]).drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      progress(i / doc.numPages, `Page ${i} of ${doc.numPages}`);
    }
    ctx.setNote(hits ? `Redacted ${hits} match${hits > 1 ? 'es' : ''}. Pages were flattened to images, so the covered text is permanently removed.` : 'No matches were found — the output is an unchanged (flattened) copy. If this is a scan, run OCR first.');
    return [{ name: baseName(files[0].name) + '-redacted.pdf', blob: pdfBlob(await out.save()) }];
  },
},

/* ------------------------------ SECURITY ------------------------------ */
{
  id: 'protect', name: 'Protect PDF', cat: 'security', icon: '🔐', accept: '.pdf,application/pdf',
  desc: 'Encrypt a PDF with a password and choose what others are allowed to do with it.',
  fields: [
    { key: 'pw', label: 'Password to open the file', type: 'password', default: '', wide: true },
    { key: 'pw2', label: 'Repeat password', type: 'password', default: '', wide: true },
    { key: 'owner', label: 'Owner password (optional, controls permissions)', type: 'password', default: '', wide: true },
    { key: 'print', label: 'Allow printing', type: 'checkbox', default: true },
    { key: 'copy', label: 'Allow copying text', type: 'checkbox', default: true },
    { key: 'modify', label: 'Allow editing', type: 'checkbox', default: false },
  ],
  async run({ files, opts }) {
    if (!opts.pw) throw new Error('Enter a password.');
    if (opts.pw !== opts.pw2) throw new Error('The two passwords do not match.');
    if (/[^\x20-\x7e]/.test(opts.pw + opts.owner)) throw new Error('Please use only standard keyboard characters (letters, digits, symbols) in the password — other characters are not reliably supported by PDF viewers.');
    const E = await encryptLib(), doc = await E.PDFDocument.load(await files[0].bytes(), { ignoreEncryption: true, updateMetadata: false });
    const randomOwner = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    doc.encrypt({ userPassword: opts.pw, ownerPassword: opts.owner || randomOwner,
      permissions: { printing: opts.print ? 'highResolution' : false, copying: !!opts.copy, modifying: !!opts.modify, annotating: !!opts.modify, fillingForms: !!opts.modify, contentAccessibility: true, documentAssembly: !!opts.modify } });
    return [{ name: baseName(files[0].name) + '-protected.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'unlock', name: 'Unlock PDF', cat: 'security', icon: '🔓', accept: '.pdf,application/pdf',
  desc: 'Remove password protection and restrictions. Pages are re-rendered at high quality with a hidden text layer so they stay searchable.',
  fields: [
    { key: 'pw', label: 'Current password (leave empty if the file only has restrictions)', type: 'password', default: '', wide: true },
    { key: 'q', label: 'Quality', type: 'select', default: '2.5', options: [['2', 'Good (~144 DPI)'], ['2.5', 'High (~180 DPI)'], ['3.5', 'Very high (~250 DPI)']] },
  ],
  async run({ files, opts, progress }) {
    if (!files[0].password && opts.pw) files[0].password = opts.pw;
    return [{ name: baseName(files[0].name) + '-unlocked.pdf', blob: await rebuildRaster(files[0], { scale: +opts.q, quality: 0.9, invisibleText: true, progress, password: opts.pw || undefined }) }];
  },
},
];

/* ====================================================================== */
async function imagesToPdf({ files, opts, progress }) {
  await lib('pdflib');
  const doc = await PDFLib.PDFDocument.create(), m = opts.margin * MM;
  for (let i = 0; i < files.length; i++) {
    const f = files[i].file, bmp = await loadImageAny(f), c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const x = c.getContext('2d'), jpeg = opts.small || /jpe?g/i.test(f.type);
    if (jpeg) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(bmp, 0, 0);
    const bytes = await blobBytes(await canvasBlob(c, jpeg ? 'image/jpeg' : 'image/png', opts.small ? 0.8 : 0.92));
    const img = jpeg ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    let W, H;
    if (opts.size === 'fit') { W = img.width * .75 + 2 * m; H = img.height * .75 + 2 * m; }
    else {
      [W, H] = PAGE_SIZES[opts.size];
      const land = opts.orient === 'auto' ? img.width > img.height : opts.orient === 'landscape';
      if (land) [W, H] = [H, W];
    }
    const page = doc.addPage([W, H]), s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height, opts.size === 'fit' ? .75 : Infinity);
    const w = img.width * s, hh = img.height * s;
    page.drawImage(img, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh });
    progress((i + 1) / files.length, `Image ${i + 1} of ${files.length}`);
  }
  return [{ name: files.length === 1 ? baseName(files[0].name) + '.pdf' : 'images.pdf', blob: pdfBlob(await doc.save()) }];
}

async function pdfToImages({ files, opts, progress }, fmt) {
  const doc = await openPdfjs(files[0]), idx = parseRange(opts.pages, doc.numPages), res = [], base = baseName(files[0].name);
  for (let k = 0; k < idx.length; k++) {
    const c = await renderPage(doc, idx[k] + 1, opts.dpi / 72, { bg: fmt === 'png' && opts.transparent ? null : '#fff' });
    res.push({ name: `${base}-${idx[k] + 1}.${fmt}`, blob: await canvasBlob(c, fmt === 'jpg' ? 'image/jpeg' : 'image/png', (opts.q || 92) / 100), preview: true });
    progress((k + 1) / idx.length, `Page ${k + 1} of ${idx.length}`);
  }
  return res;
}

/* Finds phrases on a PDF.js text page across text fragments and line breaks. Plain terms ignore spacing, line breaks, curly quotes, ligatures and
   (unless cs) case; a pasted multi-line paragraph is also tried as one phrase. Returns one Map per match: text fragment index -> [from, to) characters. */
function matchRanges(tc, terms, { regex = false, cs = false } = {}) {
  const norm = ch => { ch = ch.normalize('NFKC').replace(/[‘’‛]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―−]/g, '-'); return cs ? ch : ch.toLowerCase(); };
  const squash = s => [...s].filter(ch => !/\s/.test(ch)).map(norm).join('');
  const items = tc.items; let full = ''; const owner = [], start = [];
  items.forEach((it, k) => { start[k] = full.length; for (const ch of it.str) { full += ch; owner.push(k); } if (it.hasEOL) { full += '\n'; owner.push(-1); } else if (it.str && k < items.length - 1) { full += ' '; owner.push(-1); } });
  const ranges = [];
  if (regex) for (const t of terms) { const r = new RegExp(t, cs ? 'g' : 'gi'); let m; while ((m = r.exec(full))) { if (m[0]) ranges.push([m.index, m.index + m[0].length]); else r.lastIndex++; } }
  else {
    const sqTerms = [...new Set([...terms, ...(terms.length > 1 ? [terms.join(' ')] : [])])].map(squash).filter(Boolean);
    let sq = ''; const sqMap = [];
    for (let p = 0; p < full.length; p++) { if (/\s/.test(full[p])) continue; for (const ch of norm(full[p])) { sq += ch; sqMap.push(p); } }
    for (const t of sqTerms) for (let at = sq.indexOf(t); at >= 0; at = sq.indexOf(t, at + 1)) ranges.push([sqMap[at], sqMap[at + t.length - 1] + 1]);
  }
  return ranges.map(([s, e]) => { const parts = new Map(); for (let p = s; p < e; p++) { const k = owner[p]; if (k < 0) continue; const loc = p - start[k], q = parts.get(k); if (!q) parts.set(k, [loc, loc + 1]); else q[1] = loc + 1; } return parts; });
}
async function stampPages(ctx, pnFmt, headerFooter) {
  const { files, opts } = ctx, doc = await loadDoc(files[0]), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), total = doc.getPageCount();
  const color = hexRgb(opts.color), name = baseName(files[0].name), date = new Date().toLocaleDateString();
  const sub = (t, n) => safeText(font, t.replace(/\{n\}/g, n).replace(/\{total\}/g, total).replace(/\{date\}/g, date).replace(/\{filename\}/g, name));
  const idx = parseRange(opts.pages, total);
  idx.forEach(i => {
    if (opts.skipFirst && i === 0) return;
    const p = doc.getPage(i);
    if (pnFmt) stampText(p, font, sub(opts.fmt, (Number.isFinite(+opts.start) ? +opts.start : 1) + i - (opts.skipFirst ? 1 : 0)), opts.pos, +opts.size, color, 28);
    else {
      if (opts.header.trim()) stampText(p, font, sub(opts.header, i + 1), 'top-' + opts.align, +opts.size, color, 28);
      if (opts.footer.trim()) stampText(p, font, sub(opts.footer, i + 1), 'bottom-' + opts.align, +opts.size, color, 28);
    }
  });
  return [{ name: name + (pnFmt ? '-numbered.pdf' : '-hf.pdf'), blob: pdfBlob(await doc.save()) }];
}

/* ====================================================================== */
/* Editor                                                                 */
/* ====================================================================== */
async function editorUI(ctx, root) {
  const S = ctx.state, doc = await openPdfjs(ctx.files[0]);
  Object.assign(S, { doc, page: 1, anns: {}, tool: 'text', img: null, color: '#d32f2f', size: 16, rectMode: 'highlight', imgW: 25 });
  const first = await doc.getPage(1), fw = first.getViewport({ scale: 1 }).width;
  S.scale = Math.min(1.8, 820 / fw);
  const base = h('canvas'), ov = h('canvas', { class: 'ov' }), wrap = h('div', { class: 'ed-wrap' }, base, ov), stage = h('div', { class: 'ed-stage' }, wrap);
  const pageLbl = h('span', { class: 'sub' });
  const btns = {};
  const setTool = t => { S.tool = t; Object.entries(btns).forEach(([k, b]) => b.classList.toggle('on', k === t)); ov.style.cursor = t === 'delete' ? 'not-allowed' : 'crosshair'; };
  const tb = (id, label, title) => (btns[id] = h('button', { type: 'button', class: 'mini', title, onclick: () => setTool(id) }, label));
  const colorIn = h('input', { type: 'color', value: S.color, title: 'Colour', oninput: e => { S.color = e.target.value; } });
  const sizeIn = h('input', { type: 'number', value: S.size, min: 6, max: 120, title: 'Text size / line width', style: 'width:70px', oninput: e => { S.size = +e.target.value || 16; } });
  const rectSel = h('select', { style: 'width:auto', title: 'Rectangle style', onchange: e => { S.rectMode = e.target.value; if (S.rectMode === 'custom') setTool('rect'); } },
    ...[['highlight', 'Highlight'], ['whiteout', 'Whiteout'], ['redact', 'Redact (black)'], ['custom', 'Box (colour)']].map(([v, l]) => h('option', { value: v }, l)));
  const imgFile = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { const f = e.target.files[0]; if (f) { await useImage(f); } e.target.value = ''; } });
  async function useImage(f) { const r = await fileToPngBytes(f); S.img = { bitmap: r.bitmap, bytes: r.bytes, w: r.w, h: r.h }; setTool('image'); toast('Click on the page to place the image'); }
  const sigBox = h('div', { hidden: true, style: 'margin:8px 0' });
  const pad = makeSigPad();
  sigBox.append(pad, h('div', { class: 'toolbar' },
    h('button', { type: 'button', class: 'mini', style: 'padding:0 12px', onclick: async () => { if (pad.isBlank()) return toast('Draw your signature first'); const t = trimCanvas(pad); S.img = { bitmap: t, bytes: await blobBytes(await canvasBlob(t)), w: t.width, h: t.height }; sigBox.hidden = true; setTool('image'); toast('Click on the page to place the signature'); } }, 'Use signature'),
    h('button', { type: 'button', class: 'mini', style: 'padding:0 12px', onclick: () => pad.clearPad() }, 'Clear')));
  const undo = () => { const L = S.anns[S.page]; if (L?.length) { L.pop(); redraw(); } };
  const bar = h('div', { class: 'toolbar' },
    tb('text', 'T Text', 'Add text'), tb('edit', '✎ Edit text', 'Click existing text on the page to change it'), tb('rect', '▭ Box', 'Highlight / whiteout / redact'), rectSel, tb('draw', '✏ Draw', 'Freehand draw'),
    tb('image', '🖼 Image', 'Place an image'), h('button', { type: 'button', class: 'mini', title: 'Choose image…', onclick: () => imgFile.click() }, '…'),
    h('button', { type: 'button', class: 'mini', title: 'Draw a signature', onclick: () => { sigBox.hidden = !sigBox.hidden; } }, '✍ Sign'),
    tb('delete', '🗑 Erase', 'Click an item to delete it'), h('button', { type: 'button', class: 'mini', onclick: undo }, '↶ Undo'),
    h('span', { class: 'sep' }), colorIn, sizeIn, h('span', { class: 'sep' }),
    h('button', { type: 'button', class: 'mini', onclick: () => go(S.page - 1) }, '◀'), pageLbl, h('button', { type: 'button', class: 'mini', onclick: () => go(S.page + 1) }, '▶'), imgFile);
  root.replaceChildren(bar, sigBox, stage);
  setTool('text');

  const measure = (a, s) => { const x = ov.getContext('2d'); x.font = `${a.size * s}px Helvetica, Arial, sans-serif`; const ls = a.text.split('\n'); return { w: Math.max(...ls.map(l => x.measureText(l).width)) / s, h: ls.length * a.size * 1.2 }; };
  async function go(n) { if (n < 1 || n > doc.numPages) return; S.page = n; await paint(); }
  async function paint() {
    const pg = await doc.getPage(S.page), vp = pg.getViewport({ scale: S.scale });
    base.width = ov.width = Math.ceil(vp.width); base.height = ov.height = Math.ceil(vp.height);
    const bx = base.getContext('2d'); bx.fillStyle = '#fff'; bx.fillRect(0, 0, base.width, base.height);
    await pg.render({ canvasContext: bx, viewport: vp }).promise;
    pageLbl.textContent = `Page ${S.page} / ${doc.numPages}`;
    redraw();
  }
  function redraw(extra) { const x = ov.getContext('2d'); x.clearRect(0, 0, ov.width, ov.height); (S.anns[S.page] || []).forEach(a => drawAnn(x, a, S.scale)); if (extra) drawAnn(x, extra, S.scale); }
  const pos = e => { const r = ov.getBoundingClientRect(); return [(e.clientX - r.left) * ov.width / r.width / S.scale, (e.clientY - r.top) * ov.height / r.height / S.scale]; };
  const add = a => { (S.anns[S.page] ??= []).push(a); redraw(); };
  const rectStyle = () => ({ highlight: ['#ffeb3b', .4], whiteout: ['#ffffff', 1], redact: ['#000000', 1], custom: [S.color, 1] })[S.rectMode];
  let drag = null;
  ov.addEventListener('pointerdown', e => {
    if (e.button) return; const [x, y] = pos(e);
    if (S.tool === 'text') { textInput(x, y); e.preventDefault(); return; }
    if (S.tool === 'edit') { editExisting(x, y); e.preventDefault(); return; }
    if (S.tool === 'image') { if (!S.img) { imgFile.click(); return; } const w = fw * S.imgW / 100, hh = w * S.img.h / S.img.w; add({ type: 'image', x: x - w / 2, y: y - hh / 2, w, h: hh, img: S.img }); return; }
    if (S.tool === 'delete') { const L = S.anns[S.page] || []; for (let i = L.length - 1; i >= 0; i--) if (hit(L[i], x, y)) { L.splice(i, 1); redraw(); break; } return; }
    ov.setPointerCapture(e.pointerId); drag = { x, y, pts: [[x, y]] };
  });
  ov.addEventListener('pointermove', e => {
    if (!drag) return; const [x, y] = pos(e);
    if (S.tool === 'rect') { const [c, o] = rectStyle(); redraw({ type: 'rect', x: Math.min(x, drag.x), y: Math.min(y, drag.y), w: Math.abs(x - drag.x), h: Math.abs(y - drag.y), color: c, opacity: o }); }
    else if (S.tool === 'draw') { drag.pts.push([x, y]); redraw({ type: 'draw', pts: drag.pts, color: S.color, width: Math.max(1, S.size / 4) }); }
  });
  const finish = e => {
    if (!drag) return; const [x, y] = pos(e), d = drag; drag = null;
    if (S.tool === 'rect' && Math.abs(x - d.x) > 2 && Math.abs(y - d.y) > 2) { const [c, o] = rectStyle(); add({ type: 'rect', x: Math.min(x, d.x), y: Math.min(y, d.y), w: Math.abs(x - d.x), h: Math.abs(y - d.y), color: c, opacity: o }); }
    else if (S.tool === 'draw' && d.pts.length > 1) add({ type: 'draw', pts: d.pts, color: S.color, width: Math.max(1, S.size / 4) });
    else redraw();
  };
  ov.addEventListener('pointerup', finish); ov.addEventListener('pointercancel', () => { drag = null; redraw(); });
  function textInput(x, y, o = {}) {
    const r = ov.getBoundingClientRect(), k = r.width / ov.width, size = o.size ?? S.size, color = o.color ?? S.color, sizePx = size * S.scale * k;
    const inp = h('textarea', { class: 'ed-in', rows: 1, style: `left:${x * S.scale * k + 12}px;top:${y * S.scale * k + 12}px;font-size:${sizePx}px;color:${color};height:${sizePx * 1.3}px;width:${Math.max(200, (o.w || 0) * S.scale * k + 20)}px;min-height:0;resize:both;overflow:hidden` });
    inp.value = o.initial || ''; stage.append(inp); inp.focus(); inp.select(); let done = false;
    const commit = () => { if (done) return; done = true; const t = inp.value; inp.remove(); if (o.cover && t === o.initial) return; if (o.cover) add({ type: 'rect', ...o.cover, opacity: 1 }); if (t.trim()) add({ type: 'text', x, y, text: t, size, color }); };
    inp.addEventListener('blur', commit); inp.addEventListener('keydown', e => { if (e.key === 'Escape') { inp.value = o.initial || ''; commit(); } if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); } });
  }
  /* click existing PDF text: cover it with the page background colour and type the replacement on top */
  async function editExisting(x, y) {
    const pg = await doc.getPage(S.page), vp1 = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent();
    const it = tc.items.find(i => { if (!i.str.trim()) return false; const sz = Math.hypot(i.transform[2], i.transform[3]), bx = i.transform[4], by = vp1.height - i.transform[5] - sz * 0.85; return x >= bx - 2 && x <= bx + i.width + 2 && y >= by - 2 && y <= by + sz * 1.2 + 2; });
    if (!it) return toast('No text here — click directly on a word of the original text.');
    const sz = Math.hypot(it.transform[2], it.transform[3]), bx = it.transform[4], by = vp1.height - it.transform[5] - sz * 0.85, bw = it.width, bh = sz * 1.2, bctx = base.getContext('2d', { willReadFrequently: true });
    const px = (v) => Math.max(0, Math.round(v * S.scale)), d = bctx.getImageData(px(bx), px(by), Math.max(1, px(bw)), Math.max(1, px(bh))).data;
    let dark = [0, 0, 0], min = 999; for (let i = 0; i < d.length; i += 4) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; if (l < min) { min = l; dark = [d[i], d[i + 1], d[i + 2]]; } }
    const bg = bctx.getImageData(Math.max(0, px(bx) - 3), px(by + bh / 2), 1, 1).data, hex = c => '#' + [...c].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
    textInput(bx, by, { initial: it.str, size: Math.round(sz * 10) / 10, color: min < 140 ? hex(dark) : '#000000', w: bw, cover: { x: bx - 1.5, y: by - 1, w: bw + 3, h: bh + 2, color: hex(bg) } });
  }
  function hit(a, x, y) {
    if (a.type === 'text') { const m = measure(a, S.scale); return x >= a.x && x <= a.x + m.w && y >= a.y && y <= a.y + m.h; }
    if (a.type === 'rect' || a.type === 'image') return x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h;
    return a.pts.some(([px, py]) => Math.hypot(px - x, py - y) < 8);
  }
  await paint();
}
function drawAnn(x, a, s) {
  x.save();
  if (a.type === 'rect') { x.globalAlpha = a.opacity; x.fillStyle = a.color; x.fillRect(a.x * s, a.y * s, a.w * s, a.h * s); }
  else if (a.type === 'text') { x.fillStyle = a.color; x.textBaseline = 'alphabetic'; x.font = `${a.size * s}px Helvetica, Arial, sans-serif`; a.text.split('\n').forEach((l, i) => x.fillText(l, a.x * s, (a.y + a.size * 0.8 + i * a.size * 1.2) * s)); }
  else if (a.type === 'draw') { x.strokeStyle = a.color; x.lineWidth = a.width * s; x.lineCap = x.lineJoin = 'round'; x.beginPath(); a.pts.forEach(([px, py], i) => i ? x.lineTo(px * s, py * s) : x.moveTo(px * s, py * s)); x.stroke(); }
  else if (a.type === 'image') x.drawImage(a.img.bitmap, a.x * s, a.y * s, a.w * s, a.h * s);
  x.restore();
}
async function editorSave({ files, opts, state: S, progress }) {
  const pagesWith = Object.keys(S.anns).filter(k => S.anns[k]?.length);
  if (!pagesWith.length) throw new Error('Nothing to save yet — add some text, shapes or images first.');
  await lib('pdflib');
  if (opts.flatten) {
    const out = await PDFLib.PDFDocument.create();
    for (let i = 1; i <= S.doc.numPages; i++) {
      const sc = 2.2, c = await renderPage(S.doc, i, sc), x = c.getContext('2d'), vp1 = (await S.doc.getPage(i)).getViewport({ scale: 1 });
      (S.anns[i] || []).forEach(a => drawAnn(x, a, sc));
      const img = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', .9)));
      out.addPage([vp1.width, vp1.height]).drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      progress(i / S.doc.numPages);
    }
    return [{ name: baseName(files[0].name) + '-edited.pdf', blob: pdfBlob(await out.save()) }];
  }
  const doc = await loadDoc(files[0]), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), embedded = new Map();
  for (const k of pagesWith) {
    const p = doc.getPage(+k - 1), { height: H } = viewSize(p); viewOn(p);
    for (const a of S.anns[k]) {
      if (a.type === 'rect') p.drawRectangle({ x: a.x, y: H - a.y - a.h, width: a.w, height: a.h, color: hexRgb(a.color), opacity: a.opacity, borderWidth: 0 });
      else if (a.type === 'text') {
        if (hasUnsafe(font, a.text)) { const t = textToPngCanvas(a.text, a.size, a.color), im = await doc.embedPng(await blobBytes(await canvasBlob(t.c))); p.drawImage(im, { x: a.x, y: H - a.y - t.h, width: t.w, height: t.h }); }
        else a.text.split('\n').forEach((l, i) => l && p.drawText(safeText(font, l), { x: a.x, y: H - (a.y + a.size * 0.8 + i * a.size * 1.2), size: a.size, font, color: hexRgb(a.color) }));
      } else if (a.type === 'draw') {
        for (let i = 1; i < a.pts.length; i++) p.drawLine({ start: { x: a.pts[i - 1][0], y: H - a.pts[i - 1][1] }, end: { x: a.pts[i][0], y: H - a.pts[i][1] }, thickness: a.width, color: hexRgb(a.color), lineCap: PDFLib.LineCapStyle.Round });
      } else if (a.type === 'image') {
        let im = embedded.get(a.img); if (!im) embedded.set(a.img, im = await doc.embedPng(a.img.bytes));
        p.drawImage(im, { x: a.x, y: H - a.y - a.h, width: a.w, height: a.h });
      }
    }
    viewOff(p);
  }
  return [{ name: baseName(files[0].name) + '-edited.pdf', blob: pdfBlob(await doc.save()) }];
}
