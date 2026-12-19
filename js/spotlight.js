import { formatBytes, isImageFile, showToast, trackEvent } from './utils.js';
import { handoffFiles } from './handoff.js';

const COMMANDS = [
  {
    id: 'images-to-pdf',
    title: 'Images to PDF',
    desc: 'Attach photos, drag to reorder pages, rotate & export PDF',
    kicker: 'Documents',
    keywords: 'jpg png webp photo scan pictures convert pdf reorder',
    action: (nav) => nav('images-to-pdf'),
  },
  {
    id: 'pdf-studio',
    title: 'PDF Studio — Merge, Split, Reverse & PDF → Images',
    desc: 'Combine PDFs, reorder/reverse pages, odd/even ranges, extract text or export PNG/JPG',
    kicker: 'Documents',
    keywords: 'merge combine join split extract pages odd even reverse delete rotate pdf to images png jpg webp text',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-org')?.click();
    },
  },
  {
    id: 'pdf-inspect-scrub',
    title: 'PDF Inspector, Word Counter, Scrub Metadata & Blanks',
    desc: 'Inspect PDF dimensions/words/metadata, strip hidden metadata & delete blank pages',
    kicker: 'Documents',
    keywords: 'pdf inspector word counter size analyzer remove metadata strip author title delete blank pages',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-inspect')?.click();
    },
  },
  {
    id: 'pdf-bates-flatten',
    title: 'PDF Headers, Bates Numbering, Flatten & Interleave',
    desc: 'Add legal Bates stamps/headers/footers, flatten forms & interleave duplex scans',
    kicker: 'Documents',
    keywords: 'pdf header footer bates numbering legal stamp flatten anti edit interleave duplex scanner',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-stamp')?.click();
    },
  },
  {
    id: 'pdf-nup-text',
    title: 'PDF N-Up (2-Up / 4-Up), Resize, Margins & Text → PDF',
    desc: 'Pack 2-up/4-up sheets, resize to A4/Letter, add binding margins or convert plain text to PDF',
    kicker: 'Documents',
    keywords: 'pdf n-up 2-up 4-up resize a4 letter margins binding text to pdf',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-layout')?.click();
    },
  },
  {
    id: 'office-excel-to-pdf',
    title: 'Excel (.xlsx / .xls / .csv) → PDF Converter',
    desc: 'Convert multi-sheet spreadsheets locally to clean A4/Letter vector PDF, CSV, or JSON',
    kicker: 'Documents',
    keywords: 'xlsx xls excel spreadsheet csv to pdf convert table landscape portrait sheet',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="excel"]')?.click();
    },
  },
  {
    id: 'office-word-to-pdf',
    title: 'Word (.docx) → PDF, Markdown & Text Converter',
    desc: 'Convert Word .docx headings, lists, tables & images to crisp local PDF or Markdown',
    kicker: 'Documents',
    keywords: 'word docx to pdf markdown txt convert document offline local',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="word"]')?.click();
    },
  },
  {
    id: 'office-pdf-to-word-excel',
    title: 'PDF → Word (.docx) & PDF → Excel (.xlsx)',
    desc: 'Reconstruct editable Word documents or aligned Excel tables from PDF text layers locally',
    kicker: 'Documents',
    keywords: 'pdf to word docx pdf to excel xlsx extract table convert editable',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="pdf2off"]')?.click();
    },
  },
  {
    id: 'office-html-to-pdf',
    title: 'HTML → PDF Converter (Sandboxed Local Preview)',
    desc: 'Paste or drop .html pages/receipts and export clean A4/Letter PDF completely offline',
    kicker: 'Documents',
    keywords: 'html webpage htm to pdf convert print receipt report offline',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="html"]')?.click();
    },
  },
  {
    id: 'office-md-to-word',
    title: 'Markdown (.md) → Word (.docx), PDF & EPUB',
    desc: 'Turn Markdown from Notion, GitHub, or AI chats into real formatted Word .docx, PDF or .epub locally',
    kicker: 'Documents',
    keywords: 'markdown md to word docx pdf epub convert chatgpt claude notion github offline',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="md2doc"]')?.click();
    },
  },
  {
    id: 'office-data-to-excel',
    title: 'CSV / TSV / JSON → Formatted Excel (.xlsx)',
    desc: 'Convert CSV or JSON arrays into styled UTF-8 .xlsx workbooks with frozen navy headers locally',
    kicker: 'Documents',
    keywords: 'csv json tsv to excel xlsx spreadsheet workbook convert table offline',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="data2xl"]')?.click();
    },
  },
  {
    id: 'office-epub-converter',
    title: 'EPUB E-Book ↔ PDF, Markdown & Text',
    desc: 'Extract DRM-free .epub chapters to PDF/Markdown or package Markdown into an .epub e-book',
    kicker: 'Documents',
    keywords: 'epub ebook kindle kobo to pdf markdown txt convert book offline',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="epub"]')?.click();
    },
  },
  {
    id: 'office-eml-vcf',
    title: 'Email (.eml) → PDF & Contacts (.vcf vCard) → Excel / CSV',
    desc: 'Archive .eml emails to clean PDFs or export phone .vcf vCard contacts to Excel & CSV locally',
    kicker: 'Documents',
    keywords: 'eml email to pdf archive vcf vcard contacts to csv excel xlsx iphone outlook offline',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="eml"]')?.click();
    },
  },
  {
    id: 'office-svg-to-png',
    title: 'SVG → High-DPI PNG / JPG / WebP (1× / 2× / 4×)',
    desc: 'Rasterize one or more .svg vector logos & diagrams at crisp Retina scale or custom pixel width',
    kicker: 'Images',
    keywords: 'svg to png jpg webp rasterize vector logo icon retina 2x 4x batch zip offline',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-office')?.click();
      document.querySelector('#off-mode-bar [data-off-mode="svg"]')?.click();
    },
  },
  {
    id: 'file-vault',
    title: 'File Vault — AES-256 Encrypt & Decrypt',
    desc: 'Lock any file with a password (.sacvault) + generate strong passphrases locally',
    kicker: 'Security',
    keywords: 'encrypt decrypt lock unlock password vault aes256 aes-256 passphrase secure protect',
    action: (nav) => nav('file-vault'),
  },
  {
    id: 'data-studio',
    title: 'Data Studio — JSON, CSV & Diff Checker',
    desc: 'Format/validate JSON, convert CSV ↔ JSON with table preview & compare diffs',
    kicker: 'Data',
    keywords: 'json format minify sort validate csv table convert diff compare text code',
    action: (nav) => nav('data-studio'),
  },
  {
    id: 'dev-studio',
    title: 'Dev Studio — 130+ Developer Utilities',
    desc: 'Encoders, Base/ASCII/Unicode, JWT/TOTP/SSH Keys, Regex, SHA/Hex, cURL/HTTP, SQL/Schema, Case, CIDR/IPv6, Git, Playground & Dev Assets',
    kicker: 'Developer',
    keywords: 'base64 url html hex binary base32 ascii octal codepoint number base unicode table rot13 morse encode decode jwt hs256 totp 2fa rsa ssh keypair regex split sha1 sha256 sha384 sha512 hash hex viewer uuid uuid7 nanoid secret unix timestamp',
    action: (nav) => nav('dev-studio'),
  },
  {
    id: 'compress-pdf',
    title: 'Compress PDF (Fit Under 2 MB / 500 KB)',
    desc: 'Target-size MB/KB solver for government portals, Lossless & Custom DPI',
    kicker: 'Compression',
    keywords: 'shrink reduce size mb kb 2mb 1mb 5mb 500kb target government portal visa email limit grayscale',
    action: (nav) => {
      nav('compress-studio');
      document.getElementById('comp-tab-pdf')?.click();
    },
  },
  {
    id: 'redact-studio',
    title: 'Redact Studio — Permanent Blackout & Blur',
    desc: 'Permanently hide SSNs, account numbers & faces on PDFs or photos',
    kicker: 'Privacy',
    keywords: 'redact hide black out censor ssn bank privacy flatten blur pixelate',
    action: (nav) => nav('redact-studio'),
  },
  {
    id: 'pdf-sign',
    title: 'PDF Sign, Watermark & Page Numbers',
    desc: 'Draw or type a signature, drag onto any page, add date & watermarks',
    kicker: 'Documents',
    keywords: 'sign signature contract form stamp date confidential draft page numbers',
    action: (nav) => nav('pdf-sign'),
  },
  {
    id: 'pdf-reader',
    title: 'PDF Reader (Night Mode)',
    desc: 'High-DPI viewer with thumbnails, zoom, shortcuts & Night Mode',
    kicker: 'Viewer',
    keywords: 'read view open pdf dark night zoom',
    action: (nav) => nav('pdf-reader'),
  },
  {
    id: 'image-optimizer',
    title: 'Image Studio — Optimize, Convert (incl. HEIC) & EXIF Stripper',
    desc: 'Convert iPhone HEIC/HEIF, WebP, JPEG & PNG, Visually Lossless preset, KB cap & remove GPS metadata',
    kicker: 'Images',
    keywords: 'compress photo resize webp jpg png heic heif iphone convert exif gps metadata strip kb',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-opt')?.click();
    },
  },
  {
    id: 'image-heic-convert',
    title: 'HEIC / HEIF to JPG, PNG & WebP (iPhone Photos)',
    desc: 'Decode Apple iPhone .heic photos locally in RAM and batch-export to JPG, PNG, WebP or PDF',
    kicker: 'Images',
    keywords: 'heic heif iphone ios apple photo to jpg jpeg png webp convert offline local',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-opt')?.click();
      const fmt = document.getElementById('opt-format');
      if (fmt) {
        fmt.value = 'image/jpeg';
        fmt.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },
  },
  {
    id: 'image-filters-palette',
    title: 'Image Filters, Effects, Circle Crop & Palette',
    desc: '20+ filters (duotone, sepia, pixel art, sketch, halftone, vignette), rotate/flip & color extractor',
    kicker: 'Images',
    keywords: 'image filter effects grayscale sepia invert duotone blur sharpen vignette grain posterize threshold emboss edge sketch pixel art halftone rounded corners circle crop border palette color extractor compare',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-fx')?.click();
    },
  },
  {
    id: 'image-mockups-meme',
    title: 'Device Mockups (macOS/Phone), Watermark & Meme',
    desc: 'Frame screenshots in macOS, Browser, Phone or Laptop mockups, or add watermarks & meme text',
    kicker: 'Images',
    keywords: 'device mockup macos window browser phone laptop frame screenshot studio meme generator caption watermark',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-mock')?.click();
    },
  },
  {
    id: 'image-stitch-cutout',
    title: 'Screenshot Stitcher, Grid Splitter & BG Remover',
    desc: 'Stitch screenshots vertical/horizontal, split 3×3 grids to ZIP, remove white/green-screen BG',
    kicker: 'Images',
    keywords: 'stitch combine screenshots contact sheet split image grid 3x3 instagram remove background white green screen chroma key signature extractor transparent png',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-stitch')?.click();
    },
  },
  {
    id: 'image-inspect-ascii',
    title: 'Image Inspector, Color Blindness & ASCII Art',
    desc: 'Inspect dimensions & EXIF markers, simulate Protanopia/Deuteranopia & convert image to ASCII',
    kicker: 'Images',
    keywords: 'image inspector dimensions exif metadata color blindness simulator protanopia deuteranopia tritanopia image to ascii art',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-inspect')?.click();
    },
  },
  {
    id: 'audio-studio',
    title: 'Audio & Video Lab — Extract, Trim, MP3 / WAV',
    desc: 'Pull audio from MP4/MOV/WebM videos, trim on waveform, export MP3/WAV',
    kicker: 'Media',
    keywords: 'mp3 wav mp4 video extract audio convert music voice trim fade',
    action: (nav) => {
      nav('audio-studio');
      document.getElementById('aud-tab-trim')?.click();
    },
  },
  {
    id: 'audio-fx-joiner',
    title: 'Audio FX (Speed, Volume, Reverse, Normalize) & Joiner',
    desc: 'Change speed/pitch, reverse, normalize peak, trim silence & merge audio tracks to WAV',
    kicker: 'Media',
    keywords: 'audio speed pitch volume reverse normalize remove silence join merge concatenate spectrogram wav',
    action: (nav) => {
      nav('audio-studio');
      document.getElementById('aud-tab-fx')?.click();
    },
  },
  {
    id: 'audio-synth-metronome',
    title: 'Tone Generator, White/Pink Noise, Binaural & Metronome',
    desc: 'Synthesize sine/square/saw waves, binaural alpha beats, focus noise, BPM metronome & DTMF',
    kicker: 'Media',
    keywords: 'tone generator frequency sweep white noise pink noise brown noise binaural beats metronome bpm dtmf keypad',
    action: (nav) => {
      nav('audio-studio');
      document.getElementById('aud-tab-synth')?.click();
    },
  },
  {
    id: 'video-frames-gif',
    title: 'Video Frame Extractor, Thumbnail Sheet & Animated GIF Maker',
    desc: 'Inspect video resolution/duration, capture HD PNG frames, 6-frame sheets & encode GIF89a',
    kicker: 'Media',
    keywords: 'video inspector frames capture screenshot thumbnail contact sheet gif maker animated gif89a',
    action: (nav) => {
      nav('audio-studio');
      document.getElementById('aud-tab-video')?.click();
    },
  },
  {
    id: 'qr-studio',
    title: 'QR Code, Printable Wi-Fi Cards & Utilities Studio',
    desc: 'Vector SVG/PNG QR codes and minimalist printable guest Wi-Fi PDF cards',
    kicker: 'Utilities',
    keywords: 'qr code wifi guest network card svg png print scan',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-qr')?.click();
    },
  },
  {
    id: 'util-barcodes-random',
    title: 'Barcodes (Code128 / EAN-13 / UPC), QR Scanner & Randomizers',
    desc: 'Generate vector barcodes, scan QR/barcodes via image or camera, vCard QR & randomizers',
    kicker: 'Utilities',
    keywords: 'barcode code128 ean13 ean upc sku qr scanner camera decode vcard contact random number dice roller picker color',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-code')?.click();
    },
  },
  {
    id: 'img-social-presets',
    title: 'Social Media Image Resizer (Instagram, X, LinkedIn, YouTube)',
    desc: 'Exact-size cover crop or blurred-backdrop export for 9 social platform presets',
    kicker: 'Images',
    keywords: 'social image resizer instagram post story reels twitter x header linkedin banner youtube thumbnail avatar',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-mock')?.click();
    },
  },
  {
    id: 'pdf-booklet-compare',
    title: 'PDF Booklet (Saddle-Stitch) & PDF Text Diff Compare',
    desc: 'Impose double-sided saddle-stitch print booklets or compare text across two PDFs',
    kicker: 'Documents',
    keywords: 'pdf booklet saddle stitch imposition print compare pdf diff differences text',
    action: (nav) => {
      nav('pdf-studio');
      document.getElementById('pdf-tab-layout')?.click();
    },
  },
  {
    id: 'data-csv-charts',
    title: 'CSV Vector Chart Maker (Bar, Line, Donut) & Dedupe',
    desc: 'Plot SVG charts straight from CSV data, deduplicate rows & convert CSV to TSV',
    kicker: 'Data',
    keywords: 'csv chart bar line donut graph plot svg dedupe duplicate rows tsv cleaner',
    action: (nav) => {
      nav('data-studio');
      document.getElementById('data-tab-csv')?.click();
    },
  },
  {
    id: 'file-batch-rename-font',
    title: 'Batch Rename (ZIP), Duplicate File Finder & Font Inspector',
    desc: 'Detect exact SHA-256 duplicate files, batch-rename to ZIP & preview .ttf/.otf/.woff2 fonts',
    kicker: 'Compression',
    keywords: 'batch rename zip duplicate files sha256 finder font inspector ttf otf woff2 preview',
    action: (nav) => {
      nav('compress-studio');
      document.getElementById('comp-tab-unzip')?.click();
    },
  },
  {
    id: 'student-gpa-final',
    title: 'GPA Calculator & Final Exam Score Needed',
    desc: 'US 4.0, German 1.0–5.0, weighted % averages & required final exam score calculator',
    kicker: 'Students',
    keywords: 'gpa grade final exam score needed calculator student university college ects german',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-unit')?.click();
    },
  },
  {
    id: 'student-flashcards-ics',
    title: 'Study Flashcards Flip Deck & Calendar (.ics) Invite Maker',
    desc: 'Local study flip cards alongside Pomodoro timer + universal Apple/Google/Outlook .ics invites',
    kicker: 'Students',
    keywords: 'flashcards study quiz flip deck anki revision calendar ics invite event schedule meeting',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-time')?.click();
    },
  },
  {
    id: 'student-citations-bibtex',
    title: 'Citation & BibTeX Generator (APA 7 · MLA 9 · Chicago · IEEE)',
    desc: 'Format academic citations & download .bib references right beside LaTeX Studio',
    kicker: 'Students',
    keywords: 'citation bibliography apa mla chicago ieee bibtex academic paper reference essay',
    action: (nav) => {
      nav('data-studio');
      document.getElementById('data-tab-latex')?.click();
    },
  },
  {
    id: 'accountant-sepa-timesheet',
    title: 'IBAN Validator, SEPA EPC Payment QR, Timesheet & Amortization',
    desc: 'ISO 7064 Mod-97 IBAN check, EU GiroCode QR, billable hours → invoice & loan/depreciation CSV',
    kicker: 'Accounting',
    keywords: 'iban validator mod97 sepa epc qr girocode payment timesheet hours overtime loan amortization depreciation accountant',
    action: (nav) => nav('invoice-studio'),
  },
  {
    id: 'accountant-bank-csv',
    title: 'Private Bank / Expense CSV Cashflow Analyzer',
    desc: '100% local inflows, outflows, net cashflow, monthly totals & duplicate charge detector',
    kicker: 'Accounting',
    keywords: 'bank statement csv analyzer cashflow expense ledger reconcile duplicate charges accounting bookkeeping',
    action: (nav) => {
      nav('data-studio');
      document.getElementById('data-tab-csv')?.click();
    },
  },
  {
    id: 'everyday-passport-photo',
    title: 'Passport, Visa & Student ID Photo Maker (4×6 Print Sheet)',
    desc: 'Biometric EU 35×45mm, US 2×2in & Canada ID photo cropper + 300-DPI 4×6 printable sheet',
    kicker: 'Images',
    keywords: 'passport photo visa id student biometric 35x45 2x2 print sheet 4x6 schengen',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-mock')?.click();
    },
  },
  {
    id: 'everyday-ats-cv',
    title: 'ATS-Friendly Resume / CV Builder (Free A4 PDF)',
    desc: 'Minimalist single-column A4 resume PDF with local auto-save and zero watermarks',
    kicker: 'Career',
    keywords: 'resume cv builder ats friendly job application free pdf career',
    action: (nav) => nav('invoice-studio'),
  },
  {
    id: 'util-units-math',
    title: 'Unit Converter, Statistics, Math, Quadratic & Roman',
    desc: 'Convert Length/Weight/Temp/Speed/Area/Volume/Bytes, Stats/Percentiles, Prime/GCD & Roman',
    kicker: 'Utilities',
    keywords: 'unit converter length weight temperature celsius fahrenheit speed area volume bytes statistics mean median std dev percentile prime gcd lcm factorial quadratic roman numerals number to words',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-unit')?.click();
    },
  },
  {
    id: 'util-finance-health',
    title: 'Loan / Mortgage, Compound Interest, Tip, BMI & Pace',
    desc: 'EMI/Mortgage, Compound Interest, Rule of 72, CAGR, Bill Split, BMI, BMR/Calories, Age & Pace',
    kicker: 'Utilities',
    keywords: 'loan emi mortgage compound simple interest rule of 72 cagr inflation tip split bill bmi calorie bmr age running pace calculator',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-fin')?.click();
    },
  },
  {
    id: 'util-date-clock-timers',
    title: 'Date Diff, Working Days, World Clock & Pomodoro',
    desc: 'Calculate date difference & weekdays, ISO week, 9-zone World Clock, Stopwatch & Pomodoro',
    kicker: 'Utilities',
    keywords: 'date difference working days add days iso week world clock timezone stopwatch lap countdown pomodoro timer',
    action: (nav) => {
      nav('qr-studio');
      document.getElementById('util-tab-time')?.click();
    },
  },
  {
    id: 'lossless-zip',
    title: 'Lossless ZIP Archive (Level 9)',
    desc: 'Pack any files bit-for-bit losslessly into a clean ZIP archive',
    kicker: 'Compression',
    keywords: 'zip archive compress bundle deflate lossless',
    action: (nav) => {
      nav('compress-studio');
      document.getElementById('comp-tab-zip')?.click();
    },
  },
  {
    id: 'inspect-unzip',
    title: 'Inspect & Unzip Archive',
    desc: 'Browse files inside any .zip locally and extract individual items',
    kicker: 'Compression',
    keywords: 'unzip extract open zip inspect archive',
    action: (nav) => {
      nav('compress-studio');
      document.getElementById('comp-tab-unzip')?.click();
    },
  },
  {
    id: 'ocr-studio',
    title: 'OCR Studio — Image & Scanned PDF to Text',
    desc: 'Extract copyable text from screenshots, receipts & scanned PDFs offline',
    kicker: 'Media',
    keywords: 'ocr extract text image to text scan pdf receipt tesseract copy text',
    action: (nav) => nav('ocr-studio'),
  },
  {
    id: 'invoice-studio',
    title: 'Business Docs (Invoice, Quote, PO) & Finance Calculators',
    desc: 'A4 Invoices, Receipts, Quotes, POs, Packing Slips + Margin, Break-Even, Rate, ROI & VAT calcs',
    kicker: 'Documents',
    keywords: 'invoice receipt quote purchase order proforma packing slip credit note expense report billing pdf profit margin markup break even freelance rate roi roas vat discount',
    action: (nav) => nav('invoice-studio'),
  },
  {
    id: 'screen-recorder',
    title: 'Screen, Webcam & Mic Recorder + Photo Booth',
    desc: 'Record screen, tab, webcam, or voice memo & snap local webcam PNG photos with zero uploads',
    kicker: 'Media',
    keywords: 'screen record recorder webcam camera photo snapshot video capture mic voice memo loom webm',
    action: (nav) => nav('screen-recorder'),
  },
  {
    id: 'markdown-studio',
    title: 'Markdown Studio → HTML / PDF',
    desc: 'Live split-pane Markdown writer with HTML & Print PDF export',
    kicker: 'Data',
    keywords: 'markdown md preview editor html pdf writer readme',
    action: (nav) => {
      nav('data-studio');
      document.getElementById('data-tab-md')?.click();
    },
  },
  {
    id: 'latex-studio',
    title: 'LaTeX IDE & Document Studio (KaTeX)',
    desc: 'Offline LaTeX IDE with syntax highlighting, IntelliSense autocomplete, formatter, linter & student templates',
    kicker: 'Data',
    keywords: 'latex ide tex math equation formula katex overleaf autocomplete formatter linter lab report homework paper pdf',
    action: (nav) => {
      nav('data-studio');
      document.getElementById('data-tab-latex')?.click();
    },
  },
  {
    id: 'word-to-latex',
    title: 'Word (.docx), Google Docs & PDF → LaTeX Converter',
    desc: 'Convert Word files (with equations & tables), pasted Google Docs, or PDFs into clean LaTeX + Visual Table Builder',
    kicker: 'Students',
    keywords: 'word docx to latex google docs paste pdf to latex converter omml equation visual table builder student',
    action: (nav) => {
      nav('data-studio');
      document.getElementById('data-tab-latex')?.click();
      setTimeout(() => document.getElementById('data-latex-import-host')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    },
  },
  {
    id: 'dev-auth-keys',
    title: 'JWT Sign/Inspect, TOTP 2FA & RSA / SSH Keypair',
    desc: 'Decode & sign HS256 JWTs, generate 6-digit TOTP codes & Web Crypto RSA/ECDSA/SSH keys',
    kicker: 'Developer',
    keywords: 'jwt decode sign verify hs256 totp 2fa authenticator rsa ecdsa ssh keypair pem public private key',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-jwt')?.click();
    },
  },
  {
    id: 'dev-http-curl',
    title: 'URL Cleaner, cURL / HTTPie, Live Fetch & User-Agent',
    desc: 'Strip utm_/fbclid trackers, build queries, convert cURL/HTTPie, test fetch() & parse UA',
    kicker: 'Developer',
    keywords: 'url parser strip tracking utm fbclid gclid query string builder curl fetch axios httpie http client headers status code mime type user agent browser info',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-http')?.click();
    },
  },
  {
    id: 'dev-code-sql',
    title: 'SQL / HTML / XML / CSS, JSON Schema & SQL INSERT',
    desc: 'Format/minify SQL/HTML/XML/CSS, CSV/JSON → SQL INSERT, SQL IN(), JSON → TypeScript & Schema',
    kicker: 'Developer',
    keywords: 'sql format minify insert in clause csv to sql json to sql typescript schema escape unescape flatten unflatten jsonpath html xml css beautify',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-code')?.click();
    },
  },
  {
    id: 'dev-text-case',
    title: 'Text, 12 Case Converters, Fancy Unicode & X Thread Splitter',
    desc: 'camelCase, snake_case, 9 fancy Unicode fonts, Find/Replace, Lorem Ipsum, Social Counters & Thread Splitter',
    kicker: 'Developer',
    keywords: 'case converter camelcase snakecase kebabcase fancy text bold italic cursive bubble upside down small caps find replace lorem ipsum hashtags mentions social character counter twitter x thread splitter',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-text')?.click();
    },
  },
  {
    id: 'dev-net-unix',
    title: 'CIDR Split, IPv4/IPv6, chmod, SemVer & Key Inspector',
    desc: 'Subnet/CIDR splitter, IP range → CIDR, IPv6 expand/compress, chmod 755, SemVer & keyboard tester',
    kicker: 'Developer',
    keywords: 'cidr subnet splitter ipv4 range ipv6 expand compress netmask broadcast chmod unix permissions 755 semver version compare keyboard keycode event inspector',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-net')?.click();
    },
  },
  {
    id: 'color-cron',
    title: 'CSS Studio (Gradients, Glass, Shadows, SVG) & WCAG Contrast',
    desc: 'Gradients, Glassmorphism, Shadows, Blobs, Patterns, Color Harmonies, Type Scale, SVG Optimizer & Cron',
    kicker: 'Design',
    keywords: 'color contrast wcag palette harmony gradient glassmorphism box shadow text shadow blob border radius css pattern neubrutalism type scale svg optimizer svg to png px to rem clamp cron',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-color')?.click();
    },
  },
  {
    id: 'dev-git-mock',
    title: 'Git Helpers (.gitignore, Commits) & Mock Data (JSON/CSV/SQL)',
    desc: 'Generate .gitignore, conventional commits, branch slugs, GitHub URLs & realistic mock rows',
    kicker: 'Developer',
    keywords: 'git gitignore conventional commit branch name github url parser cheat sheet mock data json csv sql fake generator',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-git')?.click();
    },
  },
  {
    id: 'dev-playground',
    title: 'Live HTML / CSS / JS Playground & HTML → PDF',
    desc: 'Run sandboxed HTML/CSS/JS with console capture, download .html or print to PDF',
    kicker: 'Developer',
    keywords: 'html css js javascript playground sandbox live preview console html to pdf',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-play')?.click();
    },
  },
  {
    id: 'dev-assets',
    title: 'Code-to-Image, Favicon (.ico), OG Image & Sprite Sheet',
    desc: 'Code PNG screenshots, 1200×630 OG cards, placeholders, favicon.ico/App Icon ZIP, Image→Base64 & sprites',
    kicker: 'Developer',
    keywords: 'code to image carbon ray screenshot favicon ico app icon zip og image meta social placeholder svg png image to base64 data uri sprite sheet css',
    action: (nav) => {
      nav('dev-studio');
      document.getElementById('dev-tab-assets')?.click();
    },
  },
  {
    id: 'data-diagram',
    title: 'Diagram & Flowchart Studio (Flowchart, Sequence & Mind Map → SVG / PNG)',
    desc: 'Draw offline architecture diagrams, flowcharts, sequence diagrams & mind maps with 1-click LaTeX figure export',
    kicker: 'Data & Dev',
    keywords: 'diagram flowchart mermaid sequence mindmap architecture svg png chart graph lr td offline lucidchart miro',
    action: (nav) => {
      nav('data-studio', true, 'diagram');
    },
  },
  {
    id: 'data-whiteboard',
    title: 'Freeform Whiteboard & System Design Simulator (Infinite Canvas)',
    desc: 'Apple-style infinite canvas with shapes, bound arrows, sticky notes, AWS templates & live RPS traffic simulation',
    kicker: 'Data & Dev',
    keywords: 'whiteboard drawer freeform canvas draw sketch excalidraw miro system design simulate traffic rps failover sticky notes',
    action: (nav) => {
      nav('whiteboard');
    },
  },
  {
    id: 'data-map-3d',
    title: '3D Map Print Studio (Terrain, Buildings & Roads → .STL)',
    desc: 'Select any city block or mountain on a map and export a slicer-ready watertight binary .STL / .OBJ for 3D printing',
    kicker: 'Data & Dev',
    keywords: '3d map print stl terrain elevation buildings roads water osm bambu prusa cura heightmap obj topography',
    action: (nav) => {
      nav('map-3d');
    },
  },
  {
    id: 'ui-surface-liquid-clear',
    title: 'Surface: Liquid Glass · Clear (Optical Crystal)',
    desc: 'Ultra-clear floating Apple Liquid Glass chrome with live edge lensing (Light & Dark)',
    kicker: 'Appearance',
    keywords: 'liquid glass clear crystal optical refraction lens modern apple ios26 tahoe surface theme',
    action: () => {
      window.__snSetSurface?.('liquid-clear');
    },
  },
  {
    id: 'ui-surface-liquid-tinted',
    title: 'Surface: Liquid Glass · Tinted (Balanced)',
    desc: 'Balanced refractive floating Liquid Glass chrome with crisp content legibility',
    kicker: 'Appearance',
    keywords: 'liquid glass tinted translucent floating refractive surface theme',
    action: () => {
      window.__snSetSurface?.('liquid-tinted');
    },
  },
  {
    id: 'ui-surface-frosted',
    title: 'Surface: Frosted Glass (Aurora Modern)',
    desc: 'Soft frosted translucent cards over static ambient aurora mesh (Light & Dark)',
    kicker: 'Appearance',
    keywords: 'frosted glass blur aurora modern translucent surface theme',
    action: () => {
      window.__snSetSurface?.('glass');
    },
  },
  {
    id: 'ui-surface-classic',
    title: 'Surface: Classic Crisp (Fastest · Zero Blur)',
    desc: 'Turn off glass effects for maximum performance and zero blur overhead',
    kicker: 'Appearance',
    keywords: 'classic crisp off disable glass blur performance fast surface theme',
    action: () => {
      window.__snSetSurface?.('classic');
    },
  },
  {
    id: 'ui-toggle-theme',
    title: 'Toggle Dark / Light Appearance',
    desc: 'Switch between Dark Mode and Light Mode instantly (persisted locally)',
    kicker: 'Appearance',
    keywords: 'dark mode light mode theme appearance night day color scheme',
    action: () => {
      document.getElementById('theme-toggle')?.click();
    },
  },
  {
    id: 'recipe-safe-id',
    title: 'Recipe: Safe ID Share (Redact → Strip EXIF → Compress <2 MB)',
    desc: 'Step 1: Permanently black out sensitive ID numbers in Redact Studio, then chain straight to Compress Studio',
    kicker: '⚡ Recipe',
    keywords: 'recipe workflow safe id passport bank statement redact strip exif compress privacy',
    action: (nav) => {
      nav('redact-studio');
      showToast('Recipe: 1) Redact sensitive info → 2) Click "Compress Under 2 MB →"');
    },
  },
  {
    id: 'recipe-job-pack',
    title: 'Recipe: Job Application Pack (ATS CV PDF → Merge → Compress <2 MB)',
    desc: 'Build a clean ATS A4 Resume PDF, then combine with cover letter & shrink for job portals',
    kicker: '⚡ Recipe',
    keywords: 'recipe workflow job application cv resume cover letter merge compress portal',
    action: (nav) => {
      nav('invoice-studio');
      setTimeout(() => document.getElementById('cv-export-pdf')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
      showToast('Recipe: 1) Export ATS CV PDF → 2) Merge & Compress under 2 MB');
    },
  },
  {
    id: 'recipe-photo-latex',
    title: 'Recipe: Photo / Scan → LaTeX Notes (OCR → LaTeX IDE)',
    desc: 'Extract text from textbook photos or scanned PDFs in OCR Studio, then click → LaTeX IDE',
    kicker: '⚡ Recipe',
    keywords: 'recipe workflow photo scan textbook notes ocr to latex ide student',
    action: (nav) => {
      nav('ocr-studio');
      showToast('Recipe: 1) Extract text locally → 2) Click "→ LaTeX IDE" in output toolbar');
    },
  },
  {
    id: 'recipe-sign-lock',
    title: 'Recipe: Sign & Lock Contract (Fill & Sign PDF → AES-256 Vault)',
    desc: 'Fill checkboxes/text & sign any PDF contract, then click "Encrypt in Vault (AES-256) →"',
    kicker: '⚡ Recipe',
    keywords: 'recipe workflow sign contract form fill checkbox encrypt aes 256 vault secure',
    action: (nav) => {
      nav('pdf-sign');
      showToast('Recipe: 1) Click-to-fill & sign PDF → 2) Click "Encrypt in Vault (AES-256) →"');
    },
  },
  {
    id: 'contact',
    title: 'Contact & Request a Studio',
    desc: 'Report a bug, request a local tool, or reach @eaybee_tahir on X / email',
    kicker: 'Contact',
    keywords: 'contact email bug report feedback feature request twitter x github help support',
    action: (nav) => nav('contact'),
  },
  {
    id: 'toggle-theme',
    title: 'Toggle Dark / Light Appearance',
    desc: 'Switch Sac-Norad between Apple Light and Dark mode',
    kicker: 'Appearance',
    keywords: 'dark light theme night mode appearance',
    action: () => document.getElementById('theme-toggle')?.click(),
  },
];

// =========================================================================
// Raycast-Style Instant Inline Answers (Math, Units, Generators, Hex Color)
// 100% safe recursive-descent parser — ZERO eval() / Function().
// =========================================================================
function escapeSpotlightHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function evalSafeMath(raw) {
  let s = String(raw || '').trim();
  const explicit = s.startsWith('=');
  if (explicit) s = s.slice(1).trim();
  if (!s || s.length > 120) return null;

  // Support natural "20% of 450" shorthand
  s = s.replace(/(\d+(?:\.\d+)?)\s*%\s+of\s+(-?\d+(?:\.\d+)?)/gi, '(($1)/100)*($2)');

  // Require an operator or math function unless prefixed with '='
  if (!explicit && !/[+\-*/^%]|\b(?:sqrt|abs|sin|cos|tan|log|ln|exp|round|floor|ceil)\s*\(/i.test(s)) {
    return null;
  }

  // Must start like a math expression
  if (!/^[0-9.(+\-]|^(?:pi|e|sqrt|abs|sin|cos|tan|log|ln|exp|round|floor|ceil)\b/i.test(s)) {
    return null;
  }

  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      while (i < s.length && /[0-9.]/.test(s[i])) i += 1;
      const num = Number(s.slice(start, i));
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'num', val: num });
      continue;
    }
    if (/[a-z]/i.test(ch)) {
      const start = i;
      while (i < s.length && /[a-z]/i.test(s[i])) i += 1;
      tokens.push({ type: 'id', val: s.slice(start, i).toLowerCase() });
      continue;
    }
    if ('+-*/%^()'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i += 1;
      continue;
    }
    return null;
  }

  if (!tokens.length) return null;
  let pos = 0;
  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  const FUNCS = {
    sqrt: Math.sqrt,
    abs: Math.abs,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    log: Math.log10,
    ln: Math.log,
    exp: Math.exp,
  };

  function parseExpr() {
    let val = parseTerm();
    while (peek()?.type === 'op' && (peek().val === '+' || peek().val === '-')) {
      const op = consume().val;
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm() {
    let val = parsePower();
    while (peek()?.type === 'op' && (peek().val === '*' || peek().val === '/' || peek().val === '%')) {
      const op = consume().val;
      const rhs = parsePower();
      if (op === '*') val *= rhs;
      else if (op === '/') val = rhs === 0 ? NaN : val / rhs;
      else val = rhs === 0 ? NaN : val % rhs;
    }
    return val;
  }

  function parsePower() {
    let base = parseUnary();
    if (peek()?.type === 'op' && peek().val === '^') {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().val === '+' || peek().val === '-')) {
      const op = consume().val;
      const v = parseUnary();
      return op === '-' ? -v : v;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return NaN;
    if (tok.type === 'num') {
      consume();
      return tok.val;
    }
    if (tok.type === 'id') {
      consume();
      if (tok.val === 'pi') return Math.PI;
      if (tok.val === 'e') return Math.E;
      if (FUNCS[tok.val] && peek()?.type === 'op' && peek().val === '(') {
        consume();
        const arg = parseExpr();
        if (peek()?.type !== 'op' || peek().val !== ')') return NaN;
        consume();
        return FUNCS[tok.val](arg);
      }
      return NaN;
    }
    if (tok.type === 'op' && tok.val === '(') {
      consume();
      const inner = parseExpr();
      if (peek()?.type !== 'op' || peek().val !== ')') return NaN;
      consume();
      return inner;
    }
    return NaN;
  }

  const result = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(result)) return null;

  const clean = Number(result.toPrecision(12));
  const formatted = Math.abs(clean) >= 1e9 || (Math.abs(clean) > 0 && Math.abs(clean) < 1e-6)
    ? clean.toExponential(6)
    : clean.toLocaleString(undefined, { maximumFractionDigits: 8 });
  return {
    id: 'instant-math',
    badge: 'Instant Math',
    title: `= ${formatted}`,
    desc: `${s} · Press Enter to copy ${clean}`,
    copyValue: String(clean),
  };
}

function evalUnitConversion(raw) {
  const m = String(raw || '')
    .trim()
    .match(/^([+-]?\d+(?:\.\d+)?)\s*(°?[a-z]+)\s+(?:to|in)\s+(°?[a-z]+)$/i);
  if (!m) return null;

  const val = Number(m[1]);
  const from = m[2].toLowerCase().replace(/^°/, '');
  const to = m[3].toLowerCase().replace(/^°/, '');
  if (!Number.isFinite(val)) return null;

  // Temperature
  const tempUnits = new Set(['c', 'f', 'k']);
  if (tempUnits.has(from) && tempUnits.has(to)) {
    let c = val;
    if (from === 'f') c = (val - 32) * (5 / 9);
    else if (from === 'k') c = val - 273.15;
    let out = c;
    if (to === 'f') out = c * (9 / 5) + 32;
    else if (to === 'k') out = c + 273.15;
    const rounded = Number(out.toFixed(4));
    const sym = to === 'k' ? 'K' : `°${to.toUpperCase()}`;
    return {
      id: 'instant-unit',
      badge: 'Unit Convert',
      title: `${rounded} ${sym}`,
      desc: `${val} ${from === 'k' ? 'K' : `°${from.toUpperCase()}`} = ${rounded} ${sym} · Enter to copy`,
      copyValue: `${rounded} ${sym}`,
    };
  }

  const GROUPS = [
    { km: 1000, m: 1, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
    { kg: 1000, g: 1, mg: 0.001, lb: 453.59237, lbs: 453.59237, oz: 28.349523125 },
    { b: 1, kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 },
    { l: 1, ml: 0.001, gal: 3.785411784, cup: 0.2365882365, floz: 0.0295735296 },
    { kmh: 1 / 3.6, kph: 1 / 3.6, mph: 0.44704, ms: 1, kn: 0.514444 },
  ];

  for (const grp of GROUPS) {
    if (grp[from] !== undefined && grp[to] !== undefined) {
      const out = (val * grp[from]) / grp[to];
      const rounded = Number(out.toPrecision(8));
      const pretty = Number(out.toFixed(Math.abs(out) >= 100 ? 2 : 4));
      const labelTo = to === 'lbs' ? 'lb' : to;
      return {
        id: 'instant-unit',
        badge: 'Unit Convert',
        title: `${pretty} ${labelTo}`,
        desc: `${val} ${from} = ${rounded} ${labelTo} · Press Enter to copy`,
        copyValue: `${rounded} ${labelTo}`,
      };
    }
  }
  return null;
}

function makeInstantUuid() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function makeInstantPassword(len = 20) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}

function evalHexColor(raw) {
  const m = String(raw || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let hex = m[1].toLowerCase();
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);

  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const hslStr = `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  return {
    id: 'instant-color',
    badge: 'Color',
    title: `#${hex.toUpperCase()}  ·  ${rgbStr}`,
    desc: `${hslStr} · Press Enter to copy ${rgbStr}`,
    copyValue: rgbStr,
    swatchColor: `#${hex}`,
  };
}

function evalUnixTimestamp(raw) {
  const s = String(raw || '').trim();
  if (!/^\d{10}(\d{3})?$/.test(s)) return null;
  const n = Number(s);
  const ms = s.length === 13 ? n : n * 1000;
  // Reasonable date range: 1990-01-01 to 2100-01-01
  if (ms < 631152000000 || ms > 4102444800000) return null;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const iso = d.toISOString();
  let local = '';
  try {
    local = d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
  } catch {
    local = d.toUTCString();
  }
  return {
    id: 'instant-epoch',
    badge: 'Unix Date',
    title: iso,
    desc: `Local: ${local} · Press Enter to copy ISO 8601`,
    copyValue: iso,
  };
}

function fuzzyMatchScore(token, text) {
  if (!token) return 0;
  const idx = text.indexOf(token);
  if (idx >= 0) return idx === 0 ? 100 : 70;
  // Subsequence fuzzy match (e.g., "ltx" -> "latex", "cmprs" -> "compress")
  if (token.length < 2) return 0;
  let ti = 0;
  let consecutive = 0;
  let maxConsec = 0;
  for (let i = 0; i < text.length && ti < token.length; i++) {
    if (text[i] === token[ti]) {
      ti++;
      consecutive++;
      if (consecutive > maxConsec) maxConsec = consecutive;
    } else {
      consecutive = 0;
    }
  }
  if (ti < token.length) return 0;
  return 20 + maxConsec * 6;
}

function computeSpotlightInstants(rawQuery) {
  const q = String(rawQuery || '').trim();
  if (!q) return [];
  const lower = q.toLowerCase();
  const out = [];

  const color = evalHexColor(q);
  if (color) out.push(color);

  const epoch = evalUnixTimestamp(q);
  if (epoch) out.push(epoch);

  const unit = evalUnitConversion(q);
  if (unit) out.push(unit);

  const math = evalSafeMath(q);
  if (math) out.push(math);

  if (lower === 'uuid' || lower === 'guid') {
    const id = makeInstantUuid();
    out.push({
      id: 'instant-uuid',
      badge: 'Instant UUID',
      title: id,
      desc: 'CSPRNG UUID v4 generated locally · Press Enter to copy',
      copyValue: id,
    });
  } else if (lower === 'pass' || lower === 'password' || lower === 'pwd') {
    const pw = makeInstantPassword(20);
    out.push({
      id: 'instant-pass',
      badge: 'Instant Password',
      title: pw,
      desc: '20-char CSPRNG local password · Press Enter to copy',
      copyValue: pw,
    });
  } else if (lower === 'now' || lower === 'epoch' || lower === 'timestamp') {
    const now = new Date();
    const sec = Math.floor(now.getTime() / 1000);
    out.push({
      id: 'instant-now',
      badge: 'Unix Epoch',
      title: String(sec),
      desc: `${now.toISOString()} · Press Enter to copy epoch`,
      copyValue: String(sec),
    });
  }

  return out;
}

export function initSpotlightAndUniversalDrop(navigate) {
  // =========================================================================
  // 1. Cmd/Ctrl+K Spotlight Launcher
  // =========================================================================
  const triggerBtn = document.getElementById('spotlight-trigger');
  const modal = document.getElementById('spotlight-modal');
  const input = document.getElementById('spotlight-input');
  const listEl = document.getElementById('spotlight-list');

  let filtered = [...COMMANDS];
  let activeIdx = 0;

  function openSpotlight() {
    modal.classList.remove('hidden');
    input.value = '';
    activeIdx = 0;
    renderCommands('');
    setTimeout(() => input.focus(), 10);
  }

  function closeSpotlight() {
    modal.classList.add('hidden');
  }

  function makeInstantCommand(item) {
    return {
      id: item.id,
      title: item.title,
      desc: item.desc,
      kicker: item.badge,
      isInstant: true,
      swatchColor: item.swatchColor || null,
      action: async () => {
        try {
          await navigator.clipboard.writeText(item.copyValue);
          showToast(`Copied ${item.copyValue}`);
        } catch {
          showToast(`Result: ${item.copyValue}`);
        }
      },
    };
  }

  function getOrderedDefaultCommands() {
    let pinned = [];
    let recent = [];
    try {
      const p = JSON.parse(localStorage.getItem('sac-norad-pinned-v1') || '[]');
      if (Array.isArray(p)) pinned = p;
      const r = JSON.parse(localStorage.getItem('sac-norad-recent-studios') || '[]');
      if (Array.isArray(r)) recent = r;
    } catch {}
    if (!pinned.length && !recent.length) return [...COMMANDS];

    const routeToCmdId = {
      'images-to-pdf': 'images-to-pdf',
      'pdf-studio': 'pdf-studio',
      'compress-studio': 'compress-pdf',
      'redact-studio': 'redact-pdf',
      'file-vault': 'file-vault',
      'pdf-sign': 'pdf-sign',
      'pdf-reader': 'pdf-reader',
      'invoice-studio': 'invoice-studio',
      'image-optimizer': 'image-optimizer',
      'audio-studio': 'audio-studio',
      'screen-recorder': 'screen-recorder',
      'ocr-studio': 'ocr-studio',
      'qr-studio': 'qr-studio',
      'data-studio': 'data-studio',
      'dev-studio': 'dev-studio',
    };
    const byId = new Map(COMMANDS.map((c) => [c.id, c]));
    const boosted = [];
    const seen = new Set();

    pinned.forEach((r) => {
      const cmd = byId.get(routeToCmdId[r] || r);
      if (cmd && !seen.has(cmd.id)) {
        seen.add(cmd.id);
        boosted.push({ ...cmd, kicker: '★ Pinned' });
      }
    });
    recent.forEach((r) => {
      const cmd = byId.get(routeToCmdId[r] || r);
      if (cmd && !seen.has(cmd.id)) {
        seen.add(cmd.id);
        boosted.push({ ...cmd, kicker: 'Recent' });
      }
    });
    COMMANDS.forEach((c) => {
      if (!seen.has(c.id)) boosted.push(c);
    });
    return boosted;
  }

  function renderCommands(query, scrollActive = false) {
    const q = (query || '').trim().toLowerCase();
    const instants = computeSpotlightInstants(query).map(makeInstantCommand);
    let matches;
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      const scored = [];
      COMMANDS.forEach((c, origIdx) => {
        const titleLow = c.title.toLowerCase();
        const hay = `${titleLow} ${c.desc} ${c.kicker} ${c.keywords}`.toLowerCase();
        const compact = hay.replace(/\s+/g, '');
        let total = 0;
        for (const tok of tokens) {
          if (titleLow.includes(tok)) {
            total += 140;
          } else if (hay.includes(tok) || compact.includes(tok)) {
            total += 80;
          } else {
            const fz = Math.max(fuzzyMatchScore(tok, titleLow), fuzzyMatchScore(tok, compact));
            if (fz <= 0) {
              total = 0;
              break;
            }
            total += fz;
          }
        }
        if (total > 0) scored.push({ cmd: c, score: total, origIdx });
      });
      scored.sort((a, b) => b.score - a.score || a.origIdx - b.origIdx);
      matches = scored.map((s) => s.cmd);
    } else {
      matches = getOrderedDefaultCommands();
    }

    filtered = [...instants, ...matches];

    if (activeIdx >= filtered.length) activeIdx = 0;
    listEl.innerHTML = '';

    if (!filtered.length) {
      listEl.innerHTML =
        '<div class="spotlight-empty">No matching tools — try “latex”, “= 42*18”, “100 km to mi”, “uuid”, “1700000000”, or “#0071e3”.</div>';
      return;
    }

    filtered.forEach((cmd, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spotlight-item${cmd.isInstant ? ' spotlight-instant' : ''} ${idx === activeIdx ? 'active' : ''}`;
      const swatchHtml = cmd.swatchColor
        ? `<span class="spotlight-swatch" style="background:${escapeSpotlightHtml(cmd.swatchColor)};" aria-hidden="true"></span>`
        : '';
      btn.innerHTML = `
        <div class="spotlight-item-main">
          ${swatchHtml}
          <div>
            <div class="spotlight-item-title">${escapeSpotlightHtml(cmd.title)}</div>
            <div class="spotlight-item-desc">${escapeSpotlightHtml(cmd.desc)}</div>
          </div>
        </div>
        <span class="format-chip${cmd.isInstant ? ' instant-chip' : ''}">${escapeSpotlightHtml(cmd.kicker)}</span>
      `;
      btn.addEventListener('mouseenter', () => {
        activeIdx = idx;
        listEl.querySelectorAll('.spotlight-item').forEach((el, i) => {
          el.classList.toggle('active', i === activeIdx);
        });
      });
      btn.addEventListener('click', () => runCommand(cmd));
      listEl.appendChild(btn);
    });

    if (scrollActive) {
      listEl.querySelector('.spotlight-item.active')?.scrollIntoView({ block: 'nearest' });
    }
  }

  function runCommand(cmd) {
    closeSpotlight();
    cmd.action(navigate);
    trackEvent('spotlight_launch', { cmd: cmd.id });
  }

  if (triggerBtn) triggerBtn.addEventListener('click', openSpotlight);
  document.getElementById('hero-explore-spotlight')?.addEventListener('click', openSpotlight);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeSpotlight();
  });

  input.addEventListener('input', () => {
    activeIdx = 0;
    renderCommands(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSpotlight();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx + 1) % filtered.length;
        renderCommands(input.value, true);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        renderCommands(input.value, true);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIdx]) runCommand(filtered[activeIdx]);
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.classList.contains('hidden')) openSpotlight();
      else closeSpotlight();
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      if (modal.classList.contains('hidden')) {
        e.preventDefault();
        openSpotlight();
      }
    } else if (e.key === 'Escape') {
      if (!modal.classList.contains('hidden')) closeSpotlight();
      closeQuickPick();
    }
  });

  // =========================================================================
  // 2. Smart "Drop Anything Anywhere" + Quick Action Picker + Clipboard Paste
  // =========================================================================
  const universalZone = document.getElementById('universal-dropzone');
  const universalInput = document.getElementById('universal-input');
  const globalOverlay = document.getElementById('global-drop-overlay');
  const pickModal = document.getElementById('quickpick-modal');
  const pickTitle = document.getElementById('quickpick-title');
  const pickSub = document.getElementById('quickpick-sub');
  const pickActions = document.getElementById('quickpick-actions');
  const pickCancel = document.getElementById('quickpick-cancel');

  function closeQuickPick() {
    if (pickModal) pickModal.classList.add('hidden');
  }

  if (pickCancel) pickCancel.addEventListener('click', closeQuickPick);
  if (pickModal) {
    pickModal.addEventListener('click', (e) => {
      if (e.target === pickModal) closeQuickPick();
    });
  }

  function showQuickPick(title, subtitle, choices) {
    pickTitle.textContent = title;
    pickSub.textContent = subtitle;
    pickActions.innerHTML = '';
    choices.forEach((choice) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quickpick-choice';
      btn.innerHTML = `
        <div>
          <div class="spotlight-item-title">${choice.label}</div>
          <div class="spotlight-item-desc">${choice.desc}</div>
        </div>
        <span style="color:var(--accent);font-weight:600;">→</span>
      `;
      btn.addEventListener('click', () => {
        closeQuickPick();
        choice.onSelect();
      });
      pickActions.appendChild(btn);
    });
    pickModal.classList.remove('hidden');
  }

  function handleSmartFiles(fileList, source = 'universal-drop') {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;

    const allPdf = files.every((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    const allImg = files.every((f) => isImageFile(f));
    const singleMedia =
      files.length === 1 && (files[0].type.startsWith('audio/') || files[0].type.startsWith('video/'));
    const singleZip =
      files.length === 1 && (files[0].name.toLowerCase().endsWith('.zip') || files[0].type.includes('zip'));
    const singleVault =
      files.length === 1 && files[0].name.toLowerCase().endsWith('.sacvault');
    const singleOfficeSpreadsheet =
      files.length === 1 && /\.(xlsx|xls)$/i.test(files[0].name);
    const singleHtml =
      files.length === 1 && /\.(html|htm)$/i.test(files[0].name);
    const singleExtraOffice =
      files.length === 1 && /\.(epub|eml|vcf|vcard)$/i.test(files[0].name);
    const allSvg = files.every((f) => /\.svg$/i.test(f.name) || f.type === 'image/svg+xml');
    const singleDocx =
      files.length === 1 && /\.docx$/i.test(files[0].name);
    const singleData =
      files.length === 1 && /\.(json|csv|md|markdown|yaml|yml|tex|latex|bib)$/i.test(files[0].name);

    if (singleVault) {
      handoffFiles('file-vault', files, source, { tab: 'unlock' });
      return;
    }

    if (singleOfficeSpreadsheet || singleHtml || singleExtraOffice) {
      handoffFiles('pdf-studio', files, source, { tab: 'office' });
      return;
    }

    if (allSvg) {
      handoffFiles('pdf-studio', files, source, { tab: 'office', mode: 'svg' });
      return;
    }

    if (singleDocx) {
      const f = files[0];
      showQuickPick(f.name, `Word (.docx) · ${formatBytes(f.size)} — choose conversion`, [
        {
          label: 'Word (.docx) → PDF / Markdown (Office Converter)',
          desc: 'Export clean A4/Letter PDF, Markdown, or plain text locally',
          onSelect: () => handoffFiles('pdf-studio', [f], source, { tab: 'office', mode: 'word' }),
        },
        {
          label: 'Word (.docx) → LaTeX IDE (.tex)',
          desc: 'Convert headings, tables & OMML equations into editable LaTeX',
          onSelect: () => handoffFiles('data-studio', [f], source),
        },
      ]);
      return;
    }

    if (singleData) {
      handoffFiles('data-studio', files, source);
      return;
    }

    if (allPdf && files.length > 1) {
      handoffFiles('pdf-studio', files, source);
      return;
    }

    if (singleMedia) {
      handoffFiles('audio-studio', files, source);
      return;
    }

    if (singleZip) {
      handoffFiles('compress-studio', files, source, { tab: 'unzip' });
      return;
    }

    if (allPdf && files.length === 1) {
      const f = files[0];
      showQuickPick(f.name, `PDF · ${formatBytes(f.size)} — choose what to do with it`, [
        {
          label: 'Compress PDF (Fit Under Target MB / KB)',
          desc: 'Shrink to exact portal size or run lossless cleanup',
          onSelect: () => handoffFiles('compress-studio', [f], source, { tab: 'pdf' }),
        },
        {
          label: 'Redact Permanently',
          desc: 'Black out sensitive info and flatten pages so text cannot be uncovered',
          onSelect: () => handoffFiles('redact-studio', [f], source),
        },
        {
          label: 'Sign, Watermark & Page Numbers',
          desc: 'Draw or type a signature, add date stamps & watermarks',
          onSelect: () => handoffFiles('pdf-sign', [f], source),
        },
        {
          label: 'Read PDF',
          desc: 'Open in high-DPI reader with thumbnails and Night Mode',
          onSelect: () => handoffFiles('pdf-reader', [f], source),
        },
        {
          label: 'Merge, Split or Reorder Pages',
          desc: 'Open in PDF Studio to pick ranges, rotate, or split pages',
          onSelect: () => handoffFiles('pdf-studio', [f], source),
        },
        {
          label: 'PDF → Word (.docx) or Excel (.xlsx)',
          desc: 'Extract editable Word paragraphs or aligned Excel spreadsheet tables locally',
          onSelect: () => handoffFiles('pdf-studio', [f], source, { tab: 'office', mode: 'pdf2off' }),
        },
        {
          label: 'OCR → Searchable PDF & Text',
          desc: 'Extract selectable text from scanned PDFs 100% locally',
          onSelect: () => handoffFiles('ocr-studio', [f], source),
        },
        {
          label: 'Convert Text PDF → LaTeX Draft',
          desc: 'Extract structured LaTeX directly into the offline LaTeX IDE',
          onSelect: () => {
            navigate('data-studio', true, 'latex');
            setTimeout(() => document.getElementById('data-latex-import-host')?._importDocxFile?.(f), 60);
          },
        },
        {
          label: 'Encrypt with AES-256 File Vault',
          desc: 'Lock this PDF into a password-encrypted .sacvault locally',
          onSelect: () => handoffFiles('file-vault', [f], source, { tab: 'lock' }),
        },
      ]);
      return;
    }

    if (allImg) {
      const total = files.reduce((s, f) => s + f.size, 0);
      const label = files.length === 1 ? files[0].name : `${files.length} images`;
      const choices = [
        {
          label: 'Images to PDF',
          desc: 'Arrange order, rotate, choose A4/Letter/Fit & export PDF',
          onSelect: () => handoffFiles('images-to-pdf', files, source),
        },
        {
          label: 'Image Optimizer & EXIF Stripper',
          desc: 'Convert WebP/JPG/PNG, fit under KB cap & strip GPS metadata',
          onSelect: () => handoffFiles('image-optimizer', files, source),
        },
      ];
      if (files.length === 1) {
        const f = files[0];
        choices.push(
          {
            label: 'Extract Text (OCR Studio)',
            desc: 'Read text from screenshots or receipts locally in 11 languages',
            onSelect: () => handoffFiles('ocr-studio', [f], source),
          },
          {
            label: 'Passport / ID 4×6 Photo Sheet',
            desc: 'Crop US/EU/Schengen ID dimensions & build 300-DPI print sheet',
            onSelect: () => {
              navigate('image-optimizer', true, 'mock');
              setTimeout(() => {
                const inp = document.getElementById('idph-file');
                if (inp) {
                  const dt = new DataTransfer();
                  dt.items.add(f);
                  inp.files = dt.files;
                  inp.dispatchEvent(new Event('change', { bubbles: true }));
                }
              }, 60);
            },
          },
          {
            label: 'Scan QR / Barcode from Image',
            desc: 'Decode QR codes or barcodes locally without a camera',
            onSelect: () => {
              navigate('qr-studio', true, 'code');
              setTimeout(() => {
                const inp = document.getElementById('util-scan-file');
                if (inp) {
                  const dt = new DataTransfer();
                  dt.items.add(f);
                  inp.files = dt.files;
                  inp.dispatchEvent(new Event('change', { bubbles: true }));
                }
              }, 60);
            },
          },
          {
            label: 'Redact / Blur Image',
            desc: 'Permanently black out or pixelate private areas & strip EXIF',
            onSelect: () => handoffFiles('redact-studio', [f], source),
          }
        );
      }
      showQuickPick(label, `${formatBytes(total)} — choose a workspace`, choices);
      return;
    }

    // Any other files (CSV, JSON, TXT, DOCX, mixed bundle) -> Lossless ZIP Level 9
    handoffFiles('compress-studio', files, source, { tab: 'zip' });
  }

  // Overview inline universal drop bar
  if (universalZone && universalInput) {
    universalZone.addEventListener('click', () => universalInput.click());
    universalZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        universalInput.click();
      }
    });
    universalInput.addEventListener('change', () => {
      if (universalInput.files?.length) handleSmartFiles(universalInput.files, 'overview-drop');
      universalInput.value = '';
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      universalZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        universalZone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      universalZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        universalZone.classList.remove('drag-over');
      });
    });
    universalZone.addEventListener('drop', (e) => {
      if (e.dataTransfer?.files?.length) handleSmartFiles(e.dataTransfer.files, 'overview-drop');
    });
  }

  // Global window drag-and-drop overlay when dragging files outside a tool dropzone
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    if (e.target?.closest?.('.dropzone, .page-card')) return;
    dragDepth++;
    if (globalOverlay) globalOverlay.classList.remove('hidden');
  });

  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    if (!globalOverlay?.classList.contains('hidden')) e.preventDefault();
  });

  window.addEventListener('dragleave', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && globalOverlay) globalOverlay.classList.add('hidden');
  });

  window.addEventListener('drop', (e) => {
    dragDepth = 0;
    const overlayVisible = globalOverlay && !globalOverlay.classList.contains('hidden');
    if (globalOverlay) globalOverlay.classList.add('hidden');
    if (!overlayVisible) return;
    if (e.target?.closest?.('.dropzone')) return;
    e.preventDefault();
    if (e.dataTransfer?.files?.length) handleSmartFiles(e.dataTransfer.files, 'global-drop');
  });

  // Global Clipboard Paste (Ctrl+V / Cmd+V) for screenshots & copied images
  document.addEventListener('paste', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;

    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
      .map((it, i) => {
        const raw = it.getAsFile();
        if (!raw) return null;
        const ext = (raw.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
        return new File([raw], `pasted-image-${i + 1}.${ext}`, { type: raw.type });
      })
      .filter(Boolean);

    if (!imageFiles.length) return;
    e.preventDefault();

    const activeView = document.querySelector('.view.active')?.id;
    if (activeView === 'view-images-to-pdf') {
      handoffFiles('images-to-pdf', imageFiles, 'clipboard-paste');
    } else if (activeView === 'view-image-optimizer') {
      handoffFiles('image-optimizer', imageFiles, 'clipboard-paste');
    } else if (activeView === 'view-redact-studio') {
      handoffFiles('redact-studio', [imageFiles[0]], 'clipboard-paste');
    } else {
      handleSmartFiles(imageFiles, 'clipboard-paste');
    }
  });

  // Expose helper for programmatic tests
  window.__SAC_NORAD_SMART_DROP__ = (files) => handleSmartFiles(files, 'test');
}
