/* Open Source PDF — advanced tools (batch 2): compare, Bates, forms, QR, booklet, AI-free summaries, sanitize … */
'use strict';

const _PD = () => PDFLib; // pdf-lib global, loaded lazily by app before run()
async function pagesText(item, progress, range) {
  const doc = await openPdfjs(item), n = doc.numPages, out = [];
  const idx = range ? parseRange(range, n) : [...Array(n).keys()];
  for (let k = 0; k < idx.length; k++) {
    out.push((await pageLines(await doc.getPage(idx[k] + 1))).map(lineText));
    progress && progress((k + 1) / idx.length, `Reading page ${k + 1} of ${idx.length}`);
  }
  return { pages: out, idx, doc };
}
function lineDiff(a, b) { // returns [{t:'=',s,ia,ib},{t:'-',s,ia},{t:'+',s,ib}]
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const ops = []; for (let i = 0; i < s; i++) ops.push({ t: '=', s: a[i], ia: i, ib: i });
  const A = a.slice(s, ea), B = b.slice(s, eb), n = A.length, m = B.length;
  if (n * m > 2.5e7) { A.forEach((x, i) => ops.push({ t: '-', s: x, ia: s + i })); B.forEach((x, i) => ops.push({ t: '+', s: x, ib: s + i })); }
  else {
    const W = m + 1, L = new Uint32Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * W + j] = A[i] === B[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { ops.push({ t: '=', s: A[i], ia: s + i, ib: s + j }); i++; j++; }
      else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) { ops.push({ t: '-', s: A[i], ia: s + i }); i++; }
      else { ops.push({ t: '+', s: B[j], ib: s + j }); j++; }
    }
    while (i < n) { ops.push({ t: '-', s: A[i], ia: s + i }); i++; }
    while (j < m) { ops.push({ t: '+', s: B[j], ib: s + j }); j++; }
  }
  for (let i = ea; i < a.length; i++) ops.push({ t: '=', s: a[i], ia: i, ib: eb + (i - ea) });
  return ops;
}
const STOP = new Set('a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its just me more most my no nor not now of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours also may shall upon per via within without however therefore thus'.split(' '));

TOOLS.push(
/* ---------------------------- ORGANIZE ---------------------------- */
{
  id: 'insert-pdf', name: 'Insert PDF into PDF', cat: 'organize', icon: '📥', multiple: true, min: 2, accept: '.pdf,application/pdf', reorder: false, badge: 'New',
  desc: 'Insert one PDF inside another at any position. First file = main document, second file = the pages to insert.', hint: 'Add the main PDF first, then the PDF to insert',
  fields: [{ key: 'after', label: 'Insert after page', type: 'text', default: '1', help: '0 = at the very start · “end” = at the end' }],
  async run({ files, opts }) {
    if (files.length !== 2) throw new Error('Choose exactly two PDFs: the main one and the one to insert.');
    const main = await loadDoc(files[0]), ins = await loadDoc(files[1]), total = main.getPageCount();
    const pos = String(opts.after).trim().toLowerCase() === 'end' ? total : +opts.after;
    if (!(pos >= 0 && pos <= total)) throw new Error(`Position must be between 0 and ${total}.`);
    const out = await PDFLib.PDFDocument.create();
    const a = await out.copyPages(main, main.getPageIndices()), b = await out.copyPages(ins, ins.getPageIndices());
    a.slice(0, pos).forEach(p => out.addPage(p)); b.forEach(p => out.addPage(p)); a.slice(pos).forEach(p => out.addPage(p));
    return [{ name: baseName(files[0].name) + '-inserted.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'alternate-mix', name: 'Alternate & Mix', cat: 'organize', icon: '🔀', multiple: true, min: 2, accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Interleave pages of two PDFs (A1, B1, A2, B2…). Perfect for merging front-side and back-side scans from a one-sided document feeder.', hint: 'Add the two PDFs (fronts first, then backs)',
  fields: [{ key: 'rev', label: 'Second file is in reverse order (backs scanned last-to-first)', type: 'checkbox', default: true, wide: true }],
  async run({ files, opts }) {
    if (files.length !== 2) throw new Error('Choose exactly two PDFs.');
    const A = await loadDoc(files[0]), B = await loadDoc(files[1]), out = await PDFLib.PDFDocument.create();
    const pa = await out.copyPages(A, A.getPageIndices()); let bi = B.getPageIndices(); if (opts.rev) bi.reverse();
    const pb = await out.copyPages(B, bi), n = Math.max(pa.length, pb.length);
    for (let i = 0; i < n; i++) { if (pa[i]) out.addPage(pa[i]); if (pb[i]) out.addPage(pb[i]); }
    return [{ name: 'mixed.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'split-half', name: 'Split Pages in Half', cat: 'organize', icon: '📖', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Cut each page into two — ideal for book scans where two printed pages sit side by side on one sheet.',
  fields: [
    { key: 'dir', label: 'Cut direction', type: 'select', default: 'v', options: [['v', 'Vertical line (left | right)'], ['h', 'Horizontal line (top / bottom)']] },
    { key: 'pos', label: 'Cut position (%)', type: 'range', default: 50, min: 20, max: 80 },
    { key: 'rtl', label: 'Right/bottom half first (right-to-left books, manga)', type: 'checkbox', default: false },
  ],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create(), n = src.getPageCount(), s = opts.pos / 100;
    for (let i = 0; i < n; i++) {
      const halves = [];
      for (let k = 0; k < 2; k++) {
        const [p] = await out.copyPages(src, [i]), { x, y, width: w, height: h2 } = p.getMediaBox();
        const box = opts.dir === 'v' ? (k ? [x + w * s, y, w * (1 - s), h2] : [x, y, w * s, h2]) : (k ? [x, y, w, h2 * (1 - s)] : [x, y + h2 * (1 - s), w, h2 * s]);
        p.setMediaBox(...box); p.setCropBox(...box); halves.push(p);
      }
      if (opts.rtl) halves.reverse(); halves.forEach(p => out.addPage(p));
      progress((i + 1) / n);
    }
    return [{ name: baseName(files[0].name) + '-split-half.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'booklet', name: 'Make Booklet', cat: 'organize', icon: '📚', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Reorder pages for booklet printing: print double-sided, fold in half and staple.',
  fields: [{ key: 'size', label: 'Sheet size', type: 'select', default: 'a4', options: [['a4', 'A4 (folds to A5)'], ['letter', 'Letter (folds to half-letter)'], ['a3', 'A3 (folds to A4)']] }],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create(), n = src.getPageCount(), N = Math.ceil(n / 4) * 4;
    const emb = await out.embedPdf(src, src.getPageIndices()), [pw, ph] = PAGE_SIZES[opts.size], W = ph, H = pw, cw = W / 2;
    const place = (sheet, pageIdx, left) => {
      const e = emb[pageIdx]; if (!e) return; const s = Math.min(cw / e.width, H / e.height);
      sheet.drawPage(e, { x: (left ? 0 : cw) + (cw - e.width * s) / 2, y: (H - e.height * s) / 2, width: e.width * s, height: e.height * s });
    };
    for (let s = 0; s < N / 4; s++) {
      const f = out.addPage([W, H]); place(f, N - 1 - 2 * s, true); place(f, 2 * s, false);
      const b = out.addPage([W, H]); place(b, 2 * s + 1, true); place(b, N - 2 - 2 * s, false);
      progress((s + 1) / (N / 4));
    }
    return [{ name: baseName(files[0].name) + '-booklet.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'remove-blank', name: 'Remove Blank Pages', cat: 'organize', icon: '🧹', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Detect and delete empty pages automatically (great after batch scanning).',
  fields: [{ key: 'sens', label: 'Detection', type: 'select', default: '0.003', options: [['0.0005', 'Strict — only perfectly empty pages'], ['0.003', 'Normal'], ['0.01', 'Lenient — ignores specks and scanner noise'], ['0.025', 'Very lenient — also drops nearly-empty pages']] }],
  async run({ files, opts, progress, ...ctx }) {
    const doc = await openPdfjs(files[0]), blanks = [];
    for (let i = 1; i <= doc.numPages; i++) {
      // a page with real text is never blank, even if it is just one short line
      const txt = (await (await doc.getPage(i)).getTextContent()).items.map(t => t.str).join('').replace(/\s/g, '');
      if (txt.length >= 3 && +opts.sens < 0.02) { progress(i / doc.numPages, `Checking page ${i} of ${doc.numPages}`); continue; }
      const c = await renderPage(doc, i, 0.6), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k] * .299 + d[k + 1] * .587 + d[k + 2] * .114 < 235) ink++;
      if (ink / (d.length / 4) < +opts.sens) blanks.push(i - 1);
      progress(i / doc.numPages, `Checking page ${i} of ${doc.numPages}`);
    }
    if (!blanks.length) { ctx.setNote('No blank pages found.'); return []; }
    if (blanks.length >= doc.numPages) throw new Error('Every page looks blank — try a stricter detection level.');
    const out = await loadDoc(files[0]); [...blanks].reverse().forEach(i => out.removePage(i));
    ctx.setNote(`Removed ${blanks.length} blank page${blanks.length > 1 ? 's' : ''}: ${blanks.map(i => i + 1).join(', ')}`);
    return [{ name: baseName(files[0].name) + '-no-blanks.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'split-size', name: 'Split by File Size', cat: 'organize', icon: '📏', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Split a big PDF into parts that each stay below a size limit (e.g. for e-mail attachments).',
  fields: [{ key: 'mb', label: 'Maximum size per part (MB)', type: 'number', default: 5, min: 0.1, step: 0.1, help: 'Sizes are estimated — parts land at or just under the limit.' }],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), n = src.getPageCount(), limit = opts.mb * 1048576, sizes = [];
    for (let i = 0; i < n; i++) { const d = await PDFLib.PDFDocument.create(); (await d.copyPages(src, [i])).forEach(p => d.addPage(p)); sizes.push((await d.save()).length - 500); progress((i + 1) / n / 2, 'Measuring pages…'); }
    const groups = []; let cur = [], acc = 1500;
    sizes.forEach((s, i) => { if (cur.length && acc + s > limit) { groups.push(cur); cur = []; acc = 1500; } cur.push(i); acc += Math.max(s, 200); });
    if (cur.length) groups.push(cur);
    const res = [];
    for (let g = 0; g < groups.length; g++) {
      const out = await PDFLib.PDFDocument.create(); (await out.copyPages(src, groups[g])).forEach(p => out.addPage(p));
      res.push({ name: `${baseName(files[0].name)}-part${g + 1}.pdf`, blob: pdfBlob(await out.save()) }); progress(.5 + (g + 1) / groups.length / 2, `Part ${g + 1} of ${groups.length}`);
    }
    return res;
  },
},
{
  id: 'add-margins', name: 'Add Margins / Note Space', cat: 'organize', icon: '🗒️', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Add blank space around pages — e.g. a wide right margin for handwritten notes.',
  fields: [
    { key: 'top', label: 'Top (mm)', type: 'number', default: 0, min: 0 }, { key: 'bottom', label: 'Bottom (mm)', type: 'number', default: 0, min: 0 },
    { key: 'left', label: 'Left (mm)', type: 'number', default: 0, min: 0 }, { key: 'right', label: 'Right (mm)', type: 'number', default: 60, min: 0 },
    { key: 'bg', label: 'Background colour', type: 'color', default: '#ffffff' },
  ],
  async run({ files, opts, progress }) {
    const src = await loadDoc(files[0]), out = await PDFLib.PDFDocument.create(), emb = await out.embedPdf(src, src.getPageIndices());
    const t = opts.top * MM, b = opts.bottom * MM, l = opts.left * MM, r = opts.right * MM;
    emb.forEach((e, i) => { const p = out.addPage([e.width + l + r, e.height + t + b]); if (opts.bg !== '#ffffff') p.drawRectangle({ x: 0, y: 0, width: p.getWidth(), height: p.getHeight(), color: hexRgb(opts.bg) }); p.drawPage(e, { x: l, y: b }); progress((i + 1) / emb.length); });
    return [{ name: baseName(files[0].name) + '-margins.pdf', blob: pdfBlob(await out.save()) }];
  },
},

/* ---------------------------- OPTIMIZE ---------------------------- */
{
  id: 'enhance', name: 'Scan Cleanup & Night Mode', cat: 'optimize', icon: '🌗', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Clean up scans: crisp black & white, boost faded text, even out lighting — or invert colours for comfortable night reading.',
  fields: [
    { key: 'mode', label: 'Mode', type: 'select', default: 'bw', options: [['bw', 'Black & white (best for text scans, small files)'], ['contrast', 'Boost contrast & whiten paper'], ['invert', 'Invert colours (night / dark mode)']] },
    { key: 'thr', label: 'Black & white threshold', type: 'range', default: 170, min: 80, max: 230, showIf: o => o.mode === 'bw', help: 'Higher = darker, bolder text.' },
    { key: 'q', label: 'Quality', type: 'select', default: '2', options: [['1.5', 'Standard (~108 DPI)'], ['2', 'High (~144 DPI)'], ['3', 'Print (~216 DPI)']] },
  ],
  async run({ files, opts, progress }) {
    const thr = +opts.thr;
    const process = c => {
      const x = c.getContext('2d'), { width: w, height: h2 } = c;
      if (opts.mode === 'invert') { const d = x.getImageData(0, 0, w, h2), p = d.data; for (let k = 0; k < p.length; k += 4) { p[k] = 255 - p[k]; p[k + 1] = 255 - p[k + 1]; p[k + 2] = 255 - p[k + 2]; } x.putImageData(d, 0, 0); return; }
      const sm = document.createElement('canvas'); sm.width = Math.max(1, w >> 4); sm.height = Math.max(1, h2 >> 4);
      const sx = sm.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(c, 0, 0, sm.width, sm.height);
      const bgc = document.createElement('canvas'); bgc.width = w; bgc.height = h2; const bx = bgc.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.filter = 'blur(6px)'; bx.drawImage(sm, 0, 0, w, h2);
      const bg = bx.getImageData(0, 0, w, h2).data, d = x.getImageData(0, 0, w, h2), p = d.data;
      for (let k = 0; k < p.length; k += 4) {
        const lum = p[k] * .299 + p[k + 1] * .587 + p[k + 2] * .114, bl = Math.max(60, bg[k] * .299 + bg[k + 1] * .587 + bg[k + 2] * .114);
        let v = Math.min(255, lum * 255 / bl);
        v = opts.mode === 'bw' ? (v < thr ? 0 : 255) : Math.max(0, Math.min(255, (v - 110) * 1.9));
        p[k] = p[k + 1] = p[k + 2] = v;
      }
      x.putImageData(d, 0, 0);
    };
    return [{ name: baseName(files[0].name) + '-' + opts.mode + '.pdf', blob: await rebuildRaster(files[0], { scale: +opts.q, quality: 0.85, process, invisibleText: true, progress }) }];
  },
},

/* ---------------------------- FROM PDF ---------------------------- */
{
  id: 'pdf-to-markdown', name: 'PDF to Markdown', cat: 'from', icon: '⬇️', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Convert a PDF to clean Markdown: headings (detected by font size), paragraphs and bullet lists. Perfect for notes, wikis and LLM prompts.',
  fields: [{ key: 'pn', label: 'Add page markers', type: 'checkbox', default: false }],
  async run({ files, opts, progress, ...ctx }) {
    const doc = await openPdfjs(files[0]), pages = [], sizeW = {};
    for (let i = 1; i <= doc.numPages; i++) {
      const ls = (await pageLines(await doc.getPage(i))).map(r => ({ t: lineText(r), h: r.h, y: r.y })); pages.push(ls);
      ls.forEach(l => { const k = Math.round(l.h); sizeW[k] = (sizeW[k] || 0) + l.t.length; }); progress(i / doc.numPages * .9, `Page ${i}`);
    }
    const body = +Object.entries(sizeW).sort((a, b) => b[1] - a[1])[0]?.[0] || 12; let md = '', para = [];
    const flush = () => { if (para.length) { md += para.join(' ').replace(/(\w)- (\w)/g, '$1$2') + '\n\n'; para = []; } };
    pages.forEach((ls, pi) => {
      if (opts.pn) { flush(); md += `<!-- page ${pi + 1} -->\n\n`; }
      ls.forEach((l, i) => {
        const ratio = Math.round(l.h) / body, prev = ls[i - 1], gap = prev ? prev.y - l.y : 0, t = l.t.trim();
        if (ratio >= 1.15 && t.length < 140) { flush(); md += '#'.repeat(ratio >= 1.8 ? 1 : ratio >= 1.4 ? 2 : 3) + ' ' + t + '\n\n'; return; }
        const m = t.match(/^([•●▪◦·‣\-–*]|\d+[.)])\s+(.*)/);
        if (m) { flush(); md += (/\d/.test(m[1]) ? m[1].replace(')', '.') : '-') + ' ' + m[2] + '\n'; para = []; return; }
        if (prev && gap > l.h * 1.7) flush(); para.push(t);
      });
      flush();
    });
    if (!md.trim()) ctx.setNote('No text found — run OCR first.');
    return [{ name: baseName(files[0].name) + '.md', blob: new Blob([md.trim() + '\n'], { type: 'text/markdown' }) }];
  },
},
{
  id: 'extract-attachments', name: 'Extract Attachments', cat: 'from', icon: '📎', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Save files embedded inside a PDF (Word, Excel, images, XML invoices…).', fields: [],
  async run({ files, ...ctx }) {
    const doc = await openPdfjs(files[0]), att = await doc.getAttachments(), res = [];
    for (const a of Object.values(att || {})) res.push({ name: a.filename || 'attachment', blob: new Blob([a.content]) });
    if (!res.length) ctx.setNote('This PDF has no embedded file attachments.');
    return res;
  },
},

/* ---------------------------- EDIT ---------------------------- */
{
  id: 'bates', name: 'Bates Numbering', cat: 'edit', icon: '⚖️', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Legal-style sequential page identifiers such as ABC-000001, with prefix, suffix, zero-padding and start number.',
  fields: [
    { key: 'prefix', label: 'Prefix', type: 'text', default: 'DOC-' }, { key: 'suffix', label: 'Suffix', type: 'text', default: '' },
    { key: 'start', label: 'Start number', type: 'number', default: 1, min: 0 }, { key: 'digits', label: 'Digits (zero padding)', type: 'number', default: 6, min: 1, max: 12 },
    { key: 'pos', label: 'Position', type: 'select', default: 'bottom-right', options: POS6 },
    { key: 'size', label: 'Font size', type: 'number', default: 10, min: 6, max: 30 }, { key: 'color', label: 'Colour', type: 'color', default: '#000000' },
    { key: 'box', label: 'White box behind number (stays legible on scans)', type: 'checkbox', default: true }, PAGES_FIELD('all'),
  ],
  async run({ files, opts }) {
    const doc = await loadDoc(files[0]), font = await doc.embedFont(PDFLib.StandardFonts.CourierBold), idx = parseRange(opts.pages, doc.getPageCount()), size = +opts.size;
    let n = +opts.start;
    idx.forEach(i => {
      const p = doc.getPage(i), t = safeText(font, opts.prefix + String(n++).padStart(+opts.digits, '0') + opts.suffix), { width: W, height: H } = viewSize(p), w = font.widthOfTextAtSize(t, size);
      const [v, hz] = opts.pos.split('-'), x = hz === 'left' ? 28 : hz === 'right' ? W - 28 - w : (W - w) / 2, y = v === 'top' ? H - 28 - size : 28;
      viewOn(p);
      if (opts.box) p.drawRectangle({ x: x - 3, y: y - 3, width: w + 6, height: size + 6, color: PDFLib.rgb(1, 1, 1), opacity: .9 });
      p.drawText(t, { x, y, size, font, color: hexRgb(opts.color) }); viewOff(p);
    });
    return [{ name: baseName(files[0].name) + '-bates.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'qr-code', name: 'Add QR Code', cat: 'edit', icon: '🔳', accept: '.pdf,application/pdf', min: 0, optionalFiles: true, badge: 'New', hint: 'Choose a PDF to stamp — or leave empty to create a QR page',
  desc: 'Stamp a crisp vector QR code (link, text, Wi-Fi, contact…) onto your pages — or generate a ready-to-print QR page.',
  fields: [
    { key: 'text', label: 'QR content', type: 'text', default: 'https://example.com', wide: true },
    { key: 'size', label: 'QR size (pt)', type: 'number', default: 90, min: 30, max: 500 },
    { key: 'pos', label: 'Position', type: 'select', default: 'bottom-right', options: [...POS6, ['middle-center', 'Center']] },
    { key: 'ecc', label: 'Error correction', type: 'select', default: 'M', options: [['L', 'Low'], ['M', 'Medium'], ['Q', 'Quartile'], ['H', 'High (logo-tolerant)']] },
    { key: 'png', label: 'Also give me the QR as a PNG', type: 'checkbox', default: false }, PAGES_FIELD('all'),
  ],
  async run({ files, opts }) {
    if (!opts.text.trim()) throw new Error('Enter the text or link for the QR code.');
    const q = await lib('qr'), qr = q(0, opts.ecc); qr.addData(opts.text); qr.make(); const cnt = qr.getModuleCount(), size = +opts.size;
    const doc = files.length ? await loadDoc(files[0]) : await PDFLib.PDFDocument.create(); if (!files.length) doc.addPage(PAGE_SIZES.a4);
    const idx = files.length ? parseRange(opts.pages, doc.getPageCount()) : [0], quiet = 2, ms = size / (cnt + 2 * quiet);
    idx.forEach(i => {
      const p = doc.getPage(i), { width: W, height: H } = viewSize(p), [v, hz] = opts.pos.split('-'), m = 28; viewOn(p);
      const x0 = files.length ? (hz === 'left' ? m : hz === 'right' ? W - m - size : (W - size) / 2) : (W - size * 2) / 2, y0 = files.length ? (v === 'top' ? H - m - size : v === 'middle' ? (H - size) / 2 : m) : (H - size * 2) / 2 + size;
      const S = files.length ? size : size * 2, mod = S / (cnt + 2 * quiet);
      p.drawRectangle({ x: x0, y: y0, width: S, height: S, color: PDFLib.rgb(1, 1, 1) });
      for (let r = 0; r < cnt; r++) for (let c = 0; c < cnt; c++) if (qr.isDark(r, c)) p.drawRectangle({ x: x0 + (c + quiet) * mod, y: y0 + S - (r + quiet + 1) * mod, width: mod + .15, height: mod + .15, color: PDFLib.rgb(0, 0, 0) });
      viewOff(p);
    });
    const res =[{ name: files.length ? baseName(files[0].name) + '-qr.pdf' : 'qr-code.pdf', blob: pdfBlob(await doc.save()) }];
    if (opts.png) { const k = 12, c = document.createElement('canvas'); c.width = c.height = (cnt + 8) * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; for (let r = 0; r < cnt; r++) for (let cc = 0; cc < cnt; cc++) if (qr.isDark(r, cc)) x.fillRect((cc + 4) * k, (r + 4) * k, k, k); res.push({ name: 'qr-code.png', blob: await canvasBlob(c) }); }
    return res;
  },
},
{
  id: 'highlight-text', name: 'Highlight Text', cat: 'edit', icon: '🖍️', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Automatically highlight, underline or strike through every occurrence of words you list.',
  fields: [
    { key: 'words', label: 'Words / phrases (one per line)', type: 'textarea', default: '', wide: true },
    { key: 'style', label: 'Style', type: 'select', default: 'highlight', options: [['highlight', 'Highlight'], ['underline', 'Underline'], ['strike', 'Strike-through']] },
    { key: 'color', label: 'Colour', type: 'color', default: '#ffeb3b' },
    { key: 'cs', label: 'Case sensitive', type: 'checkbox', default: false }, { key: 'regex', label: 'Regular expressions', type: 'checkbox', default: false },
  ],
  async run({ files, opts, progress, ...ctx }) {
    const terms = opts.words.split('\n').map(s => s.trim()).filter(Boolean); if (!terms.length) throw new Error('Enter at least one word or phrase.');
    const pj = await openPdfjs(files[0]), doc = await loadDoc(files[0]), color = hexRgb(opts.color); let hits = 0;
    for (let i = 1; i <= pj.numPages; i++) {
      const tc = await (await pj.getPage(i)).getTextContent(), page = doc.getPage(i - 1);
      for (const parts of matchRanges(tc, terms, { regex: opts.regex, cs: opts.cs })) {   // finds phrases that wrap over several lines too
        hits++;
        for (const [k, [la, lb]] of parts) {
          const it = tc.items[k], len = [...it.str].length || 1, size = Math.hypot(it.transform[2], it.transform[3]) || 10;
          const x = it.transform[4] + it.width * la / len, w = it.width * (lb - la) / len, y = it.transform[5];
          if (opts.style === 'highlight') page.drawRectangle({ x, y: y - size * .2, width: w, height: size * 1.0, color, opacity: .4 });
          else page.drawLine({ start: { x, y: opts.style === 'underline' ? y - size * .12 : y + size * .3 }, end: { x: x + w, y: opts.style === 'underline' ? y - size * .12 : y + size * .3 }, thickness: Math.max(.8, size / 14), color });
        }
      }
      progress(i / pj.numPages, `Page ${i} of ${pj.numPages}`);
    }
    ctx.setNote(hits ? `Marked ${hits} match${hits > 1 ? 'es' : ''}.` : 'No matches found (scanned PDFs need OCR first).');
    return [{ name: baseName(files[0].name) + '-highlighted.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'stamp', name: 'Add Stamp', cat: 'edit', icon: '🔖', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Classic office stamps — APPROVED, DRAFT, CONFIDENTIAL, PAID… or your own text.',
  fields: [
    { key: 'preset', label: 'Stamp', type: 'select', default: 'APPROVED', options: [['APPROVED', 'APPROVED'], ['DRAFT', 'DRAFT'], ['CONFIDENTIAL', 'CONFIDENTIAL'], ['FINAL', 'FINAL'], ['REJECTED', 'REJECTED'], ['FOR REVIEW', 'FOR REVIEW'], ['PAID', 'PAID'], ['COPY', 'COPY'], ['URGENT', 'URGENT'], ['VOID', 'VOID'], ['custom', 'Custom text…']] },
    { key: 'custom', label: 'Custom text', type: 'text', default: 'REVIEWED', showIf: o => o.preset === 'custom' },
    { key: 'color', label: 'Colour', type: 'color', default: '#c62828' }, { key: 'size', label: 'Size (pt)', type: 'number', default: 40, min: 12, max: 160 },
    { key: 'rot', label: 'Rotation (°)', type: 'number', default: 15, min: -90, max: 90 },
    { key: 'date', label: 'Add today’s date under the text', type: 'checkbox', default: false },
    { key: 'pos', label: 'Position', type: 'select', default: 'top-right', options: [['top-right', 'Top right'], ['top-left', 'Top left'], ['middle-center', 'Center'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left']] }, PAGES_FIELD('1', 'Pages'),
  ],
  async run({ files, opts }) {
    const doc = await loadDoc(files[0]), font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold), reg = await doc.embedFont(PDFLib.StandardFonts.Helvetica), color = hexRgb(opts.color);
    const text = safeText(font, (opts.preset === 'custom' ? opts.custom : opts.preset).toUpperCase()), size = +opts.size, pad = size * .3, line = size / 9;
    const dateTxt = opts.date ? new Date().toLocaleDateString() : '', ds = size * .32;
    const tw = font.widthOfTextAtSize(text, size), bw = tw + pad * 2, bh = size + pad * 2 + (dateTxt ? ds * 1.4 : 0), a = opts.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    parseRange(opts.pages, doc.getPageCount()).forEach(i => {
      const p = doc.getPage(i), { width: W, height: H } = viewSize(p), [v, hz] = opts.pos.split('-'), m = 40 + Math.max(bw, bh) * .25; viewOn(p);
      const cx = hz === 'left' ? m + bw / 2 : hz === 'right' ? W - m - bw / 2 : W / 2, cy = v === 'top' ? H - m - bh / 2 : v === 'bottom' ? m + bh / 2 : H / 2;
      const ox = cx - (bw / 2) * c + (bh / 2) * s, oy = cy - (bw / 2) * s - (bh / 2) * c, W2 = (lx, ly) => ({ x: ox + lx * c - ly * s, y: oy + lx * s + ly * c });
      p.drawRectangle({ x: ox, y: oy, width: bw, height: bh, borderColor: color, borderWidth: line, rotate: PDFLib.degrees(opts.rot), opacity: .9, borderOpacity: .9 });
      p.drawText(text, { ...W2(pad, pad + size * .2 + (dateTxt ? ds * 1.4 : 0)), size, font, color, rotate: PDFLib.degrees(opts.rot), opacity: .9 });
      if (dateTxt) p.drawText(dateTxt, { ...W2(pad, pad * .7), size: ds, font: reg, color, rotate: PDFLib.degrees(opts.rot), opacity: .9 });
      viewOff(p);
    });
    return [{ name: baseName(files[0].name) + '-stamped.pdf', blob: pdfBlob(await doc.save()) }];
  },
},
{
  id: 'fill-form', name: 'Fill PDF Form', cat: 'edit', icon: '📋', accept: '.pdf,application/pdf', custom: true, badge: 'New',
  desc: 'Detects the fillable fields (text boxes, checkboxes, dropdowns, radio buttons) and lets you complete them in a simple form.',
  fields: [{ key: 'flatten', label: 'Flatten after filling (lock the answers in)', type: 'checkbox', default: false, wide: true }],
  async ui(ctx, root) {
    const S = ctx.state, doc = await loadDoc(ctx.files[0]), fields = doc.getForm().getFields(); S.vals = {}; S.none = !fields.length;
    if (S.none) { root.replaceChildren(h('p', { class: 'sub' }, 'This PDF has no fillable form fields. Use “Edit PDF” to type text anywhere on a page.')); return; }
    const P = PDFLib, grid = h('div', { class: 'opts', style: 'margin:0' });
    for (const f of fields) {
      const name = f.getName(); let inp, lab = name;
      if (f instanceof P.PDFTextField) { inp = h('input', { type: 'text', value: f.getText() || '', oninput: e => S.vals[name] = e.target.value }); }
      else if (f instanceof P.PDFCheckBox) { inp = h('input', { type: 'checkbox', checked: f.isChecked(), onchange: e => S.vals[name] = e.target.checked }); }
      else if (f instanceof P.PDFDropdown || f instanceof P.PDFRadioGroup) { const cur = f.getSelected?.(); const sel = Array.isArray(cur) ? cur[0] : cur; inp = h('select', { onchange: e => S.vals[name] = e.target.value }, h('option', { value: '' }, '— none —'), ...f.getOptions().map(o => h('option', { value: o, selected: o === sel }, o))); }
      else if (f instanceof P.PDFOptionList) { inp = h('select', { multiple: true, onchange: e => S.vals[name] = [...e.target.selectedOptions].map(o => o.value) }, ...f.getOptions().map(o => h('option', { value: o, selected: f.getSelected().includes(o) }, o))); }
      else continue;
      grid.append(h('div', { class: 'field' + (inp.type === 'checkbox' ? '' : '') }, inp.type === 'checkbox' ? h('label', { class: 'check' }, inp, lab) : [h('label', {}, lab), inp]));
    }
    root.replaceChildren(h('p', { class: 'sub' }, `${fields.length} form field${fields.length > 1 ? 's' : ''} found`), grid);
  },
  async run({ files, opts, state: S, ...ctx }) {
    if (S.none) throw new Error('This PDF has no fillable form fields.');
    const doc = await loadDoc(files[0]), form = doc.getForm(), P = PDFLib; let bad = 0;
    for (const [name, v] of Object.entries(S.vals)) {
      try {
        const f = form.getField(name);
        if (f instanceof P.PDFTextField) f.setText(v); else if (f instanceof P.PDFCheckBox) v ? f.check() : f.uncheck();
        else if (f instanceof P.PDFDropdown) v ? f.select(v) : f.clear(); else if (f instanceof P.PDFRadioGroup) { if (v) f.select(v); }
        else if (f instanceof P.PDFOptionList) { f.clear(); v.forEach(o => f.select(o)); }
      } catch { bad++; }
    }
    if (opts.flatten) form.flatten();
    if (bad) ctx.setNote(`${bad} field${bad > 1 ? 's' : ''} could not be set (unsupported characters).`);
    return [{ name: baseName(files[0].name) + '-filled.pdf', blob: pdfBlob(await doc.save()) }];
  },
},

/* ---------------------------- ANALYZE ---------------------------- */
{
  id: 'compare', name: 'Compare PDFs', cat: 'analyze', icon: '🆚', multiple: true, min: 2, accept: '.pdf,application/pdf', badge: 'New', hint: 'Add the original first, then the revised version',
  desc: 'Spot every difference between two versions: a colour-coded text diff report, or a visual page-by-page overlay.',
  fields: [{ key: 'mode', label: 'Comparison', type: 'select', default: 'text', options: [['text', 'Text — added / removed lines (HTML report)'], ['visual', 'Visual — highlight changed pixels (PDF)']] }],
  async run({ files, opts, progress, ...ctx }) {
    if (files.length !== 2) throw new Error('Choose exactly two PDFs: original first, revised second.');
    if (opts.mode === 'text') {
      const A = await pagesText(files[0], (p, m) => progress(p * .45, m)), B = await pagesText(files[1], (p, m) => progress(.45 + p * .45, m));
      const flat = P => { const t = [], pg = []; P.pages.forEach((ls, i) => ls.forEach(l => { t.push(l.trim()); pg.push(i + 1); })); return { t, pg }; };
      const a = flat(A), b = flat(B), ops = lineDiff(a.t, b.t); const add = ops.filter(o => o.t === '+').length, del = ops.filter(o => o.t === '-').length;
      const rows = ops.map(o => `<tr class="${o.t === '+' ? 'add' : o.t === '-' ? 'del' : 'eq'}"><td>${o.ia != null ? 'p.' + a.pg[o.ia] : ''}</td><td>${o.ib != null ? 'p.' + b.pg[o.ib] : ''}</td><td>${o.t === '+' ? '＋' : o.t === '-' ? '−' : ''}</td><td>${esc(o.s)}</td></tr>`).join('');
      const html = `<!doctype html><meta charset="utf-8"><title>PDF comparison</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#222}table{border-collapse:collapse;width:100%}td{padding:2px 8px;vertical-align:top;border-bottom:1px solid #eee}td:nth-child(-n+3){color:#888;white-space:nowrap;width:1%}.add{background:#e6ffed}.del{background:#ffeef0;text-decoration:line-through;color:#a00}.eq{color:#555}h1{margin:0 0 4px}</style><h1>PDF comparison</h1><p><b>Original:</b> ${esc(files[0].name)} &nbsp; <b>Revised:</b> ${esc(files[1].name)}<br><span style="color:#0a0">+${add} added</span> · <span style="color:#a00">−${del} removed</span> lines</p><table>${rows}</table>`;
      ctx.setNote(add + del ? `${add} lines added, ${del} lines removed.` : 'The text of both PDFs is identical.');
      return [{ name: 'comparison.html', blob: new Blob([html], { type: 'text/html' }) }];
    }
    const [da, db] = [await openPdfjs(files[0]), await openPdfjs(files[1])], n = Math.max(da.numPages, db.numPages), out = await PDFLib.PDFDocument.create(); let diffPages = 0;
    for (let i = 1; i <= n; i++) {
      const ca = i <= da.numPages ? await renderPage(da, i, 1.2) : null, cb = i <= db.numPages ? await renderPage(db, i, 1.2) : null, base = cb || ca, w = base.width, h2 = base.height;
      const c = document.createElement('canvas'); c.width = w; c.height = h2; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h2);
      const grab = s => { if (!s) return null; const t = document.createElement('canvas'); t.width = w; t.height = h2; const tx = t.getContext('2d'); tx.fillStyle = '#fff'; tx.fillRect(0, 0, w, h2); tx.drawImage(s, 0, 0, w, h2); return tx.getImageData(0, 0, w, h2).data; };
      const pa = grab(ca), pb = grab(cb); x.globalAlpha = .35; x.drawImage(base, 0, 0); x.globalAlpha = 1;
      const img = x.getImageData(0, 0, w, h2), d = img.data; let changed = 0;
      for (let k = 0; k < d.length; k += 4) {
        const la = pa ? pa[k] * .3 + pa[k + 1] * .59 + pa[k + 2] * .11 : 255, lb = pb ? pb[k] * .3 + pb[k + 1] * .59 + pb[k + 2] * .11 : 255;
        if (Math.abs(la - lb) > 45) { changed++; if (lb < la) { d[k] = 0; d[k + 1] = 150; d[k + 2] = 60; } else { d[k] = 220; d[k + 1] = 30; d[k + 2] = 30; } d[k + 3] = 255; }
      }
      x.putImageData(img, 0, 0); if (changed > w * h2 * 0.0002) diffPages++;
      const im = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', .85))); out.addPage([w / 1.2, h2 / 1.2]).drawImage(im, { x: 0, y: 0, width: w / 1.2, height: h2 / 1.2 });
      progress(i / n, `Page ${i} of ${n}`);
    }
    ctx.setNote(`${diffPages} of ${n} pages differ. Red = only in the revised file, green = only in the original.`);
    return [{ name: 'comparison.pdf', blob: pdfBlob(await out.save()) }];
  },
},
{
  id: 'pdf-info', name: 'PDF Info & Inspector', cat: 'analyze', icon: 'ℹ️', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'See everything about a PDF: pages, sizes, metadata, encryption, form fields, bookmarks, attachments, word count and reading time.', fields: [],
  async run({ files, progress, ...ctx }) {
    const f = files[0], bytes = await f.bytes(), head = new TextDecoder('latin1').decode(bytes.slice(0, 12)).match(/%PDF-(\d\.\d)/);
    const pj = await openPdfjs(f), d = await loadDoc(f), meta = await pj.getMetadata().catch(() => null), sizes = new Map(), L = [];
    for (let i = 0; i < d.getPageCount(); i++) { const { width: w, height: h2 } = d.getPage(i).getSize(); const nm = Object.entries(PAGE_SIZES).find(([, [a, b]]) => (Math.abs(a - w) < 3 && Math.abs(b - h2) < 3) || (Math.abs(b - w) < 3 && Math.abs(a - h2) < 3)); const k = `${(w / MM).toFixed(0)}×${(h2 / MM).toFixed(0)} mm${nm ? ' (' + nm[0].toUpperCase() + ')' : ''}`; sizes.set(k, (sizes.get(k) || 0) + 1); }
    let words = 0, chars = 0, textPages = 0;
    for (let i = 1; i <= pj.numPages; i++) { const t = (await pageLines(await pj.getPage(i))).map(lineText).join(' '); if (t.trim()) textPages++; chars += t.length; words += (t.match(/\S+/g) || []).length; progress(i / pj.numPages, `Analysing page ${i}`); }
    const outline = await pj.getOutline().catch(() => null), cnt = o => (o || []).reduce((s, x) => s + 1 + cnt(x.items), 0), att = await pj.getAttachments().catch(() => null);
    let fields = 0; try { fields = d.getForm().getFields().length; } catch { /* none */ }
    const date = v => v ? v.toLocaleString() : '—'; void meta;
    L.push(`File: ${f.name}`, `Size: ${fmtSize(f.size)}`, `PDF version: ${head ? head[1] : '—'}`, `Pages: ${pj.numPages}`, `Page sizes: ${[...sizes].map(([k, v]) => `${k} ×${v}`).join(', ')}`, '',
      `Title: ${d.getTitle() || '—'}`, `Author: ${d.getAuthor() || '—'}`, `Subject: ${d.getSubject() || '—'}`, `Keywords: ${d.getKeywords() || '—'}`, `Creator: ${d.getCreator() || '—'}`, `Producer: ${d.getProducer() || '—'}`,
      `Created: ${date(d.getCreationDate())}`, `Modified: ${date(d.getModificationDate())}`, '',
      `Encrypted: ${d.isEncrypted ? 'yes' : 'no'}`, `Form fields: ${fields}`, `Bookmarks: ${cnt(outline)}`, `Attachments: ${att ? Object.keys(att).length : 0}`, '',
      `Pages with text: ${textPages} of ${pj.numPages}${textPages < pj.numPages * .5 ? '  → looks scanned, try OCR' : ''}`, `Words: ${words.toLocaleString()}`, `Characters: ${chars.toLocaleString()}`, `Reading time: ~${Math.max(1, Math.round(words / 230))} min`);
    const report = L.join('\n'); ctx.setNote(report);
    return [{ name: baseName(f.name) + '-info.txt', blob: new Blob([report], { type: 'text/plain' }) }];
  },
},
{
  id: 'find-text', name: 'Search in PDF', cat: 'analyze', icon: '🔎', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Find words, phrases or patterns across the whole document and get a list with page numbers and context.',
  fields: [
    { key: 'q', label: 'Search for', type: 'text', default: '', wide: true }, { key: 'cs', label: 'Case sensitive', type: 'checkbox', default: false },
    { key: 'whole', label: 'Whole word', type: 'checkbox', default: false }, { key: 'regex', label: 'Regular expression', type: 'checkbox', default: false },
  ],
  async run({ files, opts, progress, ...ctx }) {
    if (!opts.q) throw new Error('Type something to search for.');
    let src = opts.regex ? opts.q : opts.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (opts.whole) src = `\\b(?:${src})\\b`;
    const rx = new RegExp(src, opts.cs ? 'g' : 'gi'), { pages } = await pagesText(files[0], progress), out = []; let n = 0; const pset = new Set();
    pages.forEach((ls, pi) => ls.forEach(l => { rx.lastIndex = 0; let m; while ((m = rx.exec(l)) && m[0]) { n++; pset.add(pi + 1); out.push(`p.${pi + 1}: …${l.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).trim()}…`); if (!m[0].length) rx.lastIndex++; } }));
    const rep = `Search: ${opts.q}\n${n} match${n === 1 ? '' : 'es'} on ${pset.size} page${pset.size === 1 ? '' : 's'}\n\n` + out.join('\n');
    ctx.setNote(`${n} match${n === 1 ? '' : 'es'} on ${pset.size} page${pset.size === 1 ? '' : 's'}` + (n ? '\n' + out.slice(0, 12).join('\n') + (out.length > 12 ? `\n… and ${out.length - 12} more in the report` : '') : '. If this is a scan, run OCR first.'));
    return [{ name: baseName(files[0].name) + '-search.txt', blob: new Blob([rep], { type: 'text/plain' }) }];
  },
},
{
  id: 'summarize', name: 'Summarize & Keywords', cat: 'analyze', icon: '🧠', accept: '.pdf,application/pdf', badge: 'Offline',
  desc: 'Get the key sentences, top keywords and reading stats of a document — computed on your device, no AI service, no data leaves your browser.',
  fields: [{ key: 'n', label: 'Sentences in summary', type: 'number', default: 8, min: 2, max: 40 }],
  async run({ files, opts, progress, ...ctx }) {
    const { pages } = await pagesText(files[0], progress), text = pages.map(p => p.join(' ')).join(' ').replace(/\s+/g, ' ').trim();
    if (text.length < 80) { ctx.setNote('Not enough text found — if this is a scan, run OCR first.'); return []; }
    const words = (text.toLowerCase().match(/[a-zà-ÿ][a-zà-ÿ'-]{2,}/g) || []).filter(w => !STOP.has(w)), freq = {}; words.forEach(w => freq[w] = (freq[w] || 0) + 1);
    const sents = (text.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).map(s => s.trim()).filter(s => { const l = s.split(' ').length; return l >= 7 && l <= 60; });
    const score = s => { const w = (s.toLowerCase().match(/[a-zà-ÿ][a-zà-ÿ'-]{2,}/g) || []).filter(x => !STOP.has(x)); return w.reduce((a, x) => a + (freq[x] || 0), 0) / Math.sqrt(s.split(' ').length + 5); };
    const top = sents.map((s, i) => ({ s, i, sc: score(s) })).sort((a, b) => b.sc - a.sc).slice(0, +opts.n).sort((a, b) => a.i - b.i);
    const kw = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 15), wc = (text.match(/\S+/g) || []).length;
    const md = `# Summary of ${files[0].name}\n\n**${pages.length} pages · ${wc.toLocaleString()} words · ~${Math.max(1, Math.round(wc / 230))} min read**\n\n## Key sentences\n\n${top.map(t => '- ' + t.s).join('\n')}\n\n## Top keywords\n\n${kw.map(([w, c]) => `${w} (${c})`).join(', ')}\n\n_Extractive summary generated offline — it selects existing sentences, it does not rewrite them._\n`;
    ctx.setNote(top.map(t => '• ' + t.s).join('\n'));
    return [{ name: baseName(files[0].name) + '-summary.md', blob: new Blob([md], { type: 'text/markdown' }) }];
  },
},

/* ---------------------------- SECURITY ---------------------------- */
{
  id: 'sanitize', name: 'Sanitize PDF', cat: 'security', icon: '🧼', accept: '.pdf,application/pdf', badge: 'New',
  desc: 'Strip hidden data before sharing: metadata, XMP, JavaScript, embedded files and (optionally) comments & links.',
  fields: [
    { key: 'meta', label: 'Remove document info (title, author, dates…)', type: 'checkbox', default: true, wide: true },
    { key: 'xmp', label: 'Remove XMP metadata stream', type: 'checkbox', default: true, wide: true },
    { key: 'js', label: 'Remove JavaScript & auto-run actions', type: 'checkbox', default: true, wide: true },
    { key: 'att', label: 'Remove embedded file attachments', type: 'checkbox', default: true, wide: true },
    { key: 'annots', label: 'Remove all annotations (comments, links, highlights)', type: 'checkbox', default: false, wide: true },
  ],
  async run({ files, opts, ...ctx }) {
    const doc = await loadDoc(files[0]), N = PDFLib.PDFName, cat = doc.catalog, names = cat.lookupMaybe(N.of('Names'), PDFLib.PDFDict), done = [];
    if (opts.meta) { ['Title', 'Author', 'Subject', 'Creator', 'Producer'].forEach(k => doc['set' + k]('')); doc.setKeywords([]); doc.setCreationDate(new Date(0)); doc.setModificationDate(new Date(0)); done.push('document info'); }
    if (opts.xmp) { cat.delete(N.of('Metadata')); cat.delete(N.of('PieceInfo')); done.push('XMP'); }
    if (opts.js) { cat.delete(N.of('OpenAction')); cat.delete(N.of('AA')); names?.delete(N.of('JavaScript')); doc.getPages().forEach(p => p.node.delete(N.of('AA'))); done.push('JavaScript'); }
    if (opts.att) { names?.delete(N.of('EmbeddedFiles')); done.push('attachments'); }
    if (opts.annots) { doc.getPages().forEach(p => p.node.delete(N.of('Annots'))); done.push('annotations'); }
    ctx.setNote('Removed: ' + (done.join(', ') || 'nothing selected') + '.');
    return [{ name: baseName(files[0].name) + '-clean.pdf', blob: pdfBlob(await doc.save({ updateFieldAppearances: false })) }];
  },
}
);
