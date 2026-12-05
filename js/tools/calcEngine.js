// Pure-JS Barcode (Code128B + EAN-13/UPC-A), Unit, Math, Finance & Health Engine (100% local)

// =========================================================================
// 1. Vector Barcode Encoders (Code 128B & EAN-13 / UPC-A)
// =========================================================================
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
];

function encodeCode128B(text) {
  const clean = (text || 'SAC-NORAD').replace(/[^\x20-\x7E]/g, '').slice(0, 48) || 'SAC-NORAD';
  const codes = [104]; // Start B
  let sum = 104;
  for (let i = 0; i < clean.length; i++) {
    const c = clean.charCodeAt(i) - 32;
    codes.push(c);
    sum += c * (i + 1);
  }
  codes.push(sum % 103);
  codes.push(106); // Stop
  let bits = '';
  for (const code of codes) {
    const pat = CODE128_PATTERNS[code];
    for (let i = 0; i < pat.length; i++) {
      bits += (i % 2 === 0 ? '1' : '0').repeat(Number(pat[i]));
    }
  }
  return { bits, label: clean };
}

const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

function encodeEan13(raw, isUpc = false) {
  let digits = (raw || '').replace(/\D/g, '');
  if (isUpc) {
    digits = digits.padEnd(11, '0').slice(0, 11);
    let odd = 0, even = 0;
    for (let i = 0; i < 11; i++) (i % 2 === 0 ? (odd += Number(digits[i])) : (even += Number(digits[i])));
    const chk = (10 - ((odd * 3 + even) % 10)) % 10;
    digits = '0' + digits + chk;
  } else {
    digits = digits.padEnd(12, '0').slice(0, 12);
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
    const chk = (10 - (sum % 10)) % 10;
    digits += chk;
  }
  const parity = EAN_PARITY[Number(digits[0])];
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (parity[i - 1] === 'L' ? EAN_L : EAN_G)[Number(digits[i])];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += EAN_R[Number(digits[i])];
  bits += '101';
  return { bits, label: isUpc ? digits.slice(1) : digits };
}

export function buildBarcodeSvg(value, type = 'code128') {
  const { bits, label } = type === 'ean13' ? encodeEan13(value, false) : type === 'upc' ? encodeEan13(value, true) : encodeCode128B(value);
  const barW = 2;
  const padX = 16;
  const barH = 74;
  const totalW = bits.length * barW + padX * 2;
  const totalH = barH + 34;
  const rects = [];
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') rects.push(`<rect x="${padX + i * barW}" y="10" width="${barW}" height="${barH}" fill="#1d1d1f"/>`);
  }
  const esc = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" style="max-width:100%;height:auto;">
  <rect width="100%" height="100%" rx="8" fill="#ffffff"/>
  ${rects.join('')}
  <text x="${totalW / 2}" y="${barH + 26}" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="13" font-weight="600" fill="#1d1d1f">${esc}</text>
</svg>`;
}

// =========================================================================
// 2. Universal Unit Converter (8 Categories)
// =========================================================================
export const UNIT_GROUPS = {
  length: {
    label: 'Length',
    units: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
  },
  weight: {
    label: 'Weight / Mass',
    units: { kg: 1, g: 0.001, mg: 0.000001, lb: 0.45359237, oz: 0.028349523125, t: 1000 },
  },
  temp: {
    label: 'Temperature',
    units: { C: 1, F: 1, K: 1 },
  },
  speed: {
    label: 'Speed',
    units: { 'km/h': 1 / 3.6, 'm/s': 1, mph: 0.44704, knots: 0.514444 },
  },
  area: {
    label: 'Area',
    units: { 'm²': 1, 'km²': 1e6, 'ft²': 0.09290304, acre: 4046.8564224, ha: 10000 },
  },
  volume: {
    label: 'Volume',
    units: { L: 1, mL: 0.001, 'US gal': 3.785411784, cup: 0.2365882365, 'fl oz': 0.0295735296, 'm³': 1000 },
  },
  bytes: {
    label: 'Data Storage (Binary)',
    units: { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
  },
};

export function convertUnitValue(group, val, fromUnit, toUnit) {
  if (!Number.isFinite(val)) return NaN;
  if (group === 'temp') {
    const c = fromUnit === 'C' ? val : fromUnit === 'F' ? ((val - 32) * 5) / 9 : val - 273.15;
    return toUnit === 'C' ? c : toUnit === 'F' ? (c * 9) / 5 + 32 : c + 273.15;
  }
  const tbl = UNIT_GROUPS[group]?.units;
  if (!tbl || !tbl[fromUnit] || !tbl[toUnit]) return NaN;
  return (val * tbl[fromUnit]) / tbl[toUnit];
}

// =========================================================================
// 3. Roman Numerals, Number -> Words & Statistics / Math
// =========================================================================
const ROMAN_PAIRS = [
  [1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],
  [50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I'],
];

export function toRoman(n) {
  let num = Math.floor(n);
  if (num < 1 || num > 3999) return '1–3999 only';
  let out = '';
  for (const [v, sym] of ROMAN_PAIRS) {
    while (num >= v) {
      out += sym;
      num -= v;
    }
  }
  return out;
}

export function fromRoman(str) {
  const map = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const s = (str || '').toUpperCase().trim();
  if (!/^[IVXLCDM]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = map[s[i]], next = map[s[i + 1]] || 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];

function chunkToWords(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(' ');
}

export function numberToWords(num) {
  if (!Number.isFinite(num)) return 'Invalid number';
  if (num === 0) return 'zero';
  const neg = num < 0 ? 'minus ' : '';
  let n = Math.floor(Math.abs(num));
  if (n > 999999999999) return 'Up to 999 billion supported';
  const scales = ['', 'thousand', 'million', 'billion'];
  const parts = [];
  let idx = 0;
  while (n > 0) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(`${chunkToWords(chunk)}${scales[idx] ? ' ' + scales[idx] : ''}`);
    n = Math.floor(n / 1000);
    idx++;
  }
  return neg + parts.join(' ');
}

export function computeStatistics(rawList) {
  const nums = (rawList || '')
    .split(/[\s,;]+/)
    .map((s) => parseFloat(s))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (!nums.length) return 'Enter numbers separated by spaces or commas (e.g. 12, 18, 22, 25, 31)';
  const n = nums.length;
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
  const variance = nums.reduce((acc, x) => acc + Math.pow(x - mean, 2), 0) / n;
  const stdDev = Math.sqrt(variance);
  const pct = (p) => {
    const pos = (p / 100) * (n - 1);
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return nums[lo] + (nums[hi] - nums[lo]) * (pos - lo);
  };
  return [
    `Count: ${n} · Sum: ${sum.toFixed(4).replace(/\.?0+$/, '')}`,
    `Mean: ${mean.toFixed(4)} · Median: ${median.toFixed(4)}`,
    `Min: ${nums[0]} · Max: ${nums[n - 1]} · Range: ${(nums[n - 1] - nums[0]).toFixed(4).replace(/\.?0+$/, '')}`,
    `Std Dev (σ): ${stdDev.toFixed(4)} · Variance: ${variance.toFixed(4)}`,
    `Percentiles: P25=${pct(25).toFixed(2)} · P50=${pct(50).toFixed(2)} · P75=${pct(75).toFixed(2)} · P90=${pct(90).toFixed(2)}`,
  ].join('\n');
}

export function analyzeIntegerMath(a, b) {
  const n = Math.floor(Math.abs(a)) || 0;
  const m = Math.floor(Math.abs(b)) || 1;
  const gcd = (x, y) => (y === 0 ? x : gcd(y, x % y));
  const g = gcd(n, m) || 1;
  const lcm = n && m ? (n / g) * m : 0;
  const isPrime = (x) => {
    if (x < 2) return false;
    for (let i = 2; i * i <= x; i++) if (x % i === 0) return false;
    return true;
  };
  let fact = 'Too large (>20)';
  if (n <= 20) {
    let f = 1;
    for (let i = 2; i <= n; i++) f *= i;
    fact = f.toLocaleString();
  }
  const pctChange = a !== 0 ? (((b - a) / Math.abs(a)) * 100).toFixed(2) : '—';
  return [
    `${a} → ${b}: Change = ${pctChange}% · ${a}% of ${b} = ${((a / 100) * b).toFixed(2)}`,
    `GCD(${n}, ${m}) = ${g} · LCM = ${lcm.toLocaleString()} · ${n} mod ${m} = ${n % m}`,
    `Prime(${n}): ${isPrime(n) ? 'Yes (Prime)' : 'No'} · ${n}! = ${fact}`,
    `Roman(${n}): ${toRoman(n)}`,
    `Words: ${numberToWords(n)}`,
  ].join('\n');
}
