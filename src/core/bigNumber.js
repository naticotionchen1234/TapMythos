const BASE_SUFFIXES = ['', 'K', 'M', 'B', 'T'];
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/**
 * 轻量不可变大数类：表示为 m * 10^e，其中 1 <= |m| < 10 或 (m = 0, e = 0)
 */
export class BigNumber {
  constructor(m = 0, e = 0) {
    if (!Number.isFinite(m) || !Number.isFinite(e)) {
      this.m = 0;
      this.e = 0;
      return;
    }
    if (m === 0) {
      this.m = 0;
      this.e = 0;
      return;
    }
    let mantissa = m;
    let exp = Math.trunc(e);
    const frac = e - exp;
    if (frac !== 0) {
      mantissa *= Math.pow(10, frac);
    }
    const sign = mantissa < 0 ? -1 : 1;
    let abs = Math.abs(mantissa);
    if (abs === 0 || !Number.isFinite(abs)) {
      this.m = 0;
      this.e = 0;
      return;
    }
    const shift = Math.floor(Math.log10(abs));
    abs /= Math.pow(10, shift);
    exp += shift;
    if (abs >= 10) {
      abs /= 10;
      exp += 1;
    } else if (abs < 1) {
      abs *= 10;
      exp -= 1;
    }
    this.m = sign * abs;
    this.e = exp;
  }

  static from(value) {
    if (value instanceof BigNumber) {
      return value;
    }
    if (typeof value === 'number') {
      return new BigNumber(value, 0);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return BigNumber.ZERO;
      const match = trimmed.match(/^([+-]?\d*\.?\d+)(?:[eE]([+-]?\d+))?$/);
      if (match) {
        return new BigNumber(parseFloat(match[1]), match[2] ? parseInt(match[2], 10) : 0);
      }
      const parsed = Number(trimmed);
      return Number.isFinite(parsed) ? new BigNumber(parsed, 0) : BigNumber.ZERO;
    }
    if (value && typeof value === 'object' && 'm' in value && 'e' in value) {
      return new BigNumber(Number(value.m), Number(value.e));
    }
    return BigNumber.ZERO;
  }

  static fromJSON(json) {
    return BigNumber.from(json);
  }

  isZero() {
    return this.m === 0;
  }

  isNegative() {
    return this.m < 0;
  }

  abs() {
    return this.m < 0 ? new BigNumber(-this.m, this.e) : this;
  }

  neg() {
    return this.m === 0 ? BigNumber.ZERO : new BigNumber(-this.m, this.e);
  }

  add(other) {
    const b = BigNumber.from(other);
    if (this.m === 0) return b;
    if (b.m === 0) return this;
    const diff = this.e - b.e;
    if (diff > 15) return this;
    if (diff < -15) return b;
    if (diff >= 0) {
      return new BigNumber(this.m + b.m * Math.pow(10, -diff), this.e);
    }
    return new BigNumber(this.m * Math.pow(10, diff) + b.m, b.e);
  }

  sub(other) {
    const b = BigNumber.from(other);
    return this.add(b.neg());
  }

  mul(other) {
    const b = BigNumber.from(other);
    if (this.m === 0 || b.m === 0) return BigNumber.ZERO;
    return new BigNumber(this.m * b.m, this.e + b.e);
  }

  div(other) {
    const b = BigNumber.from(other);
    if (b.m === 0) return BigNumber.ZERO;
    if (this.m === 0) return BigNumber.ZERO;
    return new BigNumber(this.m / b.m, this.e - b.e);
  }

  pow(exponent) {
    const exp = typeof exponent === 'number' ? exponent : BigNumber.from(exponent).toNumber();
    if (exp === 0) return BigNumber.ONE;
    if (this.m === 0) return BigNumber.ZERO;
    const log10Val = (Math.log10(Math.abs(this.m)) + this.e) * exp;
    const sign = this.m < 0 && Math.abs(exp % 2) === 1 ? -1 : 1;
    const intExp = Math.floor(log10Val);
    const fracExp = log10Val - intExp;
    return new BigNumber(sign * Math.pow(10, fracExp), intExp);
  }

  floor() {
    if (this.m === 0) return BigNumber.ZERO;
    if (this.e >= 15) return this;
    const num = this.toNumber();
    return BigNumber.from(Math.floor(num));
  }

  ceil() {
    if (this.m === 0) return BigNumber.ZERO;
    if (this.e >= 15) return this;
    const num = this.toNumber();
    return BigNumber.from(Math.ceil(num));
  }

  round() {
    if (this.m === 0) return BigNumber.ZERO;
    if (this.e >= 15) return this;
    const num = this.toNumber();
    return BigNumber.from(Math.round(num));
  }

  cmp(other) {
    const b = BigNumber.from(other);
    if (this.m === 0 && b.m === 0) return 0;
    if (this.m === 0) return b.m > 0 ? -1 : 1;
    if (b.m === 0) return this.m > 0 ? 1 : -1;
    if (this.m > 0 && b.m < 0) return 1;
    if (this.m < 0 && b.m > 0) return -1;
    const sign = this.m > 0 ? 1 : -1;
    if (this.e !== b.e) return this.e > b.e ? sign : -sign;
    const delta = this.m - b.m;
    if (Math.abs(delta) <= 1e-12) return 0;
    return delta > 0 ? 1 : -1;
  }

  gt(other) { return this.cmp(other) > 0; }
  gte(other) { return this.cmp(other) >= 0; }
  lt(other) { return this.cmp(other) < 0; }
  lte(other) { return this.cmp(other) <= 0; }
  eq(other) { return this.cmp(other) === 0; }

  toNumber() {
    if (this.m === 0) return 0;
    if (this.e > 308) return this.m > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
    if (this.e < -308) return 0;
    return this.m * Math.pow(10, this.e);
  }

  toJSON() {
    return { m: Number(this.m.toPrecision(12)), e: this.e };
  }

  static getSuffixForTier(tier) {
    if (tier < BASE_SUFFIXES.length) {
      return BASE_SUFFIXES[tier];
    }
    const idx = tier - BASE_SUFFIXES.length;
    if (idx < 26 * 26) {
      const first = Math.floor(idx / 26);
      const second = idx % 26;
      return ALPHABET[first] + ALPHABET[second];
    }
    const idx3 = idx - 26 * 26;
    if (idx3 < 26 * 26 * 26) {
      const a = Math.floor(idx3 / (26 * 26));
      const b = Math.floor((idx3 / 26) % 26);
      const c = idx3 % 26;
      return ALPHABET[a] + ALPHABET[b] + ALPHABET[c];
    }
    return null;
  }

  format(mode = 'suffix', decimals = 2) {
    if (this.m === 0) return '0';
    const sign = this.m < 0 ? '-' : '';
    const absM = Math.abs(this.m);

    if (this.e < 3) {
      const num = absM * Math.pow(10, this.e);
      if (Math.abs(num - Math.round(num)) < 1e-6) {
        return `${sign}${Math.round(num)}`;
      }
      if (num < 100) {
        return `${sign}${Number(num.toFixed(1))}`;
      }
      return `${sign}${Math.round(num)}`;
    }

    if (mode === 'scientific') {
      let sciM = Number(absM.toFixed(decimals));
      let sciE = this.e;
      if (sciM >= 10) {
        sciM /= 10;
        sciE += 1;
      }
      return `${sign}${sciM.toFixed(decimals)}e${sciE}`;
    }

    let tier = Math.floor(this.e / 3);
    let scaled = absM * Math.pow(10, this.e - tier * 3);
    let suffix = BigNumber.getSuffixForTier(tier);
    if (suffix === null) {
      return `${sign}${absM.toFixed(decimals)}e${this.e}`;
    }

    const fixed = Number(scaled.toFixed(decimals));
    if (fixed >= 1000) {
      tier += 1;
      scaled /= 1000;
      suffix = BigNumber.getSuffixForTier(tier);
      if (suffix === null) {
        return `${sign}${absM.toFixed(decimals)}e${this.e}`;
      }
    }

    const str = Number(scaled.toFixed(decimals)).toString();
    return `${sign}${str}${suffix}`;
  }

  toString() {
    return this.format('suffix');
  }
}

BigNumber.ZERO = new BigNumber(0, 0);
BigNumber.ONE = new BigNumber(1, 0);

export function formatBigNumber(value, mode = 'suffix', decimals = 2) {
  return BigNumber.from(value).format(mode, decimals);
}

/**
 * 顶部 HUD 核心数字专用紧凑格式：
 * - < 10,000（1万以下）：显示精确整数（如 0、950、9999），最多 4 位
 * - >= 10,000（1万及以上）：1 位小数简写（如 12.3K、1.2M、598.5B、1.5aa），固定紧凑宽度不溢出
 */
export function formatHudNumber(value, mode = 'suffix') {
  const bn = BigNumber.from(value);
  if (bn.m === 0) return '0';
  const sign = bn.m < 0 ? '-' : '';
  const absM = Math.abs(bn.m);

  if (bn.e < 4) {
    const raw = absM * Math.pow(10, bn.e);
    const rounded = Math.round(raw);
    if (rounded >= 10000) {
      return mode === 'scientific' ? `${sign}1.0e4` : `${sign}10K`;
    }
    return `${sign}${rounded}`;
  }

  if (mode === 'scientific') {
    let sciM = Number((absM + 1e-9).toFixed(1));
    let sciE = bn.e;
    if (sciM >= 10) {
      sciM /= 10;
      sciE += 1;
    }
    return `${sign}${sciM.toFixed(1)}e${sciE}`;
  }

  let tier = Math.floor(bn.e / 3);
  let scaled = absM * Math.pow(10, bn.e - tier * 3);
  let suffix = BigNumber.getSuffixForTier(tier);
  if (suffix === null) {
    return `${sign}${(absM + 1e-9).toFixed(1)}e${bn.e}`;
  }

  const fixed = Number((scaled + 1e-9).toFixed(1));
  if (fixed >= 1000) {
    tier += 1;
    scaled /= 1000;
    suffix = BigNumber.getSuffixForTier(tier);
    if (suffix === null) {
      return `${sign}${(absM + 1e-9).toFixed(1)}e${bn.e}`;
    }
  }

  const str = Number((scaled + 1e-9).toFixed(1)).toString();
  return `${sign}${str}${suffix}`;
}

