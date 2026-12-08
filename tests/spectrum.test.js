import { describe, it, expect } from 'vitest';
import { fft, welchSpectrum, findPeaks, analyzeSpectrum, notchConfig } from '../src/spectrum.js';
import { spectrum, notchCentre, notchCovers } from '../src/diagnosis/spectrum-rules.js';
import { findingText } from '../src/diagnosis/text.js';
import { LogData } from '../src/parsers/log-data.js';

const sine = (n, fs, f, a = 1, phase = 0) => Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / fs + phase));

describe('fft', () => {
  it('transforms an impulse into a flat spectrum', () => {
    const re = new Float64Array(8);
    const im = new Float64Array(8);
    re[0] = 1;
    fft(re, im);
    for (let k = 0; k < 8; k++) { expect(re[k]).toBeCloseTo(1); expect(im[k]).toBeCloseTo(0); }
  });

  it('recovers frequency and amplitude of a sine', () => {
    const fs = 1000;
    const x = sine(4096, fs, 125, 2).map((v, i) => v + 0.3 * Math.sin(i * 0.37));
    const sp = welchSpectrum(x, fs, 1024);
    const peaks = findPeaks(sp.freq, sp.amp, { fmin: 20, smoothHz: 0 });
    expect(peaks[0].freq).toBeCloseTo(125, 0);
    expect(peaks[0].amp).toBeGreaterThan(1.6);
    expect(peaks[0].amp).toBeLessThan(2.2);
  });

  it('finds two peaks, strongest first, and ignores flat noise', () => {
    const fs = 2000;
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
    const x = sine(8192, fs, 80, 1).map((v, i) => v + 0.4 * Math.sin((2 * Math.PI * 160 * i) / fs) + 0.1 * rnd());
    const sp = welchSpectrum(x, fs, 1024);
    const p = findPeaks(sp.freq, sp.amp, { fmin: 20 });
    expect(p.map((q) => Math.round(q.freq / 5) * 5).slice(0, 2)).toEqual([80, 160]);
    const noise = welchSpectrum(Array.from({ length: 8192 }, rnd), fs, 1024);
    expect(findPeaks(noise.freq, noise.amp, { fmin: 20, minSnrDb: 15 })).toEqual([]);
  });
});

/** Synthetic .bin log with gyro batch samples: a tone at `f` Hz on X. */
function batchLog({ f = 90, params = {}, batches = 6, fs = 2000 } = {}) {
  const log = new LogData('bin');
  const H = ['TimeUS', 'N', 'type', 'instance', 'mul', 'smp_cnt', 'SampleUS', 'smp_rate'];
  const D = ['TimeUS', 'N', 'seqno', 'x', 'y', 'z'];
  const mul = 938;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let b = 0; b < batches; b++) {
    const t0 = 10e6 + b * 1e6;
    log.push('ISBH', H, [t0, b, 1, 0, mul, 1024, t0, fs]);
    // 0.1 rad/s tone (≈ 5.7 deg/s) plus small noise
    const x = sine(1024, fs, f, 0.1, b).map((v) => Math.round((v + 0.002 * rnd()) * mul));
    const y = Array.from({ length: 1024 }, () => Math.round(0.002 * rnd() * mul));
    for (let s = 0; s < 32; s++) {
      const sl = (a) => a.slice(s * 32, s * 32 + 32);
      log.push('ISBD', D, [t0 + s * 100, b, s, sl(x), sl(y), sl(y)]);
    }
  }
  log.push('PARM', ['TimeUS', 'Name', 'Value'], [1, 'MOT_THST_HOVER', 0.3]);
  for (const [k, v] of Object.entries(params)) log.push('PARM', ['TimeUS', 'Name', 'Value'], [1, k, v]);
  log.finalize();
  log.vehicle = 'copter';
  return log;
}

function ctxFor(log, prior = []) {
  return { log, params: log.params, vehicle: 'copter', air: [[0, 100]], flight: [[0, 100]], spectrum: analyzeSpectrum(log, null), prior };
}

describe('analyzeSpectrum', () => {
  it('uses IMU batch samples and finds the motor peak in deg/s', () => {
    const sp = analyzeSpectrum(batchLog(), null);
    expect(sp.source).toBe('batch');
    const g = sp.sensors.find((s) => s.kind === 'gyro');
    expect(g.fs).toBe(2000);
    expect(g.segments).toBe(6);
    expect(g.peaks[0].axis).toBe('x');
    expect(g.peaks[0].freq).toBeCloseTo(90, 0);
    expect(g.peaks[0].amp).toBeGreaterThan(4);
  });

  it('drops a batch with a missing packet', () => {
    const log = batchLog({ batches: 1 });
    log.get('ISBD').data.seqno[5] = 9;
    expect(analyzeSpectrum(log, null).source).toBe(null);
  });

  it('returns no source for tlogs', () => {
    expect(analyzeSpectrum(new LogData('tlog'), null).source).toBe(null);
  });
});

describe('notch helpers', () => {
  it('computes the throttle-based centre at hover', () => {
    const [n] = notchConfig(new Map([['INS_HNTCH_ENABLE', 1], ['INS_HNTCH_FREQ', 60], ['INS_HNTCH_BW', 30], ['INS_HNTCH_MODE', 1], ['INS_HNTCH_REF', 0.25], ['INS_HNTCH_HMNCS', 3]]));
    expect(notchCentre(n, 0.36)).toBeCloseTo(72, 0);
    expect(notchCovers(n, 70, 0.36)).toBe(true);
    expect(notchCovers(n, 144, 0.36)).toBe(true); // 2nd harmonic
    expect(notchCovers(n, 110, 0.36)).toBe(false);
  });
});

describe('spectrum rule', () => {
  it('recommends enabling the harmonic notch with suggested values', () => {
    const f = spectrum(ctxFor(batchLog({ params: { INS_HNTCH_ENABLE: 0 } })));
    expect(f.map((x) => x.id)).toEqual(['fft_notch_off']);
    expect(f[0].sev).toBe('info');
    expect(f[0].vars.freq).toBe(90);
    const txt = findingText(f[0], 'zh');
    expect(txt.fixes.join(' ')).toContain('INS_HNTCH_FREQ = 90');
    expect(txt.fixes.join(' ')).toContain('INS_HNTCH_REF = 0.30');
  });

  it('becomes a warning when vibration is already a problem', () => {
    const f = spectrum(ctxFor(batchLog(), [{ id: 'vibe_elevated', cat: 'vibration', sev: 'warning' }]));
    expect(f[0].sev).toBe('warning');
  });

  it('flags a notch that misses the peak, and stays quiet when it covers it', () => {
    const miss = spectrum(ctxFor(batchLog({ params: { INS_HNTCH_ENABLE: 1, INS_HNTCH_FREQ: 40, INS_HNTCH_BW: 20, INS_HNTCH_MODE: 0, INS_HNTCH_HMNCS: 1 } })));
    expect(miss.map((x) => x.id)).toEqual(['fft_notch_mismatch']);
    expect(findingText(miss[0], 'en').detail).toContain('about 40 Hz');
    const ok = spectrum(ctxFor(batchLog({ params: { INS_HNTCH_ENABLE: 1, INS_HNTCH_FREQ: 88, INS_HNTCH_BW: 40, INS_HNTCH_MODE: 0, INS_HNTCH_HMNCS: 1 } })));
    expect(ok).toEqual([]);
  });

  it('every spectrum finding has zh and en text', () => {
    for (const id of ['fft_notch_off', 'fft_notch_mismatch', 'fft_low_osc', 'fft_low_osc_imu']) {
      for (const l of ['zh', 'en']) expect(findingText({ id, vars: {} }, l).title).not.toBe(id);
    }
  });
});
