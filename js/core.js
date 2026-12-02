/* Open Source PDF — core helpers (no framework, no build step) */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

/* ---------- lazy library loader (CDN) ---------- */
const CDN = 'https://cdn.jsdelivr.net/npm/';
const LIBS = {
  pdflib:    { url: CDN + 'pdf-lib@1.17.1/dist/pdf-lib.min.js', test: () => window.PDFLib },
  pdfjs:     { url: CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js', test: () => window.pdfjsLib },
  jszip:     { url: CDN + 'jszip@3.10.1/dist/jszip.min.js', test: () => window.JSZip },
  tesseract: { url: CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js', test: () => window.Tesseract },
  mammoth:   { url: CDN + 'mammoth@1.8.0/mammoth.browser.min.js', test: () => window.mammoth },
  html2canvas: { url: CDN + 'html2canvas@1.4.1/dist/html2canvas.min.js', test: () => window.html2canvas },
  xlsx:      { url: CDN + 'xlsx@0.18.5/dist/xlsx.full.min.js', test: () => window.XLSX },
  forge:     { url: CDN + 'node-forge@1.3.1/dist/forge.min.js', test: () => window.forge },
  qr:        { url: CDN + 'qrcode-generator@1.4.4/qrcode.js', test: () => window.qrcode },
  jsqr:      { url: CDN + 'jsqr@1.4.0/dist/jsQR.js', test: () => window.jsQR },
  barcode:   { url: CDN + 'jsbarcode@3.11.6/dist/JsBarcode.all.min.js', test: () => window.JsBarcode },
  pptx:      { url: CDN + 'pptxgenjs@3.12.0/dist/pptxgen.bundle.js', test: () => window.PptxGenJS },
};
const _loading = {};
function loadScript(url) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = url; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + url + ' — check your internet connection.'));
    document.head.append(s);
  });
}
async function lib(name) {
  const L = LIBS[name];
  if (L.test()) return L.test();
  _loading[name] ??= loadScript(L.url).then(() => {
    if (name === 'pdfjs') pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  });
  try { await _loading[name]; } catch (e) { delete _loading[name]; throw e; }
  return L.test();
}
/* encryption build of pdf-lib exposes the same global name, so swap it in only for the call */
let _encLib;
async function encryptLib() {
  if (_encLib) return _encLib;
  await lib('pdflib');
  const orig = window.PDFLib;
  window.PDFLib = undefined;
  await loadScript(CDN + 'pdf-lib-plus-encrypt@1.1.0/dist/pdf-lib-plus-encrypt.min.js');
  _encLib = window.PDFLib || window.PDFLibPlusEncrypt;
  window.PDFLib = orig;
  if (!_encLib || !_encLib.PDFDocument) throw new Error('Encryption library failed to load.');
  return _encLib;
}

/* ---------- misc helpers ---------- */
const fmtSize = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
const baseName = n => n.replace(/\.[^.]+$/, '');
const pdfBlob = bytes => new Blob([bytes], { type: 'application/pdf' });
const MM = 72 / 25.4;
const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008], a3: [841.89, 1190.55], a5: [419.53, 595.28] };

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2800);
}
function saveAs(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function makeZip(entries) {
  const JSZip = await lib('jszip');
  const z = new JSZip();
  entries.forEach(e => z.file(e.name, e.blob));
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
const canvasBlob = (c, type = 'image/png', q = 0.92) => new Promise(r => c.toBlob(r, type, q));
const blobBytes = async b => new Uint8Array(await b.arrayBuffer());
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* "1-3, 5, 8-" / "odd" / "even" / "all" / "last" -> sorted-as-typed 0-based indexes */
function parseRange(str, total, { allowEmpty = false } = {}) {
  str = (str || '').trim().toLowerCase();
  if (!str || str === 'all') { if (!str && !allowEmpty) throw new Error('Enter page numbers, e.g. 1-3, 5, 8-'); return [...Array(total).keys()]; }
  const out = [];
  for (let part of str.split(/[,;\s]+/).filter(Boolean)) {
    if (part === 'odd') { for (let i = 0; i < total; i += 2) out.push(i); continue; }
    if (part === 'even') { for (let i = 1; i < total; i += 2) out.push(i); continue; }
    part = part.replace(/last/g, total);
    const m = part.match(/^(\d*)-(\d*)$/);
    if (m) {
      const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : total;
      if (a < 1 || b > total || a > b) throw new Error(`Range "${part}" is outside 1–${total}.`);
      for (let i = a; i <= b; i++) out.push(i - 1);
    } else if (/^\d+$/.test(part)) {
      const n = +part; if (n < 1 || n > total) throw new Error(`Page ${n} does not exist (document has ${total}).`);
      out.push(n - 1);
    } else throw new Error(`Could not understand "${part}".`);
  }
  if (!out.length && !allowEmpty) throw new Error('No pages selected.');
  return out;
}

/* ---------- file item wrapper ---------- */
class Item {
  constructor(file) { this.file = file; this.name = file.name; this.size = file.size; this._b = null; this.password = null; }
  async bytes() { return (this._b ??= new Uint8Array(await this.file.arrayBuffer())); }
  get isPdf() { return /pdf$/i.test(this.file.type) || /\.pdf$/i.test(this.name); }
}

/* ---------- pdf.js helpers ---------- */
async function openPdfjs(item, password) {
  await lib('pdfjs');
  const bytes = await item.bytes();
  let pw = password ?? item.password ?? undefined;
  for (;;) {
    try {
      const doc = await pdfjsLib.getDocument({ data: bytes.slice(), password: pw, isEvalSupported: false }).promise;
      item.password = pw ?? null;
      return doc;
    } catch (e) {
      if (e && e.name === 'PasswordException') {
        pw = prompt(e.code === 2 ? 'Wrong password. Try again:' : `"${item.name}" is password-protected. Enter the password:`);
        if (pw == null) throw new Error('A password is required to open this file.');
      } else throw e;
    }
  }
}
async function renderPage(doc, num, scale = 1.5, { bg = '#fff' } = {}) {
  const page = await doc.getPage(num);
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return c;
}
/* group text items into lines: [{y, h, items:[{x,w,str}]}] top-to-bottom */
async function pageLines(page, keep) {
  const tc = await page.getTextContent();
  const rows = [];
  for (const it of tc.items) {
    if (!it.str || (keep && !keep(it))) continue;
    const x = it.transform[4], y = it.transform[5], fs = Math.abs(it.transform[3]) || it.height || 10;
    let row = rows.find(r => Math.abs(r.y - y) < Math.max(2, fs * 0.35));
    if (!row) rows.push(row = { y, h: fs, items: [] });
    row.items.push({ x, w: it.width, str: it.str });
    row.h = Math.max(row.h, fs);
  }
  rows.sort((a, b) => b.y - a.y);
  rows.forEach(r => r.items.sort((a, b) => a.x - b.x));
  return rows.filter(r => r.items.some(i => i.str.trim()));
}
/* split a text row into table cells; PDF.js inserts wide whitespace-only items between columns, so those count as gaps */
function rowToCells(row, gap) {
  const thr = gap * (row.h / 10), cells = []; let cur = null, brk = false;
  for (const it of row.items) {
    if (!it.str.trim()) { if (it.w > thr) brk = true; else if (cur && !/\s$/.test(cur.s)) cur.s += ' '; continue; }
    if (cur && !brk && it.x - cur.end <= thr) { cur.s += (it.x - cur.end > row.h * .15 && !/\s$/.test(cur.s) ? ' ' : '') + it.str; cur.end = it.x + it.w; }
    else { if (cur) cells.push(cur.s.trim()); cur = { s: it.str, end: it.x + it.w }; }
    brk = false;
  }
  if (cur) cells.push(cur.s.trim()); return cells;
}
function lineText(row) {
  let s = '', prev = null;
  for (const it of row.items) {
    if (prev && it.x - (prev.x + prev.w) > row.h * 0.15 && !/\s$/.test(s) && !/^\s/.test(it.str)) s += ' ';
    s += it.str; prev = it;
  }
  return s.replace(/\s+$/, '');
}
/* lines -> paragraphs using vertical gaps */
function toParagraphs(lines) {
  if (!lines.length) return [];
  const gaps = []; for (let i = 1; i < lines.length; i++) gaps.push(lines[i - 1].y - lines[i].y);
  gaps.sort((a, b) => a - b);
  const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 12;
  const paras = []; let cur = [lineText(lines[0])];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i - 1].y - lines[i].y > med * 1.45) { paras.push(cur.join(' ')); cur = []; }
    cur.push(lineText(lines[i]));
  }
  paras.push(cur.join(' '));
  return paras.filter(p => p.trim());
}

/* ---------- html -> sanitised DOM + html-to-pdf ---------- */
function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,meta,base,form,noscript').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(n => {
    for (const a of [...n.attributes]) {
      if (/^on/i.test(a.name) || (/^(href|src|xlink:href|action)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
    }
  });
  const styles = [...doc.querySelectorAll('style')].map(s => s.outerHTML).join('');
  return styles + doc.body.innerHTML;
}
const DOC_CSS = `
.osp-doc{font:14px/1.6 "Segoe UI",Helvetica,Arial,sans-serif;color:#111;background:#fff;word-wrap:break-word}
.osp-doc h1{font-size:2em;margin:.6em 0 .4em}.osp-doc h2{font-size:1.5em;margin:.8em 0 .4em}.osp-doc h3{font-size:1.2em}
.osp-doc img{max-width:100%;height:auto}.osp-doc table{border-collapse:collapse;margin:.6em 0;max-width:100%}
.osp-doc td,.osp-doc th{border:1px solid #bbb;padding:4px 8px;vertical-align:top;font-size:.92em}.osp-doc th{background:#f0f0f4}
.osp-doc pre{background:#f4f4f7;padding:10px;border-radius:6px;overflow:hidden;white-space:pre-wrap}
.osp-doc code{background:#f0f0f4;padding:1px 4px;border-radius:4px;font-family:Consolas,monospace}
.osp-doc blockquote{border-left:4px solid #ccc;margin:.6em 0;padding:.1em 1em;color:#555}
`;
async function htmlToPdfImage(html, { size = 'a4', marginMm = 12, landscape = false, progress } = {}) {
  await Promise.all([lib('html2canvas'), lib('pdflib')]);
  let [pw, ph] = PAGE_SIZES[size] || PAGE_SIZES.a4;
  if (landscape) [pw, ph] = [ph, pw];
  const marginPt = marginMm * MM;
  const px = 794 * (pw / PAGE_SIZES.a4[0]);                // CSS px width of the page
  const wrap = h('div', { style: `position:fixed;left:-20000px;top:0;width:${px}px;background:#fff;` });
  wrap.innerHTML = `<style>${DOC_CSS}</style><div class="osp-doc" style="padding:${marginMm * 3.78}px;width:${px}px">${html}</div>`;
  document.body.append(wrap);
  try {
    await new Promise(r => setTimeout(r, 150));
    const imgs = [...wrap.querySelectorAll('img')];
    await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    const target = wrap.querySelector('.osp-doc'), pageH = Math.round(px * (ph / pw)), pages = Math.max(1, Math.ceil(target.scrollHeight / pageH));
    const out = await PDFLib.PDFDocument.create();
    for (let i = 0; i < pages; i++) { // render one page-sized window at a time so very long documents never hit canvas size limits
      const c = await html2canvas(target, { scale: 2, backgroundColor: '#fff', useCORS: true, logging: false, y: i * pageH, height: pageH, windowWidth: px });
      const img = await out.embedJpg(await blobBytes(await canvasBlob(c, 'image/jpeg', 0.92)));
      out.addPage([pw, ph]).drawImage(img, { x: 0, y: 0, width: pw, height: ph });
      progress && progress((i + 1) / pages, `Page ${i + 1} of ${pages}`);
    }
    return pdfBlob(await out.save());
  } finally { wrap.remove(); }
}
function htmlToPdfPrint(html) {
  const f = h('iframe', { style: 'position:fixed;right:0;bottom:0;width:0;height:0;border:0' });
  document.body.append(f);
  const d = f.contentDocument; d.open();
  d.write(`<!doctype html><meta charset="utf-8"><style>@page{margin:14mm}body{margin:0}${DOC_CSS}</style><div class="osp-doc">${html}</div>`);
  d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }, 400);
}
/* tiny markdown -> html */
function mdToHtml(md) {
  const lines = md.replace(/\r/g, '').split('\n'); let out = '', list = null, code = false, para = [];
  const inline = s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/__([^_]+)__/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>').replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
  const flushP = () => { if (para.length) { out += `<p>${inline(para.join(' '))}</p>`; para = []; } };
  const closeList = () => { if (list) { out += `</${list}>`; list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) { flushP(); closeList(); out += code ? '</pre>' : '<pre>'; code = !code; continue; }
    if (code) { out += esc(l) + '\n'; continue; }
    let m;
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) { flushP(); closeList(); out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
    else if ((m = l.match(/^\s*([-*+]|\d+\.)\s+(.*)/))) { flushP(); const t = /\d/.test(m[1]) ? 'ol' : 'ul'; if (list !== t) { closeList(); out += `<${t}>`; list = t; } out += `<li>${inline(m[2])}</li>`; }
    else if (/^>\s?/.test(l)) { flushP(); closeList(); out += `<blockquote>${inline(l.replace(/^>\s?/, ''))}</blockquote>`; }
    else if (/^(-{3,}|\*{3,})\s*$/.test(l)) { flushP(); closeList(); out += '<hr>'; }
    else if (/^\|.*\|\s*$/.test(l) && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      flushP(); closeList();
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      out += '<table><tr>' + cells(l).map(c => `<th>${c}</th>`).join('') + '</tr>'; i++;
      while (/^\|.*\|\s*$/.test(lines[i + 1] || '')) out += '<tr>' + cells(lines[++i]).map(c => `<td>${c}</td>`).join('') + '</tr>';
      out += '</table>';
    }
    else if (!l.trim()) { flushP(); closeList(); }
    else para.push(l.trim());
  }
  flushP(); closeList(); if (code) out += '</pre>';
  return out;
}
