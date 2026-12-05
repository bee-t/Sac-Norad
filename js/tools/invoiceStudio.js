import {
  uid,
  formatBytes,
  sanitizeFilename,
  downloadBlob,
  showToast,
  ensurePdfLib,
  trackEvent,
} from '../utils.js';
import { handoffFile } from '../handoff.js';
import { initBusinessCalculators } from './businessCalc.js';

const DOC_TYPE_META = {
  invoice: { label: 'INVOICE', dateLabel: 'Due Date' },
  receipt: { label: 'RECEIPT', dateLabel: 'Paid Date' },
  quote: { label: 'QUOTE', dateLabel: 'Valid Until' },
  'purchase-order': { label: 'PURCHASE ORDER', dateLabel: 'Delivery Date' },
  proforma: { label: 'PROFORMA INVOICE', dateLabel: 'Valid Until' },
  'packing-slip': { label: 'PACKING SLIP', dateLabel: 'Ship Date' },
  'credit-note': { label: 'CREDIT NOTE', dateLabel: 'Ref Date' },
  'expense-report': { label: 'EXPENSE REPORT', dateLabel: 'Period End' },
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
    const fixed = currencySelect.value === 'JPY' ? Math.round(amount).toLocaleString() : amount.toFixed(2);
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
        <div class="inv-paper-grand"><span>Total</span><span>${esc(formatMoney(total))}</span></div>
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
  logoInput.addEventListener('change', () => {
    const f = logoInput.files?.[0];
    if (!f) return;
    if (!['image/png', 'image/jpeg'].includes(f.type)) {
      showToast('Please pick a PNG or JPEG logo');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      logoDataUrl = reader.result;
      logoMime = f.type;
      logoClearBtn.classList.remove('hidden');
      renderPreview();
      showToast('Logo attached locally');
    };
    reader.readAsDataURL(f);
    logoInput.value = '';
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
    const lineCol = rgb(0.88, 0.88, 0.9);
    const softBg = rgb(0.96, 0.96, 0.97);

    const M = 48;
    const W = 595.28;
    let y = 792;

    // Optional Logo
    if (logoDataUrl && logoMime) {
      const b64 = logoDataUrl.split(',')[1];
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const emb = logoMime === 'image/png' ? await doc.embedPng(bin) : await doc.embedJpg(bin);
      const maxH = 38;
      const scale = Math.min(maxH / emb.height, 130 / emb.width);
      const dw = emb.width * scale;
      const dh = emb.height * scale;
      page.drawImage(emb, { x: M, y: y - dh, width: dw, height: dh });
      y -= dh + 14;
    }

    // Top-right badge & meta
    const meta = DOC_TYPE_META[typeSelect.value] || DOC_TYPE_META.invoice;
    const docLabel = meta.label;
    const labelSz = docLabel.length > 10 ? 17 : 22;
    const labelW = fontBold.widthOfTextAtSize(docLabel, labelSz);
    page.drawText(docLabel, { x: W - M - labelW, y: 772, size: labelSz, font: fontBold, color: accent });

    const invNo = pdfSafe(numInput.value || 'INV-001');
    const invNoW = fontBold.widthOfTextAtSize(invNo, 11);
    page.drawText(invNo, { x: W - M - invNoW, y: 752, size: 11, font: fontBold, color: ink });

    const issuedTxt = `Issued: ${pdfSafe(issueInput.value)}`;
    page.drawText(issuedTxt, {
      x: W - M - fontReg.widthOfTextAtSize(issuedTxt, 9.5),
      y: 736,
      size: 9.5,
      font: fontReg,
      color: muted,
    });

    const dueTxt = `${typeSelect.value === 'receipt' ? 'Paid' : 'Due'}: ${pdfSafe(dueInput.value)}`;
    page.drawText(dueTxt, {
      x: W - M - fontReg.widthOfTextAtSize(dueTxt, 9.5),
      y: 722,
      size: 9.5,
      font: fontReg,
      color: muted,
    });

    // Sender block (top-left)
    page.drawText(pdfSafe(fromName.value || 'Your Studio Name'), { x: M, y, size: 15, font: fontBold, color: ink });
    y -= 16;
    for (const ln of (fromDetails.value || '').split(/\r?\n/).slice(0, 4)) {
      if (!ln.trim()) continue;
      page.drawText(pdfSafe(ln), { x: M, y, size: 9.5, font: fontReg, color: muted });
      y -= 13;
    }

    // Divider
    y = Math.min(y - 16, 696);
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: lineCol });

    // Bill To
    y -= 24;
    page.drawText('BILLED TO', { x: M, y, size: 8.5, font: fontBold, color: muted });
    y -= 16;
    page.drawText(pdfSafe(toName.value || 'Client Name'), { x: M, y, size: 12.5, font: fontBold, color: ink });
    y -= 15;
    for (const ln of (toDetails.value || '').split(/\r?\n/).slice(0, 4)) {
      if (!ln.trim()) continue;
      page.drawText(pdfSafe(ln), { x: M, y, size: 9.5, font: fontReg, color: muted });
      y -= 13;
    }

    // Table Header
    y -= 24;
    page.drawRectangle({ x: M, y: y - 8, width: W - M * 2, height: 24, color: softBg });
    page.drawText('DESCRIPTION', { x: M + 10, y, size: 8.5, font: fontBold, color: muted });
    page.drawText('QTY', { x: 360, y, size: 8.5, font: fontBold, color: muted });
    page.drawText('RATE', { x: 420, y, size: 8.5, font: fontBold, color: muted });
    page.drawText('AMOUNT', { x: 492, y, size: 8.5, font: fontBold, color: muted });
    y -= 24;

    for (const it of items) {
      if (y < 150) break;
      const qty = Number(it.qty) || 0;
      const rate = Number(it.rate) || 0;
      const lineAmt = qty * rate;
      page.drawText(pdfSafe(it.desc || 'Item').slice(0, 56), { x: M + 10, y, size: 10, font: fontReg, color: ink });
      page.drawText(String(qty), { x: 360, y, size: 10, font: fontReg, color: ink });
      page.drawText(pdfSafe(formatMoney(rate)), { x: 420, y, size: 10, font: fontReg, color: ink });
      page.drawText(pdfSafe(formatMoney(lineAmt)), { x: 492, y, size: 10, font: fontBold, color: ink });
      y -= 10;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: lineCol });
      y -= 18;
    }

    // Totals block
    const { subtotal, discPct, discountAmt, taxPct, taxAmt, total } = computeTotals();
    y -= 8;
    const drawTotalRow = (label, val, bold = false) => {
      const f = bold ? fontBold : fontReg;
      const sz = bold ? 12.5 : 10;
      page.drawText(pdfSafe(label), { x: 365, y, size: sz, font: f, color: bold ? ink : muted });
      const valStr = pdfSafe(val);
      const vw = f.widthOfTextAtSize(valStr, sz);
      page.drawText(valStr, { x: W - M - vw, y, size: sz, font: f, color: bold ? accent : ink });
      y -= bold ? 24 : 18;
    };

    drawTotalRow('Subtotal', formatMoney(subtotal));
    if (discPct > 0) drawTotalRow(`Discount (${discPct}%)`, `-${formatMoney(discountAmt)}`);
    if (taxPct > 0) drawTotalRow(`Tax (${taxPct}%)`, formatMoney(taxAmt));
    page.drawLine({ start: { x: 365, y: y + 10 }, end: { x: W - M, y: y + 10 }, thickness: 0.8, color: lineCol });
    drawTotalRow('Total Due', formatMoney(total), true);

    // Notes
    if (notesInput.value.trim()) {
      y -= 16;
      page.drawText('NOTES', { x: M, y, size: 8.5, font: fontBold, color: muted });
      y -= 14;
      for (const ln of notesInput.value.split(/\r?\n/).slice(0, 5)) {
        page.drawText(pdfSafe(ln).slice(0, 95), { x: M, y, size: 9.5, font: fontReg, color: muted });
        y -= 13;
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
}
