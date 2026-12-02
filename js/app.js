/* Open Source PDF — UI shell: routing, home grid, tool pages, results */
'use strict';

/* ---------- theme & repo link ---------- */
(function initTheme() {
  const saved = localStorage.getItem('osp-theme');
  const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const paint = () => { $('#theme').innerHTML = svgIcon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 18); };
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; paint();
  $('#theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; localStorage.setItem('osp-theme', next); paint();
  });
  // auto-link to the GitHub repo when hosted on GitHub Pages (user.github.io/repo)
  const m = location.hostname.match(/^([^.]+)\.github\.io$/), repo = location.pathname.split('/')[1];
  const u = m ? `https://github.com/${m[1]}${repo ? '/' + repo : ''}` : 'https://github.com/TechArcanist/open-source-pdf';   // forks on *.github.io link to themselves
  $('#gh-link').href = u; $('#gh-link2').href = u;
})();

/* ---------- language ---------- */
(function initLang() {
  const sel = $('#lang'); LANGS.forEach(([c, n]) => sel.append(h('option', { value: c, selected: c === LANG }, n)));
  sel.addEventListener('change', () => { LANG = sel.value; localStorage.setItem('osp-lang', LANG); applyI18n(); renderTabs(); renderGrid(); renderExtras(); if (tool) $('#drop-title').textContent = tr(tool.multiple || isBatch(tool) ? 'Drop files here' : 'Drop a file here'); });
})();

/* ---------- home ---------- */
let activeCat = 'all';
const KEYWORDS = {
  merge: 'combine join concatenate', split: 'separate divide cut', compress: 'reduce shrink size smaller optimize', 'pdf-to-jpg': 'image picture photo convert jpeg',
  'pdf-to-png': 'image picture convert', 'images-to-pdf': 'jpg jpeg png photo picture convert', 'pdf-to-word': 'docx doc convert office', 'word-to-pdf': 'docx doc office',
  'pdf-to-excel': 'xlsx spreadsheet table convert', 'excel-to-pdf': 'xlsx xls csv spreadsheet', 'pdf-to-pptx': 'powerpoint slides ppt presentation', protect: 'password encrypt lock secure',
  unlock: 'password decrypt remove restriction', ocr: 'scan recognize text searchable', edit: 'annotate text highlight draw fill form', sign: 'signature esign', watermark: 'stamp',
  redact: 'blackout censor hide remove sensitive', organize: 'reorder rearrange sort pages', 'remove-pages': 'delete', 'extract-pages': 'select', 'page-numbers': 'numbering bates', metadata: 'properties info author title',
  nup: 'booklet handout sheet', 'digital-sign': 'certificate pkcs7 cryptographic pfx p12 legal esign adobe', 'verify-signatures': 'check validate signed tamper', 'handwriting-ocr': 'handwritten notes trocr cursive', 'add-bookmarks': 'toc outline chapters navigation headings', 'add-links': 'hyperlink url clickable', 'form-builder': 'fillable form fields checkbox dropdown create', 'extract-table': 'table excel csv area select', 'pdf-viewer': 'read open view search zoom dark', 'doc-scanner': 'camera photo paper perspective straighten cam scanner', 'epub-to-pdf': 'ebook book kindle', 'pdf-to-epub': 'ebook book kindle reader', 'invoice-extract': 'receipt total vendor data ocr parse', 'image-alt-text': 'caption describe accessibility seo', 'ai-assistant': 'chatgpt llm rewrite summarize grammar paraphrase writer qwen', 'ai-ask-pdf': 'chat question answer rag chatpdf semantic', 'ai-translate': 'language translation spanish french german hindi', 'ai-remove-bg': 'background removal cutout transparent rmbg photo', 'ai-transcribe': 'whisper audio video subtitles srt speech voice dictation meeting', 'redact-pii': 'anonymize personal data gdpr privacy names ner', 'image-edit': 'crop rotate flip brightness contrast photo editor', 'hash-generator': 'sha256 checksum md5 verify', 'lorem-ipsum': 'placeholder dummy text', 'word-counter': 'count characters reading time letters', 'case-converter': 'uppercase lowercase title camel snake', 'text-diff': 'compare difference changes', 'json-tools': 'format minify validate yaml csv', 'text-cleaner': 'duplicate lines sort trim extract emails', encoder: 'base64 url html hex decode', 'password-generator': 'random secure strong', 'read-aloud': 'tts speech speak voice listen', 'markdown-editor': 'md write preview', 'invoice-maker': 'bill receipt quote estimate', 'resume-maker': 'cv curriculum vitae job', 'spreadsheet-convert': 'csv xlsx excel ods json table', 'word-to-text': 'docx extract markdown html', 'qr-generator': 'qr code maker link url wifi vcard whatsapp create generate barcode', 'qr-scanner': 'read scan decode camera qr', barcode: 'ean upc code128 generate', 'signature-maker': 'sign draw type transparent png esign', 'image-compress': 'photo jpg png webp reduce size exif', 'image-resize': 'photo scale dimensions instagram social', 'image-convert': 'jpg png webp heic format', resize: 'a4 letter paper size', crop: 'trim margin', 'scan-to-pdf': 'camera mobile photo document scanner',
};
const CAT_ICONS = { all: 'grid', ai: 'sparkles', organize: 'layout', optimize: 'shrink', to: 'convert', from: 'download', edit: 'pen', analyze: 'search', security: 'lock', utility: 'qr', text: 'text' };
const POPULAR = ['merge', 'split', 'compress', 'pdf-to-word', 'pdf-to-jpg', 'images-to-pdf', 'sign', 'ocr', 'edit', 'doc-scanner', 'ai-assistant', 'qr-generator'];
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
const getFavs = () => lsGet('osp-fav'), toolById = id => TOOLS.find(t => t.id === id);
function toggleFav(id) { const f = getFavs(), i = f.indexOf(id); i >= 0 ? f.splice(i, 1) : f.push(id); lsSet('osp-fav', f); }
const toolMatches = (t, q) => !q || (t.name + ' ' + t.desc + ' ' + t.id + ' ' + (KEYWORDS[t.id] || '')).toLowerCase().includes(q);
function renderTabs() {
  const tabs = $('#tabs'); tabs.replaceChildren();
  CATS.forEach(([id, label]) => {
    const n = id === 'all' ? TOOLS.length : TOOLS.filter(t => t.cat === id).length;
    tabs.append(h('button', { class: 'tab', role: 'tab', 'aria-selected': String(activeCat === id), onclick: () => { activeCat = id; renderTabs(); renderGrid(); } }, h('span', { html: svgIcon(CAT_ICONS[id] || 'file', 18) }), tr(label), h('small', {}, n)));
  });
}
function cardEl(t) {
  const on = getFavs().includes(t.id);
  const fav = h('button', { class: 'fav' + (on ? ' on' : ''), type: 'button', title: tr('Favorites'), 'aria-label': tr('Favorites'), 'aria-pressed': String(on), html: svgIcon('star', 16), onclick: e => { e.preventDefault(); e.stopPropagation(); toggleFav(t.id); renderGrid(); } });
  return h('div', { class: 'card', style: `--cc:${CAT_COLOR[t.cat]}` }, h('a', { class: 'card-link', href: '#/' + t.id },
    h('div', { class: 'ico', html: toolIcon(t, 22) }), h('div', { class: 'card-body' }, h('h3', {}, t.name, t.badge && h('span', { class: 'badge' }, t.badge)), h('p', {}, t.desc))), fav);
}
function renderGrid() {
  const q = $('#q').value.trim().toLowerCase(), grid = $('#grid'), feat = $('#featured'); grid.replaceChildren(); feat.replaceChildren();
  const list = TOOLS.filter(t => (activeCat === 'all' || t.cat === activeCat) && toolMatches(t, q));
  if (activeCat === 'all' && !q) {
    const sec = (title, tools) => { if (tools.length) feat.append(h('div', { class: 'sec' }, h('div', { class: 'sec-head' }, h('h2', {}, tr(title))), h('div', { class: 'grid' }, ...tools.map(cardEl)))); };
    sec('Favorites', getFavs().map(toolById).filter(Boolean)); sec('Recently used', lsGet('osp-recent').map(toolById).filter(Boolean).slice(0, 6)); sec('Popular tools', POPULAR.map(toolById).filter(Boolean));
  }
  list.forEach(t => grid.append(cardEl(t)));
  $('#grid-title').textContent = q ? `${tr('Results for')} “${$('#q').value.trim()}”` : tr((CATS.find(c => c[0] === activeCat) || [0, 'All tools'])[1]);
  $('#grid-count').textContent = `${list.length} ${tr('tools')}`; $('#empty').hidden = list.length > 0;
}
function renderExtras() {
  $('#chips').replaceChildren(...['merge', 'compress', 'pdf-to-word', 'sign', 'doc-scanner', 'ocr', 'ai-assistant'].map(toolById).filter(Boolean).map(t => h('a', { class: 'chip', href: '#/' + t.id, html: toolIcon(t, 15) + '<span>' + esc(t.name) + '</span>' })));
  const T = [['shield', '100% private', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.'], ['check', 'No limits', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.'], ['clock', 'Fast & offline-friendly', 'No upload or download wait. Once loaded, most tools keep working without a connection.'], ['code', 'Open source', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.']];
  $('#trust').replaceChildren(...T.map(([ic, a, b]) => h('div', {}, h('div', { html: svgIcon(ic, 22) }), h('h3', {}, tr(a)), h('p', {}, tr(b)))));
}
$('#q').addEventListener('input', () => { if ($('#q').value && activeCat !== 'all') { activeCat = 'all'; renderTabs(); } renderGrid(); });
document.addEventListener('keydown', e => { if (e.key === '/' && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); openPalette(); } });

/* ---------- tool page ---------- */
let tool = null, ctx = null, chain = null;   // chain = files handed over from another tool's result
const SKIP_SAVE = ['password', 'textarea', 'file', 'signature'];
const loadSaved = id => { try { return JSON.parse(localStorage.getItem('osp-opts-' + id)) || null; } catch { return null; } };
function saveOpts() {
  const o = {}; (tool.fields || []).forEach(f => { const v = ctx.opts[f.key]; if (!SKIP_SAVE.includes(f.type) && ['string', 'number', 'boolean'].includes(typeof v)) o[f.key] = v; });
  try { Object.keys(o).length && localStorage.setItem('osp-opts-' + tool.id, JSON.stringify(o)); } catch { /* storage full or disabled */ }
}
const el = { drop: $('#drop'), input: $('#file-in'), files: $('#files'), extra: $('#extra'), opts: $('#opts'), actions: $('#actions'), run: $('#run'),
  progress: $('#progress'), error: $('#error'), notice: $('#notice'), results: $('#results') };

function matchesAccept(file, accept) {
  if (!accept) return true;
  return accept.split(',').some(a => { a = a.trim().toLowerCase(); return !a ? false : a.startsWith('.') ? file.name.toLowerCase().endsWith(a) : a.endsWith('/*') ? file.type.startsWith(a.slice(0, -1)) : file.type === a; });
}
function openTool(t) {
  tool = t;
  ctx = { files: [], opts: {}, state: {}, note: null,
    progress(f, msg) { if (f != null) $('.bar i', el.progress).style.width = Math.round(f * 100) + '%'; if (msg) $('span', el.progress).textContent = msg; },
    setOpt(k, v) { ctx.opts[k] = v; const inp = $(`[data-key="${k}"]`, el.opts); if (inp) { if (inp.type === 'checkbox') inp.checked = !!v; else inp.value = v; } },
    setNote(m) { ctx.note = m; } };
  document.title = `${t.name} — Open Source PDF`;
  $('#t-title').textContent = t.name; $('#t-desc').textContent = t.desc; $('#t-crumb').textContent = t.name; $('#t-cat').textContent = tr((CATS.find(c => c[0] === t.cat) || [0, ''])[1]);
  const ic = $('#t-icon'); ic.innerHTML = toolIcon(t, 28); ic.style.setProperty('--cc', CAT_COLOR[t.cat]); $('#drop-ico').innerHTML = svgIcon('upload', 26);
  const rec = lsGet('osp-recent').filter(x => x !== t.id); rec.unshift(t.id); lsSet('osp-recent', rec.slice(0, 8));
  const favBtn = $('#fav-btn'); const paintFav = () => { const on = getFavs().includes(t.id); favBtn.classList.toggle('on', on); favBtn.innerHTML = svgIcon('star', 18); favBtn.title = tr('Favorites'); favBtn.setAttribute('aria-pressed', String(on)); };
  favBtn.onclick = () => { toggleFav(t.id); paintFav(); }; paintFav();
  el.input.multiple = !!t.multiple || !!isBatch(t); el.input.accept = t.accept || ''; if (t.capture) el.input.setAttribute('capture', 'environment'); else el.input.removeAttribute('capture');
  $('#drop-title').textContent = tr(t.multiple || isBatch(t) ? 'Drop files here' : 'Drop a file here');
  $('#drop-hint').textContent = t.hint || (t.multiple ? 'You can select several files' : isBatch(t) ? 'Tip: add several files to process them all in one go (batch mode)' : '');
  el.extra.replaceChildren(); clearOutput(); renderFields(t); renderFiles(); updateVisibility();
  if (chain) { const f = chain; chain = null; addFiles(f); }
  if (t.standalone) Promise.resolve(t.ui(ctx, el.extra)).catch(showError); // tools with their own UI and no file upload
  window.scrollTo({ top: 0 });
}
const minFiles = t => t.min ?? 1;
/* batch mode: single-file tools accept many files and run once per file */
const isBatch = t => !t.multiple && !t.custom && t.min === undefined && t.batch !== false && t.accept;
function updateVisibility() {
  const ok = ctx.files.length >= minFiles(tool), has = ctx.files.length > 0;
  const showOpts = (ok || minFiles(tool) === 0) && (tool.fields.length > 0);
  el.opts.hidden = !showOpts; el.actions.hidden = !!tool.noRun || !(ok || minFiles(tool) === 0) || (minFiles(tool) > 0 && !has);
  el.extra.hidden = !has && !tool.standalone; el.drop.hidden = !!tool.standalone;
  el.run.textContent = tool.cta || ({ merge: 'Merge PDF', split: 'Split PDF', compress: 'Compress PDF', ocr: 'Start OCR', protect: 'Protect PDF', unlock: 'Unlock PDF', edit: 'Save edited PDF', organize: 'Save PDF', sign: 'Sign PDF', redact: 'Redact PDF' }[tool.id] || tool.name);
  if (tool.id === 'merge' && has && !ok) { $('#drop-hint').textContent = 'Add at least one more PDF to merge'; }
}
function clearOutput() { el.error.hidden = el.notice.hidden = el.results.hidden = el.progress.hidden = true; el.results.replaceChildren(); }
function showError(e) { console.error(e); el.error.textContent = '⚠ ' + (e?.message || e); el.error.hidden = false; el.progress.hidden = true; }

/* fields */
function renderFields(t) {
  el.opts.replaceChildren(); el.opts.dataset.title = tr('Options'); ctx.opts = {};
  const rows = [];
  const saved = loadSaved(t.id);
  t.fields.forEach(f => {
    if (saved && f.key in saved && !SKIP_SAVE.includes(f.type) && (f.type !== 'select' || f.options.some(([v]) => String(v) === String(saved[f.key])))) f = { ...f, default: saved[f.key] };
    ctx.opts[f.key] = f.default ?? (f.type === 'checkbox' ? false : '');
    let input;
    const set = v => { ctx.opts[f.key] = v; refreshShow(); };
    const common = { 'data-key': f.key, id: 'f-' + f.key };
    if (f.type === 'select') input = h('select', { ...common, onchange: e => set(e.target.value) }, ...f.options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(f.default) }, l)));
    else if (f.type === 'checkbox') { input = h('input', { ...common, type: 'checkbox', checked: !!f.default, onchange: e => set(e.target.checked) }); }
    else if (f.type === 'textarea') input = h('textarea', { ...common, spellcheck: 'false', oninput: e => set(e.target.value) }, f.default || '');
    else if (f.type === 'range') {
      const out = h('b', {}, f.default); input = h('input', { ...common, type: 'range', min: f.min, max: f.max, value: f.default, oninput: e => { out.textContent = e.target.value; set(+e.target.value); } });
      input = h('div', {}, input, h('span', { class: 'help' }, 'Value: ', out));
    }
    else if (f.type === 'file') input = h('input', { ...common, type: 'file', accept: f.accept, onchange: e => set(e.target.files[0] || null) });
    else if (f.type === 'signature') {
      const pad = makeSigPad(); ctx.opts[f.key] = pad;
      input = h('div', {}, pad, h('div', { class: 'toolbar' }, h('button', { type: 'button', class: 'mini', style: 'padding:0 12px', onclick: () => pad.clearPad() }, 'Clear')));
    }
    else {
      const num = f.type === 'number';
      input = h('input', { ...common, type: f.type || 'text', value: f.default ?? '', min: f.min, max: f.max, step: f.step, autocomplete: f.type === 'password' ? 'new-password' : 'off',
        oninput: e => set(num ? (e.target.value === '' ? '' : +e.target.value) : e.target.value) });
    }
    let wrapEl;
    if (f.type === 'checkbox') wrapEl = h('div', { class: 'field' + (f.wide ? ' wide' : '') }, h('label', { class: 'check', for: 'f-' + f.key }, input, f.label));
    else wrapEl = h('div', { class: 'field' + (f.wide || f.type === 'textarea' || f.type === 'signature' ? ' wide' : '') },
      h('label', { for: 'f-' + f.key }, f.label), input, f.help && h('span', { class: 'help' }, f.help));
    rows.push([f, wrapEl]); el.opts.append(wrapEl);
  });
  function refreshShow() { rows.forEach(([f, w]) => { if (f.showIf) w.hidden = !f.showIf(ctx.opts); }); }
  refreshShow();
}

/* files */
function addFiles(list) {
  const incoming = [...list].filter(f => { const ok = matchesAccept(f, tool.accept); if (!ok) toast(`“${f.name}” is not a supported file type here.`); return ok; });
  if (!incoming.length) return;
  clearOutput();
  const items = incoming.map(f => new Item(f));
  ctx.files = tool.multiple || isBatch(tool) ? ctx.files.concat(items) : [items[0]];
  afterFilesChanged();
}
async function afterFilesChanged() {
  renderFiles(); updateVisibility();
  if (tool.onFiles && ctx.files.length) { try { await tool.onFiles(ctx); } catch (e) { toast('Could not read file: ' + e.message); } }
  if (tool.custom) {
    ctx.state = {}; el.extra.replaceChildren(h('p', { class: 'sub' }, 'Loading preview…'));
    if (ctx.files.length) { try { await tool.ui(ctx, el.extra); } catch (e) { el.extra.replaceChildren(); showError(e); } }
  }
}
function renderFiles() {
  el.files.replaceChildren();
  if (tool.custom && !tool.standalone && !ctx.files.length) el.extra.replaceChildren();
  let dragIdx = null;
  ctx.files.forEach((it, idx) => {
    const thumb = h('img', { class: 'thumb', alt: '' }), sub = h('div', { class: 'sub' }, fmtSize(it.size));
    if (/^image\//.test(it.file.type)) { thumb.src = URL.createObjectURL(it.file); thumb.onload = () => URL.revokeObjectURL(thumb.src); }
    else if (it.isPdf) pdfThumb(it, thumb, sub); else thumb.style.visibility = 'hidden';
    const li = h('li', { class: 'file', draggable: tool.reorder ? 'true' : null },
      tool.reorder && h('span', { class: 'grip', title: 'Drag to reorder' }, '⠿'), thumb,
      h('div', { class: 'meta' }, h('div', { class: 'name', title: it.name }, it.name), sub),
      tool.reorder && ctx.files.length > 1 && h('button', { type: 'button', class: 'mini', title: 'Move up', 'aria-label': 'Move up', onclick: () => move(idx, -1) }, '↑'),
      tool.reorder && ctx.files.length > 1 && h('button', { type: 'button', class: 'mini', title: 'Move down', 'aria-label': 'Move down', onclick: () => move(idx, 1) }, '↓'),
      h('button', { type: 'button', class: 'mini', title: 'Remove', 'aria-label': 'Remove ' + it.name, onclick: () => { ctx.files.splice(idx, 1); clearOutput(); afterFilesChanged(); } }, '✕'));
    if (tool.reorder) {
      li.addEventListener('dragstart', () => { dragIdx = idx; li.classList.add('dragging'); });
      li.addEventListener('dragend', () => li.classList.remove('dragging'));
      li.addEventListener('dragover', e => e.preventDefault());
      li.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); if (dragIdx == null || dragIdx === idx) return; const [m] = ctx.files.splice(dragIdx, 1); ctx.files.splice(idx, 0, m); dragIdx = null; renderFiles(); });
    }
    el.files.append(li);
  });
}
function move(i, d) { const j = i + d; if (j < 0 || j >= ctx.files.length) return; [ctx.files[i], ctx.files[j]] = [ctx.files[j], ctx.files[i]]; renderFiles(); }
async function pdfThumb(it, img, sub) {
  try {
    await lib('pdfjs');
    const doc = await pdfjsLib.getDocument({ data: (await it.bytes()).slice(), password: it.password || undefined }).promise;
    const c = await renderPage(doc, 1, 0.3); img.src = c.toDataURL('image/jpeg', 0.6);
    sub.textContent = `${fmtSize(it.size)} · ${doc.numPages} page${doc.numPages > 1 ? 's' : ''}`;
  } catch (e) { img.style.visibility = 'hidden'; if (e?.name === 'PasswordException') sub.textContent = fmtSize(it.size) + ' · 🔒 password-protected'; }
}

/* drop zone */
el.drop.addEventListener('click', () => el.input.click());
el.drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.input.click(); } });
el.input.addEventListener('change', () => { addFiles(el.input.files); el.input.value = ''; });
['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { if (tool && !$('#view-tool').hidden) { e.preventDefault(); el.drop.classList.add('over'); } }));
['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { if (ev === 'dragleave' && e.relatedTarget) return; el.drop.classList.remove('over'); }));
document.addEventListener('drop', e => { if (tool && !tool.standalone && !$('#view-tool').hidden && e.dataTransfer?.files?.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
window.addEventListener('paste', e => { if (tool && !tool.standalone && !$('#view-tool').hidden && e.clipboardData?.files?.length && !/input|textarea/i.test(e.target.tagName)) addFiles(e.clipboardData.files); });

/* run */
let running = false;
el.run.addEventListener('click', async () => {
  if (running) return;
  if (ctx.files.length < minFiles(tool)) return showError(new Error(tool.id === 'merge' ? 'Add at least two PDF files to merge.' : 'Add a file first.'));
  running = true; clearOutput(); el.run.disabled = true; el.progress.hidden = false; ctx.progress(0.02, 'Working…'); ctx.note = null;
  const t0 = performance.now();
  try {
    await lib('pdflib');
    let res;
    if (isBatch(tool) && ctx.files.length > 1) {
      const all = ctx.files, notes = [], base = ctx.progress; res = [];
      try {
        for (let i = 0; i < all.length; i++) {
          ctx.files = [all[i]]; ctx.note = null;
          ctx.progress = (f, m) => base(f == null ? null : (i + f) / all.length, `File ${i + 1}/${all.length}${m ? ' · ' + m : ''}`);
          try { res.push(...(await tool.run(ctx) || [])); if (ctx.note) notes.push(`${all[i].name}: ${ctx.note}`); }
          catch (e) { notes.push(`${all[i].name}: failed — ${e.message}`); }
        }
      } finally { ctx.files = all; ctx.progress = base; }
      ctx.note = notes.join('\n') || null;
    } else res = await tool.run(ctx);
    el.progress.hidden = true; showResults(res || [], ((performance.now() - t0) / 1000).toFixed(1)); saveOpts();
  } catch (e) { showError(e); }
  finally { running = false; el.run.disabled = false; }
});
$('#clear').addEventListener('click', () => {
  try { localStorage.removeItem('osp-opts-' + tool.id); } catch { /* ignore */ }
  ctx.files = []; clearOutput(); renderFields(tool);
  if (tool.standalone) { ctx.state = {}; Promise.resolve(tool.ui(ctx, el.extra)).catch(showError); } else afterFilesChanged();
});

function showResults(res, secs) {
  const box = el.results; box.replaceChildren();
  if (ctx.note) { el.notice.textContent = 'ℹ ' + ctx.note; el.notice.hidden = false; }
  if (!res.length) { if (ctx.note) return; box.append(h('h3', {}, 'Done')); box.hidden = false; return; }
  box.append(h('h3', {}, tr('✔ Done!')), h('p', { class: 'stat' }, `Finished in ${secs}s — processed entirely on your device.`));
  res.forEach(r => {
    let stat = fmtSize(r.blob.size);
    if (r.compareTo) { const d = Math.round((1 - r.blob.size / r.compareTo) * 100); stat = `${fmtSize(r.compareTo)} → ${fmtSize(r.blob.size)} (${d >= 0 ? '−' + d + '% smaller' : '+' + (-d) + '% larger — original was already well optimised'})`; }
    const row = h('div', { class: 'res-row' }, h('div', {}, h('div', { class: 'n' }, r.name), h('div', { class: 's' }, stat)));
    const act = h('div', { class: 'res-act' });
    const isPdf = r.blob.type === 'application/pdf', isImg = r.blob.type.startsWith('image/'), isHtml = r.blob.type === 'text/html';
    let prev = null;
    if (isPdf || isHtml || (isImg && res.length <= 6)) act.append(h('button', { type: 'button', class: 'btn', onclick: () => {
      if (prev) { prev.remove(); prev = null; return; }
      const url = URL.createObjectURL(r.blob);
      prev = isPdf || isHtml ? h('iframe', { class: 'preview', src: url, title: 'Preview of ' + r.name, sandbox: isHtml ? '' : null }) : h('img', { class: 'imgprev', src: url, alt: r.name });
      row.after(prev);
    } }, tr('👁 Preview')));
    if (r.orig && isPdf) act.append(h('button', { type: 'button', class: 'btn', onclick: () => { if (prev) { prev.remove(); prev = null; return; } prev = comparePanel(r); row.after(prev); } }, tr('🔍 Compare quality')));
    act.append(h('button', { type: 'button', class: 'btn primary', onclick: () => saveAs(r.blob, r.name) }, tr('⬇ Download')));
    if (typeof cloudSaveBtn === 'function') act.append(cloudSaveBtn([r]));
    if (typeof cloudShareBtn === 'function') act.append(cloudShareBtn(r));
    row.append(act); box.append(row);
  });
  const pdfs = res.filter(r => r.blob.type === 'application/pdf');
  if (pdfs.length === 1) {
    const next = TOOLS.filter(t => t.id !== tool.id && !t.standalone && /pdf/.test(t.accept || '') && (t.min ?? 1) <= 1 && !t.multiple);
    box.append(h('div', { class: 'res-row' }, h('div', {}, h('div', { class: 'n' }, tr('➜ Keep going')), h('div', { class: 's' }, tr('Send this result straight into another tool — no re-uploading'))),
      h('select', { style: 'width:auto;max-width:260px', 'aria-label': 'Continue in another tool', onchange: e => { if (!e.target.value) return; chain = [new File([pdfs[0].blob], pdfs[0].name, { type: 'application/pdf' })]; location.hash = '#/' + e.target.value; } },
        h('option', { value: '' }, tr('Choose a tool…')), ...next.map(t => h('option', { value: t.id }, t.name)))));
  }
  if (res.length > 1) box.append(h('div', { class: 'res-row' }, h('div', { class: 'n' }, `${res.length} files`), h('div', { class: 'res-act' },
    typeof cloudSaveBtn === 'function' ? cloudSaveBtn(res, 'Save all to GitHub') : '', h('button', { type: 'button', class: 'btn primary', onclick: async e => { const b = e.target; b.disabled = true; b.textContent = 'Zipping…'; try { saveAs(await makeZip(res), (tool.id) + '.zip'); } finally { b.disabled = false; b.textContent = '⬇ Download all (ZIP)'; } } }, tr('⬇ Download all (ZIP)')))));
  box.hidden = false; box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && tool && !$('#view-tool').hidden && !el.actions.hidden) { e.preventDefault(); el.run.click(); } });

/* before / after quality comparison (page by page) */
function comparePanel(r) {
  const cs = 'max-width:100%;border:1px solid var(--line);border-radius:8px;background:#fff', A = h('canvas', { style: cs }), B = h('canvas', { style: cs }), lab = h('span', { class: 'sub' }); let docA, docB, n = 1;
  async function show() {
    try {
      docA ??= await openPdfjs(r.orig); docB ??= await pdfjsLib.getDocument({ data: new Uint8Array(await r.blob.arrayBuffer()) }).promise; n = Math.max(1, Math.min(n, docA.numPages, docB.numPages));
      for (const [d, c] of [[docA, A], [docB, B]]) { const src = await renderPage(d, n, 1.2); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); }
      lab.textContent = `Page ${n} / ${Math.min(docA.numPages, docB.numPages)}`;
    } catch (e) { lab.textContent = 'Could not render the comparison: ' + e.message; }
  }
  show();
  return h('div', { style: 'margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--surface2)' },
    h('div', { class: 'toolbar' }, h('button', { type: 'button', class: 'mini', onclick: () => { n--; show(); } }, '◀'), lab, h('button', { type: 'button', class: 'mini', onclick: () => { n++; show(); } }, '▶')),
    h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px' }, h('div', {}, h('div', { class: 'sub' }, `Original · ${fmtSize(r.compareTo)}`), A), h('div', {}, h('div', { class: 'sub' }, `Result · ${fmtSize(r.blob.size)}`), B)));
}

/* ---------- command palette (Ctrl/Cmd + K or /) ---------- */
let palSel = 0, palItems = [];
function paintPalette() {
  const q = $('#pal-q').value.trim().toLowerCase(), list = $('#pal-list');
  palItems = (q ? TOOLS.filter(t => toolMatches(t, q)) : [...lsGet('osp-recent').map(toolById).filter(Boolean), ...POPULAR.map(toolById).filter(Boolean)].filter((t, i, a) => a.indexOf(t) === i)).slice(0, 12); palSel = 0;
  list.replaceChildren(...palItems.map((t, i) => h('li', {}, h('a', { href: '#/' + t.id, 'aria-selected': String(i === 0), onclick: closePalette }, h('div', { class: 'ico', style: `--cc:${CAT_COLOR[t.cat]}`, html: toolIcon(t, 17) }), h('div', {}, h('b', {}, t.name), h('small', {}, t.desc))))));
  if (!palItems.length) list.append(h('li', { class: 'empty', style: 'padding:24px' }, tr('No tool matches that search. Try another word.')));
}
function openPalette() { $('#pal').hidden = false; $('#pal-q').value = ''; paintPalette(); $('#pal-q').focus(); }
function closePalette() { $('#pal').hidden = true; }
$('#cmd').addEventListener('click', openPalette); $('#pal').addEventListener('click', e => { if (e.target.id === 'pal') closePalette(); }); $('#pal-q').addEventListener('input', paintPalette);
$('#pal-q').addEventListener('keydown', e => {
  const links = $$('#pal-list a'); if (e.key === 'Escape') return closePalette();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % Math.max(1, links.length); links.forEach((a, i) => a.setAttribute('aria-selected', String(i === palSel))); links[palSel]?.scrollIntoView({ block: 'nearest' }); }
  if (e.key === 'Enter' && links[palSel]) { location.hash = links[palSel].getAttribute('href'); closePalette(); }
});
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#pal').hidden ? openPalette() : closePalette(); } if (e.key === 'Escape' && !$('#pal').hidden) closePalette(); });

/* strip decorative emoji from buttons so the interface stays clean and consistent */
const EMOJI_LEAD = /^[\p{Extended_Pictographic}\u2B07\u279C\uFE0F\u200D\s]+/u;
function stripEmoji(root) {
  if (root.nodeType !== 1) return;
  const els = root.matches?.('.btn,.mini,.seg button,summary,.tab,.chip,h3,.pill') ? [root] : []; els.push(...root.querySelectorAll('.btn,.mini,.seg button,summary,.chip,h3,.pill'));
  for (const e of els) { const n = [...e.childNodes].find(c => c.nodeType === 3 && c.nodeValue.trim()); if (n && EMOJI_LEAD.test(n.nodeValue) && n.nodeValue.replace(EMOJI_LEAD, '').trim()) n.nodeValue = n.nodeValue.replace(EMOJI_LEAD, ''); }
}
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(stripEmoji))).observe(document.body, { childList: true, subtree: true });

/* ---------- router ---------- */
function route() {
  const hash = location.hash.replace(/^#\/?/, ''), views = { home: $('#view-home'), tool: $('#view-tool'), about: $('#view-about') };
  Object.values(views).forEach(v => v.hidden = true);
  if (!hash) { views.home.hidden = false; tool = null; document.title = 'Open Source PDF — Free PDF tools that run in your browser'; return; }
  if (/^share=/.test(hash)) { views.home.hidden = false; tool = null; if (typeof openShare === 'function') openShare(hash.slice(6)); return; }
  if (hash === 'about') { views.about.hidden = false; window.scrollTo({ top: 0 }); return; }
  const t = TOOLS.find(x => x.id === hash);
  if (!t) { location.hash = '#/'; return; }
  views.tool.hidden = false; openTool(t);
}
window.addEventListener('hashchange', route);
applyI18n(); renderTabs(); renderGrid(); renderExtras(); route();
/* offline support: cache the app shell and the CDN libraries after first use */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode unavailable */ });
}
