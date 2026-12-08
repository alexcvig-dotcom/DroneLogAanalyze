// Helpers shared by diagnosis rules. All times are seconds from log start.

/** Returns true when time `t` is inside one of the [start, end] windows. */
export function inWindows(t, windows) {
  for (const [a, b] of windows) if (t >= a && t <= b) return true;
  return false;
}

/**
 * Scan a series for periods where `test(v)` holds, restricted to `windows`.
 * A period ends when the condition stops or there is a sample gap > maxGap.
 * @returns {{total:number, longest:number, first:number|null, peak:number|null, peakT:number|null, periods:[number,number][]}}
 */
export function periods(s, test, windows, { maxGap = 2, peakFn = Math.abs } = {}) {
  const out = { total: 0, longest: 0, first: null, peak: null, peakT: null, periods: [] };
  if (!s) return out;
  let start = null;
  let prevT = null;
  const close = (end) => {
    const d = end - start;
    out.periods.push([start, end]);
    out.total += d;
    if (d > out.longest) out.longest = d;
    start = null;
  };
  for (let i = 0; i < s.t.length; i++) {
    const t = s.t[i];
    const v = s.v[i];
    const ok = (!windows || inWindows(t, windows)) && test(v);
    if (start !== null && (!ok || (prevT !== null && t - prevT > maxGap))) close(prevT);
    if (ok) {
      if (start === null) {
        start = t;
        if (out.first === null) out.first = t;
      }
      const pv = peakFn(v);
      if (out.peak === null || pv > out.peak) { out.peak = pv; out.peakT = t; }
    }
    prevT = t;
  }
  if (start !== null) close(prevT);
  return out;
}

/** Values of a series inside windows. */
export function valuesIn(s, windows) {
  if (!s) return [];
  const out = [];
  for (let i = 0; i < s.t.length; i++) if (!windows || inWindows(s.t[i], windows)) out.push(s.v[i]);
  return out;
}

export function quantile(values, q) {
  if (!values.length) return null;
  const a = Float64Array.from(values).sort();
  const pos = (a.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

export function mean(values) {
  if (!values.length) return null;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

/** Pearson correlation of two equally long arrays. */
export function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 10) return 0;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Previous-sample lookup of series s at time t (s.t sorted). */
export function valueAt(s, t) {
  if (!s || !s.t.length) return null;
  if (t <= s.t[0]) return s.v[0];
  let lo = 0;
  let hi = s.t.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s.t[mid] <= t) lo = mid; else hi = mid - 1;
  }
  return s.v[lo];
}

/** Build a series from a log type/field, optionally for one instance. */
export function typeSeries(log, type, field, { instCol, inst, scale = 1 } = {}) {
  const ty = log.get(type);
  if (!ty || !ty.data[field] || !ty.data.t) return null;
  const t = [];
  const v = [];
  const ic = instCol && ty.data[instCol];
  for (let i = 0; i < ty.count; i++) {
    if (ic && ic[i] !== inst) continue;
    const x = ty.data[field][i];
    if (typeof x !== 'number' || !Number.isFinite(x)) continue;
    t.push(ty.data.t[i]);
    v.push(x * scale);
  }
  return t.length ? { t, v } : null;
}

/** Distinct instance ids in a type's instance column. */
export function instances(log, type, cols = ['I', 'Instance', 'Inst', 'IMU', 'C']) {
  const ty = log.get(type);
  if (!ty) return { col: null, ids: [] };
  const col = cols.find((c) => ty.data[c]);
  if (!col) return { col: null, ids: [0] };
  return { col, ids: [...new Set(ty.data[col])].sort((a, b) => a - b) };
}

/** Find autopilot texts matching a regex (bin MSG or tlog STATUSTEXT). */
export function findTexts(log, re) {
  return log.texts.filter((x) => re.test(x.text));
}

/** Intersection of two window lists. */
export function intersect(a, b) {
  const out = [];
  for (const [a0, a1] of a) for (const [b0, b1] of b) {
    const s = Math.max(a0, b0);
    const e = Math.min(a1, b1);
    if (e > s) out.push([s, e]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}
