// Accountant, Bookkeeper & Freelancer Tools for Sac-Norad (sac-norad.net)
// 1. ISO 7064 Mod-97 IBAN Validator + Official SEPA EPC QR Code (GiroCode) Generator
// 2. Weekly Timesheet & Billable Hours Calculator (1-Click Send to Invoice Studio)
// 3. Loan Amortization & Asset Depreciation Schedule (Straight-Line / Declining Balance CSV)
// 4. Private Bank / Expense CSV Cashflow Analyzer & Duplicate Charge Detector

import { downloadBlob, ensureQrCode, showToast, trackEvent } from '../utils.js';

export function validateIban(raw) {
  const clean = String(raw || '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return { valid: false, clean, formatted: clean };
  const rearranged = clean.slice(4) + clean.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let rem = 0;
  for (let i = 0; i < numeric.length; i++) {
    rem = (rem * 10 + Number(numeric[i])) % 97;
  }
  const formatted = clean.replace(/(.{4})/g, '$1 ').trim();
  return { valid: rem === 1, clean, formatted, country: clean.slice(0, 2) };
}

export function initAccountantTools(onPushToInvoice) {
  const host = document.getElementById('inv-acct-host');
  if (!host) return;
  host.innerHTML = `
  <div class="two-col-io" style="margin-top:20px;">
    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">IBAN Validator &amp; SEPA EPC Payment QR</h2>
        <div style="display:flex;gap:6px;align-items:center;">
          <span id="sepa-badge" class="badge badge-success">Valid IBAN</span>
          <button type="button" id="sepa-svg-dl" class="btn btn-primary btn-sm">SVG</button>
        </div>
      </div>
      <div class="inv-grid-2" style="margin-bottom:8px;">
        <div><label class="field-label" for="sepa-name">Beneficiary Name</label><input id="sepa-name" class="input" type="text" value="Northstar Design Studio" /></div>
        <div><label class="field-label" for="sepa-iban">IBAN (EU / SEPA)</label><input id="sepa-iban" class="input" style="font-family:var(--font-mono);" type="text" value="DE89 3704 0044 0532 0130 00" /></div>
      </div>
      <div class="inv-grid-3" style="margin-bottom:10px;">
        <div><label class="field-label" for="sepa-bic">BIC (Optional)</label><input id="sepa-bic" class="input" style="font-family:var(--font-mono);" type="text" value="COBADEFFXXX" /></div>
        <div><label class="field-label" for="sepa-amt">Amount (EUR)</label><input id="sepa-amt" class="input tabular" type="number" step="0.01" value="1130.00" /></div>
        <div><label class="field-label" for="sepa-ref">Payment Ref</label><input id="sepa-ref" class="input" type="text" value="INV-001" /></div>
      </div>
      <div class="two-col-io" style="align-items:center;">
        <div id="sepa-qr-box" class="img-pro-stage" style="min-height:146px;background:#ffffff;color:#1d1d1f;"></div>
        <pre id="sepa-out" class="code-pre" style="min-height:146px;">—</pre>
      </div>
    </div>

    <div class="panel-elevated">
      <div class="toolbar-row">
        <h2 class="panel-title" style="margin:0;">Timesheet &amp; Billable Hours → Invoice</h2>
        <button type="button" id="ts-send-inv" class="btn btn-primary btn-sm">Send to Invoice →</button>
      </div>
      <div class="inv-grid-3" style="margin-bottom:8px;">
        <div><label class="field-label" for="ts-rate">Hourly Rate</label><input id="ts-rate" class="input tabular" type="number" step="1" value="95" /></div>
        <div><label class="field-label" for="ts-ot-after">OT After (hrs/wk)</label><input id="ts-ot-after" class="input tabular" type="number" step="1" value="40" /></div>
        <div><label class="field-label" for="ts-ot-mult">OT Multiplier</label><input id="ts-ot-mult" class="input tabular" type="number" step="0.1" value="1.5" /></div>
      </div>
      <label class="field-label" for="ts-rows">Daily Log (Day, Start, End, Break mins)</label>
      <textarea id="ts-rows" class="code-area" style="min-height:92px;margin-bottom:8px;">Mon, 09:00, 17:30, 30
Tue, 09:00, 18:00, 30
Wed, 08:30, 17:30, 30
Thu, 09:00, 17:30, 30
Fri, 09:00, 16:30, 30</textarea>
      <pre id="acct-ts-out" class="code-pre" style="min-height:66px;">—</pre>
    </div>
  </div>

  <div class="panel-elevated" style="margin-top:20px;">
    <div class="toolbar-row">
      <h2 class="panel-title" style="margin:0;">Loan Amortization &amp; Asset Depreciation Schedule</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <select id="sched-mode" class="select" style="width:auto;padding:4px 8px;font-size:12px;">
          <option value="amort" selected>Loan Amortization (Monthly)</option>
          <option value="sl">Asset Depreciation — Straight-Line</option>
          <option value="ddb">Asset Depreciation — Double-Declining</option>
        </select>
        <button type="button" id="sched-csv-dl" class="btn btn-primary btn-sm">Download Full CSV</button>
      </div>
    </div>
    <div class="inv-grid-3" style="margin-bottom:10px;">
      <div><label class="field-label" id="sched-l1" for="sched-a">Loan Principal / Asset Cost</label><input id="sched-a" class="input tabular" type="number" step="any" value="25000" /></div>
      <div><label class="field-label" id="sched-l2" for="sched-b">Annual Rate (%) / Salvage Value</label><input id="sched-b" class="input tabular" type="number" step="any" value="6.0" /></div>
      <div><label class="field-label" id="sched-l3" for="sched-c">Term (Years)</label><input id="sched-c" class="input tabular" type="number" min="1" max="50" value="5" /></div>
    </div>
    <pre id="sched-out" class="code-pre" style="min-height:118px;max-height:210px;overflow:auto;">—</pre>
  </div>`;

  // 1. IBAN Validator & SEPA EPC QR
  const sepaName = document.getElementById('sepa-name');
  const sepaIban = document.getElementById('sepa-iban');
  const sepaBic = document.getElementById('sepa-bic');
  const sepaAmt = document.getElementById('sepa-amt');
  const sepaRef = document.getElementById('sepa-ref');
  const sepaBadge = document.getElementById('sepa-badge');
  const sepaQrBox = document.getElementById('sepa-qr-box');
  const sepaOut = document.getElementById('sepa-out');
  let lastSepaSvg = '';

  async function syncSepa(loadQr = true) {
    const check = validateIban(sepaIban.value);
    sepaBadge.textContent = check.valid ? `✓ Valid ${check.country} IBAN` : '✕ Invalid IBAN Checksum';
    sepaBadge.className = check.valid ? 'badge badge-success' : 'badge badge-danger';
    const amtNum = Math.max(0, parseFloat(sepaAmt.value) || 0);
    const epcPayload = [
      'BCD',
      '002',
      '1',
      'SCT',
      sepaBic.value.trim().toUpperCase(),
      sepaName.value.trim().slice(0, 70),
      check.clean,
      amtNum > 0 ? `EUR${amtNum.toFixed(2)}` : '',
      '',
      '',
      sepaRef.value.trim().slice(0, 140),
    ].join('\n');
    sepaOut.textContent =
      `IBAN: ${check.formatted || '—'}\n` +
      `ISO 7064 Mod-97: ${check.valid ? 'PASS' : 'FAIL'}\n` +
      `EPC GiroCode Payload:\n${epcPayload}`;

    if (!loadQr) return;
    try {
      const qrFactory = await ensureQrCode();
      const qr = qrFactory(0, 'M');
      qr.addData(epcPayload);
      qr.make();
      lastSepaSvg = qr.createSvgTag({ cellSize: 3, margin: 3, scalable: true });
      sepaQrBox.innerHTML = lastSepaSvg.replace('<svg ', '<svg style="width:132px;height:132px;" ');
    } catch {
      sepaQrBox.textContent = 'QR engine loading…';
    }
  }
  [sepaName, sepaIban, sepaBic, sepaAmt, sepaRef].forEach((el) => el.addEventListener('input', () => syncSepa(true)));
  window.addEventListener('sac-norad:route', (e) => {
    if (e.detail?.route === 'invoice-studio' && !lastSepaSvg) syncSepa(true);
  });
  syncSepa(false);

  document.getElementById('sepa-svg-dl').addEventListener('click', () => {
    if (!lastSepaSvg) return;
    downloadBlob(new Blob([lastSepaSvg], { type: 'image/svg+xml' }), 'sac-norad-sepa-epc-qr.svg');
    trackEvent('accountant_sepa_qr');
  });

  // 2. Timesheet -> Invoice
  const tsRate = document.getElementById('ts-rate');
  const tsOtAfter = document.getElementById('ts-ot-after');
  const tsOtMult = document.getElementById('ts-ot-mult');
  const tsRows = document.getElementById('ts-rows');
  const tsOut = document.getElementById('acct-ts-out');
  let lastTsSummary = { regHrs: 0, otHrs: 0, rate: 0, otRate: 0 };

  function parseHm(str) {
    const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  }

  function calcTimesheet() {
    let totalMins = 0, days = 0;
    for (const ln of tsRows.value.split(/\r?\n/)) {
      const p = ln.split(',').map((s) => s.trim());
      if (p.length < 3) continue;
      const s = parseHm(p[1]), e = parseHm(p[2]), brk = parseFloat(p[3] || '0') || 0;
      if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
      const diff = (e >= s ? e - s : e + 1440 - s) - brk;
      if (diff > 0) { totalMins += diff; days++; }
    }
    const hrs = totalMins / 60;
    const rate = parseFloat(tsRate.value) || 0;
    const otLim = parseFloat(tsOtAfter.value) || 40;
    const otMult = parseFloat(tsOtMult.value) || 1.5;
    const regHrs = Math.min(hrs, otLim);
    const otHrs = Math.max(0, hrs - otLim);
    const totalPay = regHrs * rate + otHrs * rate * otMult;
    lastTsSummary = { regHrs, otHrs, rate, otRate: rate * otMult };
    tsOut.textContent =
      `Days Logged: ${days} · Total Billable: ${hrs.toFixed(2)} hrs\n` +
      `Regular: ${regHrs.toFixed(2)}h @ ${rate.toFixed(2)} · Overtime: ${otHrs.toFixed(2)}h @ ${(rate * otMult).toFixed(2)}\n` +
      `Gross Billable Total: ${totalPay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  [tsRate, tsOtAfter, tsOtMult, tsRows].forEach((el) => el.addEventListener('input', calcTimesheet));
  calcTimesheet();

  document.getElementById('ts-send-inv').addEventListener('click', () => {
    if (typeof onPushToInvoice === 'function') {
      const nextItems = [{ desc: 'Billable Consulting Hours (Regular)', qty: Number(lastTsSummary.regHrs.toFixed(2)), rate: lastTsSummary.rate }];
      if (lastTsSummary.otHrs > 0) {
        nextItems.push({ desc: 'Billable Consulting Hours (Overtime)', qty: Number(lastTsSummary.otHrs.toFixed(2)), rate: Number(lastTsSummary.otRate.toFixed(2)) });
      }
      onPushToInvoice(nextItems);
      showToast('Loaded timesheet hours into Invoice Studio');
      trackEvent('accountant_timesheet_to_invoice');
    }
  });

  // 3. Loan Amortization & Asset Depreciation
  const schedMode = document.getElementById('sched-mode');
  const schedA = document.getElementById('sched-a');
  const schedB = document.getElementById('sched-b');
  const schedC = document.getElementById('sched-c');
  const schedOut = document.getElementById('sched-out');
  let lastSchedCsv = '';

  function calcSchedule() {
    const mode = schedMode.value;
    const a = Math.max(0, parseFloat(schedA.value) || 0);
    const b = Math.max(0, parseFloat(schedB.value) || 0);
    const yrs = Math.max(1, Math.min(50, parseInt(schedC.value, 10) || 5));

    if (mode === 'amort') {
      const r = b / 100 / 12;
      const n = yrs * 12;
      const pmt = r === 0 ? a / n : (a * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
      let bal = a, totInt = 0;
      const csv = ['Month,Payment,Principal,Interest,RemainingBalance'];
      const preview = ['Mo  | Payment   | Principal | Interest  | Balance'];
      for (let m = 1; m <= n; m++) {
        const interest = bal * r;
        const princ = Math.min(bal, pmt - interest);
        bal = Math.max(0, bal - princ);
        totInt += interest;
        csv.push(`${m},${pmt.toFixed(2)},${princ.toFixed(2)},${interest.toFixed(2)},${bal.toFixed(2)}`);
        if (m <= 12) {
          preview.push(`${String(m).padStart(3)} | ${pmt.toFixed(2).padStart(9)} | ${princ.toFixed(2).padStart(9)} | ${interest.toFixed(2).padStart(9)} | ${bal.toFixed(2).padStart(10)}`);
        }
      }
      lastSchedCsv = csv.join('\n');
      schedOut.textContent = `Monthly Payment: ${pmt.toFixed(2)} · Total Interest: ${totInt.toFixed(2)} (${n} months)\n\n${preview.join('\n')}${n > 12 ? `\n… (${n - 12} more months in CSV export)` : ''}`;
    } else {
      const salvage = Math.min(a, b);
      let book = a;
      const csv = ['Year,OpeningBook,Depreciation,Accumulated,EndingBook'];
      const preview = ['Yr | Opening   | Deprec.   | Accum.    | Ending Book'];
      let accum = 0;
      for (let y = 1; y <= yrs; y++) {
        const open = book;
        let dep = mode === 'sl' ? (a - salvage) / yrs : open * (2 / yrs);
        if (open - dep < salvage) dep = Math.max(0, open - salvage);
        if (y === yrs && open - dep > salvage && mode === 'ddb') dep = open - salvage;
        accum += dep;
        book = Math.max(salvage, open - dep);
        csv.push(`${y},${open.toFixed(2)},${dep.toFixed(2)},${accum.toFixed(2)},${book.toFixed(2)}`);
        preview.push(`${String(y).padStart(2)} | ${open.toFixed(2).padStart(9)} | ${dep.toFixed(2).padStart(9)} | ${accum.toFixed(2).padStart(9)} | ${book.toFixed(2).padStart(11)}`);
      }
      lastSchedCsv = csv.join('\n');
      schedOut.textContent = `${mode === 'sl' ? 'Straight-Line' : 'Double-Declining Balance'} · Cost ${a.toFixed(2)} · Salvage ${salvage.toFixed(2)}\n\n${preview.join('\n')}`;
    }
  }
  schedMode.addEventListener('change', () => {
    if (schedMode.value === 'amort') {
      document.getElementById('sched-l2').textContent = 'Annual Interest Rate (%)';
      if (parseFloat(schedB.value) > 50) schedB.value = '6.0';
    } else {
      document.getElementById('sched-l2').textContent = 'Salvage Value';
      if (parseFloat(schedB.value) <= 50) schedB.value = '2500';
    }
    calcSchedule();
  });
  [schedA, schedB, schedC].forEach((el) => el.addEventListener('input', calcSchedule));
  calcSchedule();

  document.getElementById('sched-csv-dl').addEventListener('click', () => {
    downloadBlob(new Blob([lastSchedCsv], { type: 'text/csv;charset=utf-8' }), `sac-norad-${schedMode.value}-schedule.csv`);
    trackEvent('accountant_schedule_csv', { mode: schedMode.value });
  });
}

export function initBankCsvAnalyzer(parseCsv) {
  const host = document.getElementById('data-bank-host');
  if (!host) return;
  host.innerHTML = `
  <div class="divider" style="margin:18px 0;"></div>
  <div class="toolbar-row">
    <h3 class="panel-title" style="margin:0;">Private Bank / Expense CSV Cashflow Analyzer</h3>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button type="button" id="bank-run" class="btn btn-primary btn-sm">Analyze Cashflow</button>
      <button type="button" id="bank-csv-dl" class="btn btn-secondary btn-sm" disabled>Export Summary CSV</button>
    </div>
  </div>
  <div class="two-col-io">
    <div>
      <label class="field-label" for="bank-csv-in">Paste Bank / Card CSV (Date, Description, Amount — 100% Local)</label>
      <textarea id="bank-csv-in" class="code-area" style="min-height:112px;">Date,Description,Amount
2026-01-05,Client Retainer Payment,4200.00
2026-01-08,Cloud Hosting,-48.50
2026-01-08,Cloud Hosting,-48.50
2026-01-15,Office Supplies,-132.25
2026-02-03,Project Milestone,2850.00
2026-02-11,Software License,-89.00</textarea>
    </div>
    <div>
      <label class="field-label">Accountant Cashflow Summary &amp; Duplicate Flags</label>
      <pre id="bank-out" class="code-pre" style="min-height:112px;">Click Analyze Cashflow to summarize inflows, outflows, monthly totals &amp; duplicate charges…</pre>
    </div>
  </div>`;

  const inp = document.getElementById('bank-csv-in');
  const out = document.getElementById('bank-out');
  const dlBtn = document.getElementById('bank-csv-dl');
  let lastSummaryCsv = '';

  function analyze() {
    const rows = parseCsv(inp.value.trim());
    if (rows.length < 2) return;
    const hdr = rows[0].map((h) => h.toLowerCase());
    let amtIdx = hdr.findIndex((h) => /amount|value|total|eur|usd|debit|credit/.test(h));
    if (amtIdx < 0) amtIdx = rows[0].length - 1;
    let dateIdx = hdr.findIndex((h) => /date|day|time/.test(h));
    if (dateIdx < 0) dateIdx = 0;

    let inflow = 0, outflow = 0, count = 0;
    const byMonth = new Map();
    const seenKeys = new Map();
    const dups = [];

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const dt = String(r[dateIdx] || '').trim();
      const amt = parseFloat(String(r[amtIdx] || '').replace(/[$,€£\s]/g, ''));
      if (!Number.isFinite(amt)) continue;
      count++;
      if (amt >= 0) inflow += amt;
      else outflow += Math.abs(amt);

      const ym = dt.length >= 7 ? dt.slice(0, 7) : 'Unknown';
      const m = byMonth.get(ym) || { in: 0, out: 0 };
      if (amt >= 0) m.in += amt;
      else m.out += Math.abs(amt);
      byMonth.set(ym, m);

      const sig = `${dt}|${amt.toFixed(2)}`;
      if (seenKeys.has(sig)) dups.push(`${dt} · ${r[1] || ''} (${amt.toFixed(2)})`);
      seenKeys.set(sig, true);
    }

    const net = inflow - outflow;
    const mLines = [...byMonth.entries()].sort().map(([ym, v]) => `  ${ym}: +${v.in.toFixed(2)} / -${v.out.toFixed(2)} (Net ${(v.in - v.out).toFixed(2)})`);
    out.textContent =
      `Transactions: ${count}\n` +
      `Total Inflows:  +${inflow.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` +
      `Total Outflows: -${outflow.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` +
      `Net Cashflow:    ${net >= 0 ? '+' : ''}${net.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n` +
      `Potential Duplicate Charges: ${dups.length}${dups.length ? `\n  ⚠ ${dups.join('\n  ⚠ ')}` : ''}\n` +
      `Monthly Breakdown:\n${mLines.join('\n')}`;

    lastSummaryCsv = [
      'Month,Inflows,Outflows,NetCashflow',
      ...[...byMonth.entries()].sort().map(([ym, v]) => `${ym},${v.in.toFixed(2)},${v.out.toFixed(2)},${(v.in - v.out).toFixed(2)}`),
    ].join('\n');
    dlBtn.disabled = false;
    trackEvent('accountant_bank_csv');
  }

  document.getElementById('bank-run').addEventListener('click', analyze);
  dlBtn.addEventListener('click', () => {
    downloadBlob(new Blob([lastSummaryCsv], { type: 'text/csv;charset=utf-8' }), 'sac-norad-cashflow-summary.csv');
  });
}
