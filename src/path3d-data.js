// Data for the 3D flight replay: GPS track converted to local metres around the
// first fix, with attitude, speed and flight mode available at any time.
// Pure functions (no Three.js), so they can be unit tested in Node.

const R_EARTH = 6378137;
const DEG = Math.PI / 180;

/** Index of the last sample with t[i] <= time (0 if before the start). */
export function indexAt(ts, time) {
  let lo = 0;
  let hi = ts.length - 1;
  if (hi < 0 || time <= ts[0]) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ts[mid] <= time) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** Linear interpolation of a {t, v} series at `time` (null if missing). */
export function lerpSeries(s, time, { angle = false } = {}) {
  if (!s || !s.t.length) return null;
  const i = indexAt(s.t, time);
  if (i >= s.t.length - 1 || time <= s.t[0]) return s.v[i];
  const t0 = s.t[i];
  const t1 = s.t[i + 1];
  const f = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 0;
  let d = s.v[i + 1] - s.v[i];
  if (angle) d = ((d + 540) % 360) - 180; // shortest way round
  return s.v[i] + d * f;
}

/**
 * Build replay data.
 * @param {[number, number, number, number|null][]} track [t, lat, lng, alt]
 * @param {Record<string, {t:number[], v:number[]}>} S series from extractSeries
 * @param {{t:number, name:string}[]} modes
 * @param {{t:number, label:string, kind:string}[]} events
 */
export function buildPath3d(track, S, modes = [], events = []) {
  if (!track || track.length < 2) return null;
  const [, lat0, lng0] = track[0];
  const kx = R_EARTH * DEG * Math.cos(lat0 * DEG);
  const ky = R_EARTH * DEG;

  const t = [];
  const x = [];
  const y = [];
  const z = [];
  for (const [ti, lat, lng, alt] of track) {
    if (t.length && ti <= t[t.length - 1]) continue; // keep time strictly increasing
    t.push(ti);
    x.push((lng - lng0) * kx); // east
    y.push((lat - lat0) * ky); // north
    z.push(Number.isFinite(alt) ? alt : (z.length ? z[z.length - 1] : 0)); // up (relative altitude)
  }
  const n = t.length;
  if (n < 2) return null;

  // Ground speed: logged value if present, otherwise from successive fixes.
  const spd = new Array(n);
  for (let i = 0; i < n; i++) {
    const logged = S.gpsSpd ? lerpSeries(S.gpsSpd, t[i]) : null;
    if (logged != null && Number.isFinite(logged)) { spd[i] = logged; continue; }
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dt = t[b] - t[a];
    spd[i] = dt > 0 ? Math.hypot(x[b] - x[a], y[b] - y[a]) / dt : 0;
  }

  const mm = (a, lo = Infinity, hi = -Infinity) => { for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
  const [minX, maxX] = mm(x);
  const [minY, maxY] = mm(y);
  const [minZ, maxZ] = mm(z, 0, 1);
  const bounds = { minX, maxX, minY, maxY, minZ, maxZ };
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, bounds.maxZ - bounds.minZ, 10);

  const modeList = modes.filter((m) => m && m.name).slice().sort((a, b) => a.t - b.t);
  const modeAt = (time) => {
    let name = modeList.length ? modeList[0].name : '';
    for (const m of modeList) { if (m.t <= time) name = m.name; else break; }
    return name;
  };

  const pos = (time) => {
    const i = indexAt(t, time);
    if (i >= n - 1 || time <= t[0]) return { x: x[i], y: y[i], z: z[i], spd: spd[i] };
    const f = Math.min(1, Math.max(0, (time - t[i]) / (t[i + 1] - t[i])));
    const l = (a) => a[i] + (a[i + 1] - a[i]) * f;
    return { x: l(x), y: l(y), z: l(z), spd: l(spd) };
  };

  /** Full vehicle state at `time`. Altitude prefers the faster altitude series. */
  const stateAt = (time) => {
    const p = pos(time);
    const altS = S.alt && time >= t[0] && time <= t[n - 1] ? lerpSeries(S.alt, time) : null;
    return {
      t: time,
      x: p.x, y: p.y, z: altS != null && Number.isFinite(altS) ? altS : p.z,
      spd: p.spd,
      roll: lerpSeries(S.roll, time) ?? 0,
      pitch: lerpSeries(S.pitch, time) ?? 0,
      yaw: lerpSeries(S.yaw, time, { angle: true }),
      mode: modeAt(time),
    };
  };

  const errors = events
    .filter((e) => e.kind === 'error' && e.t >= t[0] && e.t <= t[n - 1] + 5)
    .map((e) => ({ t: e.t, label: e.label, ...pos(e.t) }));

  return { t, x, y, z, spd, n, bounds, span, t0: t[0], t1: t[n - 1], modes: modeList, modeAt, stateAt, errors };
}

// Colours ------------------------------------------------------------------

/** Blue → cyan → green → yellow → red, f in [0, 1]. Returns [r, g, b] in 0..1. */
export function rampColor(f) {
  const stops = [[0.12, 0.35, 0.95], [0.0, 0.75, 0.9], [0.2, 0.8, 0.3], [1.0, 0.82, 0.1], [0.9, 0.15, 0.15]];
  const v = Math.min(1, Math.max(0, Number.isFinite(f) ? f : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(v));
  const k = v - i;
  return stops[i].map((c, j) => c + (stops[i + 1][j] - c) * k);
}

const MODE_COLORS = {
  STABILIZE: '#8250df', ALT_HOLD: '#bf3989', LOITER: '#1a7f37', POSHOLD: '#2da44e', AUTO: '#0969da',
  GUIDED: '#0598bc', RTL: '#d4a72c', SMART_RTL: '#e6a700', LAND: '#cf222e', ACRO: '#6e7781',
  BRAKE: '#953800', CIRCLE: '#57ab5a', DRIFT: '#a475f9', SPORT: '#fb8f44', FLIP: '#ff7b72', AUTOTUNE: '#3fb950',
  QLOITER: '#1a7f37', QHOVER: '#bf3989', QLAND: '#cf222e', QRTL: '#d4a72c', FBWA: '#8250df', FBWB: '#a475f9',
  CRUISE: '#0598bc', MANUAL: '#6e7781', TAKEOFF: '#2da44e',
};
const FALLBACK = ['#0969da', '#1a7f37', '#d4a72c', '#cf222e', '#8250df', '#0598bc', '#bf3989', '#953800'];

/** Stable colour (hex string) for a flight mode name. */
export function modeColor(name) {
  const key = String(name || '').toUpperCase().replace(/\s+/g, '_');
  if (MODE_COLORS[key]) return MODE_COLORS[key];
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

export function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** Per-point colours ([r,g,b] 0..1) for colouring by 'alt', 'speed' or 'mode'. */
export function pointColors(p, by) {
  const out = [];
  if (by === 'mode') {
    for (let i = 0; i < p.n; i++) out.push(hexToRgb(modeColor(p.modeAt(p.t[i]))));
    return out;
  }
  const arr = by === 'speed' ? p.spd : p.z;
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const range = hi - lo || 1;
  for (const v of arr) out.push(rampColor((v - lo) / range));
  return out;
}

/** Legend range for alt/speed colouring. */
export function colorRange(p, by) {
  const arr = by === 'speed' ? p.spd : p.z;
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}
