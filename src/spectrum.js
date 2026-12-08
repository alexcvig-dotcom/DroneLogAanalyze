// Vibration spectrum (FFT) analysis.
//
// Sources, best first:
//   1. IMU batch sampling (ISBH/ISBD, enabled with INS_LOG_BAT_MASK): raw gyro /
//      accel samples at the sensor rate (1–8 kHz), the data ArduPilot's own
//      FFT tools and the harmonic-notch tuning guide use.
//   2. Regular IMU messages (IMU.GyrX/AccX…). Their rate is set by the logging
//      rate, often only 25–400 Hz, so motor noise (usually 50–300 Hz) may be
//      above Nyquist; they still show low-frequency oscillation.
// Reference: https://ardupilot.org/copter/docs/common-imu-batchsampling.html
//            https://ardupilot.org/copter/docs/common-imu-notch-filtering.html

const AXES = ['x', 'y', 'z'];
const RAD2DEG = 180 / Math.PI;
const MAX_SEGMENTS = 400; // per sensor, to bound CPU on long logs

/** In-place iterative radix-2 FFT. re/im lengths must be the same power of two. */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

const hannCache = new Map();
function hann(n) {
  let w = hannCache.get(n);
  if (!w) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    hannCache.set(n, w);
  }
  return w;
}

/** Largest power of two <= n. */
export function pow2Floor(n) {
  let p = 1;
  while (p * 2 <= n) p *= 2;
  return p;
}

/**
 * Accumulates Hann-windowed power spectra of equally long segments (Welch's method).
 * The result is an amplitude spectrum: a sine of amplitude A shows a peak of about A.
 */
export class Welch {
  constructor(nfft) {
    this.nfft = nfft;
    this.sum = new Float64Array(nfft / 2 + 1);
    this.count = 0;
    this.re = new Float64Array(nfft);
    this.im = new Float64Array(nfft);
  }

  /** Add one segment (array-like of nfft samples, starting at `off`). */
  add(seg, off = 0) {
    const n = this.nfft;
    const w = hann(n);
    let m = 0;
    for (let i = 0; i < n; i++) m += seg[off + i];
    m /= n;
    const { re, im } = this;
    for (let i = 0; i < n; i++) { re[i] = (seg[off + i] - m) * w[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= n / 2; k++) this.sum[k] += re[k] * re[k] + im[k] * im[k];
    this.count++;
  }

  /** Amplitude per bin (Hann coherent gain 0.5 compensated). */
  amplitude() {
    const n = this.nfft;
    const out = new Float64Array(n / 2 + 1);
    if (!this.count) return out;
    for (let k = 0; k <= n / 2; k++) out[k] = (Math.sqrt(this.sum[k] / this.count) * 4) / n;
    return out;
  }
}

/** Spectrum of one continuous signal split into 50%-overlapping segments. */
export function welchSpectrum(samples, fs, nfft = 1024) {
  nfft = Math.min(nfft, pow2Floor(samples.length));
  if (nfft < 32) return null;
  const w = new Welch(nfft);
  const hop = nfft / 2;
  for (let off = 0; off + nfft <= samples.length; off += hop) w.add(samples, off);
  return { freq: freqAxis(nfft, fs), amp: w.amplitude() };
}

function freqAxis(nfft, fs) {
  return Array.from({ length: nfft / 2 + 1 }, (_, k) => (k * fs) / nfft);
}

function median(a) {
  const s = Float64Array.from(a).sort();
  return s.length ? s[s.length >> 1] : 0;
}

/** Centred moving average with half-width h bins. */
function smooth(a, h) {
  if (!h) return a;
  const out = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - h); j <= Math.min(a.length - 1, i + h); j++) { s += a[j]; n++; }
    out[i] = s / n;
  }
  return out;
}

/**
 * Find resonance peaks in [fmin, fmax], strongest first.
 * A peak is a local maximum of the smoothed spectrum that rises at least `minProm` (ratio)
 * above the lowest point on each side within ±30 % of its frequency, so broad humps count
 * but filter roll-off and ripple do not. snr is in dB above the band's median level.
 * @returns {{freq:number, amp:number, snr:number}[]}
 */
export function findPeaks(freq, raw, { fmin = 5, fmax = Infinity, minSnrDb = 6, minProm = 1.5, minSep = 0.15, maxPeaks = 5, smoothHz = 2 } = {}) {
  if (freq.length < 16) return [];
  const df = freq[1] - freq[0];
  // Throttle changes smear motor peaks over several Hz: smooth before looking for maxima.
  const h = Math.max(0, Math.round(smoothHz / df));
  const amp = smooth(raw, h);
  const band = [];
  for (let k = 1; k < amp.length; k++) if (freq[k] >= fmin && freq[k] <= fmax) band.push(amp[k]);
  if (band.length < 8) return [];
  const floor = median(band) || 1e-12;
  const cand = [];
  for (let k = 1; k < amp.length - 1; k++) {
    if (freq[k] < fmin || freq[k] > fmax) continue;
    if (amp[k] < amp[k - 1] || amp[k] < amp[k + 1]) continue;
    const snr = 20 * Math.log10(amp[k] / floor);
    if (snr < minSnrDb) continue;
    const w = Math.max(3, Math.round((freq[k] * 0.3) / df));
    let left = Infinity;
    let right = Infinity;
    for (let j = Math.max(1, k - w); j < k; j++) left = Math.min(left, amp[j]);
    for (let j = k + 1; j <= Math.min(amp.length - 1, k + w); j++) right = Math.min(right, amp[j]);
    if (amp[k] < left * minProm || amp[k] < right * minProm) continue;
    // Refine the frequency with parabolic interpolation on the log magnitude.
    const a = Math.log(amp[k - 1] || 1e-12);
    const b = Math.log(amp[k] || 1e-12);
    const c = Math.log(amp[k + 1] || 1e-12);
    const d = a - 2 * b + c;
    const p = d ? (0.5 * (a - c)) / d : 0;
    // Report the unsmoothed peak height so a pure tone keeps its true amplitude.
    let peakAmp = amp[k];
    for (let j = Math.max(0, k - h); j <= Math.min(raw.length - 1, k + h); j++) peakAmp = Math.max(peakAmp, raw[j]);
    cand.push({ freq: freq[k] + p * df, amp: peakAmp, snr });
  }
  cand.sort((x, y) => y.amp - x.amp);
  const out = [];
  for (const c of cand) {
    // Skip shoulders of a stronger peak.
    if (out.some((o) => Math.abs(o.freq - c.freq) < Math.max(3 * df, o.freq * minSep))) continue;
    out.push(c);
    if (out.length >= maxPeaks) break;
  }
  return out;
}

function inWindows(t, windows) {
  if (!windows) return true;
  for (const [a, b] of windows) if (t >= a && t <= b) return true;
  return false;
}

/** Collect IMU batch-sampling segments per sensor: key 'gyro:0' -> {kind, inst, fs, segs:[{t, x, y, z}]} */
function batchSegments(log, windows) {
  const H = log.get('ISBH');
  const D = log.get('ISBD');
  if (!H || !D || !D.data.x) return [];
  const byN = new Map();
  const hd = H.data;
  for (let i = 0; i < H.count; i++) {
    const kind = hd.type[i] === 1 ? 'gyro' : 'accel';
    byN.set(hd.N[i], {
      kind, inst: hd.instance[i], mul: hd.mul[i] || 1, cnt: hd.smp_cnt[i], fs: hd.smp_rate[i], t: hd.t[i],
      x: [], y: [], z: [], next: 0, bad: false,
    });
  }
  const dd = D.data;
  for (let i = 0; i < D.count; i++) {
    const b = byN.get(dd.N[i]);
    if (!b || b.bad) continue;
    if (dd.seqno[i] !== b.next) { b.bad = true; continue; } // lost a packet: discontinuous
    b.next++;
    for (const a of AXES) for (const v of dd[a][i]) b[a].push(v / b.mul);
  }
  const groups = new Map();
  for (const b of byN.values()) {
    if (b.bad || b.x.length < 64 || !(b.fs > 0)) continue;
    // A new batch with a reused N while the old one was incomplete would still be marked bad above.
    if (!inWindows(b.t, windows)) continue;
    const key = `${b.kind}:${b.inst}`;
    const g = groups.get(key) || { kind: b.kind, inst: b.inst, fsList: [], segs: [] };
    g.fsList.push(b.fs);
    const scale = b.kind === 'gyro' ? RAD2DEG : 1;
    g.segs.push({ t: b.t, x: b.x.map((v) => v * scale), y: b.y.map((v) => v * scale), z: b.z.map((v) => v * scale) });
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ ...g, fs: median(g.fsList) }));
}

/** Split regular IMU messages into evenly sampled segments. */
function imuSegments(log, windows, nfft) {
  const ty = log.get('IMU');
  if (!ty || !ty.data.t || !ty.data.GyrX) return [];
  const instCol = ['I', 'IMU', 'Instance'].find((c) => ty.data[c]);
  const ids = instCol ? [...new Set(ty.data[instCol])].sort((a, b) => a - b) : [0];
  const inst = ids[0];
  const rows = [];
  for (let i = 0; i < ty.count; i++) if (!instCol || ty.data[instCol][i] === inst) rows.push(i);
  if (rows.length < nfft) return [];
  const tt = rows.map((i) => ty.data.t[i]);
  const dts = [];
  for (let k = 1; k < tt.length; k += Math.max(1, Math.floor(tt.length / 5000))) dts.push(tt[k] - tt[k - 1]);
  const dt = median(dts.filter((x) => x > 0));
  if (!(dt > 0)) return [];
  const fs = 1 / dt;
  // Continuous runs (no gaps > 1.5 sample periods) inside the flight windows.
  const runs = [];
  let start = 0;
  for (let k = 1; k <= rows.length; k++) {
    const brk = k === rows.length || tt[k] - tt[k - 1] > dt * 1.5 || !inWindows(tt[k], windows) || !inWindows(tt[k - 1], windows);
    if (brk) {
      if (k - start >= nfft && inWindows(tt[start], windows)) runs.push([start, k]);
      start = k;
    }
  }
  let starts = [];
  for (const [a, b] of runs) for (let s = a; s + nfft <= b; s += nfft / 2) starts.push(s);
  if (starts.length > MAX_SEGMENTS) {
    const step = starts.length / MAX_SEGMENTS;
    starts = Array.from({ length: MAX_SEGMENTS }, (_, i) => starts[Math.floor(i * step)]);
  }
  const make = (kind, fields, scale) => {
    const segs = [];
    {
      for (const s of starts) {
        const seg = { t: tt[s] };
        AXES.forEach((ax, j) => {
          const col = ty.data[fields[j]];
          seg[ax] = rows.slice(s, s + nfft).map((i) => col[i] * scale);
        });
        segs.push(seg);
      }
    }
    return { kind, inst, fs, segs };
  };
  return [make('gyro', ['GyrX', 'GyrY', 'GyrZ'], RAD2DEG), make('accel', ['AccX', 'AccY', 'AccZ'], 1)].filter((g) => g.segs.length);
}

function spectrumOf(group, nfft) {
  const n = Math.min(nfft, pow2Floor(Math.min(...group.segs.map((s) => s.x.length))));
  if (n < 32) return null;
  let segs = group.segs;
  if (segs.length > MAX_SEGMENTS) {
    const step = segs.length / MAX_SEGMENTS;
    segs = Array.from({ length: MAX_SEGMENTS }, (_, i) => segs[Math.floor(i * step)]);
  }
  const axes = {};
  for (const ax of AXES) {
    const w = new Welch(n);
    for (const s of segs) {
      // Batches longer than n: average all 50%-overlapping sub-segments.
      for (let off = 0; off + n <= s[ax].length; off += n / 2) w.add(s[ax], off);
    }
    axes[ax] = Array.from(w.amplitude());
  }
  const freq = freqAxis(n, group.fs);
  const fmax = group.fs / 2;
  const peaks = [];
  for (const ax of AXES) {
    for (const p of findPeaks(freq, axes[ax], { fmin: Math.max(group.fs >= 200 ? 20 : 2, (3 * group.fs) / n), fmax: fmax * 0.95 })) peaks.push({ ...p, axis: ax });
  }
  peaks.sort((a, b) => b.amp - a.amp);
  return {
    kind: group.kind, inst: group.inst, fs: group.fs, nfft: n, segments: segs.length,
    unit: group.kind === 'gyro' ? 'deg/s' : 'm/s²', freq, axes, peaks,
  };
}

/** Notch filters configured in the parameters (INS_HNTCH_* and INS_HNTC2_*). */
export function notchConfig(params) {
  const out = [];
  for (const pre of ['INS_HNTCH_', 'INS_HNTC2_']) {
    if (!params.has(`${pre}ENABLE`)) continue;
    out.push({
      prefix: pre,
      enabled: params.get(`${pre}ENABLE`) > 0,
      freq: params.get(`${pre}FREQ`),
      bw: params.get(`${pre}BW`),
      mode: params.get(`${pre}MODE`),
      ref: params.get(`${pre}REF`),
      harmonics: params.get(`${pre}HMNCS`),
    });
  }
  return out;
}

/**
 * Compute vibration spectra for a log.
 * @param {import('./parsers/log-data.js').LogData} log
 * @param {[number, number][]} [windows] flight windows to analyse (default: whole log)
 */
export function analyzeSpectrum(log, windows, { nfft = 1024 } = {}) {
  const res = { source: null, sensors: [], notches: notchConfig(log.params), postFilter: false, batchEnabled: (log.params.get('INS_LOG_BAT_MASK') ?? 0) > 0 };
  if (log.format !== 'bin') return res;
  const win = windows && windows.length ? windows : null;
  let groups = batchSegments(log, win);
  if (groups.length) {
    res.source = 'batch';
    const opt = log.params.get('INS_LOG_BAT_OPT') ?? 0;
    res.postFilter = (opt & 2) !== 0 && (opt & 4) === 0;
  } else {
    groups = imuSegments(log, win, 256);
    if (groups.length && groups[0].fs >= 20) res.source = 'imu';
    else groups = [];
  }
  // Keep the first instance of each sensor kind (the primary IMU).
  const pick = new Map();
  for (const g of groups.sort((a, b) => a.inst - b.inst)) if (!pick.has(g.kind)) pick.set(g.kind, g);
  for (const kind of ['gyro', 'accel']) {
    const g = pick.get(kind);
    const s = g && spectrumOf(g, res.source === 'imu' ? 256 : nfft);
    if (s) res.sensors.push(s);
  }
  if (!res.sensors.length) res.source = null;
  return res;
}
