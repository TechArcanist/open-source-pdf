# Open Source PDF

Free, private PDF tools that run **entirely in your browser** — no uploads, no sign-up, no limits, no watermarks.
A static site (plain HTML/CSS/JS, no build step) that you can host on GitHub Pages.

## Tools (101)

| Category | Tools |
|---|---|
| **AI (free, on-device)** | **AI Writing Assistant** (summarize, simplify, rewrite, grammar, key points, action items) · **Ask Your PDF** (semantic search + extractive or written answers with page sources) · **AI Translator** (15+ languages, Opus-MT) · **AI Background Remover** (RMBG) · **AI Speech to Text** (Whisper, SRT/VTT, microphone) · **Auto-Redact Personal Data** (regex + AI name/org/place detection) |
| **Pro tools** | **Document Scanner** (camera with **auto-capture**, or photos · scan modes: document, **book** (splits a spread into two pages), **ID/business card** (front + back on one sheet), whiteboard, receipt · automatic page-edge detection with draggable corners · 10 filters · brightness/contrast · **erase-marks brush** · **copy text (OCR)** · rotate · output shapes A4/Letter/card/square · multi-page reorder · PDF/JPG export · optional searchable OCR) · **Digital Signature** (real PKCS#7 certificate signatures with your .p12/.pfx or a generated self-signed certificate) · **Verify PDF signatures** (document unchanged? who signed?) · **Handwriting to Text** (TrOCR) · **Compress before/after comparison** · **Interface in 8 languages** (English, Español, Français, Deutsch, Português, हिन्दी, العربية, 中文 — site shell, categories and common buttons) |
| **Newest** | **Sign PDF** (draw / type / upload, click to place, initials on every page, dates) · **Crop PDF** (draw the area) · **Add bookmarks / table of contents** · **Add links** (auto-link URLs & e-mails, phrase → URL/page) · **Create fillable form** · **Extract table** (draw a box → Excel/CSV) · **PDF viewer** (search, zoom, night mode) · **Document scanner** (4-corner perspective fix → PDF) · **EPUB ⇄ PDF** · **Invoice/receipt data extractor** · **AI image alt-text** · **Edit existing text** in the visual editor · **“Keep going”**: send any PDF result straight into another tool · remembered settings · Ctrl+Enter to run |
| **Organize** | Merge · Split · Split by file size · Remove / Extract pages · Remove blank pages · Organize (drag & drop thumbnails) · Rotate · Crop · Reverse · Resize · Multiple pages per sheet · Insert PDF into PDF · Alternate & Mix (front/back scans) · Split pages in half (book scans) · Make booklet · Add margins / note space |
| **Optimize** | Compress (light / medium / strong / target size) · Repair · OCR (16 languages) · Grayscale · Scan cleanup & night mode · Flatten forms · Edit metadata |
| **Convert to PDF** | Image (incl. SVG) · Scan (camera) · Text · Word · Excel/CSV · HTML · Markdown |
| **Convert from PDF** | JPG · PNG · Text · Markdown · Word · Excel · PowerPoint · HTML · Extract images · Extract attachments |
| **Edit & Annotate** | Visual editor · Fill PDF form · Sign · Page numbers · Bates numbering · Header & footer · Watermark · Stamps (APPROVED, DRAFT…) · QR code · Highlight text by keyword · Redact |
| **Analyze & Extract** | Compare PDFs (text diff + visual overlay) · PDF info & inspector · Search in PDF · Offline summary & keywords |
| **Security** | Protect · Unlock · Sanitize (strip metadata, JavaScript, attachments, comments) |
| **Text & Office** | Word & character counter · Case converter · Text compare (diff) · JSON formatter & JSON/CSV/YAML converter · Text cleaner & line tools · Encoder/decoder (Base64, URL, HTML, hex) · Password generator · Read aloud (text-to-speech, PDF too) · Markdown editor (live preview → PDF/HTML) · **Invoice generator** · **Resume / CV maker** · Spreadsheet converter (CSV/XLSX/ODS/JSON/HTML) · Word to text/HTML/Markdown |
| **QR, Barcode & Images** | (also: Crop/rotate/adjust image · Hash & checksum generator · Lorem ipsum) |
| **QR, Barcode & Images (details)** | **QR Code Generator** (link, text, Wi-Fi, contact, email, SMS, WhatsApp, location · colours, dots/rounded styles, logo · PNG/SVG/PDF) · QR Scanner (image or live camera) · Barcode Generator (Code 128, EAN, UPC…) · Signature Maker (transparent PNG) · Compress / Resize / Convert images (batch) |

Interface: consistent SVG icon set, category sidebar, **Ctrl/⌘ + K command palette**, favourites ★ and recently-used tools, sticky action bar, light/dark themes, fully responsive.

Extras: **batch mode** (drop many files on any single-file tool), **installable & offline** (PWA — works without a connection after first use), light/dark theme, paste-to-upload, `/` to search.

## GitHub cloud (optional, free, private)

Each person can connect **their own private GitHub repository**. The site still has no server and never sees anyone's files.

- **Save to GitHub** on every result (and *Save all*), stored as `open-source-pdf/files/<date>/<name>`
- **Open from GitHub** under every drop zone, and an **“Open in…”** menu in the Cloud panel to send a saved file straight into any tool
- **Share links**: a secret Gist in the sharer's own GitHub holds the file (up to ~7 MB); anyone with the `#share=` link can open, preview, download or open it in a tool. Needs the app's **Gists: Read and write** account permission (or a token with Gists access)
- **Settings sync** across devices: favourites, recent tools, saved tool options, theme and language (`open-source-pdf/settings.json`)
- Files up to 100 MB (GitHub's limit); saving never overwrites — a second `merged.pdf` the same day becomes `merged (2).pdf`

**Connecting with a token (works immediately, no setup):** create a private repository, then a
[fine-grained token](https://github.com/settings/personal-access-tokens/new) limited to that one repository with
**Contents: Read and write**, and paste it into the Cloud panel. The token is kept only in that browser and sent only to `api.github.com`.

**“Sign in with GitHub” button (optional, same design as NotePad Studio):**
1. Create a GitHub App (Settings → Developer settings → GitHub Apps): Callback URL = your site address, *Request user authorization (OAuth) during installation* on, Repository permissions → **Contents: Read and write**, no webhook.
2. Deploy `netlify/functions/gh-auth.mjs` on Netlify and set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `ALLOWED_ORIGINS` (your site address).
3. In `js/cloud.js` fill `GH_APP` (slug + client ID), `AUTH_URL` (the function URL) and `SIGNIN_HOSTS`.

## Deploy on GitHub Pages

1. Create a new GitHub repository and push this folder to it:
   ```bash
   git init
   git add .
   git commit -m "Open Source PDF"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
2. In the repo go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
3. After a minute your site is live at `https://<you>.github.io/<repo>/`. The “GitHub” link in the header points back to the repo automatically.

## Run locally

Any static server works (ES features used need a modern browser):

```bash
python -m http.server 8080
# open http://localhost:8080
```

## How it works

| Library | Used for |
|---|---|
| [pdf-lib](https://pdf-lib.js.org/) | create / modify PDFs (merge, split, stamp, rotate, crop…) |
| [PDF.js](https://mozilla.github.io/pdf.js/) | render pages, extract text and images |
| [Tesseract.js](https://tesseract.projectnaptha.com/) | OCR |
| [pdf-lib-plus-encrypt](https://www.npmjs.com/package/pdf-lib-plus-encrypt) | password encryption |
| [JSZip](https://stuk.github.io/jszip/) | ZIP downloads, .docx writer |
| [mammoth.js](https://github.com/mwilliamson/mammoth.js) | Word → HTML |
| [html2canvas](https://html2canvas.hertzen.com/) | HTML → image-based PDF |
| [SheetJS](https://sheetjs.com/) | Excel / CSV read & write |
| [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) | PowerPoint export |
| [Transformers.js](https://huggingface.co/docs/transformers.js) | on-device AI (Qwen2.5-0.5B, MiniLM, DistilBERT, Opus-MT, RMBG-1.4, Whisper, BERT-NER) |
| [node-forge](https://github.com/digitalbazaar/forge) | PKCS#7 / PKCS#12 / X.509 for digital signatures |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | QR codes |
| [jsQR](https://github.com/cozmo/jsQR) | QR scanning |
| [JsBarcode](https://github.com/lindell/JsBarcode) | barcodes |

Libraries are loaded lazily from the jsDelivr CDN the first time a tool needs them. To make the site fully self-hosted/offline, download those files into a `vendor/` folder and change the URLs in `js/core.js` (`LIBS`).

```
index.html     page shell
css/style.css  theme (light/dark)
js/core.js     helpers: library loader, page ranges, PDF.js text extraction, HTML→PDF…
js/tools.js    core tools — each is one object: { id, name, desc, cat, fields[], run(ctx) }
js/tools2.js   advanced tools (compare, Bates, forms, QR, booklet, summarize…)
js/tools3.js   QR/barcode generator & scanner, signature maker, image tools
js/tools4.js   text & office tools (counter, JSON, invoice, resume, markdown, TTS…)
js/tools5.js   on-device AI tools (Transformers.js) + image edit, hash, lorem
js/tools6.js   visual tools (sign, crop, forms, tables), bookmarks, links, viewer, EPUB, data extraction
js/tools7.js   Adobe-Scan-style scanner, digital signatures + verification, handwriting OCR
js/i18n.js     interface translations
js/icons.js    SVG icon set + tool→icon mapping
js/cloud.js    GitHub cloud: save/open files, settings sync (token or Sign in with GitHub)
netlify/       optional sign-in helper for the “Sign in with GitHub” button
sw.js          service worker (offline support)
js/app.js      router, home grid, upload/options/results UI
```

### Add a tool

Append an object to the `TOOLS` array in `js/tools.js` or `js/tools2.js`:

```js
{
  id: 'my-tool', name: 'My Tool', cat: 'edit', icon: '✨', accept: '.pdf',
  desc: 'What it does.',
  fields: [{ key: 'pages', label: 'Pages', type: 'text', default: 'all' }],
  async run({ files, opts, progress }) {
    const doc = await loadDoc(files[0]);
    // ...modify doc...
    return [{ name: 'out.pdf', blob: pdfBlob(await doc.save()) }];
  },
}
```

## About the AI tools

All AI features run **in your browser** with open models via Transformers.js — no server, no API key, no account. Models are downloaded once from the Hugging Face hub (25 MB – ~0.8 GB depending on the tool) and cached by the browser. Your text, audio, images and PDFs are never uploaded.

Be realistic about quality: these are *small* models. Translation (Opus-MT), search, background removal, speech-to-text and name detection are solid; the 0.5B writing model is useful for grammar, summaries and key points but can make mistakes or hallucinate, so always check the cited sources and results. WebGPU (recent Chrome/Edge) makes the writing model fast; other browsers fall back to slower CPU mode.

## Known limitations (honest notes)

- Compress *medium/strong* and Redact re-render pages as images, so text is no longer selectable (run OCR afterwards to restore it). Grayscale and Unlock also re-render pages but keep a hidden, searchable text layer.
- PDF → Word/Excel/HTML extract text and simple layout; complex multi-column designs may need clean-up. Scanned PDFs need OCR first.
- Word/Excel/HTML → PDF has an *image-based* mode (exact look) and a *print* mode (selectable text via the browser's “Save as PDF”).
- Searchable-PDF OCR output supports Latin-script languages; other scripts export as text.
- Not included: PDF/A conversion and PowerPoint → PDF.
- **Digital Signature**: signatures are standard PKCS#7 (adbe.pkcs7.detached) and are verified by this site's own checker, but they have not been tested in Adobe Acrobat. A self-signed certificate proves the file is unchanged, not who you are — readers will show the signer as unverified. Use a certificate from a trusted authority for legally recognised signatures. Signing re-saves the file, so earlier signatures in it are invalidated. “Sign PDF” / “Edit PDF” still just place a visible signature image.
- **Scanner**: automatic edge detection works best with a lighter/darker page on a contrasting surface; otherwise drag the corners.
- **Handwriting**: reads neat, single-line handwriting in English; messy or cursive-connected writing and non-English scripts will be unreliable.
- **Translation of the interface** covers the site shell, categories and common buttons; tool names and descriptions stay in English (use your browser's page translation for those).
- “Edit existing text” covers the old text with the page background and types the new text in a standard font — it does not edit the original font data.

## Credits

Made by **[Tech Arcanist](https://techarcanist.com)** — Lavitra Sahu.

## License

MIT — see [LICENSE](LICENSE).
