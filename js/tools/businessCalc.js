// Business & Freelance Finance Calculators mounted inside Invoice Studio (100% local)

export function initBusinessCalculators() {
  const host = document.getElementById('inv-bizcalc-host');
  if (!host) return;

  host.innerHTML = `
<div class="panel-elevated">
  <div class="toolbar-row">
    <h2 class="panel-title" style="margin:0;">Business &amp; Freelance Calculators</h2>
    <span class="badge badge-neutral">Margin · Break-Even · Freelance Rate · ROI · VAT</span>
  </div>
  <div class="two-col-io">
    <div>
      <div class="field">
        <label class="field-label" for="biz-mode">Calculator</label>
        <select id="biz-mode" class="select">
          <option value="margin" selected>Profit Margin &amp; Markup</option>
          <option value="breakeven">Break-Even Point</option>
          <option value="freelance">Freelance Hourly / Day Rate</option>
          <option value="roi">ROI, ROAS &amp; Marketing Funnel (CTR/CPC/CPA)</option>
          <option value="vat">VAT / Sales Tax &amp; Discount</option>
        </select>
      </div>
      <div class="inv-grid-3" id="biz-inputs">
        <div><label class="field-label" id="biz-l1" for="biz-a">Cost ($)</label><input id="biz-a" class="input tabular" type="number" step="any" value="60" /></div>
        <div><label class="field-label" id="biz-l2" for="biz-b">Selling Price ($)</label><input id="biz-b" class="input tabular" type="number" step="any" value="100" /></div>
        <div><label class="field-label" id="biz-l3" for="biz-c">Units / Extra</label><input id="biz-c" class="input tabular" type="number" step="any" value="50" /></div>
      </div>
    </div>
    <div>
      <span class="field-label">Live Financial Breakdown</span>
      <pre id="biz-out" class="code-pre" style="min-height:112px;">—</pre>
    </div>
  </div>
</div>
`;

  const modeSel = document.getElementById('biz-mode');
  const l1 = document.getElementById('biz-l1');
  const l2 = document.getElementById('biz-l2');
  const l3 = document.getElementById('biz-l3');
  const aIn = document.getElementById('biz-a');
  const bIn = document.getElementById('biz-b');
  const cIn = document.getElementById('biz-c');
  const outEl = document.getElementById('biz-out');

  const PRESETS = {
    margin: ['Unit Cost', 'Selling Price', 'Units Sold', 60, 100, 50],
    breakeven: ['Fixed Costs', 'Unit Price', 'Unit Var. Cost', 5000, 80, 30],
    freelance: ['Target Annual Net', 'Billable Hrs/Wk', 'Tax & Overhead %', 90000, 28, 30],
    roi: ['Ad / Project Spend', 'Total Revenue', 'Conversions', 1200, 4800, 40],
    vat: ['Base Amount', 'VAT / Tax %', 'Discount %', 250, 19, 10],
  };

  function applyModeDefaults() {
    const p = PRESETS[modeSel.value] || PRESETS.margin;
    l1.textContent = p[0];
    l2.textContent = p[1];
    l3.textContent = p[2];
    aIn.value = String(p[3]);
    bIn.value = String(p[4]);
    cIn.value = String(p[5]);
    compute();
  }

  function compute() {
    const a = parseFloat(aIn.value) || 0;
    const b = parseFloat(bIn.value) || 0;
    const c = parseFloat(cIn.value) || 0;
    const m = modeSel.value;

    if (m === 'margin') {
      const profit = b - a;
      const margin = b > 0 ? (profit / b) * 100 : 0;
      const markup = a > 0 ? (profit / a) * 100 : 0;
      outEl.textContent = [
        `Gross Profit:  ${profit.toFixed(2)} / unit`,
        `Profit Margin: ${margin.toFixed(2)}%`,
        `Markup:        ${markup.toFixed(2)}%`,
        `Total (${c}u): Revenue ${(b * c).toFixed(2)} · Net Profit ${(profit * c).toFixed(2)}`,
      ].join('\n');
    } else if (m === 'breakeven') {
      const contrib = b - c;
      if (contrib <= 0) {
        outEl.textContent = 'Unit Price must exceed Unit Variable Cost to break even.';
        return;
      }
      const units = Math.ceil(a / contrib);
      outEl.textContent = [
        `Contribution Margin: ${contrib.toFixed(2)} / unit (${((contrib / b) * 100).toFixed(1)}%)`,
        `Break-Even Units:    ${units.toLocaleString()} units`,
        `Break-Even Revenue:  ${(units * b).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ].join('\n');
    } else if (m === 'freelance') {
      const grossAnnual = a / Math.max(0.1, 1 - c / 100);
      const billableHours = Math.max(1, b * 46); // 46 working weeks/year
      const hourly = grossAnnual / billableHours;
      outEl.textContent = [
        `Gross Annual Target: ${grossAnnual.toLocaleString(undefined, { maximumFractionDigits: 0 })} (46 billable wks)`,
        `Recommended Hourly:  ${hourly.toFixed(2)} / hr`,
        `Recommended Day (8h):${(hourly * 8).toFixed(2)} / day`,
        `Monthly Retainer:    ${(grossAnnual / 12).toFixed(2)} / mo`,
      ].join('\n');
    } else if (m === 'roi') {
      const net = b - a;
      const roi = a > 0 ? (net / a) * 100 : 0;
      const roas = a > 0 ? b / a : 0;
      const cpa = c > 0 ? a / c : 0;
      outEl.textContent = [
        `Net Return: ${net.toFixed(2)}`,
        `ROI:        ${roi.toFixed(1)}%`,
        `ROAS:       ${roas.toFixed(2)}x`,
        `CPA / AOV:  CPA ${cpa.toFixed(2)} · Avg Order ${(c > 0 ? b / c : 0).toFixed(2)}`,
      ].join('\n');
    } else {
      const discAmt = a * (c / 100);
      const afterDisc = a - discAmt;
      const vatAmt = afterDisc * (b / 100);
      const gross = afterDisc + vatAmt;
      const reverseNet = a / (1 + b / 100);
      outEl.textContent = [
        `After ${c}% Discount: ${afterDisc.toFixed(2)} (−${discAmt.toFixed(2)})`,
        `VAT / Tax (${b}%):  +${vatAmt.toFixed(2)}`,
        `Final Gross Total:  ${gross.toFixed(2)}`,
        `If ${a.toFixed(2)} incl. VAT: Net ${reverseNet.toFixed(2)} + Tax ${(a - reverseNet).toFixed(2)}`,
      ].join('\n');
    }
  }

  modeSel.addEventListener('change', applyModeDefaults);
  [aIn, bIn, cIn].forEach((el) => el.addEventListener('input', compute));
  compute();
}
