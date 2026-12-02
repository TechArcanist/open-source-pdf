/* Open Source PDF — free on-device AI tools + more utilities (batch 5)
   AI runs locally with Transformers.js (open models from Hugging Face, cached by the browser). No API keys, no servers. */
'use strict';

const AI_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/transformers.min.js';
const AI = { T: null, pipes: new Map() };
async function aiT() { if (!AI.T) { AI.T = await import(AI_URL); AI.T.env.allowLocalModels = false; } return AI.T; }
function progressAgg(cb) {
  const f = {};
  return p => {
    if (p.status === 'progress' && p.total) { f[p.file] = { l: p.loaded, t: p.total }; const v = Object.values(f), L = v.reduce((a, x) => a + x.l, 0), T = v.reduce((a, x) => a + x.t, 0); cb(L / T, `Downloading AI model… ${(L / 1e6).toFixed(0)} / ${(T / 1e6).toFixed(0)} MB (first time only)`); }
    else if (p.status === 'ready') cb(1, 'Model ready');
  };
}
async function aiPipe(task, model, opts = {}, cb = () => {}) {
  const key = task + '|' + model + '|' + JSON.stringify(opts);
  if (!AI.pipes.has(key)) { const T = await aiT(); AI.pipes.set(key, T.pipeline(task, model, { ...opts, progress_callback: progressAgg(cb) }).catch(e => { AI.pipes.delete(key); throw e; })); }
  return AI.pipes.get(key);
}
async function aiLLM(size, cb) {
  const T = await aiT(), id = size === '1.5b' ? 'onnx-community/Qwen2.5-1.5B-Instruct' : 'onnx-community/Qwen2.5-0.5B-Instruct', key = 'llm' + size; AI.llm ??= {};
  AI.llm[key] ??= (async () => {
    const prog = progressAgg(cb);
    if (navigator.gpu) { try { return await T.pipeline('text-generation', id, { device: 'webgpu', dtype: 'q4', progress_callback: prog }); } catch (e) { console.warn('WebGPU unavailable, falling back to CPU', e); } }
    return T.pipeline('text-generation', id, { dtype: 'q8', progress_callback: prog });
  })().catch(e => { delete AI.llm[key]; throw e; });
  return AI.llm[key];
}
async function aiChat(gen, messages, { max = 512, onToken, stopper } = {}) {
  const T = AI.T, streamer = new T.TextStreamer(gen.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: onToken || (() => {}) });
  const out = await gen(messages, { max_new_tokens: max, do_sample: false, repetition_penalty: 1.05, no_repeat_ngram_size: 4, streamer, stopping_criteria: stopper });
  return out[0].generated_text.at(-1).content.trim();
}
function aiStatus() {
  const bar = h('div', { class: 'bar' }, h('i')), txt = h('span'), el = h('div', { class: 'progress', hidden: true }, bar, txt);
  return { el, set(f, m) { el.hidden = false; if (f != null) bar.firstChild.style.width = Math.round(f * 100) + '%'; if (m) txt.textContent = m; }, hide() { el.hidden = true; } };
}
const aiNote = txt => h('div', { class: 'alert info', style: 'margin:0 0 14px' }, '🔒 ' + txt);
async function loadText(file) {
  const it = new Item(file);
  if (it.isPdf) return (await pagesText(it, () => {})).pages.map(p => p.join('\n')).join('\n\n');
  if (/\.docx$/i.test(file.name)) { const m = await lib('mammoth'); return (await m.extractRawText({ arrayBuffer: (await it.bytes()).slice().buffer })).value; }
  return file.text();
}
function splitChunks(text, max) {
  const paras = text.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean), out = []; let cur = '';
  for (const p of paras) { if (p.length > max) { if (cur) { out.push(cur); cur = ''; } (p.match(new RegExp(`[\\s\\S]{1,${max}}(?:[.!?]\\s|$)`, 'g')) || [p]).forEach(s => out.push(s.trim())); } else if ((cur + '\n\n' + p).length > max) { out.push(cur); cur = p; } else cur = cur ? cur + '\n\n' + p : p; }
  if (cur) out.push(cur); return out;
}
const WEBGPU = () => !!navigator.gpu;

TOOLS.push(
/* ============================ AI ============================ */
SA({
  id: 'ai-assistant', name: 'AI Writing Assistant', cat: 'ai', icon: '✨', badge: 'AI',
  desc: 'Summarize, simplify, rewrite, fix grammar or pull key points and action items from any text or document, using a free open-source AI model that runs on your device. (For translation, use the AI Translator.)',
  async ui(ctx, root) {
    const TASKS = { summarize: ['Summarize', 'Write a short summary of the following text in 2 to 4 sentences. Do not copy sentences word for word.'], bullets: ['Key points (bullets)', 'Summarize the following text as 5 to 8 concise bullet points.'],
      simplify: ['Explain in simple words', 'Rewrite the following text in plain, simple language a 12-year-old can understand. Keep the meaning.'], grammar: ['Fix spelling & grammar', 'Fix all spelling and grammar mistakes in the following text. Keep the meaning, tone and formatting. Output only the corrected text.'],
      formal: ['Make it professional', 'Rewrite the following text in a professional, polished tone. Output only the rewritten text.'], friendly: ['Make it friendly', 'Rewrite the following text in a warm, friendly, conversational tone. Output only the rewritten text.'],
      shorter: ['Make it shorter', 'Rewrite the following text so it is about half as long while keeping the key information. Output only the rewritten text.'], longer: ['Expand it', 'Expand the following text with more detail and clearer explanations. Output only the expanded text.'],
      actions: ['Action items', 'List the action items, tasks and decisions found in the following text as bullet points.'], reply: ['Draft a reply', 'Write a polite, professional reply to the following message.'], custom: ['My own instruction…', ''] };
    const S = ctx.state, status = aiStatus(), inp = area({ placeholder: 'Paste text here — or open a PDF / Word / text file below…', style: 'min-height:200px' }), out = area({ readonly: true, placeholder: 'The AI result appears here', style: 'min-height:200px' });
    const task = h('select', { onchange: sync }, ...Object.entries(TASKS).map(([k, v]) => h('option', { value: k }, v[0]))), custom = h('input', { type: 'text', placeholder: 'e.g. Turn this into a LinkedIn post' });
    const model = { value: '0.5b' };
    const file = h('input', { type: 'file', accept: '.txt,.md,.pdf,.docx', onchange: async e => { const f = e.target.files[0]; if (f) { status.set(null, 'Reading file…'); inp.value = await loadText(f); status.hide(); } } });
    const customW = ctl('Your instruction', custom, true); function sync() { customW.hidden = task.value !== 'custom'; } sync();
    let stopper = null, busy = false;
    const go = h('button', { type: 'button', class: 'btn primary', onclick: run }, '✨ Run AI'), stop = h('button', { type: 'button', class: 'btn', hidden: true, onclick: () => { stopper?.interrupt(); S.cancel = true; } }, '⏹ Stop');
    async function run() {
      if (busy) return; const text = inp.value.trim(); if (!text) return toast('Add some text first'); busy = true; S.cancel = false; go.disabled = true; stop.hidden = false; out.value = '';
      try {
        status.set(0.02, 'Loading AI model…'); const gen = await aiLLM(model.value, status.set), T = AI.T; stopper = new T.InterruptableStoppingCriteria();
        const t = task.value, ins = t === 'custom' ? (custom.value || 'Improve the following text.') : TASKS[t][1];
        const reduce = ['summarize', 'bullets', 'actions'].includes(t), chunks = splitChunks(text, reduce ? 3000 : 700).slice(0, reduce ? 12 : 30), sys = { role: 'system', content: 'You are a helpful, precise assistant. Follow the instruction exactly and use only the information given.' };
        const call = (msgIns, body, onTok, max) => aiChat(gen, [sys, { role: 'user', content: `${msgIns}\n\nText:\n${body}` }], { max: max ?? Math.min(600, Math.round(body.length / 3) + 60), onToken: onTok, stopper });
        status.set(null, 'Thinking… (runs on your device)');
        if (reduce && chunks.length > 1) {
          const parts = []; for (let i = 0; i < chunks.length && !S.cancel; i++) { status.set(i / chunks.length, `Reading part ${i + 1} of ${chunks.length}…`); parts.push(await call('Summarize this part in 3 or 4 sentences.', chunks[i], null, 160)); }
          if (!S.cancel) await call(ins, parts.join('\n\n'), tok => { out.value += tok; }, 400);
        } else {
          for (let i = 0; i < chunks.length && !S.cancel; i++) { if (chunks.length > 1) { status.set(i / chunks.length, `Part ${i + 1} of ${chunks.length}…`); out.value += (i ? '\n\n' : ''); } await call(ins, chunks[i], tok => { out.value += tok; out.scrollTop = out.scrollHeight; }, reduce ? 250 : undefined); }
          if (text.length > chunks.join('').length + 200 && !reduce) toast('Very long text — only the first part was processed.');
        }
        status.hide(); if (S.cancel) toast('Stopped');
      } catch (e) { status.hide(); out.value = '⚠ ' + e.message; } finally { busy = false; go.disabled = false; stop.hidden = true; }
    }
    root.replaceChildren(aiNote('Runs a free open-source model (Qwen2.5 0.5B, ~0.8 GB download on first use with WebGPU, smaller on CPU) inside your browser. It is cached afterwards; your text never leaves your device. Small models can make mistakes — double-check important results.'),
      h('div', { class: 'qr-form' }, inp, bar(file), ctl('What should the AI do?', task), customW, bar(go, stop), status.el, out, bar(copyBtn(() => out.value), dlBtn(() => out.value, 'ai-result.txt'), pill('⇧ Use result as input', () => { inp.value = out.value; }))));
  },
}),
SA({
  id: 'ai-ask-pdf', name: 'Ask Your PDF (Chat with PDF)', cat: 'ai', icon: '💬', badge: 'AI',
  desc: 'Ask questions about a PDF and get answers with the exact pages they came from. Uses on-device AI search — your document is never uploaded.',
  async ui(ctx, root) {
    const S = ctx.state, status = aiStatus(), log = h('div', { style: 'display:grid;gap:10px;margin-top:12px' }), q = h('input', { type: 'text', placeholder: 'Ask a question about the document…', disabled: true, onkeydown: e => { if (e.key === 'Enter') ask(); } });
    const mode = h('select', {}, h('option', { value: 'quick' }, 'Quick answer — extract from the text (~100 MB)'), h('option', { value: 'write' }, 'Written answer — AI writes it (~0.8 GB, may make mistakes)'), h('option', { value: 'find' }, 'Just show matching passages (~25 MB)'));
    const askBtn = h('button', { type: 'button', class: 'btn primary', disabled: true, onclick: ask }, 'Ask'), info = h('div', { class: 'sub' });
    const file = h('input', { type: 'file', accept: '.pdf,.txt,.docx', onchange: e => e.target.files[0] && index(e.target.files[0]) });
    const msg = (who, node) => { const d = h('div', { class: 'scanres', style: 'margin:0;' + (who === 'you' ? 'background:var(--surface2)' : '') }, h('div', { class: 'sub' }, who === 'you' ? 'You' : 'AI'), node); log.append(d); d.scrollIntoView({ block: 'nearest' }); return d; };
    async function index(f) {
      try {
        S.chunks = null; q.disabled = askBtn.disabled = true; log.replaceChildren(); status.set(0.02, 'Reading document…');
        let pages; if (/\.pdf$/i.test(f.name)) pages = (await pagesText(new Item(f), (p, m) => status.set(p * .2, m))).pages; else pages = [(await loadText(f)).split('\n')];
        const chunks = []; pages.forEach((lines, pi) => { const t = lines.join(' ').replace(/\s+/g, ' ').trim(); let i = 0; while (t && i < t.length) { let end = Math.min(t.length, i + 800); if (end < t.length) { const sp = t.lastIndexOf('. ', end); if (sp > i + 400) end = sp + 1; } chunks.push({ page: pi + 1, text: t.slice(i, end).trim() }); if (end >= t.length) break; i = Math.max(end - 120, i + 1); } });
        if (!chunks.length) throw new Error('No text found in this file. If it is a scan, run it through “OCR PDF” first.');
        const emb = await aiPipe('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' }, (p, m) => status.set(.2 + p * .1, m)); S.vecs = [];
        for (let i = 0; i < chunks.length; i += 16) { const o = await emb(chunks.slice(i, i + 16).map(c => c.text), { pooling: 'mean', normalize: true }); for (let k = 0; k < o.dims[0]; k++) S.vecs.push(o.data.slice(k * 384, (k + 1) * 384)); status.set(.3 + .7 * Math.min(1, (i + 16) / chunks.length), `Indexing… ${Math.min(i + 16, chunks.length)} / ${chunks.length} passages`); }
        S.chunks = chunks; S.emb = emb; S.name = f.name; status.hide(); info.textContent = `✔ ${f.name} — ${pages.length} page${pages.length > 1 ? 's' : ''}, ${chunks.length} passages indexed. Ask anything!`; q.disabled = askBtn.disabled = false; q.focus();
      } catch (e) { status.hide(); info.textContent = '⚠ ' + e.message; }
    }
    async function ask() {
      const question = q.value.trim(); if (!question || !S.chunks) return; q.value = ''; askBtn.disabled = true; msg('you', question);
      const out = msg('ai', h('span', {}, 'Thinking…'));
      try {
        const qv = (await S.emb([question], { pooling: 'mean', normalize: true })).data, sc = S.vecs.map((v, i) => { let s = 0; for (let k = 0; k < 384; k++) s += v[k] * qv[k]; return [s, i]; }).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([s, i]) => ({ ...S.chunks[i], s }));
        let answer = '';
        if (mode.value === 'quick') {
          const qa = await aiPipe('question-answering', 'Xenova/distilbert-base-cased-distilled-squad', { dtype: 'q8' }, status.set); status.hide(); let best = null;
          for (const c of sc.filter(c => c.s >= sc[0].s - 0.08).slice(0, 3)) { const r = await qa(question, c.text), w = r.score * Math.max(0.05, c.s) ** 2; if (!best || w > best.w) best = { ...r, page: c.page, w }; }
          answer = best && best.score > 0.05 ? `${best.answer}\n\n(page ${best.page}, confidence ${Math.round(best.score * 100)}%)` : 'I could not find a clear answer. Check the passages below, or try the “Written answer” mode.';
        } else if (mode.value === 'write') {
          const gen = await aiLLM('0.5b', status.set); status.hide(); const T = AI.T, ctxt = sc.map(c => `[page ${c.page}] ${c.text}`).join('\n\n');
          out.lastChild.textContent = ''; answer = await aiChat(gen, [{ role: 'system', content: 'Answer the question using ONLY the provided context. Be concise. If the answer is not in the context, say you cannot find it.' }, { role: 'user', content: `Context:\n${ctxt}\n\nQuestion: ${question}` }], { max: 300, onToken: t => { out.lastChild.textContent += t; } });
        } else answer = 'Most relevant passages:';
        out.lastChild.replaceWith(h('div', { style: 'white-space:pre-wrap;font-weight:600' }, answer));
        out.append(h('details', { style: 'margin-top:8px' }, h('summary', { style: 'cursor:pointer' }, 'Sources (' + sc.length + ')'), ...sc.map(c => h('div', { class: 'sub', style: 'margin:6px 0' }, h('b', {}, `Page ${c.page} · match ${Math.round(c.s * 100)}%: `), c.text.slice(0, 380) + (c.text.length > 380 ? '…' : '')))));
        if (mode.value === 'find') out.querySelector('details').open = true;
      } catch (e) { status.hide(); out.lastChild.textContent = '⚠ ' + e.message; } finally { askBtn.disabled = false; q.focus(); }
    }
    root.replaceChildren(aiNote('Your document is read and indexed in your browser with small open models (MiniLM, DistilBERT, Qwen). Models download once from Hugging Face and are cached; nothing is uploaded.'),
      h('div', { class: 'qr-form' }, ctl('1 · Open a PDF, Word or text file', file), ctl('2 · Answer style', mode), status.el, info, h('div', { style: 'display:flex;gap:8px' }, q, askBtn), log));
  },
}),
SA({
  id: 'ai-translate', name: 'AI Translator', cat: 'ai', icon: '🌍', badge: 'AI',
  desc: 'Translate text, PDFs or Word files between 15+ languages with open Opus-MT models that run in your browser. Private and free.',
  async ui(ctx, root) {
    const L = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', ru: 'Russian', zh: 'Chinese', hi: 'Hindi', ar: 'Arabic', nl: 'Dutch', ro: 'Romanian', sv: 'Swedish', id: 'Indonesian', ja: 'Japanese', tr: 'Turkish', uk: 'Ukrainian' };
    const FROM_EN = { es: 'es', fr: 'fr', de: 'de', it: 'it', ru: 'ru', zh: 'zh', hi: 'hi', ar: 'ar', nl: 'nl', ro: 'ro', sv: 'sv', id: 'id', ja: 'jap' }, TO_EN = new Set(['es', 'fr', 'de', 'it', 'ru', 'zh', 'hi', 'ar', 'nl', 'ja', 'tr', 'uk']), LATIN = new Set(['en', 'es', 'fr', 'de', 'it', 'nl', 'ro', 'sv', 'id']);
    const S = ctx.state, status = aiStatus(), inp = area({ placeholder: 'Paste text here — or open a PDF / Word / text file…', style: 'min-height:200px' }), out = area({ readonly: true, placeholder: 'Translation', style: 'min-height:200px' });
    const from = h('select', {}, ...Object.entries(L).map(([k, v]) => h('option', { value: k }, v))), to = h('select', {}, ...Object.entries(L).filter(([k]) => k === 'en' || FROM_EN[k]).map(([k, v]) => h('option', { value: k, selected: k === 'es' }, v)));
    const file = h('input', { type: 'file', accept: '.txt,.md,.pdf,.docx', onchange: async e => { const f = e.target.files[0]; if (f) { status.set(null, 'Reading file…'); inp.value = await loadText(f); S.base = baseName(f.name); status.hide(); } } });
    const hop = (a, b) => (a === 'en' ? 'Xenova/opus-mt-en-' + FROM_EN[b] : `Xenova/opus-mt-${a}-en`);
    async function translate(texts, a, b, cb) {
      if (a === b) return texts; const steps = a === 'en' || b === 'en' ? [[a, b]] : [[a, 'en'], ['en', b]]; let cur = texts;
      for (const [x, y] of steps) { if (x !== 'en' && !TO_EN.has(x)) throw new Error(`${L[x]} can only be translated to English with these models.`); const tr = await aiPipe('translation', hop(x, y), { dtype: 'q8' }, cb), res = []; for (let i = 0; i < cur.length; i++) { const r = await tr(cur[i], { max_new_tokens: 400 }); res.push(r[0].translation_text); cb(null, `Translating… ${i + 1} / ${cur.length}`); } cur = res; }
      return cur;
    }
    let busy = false; const go = h('button', { type: 'button', class: 'btn primary', onclick: async () => {
      if (busy) return; const text = inp.value.trim(); if (!text) return toast('Add some text first'); busy = true; go.disabled = true; out.value = '';
      try {
        status.set(.02, 'Loading translation model…'); const paras = text.split(/\n/), flat = []; paras.forEach((p, pi) => { if (p.trim()) (p.match(/[^.!?。]+[.!?。]*\s*/g) || [p]).forEach(s => s.trim() && flat.push([pi, s.trim()])); });
        const res = await translate(flat.map(x => x[1]), from.value, to.value, status.set), lines = paras.map(() => []); flat.forEach(([pi], i) => lines[pi].push(res[i])); out.value = lines.map(l => l.join(' ')).join('\n'); S.lang = to.value; status.hide();
      } catch (e) { status.hide(); out.value = '⚠ ' + e.message; } finally { busy = false; go.disabled = false; }
    } }, '🌍 Translate');
    const pdfBtn = pill('⬇ PDF', async () => {
      if (!out.value.trim() || out.value.startsWith('⚠')) return toast('Translate something first'); if (!LATIN.has(S.lang)) return toast('PDF export supports Latin-script languages — use the .txt download for this language.');
      await lib('pdflib'); const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica), W = new PdfW(doc, { margin: 56 }); W.text(out.value, { font: f, size: 11, lead: 1.5 }); saveAs(pdfBlob(await doc.save()), (S.base || 'translation') + `-${S.lang}.pdf`);
    });
    root.replaceChildren(aiNote('Uses open Opus-MT models (~60–100 MB per language pair, downloaded once and cached). Other language pairs are chained through English. Text stays on your device.'),
      h('div', { class: 'qr-form' }, inp, bar(file), h('div', { class: 'row2' }, ctl('From', from), ctl('To', to)), bar(go), status.el, out, bar(copyBtn(() => out.value), dlBtn(() => out.value, 'translation.txt'), pdfBtn)));
  },
}),
{
  id: 'ai-remove-bg', name: 'AI Background Remover', cat: 'ai', icon: '🪄', accept: IMG_ACCEPT, badge: 'AI', hint: 'JPG, PNG, WebP… add one or many images',
  desc: 'Cut out the subject of any photo with the open RMBG model. Get a transparent PNG or a new background colour — all on your device.',
  fields: [
    { key: 'bg', label: 'Background', type: 'select', default: 'transparent', options: [['transparent', 'Transparent (PNG)'], ['#ffffff', 'White'], ['#000000', 'Black'], ['custom', 'Custom colour…']] },
    { key: 'color', label: 'Colour', type: 'color', default: '#00b894', showIf: o => o.bg === 'custom' },
  ],
  async run({ files, opts, progress }) {
    progress(.02, 'Loading AI model (~45 MB, first time only)…'); const T = await aiT();
    AI.rmbg ??= (async () => { const prog = progressAgg(progress); const cfg = { config: { model_type: 'custom' }, progress_callback: prog };
      const model = await T.AutoModel.from_pretrained('briaai/RMBG-1.4', { ...cfg, dtype: 'q8' }).catch(() => T.AutoModel.from_pretrained('briaai/RMBG-1.4', cfg));
      const proc = await T.AutoProcessor.from_pretrained('briaai/RMBG-1.4', { config: { do_normalize: true, do_pad: false, do_rescale: true, do_resize: true, image_mean: [0.5, 0.5, 0.5], feature_extractor_type: 'ImageFeatureExtractor', image_std: [1, 1, 1], resample: 2, rescale_factor: 0.00392156862745098, size: { width: 1024, height: 1024 } } });
      return { model, proc }; })().catch(e => { AI.rmbg = null; throw e; });
    const { model, proc } = await AI.rmbg, f = files[0], bm = await loadImageAny(f.file), k = Math.min(1, 2600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0, c.width, c.height);
    const img = await T.RawImage.fromBlob(await canvasBlob(c)); progress(.6, 'Finding the subject…'); const { pixel_values } = await proc(img), { output } = await model({ input: pixel_values });
    const mask = await T.RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(img.width, img.height), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < mask.data.length; i++) p[i * 4 + 3] = mask.data[i]; x.putImageData(d, 0, 0);
    let outC = c; const bgc = opts.bg === 'custom' ? opts.color : opts.bg;
    if (bgc !== 'transparent') { outC = document.createElement('canvas'); outC.width = c.width; outC.height = c.height; const ox = outC.getContext('2d'); ox.fillStyle = bgc; ox.fillRect(0, 0, c.width, c.height); ox.drawImage(c, 0, 0); }
    return [{ name: baseName(f.name) + '-no-bg.png', blob: await canvasBlob(outC) }];
  },
},
SA({
  id: 'ai-transcribe', name: 'AI Speech to Text', cat: 'ai', icon: '🎙️', badge: 'AI',
  desc: 'Transcribe audio or video files — or record your voice — into text with subtitles (SRT/VTT). Uses OpenAI’s open Whisper model, locally.',
  async ui(ctx, root) {
    const S = ctx.state, status = aiStatus(), out = area({ readonly: true, placeholder: 'Transcript appears here', style: 'min-height:220px' });
    const model = h('select', {}, h('option', { value: 'Xenova/whisper-tiny' }, 'Tiny — fastest (~40 MB)'), h('option', { value: 'Xenova/whisper-base' }, 'Base — better (~80 MB)'), h('option', { value: 'Xenova/whisper-small' }, 'Small — best quality (~250 MB, slower)'));
    const langs = ['auto', 'english', 'spanish', 'french', 'german', 'italian', 'portuguese', 'dutch', 'russian', 'chinese', 'japanese', 'korean', 'hindi', 'arabic', 'turkish', 'polish', 'ukrainian', 'bengali', 'urdu', 'tamil', 'indonesian', 'vietnamese', 'thai'];
    const lang = h('select', {}, ...langs.map(l => h('option', { value: l }, l === 'auto' ? 'Detect automatically' : l[0].toUpperCase() + l.slice(1)))), toEn = h('label', { class: 'check' }, h('input', { type: 'checkbox' }), 'Translate speech to English');
    let audio = null, name = 'audio', chunks = [], busy = false, rec = null;
    const label = h('div', { class: 'sub' }, 'No audio selected');
    async function decode(blob) { const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 }), ab = await ac.decodeAudioData(await blob.arrayBuffer()); ac.close(); let ch = ab.getChannelData(0); if (ab.numberOfChannels > 1) { const c2 = ab.getChannelData(1), m = new Float32Array(ch.length); for (let i = 0; i < m.length; i++) m[i] = (ch[i] + c2[i]) / 2; ch = m; } return ch; }
    const file = h('input', { type: 'file', accept: 'audio/*,video/*,.mp3,.wav,.m4a,.ogg,.mp4,.webm,.mov', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { status.set(null, 'Decoding audio…'); audio = await decode(f); name = baseName(f.name); label.textContent = `${f.name} — ${(audio.length / 16000 / 60).toFixed(1)} min`; status.hide(); } catch { status.hide(); label.textContent = '⚠ Could not decode this file’s audio.'; } } });
    const recBtn = h('button', { type: 'button', class: 'btn', onclick: async () => {
      if (rec) { rec.stop(); return; }
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); rec = new MediaRecorder(st); chunks = []; rec.ondataavailable = e => chunks.push(e.data); rec.onstop = async () => { st.getTracks().forEach(t => t.stop()); rec = null; recBtn.textContent = '🎤 Record'; audio = await decode(new Blob(chunks)); name = 'recording'; label.textContent = `Recording — ${(audio.length / 16000).toFixed(0)} s`; }; rec.start(); recBtn.textContent = '⏹ Stop recording'; } catch { toast('Microphone not available or permission denied.'); }
    } }, '🎤 Record');
    const ts = t => { const z = (n, l = 2) => String(Math.floor(n)).padStart(l, '0'); return `${z(t / 3600)}:${z(t % 3600 / 60)}:${z(t % 60)}`; };
    const go = h('button', { type: 'button', class: 'btn primary', onclick: async () => {
      if (busy) return; if (!audio) return toast('Choose or record audio first'); busy = true; go.disabled = true; out.value = '';
      try {
        status.set(.02, 'Loading Whisper…'); const asr = await aiPipe('automatic-speech-recognition', model.value, { dtype: 'q8' }, status.set); status.set(.5, 'Transcribing… (this can take a while for long audio)');
        const r = await asr(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true, language: lang.value === 'auto' ? null : lang.value, task: toEn.firstChild.checked ? 'translate' : 'transcribe' });
        S.res = r; r.chunks = (r.chunks || []).filter(c => !/^\s*\[?(BLANK_AUDIO|MUSIC|NOISE)\]?\s*$/i.test(c.text)); out.value = r.chunks.map(c => c.text.trim()).join(' ').trim() || (/\[BLANK_AUDIO\]/.test(r.text) ? '' : r.text.trim()); status.hide(); if (!out.value) out.value = '(No speech detected)';
      } catch (e) { status.hide(); out.value = '⚠ ' + e.message; } finally { busy = false; go.disabled = false; }
    } }, '🎙️ Transcribe');
    const subs = fmt => () => { const c = S.res?.chunks; if (!c?.length) return toast('Transcribe first'); const t = (s) => ts(s) + (fmt === 'srt' ? ',' : '.') + String(Math.round((s % 1) * 1000)).padStart(3, '0'); saveAs(new Blob([(fmt === 'vtt' ? 'WEBVTT\n\n' : '') + c.map((x, i) => `${fmt === 'srt' ? i + 1 + '\n' : ''}${t(x.timestamp[0])} --> ${t(x.timestamp[1] ?? x.timestamp[0] + 2)}\n${x.text.trim()}\n`).join('\n')], { type: 'text/plain' }), name + '.' + fmt); };
    root.replaceChildren(aiNote('Whisper runs inside your browser — audio and recordings are never uploaded. The model downloads once and is cached. Best with clear speech.'),
      h('div', { class: 'qr-form' }, bar(file, recBtn), label, h('div', { class: 'row2' }, ctl('Model', model), ctl('Spoken language', lang)), toEn, bar(go), status.el, out, bar(copyBtn(() => out.value), dlBtn(() => out.value, 'transcript.txt'), pill('⬇ .srt', subs('srt')), pill('⬇ .vtt', subs('vtt')))));
  },
}),
{
  id: 'redact-pii', name: 'Auto-Redact Personal Data', cat: 'ai', icon: '🕵️', accept: '.pdf,application/pdf', badge: 'AI',
  desc: 'Automatically find and permanently black out e-mails, phone numbers, IDs, card numbers — and optionally names, organisations and places detected by an AI model.',
  fields: [
    { key: 'email', label: 'E-mail addresses', type: 'checkbox', default: true }, { key: 'phone', label: 'Phone numbers', type: 'checkbox', default: true },
    { key: 'card', label: 'Credit / debit card numbers', type: 'checkbox', default: true }, { key: 'ids', label: 'ID numbers (SSN, Aadhaar, PAN, IBAN)', type: 'checkbox', default: true },
    { key: 'ip', label: 'IP addresses', type: 'checkbox', default: false }, { key: 'url', label: 'Web links', type: 'checkbox', default: false }, { key: 'dates', label: 'Dates (12/31/2024)', type: 'checkbox', default: false },
    { key: 'per', label: 'AI: person names', type: 'checkbox', default: false, help: 'Downloads a ~110 MB model once' }, { key: 'org', label: 'AI: organisations', type: 'checkbox', default: false }, { key: 'loc', label: 'AI: places', type: 'checkbox', default: false },
    { key: 'extra', label: 'Extra words to redact (one per line)', type: 'textarea', default: '', wide: true },
  ],
  async run({ files, opts, progress, ...ctx }) {
    const RX = { email: '[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+', phone: '\\+?\\d[\\d\\s().-]{7,}\\d', card: '\\b(?:\\d[ -]?){13,19}\\b', ip: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', url: 'https?://\\S+', dates: '\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b' };
    const lines = []; ['email', 'phone', 'card', 'ip', 'url', 'dates'].forEach(k => opts[k] && lines.push(RX[k])); if (opts.ids) lines.push('\\b\\d{3}-\\d{2}-\\d{4}\\b', '\\b\\d{4}\\s\\d{4}\\s\\d{4}\\b', '\\b[A-Z]{5}\\d{4}[A-Z]\\b', '\\b[A-Z]{2}\\d{2}[A-Z0-9]{11,30}\\b');
    opts.extra.split('\n').map(s => s.trim()).filter(Boolean).forEach(s => lines.push(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    if (opts.per || opts.org || opts.loc) {
      const ner = await aiPipe('token-classification', 'Xenova/bert-base-NER', { dtype: 'q8' }, progress), want = new Set([opts.per && 'PER', opts.org && 'ORG', opts.loc && 'LOC'].filter(Boolean)), found = new Set(), text = (await pagesText(files[0], () => {})).pages;
      for (let p = 0; p < text.length; p++) { const t = text[p].join('\n'); for (let i = 0; i < t.length; i += 900) { const r = await ner(t.slice(i, i + 900), { aggregation_strategy: 'simple' }); const merged = []; r.forEach(e => { const g = (e.entity_group || e.entity || '').replace(/^[BI]-/, ''); if (e.word.startsWith('##') && merged.length) merged[merged.length - 1].word += e.word.slice(2); else merged.push({ g, word: e.word, score: e.score }); }); merged.forEach(e => { if (want.has(e.g) && e.score > .85 && e.word.length > 2) found.add(e.word.trim()); }); } progress((p + 1) / text.length, `Scanning page ${p + 1} for names…`); }
      found.forEach(w => lines.push(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); ctx.entities = found.size;
    }
    if (!lines.length) throw new Error('Choose at least one type of data to redact.');
    const red = TOOLS.find(t => t.id === 'redact'), res = await red.run({ files, opts: { words: lines.join('\n'), regex: true, dpi: '2' }, progress, setNote: m => ctx.setNote((ctx.entities ? `AI found ${ctx.entities} names/organisations/places. ` : '') + m) });
    return res.map(r => ({ ...r, name: r.name.replace('-redacted', '-anonymized') }));
  },
},

/* ============================ MORE UTILITIES ============================ */
{
  id: 'image-edit', name: 'Crop, Rotate & Adjust Image', cat: 'utility', icon: '🖼️', accept: IMG_ACCEPT, custom: true, badge: 'Free',
  desc: 'Crop with a drag, rotate, flip and tune brightness, contrast and colour — then export as PNG, JPG or WebP.',
  fields: [{ key: 'fmt', label: 'Export as', type: 'select', default: 'png', options: [['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']] }, { key: 'q', label: 'Quality', type: 'range', default: 92, min: 40, max: 100, showIf: o => o.fmt !== 'png' }],
  async ui(ctx, root) {
    const S = ctx.state, bm = await loadImageAny(ctx.files[0].file); Object.assign(S, { bm, rot: 0, fx: false, fy: false, br: 100, co: 100, sa: 100, gray: false, crop: null, asp: 0 });
    const view = h('canvas', { style: 'max-width:100%;touch-action:none;cursor:crosshair;border:1px solid var(--line);border-radius:8px;background:#222' }), work = document.createElement('canvas');
    function render() {
      const rot90 = S.rot % 180 !== 0, W = rot90 ? bm.height : bm.width, H = rot90 ? bm.width : bm.height; work.width = W; work.height = H; const x = work.getContext('2d');
      x.filter = `brightness(${S.br}%) contrast(${S.co}%) saturate(${S.sa}%) grayscale(${S.gray ? 1 : 0})`; x.save(); x.translate(W / 2, H / 2); x.rotate(S.rot * Math.PI / 180); x.scale(S.fx ? -1 : 1, S.fy ? -1 : 1); x.drawImage(bm, -bm.width / 2, -bm.height / 2); x.restore();
      const k = Math.min(1, 720 / W); view.width = Math.round(W * k); view.height = Math.round(H * k); S.k = view.width / W; paint();
    }
    function paint() {
      const v = view.getContext('2d'); v.clearRect(0, 0, view.width, view.height); v.drawImage(work, 0, 0, view.width, view.height);
      if (S.crop) { const { x, y, w, h: hh } = S.crop; v.fillStyle = 'rgba(0,0,0,.55)'; v.fillRect(0, 0, view.width, y); v.fillRect(0, y + hh, view.width, view.height - y - hh); v.fillRect(0, y, x, hh); v.fillRect(x + w, y, view.width - x - w, hh); v.strokeStyle = '#fff'; v.lineWidth = 2; v.strokeRect(x, y, w, hh); }
    }
    let d0 = null; const pt = e => { const r = view.getBoundingClientRect(); return [Math.max(0, Math.min(view.width, (e.clientX - r.left) * view.width / r.width)), Math.max(0, Math.min(view.height, (e.clientY - r.top) * view.height / r.height))]; };
    view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); d0 = pt(e); S.crop = null; });
    view.addEventListener('pointermove', e => { if (!d0) return; let [x, y] = pt(e), w = x - d0[0], hh = y - d0[1]; if (S.asp) { const s = Math.max(Math.abs(w), Math.abs(hh) * S.asp); w = Math.sign(w || 1) * s; hh = Math.sign(hh || 1) * s / S.asp; } const nx = Math.min(d0[0], d0[0] + w), ny = Math.min(d0[1], d0[1] + hh); S.crop = { x: Math.max(0, nx), y: Math.max(0, ny), w: Math.min(Math.abs(w), view.width - Math.max(0, nx)), h: Math.min(Math.abs(hh), view.height - Math.max(0, ny)) }; paint(); });
    const end = () => { d0 = null; if (S.crop && (S.crop.w < 8 || S.crop.h < 8)) { S.crop = null; paint(); } }; view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
    S.export = () => { const c = S.crop, k = S.k, sx = c ? c.x / k : 0, sy = c ? c.y / k : 0, sw = c ? c.w / k : work.width, sh = c ? c.h / k : work.height, o = document.createElement('canvas'); o.width = Math.round(sw); o.height = Math.round(sh); o.getContext('2d').drawImage(work, sx, sy, sw, sh, 0, 0, o.width, o.height); return o; };
    const sl = (k, label, mn, mx) => ctl(label, h('input', { type: 'range', min: mn, max: mx, value: S[k], oninput: e => { S[k] = +e.target.value; render(); } }));
    root.replaceChildren(h('div', { class: 'qr-form' }, bar(pill('↺ Rotate left', () => { S.rot = (S.rot + 270) % 360; S.crop = null; render(); }), pill('↻ Rotate right', () => { S.rot = (S.rot + 90) % 360; S.crop = null; render(); }), pill('↔ Flip H', () => { S.fx = !S.fx; render(); }), pill('↕ Flip V', () => { S.fy = !S.fy; render(); }), pill('Reset crop', () => { S.crop = null; paint(); }),
      h('select', { style: 'width:auto', onchange: e => { S.asp = +e.target.value; S.crop = null; paint(); } }, ...[[0, 'Free crop'], [1, '1:1'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [3 / 4, '3:4 portrait'], [9 / 16, '9:16 story']].map(([v, l]) => h('option', { value: v }, l)))),
      h('p', { class: 'help' }, 'Drag on the image to choose the crop area.'), view, h('div', { class: 'row2' }, sl('br', 'Brightness', 40, 180), sl('co', 'Contrast', 40, 180), sl('sa', 'Saturation', 0, 200), h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => { S.gray = e.target.checked; render(); } }), 'Black & white')))); render();
  },
  async run({ files, opts, state: S }) { const c = S.export(), mime = IMG_MIME[opts.fmt], blob = await canvasBlob(c, mime, opts.q / 100); return [{ name: baseName(files[0].name) + '-edited.' + (opts.fmt === 'jpeg' ? 'jpg' : opts.fmt), blob }]; },
},
SA({
  id: 'hash-generator', name: 'Hash & Checksum Generator', cat: 'utility', icon: '#️⃣',
  desc: 'Calculate SHA-1, SHA-256, SHA-384 and SHA-512 of text or any file — and verify a download against its published checksum.',
  async ui(ctx, root) {
    const inp = area({ placeholder: 'Type text, or choose a file…', style: 'min-height:110px', oninput: () => calc(new TextEncoder().encode(inp.value)) }), res = h('div'), cmp = h('input', { type: 'text', placeholder: 'Paste an expected hash to compare', oninput: check }), ok = h('div', { class: 'sub' }); let hashes = {};
    async function calc(bytes) { hashes = {}; res.replaceChildren(); for (const a of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) { const d = await crypto.subtle.digest(a, bytes); hashes[a] = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); res.append(h('div', { class: 'scanres', style: 'margin:6px 0' }, h('div', { class: 'sub' }, a), h('div', { style: 'font-family:ui-monospace,Consolas,monospace;font-size:.82rem' }, hashes[a]), copyBtn(() => hashes[a]))); } check(); }
    function check() { const v = cmp.value.trim().toLowerCase(); if (!v) { ok.textContent = ''; return; } const m = Object.entries(hashes).find(([, x]) => x === v); ok.textContent = m ? `✔ Match (${m[0]})` : '✖ No match'; ok.style.color = m ? 'var(--ok)' : 'var(--err)'; }
    const file = h('input', { type: 'file', onchange: async e => { const f = e.target.files[0]; if (f) { inp.value = ''; res.textContent = 'Calculating…'; await calc(new Uint8Array(await f.arrayBuffer())); } } });
    root.replaceChildren(h('div', { class: 'qr-form' }, inp, bar(file), res, cmp, ok)); calc(new Uint8Array());
  },
}),
SA({
  id: 'lorem-ipsum', name: 'Lorem Ipsum Generator', cat: 'utility', icon: '📃',
  desc: 'Placeholder text for mock-ups: choose paragraphs, sentences or words and copy it.',
  async ui(ctx, root) {
    const W = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
    const o = { n: 3, unit: 'paragraphs', start: true }, out = area({ readonly: true, style: 'min-height:260px' }), rnd = n => Math.floor(Math.random() * n);
    const sent = () => { const l = 8 + rnd(10), s = Array.from({ length: l }, () => W[rnd(W.length)]).join(' '); return s[0].toUpperCase() + s.slice(1) + '.'; }, para = () => Array.from({ length: 4 + rnd(4) }, sent).join(' ');
    function gen() { const n = Math.max(1, Math.min(200, +o.n || 1)); let t = o.unit === 'paragraphs' ? Array.from({ length: n }, para).join('\n\n') : o.unit === 'sentences' ? Array.from({ length: n }, sent).join(' ') : Array.from({ length: n }, () => W[rnd(W.length)]).join(' '); if (o.start) t = 'Lorem ipsum dolor sit amet, ' + t.charAt(0).toLowerCase() + t.slice(1); out.value = t; }
    root.replaceChildren(h('div', { class: 'qr-form' }, h('div', { class: 'row2' }, ctl('Amount', h('input', { type: 'number', value: 3, min: 1, max: 200, oninput: e => { o.n = e.target.value; gen(); } })), ctl('Unit', h('select', { onchange: e => { o.unit = e.target.value; gen(); } }, ...['paragraphs', 'sentences', 'words'].map(v => h('option', { value: v }, v))))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: e => { o.start = e.target.checked; gen(); } }), 'Start with “Lorem ipsum dolor sit amet…”'), out, bar(pill('🔄 Regenerate', gen), copyBtn(() => out.value)))); gen();
  },
})
);
