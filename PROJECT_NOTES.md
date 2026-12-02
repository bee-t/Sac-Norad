# Sac-Norad — Project Handoff & Maintenance Notes

Quick reference for picking up development in any future session.

## Live Setup
- **Domain:** `https://sac-norad.net` (and `https://www.sac-norad.net`)
- **Repository:** `https://github.com/bee-t/Sac-Norad.git` (`main` branch)
- **Local Folder:** `c:\Users\abtcr\Desktop\Programs\Sac-Norad`
- **Hosting:** GitHub Pages (`main` / `/ (root)`, `CNAME` = `sac-norad.net`, Enforce HTTPS enabled)
- **DNS (Namecheap):**
  - `A` `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
  - `CNAME` `www` → `bee-t.github.io`
- **Analytics (Umami Cloud — Cookieless):**
  - Website ID: `aa63709d-91ff-4b77-9ef5-622b5053cced`
  - Scoped via `data-domains="sac-norad.net,www.sac-norad.net"` so localhost & CI never pollute stats
  - Zero-PII events via `trackEvent()` in `js/utils.js`: `tool_open`, `export_images_to_pdf`, `export_pdf_merge`, `export_pdf_split`, `export_pdf_signed`, `open_pdf_reader`, `export_optimized_images`, `export_audio`, `export_qr`, `pwa_install`

## Design System (Apple.com Aesthetic)
- **Light tokens:** `#ffffff` page, `#f5f5f7` subtle cards, `#1d1d1f` ink, `#6e6e73` secondary, `#0071e3` Apple Blue accent.
- **Dark tokens:** `#000000` page, `#111113` subtle, `#1c1c1e` elevated, `#f5f5f7` ink, `#2997ff` accent (`localStorage['sac-norad-theme']`).
- **Typography:** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif` with tight display tracking (`-0.036em`), tabular numbers, frosted sticky nav (`backdrop-filter: saturate(180%) blur(20px)`), and overflow-aware horizontal nav scrolling (`initNavScroll` in `js/app.js`).

## Architecture & Tools (100% Static, Zero Build Step — 12 Studios)
All processing runs strictly in the user's browser with zero backend or uploads:
1. **Images to PDF** (`js/tools/imagesToPdf.js`) — drag-to-reorder, rotate, A4/Letter/Fit, margins, quality (`pdf-lib`), plus one-click chaining to Sign & Compress.
2. **PDF Studio** (`js/tools/pdfStudio.js`) — merge PDFs, `pdf.js` page thumbnails, drag reorder, range selection (`1-3, 5`), rotate, single PDF, split `.zip`, and **PDF → Images** (`PNG`/`JPEG`/`WebP`, `150`/`220`/`300 DPI`).
3. **Compress Studio** (`js/tools/compressStudio.js`) — Lossless/Balanced/Compact/Custom DPI/Target Max Size (MB/KB) binary-search PDF compressor, Level 9 lossless ZIP packer, and local ZIP inspector/extractor (`pdf-lib` + `pdf.js` + `JSZip`).
4. **Redact Studio** (`js/tools/redactStudio.js`) — permanent PDF & image blackout/whiteout/pixelate flattening (`pdf.js` + `pdf-lib` + `Canvas`).
5. **PDF Sign & Watermark** (`js/tools/pdfSign.js`) — draw/type signature, date stamp, drag placement on rendered page, diagonal watermark + page numbers (`pdf.js` + `pdf-lib`).
6. **PDF Reader** (`js/tools/pdfReader.js`) — high-DPI viewer, thumbnail sidebar, zoom/fit width, keyboard shortcuts, Night Mode (`pdf.js`).
7. **Image Optimizer** (`js/tools/imageOptimizer.js`) — bulk WebP/JPEG/PNG conversion with Visually Lossless/Balanced/Compact presets, Target Max Size (KB) solver, max-width resize, automatic EXIF/GPS stripping, individual or `.zip` export (`Canvas` + `JSZip`).
8. **Audio Studio** (`js/tools/audioStudio.js`) — video/audio track decoding, interactive waveform scrubber, start/end trim, fade-in/out, mono downmix, 16-bit WAV & `lamejs` MP3 export (`Web Audio API`).
9. **QR & Wi-Fi Card Studio** (`js/tools/qrStudio.js`) — vector SVG & 1024px PNG QR codes + minimalist printable Wi-Fi card PNG & A4 PDF (`qrcode-generator` + `pdf-lib`).
10. **File Vault** (`js/tools/fileVault.js`) — native Web Crypto **AES-256-GCM + PBKDF2-SHA256 (310k iterations)** `.sacvault` file encrypt/decrypt (encrypts both original filename & bytes) + passphrase generator.
11. **Data Studio** (`js/tools/dataStudio.js`) — JSON Formatter/Minify/Sort/Validator, CSV ↔ JSON converter with live scrollable table preview, and LCS line-by-line Diff Checker.
12. **Dev Studio** (`js/tools/devStudio.js`) — Base64/URL UTF-8 codec, Offline JWT Inspector (with live expiry badge), Live Regex Tester (match highlights), SHA-256/SHA-512 text & file checksums, UUID v4 generator, and Unix Timestamp converter.

Plus **Spotlight Command Launcher & Universal Drop** (`js/spotlight.js`) and **In-Memory Tool Chaining** (`js/handoff.js`).

## Offline PWA & Cache-Busting Checklist
- **Service Worker:** `sw.js` (Network-First for local assets, Cache-First for pinned CDN libraries). Current cache: `sac-norad-app-v9`, asset query `?v=14`.
- **Lazy SRI Engines:** `pdf-lib`, `jszip`, `lamejs`, and `qrcode-generator` load on demand via `js/utils.js` with verified `SHA-384` Subresource Integrity hashes.
- **Icons:** `favicon.svg`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/apple-touch-icon.png`, `manifest.json`.
- **Social Share Preview:** `og-image.png` (`1200×630`) wired into Open Graph & Twitter Card tags in `index.html`.
- **SEO Entry Pages:** 13 dedicated landing routes + root in `sitemap.xml` (14 URLs total).
- **When editing CSS or JS:**
  1. Bump the query string (`?v=12` → `?v=13`) on `styles.css` and `app.js` in `index.html`.
  2. Update the matching URLs and increment `APP_CACHE` (`sac-norad-app-v7` → `v8`) in `sw.js`.

## Local Preview & Automated Tests
- **Environment note:** This Windows PC has Git installed (`C:\Program Files\Git\cmd\git.exe`) and no Node.js/FFmpeg; PowerShell `.NET HttpListener` serves the site locally at `http://localhost:8765/`.
- **In-browser test dashboard:** Open `http://localhost:8765/tests.html` (or `https://sac-norad.net/tests.html`, blocked from search engines via `noindex` & `robots.txt`).
- **GitHub Actions CI:** `.github/workflows/test.yml` runs `tests/ci-runner.mjs` in headless Chromium (Node 24 + Playwright) on every push to `main`, verifying all 18 unit/E2E tests, Desktop/Tablet/Mobile layout overflow, and a real Airplane Mode (`setOffline(true)`) Service Worker test.
- **Local-only promo assets (gitignored in `promo/`):**
  - `promo/sac-norad-poster.png` (`1920×1080` Apple keynote bento poster for X/Reddit)
  - `promo/video-studio.html` (60fps browser-native 15s promo video recorder at `http://localhost:8765/promo/video-studio.html`)

## Ideas for Future Updates
- PDF Compressor / Rasterizer (shrink huge scanned PDFs locally)
- Video Trimmer / GIF Maker (client-side)
- Invoice / Simple Receipt PDF Generator
- Multi-language UI switcher
