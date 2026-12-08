import {
  uid,
  formatBytes,
  sanitizeFilename,
  downloadBlob,
  showToast,
  isImageFile,
  normalizeImageFile,
  ensurePdfLib,
  trackEvent,
} from '../utils.js';
import { handoffFile } from '../handoff.js';
import { initBusinessCalculators } from './businessCalc.js';
import { initAccountantTools } from './accountantTools.js';
import { initAtsCvBuilder } from './everydayTools.js';

const DOC_TYPE_META = {
  invoice: { label: 'INVOICE', dateLabel: 'Due Date', totalLabel: 'Total Due' },
  receipt: { label: 'RECEIPT', dateLabel: 'Paid Date', totalLabel: 'Amount Paid' },
  quote: { label: 'QUOTE', dateLabel: 'Valid Until', totalLabel: 'Estimated Total' },
  'purchase-order': { label: 'PURCHASE ORDER', dateLabel: 'Delivery Date', totalLabel: 'Order Total' },
  proforma: { label: 'PROFORMA INVOICE', dateLabel: 'Valid Until', totalLabel: 'Proforma Total' },
  'packing-slip': { label: 'PACKING SLIP', dateLabel: 'Ship Date', totalLabel: 'Declared Value' },
  'credit-note': { label: 'CREDIT NOTE', dateLabel: 'Ref Date', totalLabel: 'Credit Total' },
  'expense-report': { label: 'EXPENSE REPORT', dateLabel: 'Period End', totalLabel: 'Total Expenses' },
};

const STORAGE_KEY = 'sac-norad-invoice-draft-v1';

const CURRENCIES = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  PKR: 'Rs ',
  AED: 'AED ',
  CAD: 'CA$',
  AUD: 'A$',
  INR: '₹',
  JPY: '¥',
};

function todayIso(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

export function initInvoiceStudio() {
  const typeSelect = document.getElementById('inv-type');
  const currencySelect = document.getElementById('inv-currency');
  const numInput = document.getElementById('inv-number');
  const issueInput = document.getElementById('inv-issue-date');
  const dueInput = document.getElementById('inv-due-date');
  const fromName = document.getElementById('inv-from-name');
  const fromDetails = document.getElementById('inv-from-details');
  const toName = document.getElementById('inv-to-name');
  const toDetails = document.getElementById('inv-to-details');
  const taxInput = document.getElementById('inv-tax');
  const discountInput = document.getElementById('inv-discount');
  const notesInput = document.getElementById('inv-notes');
  const itemsHost = document.getElementById('inv-items-host');
  const addItemBtn = document.getElementById('inv-add-item');
  const logoInput = document.getElementById('inv-logo-input');
  const logoBtn = document.getElementById('inv-logo-btn');
  const logoClearBtn = document.getElementById('inv-logo-clear');
  const resetBtn = document.getElementById('inv-reset-btn');
  const exportBtn = document.getElementById('inv-export-pdf');
  const chainSignBtn = document.getElementById('inv-chain-sign');
  const chainVaultBtn = document.getElementById('inv-chain-vault');
  const previewEl = document.getElementById('inv-paper-preview');

  let logoDataUrl = null;
  let logoMime = null;

  let items = [
    { id: uid(), desc: 'Design & Development Consultation', qty: 4, rate: 120 },
    { id: uid(), desc: 'UI Architecture & Delivery', qty: 1, rate: 650 },
  ];

  // Hydrate saved local draft if present
  function loadDraft() {
    issueInput.value = todayIso(0);
    dueInput.value = todayIso(14);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.type) typeSelect.value = d.type;
      if (d.currency) currencySelect.value = d.currency;
      if (d.number) numInput.value = d.number;
      if (d.issueDate) issueInput.value = d.issueDate;
      if (d.dueDate) dueInput.value = d.dueDate;
      if (d.fromName !== undefined) fromName.value = d.fromName;
      if (d.fromDetails !== undefined) fromDetails.value = d.fromDetails;
      if (d.toName !== undefined) toName.value = d.toName;
      if (d.toDetails !== undefined) toDetails.value = d.toDetails;
      if (d.tax !== undefined) taxInput.value = d.tax;
      if (d.discount !== undefined) discountInput.value = d.discount;
      if (d.notes !== undefined) notesInput.value = d.notes;
      if (Array.isArray(d.items) && d.items.length) items = d.items;
    } catch {
      // ignore corrupted storage
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          type: typeSelect.value,
          currency: currencySelect.value,
          number: numInput.value,
          issueDate: issueInput.value,
          dueDate: dueInput.value,
          fromName: fromName.value,
          fromDetails: fromDetails.value,
          toName: toName.value,
          toDetails: toDetails.value,
          tax: taxInput.value,
          discount: discountInput.value,
          notes: notesInput.value,
          items,
        })
      );
    } catch {
      // ignore storage quota
    }
  }

  function formatMoney(amount) {
    const sym = CURRENCIES[currencySelect.value] || '$';
    const fixed =
      currencySelect.value === 'JPY'
        ? Math.round(amount).toLocaleString('en-US')
        : amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${sym}${fixed}`;
  }

  function computeTotals() {
    const subtotal = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
    const discPct = Math.max(0, Math.min(100, parseFloat(discountInput.value) || 0));
    const taxPct = Math.max(0, Math.min(100, parseFloat(taxInput.value) || 0));
    const discountAmt = subtotal * (discPct / 100);
    const taxable = Math.max(0, subtotal - discountAmt);
    const taxAmt = taxable * (taxPct / 100);
    const total = taxable + taxAmt;
    return { subtotal, discPct, discountAmt, taxPct, taxAmt, total };
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderPreview() {
    saveDraft();
    const { subtotal, discPct, discountAmt, taxPct, taxAmt, total } = computeTotals();
    const meta = DOC_TYPE_META[typeSelect.value] || DOC_TYPE_META.invoice;
    const docLabel = meta.label;
    const dateLabel = meta.dateLabel;

    const rowsHtml = items
      .map((it) => {
        const line = (Number(it.qty) || 0) * (Number(it.rate) || 0);
        return `
          <tr>
            <td>${esc(it.desc || 'Item')}</td>
            <td class="num">${Number(it.qty) || 0}</td>
            <td class="num">${esc(formatMoney(Number(it.rate) || 0))}</td>
            <td class="num"><strong>${esc(formatMoney(line))}</strong></td>
          </tr>
        `;
      })
      .join('');

    previewEl.innerHTML = `
      <div class="inv-paper-head">
        <div>
          ${logoDataUrl ? `<img src="${logoDataUrl}" alt="Logo" class="inv-paper-logo" />` : ''}
          <div class="inv-paper-sender">${esc(fromName.value || 'Your Studio Name')}</div>
          <div class="inv-paper-muted">${esc(fromDetails.value || 'hello@yourstudio.com').replace(/\n/g, '<br/>')}</div>
        </div>
        <div class="inv-paper-meta">
          <div class="inv-paper-badge">${docLabel}</div>
          <div><strong>${esc(numInput.value || 'INV-001')}</strong></div>
          <div class="inv-paper-muted">Issued: ${esc(issueInput.value)}</div>
          <div class="inv-paper-muted">${dateLabel}: ${esc(dueInput.value)}</div>
        </div>
      </div>

      <div class="inv-paper-bill">
        <div class="inv-paper-kicker">Billed To</div>
        <div class="inv-paper-client">${esc(toName.value || 'Client Name')}</div>
        <div class="inv-paper-muted">${esc(toDetails.value || 'client@company.com').replace(/\n/g, '<br/>')}</div>
      </div>

      <table class="inv-paper-table">
        <thead>
          <tr>
            <th>Description</th>
            <th class="num">Qty</th>
            <th class="num">Rate</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="inv-paper-totals">
        <div><span>Subtotal</span><span>${esc(formatMoney(subtotal))}</span></div>
        ${discPct > 0 ? `<div><span>Discount (${discPct}%)</span><span>−${esc(formatMoney(discountAmt))}</span></div>` : ''}
        ${taxPct > 0 ? `<div><span>Tax (${taxPct}%)</span><span>${esc(formatMoney(taxAmt))}</span></div>` : ''}
        <div class="inv-paper-grand"><span>${esc(meta.totalLabel || 'Total Due')}</span><span>${esc(formatMoney(total))}</span></div>
      </div>

      ${notesInput.value.trim() ? `<div class="inv-paper-notes"><div class="inv-paper-kicker">Notes</div><div>${esc(notesInput.value).replace(/\n/g, '<br/>')}</div></div>` : ''}
    `;
  }

  function renderItemsEditor() {
    itemsHost.innerHTML = '';
    items.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'inv-item-row';
      row.innerHTML = `
        <input type="text" class="input inv-desc" value="${esc(it.desc)}" placeholder="Description" aria-label="Item description" />
        <input type="number" class="input inv-qty" value="${it.qty}" min="0" step="any" placeholder="Qty" aria-label="Quantity" />
        <input type="number" class="input inv-rate" value="${it.rate}" min="0" step="any" placeholder="Rate" aria-label="Unit price" />
        <button type="button" class="mini-btn danger inv-rm" title="Remove item" ${items.length <= 1 ? 'disabled' : ''}>✕</button>
      `;
      row.querySelector('.inv-desc').addEventListener('input', (e) => {
        items[idx].desc = e.target.value;
        renderPreview();
      });
      row.querySelector('.inv-qty').addEventListener('input', (e) => {
        items[idx].qty = parseFloat(e.target.value) || 0;
        renderPreview();
      });
      row.querySelector('.inv-rate').addEventListener('input', (e) => {
        items[idx].rate = parseFloat(e.target.value) || 0;
        renderPreview();
      });
      row.querySelector('.inv-rm').addEventListener('click', () => {
        if (items.length <= 1) return;
        items.splice(idx, 1);
        renderItemsEditor();
        renderPreview();
      });
      itemsHost.appendChild(row);
    });
  }

  addItemBtn.addEventListener('click', () => {
    items.push({ id: uid(), desc: '', qty: 1, rate: 0 });
    renderItemsEditor();
    renderPreview();
  });

  logoBtn.addEventListener('click', () => logoInput.click());
  logoInput.addEventListener('change', async () => {
    const raw = logoInput.files?.[0];
    logoInput.value = '';
    if (!raw) return;
    if (!['image/png', 'image/jpeg'].includes(raw.type) && !isImageFile(raw)) {
      showToast('Please pick a PNG, JPEG, or HEIC logo');
      return;
    }
    try {
      const f = await normalizeImageFile(raw);
      const reader = new FileReader();
      reader.onload = () => {
        logoDataUrl = reader.result;
        logoMime = f.type === 'image/png' ? 'image/png' : 'image/jpeg';
        logoClearBtn.classList.remove('hidden');
        renderPreview();
        showToast('Logo attached locally');
      };
      reader.readAsDataURL(f);
    } catch {
      showToast(`Could not decode ${raw.name}`);
    }
  });

  logoClearBtn.addEventListener('click', () => {
    logoDataUrl = null;
    logoMime = null;
    logoClearBtn.classList.add('hidden');
    renderPreview();
  });

  resetBtn.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    typeSelect.value = 'invoice';
    currencySelect.value = 'USD';
    numInput.value = 'INV-001';
    issueInput.value = todayIso(0);
    dueInput.value = todayIso(14);
    fromName.value = 'Northstar Design Studio';
    fromDetails.value = 'hello@northstar.example\nSan Francisco, CA';
    toName.value = 'Acme Corporation';
    toDetails.value = 'accounts@acme.example';
    taxInput.value = '0';
    discountInput.value = '0';
    notesInput.value = 'Thank you for your business. Payment due within 14 days.';
    items = [
      { id: uid(), desc: 'Design & Development Consultation', qty: 4, rate: 120 },
      { id: uid(), desc: 'UI Architecture & Delivery', qty: 1, rate: 650 },
    ];
    logoDataUrl = null;
    logoMime = null;
    logoClearBtn.classList.add('hidden');
    renderItemsEditor();
    renderPreview();
    showToast('Invoice reset to defaults');
  });

  [typeSelect, currencySelect, numInput, issueInput, dueInput, fromName, fromDetails, toName, toDetails, taxInput, discountInput, notesInput].forEach(
    (el) => {
      el.addEventListener('input', renderPreview);
      el.addEventListener('change', renderPreview);
    }
  );

  // Clean ASCII-safe helper for StandardFonts (WinAnsi)
  function pdfSafe(str) {
    return String(str || '')
      .replace(/₹/g, 'INR ')
      .replace(/€/g, 'EUR ')
      .replace(/£/g, 'GBP ')
      .replace(/¥/g, 'JPY ')
      .replace(/−/g, '-')
      .replace(/[^\x20-\x7E]/g, ' ');
  }

  function wrapPdfLines(text, font, size, maxWidth) {
    const out = [];
    for (const para of String(text || '').split(/\r?\n/)) {
      const clean = pdfSafe(para).trim();
      if (!clean) {
        out.push('');
        continue;
      }
      let cur = '';
      for (const word of clean.split(/\s+/)) {
        const test = cur ? `${cur} ${word}` : word;
        if (font.widthOfTextAtSize(test, size) > maxWidth && cur) {
          out.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      if (cur) out.push(cur);
    }
    return out;
  }

  async function buildInvoicePdf() {
    const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
    const doc = await PDFDocument.create();
    doc.setCreator('Sac-Norad — Local File Studio (sac-norad.net)');

    const page = doc.addPage([595.28, 841.89]); // A4
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

    const ink = rgb(0.11, 0.11, 0.12);
    const muted = rgb(0.43, 0.43, 0.45);
    const accent = rgb(0, 0.44, 0.89);
    const accentBg = rgb(0.94, 0.97, 1.0);
    const lineCol = rgb(0.88, 0.88, 0.9);
    const softBg = rgb(0.96, 0.96, 0.97);

    const M = 48;
    const W = 595.28;
    const H = 841.89;
    const R = W - M;

    const drawRight = (txt, rightX, yPos, size, font, color) => {
      const safe = pdfSafe(txt);
      const tw = font.widthOfTextAtSize(safe, size);
      page.drawText(safe, { x: rightX - tw, y: yPos, size, font, color });
    };

    // Crisp 4pt top Apple-blue accent bar
    page.drawRectangle({ x: 0, y: H - 4, width: W, height: 4, color: accent });

    const topY = 786;
    let leftY = topY;

    // Optional Logo (top-left)
    if (logoDataUrl && logoMime) {
      const b64 = logoDataUrl.split(',')[1];
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const emb = logoMime === 'image/png' ? await doc.embedPng(bin) : await doc.embedJpg(bin);
      const maxH = 38;
      const scale = Math.min(maxH / emb.height, 130 / emb.width);
      const dw = emb.width * scale;
      const dh = emb.height * scale;
      page.drawImage(emb, { x: M, y: leftY + 12 - dh, width: dw, height: dh });
      leftY -= dh + 8;
    }

    // Sender block (top-left, aligned cleanly with right header)
    page.drawText(pdfSafe(fromName.value || 'Your Studio Name'), { x: M, y: leftY, size: 15, font: fontBold, color: ink });
    leftY -= 17;
    for (const ln of (fromDetails.value || '').split(/\r?\n/).slice(0, 4)) {
      if (!ln.trim()) continue;
      page.drawText(pdfSafe(ln), { x: M, y: leftY, size: 9.5, font: fontReg, color: muted });
      leftY -= 13.5;
    }

    // Top-right document badge & metadata (same top baseline as sender block)
    const meta = DOC_TYPE_META[typeSelect.value] || DOC_TYPE_META.invoice;
    const docLabel = meta.label;
    const labelSz = docLabel.length > 10 ? 16 : 21;
    let rightY = topY - 3;
    drawRight(docLabel, R, rightY, labelSz, fontBold, accent);
    rightY -= 20;
    drawRight(numInput.value || 'INV-001', R, rightY, 11, fontBold, ink);
    rightY -= 16;
    drawRight(`Issued: ${issueInput.value}`, R, rightY, 9.5, fontReg, muted);
    rightY -= 13.5;
    drawRight(`${meta.dateLabel}: ${dueInput.value}`, R, rightY, 9.5, fontReg, muted);

    // Header Divider
    let y = Math.min(leftY, rightY) - 18;
    page.drawLine({ start: { x: M, y }, end: { x: R, y }, thickness: 0.8, color: lineCol });

    // Bill To block
    y -= 24;
    page.drawText('BILLED TO', { x: M, y, size: 8.5, font: fontBold, color: muted });
    y -= 16;
    page.drawText(pdfSafe(toName.value || 'Client Name'), { x: M, y, size: 12.5, font: fontBold, color: ink });
    y -= 15;
    for (const ln of (toDetails.value || '').split(/\r?\n/).slice(0, 4)) {
      if (!ln.trim()) continue;
      page.drawText(pdfSafe(ln), { x: M, y, size: 9.5, font: fontReg, color: muted });
      y -= 13.5;
    }

    // Line Items Table — right-aligned financial columns aligned straight down to Subtotal & Total
    const padX = 12;
    const colDescX = M + padX;
    const colAmtR = R - padX;
    const colRateR = colAmtR - 92;
    const colQtyR = colRateR - 72;
    const descMaxW = colQtyR - 36 - colDescX;

    y -= 22;
    const hdrH = 26;
    page.drawRectangle({ x: M, y: y - 8, width: R - M, height: hdrH, color: softBg });
    const hdrTextY = y + 2;
    page.drawText('DESCRIPTION', { x: colDescX, y: hdrTextY, size: 8.5, font: fontBold, color: muted });
    drawRight('QTY', colQtyR, hdrTextY, 8.5, fontBold, muted);
    drawRight('RATE', colRateR, hdrTextY, 8.5, fontBold, muted);
    drawRight('AMOUNT', colAmtR, hdrTextY, 8.5, fontBold, muted);
    y -= 26;

    for (const it of items) {
      if (y < 165) break;
      const qty = Number(it.qty) || 0;
      const rate = Number(it.rate) || 0;
      const lineAmt = qty * rate;
      const descLines = wrapPdfLines(it.desc || 'Item', fontReg, 10, descMaxW).slice(0, 3);
      const firstLineY = y;

      for (let li = 0; li < descLines.length; li++) {
        page.drawText(descLines[li], { x: colDescX, y: firstLineY - li * 13.5, size: 10, font: fontReg, color: ink });
      }
      drawRight(String(qty), colQtyR, firstLineY, 10, fontReg, ink);
      drawRight(formatMoney(rate), colRateR, firstLineY, 10, fontReg, ink);
      drawRight(formatMoney(lineAmt), colAmtR, firstLineY, 10, fontBold, ink);

      const bottomY = firstLineY - (descLines.length - 1) * 13.5 - 12;
      page.drawLine({ start: { x: M, y: bottomY }, end: { x: R, y: bottomY }, thickness: 0.5, color: lineCol });
      y = bottomY - 19;
    }

    // Totals block (right-aligned identically to colAmtR)
    const { subtotal, discPct, discountAmt, taxPct, taxAmt, total } = computeTotals();
    const totBoxX = 336;
    const totLabelX = totBoxX + padX;
    y -= 4;

    const drawSubRow = (label, val) => {
      page.drawText(pdfSafe(label), { x: totLabelX, y, size: 10, font: fontReg, color: muted });
      drawRight(val, colAmtR, y, 10, fontReg, ink);
      y -= 19;
    };

    drawSubRow('Subtotal', formatMoney(subtotal));
    if (discPct > 0) drawSubRow(`Discount (${discPct}%)`, `-${formatMoney(discountAmt)}`);
    if (taxPct > 0) drawSubRow(`Tax (${taxPct}%)`, formatMoney(taxAmt));

    // Shaded Apple-blue Total Band with generous spacing
    y -= 10;
    const bandH = 34;
    const bandBottom = y - 10;
    page.drawRectangle({ x: totBoxX, y: bandBottom, width: R - totBoxX, height: bandH, color: accentBg });
    const totTextY = bandBottom + 12;
    page.drawText(pdfSafe(meta.totalLabel || 'Total Due'), { x: totLabelX, y: totTextY, size: 11.5, font: fontBold, color: ink });
    drawRight(formatMoney(total), colAmtR, totTextY, 13.5, fontBold, accent);
    y = bandBottom - 26;

    // Wrapped Notes block with subtle left accent rule
    if (notesInput.value.trim() && y > 70) {
      const noteLines = wrapPdfLines(notesInput.value.trim(), fontReg, 9.5, R - M - 16).slice(0, 8);
      const noteBlockH = 16 + noteLines.length * 13.5;
      page.drawRectangle({ x: M, y: y - noteBlockH + 8, width: 2.5, height: noteBlockH, color: accent });
      page.drawText('NOTES', { x: M + 12, y, size: 8.5, font: fontBold, color: muted });
      y -= 15;
      for (const ln of noteLines) {
        if (y < 42) break;
        if (ln) page.drawText(ln, { x: M + 12, y, size: 9.5, font: fontReg, color: muted });
        y -= 13.5;
      }
    }

    const bytes = await doc.save();
    const base = sanitizeFilename(`${typeSelect.value}-${numInput.value || '001'}`, 'sac-norad-invoice');
    const filename = `${base}.pdf`;
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const file = new File([blob], filename, { type: 'application/pdf' });
    return { blob, file, filename };
  }

  exportBtn.addEventListener('click', async () => {
    const prev = exportBtn.textContent;
    exportBtn.disabled = true;
    exportBtn.textContent = 'Generating PDF…';
    try {
      const { blob, filename } = await buildInvoicePdf();
      downloadBlob(blob, filename);
      trackEvent('export_invoice_pdf', { type: typeSelect.value, items: items.length });
      showToast(`Downloaded ${filename} (${formatBytes(blob.size)})`);
    } catch (err) {
      console.error(err);
      showToast('Could not generate invoice PDF.');
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = prev;
    }
  });

  async function sendToTool(route, btn) {
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparing…';
    try {
      const { file } = await buildInvoicePdf();
      await handoffFile(route, file, 'invoice-studio');
    } catch (err) {
      console.error(err);
      showToast('Could not prepare invoice PDF.');
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }

  chainSignBtn.addEventListener('click', () => sendToTool('pdf-sign', chainSignBtn));
  chainVaultBtn.addEventListener('click', () => sendToTool('file-vault', chainVaultBtn));

  loadDraft();
  renderItemsEditor();
  renderPreview();
  initBusinessCalculators();
  initAccountantTools((newItems) => {
    items = newItems.map((it) => ({ id: uid(), ...it }));
    renderItemsEditor();
    renderPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  initAtsCvBuilder();
}
