import { formatBytes, showToast, trackEvent } from './utils.js';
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
    title: 'Image Studio — Optimize, Convert & EXIF Stripper',
    desc: 'Convert WebP/JPEG/PNG, Visually Lossless preset, KB cap & remove GPS metadata',
    kicker: 'Images',
    keywords: 'compress photo resize webp jpg png exif gps metadata strip kb',
    action: (nav) => {
      nav('image-optimizer');
      document.getElementById('img-tab-opt')?.click();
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

  function renderCommands(query) {
    const q = (query || '').trim().toLowerCase();
    filtered = q
      ? COMMANDS.filter((c) => {
          const hay = `${c.title} ${c.desc} ${c.kicker} ${c.keywords}`.toLowerCase();
          const compact = hay.replace(/\s+/g, '');
          return q.split(/\s+/).every((tok) => hay.includes(tok) || compact.includes(tok));
        })
      : [...COMMANDS];

    if (activeIdx >= filtered.length) activeIdx = 0;
    listEl.innerHTML = '';

    if (!filtered.length) {
      listEl.innerHTML = '<div class="spotlight-empty">No matching tools — try “pdf”, “2mb”, “redact”, “wifi”, or “mp3”.</div>';
      return;
    }

    filtered.forEach((cmd, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spotlight-item ${idx === activeIdx ? 'active' : ''}`;
      btn.innerHTML = `
        <div>
          <div class="spotlight-item-title">${cmd.title}</div>
          <div class="spotlight-item-desc">${cmd.desc}</div>
        </div>
        <span class="format-chip">${cmd.kicker}</span>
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
        renderCommands(input.value);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length) {
        activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
        renderCommands(input.value);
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
    const allImg = files.every((f) => f.type.startsWith('image/'));
    const singleMedia =
      files.length === 1 && (files[0].type.startsWith('audio/') || files[0].type.startsWith('video/'));
    const singleZip =
      files.length === 1 && (files[0].name.toLowerCase().endsWith('.zip') || files[0].type.includes('zip'));
    const singleVault =
      files.length === 1 && files[0].name.toLowerCase().endsWith('.sacvault');
    const singleData =
      files.length === 1 && /\.(json|csv|md|markdown|yaml|yml|tex|latex|docx)$/i.test(files[0].name);

    if (singleVault) {
      handoffFiles('file-vault', files, source, { tab: 'unlock' });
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
        choices.push({
          label: 'Redact / Blur Image',
          desc: 'Permanently black out or pixelate private areas & strip EXIF',
          onSelect: () => handoffFiles('redact-studio', files, source),
        });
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
