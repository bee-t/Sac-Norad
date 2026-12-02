# Sac-Norad — Local File Studio

Live domain: **[sac-norad.net](https://sac-norad.net)**  
Repository: **[github.com/bee-t/Sac-Norad](https://github.com/bee-t/Sac-Norad)**

A clean, Apple-inspired, privacy-first **offline-capable PWA** for everyday file tasks. Everything runs **100% locally in your browser** — installable to desktop or phone, works even with Wi-Fi off, zero uploads, zero accounts, and zero watermarks.

## Included Studios (12 Tools)
1. **Images to PDF** — Attach multiple images, drag to reorder, rotate, pick page size (`A4`, `US Letter`, or `Fit to Image`), margins, and quality, then download or chain straight into Sign/Compress.
2. **PDF Studio** — Merge multiple PDFs, drag-and-drop reorder pages, rotate, select page ranges (`1-3, 5`), export as a single PDF, split into a ZIP archive, or export pages to crisp **PNG / JPEG / WebP** images (up to 300 DPI).
3. **Compress Studio** — Shrink PDFs with Lossless, Balanced, Compact, Custom DPI/Quality, or an exact **Target Max Size (MB/KB)** solver, build Level 9 lossless ZIP archives, or inspect and unzip archives locally.
4. **Redact Studio** — Permanently black out, white out, or pixelate sensitive details on PDFs and images, flattened to pixels so hidden text can never be uncovered.
5. **PDF Sign & Watermark** — Draw or type a signature, drag signatures and date stamps directly onto any page, add diagonal watermarks, and stamp page numbers.
6. **PDF Reader** — Distraction-free high-DPI viewer with thumbnail sidebar, zoom/fit-to-width, rotation, keyboard shortcuts (`←`/`→`, `+`/`−`), and night reading mode.
7. **Image Optimizer** — Batch convert between WebP, JPEG, and PNG with Visually Lossless preset, Target Max Size (KB) cap, max-width resize, automatic EXIF/GPS stripping, and ZIP export.
8. **Audio Studio** — Extract audio tracks from video files (`MP4`, `WebM`, `MOV`) or convert audio (`MP3`, `WAV`, `M4A`, `OGG`, `FLAC`) with interactive waveform playback, trimming, fade-in/out, mono downmix, and MP3 or lossless WAV export.
9. **QR & Wi-Fi Card Studio** — Generate crisp vector SVG/PNG QR codes and design minimalist printable Wi-Fi cards (PNG or A4 PDF) guests can scan instantly.
10. **File Vault (AES-256)** — Encrypt and decrypt any file with native Web Crypto **AES-256-GCM + PBKDF2-SHA256 (310,000 iterations)** into a `.sacvault` container that hides both filename and file bytes, plus a cryptographic passphrase generator.
11. **Data Studio** — Format, minify, sort, and validate JSON, convert **CSV ↔ JSON** with live scrollable table previews, and run a line-by-line Diff Checker.
12. **Dev Studio** — Base64 & URL UTF-8 codec, **Offline JWT Inspector** with live expiry status, live **Regex Tester** with match highlights, **SHA-256 / SHA-512** text & file checksums, UUID v4 generator, and Unix Timestamp converter.

Plus **Spotlight Command Launcher** (`⌘K` / `Ctrl+K`), **Universal Drop**, **Clipboard Paste**, and **One-Click Tool Chaining**.

## Automated Testing
- **In-Browser Test Runner**: Open `tests.html` (e.g., `http://localhost:8765/tests.html` locally or `https://sac-norad.net/tests.html`) to execute unit and end-to-end tests across all 12 studios.
- **GitHub Actions CI**: Every push to `main` automatically runs headless Chromium via Playwright (`.github/workflows/test.yml` + `tests/ci-runner.mjs`) to verify all tools, zero console errors, and responsive desktop/tablet/mobile layouts.

## Deploying to `sac-norad.net`

### GitHub Pages
1. Push this repository to `https://github.com/bee-t/Sac-Norad.git` (`main` branch).
2. In GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main`, `/ (root)`)**.
3. The included `CNAME` file automatically binds `sac-norad.net`.
4. Add these DNS records at your domain registrar:
   - `A` `@` → `185.199.108.153`
   - `A` `@` → `185.199.109.153`
   - `A` `@` → `185.199.110.153`
   - `A` `@` → `185.199.111.153`
   - `CNAME` `www` → `bee-t.github.io`
5. Enable **Enforce HTTPS** once DNS propagates.

### Cloudflare Pages (Alternative — Unlimited Free Bandwidth)
1. In Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select `bee-t/Sac-Norad` (Build command: leave empty, Output directory: `.`).
3. Under **Custom domains**, add `sac-norad.net` and `www.sac-norad.net`.
