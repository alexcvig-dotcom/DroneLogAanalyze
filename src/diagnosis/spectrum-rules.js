// Diagnosis rules based on the vibration spectrum (see ../spectrum.js).
// Reference: https://ardupilot.org/copter/docs/common-imu-notch-filtering.html
//
// These findings are tuning advice. They are 'info' unless the time-domain
// vibration rules already flagged a problem, so they don't override the
// root-cause ranking on their own.

const MOTOR_FMIN = 30; // Hz: below this a gyro peak is more likely control oscillation than motor noise
const MIN_SNR = 15; // dB above the band median
const LOW_FMIN = 3;
const LOW_FMAX = 20;
const LOW_AMP = 3; // deg/s

const fmt = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : Number(x).toFixed(d));

/** Expected centre frequency of a throttle-based or fixed notch at hover. */
export function notchCentre(n, hoverThr) {
  if (!n.enabled || !(n.freq > 0)) return null;
  if (n.mode === 0 || n.mode == null) return n.freq;
  if (n.mode === 1) {
    if (n.ref > 0 && hoverThr > 0) return n.freq * Math.sqrt(Math.max(hoverThr / n.ref, 1));
    return n.freq;
  }
  return null; // RPM / ESC / in-flight FFT tracking: follows the motors by itself
}

/** Whether frequency f falls in the stop band of notch n (any configured harmonic). */
export function notchCovers(n, f, hoverThr) {
  const c = notchCentre(n, hoverThr);
  if (c == null) return n.enabled && n.mode >= 2; // dynamic tracking modes: assume covered
  const hm = n.harmonics > 0 ? n.harmonics : 1;
  for (let h = 1; h <= 16; h++) {
    if (!(hm & (1 << (h - 1)))) continue;
    const half = Math.max((n.bw || c / 2) / 2, 0.15 * c) * h;
    if (Math.abs(f - c * h) <= half) return true;
  }
  return false;
}

function isMultirotor(ctx) {
  return ctx.vehicle === 'copter' || (ctx.vehicle === 'plane' && ctx.params.get('Q_ENABLE') > 0);
}

export function spectrum(ctx) {
  const sp = ctx.spectrum;
  if (!sp || !sp.source) return [];
  const out = [];
  const t = ctx.air?.[0]?.[0] ?? ctx.flight?.[0]?.[0] ?? 0;
  const gyro = sp.sensors.find((s) => s.kind === 'gyro');
  const vibeBad = (ctx.prior || []).some((f) => f.cat === 'vibration' && f.sev !== 'info');
  const axisName = { x: 'X (Roll)', y: 'Y (Pitch)', z: 'Z (Yaw)' };

  if (gyro && sp.source === 'batch' && isMultirotor(ctx)) {
    const peak = gyro.peaks.find((p) => p.freq >= MOTOR_FMIN && p.snr >= MIN_SNR);
    if (peak) {
      const hover = ctx.params.get('MOT_THST_HOVER') ?? ctx.params.get('Q_M_THST_HOVER');
      const enabled = sp.notches.filter((n) => n.enabled);
      const freq = Math.round(peak.freq);
      const vars = {
        freq, axis: axisName[peak.axis], snr: fmt(peak.snr), amp: fmt(peak.amp, 2),
        bw: Math.round(freq / 2), ref: hover != null ? fmt(hover, 2) : 'MOT_THST_HOVER',
        mode: ctx.log.has('ESC') ? 3 : 1,
      };
      const sev = vibeBad ? 'warning' : 'info';
      if (!enabled.length) {
        out.push({ id: 'fft_notch_off', cat: 'vibration', sev, t, vars });
      } else if (!enabled.some((n) => notchCovers(n, peak.freq, hover))) {
        const n = enabled[0];
        out.push({ id: 'fft_notch_mismatch', cat: 'vibration', sev, t, vars: { ...vars, centre: fmt(notchCentre(n, hover)), prefix: n.prefix } });
      }
    }
  }

  // Low-frequency roll/pitch oscillation (PID tuning or frame flex).
  if (gyro) {
    const df = gyro.freq[1] - gyro.freq[0];
    let best = null;
    for (const ax of ['x', 'y']) {
      for (let k = 1; k < gyro.freq.length - 1; k++) {
        const f = gyro.freq[k];
        if (f < Math.max(LOW_FMIN, 3 * df) || f > Math.min(LOW_FMAX, gyro.fs * 0.45)) continue;
        const a = gyro.axes[ax][k];
        if (a >= LOW_AMP && (!best || a > best.amp)) best = { freq: f, amp: a, axis: ax, k };
      }
    }
    if (best) {
      // Must stand out from its surroundings, not be the tail of slow pilot inputs.
      const arr = gyro.axes[best.axis];
      const w = Math.max(2, Math.round((best.freq * 0.4) / df));
      const left = Math.min(...arr.slice(Math.max(1, best.k - w), best.k));
      const right = Math.min(...arr.slice(best.k + 1, best.k + w + 1));
      if (best.amp >= 2 * left && best.amp >= 2 * right) {
        out.push({ id: sp.source === 'imu' ? 'fft_low_osc_imu' : 'fft_low_osc', cat: 'control', sev: 'info', t, vars: { freq: fmt(best.freq, 1), axis: axisName[best.axis], amp: fmt(best.amp, 1) } });
      }
    }
  }
  return out;
}
