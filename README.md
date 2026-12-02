# Open Source PDF

Free, private PDF tools that run **entirely in your browser** — no uploads, no sign-up, no limits, no watermarks.
A static site (plain HTML/CSS/JS, no build step) that you can host on GitHub Pages.

## Tools (39)

| Category | Tools |
|---|---|
| **Organize** | Merge · Split · Remove pages · Extract pages · Organize (drag & drop thumbnails, rotate, blank pages) · Rotate · Crop · Reverse · Resize page size · Multiple pages per sheet |
| **Optimize** | Compress (light / medium / strong) · Repair · OCR (searchable PDF or text, 16 languages) · Grayscale · Flatten forms · Edit metadata |
| **Convert to PDF** | Image → PDF · Scan → PDF (camera) · Text → PDF · Word → PDF · Excel/CSV → PDF · HTML → PDF · Markdown → PDF |
| **Convert from PDF** | PDF → JPG · PNG · Text · Word (.docx) · Excel (.xlsx) · PowerPoint (.pptx) · HTML · Extract embedded images |
| **Edit & Annotate** | Visual editor (text, highlight, whiteout, redact, draw, images, signature) · Sign · Page numbers · Header & footer · Watermark (text/image, tiled) · Permanent redaction by keyword |
| **Security** | Protect (password + permissions) · Unlock |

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

Libraries are loaded lazily from the jsDelivr CDN the first time a tool needs them. To make the site fully self-hosted/offline, download those files into a `vendor/` folder and change the URLs in `js/core.js` (`LIBS`).

```
index.html     page shell
css/style.css  theme (light/dark)
js/core.js     helpers: library loader, page ranges, PDF.js text extraction, HTML→PDF…
js/tools.js    every tool is one object: { id, name, desc, cat, fields[], run(ctx) }
js/app.js      router, home grid, upload/options/results UI
```

### Add a tool

Append an object to the `TOOLS` array in `js/tools.js`:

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

## Known limitations (honest notes)

- Compress *medium/strong* and Redact re-render pages as images, so text is no longer selectable (run OCR afterwards to restore it). Grayscale and Unlock also re-render pages but keep a hidden, searchable text layer.
- PDF → Word/Excel/HTML extract text and simple layout; complex multi-column designs may need clean-up. Scanned PDFs need OCR first.
- Word/Excel/HTML → PDF has an *image-based* mode (exact look) and a *print* mode (selectable text via the browser's “Save as PDF”).
- Searchable-PDF OCR output supports Latin-script languages; other scripts export as text.
- Not included (can't be done reliably client-side): PDF/A conversion, PowerPoint → PDF, digital certificate signatures.

## License

MIT — see [LICENSE](LICENSE).
