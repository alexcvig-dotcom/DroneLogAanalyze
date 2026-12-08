// Pure helpers for charting (no DOM), so they can be unit tested.

const GAP_SEC = 1.5; // gaps longer than this stay empty

/**
 * Bucket a raw series onto a uniform grid over [t0, t1].
 * agg: 'mean' or 'max' (keeps spikes visible, used for vibration).
 */
export function resample(s, t0, t1, n, agg = 'mean') {
  const out = new Array(n).fill(null);
  if (!s || !s.t.length || t1 <= t0) return out;
  const dt = (t1 - t0) / n;
  // first index >= t0 - dt
  let lo = 0;
  let hi = s.t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s.t[mid] < t0) lo = mid + 1; else hi = mid;
  }
  const sum = new Float64Array(n);
  const cnt = new Uint32Array(n);
  for (let i = Math.max(0, lo - 1); i < s.t.length; i++) {
    const x = s.t[i];
    if (x > t1) {
      // keep one point past the edge so lines reach the border
      const b = n - 1;
      if (!cnt[b]) { sum[b] = s.v[i]; cnt[b] = 1; }
      break;
    }
    const b = Math.min(n - 1, Math.max(0, Math.floor((x - t0) / dt)));
    const v = s.v[i];
    if (agg === 'max') {
      if (!cnt[b] || v > sum[b]) sum[b] = v;
      cnt[b] = 1;
    } else {
      sum[b] += v;
      cnt[b]++;
    }
  }
  for (let b = 0; b < n; b++) if (cnt[b]) out[b] = agg === 'max' ? sum[b] : sum[b] / cnt[b];
  // When zoomed in, buckets are narrower than the sample interval. Carry the last
  // value forward over short gaps so the cursor readout always shows a number.
  const maxGap = Math.max(1, Math.ceil(GAP_SEC / dt));
  let last = null;
  let since = 0;
  for (let b = 0; b < n; b++) {
    if (out[b] != null) { last = out[b]; since = 0; } else if (last != null && ++since <= maxGap) out[b] = last;
  }
  return out;
}

export function grid(t0, t1, n) {
  const dt = (t1 - t0) / n;
  const g = new Array(n);
  for (let i = 0; i < n; i++) g[i] = t0 + (i + 0.5) * dt;
  return g;
}

export function fmtClock(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

