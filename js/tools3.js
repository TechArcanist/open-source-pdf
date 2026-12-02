/* Open Source PDF — QR, barcode & image utilities (batch 3) */
'use strict';

const lum = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16 & 255) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114); };
const ctl = (label, input, wide) => h('div', { class: 'field' + (wide ? ' wide' : '') }, h('label', {}, label), input);
const downloadName = (base, ext) => base + '.' + ext;

/* ---------- QR content types ---------- */
const normUrl = s => { s = (s || '').trim(); return !s ? '' : /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s; };
const wifiEsc = s => (s || '').replace(/([\\;,:"])/g, '\\$1');
const QR_TYPES = {
  url: { label: '🔗 Link', fields: [{ k: 'url', label: 'Website link', ph: 'https://example.com', def: 'https://example.com' }], enc: v => normUrl(v.url) },
  text: { label: '📝 Text', fields: [{ k: 'text', label: 'Your text', type: 'textarea', def: 'Hello from Open Source PDF' }], enc: v => v.text },
  wifi: { label: '📶 Wi-Fi', fields: [{ k: 'ssid', label: 'Network name (SSID)', def: '' }, { k: 'pass', label: 'Password', type: 'text', def: '' },
    { k: 'sec', label: 'Security', type: 'select', opts: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'None (open)']], def: 'WPA' }, { k: 'hidden', label: 'Hidden network', type: 'checkbox', def: false }],
    enc: v => `WIFI:T:${v.sec};S:${wifiEsc(v.ssid)};${v.sec === 'nopass' ? '' : 'P:' + wifiEsc(v.pass) + ';'}${v.hidden ? 'H:true;' : ''};` },
  email: { label: '✉️ Email', fields: [{ k: 'to', label: 'To', def: '' }, { k: 'subject', label: 'Subject', def: '' }, { k: 'body', label: 'Message', type: 'textarea', def: '' }],
    enc: v => `mailto:${v.to}?subject=${encodeURIComponent(v.subject || '')}&body=${encodeURIComponent(v.body || '')}` },
  phone: { label: '📞 Phone', fields: [{ k: 'tel', label: 'Phone number', ph: '+1 555 123 4567', def: '' }], enc: v => 'tel:' + (v.tel || '').replace(/[^\d+]/g, '') },
  sms: { label: '💬 SMS', fields: [{ k: 'tel', label: 'Phone number', def: '' }, { k: 'msg', label: 'Message', type: 'textarea', def: '' }], enc: v => `SMSTO:${(v.tel || '').replace(/[^\d+]/g, '')}:${v.msg || ''}` },
  whatsapp: { label: '🟢 WhatsApp', fields: [{ k: 'tel', label: 'Number with country code', ph: '15551234567', def: '' }, { k: 'msg', label: 'Pre-filled message', type: 'textarea', def: '' }],
    enc: v => `https://wa.me/${(v.tel || '').replace(/\D/g, '')}${v.msg ? '?text=' + encodeURIComponent(v.msg) : ''}` },
  vcard: { label: '👤 Contact', fields: [{ k: 'fn', label: 'First name', def: '' }, { k: 'ln', label: 'Last name', def: '' }, { k: 'org', label: 'Company', def: '' }, { k: 'title', label: 'Job title', def: '' },
    { k: 'tel', label: 'Phone', def: '' }, { k: 'mail', label: 'Email', def: '' }, { k: 'web', label: 'Website', def: '' }, { k: 'adr', label: 'Address', def: '' }],
    enc: v => ['BEGIN:VCARD', 'VERSION:3.0', `N:${v.ln};${v.fn}`, `FN:${(v.fn + ' ' + v.ln).trim()}`, v.org && `ORG:${v.org}`, v.title && `TITLE:${v.title}`, v.tel && `TEL:${v.tel}`, v.mail && `EMAIL:${v.mail}`, v.web && `URL:${v.web}`, v.adr && `ADR:;;${v.adr};;;;`, 'END:VCARD'].filter(Boolean).join('\n') },
  geo: { label: '📍 Location', fields: [{ k: 'lat', label: 'Latitude', def: '' }, { k: 'lon', label: 'Longitude', def: '' }], enc: v => `geo:${v.lat},${v.lon}` },
};

/* ---------- QR rendering ---------- */
function qrBuild(text, ecc) { const q = window.qrcode(0, ecc); q.addData(text); q.make(); return q; }
const inFinder = (r, c, n) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
function qrPaint(q, o, ctx2, size) {
  const n = q.getModuleCount(), tot = n + 2 * o.margin, m = size / tot;
  ctx2.fillStyle = o.bg; ctx2.fillRect(0, 0, size, size); ctx2.fillStyle = o.fg;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c)) continue;
    const x = (c + o.margin) * m, y = (r + o.margin) * m;
    if (o.style === 'dots' && !inFinder(r, c, n)) { ctx2.beginPath(); ctx2.arc(x + m / 2, y + m / 2, m * .46, 0, 7); ctx2.fill(); }
    else if (o.style === 'rounded') { ctx2.beginPath(); ctx2.roundRect(x, y, m + .4, m + .4, m * .35); ctx2.fill(); }
    else ctx2.fillRect(x, y, m + .4, m + .4);
  }
  if (o.logo) {
    const L = size * .22, pad = L * .12, x = (size - L) / 2, y = (size - L) / 2;
    ctx2.fillStyle = o.bg; ctx2.beginPath(); ctx2.roundRect(x - pad, y - pad, L + 2 * pad, L + 2 * pad, L * .15); ctx2.fill();
    const k = Math.min(L / o.logo.width, L / o.logo.height), w = o.logo.width * k, hh = o.logo.height * k; ctx2.drawImage(o.logo, (size - w) / 2, (size - hh) / 2, w, hh);
  }
}
function qrSvg(q, o, logoUrl) {
  const n = q.getModuleCount(), tot = n + 2 * o.margin; let body = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c)) continue; const x = c + o.margin, y = r + o.margin;
    if (o.style === 'dots' && !inFinder(r, c, n)) body += `<circle cx="${x + .5}" cy="${y + .5}" r=".46"/>`;
    else if (o.style === 'rounded') body += `<rect x="${x}" y="${y}" width="1.02" height="1.02" rx=".35"/>`;
    else body += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
  }
  let logo = ''; if (logoUrl) { const L = tot * .22, p = L * .12, x = (tot - L) / 2; logo = `<rect x="${x - p}" y="${x - p}" width="${L + 2 * p}" height="${L + 2 * p}" rx="${L * .15}" fill="${o.bg}"/><image href="${logoUrl}" x="${x}" y="${x}" width="${L}" height="${L}" preserveAspectRatio="xMidYMid meet"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tot} ${tot}" width="1024" height="1024" shape-rendering="crispEdges"><rect width="${tot}" height="${tot}" fill="${o.bg}"/><g fill="${o.fg}">${body}</g>${logo}</svg>`;
}

TOOLS.push(
{
  id: 'qr-generator', name: 'QR Code Generator', cat: 'utility', icon: '🔳', standalone: true, custom: true, min: 0, noRun: false, badge: 'Free',
  desc: 'Turn any link, text, Wi-Fi login, contact card, email or WhatsApp chat into a QR code. Pick colours and style, add your logo, download PNG, SVG or PDF.',
  cta: '⬇ Create & download', fields: [],
  async ui(ctx, root) {
    await lib('qr');
    const S = ctx.state; S.type = 'url'; S.vals = {}; S.o = { fg: '#000000', bg: '#ffffff', margin: 4, style: 'square', ecc: 'M', size: 1024, logo: null, logoUrl: null }; S.fmt = { png: true, svg: true, pdf: false };
    const typeBar = h('div', { class: 'seg', role: 'group', 'aria-label': 'QR content type' }), fieldsBox = h('div', { class: 'qr-form', style: 'padding:0;border:0;background:none' });
    const canvas = h('canvas', { width: 320, height: 320, 'aria-label': 'QR code preview' }), msg = h('div', { class: 'warn' }), cap = h('div', { class: 'sub' });
    const quick = h('div', { class: 'row2' });
    function setType(t) {
      S.type = t; S.vals = {}; fieldsBox.replaceChildren();
      Object.entries(QR_TYPES).forEach(([k, v]) => { const b = typeBar.children[Object.keys(QR_TYPES).indexOf(k)]; if (b) b.setAttribute('aria-pressed', String(k === t)); });
      QR_TYPES[t].fields.forEach(f => {
        S.vals[f.k] = f.def ?? ''; let inp;
        if (f.type === 'textarea') inp = h('textarea', { style: 'min-height:90px;font-family:inherit', oninput: e => { S.vals[f.k] = e.target.value; draw(); } }, f.def || '');
        else if (f.type === 'select') inp = h('select', { onchange: e => { S.vals[f.k] = e.target.value; draw(); } }, ...f.opts.map(([v, l]) => h('option', { value: v, selected: v === f.def }, l)));
        else if (f.type === 'checkbox') { fieldsBox.append(h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { S.vals[f.k] = e.target.checked; draw(); } }), f.label)); return; }
        else inp = h('input', { type: 'text', value: f.def || '', placeholder: f.ph || '', oninput: e => { S.vals[f.k] = e.target.value; draw(); } });
        fieldsBox.append(ctl(f.label, inp));
      });
      draw();
    }
    Object.entries(QR_TYPES).forEach(([k, v]) => typeBar.append(h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => setType(k) }, v.label)));
    const mkSeg = (items, key, onch) => { const w = h('div', { class: 'seg' }); items.forEach(([v, l]) => w.append(h('button', { type: 'button', 'aria-pressed': String(S.o[key] === v), onclick: e => { S.o[key] = v; [...w.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); onch && onch(); draw(); } }, l))); return w; };
    const fgIn = h('input', { type: 'color', value: S.o.fg, oninput: e => { S.o.fg = e.target.value; draw(); } }), bgIn = h('input', { type: 'color', value: S.o.bg, oninput: e => { S.o.bg = e.target.value; draw(); } });
    const logoIn = h('input', { type: 'file', accept: 'image/*', onchange: async e => { const f = e.target.files[0]; S.o.logo = null; S.o.logoUrl = null; if (f) { const bm = await loadImageAny(f), c = document.createElement('canvas'); c.width = Math.min(256, bm.width); c.height = Math.round(c.width * bm.height / bm.width); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); S.o.logo = c; S.o.logoUrl = c.toDataURL('image/png'); S.o.ecc = 'H'; } draw(); } });
    const fmtBox = h('div', { class: 'seg' }); ['png', 'svg', 'pdf'].forEach(f => fmtBox.append(h('label', { class: 'check', style: 'margin-right:12px' }, h('input', { type: 'checkbox', checked: S.fmt[f], onchange: e => { S.fmt[f] = e.target.checked; } }), f.toUpperCase())));
    function content() { try { return QR_TYPES[S.type].enc(S.vals); } catch { return ''; } }
    function current() { const txt = content(); if (!txt || !txt.trim() || /^(mailto:\?|geo:,|tel:$|SMSTO::)/.test(txt)) return null; return txt; }
    function draw() {
      const x = canvas.getContext('2d'), txt = current(); msg.textContent = '';
      if (!txt) { x.fillStyle = '#f1f3fa'; x.fillRect(0, 0, 320, 320); x.fillStyle = '#9aa1c4'; x.font = '16px system-ui'; x.textAlign = 'center'; x.fillText('Fill in the form to see your QR', 160, 160); x.textAlign = 'start'; S.q = null; cap.textContent = ''; return; }
      try { S.q = qrBuild(txt, S.o.logo ? 'H' : S.o.ecc); } catch (e) { S.q = null; msg.textContent = 'Too much data for one QR code — shorten it.'; return; }
      qrPaint(S.q, S.o, x, 320); cap.textContent = `${S.q.getModuleCount()}×${S.q.getModuleCount()} modules · ${txt.length} characters`;
      if (lum(S.o.fg) >= lum(S.o.bg) - 60) msg.textContent = '⚠ Low contrast — many scanners need dark code on a light background.';
    }
    S.make = async () => {
      if (!S.q) throw new Error('Fill in the form first.'); const res = [], o = S.o, base = 'qr-' + S.type;
      if (!(S.fmt.png || S.fmt.svg || S.fmt.pdf)) throw new Error('Choose at least one download format.');
      if (S.fmt.png) { const c = document.createElement('canvas'); c.width = c.height = +o.size; qrPaint(S.q, o, c.getContext('2d'), +o.size); res.push({ name: base + '.png', blob: await canvasBlob(c) }); }
      if (S.fmt.svg) res.push({ name: base + '.svg', blob: new Blob([qrSvg(S.q, o, o.logoUrl)], { type: 'image/svg+xml' }) });
      if (S.fmt.pdf) {
        await lib('pdflib'); const doc = await PDFLib.PDFDocument.create(), p = doc.addPage(PAGE_SIZES.a4), n = S.q.getModuleCount(), tot = n + 2 * o.margin, Q = 380, m = Q / tot, x0 = (595.28 - Q) / 2, y0 = 420, col = hexRgb(o.fg);
        p.drawRectangle({ x: x0, y: y0, width: Q, height: Q, color: hexRgb(o.bg) });
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (S.q.isDark(r, c)) {
          const x = x0 + (c + o.margin) * m, y = y0 + Q - (r + o.margin + 1) * m;
          if (o.style === 'dots' && !inFinder(r, c, n)) p.drawCircle({ x: x + m / 2, y: y + m / 2, size: m * .46, color: col }); else p.drawRectangle({ x, y, width: m + .2, height: m + .2, color: col });
        }
        if (o.logo) { const L = Q * .22, im = await doc.embedPng(await blobBytes(await canvasBlob(o.logo))); p.drawRectangle({ x: x0 + (Q - L) / 2 - L * .12, y: y0 + (Q - L) / 2 - L * .12, width: L * 1.24, height: L * 1.24, color: hexRgb(o.bg) }); const k = Math.min(L / o.logo.width, L / o.logo.height); p.drawImage(im, { x: x0 + (Q - o.logo.width * k) / 2, y: y0 + (Q - o.logo.height * k) / 2, width: o.logo.width * k, height: o.logo.height * k }); }
        res.push({ name: base + '.pdf', blob: pdfBlob(await doc.save()) });
      }
      return res;
    };
    const left = h('div', { class: 'qr-form' },
      h('div', { class: 'field' }, h('label', {}, 'What should the QR code do?'), typeBar), fieldsBox,
      h('details', { open: true }, h('summary', { style: 'cursor:pointer;font-weight:600;margin:6px 0 12px' }, '🎨 Design'),
        h('div', { class: 'row2' }, ctl('Code colour', fgIn), ctl('Background', bgIn),
          ctl('Export size (px)', h('select', { onchange: e => { S.o.size = +e.target.value; } }, ...[512, 1024, 2048, 4096].map(v => h('option', { value: v, selected: v === 1024 }, v + ' × ' + v)))),
          ctl('Error correction', h('select', { onchange: e => { S.o.ecc = e.target.value; draw(); } }, ...[['L', 'Low (7%)'], ['M', 'Medium (15%)'], ['Q', 'Quartile (25%)'], ['H', 'High (30%)']].map(([v, l]) => h('option', { value: v, selected: v === 'M' }, l))))),
        h('div', { class: 'field', style: 'margin-top:12px' }, h('label', {}, 'Module style'), mkSeg([['square', '▪ Square'], ['dots', '● Dots'], ['rounded', '▢ Rounded']], 'style')),
        h('div', { class: 'field', style: 'margin-top:12px' }, h('label', {}, 'Logo in the center (optional)'), logoIn, h('span', { class: 'help' }, 'Adding a logo switches to high error correction so it still scans.')),
        h('div', { class: 'field', style: 'margin-top:12px' }, h('label', {}, 'Download formats'), fmtBox)));
    const side = h('div', { class: 'qr-side' }, canvas, cap, msg, h('div', { class: 'help' }, 'Static QR codes never expire and are not tracked — they work forever, free.'));
    root.replaceChildren(h('div', { class: 'qr-wrap' }, left, side)); setType('url');
  },
  async run({ state }) { return state.make(); },
},
{
  id: 'qr-scanner', name: 'QR Code Scanner', cat: 'utility', icon: '📷', standalone: true, custom: true, min: 0, noRun: true, badge: 'Free',
  desc: 'Read QR codes from photos or screenshots — or scan live with your camera. Nothing is uploaded.', fields: [],
  async ui(ctx, root) {
    await lib('jsqr');
    const out = h('div'), file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: e => { handle([...e.target.files]); e.target.value = ''; } });
    let stream = null, raf = 0; const video = h('video', { class: 'cam', playsinline: true, muted: true, hidden: true });
    const stop = () => { clearTimeout(raf); stream?.getTracks().forEach(t => t.stop()); stream = null; video.hidden = true; camBtn.textContent = '📷 Start camera'; };
    window.addEventListener('hashchange', stop, { once: true });
    const show = (text, src) => {
      const url = /^https?:\/\//i.test(text) ? text : null;
      out.prepend(h('div', { class: 'scanres' }, h('div', { class: 'sub' }, src), h('div', { style: 'font-weight:600;margin:4px 0 8px;white-space:pre-wrap' }, text),
        h('div', { class: 'res-act' }, h('button', { type: 'button', class: 'btn', onclick: () => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy failed')) }, '📋 Copy'),
          url && h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open link ↗'))));
    };
    async function decode(src) {
      const w = src.videoWidth || src.width, hh = src.videoHeight || src.height, k = Math.min(1, 1600 / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hh * k);
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height); let r = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' }); return r ? r.data : null;
    }
    async function handle(files) { for (const f of files) { try { const t = await decode(await loadImageAny(f)); t ? show(t, f.name) : out.prepend(h('div', { class: 'scanres' }, `No QR code found in ${f.name}`)); } catch (e) { toast(e.message); } } }
    const camBtn = h('button', { type: 'button', class: 'btn primary', onclick: async () => {
      if (stream) return stop();
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { return toast('Camera not available or permission denied.'); }
      video.srcObject = stream; video.hidden = false; await video.play(); camBtn.textContent = '⏹ Stop camera'; let last = '';
      const tick = async () => { if (!stream) return; if (video.readyState >= 2) { const t = await decode(video); if (t && t !== last) { last = t; show(t, 'Camera'); navigator.vibrate?.(60); } } raf = setTimeout(() => requestAnimationFrame(tick), 150); };
      tick();
    } }, '📷 Start camera');
    const zone = h('div', { class: 'drop', tabindex: 0, role: 'button', onclick: () => file.click(), onkeydown: e => { if (e.key === 'Enter') file.click(); } }, h('div', { class: 'drop-ico' }, '🖼️'), h('strong', {}, 'Drop an image or paste a screenshot'), h('span', {}, 'or ', h('u', {}, 'click to browse')), file);
    ['dragover', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); if (ev === 'drop') handle([...e.dataTransfer.files].filter(f => f.type.startsWith('image/'))); }));
    window.addEventListener('paste', e => { if (location.hash === '#/qr-scanner') handle([...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'))); });
    root.replaceChildren(zone, h('div', { class: 'toolbar' }, camBtn), video, out);
  },
  async run() { return []; },
},
{
  id: 'barcode', name: 'Barcode Generator', cat: 'utility', icon: '▮▯▮', standalone: true, custom: true, min: 0, badge: 'Free',
  desc: 'Create Code 128, EAN-13, UPC, Code 39, ITF-14 and more as PNG or SVG — with live preview and validation.', cta: '⬇ Create & download', fields: [],
  async ui(ctx, root) {
    await lib('barcode');
    const S = ctx.state; S.o = { value: '123456789012', format: 'CODE128', fg: '#000000', bg: '#ffffff', width: 3, height: 90, text: true };
    const prev = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), msg = h('div', { class: 'warn' });
    const FORMATS = [['CODE128', 'Code 128 (any text)'], ['EAN13', 'EAN-13 (12–13 digits)'], ['EAN8', 'EAN-8 (7–8 digits)'], ['UPC', 'UPC-A (11–12 digits)'], ['CODE39', 'Code 39'], ['ITF14', 'ITF-14 (13–14 digits)'], ['MSI', 'MSI'], ['pharmacode', 'Pharmacode (number 3–131070)']];
    const opt = () => ({ format: S.o.format, lineColor: S.o.fg, background: S.o.bg, width: +S.o.width, height: +S.o.height, displayValue: S.o.text, margin: 12, valid: ok => { S.ok = ok; } });
    function draw() { msg.textContent = ''; S.ok = true; try { JsBarcode(prev, S.o.value || ' ', opt()); } catch { S.ok = false; } if (!S.ok || !S.o.value) msg.textContent = '⚠ This value is not valid for the selected barcode type.'; }
    S.make = async () => {
      draw(); if (!S.ok || !S.o.value) throw new Error('Enter a value that is valid for the chosen barcode type.');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); JsBarcode(svg, S.o.value, opt()); const c = document.createElement('canvas'); JsBarcode(c, S.o.value, { ...opt(), width: +S.o.width * 2, height: +S.o.height * 2 });
      return [{ name: 'barcode.png', blob: await canvasBlob(c) }, { name: 'barcode.svg', blob: new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }) }];
    };
    const rng = (k, mn, mx) => h('input', { type: 'range', min: mn, max: mx, value: S.o[k], oninput: e => { S.o[k] = e.target.value; draw(); } });
    root.replaceChildren(h('div', { class: 'qr-wrap' }, h('div', { class: 'qr-form' },
      ctl('Value', h('input', { type: 'text', value: S.o.value, oninput: e => { S.o.value = e.target.value; draw(); } })),
      ctl('Type', h('select', { onchange: e => { S.o.format = e.target.value; draw(); } }, ...FORMATS.map(([v, l]) => h('option', { value: v }, l)))),
      h('div', { class: 'row2' }, ctl('Bar colour', h('input', { type: 'color', value: S.o.fg, oninput: e => { S.o.fg = e.target.value; draw(); } })), ctl('Background', h('input', { type: 'color', value: S.o.bg, oninput: e => { S.o.bg = e.target.value; draw(); } }))),
      ctl('Bar width', rng('width', 1, 6)), ctl('Height', rng('height', 30, 220)),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: e => { S.o.text = e.target.checked; draw(); } }), 'Show the number under the bars')),
      h('div', { class: 'qr-side' }, prev, msg))); draw();
  },
  async run({ state }) { return state.make(); },
},
{
  id: 'signature-maker', name: 'Signature Maker', cat: 'utility', icon: '🖋️', standalone: true, custom: true, min: 0, badge: 'Free',
  desc: 'Draw or type your signature and download it as a transparent PNG — ready for Sign PDF, Word or e-mail.', cta: '⬇ Download signature', fields: [],
  async ui(ctx, root) {
    const S = ctx.state; S.mode = 'draw'; S.color = '#111111'; S.name = 'Your Name'; S.font = 0;
    const FONTS_S = ["'Brush Script MT','Segoe Script','Lucida Handwriting',cursive", "'Snell Roundhand','Apple Chancery','Segoe Script',cursive", "'Segoe Print','Bradley Hand','Comic Sans MS',cursive", "italic 'Times New Roman',Georgia,serif"];
    const pad = makeSigPad(), typed = h('canvas', { width: 1040, height: 340, class: 'sigpad' }), drawBox = h('div', {}, pad, h('div', { class: 'toolbar' }, h('button', { type: 'button', class: 'mini', style: 'padding:0 12px', onclick: () => pad.clearPad() }, 'Clear'))), typeBox = h('div', { hidden: true });
    const paintTyped = () => { const x = typed.getContext('2d'); x.clearRect(0, 0, typed.width, typed.height); x.fillStyle = S.color; x.textBaseline = 'middle'; let size = 190; const fam = FONTS_S[S.font]; do { x.font = `${/^italic/.test(fam) ? '' : ''}${size}px ${fam}`; size -= 6; } while (x.measureText(S.name).width > typed.width - 60 && size > 30); x.fillText(S.name, 30, typed.height / 2); };
    typeBox.append(ctl('Your name', h('input', { type: 'text', value: S.name, oninput: e => { S.name = e.target.value; paintTyped(); } })), h('div', { class: 'seg', style: 'margin:10px 0' }, ...FONTS_S.map((f, i) => h('button', { type: 'button', 'aria-pressed': String(i === 0), style: `font-family:${f.replace(/^italic /, '')};font-style:${/^italic/.test(f) ? 'italic' : 'normal'}`, onclick: e => { S.font = i; [...e.currentTarget.parentNode.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); paintTyped(); } }, 'Signature ' + (i + 1)))), typed);
    const seg = h('div', { class: 'seg' }, ...[['draw', '✍ Draw'], ['type', 'Aa Type']].map(([m, l]) => h('button', { type: 'button', 'aria-pressed': String(m === 'draw'), onclick: e => { S.mode = m; drawBox.hidden = m !== 'draw'; typeBox.hidden = m !== 'type'; [...seg.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); if (m === 'type') paintTyped(); } }, l)));
    const col = h('input', { type: 'color', value: S.color, oninput: e => { S.color = e.target.value; pad.setColor(S.color); paintTyped(); } });
    S.make = async () => {
      let src; if (S.mode === 'draw') { if (pad.isBlank()) throw new Error('Draw your signature first.'); src = pad; } else { if (!S.name.trim()) throw new Error('Type your name first.'); paintTyped(); src = typed; }
      const t = trimCanvas(src), c = document.createElement('canvas'); c.width = t.width * 1; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0);
      if (S.mode === 'draw') { const x = c.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = S.color; x.fillRect(0, 0, c.width, c.height); }
      return [{ name: 'signature.png', blob: await canvasBlob(c) }];
    };
    root.replaceChildren(h('div', { class: 'qr-form' }, seg, drawBox, typeBox, ctl('Ink colour', col)), h('p', { class: 'help' }, 'Tip: use the PNG with “Sign PDF” (upload option) or place it with “Edit PDF → Image”.'));
  },
  async run({ state }) { return state.make(); },
}
);

/* ---------- image utilities (batch-capable) ---------- */
const IMG_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.svg';
const IMG_MIME = { jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
async function imgProcess(item, { w, h: hh, fmt, q = 0.85, bg = '#ffffff', maxDim = 0 }) {
  const bm = await loadImageAny(item.file); let W = w || bm.width, H = hh || bm.height;
  if (maxDim && Math.max(W, H) > maxDim) { const k = maxDim / Math.max(W, H); W = Math.round(W * k); H = Math.round(H * k); }
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  const mime = IMG_MIME[fmt]; if (mime === 'image/jpeg') { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(bm, 0, 0, c.width, c.height);
  const blob = await canvasBlob(c, mime, q); if (!blob || blob.type !== mime) throw new Error(`Your browser cannot export ${fmt.toUpperCase()}.`);
  return { blob, name: baseName(item.name) + '.' + (fmt === 'jpeg' ? 'jpg' : fmt) };
}
const autoFmt = f => /png|gif|svg|avif|bmp/i.test(f.type) ? 'png' : /webp/i.test(f.type) ? 'webp' : 'jpeg';
TOOLS.push(
{
  id: 'image-compress', name: 'Compress Image', cat: 'utility', icon: '🗜️', accept: IMG_ACCEPT, badge: 'Free', hint: 'JPG, PNG, WebP, GIF, BMP, AVIF — add as many as you like',
  desc: 'Shrink photos for the web or e-mail. Choose quality and maximum size. Also removes hidden EXIF data such as GPS location.',
  fields: [
    { key: 'fmt', label: 'Output format', type: 'select', default: 'auto', options: [['auto', 'Automatic (keep type)'], ['jpeg', 'JPG — smallest for photos'], ['webp', 'WebP — modern, very small'], ['png', 'PNG — lossless']] },
    { key: 'q', label: 'Quality', type: 'range', default: 75, min: 10, max: 100, showIf: o => o.fmt !== 'png' },
    { key: 'maxDim', label: 'Max width/height (px, 0 = keep)', type: 'number', default: 0, min: 0 },
  ],
  async run({ files, opts }) {
    const f = files[0], fmt = opts.fmt === 'auto' ? autoFmt(f.file) : opts.fmt, r = await imgProcess(f, { fmt, q: opts.q / 100, maxDim: +opts.maxDim });
    return [{ name: r.name.replace(/(\.\w+)$/, '-compressed$1'), blob: r.blob, compareTo: f.size }];
  },
},
{
  id: 'image-resize', name: 'Resize Image', cat: 'utility', icon: '📐', accept: IMG_ACCEPT, badge: 'Free', hint: 'Add one or many images',
  desc: 'Change image dimensions by pixels or percentage while keeping the proportions — social media sizes, thumbnails, profile photos.',
  fields: [
    { key: 'mode', label: 'Resize by', type: 'select', default: 'px', options: [['px', 'Pixels'], ['pct', 'Percentage'], ['preset', 'Preset size']] },
    { key: 'w', label: 'Width (px)', type: 'number', default: 1280, min: 1, showIf: o => o.mode === 'px' }, { key: 'hh', label: 'Height (px, blank = auto)', type: 'number', default: '', min: 1, showIf: o => o.mode === 'px' },
    { key: 'pct', label: 'Scale (%)', type: 'range', default: 50, min: 5, max: 300, showIf: o => o.mode === 'pct' },
    { key: 'preset', label: 'Preset', type: 'select', default: '1080x1080', options: [['1080x1080', 'Instagram square 1080×1080'], ['1080x1350', 'Instagram portrait 1080×1350'], ['1080x1920', 'Story / Reel 1080×1920'], ['1200x630', 'Facebook / LinkedIn share 1200×630'], ['1500x500', 'X / Twitter header 1500×500'], ['1920x1080', 'Full HD 1920×1080'], ['512x512', 'Icon 512×512'], ['300x300', 'Thumbnail 300×300']], showIf: o => o.mode === 'preset' },
    { key: 'fit', label: 'When both sizes are fixed', type: 'select', default: 'contain', options: [['contain', 'Fit inside (add background)'], ['cover', 'Fill & crop'], ['stretch', 'Stretch']], showIf: o => o.mode === 'preset' || (o.mode === 'px' && o.hh) },
    { key: 'bg', label: 'Background colour', type: 'color', default: '#ffffff', showIf: o => o.fit === 'contain' && (o.mode === 'preset' || (o.mode === 'px' && o.hh)) },
    { key: 'fmt', label: 'Output format', type: 'select', default: 'auto', options: [['auto', 'Same as input'], ['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']] },
  ],
  async run({ files, opts }) {
    const f = files[0], bm = await loadImageAny(f.file); let tw, th;
    if (opts.mode === 'pct') { tw = bm.width * opts.pct / 100; th = bm.height * opts.pct / 100; }
    else if (opts.mode === 'preset') [tw, th] = opts.preset.split('x').map(Number);
    else { tw = +opts.w || bm.width; th = opts.hh ? +opts.hh : tw * bm.height / bm.width; }
    const fmt = opts.fmt === 'auto' ? autoFmt(f.file) : opts.fmt, c = document.createElement('canvas'); c.width = Math.round(tw); c.height = Math.round(th);
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    const sx = c.width / bm.width, sy = c.height / bm.height, fixed = opts.mode === 'preset' || (opts.mode === 'px' && opts.hh);
    if (fmt === 'jpeg' || (fixed && opts.fit === 'contain')) { x.fillStyle = opts.bg || '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
    if (!fixed || opts.fit === 'stretch') x.drawImage(bm, 0, 0, c.width, c.height);
    else { const s = opts.fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy), w = bm.width * s, hh = bm.height * s; x.drawImage(bm, (c.width - w) / 2, (c.height - hh) / 2, w, hh); }
    const blob = await canvasBlob(c, IMG_MIME[fmt], .92);
    return [{ name: baseName(f.name) + `-${c.width}x${c.height}.` + (fmt === 'jpeg' ? 'jpg' : fmt), blob }];
  },
},
{
  id: 'image-convert', name: 'Convert Image Format', cat: 'utility', icon: '🔁', accept: IMG_ACCEPT, badge: 'Free', hint: 'Add one or many images',
  desc: 'Convert between JPG, PNG and WebP — also reads GIF, BMP, AVIF and SVG. Transparent backgrounds are handled for you.',
  fields: [
    { key: 'fmt', label: 'Convert to', type: 'select', default: 'png', options: [['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']] },
    { key: 'q', label: 'Quality', type: 'range', default: 90, min: 30, max: 100, showIf: o => o.fmt !== 'png' },
    { key: 'bg', label: 'Background for transparent areas', type: 'color', default: '#ffffff', showIf: o => o.fmt === 'jpeg' },
  ],
  async run({ files, opts }) { const r = await imgProcess(files[0], { fmt: opts.fmt, q: opts.q / 100, bg: opts.bg }); return [{ name: r.name, blob: r.blob }]; },
}
);
