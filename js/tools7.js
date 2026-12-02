/* Open Source PDF — batch 7: Adobe-Scan-style scanner, certificate digital signatures, signature verification, handwriting OCR */
'use strict';

/* ===================================================================== */
/* Scanner engine: edge detection, illumination-aware filters            */
/* ===================================================================== */
function detectQuad(src) {
  const s = 360 / Math.max(src.width, src.height), w = Math.max(8, Math.round(src.width * s)), hh = Math.max(8, Math.round(src.height * s)), c = document.createElement('canvas'); c.width = w; c.height = hh;
  const x = c.getContext('2d', { willReadFrequently: true }); x.filter = 'blur(1.5px)'; x.drawImage(src, 0, 0, w, hh); const px = x.getImageData(0, 0, w, hh).data, g = new Uint8Array(w * hh), hist = new Array(256).fill(0);
  for (let i = 0; i < w * hh; i++) { g[i] = px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114; hist[g[i]]++; }
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let wB = 0, sB = 0, best = 0, thr = 128; const tot = w * hh;   // Otsu threshold
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
  let result = null, bestScore = 0;
  for (const bright of [true, false]) {
    const mask = new Uint8Array(w * hh); for (let i = 0; i < w * hh; i++) mask[i] = (bright ? g[i] > thr : g[i] <= thr) ? 1 : 0;
    const seen = new Uint8Array(w * hh), stack = new Int32Array(w * hh);
    for (let i0 = 0; i0 < w * hh; i0++) {
      if (!mask[i0] || seen[i0]) continue; let sp = 0, area = 0, minS = 1e9, maxS = -1e9, minD = 1e9, maxD = -1e9, tl, br, tr, bl, border = 0; stack[sp++] = i0; seen[i0] = 1;
      while (sp) {
        const i = stack[--sp], px0 = i % w, py0 = (i / w) | 0; area++; const sx = px0 + py0, dx = px0 - py0;
        if (sx < minS) { minS = sx; tl = [px0, py0]; } if (sx > maxS) { maxS = sx; br = [px0, py0]; } if (dx > maxD) { maxD = dx; tr = [px0, py0]; } if (dx < minD) { minD = dx; bl = [px0, py0]; }
        if (px0 === 0 || py0 === 0 || px0 === w - 1 || py0 === hh - 1) border++;
        if (px0 > 0 && mask[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; } if (px0 < w - 1 && mask[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; }
        if (py0 > 0 && mask[i - w] && !seen[i - w]) { seen[i - w] = 1; stack[sp++] = i - w; } if (py0 < hh - 1 && mask[i + w] && !seen[i + w]) { seen[i + w] = 1; stack[sp++] = i + w; }
      }
      const frac = area / (w * hh); if (frac < .1 || frac > .97 || border > 2 * (w + hh) * .45) continue;
      const q = [tl, tr, br, bl], qa = Math.abs(q.reduce((a, p, k) => a + (p[0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * p[1]), 0)) / 2, fill = area / Math.max(1, qa);
      if (fill < .72 || fill > 1.15) continue; const score = frac * Math.min(1, fill); if (score > bestScore) { bestScore = score; result = q.map(p => [p[0] / s, p[1] / s]); }
    }
  }
  return result;
}
function bgMap(c) { // paper-brightness estimate per pixel (block 90th percentile, smoothed)
  const w = c.width, h = c.height, B = 16, bw = Math.max(2, Math.ceil(w / B)), bh = Math.max(2, Math.ceil(h / B)), d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, small = document.createElement('canvas'); small.width = bw; small.height = bh;
  const sx = small.getContext('2d'), si = sx.createImageData(bw, bh), vals = new Float32Array(64);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { let n = 0; for (let yy = 0; yy < B; yy += 2) for (let xx = 0; xx < B; xx += 2) { const X = Math.min(w - 1, bx * B + xx), Y = Math.min(h - 1, by * B + yy), i = (Y * w + X) * 4; vals[n++] = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; } vals.sort(); const v = vals[56]; const k = (by * bw + bx) * 4; si.data[k] = si.data[k + 1] = si.data[k + 2] = v; si.data[k + 3] = 255; }
  sx.putImageData(si, 0, 0); const big = document.createElement('canvas'); big.width = w; big.height = h; const bx2 = big.getContext('2d', { willReadFrequently: true }); bx2.imageSmoothingQuality = 'high'; bx2.filter = 'blur(10px)'; bx2.drawImage(small, 0, 0, w, h);
  const bd = bx2.getImageData(0, 0, w, h).data, out = new Uint8ClampedArray(w * h); for (let i = 0; i < w * h; i++) out[i] = bd[i * 4]; return out;
}
const SCAN_FILTERS = [['original', 'Original'], ['magic', 'Magic colour'], ['lighten', 'Lighten'], ['whiteboard', 'Whiteboard'], ['color', 'Vivid'], ['gray', 'Grayscale'], ['bw', 'B & W'], ['receipt', 'Receipt'], ['sharp', 'Sharp text'], ['photo', 'Photo']];
function scanFilter(c, f, o = {}) {
  const w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true }), img = x.getImageData(0, 0, w, h), p = img.data, cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
  if (f !== 'original' && f !== 'photo') {
    const bg = bgMap(c), thr = o.thr ?? 168;
    for (let i = 0, k = 0; i < p.length; i += 4, k++) {
      const n = 255 / Math.max(70, bg[k]), r = p[i] * n, g = p[i + 1] * n, b = p[i + 2] * n, L = r * .299 + g * .587 + b * .114;
      if (f === 'bw') { p[i] = p[i + 1] = p[i + 2] = L < thr ? 0 : 255; }
      else if (f === 'receipt') { p[i] = p[i + 1] = p[i + 2] = L < thr + 28 ? 0 : 255; }
      else if (f === 'gray') { const v = cl((L - 108) * 1.4 + 122); p[i] = p[i + 1] = p[i + 2] = v; }
      else if (f === 'lighten') { p[i] = 255 * Math.pow(cl(r) / 255, .72); p[i + 1] = 255 * Math.pow(cl(g) / 255, .72); p[i + 2] = 255 * Math.pow(cl(b) / 255, .72); }
      else if (f === 'whiteboard') { const m = L > 205 ? .85 : 0, sat = 1.4; p[i] = cl(L + (r - L) * sat + (255 - L) * m); p[i + 1] = cl(L + (g - L) * sat + (255 - L) * m); p[i + 2] = cl(L + (b - L) * sat + (255 - L) * m); }
      else if (f === 'color') { const sat = 1.28; p[i] = cl((L + (r - L) * sat - 120) * 1.18 + 128); p[i + 1] = cl((L + (g - L) * sat - 120) * 1.18 + 128); p[i + 2] = cl((L + (b - L) * sat - 120) * 1.18 + 128); }
      else { p[i] = cl((r - 118) * 1.28 + 128); p[i + 1] = cl((g - 118) * 1.28 + 128); p[i + 2] = cl((b - 118) * 1.28 + 128); }   // magic / sharp base
    }
  } else if (f === 'photo') { for (let i = 0; i < p.length; i += 4) { const L = p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114; for (let q = 0; q < 3; q++) p[i + q] = cl((L + (p[i + q] - L) * 1.18 - 128) * 1.08 + 128); } }
  if (o.br || o.co) { const m = 1 + (o.co || 0) / 100, a = (o.br || 0) * 2.55; for (let i = 0; i < p.length; i += 4) for (let q = 0; q < 3; q++) p[i + q] = cl((p[i + q] - 128) * m + 128 + a); }
  if (f === 'sharp') { const src = new Uint8ClampedArray(p); for (let yy = 1; yy < h - 1; yy++) for (let xx = 1; xx < w - 1; xx++) { const i = (yy * w + xx) * 4; for (let q = 0; q < 3; q++) p[i + q] = cl(5 * src[i + q] - src[i + q - 4] - src[i + q + 4] - src[i + q - w * 4] - src[i + q + w * 4]); } }
  x.putImageData(img, 0, 0); return c;
}
const SCAN_SHAPES = [['auto', 'Keep detected shape', 0], ['a4', 'A4 page', 210 / 297], ['letter', 'US Letter', 8.5 / 11], ['land', 'A4 landscape', 297 / 210], ['square', 'Square', 1], ['card', 'ID / business card', 85.6 / 54], ['photo', 'Photo 3:2', 3 / 2]];
function renderScanPage(pg, maxDim) {
  const ratio = SCAN_SHAPES.find(s => s[0] === pg.shape)?.[2] || 0, c = scanFilter(warpQuad(pg.src, pg.corners, maxDim, ratio), pg.filter, { br: pg.br, co: pg.co, thr: pg.thr });
  if (pg.erase?.length) { const x = c.getContext('2d'); x.fillStyle = '#fff'; pg.erase.forEach(e => { x.beginPath(); x.arc(e.x * c.width, e.y * c.height, e.r * c.width, 0, 7); x.fill(); }); }   // "clean" brush: wipe marks, shadows, fingers
  return c;
}
const SCAN_MODES = { doc: ['Document', { filter: 'magic', shape: 'auto' }], book: ['Book (splits 2 pages)', { filter: 'magic', shape: 'auto', split: true }], card: ['ID / business card', { filter: 'color', shape: 'card' }], board: ['Whiteboard', { filter: 'whiteboard', shape: 'auto' }], receipt: ['Receipt', { filter: 'receipt', shape: 'auto' }] };

replaceTool(SA({
  id: 'doc-scanner', name: 'Document Scanner (Photo → PDF)', cat: 'to', icon: '📸', badge: 'Pro', noRun: false, cta: '📄 Create scan',
  desc: 'A full phone-scanner workflow: snap or add photos (auto-capture, book, ID-card, whiteboard and receipt modes), auto-detect page edges, fine-tune the crop, pick a filter, erase marks, copy the text and export a clean printable PDF or JPGs — optionally searchable.',
  async ui(ctx, root) {
    const S = ctx.state; S.pages = []; S.i = 0; S.tab = 'crop'; S.mode = 'doc'; S.x = { fmt: 'pdf', size: 'a4', margin: 0, q: 0.85, ocr: false, lang: 'eng', cardPair: true };
    const MAXSRC = 3000, strip = h('div', { style: 'display:flex;gap:8px;overflow-x:auto;padding:4px 0' }), stage = h('div'), tabsEl = h('div', { class: 'seg' }), cam = h('div', { hidden: true });
    async function addSource(srcEl) {
      const k = Math.min(1, MAXSRC / Math.max(srcEl.width || srcEl.videoWidth, srcEl.height || srcEl.videoHeight)), c = document.createElement('canvas'); c.width = Math.round((srcEl.width || srcEl.videoWidth) * k); c.height = Math.round((srcEl.height || srcEl.videoHeight) * k); c.getContext('2d').drawImage(srcEl, 0, 0, c.width, c.height);
      const q = detectQuad(c), m = .05, def = [[c.width * m, c.height * m], [c.width * (1 - m), c.height * m], [c.width * (1 - m), c.height * (1 - m)], [c.width * m, c.height * (1 - m)]];
      const md = SCAN_MODES[S.mode][1], base = { src: c, auto: !!q, filter: md.filter, br: 0, co: 0, thr: 168, shape: md.shape, erase: [] }, [TL, TR, BR, BL] = q || def;
      if (md.split) { const mT = [(TL[0] + TR[0]) / 2, (TL[1] + TR[1]) / 2], mB = [(BL[0] + BR[0]) / 2, (BL[1] + BR[1]) / 2]; S.pages.push({ ...base, corners: [TL, mT, mB, BL] }, { ...base, corners: [mT, TR, BR, mB], erase: [] }); }   // book mode: one photo of an open book → two pages
      else S.pages.push({ ...base, corners: [TL, TR, BR, BL] });
      S.i = S.pages.length - 1;
    }
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, capture: null, hidden: true, onchange: async e => { for (const f of e.target.files) await addSource(await loadImageAny(f)); e.target.value = ''; refresh(); } });
    /* camera */
    let stream = null, loop = 0, steady = 0, last = null, cooldown = 0, armed = true, shot = null, miss = 0; const video = h('video', { class: 'cam', playsinline: true, muted: true }), ovc = h('canvas', { style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none' }), autoCb = h('input', { type: 'checkbox', checked: true });
    const stopCam = () => { clearTimeout(loop); stream?.getTracks().forEach(t => t.stop()); stream = null; cam.hidden = true; }; window.addEventListener('hashchange', stopCam, { once: true });
    const capture = async () => { await addSource(video); refresh(); toast(`${S.pages.length} page${S.pages.length > 1 ? 's' : ''} captured`); const x = ovc.getContext('2d'); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(0, 0, ovc.width, ovc.height); };
    function tickCam() {   // live edge outline; fires the shutter by itself once the page has been held steady (auto-capture)
      if (!stream) return;
      try { const vw = video.videoWidth, vh = video.videoHeight; if (vw) { ovc.width = vw; ovc.height = vh; const k = 320 / Math.max(vw, vh), sm = document.createElement('canvas'); sm.width = Math.round(vw * k); sm.height = Math.round(vh * k); sm.getContext('2d').drawImage(video, 0, 0, sm.width, sm.height); const q = detectQuad(sm), x = ovc.getContext('2d'); x.clearRect(0, 0, vw, vh);
        if (q) { const pts = q.map(p => [p[0] / k, p[1] / k]); x.strokeStyle = steady >= 3 ? '#22c55e' : '#22d3ee'; x.lineWidth = Math.max(3, vw / 180); x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.stroke();
          if (last) { const d = pts.reduce((a, p, i) => a + Math.hypot(p[0] - last[i][0], p[1] - last[i][1]), 0) / 4; steady = d < Math.max(vw, vh) * .012 ? steady + 1 : 0; } last = pts;
          if (shot && !armed) { const mv = pts.reduce((a, p, i) => a + Math.hypot(p[0] - shot[i][0], p[1] - shot[i][1]), 0) / 4; if (mv > Math.max(vw, vh) * .08) armed = true; }   // wait for a NEW page before shooting again
          miss = 0; if (autoCb.checked && armed && steady >= 6 && Date.now() > cooldown) { cooldown = Date.now() + 1500; steady = 0; armed = false; shot = pts; capture(); } } else { last = null; steady = 0; if (++miss > 4) armed = true; } } } catch { /* keep looping */ }
      loop = setTimeout(tickCam, 250);
    }
    cam.append(h('div', { style: 'position:relative;max-width:560px' }, video, ovc), bar(h('button', { type: 'button', class: 'btn primary', onclick: capture }, '📸 Capture page'), h('label', { class: 'check' }, autoCb, 'Auto-capture when the page is steady'), pill('Done', () => { stopCam(); refresh(); })));
    const camBtn = h('button', { type: 'button', class: 'btn', onclick: async () => { try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 } } }); video.srcObject = stream; await video.play(); cam.hidden = false; steady = 0; last = null; tickCam(); } catch { toast('Camera not available or permission denied.'); } } }, '📷 Use camera');
    const modeSel = h('select', { style: 'width:auto', title: 'Scan mode', onchange: e => { S.mode = e.target.value; } }, ...Object.entries(SCAN_MODES).map(([k, v]) => h('option', { value: k }, v[0])));
    const thumb = (pg, big) => { const c = document.createElement('canvas'), k = (big ? 160 : 90) / Math.max(pg.src.width, pg.src.height); c.width = Math.round(pg.src.width * k); c.height = Math.round(pg.src.height * k); c.getContext('2d').drawImage(pg.src, 0, 0, c.width, c.height); return c; };
    const drawStrip = () => strip.replaceChildren(...S.pages.map((pg, i) => { const t = thumb(pg), box = h('div', { style: `flex:none;text-align:center;border:2px solid ${i === S.i ? 'var(--accent)' : 'var(--line)'};border-radius:10px;padding:4px;background:var(--surface)` }, h('div', { style: 'cursor:pointer', onclick: () => { S.i = i; refresh(); } }, t), h('div', { class: 'pgb' }, h('button', { type: 'button', class: 'mini', title: 'Move left', onclick: () => mv(i, -1) }, '◀'), h('span', { class: 'sub', style: 'align-self:center' }, i + 1), h('button', { type: 'button', class: 'mini', title: 'Move right', onclick: () => mv(i, 1) }, '▶'), h('button', { type: 'button', class: 'mini', title: 'Delete page', onclick: () => { S.pages.splice(i, 1); S.i = Math.max(0, Math.min(S.i, S.pages.length - 1)); refresh(); } }, '🗑'))); t.style.cssText = 'max-height:100px;display:block;margin:auto;background:#fff'; return box; }));
    const mv = (i, d) => { const j = i + d; if (j < 0 || j >= S.pages.length) return; [S.pages[i], S.pages[j]] = [S.pages[j], S.pages[i]]; if (S.i === i) S.i = j; else if (S.i === j) S.i = i; refresh(); };
    ['crop', 'filter'].forEach(t => tabsEl.append(h('button', { type: 'button', 'data-t': t, 'aria-pressed': String(t === 'crop'), onclick: () => { S.tab = t; refresh(); } }, t === 'crop' ? '✂ Crop & rotate' : '🎨 Filters & adjust')));
    /* crop view */
    const view = h('canvas', { style: 'max-width:100%;touch-action:none;border:1px solid var(--line);border-radius:8px;background:#222;cursor:crosshair' }); let k = 1, drag = -1;
    const drawCrop = () => { const pg = S.pages[S.i]; k = Math.min(1, 720 / pg.src.width); view.width = Math.round(pg.src.width * k); view.height = Math.round(pg.src.height * k); const x = view.getContext('2d'); x.drawImage(pg.src, 0, 0, view.width, view.height); const c = pg.corners.map(p => [p[0] * k, p[1] * k]);
      x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.rect(0, 0, view.width, view.height); x.moveTo(c[0][0], c[0][1]); c.slice(1).forEach(p => x.lineTo(p[0], p[1])); x.closePath(); x.fill('evenodd'); x.strokeStyle = '#22d3ee'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(c[0][0], c[0][1]); c.slice(1).forEach(p => x.lineTo(p[0], p[1])); x.closePath(); x.stroke();
      c.forEach(p => { x.fillStyle = '#22d3ee'; x.beginPath(); x.arc(p[0], p[1], 11, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); }); };
    const pt = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) * view.width / r.width / k, (e.clientY - r.top) * view.height / r.height / k]; };
    view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); const [x, y] = pt(e), c = S.pages[S.i].corners; let best = 1e9; c.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < best) { best = d; drag = i; } }); c[drag] = [x, y]; drawCrop(); });
    view.addEventListener('pointermove', e => { if (drag < 0) return; const [x, y] = pt(e), pg = S.pages[S.i]; pg.corners[drag] = [Math.max(0, Math.min(pg.src.width, x)), Math.max(0, Math.min(pg.src.height, y))]; drawCrop(); });
    const endDrag = () => { drag = -1; }; view.addEventListener('pointerup', endDrag); view.addEventListener('pointercancel', endDrag);
    const rotate = dir => { const pg = S.pages[S.i], c = document.createElement('canvas'); c.width = pg.src.height; c.height = pg.src.width; const x = c.getContext('2d'); if (dir > 0) { x.translate(c.width, 0); x.rotate(Math.PI / 2); } else { x.translate(0, c.height); x.rotate(-Math.PI / 2); } x.drawImage(pg.src, 0, 0); pg.src = c; const q = detectQuad(c); pg.corners = q || [[c.width * .05, c.height * .05], [c.width * .95, c.height * .05], [c.width * .95, c.height * .95], [c.width * .05, c.height * .95]]; refresh(); };
    const auto = () => { const pg = S.pages[S.i], q = detectQuad(pg.src); if (q) { pg.corners = q; toast('Edges detected'); } else toast('Could not find the page edges — drag the corners manually'); drawCrop(); };
    const full = () => { const pg = S.pages[S.i]; pg.corners = [[0, 0], [pg.src.width, 0], [pg.src.width, pg.src.height], [0, pg.src.height]]; drawCrop(); };
    const shapeSel = h('select', { style: 'width:auto', onchange: e => { S.pages[S.i].shape = e.target.value; } }, ...SCAN_SHAPES.map(s => h('option', { value: s[0] }, s[1])));
    /* filter view */
    const prev = h('canvas', { style: 'max-width:100%;border:1px solid var(--line);border-radius:8px;background:#fff' }), chips = h('div', { style: 'display:flex;gap:8px;overflow-x:auto;padding:4px 0' }); let rt = 0;
    const brIn = h('input', { type: 'range', min: -50, max: 50, value: 0, oninput: e => { S.pages[S.i].br = +e.target.value; schedule(); } }), coIn = h('input', { type: 'range', min: -50, max: 60, value: 0, oninput: e => { S.pages[S.i].co = +e.target.value; schedule(); } }), thIn = h('input', { type: 'range', min: 90, max: 230, value: 168, oninput: e => { S.pages[S.i].thr = +e.target.value; schedule(); } });
    const schedule = () => { clearTimeout(rt); rt = setTimeout(drawFilter, 120); };
    /* eraser ("clean") brush + text extraction */
    let eraseOn = false, painting = false, eraseR = .025, stroke = 0; const eraseBtn = pill('🧽 Erase marks', () => { eraseOn = !eraseOn; eraseBtn.classList.toggle('on', eraseOn); prev.style.cursor = eraseOn ? 'crosshair' : 'default'; });
    const erSize = h('input', { type: 'range', min: 8, max: 70, value: 25, style: 'width:120px', title: 'Brush size', oninput: e => { eraseR = e.target.value / 1000; } });
    const addErase = e => { const r = prev.getBoundingClientRect(), pg = S.pages[S.i]; (pg.erase ??= []).push({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, r: eraseR, s: stroke }); schedule(); };
    prev.addEventListener('pointerdown', e => { if (!eraseOn) return; painting = true; stroke++; prev.setPointerCapture(e.pointerId); addErase(e); }); prev.addEventListener('pointermove', e => { if (painting) addErase(e); }); prev.addEventListener('pointerup', () => { painting = false; }); prev.addEventListener('pointercancel', () => { painting = false; });
    prev.style.touchAction = 'none';
    const ocrOut = h('textarea', { readonly: true, style: 'min-height:120px', placeholder: 'Recognised text appears here' }), ocrWrap = h('div', { hidden: true }, ocrOut, bar(copyBtn(() => ocrOut.value)));
    const ocrPage = async () => { const pg = S.pages[S.i]; toast('Reading text… the first run downloads language data'); try { const T = await lib('tesseract'), w = await T.createWorker(S.x.lang); const { data } = await w.recognize(renderScanPage(pg, 1800)); await w.terminate(); ocrOut.value = data.text.trim() || '(no text found)'; ocrWrap.hidden = false; } catch (e) { toast('OCR failed: ' + e.message); } };
    function drawFilter() {
      const pg = S.pages[S.i], c = renderScanPage(pg, 900); prev.width = c.width; prev.height = c.height; prev.getContext('2d').drawImage(c, 0, 0);
      const base = warpQuad(pg.src, pg.corners, 150, SCAN_SHAPES.find(s => s[0] === pg.shape)?.[2] || 0);
      chips.replaceChildren(...SCAN_FILTERS.map(([id, label]) => { const t = document.createElement('canvas'); t.width = base.width; t.height = base.height; t.getContext('2d').drawImage(base, 0, 0); scanFilter(t, id, { thr: pg.thr }); t.style.cssText = 'height:96px;display:block;margin:auto;background:#fff'; return h('div', { style: `flex:none;text-align:center;cursor:pointer;border:2px solid ${pg.filter === id ? 'var(--accent)' : 'var(--line)'};border-radius:10px;padding:4px;background:var(--surface)`, onclick: () => { pg.filter = id; drawFilter(); } }, t, h('div', { class: 'sub' }, label)); }));
    }
    const sync = () => { const pg = S.pages[S.i]; brIn.value = pg.br; coIn.value = pg.co; thIn.value = pg.thr; shapeSel.value = pg.shape; };
    function refresh() {
      drawStrip(); [...tabsEl.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === S.tab)));
      if (!S.pages.length) { stage.replaceChildren(h('p', { class: 'help' }, 'Add photos or use the camera to begin. Each page gets automatic edge detection, then you can refine it.')); return; } sync();
      if (S.tab === 'crop') { stage.replaceChildren(h('p', { class: 'help' }, S.pages[S.i].auto ? '✔ Page edges detected automatically — drag any cyan corner to fine-tune.' : 'Drag the four cyan corners onto the page edges.'), bar(pill('✨ Auto-detect edges', auto), pill('⛶ Full image', full), pill('⟲ Rotate left', () => rotate(-1)), pill('⟳ Rotate right', () => rotate(1)), shapeSel), view); drawCrop(); }
      else { stage.replaceChildren(prev, h('p', { class: 'help' }, 'Choose a filter:'), chips, h('div', { class: 'row2' }, ctl('Brightness', brIn), ctl('Contrast', coIn), ctl('B&W / Receipt threshold', thIn)), bar(pill('Apply this look to every page', () => { const p = S.pages[S.i]; S.pages.forEach(o => { o.filter = p.filter; o.br = p.br; o.co = p.co; o.thr = p.thr; }); toast('Applied to all pages'); }), eraseBtn, h('span', { class: 'sub' }, 'Brush'), erSize, pill('Undo erase', () => { const e = S.pages[S.i].erase; if (e?.length) { const id = e[e.length - 1].s; while (e.length && e[e.length - 1].s === id) e.pop(); } drawFilter(); }), pill('Clear erase', () => { S.pages[S.i].erase = []; drawFilter(); }), pill('Extract text (OCR)', ocrPage)), ocrWrap); drawFilter(); }
    }
    const opt = (label, el) => ctl(label, el);
    const exp = h('div', { class: 'row2' }, opt('Export', h('select', { onchange: e => { S.x.fmt = e.target.value; } }, ...[['pdf', 'PDF'], ['jpg', 'JPG images'], ['both', 'PDF + JPG images']].map(([v, l]) => h('option', { value: v }, l)))),
      opt('Page size', h('select', { onchange: e => { S.x.size = e.target.value; } }, ...[['a4', 'A4'], ['letter', 'US Letter'], ['auto', 'Match the scan']].map(([v, l]) => h('option', { value: v }, l)))),
      opt('Margin (mm)', h('input', { type: 'number', value: 0, min: 0, max: 30, oninput: e => { S.x.margin = +e.target.value || 0; } })), opt('Quality', h('select', { onchange: e => { S.x.q = +e.target.value; } }, ...[[.7, 'Small file'], [.85, 'Balanced'], [.95, 'Best']].map(([v, l]) => h('option', { value: v, selected: v === .85 }, l)))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: e => { S.x.cardPair = e.target.checked; } }), 'ID / card pages: front and back on one sheet'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { S.x.ocr = e.target.checked; } }), 'Make text searchable (OCR)'), opt('OCR language', h('select', { onchange: e => { S.x.lang = e.target.value; } }, ...[['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['ita', 'Italian'], ['por', 'Portuguese']].map(([v, l]) => h('option', { value: v }, l)))));
    root.replaceChildren(h('div', { class: 'qr-form' }, bar(h('span', { class: 'sub' }, 'Mode'), modeSel, camBtn, h('button', { type: 'button', class: 'btn', onclick: () => file.click() }, '🖼 Add photos'), file), cam, strip, tabsEl, stage, h('details', { open: true }, h('summary', { style: 'cursor:pointer;font-weight:600;margin:6px 0 10px' }, '📦 Export options'), exp))); refresh();
  },
  async run({ state: S, progress, ...ctx }) {
    if (!S.pages.length) throw new Error('Add at least one photo or capture a page first.');
    await lib('pdflib'); const x = S.x, out = [], pdf = await PDFLib.PDFDocument.create(), m = x.margin * MM;
    const imgs = [];
    for (let n = 0; n < S.pages.length; n++) {
      const cv = renderScanPage(S.pages[n], 2600), jb = await canvasBlob(cv, 'image/jpeg', x.q); imgs.push({ cv, jb });
      if (x.fmt !== 'pdf') out.push({ name: `scan-${String(n + 1).padStart(2, '0')}.jpg`, blob: jb });
      progress((n + 1) / S.pages.length * (x.ocr ? .4 : .8), `Processing page ${n + 1} of ${S.pages.length}`);
    }
    if (x.fmt !== 'jpg') {
      for (let n = 0; n < imgs.length; n++) {
        const { cv, jb } = imgs[n], im = await pdf.embedJpg(await blobBytes(jb)), isCard = S.pages[n].shape === 'card';
        if (x.cardPair && isCard && imgs[n + 1] && S.pages[n + 1].shape === 'card') {   // ID / card: front + back stacked on one sheet
          const [W, H] = PAGE_SIZES[x.size === 'letter' ? 'letter' : 'a4'], pg = pdf.addPage([W, H]), im2 = await pdf.embedJpg(await blobBytes(imgs[n + 1].jb)), cw = 255, f = (c, i, y) => pg.drawImage(i, { x: (W - cw) / 2, y, width: cw, height: cw * c.height / c.width });
          f(cv, im, H * .56); f(imgs[n + 1].cv, im2, H * .56 - cw * imgs[n + 1].cv.height / imgs[n + 1].cv.width - 36); n++; continue;
        }
        let [W, H] = x.size === 'auto' ? [595.28, 595.28 * cv.height / cv.width] : PAGE_SIZES[x.size]; if (x.size !== 'auto' && cv.width > cv.height) [W, H] = [H, W]; const s = Math.min((W - 2 * m) / cv.width, (H - 2 * m) / cv.height), w = cv.width * s, hh = cv.height * s; pdf.addPage([W, H]).drawImage(im, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh });
      }
    }
    if (x.fmt !== 'jpg') {
      let blob = pdfBlob(await pdf.save());
      if (x.ocr) { const r = await TOOLS.find(t => t.id === 'ocr').run({ files: [new Item(new File([blob], 'scan.pdf', { type: 'application/pdf' }))], opts: { lang: x.lang, out: 'pdf', pages: 'all' }, progress: (f, msg) => progress(.5 + (f || 0) * .5, msg || 'Recognising text…'), setNote() {} }); blob = r[0].blob; }
      out.unshift({ name: 'scan.pdf', blob });
    }
    ctx.setNote(`${S.pages.length} page${S.pages.length > 1 ? 's' : ''} processed${x.ocr ? ' with searchable text' : ''}.`); return out;
  },
}));

/* ===================================================================== */
/* Certificate digital signatures                                         */
/* ===================================================================== */
const binStr = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
const SIG_BYTES = 8192, pdfDate = d => 'D:' + d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0') + String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0') + String(d.getUTCSeconds()).padStart(2, '0') + 'Z';
TOOLS.push(
{
  id: 'digital-sign', name: 'Digital Signature (Certificate)', cat: 'security', icon: '🔏', accept: '.pdf,application/pdf', badge: 'Pro',
  desc: 'Apply a cryptographic PDF signature (PKCS#7) that proves the file has not changed since signing. Use your own .p12/.pfx certificate, or create a free self-signed one.',
  fields: [
    { key: 'mode', label: 'Certificate', type: 'select', default: 'self', options: [['self', 'Create a self-signed certificate for me'], ['p12', 'Use my certificate file (.p12 / .pfx)']] },
    { key: 'name', label: 'Signer name', type: 'text', default: '', showIf: o => o.mode === 'self' }, { key: 'email', label: 'E-mail (optional)', type: 'text', default: '', showIf: o => o.mode === 'self' }, { key: 'org', label: 'Organisation (optional)', type: 'text', default: '', showIf: o => o.mode === 'self' },
    { key: 'p12', label: 'Certificate file', type: 'file', accept: '.p12,.pfx', showIf: o => o.mode === 'p12' }, { key: 'pass', label: 'Certificate password', type: 'password', default: '', showIf: o => o.mode === 'p12', help: 'Used only in your browser to unlock the key.' },
    { key: 'keep', label: 'Also download my new certificate (.p12) so I can sign again later', type: 'checkbox', default: true, showIf: o => o.mode === 'self', wide: true }, { key: 'kpass', label: 'Password to protect that certificate file', type: 'password', default: '', showIf: o => o.mode === 'self' && o.keep },
    { key: 'reason', label: 'Reason (optional)', type: 'text', default: 'I approve this document' }, { key: 'loc', label: 'Location (optional)', type: 'text', default: '' },
    { key: 'visible', label: 'Show a visible signature box on the page', type: 'checkbox', default: true, wide: true }, PAGES_FIELD('last', 'Page for the box'),
    { key: 'pos', label: 'Box position', type: 'select', default: 'bottom-right', options: [['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left'], ['top-right', 'Top right'], ['top-left', 'Top left']], showIf: o => o.visible },
  ],
  async run({ files, opts, progress, ...ctx }) {
    const forge = await lib('forge'); await lib('pdflib'); let key, cert, extra = [];
    if (opts.mode === 'p12') {
      if (!opts.p12) throw new Error('Choose your .p12 / .pfx certificate file.');
      try { const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.createBuffer(binStr(new Uint8Array(await opts.p12.arrayBuffer())))), opts.pass || ''); const kb = [...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []), ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])], cb = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []; key = kb[0].key; cert = (cb.find(b => b.cert.publicKey.n.toString(16) === key.n.toString(16)) || cb[0]).cert; }
      catch { throw new Error('Could not open the certificate — wrong password or unsupported file.'); }
    } else {
      if (!opts.name.trim()) throw new Error('Enter the signer name for the certificate.');
      progress(.1, 'Generating a 2048-bit key (a few seconds)…'); await sleep(60);
      const keys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 }); key = keys.privateKey; cert = forge.pki.createCertificate(); cert.publicKey = keys.publicKey; cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(8));
      cert.validity.notBefore = new Date(Date.now() - 864e5); cert.validity.notAfter = new Date(Date.now() + 5 * 365 * 864e5); const attrs = [{ name: 'commonName', value: opts.name.trim() }, ...(opts.email ? [{ name: 'emailAddress', value: opts.email }] : []), ...(opts.org ? [{ name: 'organizationName', value: opts.org }] : [])];
      cert.setSubject(attrs); cert.setIssuer(attrs); cert.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true, nonRepudiation: true }]); cert.sign(key, forge.md.sha256.create());
      if (opts.keep) { if (!opts.kpass) throw new Error('Choose a password to protect your certificate file (or untick the download option).'); const der = forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(key, [cert], opts.kpass, { algorithm: '3des' })).getBytes(); extra.push({ name: 'my-signing-certificate.p12', blob: new Blob([Uint8Array.from(der, c => c.charCodeAt(0))], { type: 'application/x-pkcs12' }) }); }
    }
    const cn = cert.subject.getField('CN')?.value || 'Signer'; progress(.4, 'Preparing signature field…');
    const doc = await loadDoc(files[0]), P = PDFLib, c = doc.context, now = new Date(), pageIdx = parseRange(opts.pages, doc.getPageCount()).pop(), page = doc.getPage(pageIdx), { width: W, height: H } = page.getSize();
    let rect = [0, 0, 0, 0];
    if (opts.visible) {
      const bw = 210, bh = 62, m = 30, [v, hz] = opts.pos.split('-'), x0 = hz === 'left' ? m : W - m - bw, y0 = v === 'top' ? H - m - bh : m; rect = [x0, y0, x0 + bw, y0 + bh]; const f = await doc.embedFont(P.StandardFonts.Helvetica), fb = await doc.embedFont(P.StandardFonts.HelveticaBold);
      page.drawRectangle({ x: x0, y: y0, width: bw, height: bh, color: P.rgb(.96, .98, 1), borderColor: P.rgb(.2, .35, .7), borderWidth: 1 }); page.drawText('Digitally signed by', { x: x0 + 8, y: y0 + bh - 15, size: 7.5, font: f, color: P.rgb(.35, .35, .4) });
      page.drawText(safeText(fb, cn).slice(0, 34), { x: x0 + 8, y: y0 + bh - 29, size: 11, font: fb, color: P.rgb(.1, .15, .4) }); page.drawText('Date: ' + now.toISOString().replace('T', ' ').slice(0, 19) + ' UTC', { x: x0 + 8, y: y0 + bh - 42, size: 7.5, font: f, color: P.rgb(.3, .3, .35) }); if (opts.reason) page.drawText(safeText(f, 'Reason: ' + opts.reason).slice(0, 52), { x: x0 + 8, y: y0 + bh - 54, size: 7, font: f, color: P.rgb(.3, .3, .35) });
    }
    const PH = '9999999999', sig = c.obj({ Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached', ByteRange: [0, +PH, +PH, +PH], Contents: P.PDFHexString.of('0'.repeat(SIG_BYTES * 2)), M: P.PDFString.of(pdfDate(now)), Name: P.PDFString.of(cn), ...(opts.reason ? { Reason: P.PDFString.of(opts.reason) } : {}), ...(opts.loc ? { Location: P.PDFString.of(opts.loc) } : {}) });
    const sigRef = c.register(sig), widget = c.register(c.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: rect, V: sigRef, T: P.PDFString.of('Signature' + Date.now() % 100000), F: 132, P: page.ref }));
    page.node.addAnnot(widget); let acro = doc.catalog.lookupMaybe(P.PDFName.of('AcroForm'), P.PDFDict); if (!acro) { acro = c.obj({ Fields: [] }); doc.catalog.set(P.PDFName.of('AcroForm'), c.register(acro)); }
    let fields = acro.lookupMaybe(P.PDFName.of('Fields'), P.PDFArray); if (!fields) { fields = c.obj([]); acro.set(P.PDFName.of('Fields'), fields); } fields.push(widget); acro.set(P.PDFName.of('SigFlags'), P.PDFNumber.of(3));
    const bytes = await doc.save({ useObjectStreams: false }), text = binStr(bytes), mm = new RegExp(`/ByteRange\\s*\\[\\s*0\\s+${PH}\\s+${PH}\\s+${PH}\\s*\\]`).exec(text); if (!mm) throw new Error('Internal error: could not place the signature.');
    const bi = mm.index, cs = text.indexOf('<' + '0'.repeat(SIG_BYTES * 2) + '>', bi); if (cs < 0) throw new Error('Internal error: signature placeholder missing.'); const ce = cs + SIG_BYTES * 2 + 2, br = `0 ${cs} ${ce} ${bytes.length - ce}`;
    if (br.length + 14 > mm[0].length) throw new Error('File too large to sign in the browser.');
    const rep = '/ByteRange [' + br.padEnd(mm[0].length - 13, ' ') + ']'; for (let i = 0; i < rep.length; i++) bytes[bi + i] = rep.charCodeAt(i);
    progress(.7, 'Signing…'); const signed = new Uint8Array(cs + (bytes.length - ce)); signed.set(bytes.subarray(0, cs)); signed.set(bytes.subarray(ce), cs);
    const p7 = forge.pkcs7.createSignedData(); p7.content = forge.util.createBuffer(binStr(signed)); p7.addCertificate(cert);
    p7.addSigner({ key, certificate: cert, digestAlgorithm: forge.pki.oids.sha256, authenticatedAttributes: [{ type: forge.pki.oids.contentType, value: forge.pki.oids.data }, { type: forge.pki.oids.messageDigest }, { type: forge.pki.oids.signingTime, value: now }] }); p7.sign({ detached: true });
    const hex = forge.util.bytesToHex(forge.asn1.toDer(p7.toAsn1()).getBytes()); if (hex.length > SIG_BYTES * 2) throw new Error('The certificate chain is too large for the signature space.');
    const padded = hex.padEnd(SIG_BYTES * 2, '0'); for (let i = 0; i < padded.length; i++) bytes[cs + 1 + i] = padded.charCodeAt(i);
    ctx.setNote(`Signed as “${cn}”. ${opts.mode === 'self' ? 'This is a self-signed certificate: the signature proves the file is unchanged since signing, but PDF readers will show the signer as “not verified” because they do not know this certificate. Use a certificate from a trusted authority for legally recognised signatures.' : ''}`.trim());
    return [{ name: baseName(files[0].name) + '-signed.pdf', blob: pdfBlob(bytes) }, ...extra];
  },
},
{
  id: 'verify-signatures', name: 'Verify PDF Signatures', cat: 'security', icon: '✅', accept: '.pdf,application/pdf', badge: 'Pro',
  desc: 'Check the cryptographic signatures inside a PDF: is the document unchanged since signing, who signed it, and when?', fields: [],
  async run({ files, ...ctx }) {
    const forge = await lib('forge'), bytes = await files[0].bytes(), text = binStr(bytes), rows = []; const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g; let m;
    const OID = { md: '1.2.840.113549.1.9.4', time: '1.2.840.113549.1.9.5' }, HASH = { '2.16.840.1.101.3.4.2.1': 'sha256', '1.3.14.3.2.26': 'sha1', '2.16.840.1.101.3.4.2.2': 'sha384', '2.16.840.1.101.3.4.2.3': 'sha512' };
    while ((m = re.exec(text))) {
      const br = m.slice(1, 5).map(Number); let cm = /\/Contents\s*<([0-9A-Fa-f]*)>/g; cm.lastIndex = m.index; let c1 = cm.exec(text); if (!c1 || c1.index - m.index > 40000) { cm.lastIndex = Math.max(0, m.index - 40000); c1 = cm.exec(text); } if (!c1) continue;
      const r = { ok: false, lines: [] }; try {
        const der = forge.util.hexToBytes(c1[1]), asn = forge.asn1.fromDer(forge.util.createBuffer(der), { parseAllBytes: false }), sd = asn.value[1].value[0];
        const certNode = sd.value.find(n => n.tagClass === 128 && n.type === 0), si = sd.value[sd.value.length - 1].value[0], cert = forge.pki.certificateFromAsn1(certNode.value[0]), auth = si.value.find(n => n.tagClass === 128 && n.type === 0), sigNode = si.value.find(n => n.tagClass === 0 && n.type === forge.asn1.Type.OCTETSTRING);
        const hashName = HASH[forge.asn1.derToOid(si.value[2].value[0].value)] || 'sha256', signed = new Uint8Array(br[1] + br[3]); signed.set(bytes.subarray(br[0], br[0] + br[1])); signed.set(bytes.subarray(br[2], br[2] + br[3]), br[1]);
        const md = forge.md[hashName].create(); md.update(binStr(signed)); const digest = md.digest().getBytes(); let wantDigest = null, when = null;
        auth.value.forEach(a => { const oid = forge.asn1.derToOid(a.value[0].value); if (oid === OID.md) wantDigest = a.value[1].value[0].value; if (oid === OID.time) { const t = a.value[1].value[0]; when = t.type === forge.asn1.Type.UTCTIME ? forge.asn1.utcTimeToDate(t.value) : forge.asn1.generalizedTimeToDate(t.value); } });
        const set = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, auth.value), md2 = forge.md[hashName].create(); md2.update(forge.asn1.toDer(set).getBytes());
        const docOK = wantDigest === digest, sigOK = cert.publicKey.verify(md2.digest().getBytes(), sigNode.value), whole = br[2] + br[3] === bytes.length, self = cert.issuer.hash === cert.subject.hash, now = new Date(), valid = now >= cert.validity.notBefore && now <= cert.validity.notAfter;
        r.ok = docOK && sigOK; r.lines = [`Signer: ${cert.subject.getField('CN')?.value || '(unknown)'}${cert.subject.getField('O') ? ' — ' + cert.subject.getField('O').value : ''}`, when ? `Signed: ${when.toLocaleString()}` : null, `Document unchanged since signing: ${docOK ? 'YES' : 'NO — content was modified'}`, `Signature mathematically valid: ${sigOK ? 'YES' : 'NO'}`, `Covers the whole file: ${whole ? 'yes' : 'NO — content was appended after signing'}`, `Certificate: ${self ? 'self-signed (identity not independently verified)' : 'issued by ' + (cert.issuer.getField('CN')?.value || 'a CA') + ' (chain not checked against a trust store)'}`, `Certificate validity: ${cert.validity.notBefore.toLocaleDateString()} – ${cert.validity.notAfter.toLocaleDateString()}${valid ? '' : ' (EXPIRED / not yet valid)'}`].filter(Boolean);
      } catch (e) { r.lines = ['Could not parse this signature (' + (e.message || 'unsupported format') + ').']; }
      rows.push(r);
    }
    if (!rows.length) { ctx.setNote('No digital signatures found in this PDF.'); return []; }
    const report = rows.map((r, i) => `Signature ${i + 1}: ${r.ok ? '✔ VALID' : '✖ PROBLEM'}\n  ` + r.lines.join('\n  ')).join('\n\n'); ctx.setNote(report);
    return [{ name: baseName(files[0].name) + '-signature-report.txt', blob: new Blob([report], { type: 'text/plain' }) }];
  },
},
/* ===================================================================== */
/* Handwriting OCR                                                        */
/* ===================================================================== */
{
  id: 'handwriting-ocr', name: 'Handwriting to Text (AI)', cat: 'ai', icon: '✍️', accept: 'image/*,.pdf,application/pdf', badge: 'AI', hint: 'A photo or scan of handwritten notes',
  desc: 'Read neat handwriting from photos or scans with the open TrOCR model, line by line. Works best on dark ink on plain paper, in English.',
  fields: [{ key: 'model', label: 'Model', type: 'select', default: 'small', options: [['small', 'Small — fast (~65 MB)'], ['base', 'Base — more accurate (~340 MB)']] }, { key: 'pages', label: 'PDF pages', type: 'text', default: 'all' }],
  async run({ files, opts, progress, ...ctx }) {
    const f = files[0], pipe = await aiPipe('image-to-text', opts.model === 'base' ? 'Xenova/trocr-base-handwritten' : 'Xenova/trocr-small-handwritten', { dtype: 'q8' }, progress), canvases = [];
    if (f.isPdf) { const doc = await openPdfjs(f); for (const i of parseRange(opts.pages, doc.numPages)) canvases.push(await renderPage(doc, i + 1, 2)); } else { const bm = await loadImageAny(f.file), k = Math.min(1, 2200 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); canvases.push(c); }
    let text = '', total = 0;
    for (let pi = 0; pi < canvases.length; pi++) {
      const lines = segmentLines(canvases[pi]); total += lines.length; if (canvases.length > 1) text += `\n--- Page ${pi + 1} ---\n`;
      for (let li = 0; li < lines.length; li++) { const url = lines[li].toDataURL('image/png'), r = await pipe(url); text += (r[0].generated_text || '').trim() + '\n'; progress((pi + (li + 1) / lines.length) / canvases.length, `Reading line ${li + 1} of ${lines.length}`); }
    }
    if (!total) { ctx.setNote('No handwriting lines were detected. Try a clearer, higher-contrast photo.'); return []; }
    ctx.setNote(text.trim().slice(0, 1500) + '\n\n(AI handwriting recognition can make mistakes — please proof-read.)');
    return [{ name: baseName(f.name) + '-handwriting.txt', blob: new Blob([text.trim() + '\n'], { type: 'text/plain' }) }];
  },
}
);
/* split a page image into handwriting lines using horizontal ink projection */
function segmentLines(c) {
  const w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true }), d = x.getImageData(0, 0, w, h).data, bg = bgMap(c), ink = new Float32Array(h); let tot = 0;
  for (let y = 0; y < h; y++) { let n = 0; for (let xx = 0; xx < w; xx += 2) { const i = (y * w + xx) * 4, L = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; if (L < bg[y * w + xx] * .62) n++; } ink[y] = n; tot += n; }
  if (!tot) return []; const thr = Math.max(2, (tot / h) * .35), segs = []; let start = -1, gap = 0; const minGap = Math.max(6, h * .006);
  for (let y = 0; y < h; y++) { if (ink[y] > thr) { if (start < 0) start = y; gap = 0; } else if (start >= 0 && ++gap > minGap) { segs.push([start, y - gap]); start = -1; gap = 0; } } if (start >= 0) segs.push([start, h - 1]);
  return segs.filter(s => s[1] - s[0] > h * .008).map(([a, b]) => { const pad = Math.round((b - a) * .25 + 6), y0 = Math.max(0, a - pad), y1 = Math.min(h, b + pad), o = document.createElement('canvas'); o.width = w; o.height = y1 - y0; const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, o.width, o.height); ox.drawImage(c, 0, y0, w, y1 - y0, 0, 0, w, y1 - y0); return trimWhiteX(cleanLine(o)); });
}
/* grey-scale, even out lighting and wipe faint ruled lines / tinted paper so only the ink remains */
function cleanLine(c) {
  scanFilter(c, 'gray', {}); const x = c.getContext('2d', { willReadFrequently: true }), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const v = p[i] > 175 ? 255 : p[i]; p[i] = p[i + 1] = p[i + 2] = v; } x.putImageData(d, 0, 0); return c;
}
function trimWhiteX(c) { const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, x1 = 0; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i] < 150) { if (x < x0) x0 = x; if (x > x1) x1 = x; } } if (x1 <= x0) return c; const pad = 12, a = Math.max(0, x0 - pad), b = Math.min(w, x1 + pad), o = document.createElement('canvas'); o.width = b - a; o.height = h; o.getContext('2d').drawImage(c, a, 0, b - a, h, 0, 0, b - a, h); return o; }
