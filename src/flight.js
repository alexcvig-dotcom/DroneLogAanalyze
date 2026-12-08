// Turns a parsed LogData (.bin or .tlog) into format-independent flight data:
// named time series, events, GPS track and summary metrics.

import { ERR_SUBSYS, EV_NAMES } from './ardupilot.js';

const RAD2DEG = 180 / Math.PI;

// Loop-based min/max: spreading large arrays into Math.max overflows the stack.
export function arrMax(a) { let m = -Infinity; for (const x of a) if (x > m) m = x; return a.length ? m : null; }
export function arrMin(a) { let m = Infinity; for (const x of a) if (x < m) m = x; return a.length ? m : null; }

/**
 * A time series: { t: number[], v: number[] }
 * @typedef {{t:number[], v:number[]}} Series
 */

/** Rows of `type` belonging to the first instance found in `instCol` (or all rows). */
function instanceRows(ty, instCols = ['I', 'Instance', 'Inst', 'IMU']) {
  const col = instCols.find((c) => ty.data[c]);
  if (!col) return null;
  const inst = ty.data[col];
  const first = Math.min(...new Set(inst));
  const idx = [];
  for (let i = 0; i < inst.length; i++) if (inst[i] === first) idx.push(i);
  return idx.length === inst.length ? null : idx;
}

function series(log, type, field, { scale = 1, offset = 0, instance = true, filter } = {}) {
  const ty = log.get(type);
  if (!ty || !ty.data[field] || !ty.data.t) return null;
  const rows = instance ? instanceRows(ty) : null;
  const src = ty.data[field];
  const tt = ty.data.t;
  const t = [];
  const v = [];
  const n = rows ? rows.length : src.length;
  for (let k = 0; k < n; k++) {
    const i = rows ? rows[k] : k;
    const x = src[i];
    if (typeof x !== 'number' || !Number.isFinite(x)) continue;
    if (filter && !filter(i, ty.data)) continue;
    t.push(tt[i]);
    v.push(x * scale + offset);
  }
  return t.length ? { t, v } : null;
}

const first = (...xs) => xs.find((x) => x && x.t.length) || null;

// tlog: only use messages from the vehicle's autopilot (component 1), not the GCS.
const fromAutopilot = (i, d) => !d._comp || d._comp[i] === 1;

/**
 * Extract every series the overview needs. Keys are stable names used by charts
 * and (later) by the diagnosis engine.
 */
export function extractSeries(log) {
  const S = {};
  const put = (k, s) => { if (s) S[k] = s; };

  if (log.format === 'bin') {
    put('alt', first(series(log, 'CTUN', 'Alt'), series(log, 'POS', 'RelHomeAlt'), series(log, 'BARO', 'Alt')));
    put('altTarget', series(log, 'CTUN', 'DAlt'));
    put('altBaro', series(log, 'BARO', 'Alt'));
    put('climb', first(series(log, 'CTUN', 'CRt', { scale: 0.01 }), series(log, 'BARO', 'CRt'))); // CTUN.CRt is cm/s
    put('roll', series(log, 'ATT', 'Roll'));
    put('pitch', series(log, 'ATT', 'Pitch'));
    put('yaw', series(log, 'ATT', 'Yaw'));
    put('desRoll', series(log, 'ATT', 'DesRoll'));
    put('desPitch', series(log, 'ATT', 'DesPitch'));
    put('volt', first(series(log, 'BAT', 'Volt'), series(log, 'CURR', 'Volt')));
    put('curr', first(series(log, 'BAT', 'Curr'), series(log, 'CURR', 'Curr')));
    put('mah', first(series(log, 'BAT', 'CurrTot'), series(log, 'CURR', 'CurrTot')));
    put('vibeX', series(log, 'VIBE', 'VibeX'));
    put('vibeY', series(log, 'VIBE', 'VibeY'));
    put('vibeZ', series(log, 'VIBE', 'VibeZ'));
    put('clip', first(series(log, 'VIBE', 'Clip'), series(log, 'VIBE', 'Clip0')));
    put('sats', series(log, 'GPS', 'NSats'));
    put('hdop', series(log, 'GPS', 'HDop'));
    put('gpsFix', series(log, 'GPS', 'Status'));
    put('gpsSpd', series(log, 'GPS', 'Spd'));
    put('lat', series(log, 'GPS', 'Lat'));
    put('lng', series(log, 'GPS', 'Lng'));
    put('thrOut', series(log, 'CTUN', 'ThO'));
    put('thrIn', series(log, 'CTUN', 'ThI'));
    for (let c = 1; c <= 8; c++) put(`out${c}`, series(log, 'RCOU', `C${c}`));
    for (let c = 1; c <= 4; c++) put(`rc${c}`, series(log, 'RCIN', `C${c}`));
  } else {
    const ap = { filter: fromAutopilot, instance: false };
    put('alt', first(series(log, 'GLOBAL_POSITION_INT', 'relative_alt', { ...ap, scale: 1e-3 }), series(log, 'VFR_HUD', 'alt', ap)));
    put('climb', series(log, 'VFR_HUD', 'climb', ap));
    put('roll', series(log, 'ATTITUDE', 'roll', { ...ap, scale: RAD2DEG }));
    put('pitch', series(log, 'ATTITUDE', 'pitch', { ...ap, scale: RAD2DEG }));
    put('yaw', series(log, 'ATTITUDE', 'yaw', { ...ap, scale: RAD2DEG }));
    put('desRoll', series(log, 'NAV_CONTROLLER_OUTPUT', 'nav_roll', ap));
    put('desPitch', series(log, 'NAV_CONTROLLER_OUTPUT', 'nav_pitch', ap));
    put('volt', series(log, 'SYS_STATUS', 'voltage_battery', { ...ap, scale: 1e-3 }));
    // current_battery is -1 when unknown
    put('curr', series(log, 'SYS_STATUS', 'current_battery', { filter: (i, d) => fromAutopilot(i, d) && d.current_battery[i] >= 0, instance: false, scale: 0.01 }));
    put('mah', series(log, 'BATTERY_STATUS', 'current_consumed', { filter: (i, d) => fromAutopilot(i, d) && d.current_consumed[i] >= 0, instance: false }));
    put('vibeX', series(log, 'VIBRATION', 'vibration_x', ap));
    put('vibeY', series(log, 'VIBRATION', 'vibration_y', ap));
    put('vibeZ', series(log, 'VIBRATION', 'vibration_z', ap));
    put('clip', series(log, 'VIBRATION', 'clipping_0', ap));
    put('sats', series(log, 'GPS_RAW_INT', 'satellites_visible', { filter: (i, d) => fromAutopilot(i, d) && d.satellites_visible[i] !== 255, instance: false }));
    put('hdop', series(log, 'GPS_RAW_INT', 'eph', { filter: (i, d) => fromAutopilot(i, d) && d.eph[i] !== 65535, instance: false, scale: 0.01 }));
    put('gpsFix', series(log, 'GPS_RAW_INT', 'fix_type', ap));
    put('gpsSpd', series(log, 'VFR_HUD', 'groundspeed', ap));
    const hasFix = (i, d) => fromAutopilot(i, d) && d.fix_type[i] >= 3;
    put('lat', series(log, 'GPS_RAW_INT', 'lat', { filter: hasFix, instance: false, scale: 1e-7 }));
    put('lng', series(log, 'GPS_RAW_INT', 'lon', { filter: hasFix, instance: false, scale: 1e-7 }));
    put('thrOut', series(log, 'VFR_HUD', 'throttle', { ...ap, scale: 0.01 }));
    for (let c = 1; c <= 8; c++) put(`out${c}`, series(log, 'SERVO_OUTPUT_RAW', `servo${c}_raw`, { filter: (i, d) => fromAutopilot(i, d) && d.port[i] === 0, instance: false }));
    for (let c = 1; c <= 4; c++) put(`rc${c}`, series(log, 'RC_CHANNELS', `chan${c}_raw`, ap));
  }
  // Drop outputs that never move (unused channels).
  for (const k of Object.keys(S)) {
    if (/^out\d$/.test(k)) {
      const v = S[k].v;
      if (arrMax(v) - arrMin(v) < 1 && (v[0] === 0 || v[0] >= 900)) delete S[k];
    }
  }
  return S;
}

/** Arm/disarm, errors, failsafes and other notable events, sorted by time. */
export function extractEvents(log) {
  const ev = [];
  if (log.format === 'bin') {
    const e = log.get('EV');
    if (e && e.data.t) {
      e.data.Id.forEach((id, i) => {
        const name = EV_NAMES[id];
        if (name) ev.push({ t: e.data.t[i], kind: id === 10 || id === 11 || id === 15 ? 'arm' : 'event', id: `EV_${name}`, label: name });
      });
    }
    const arm = log.get('ARM');
    if (arm && arm.data.t && !e) {
      arm.data.ArmState.forEach((s, i) => ev.push({ t: arm.data.t[i], kind: 'arm', id: s ? 'EV_ARMED' : 'EV_DISARMED', label: s ? 'ARMED' : 'DISARMED' }));
    }
    const err = log.get('ERR');
    if (err && err.data.t) {
      err.data.Subsys.forEach((s, i) => {
        const code = err.data.ECode[i];
        const sub = ERR_SUBSYS[s] || `SUBSYS_${s}`;
        ev.push({ t: err.data.t[i], kind: code === 0 ? 'resolved' : 'error', id: `ERR_${sub}`, label: `${sub}${code === 0 ? ' OK' : ` (${code})`}`, subsys: s, code });
      });
    }
  } else {
    // Armed state from HEARTBEAT base_mode bit 7.
    const hb = log.get('HEARTBEAT');
    if (hb) {
      let armed = null;
      for (let i = 0; i < hb.count; i++) {
        if (hb.data.type[i] === 6 || hb.data.autopilot[i] === 8) continue;
        const a = (hb.data.base_mode[i] & 128) !== 0;
        if (armed !== null && a !== armed) ev.push({ t: hb.data.t[i], kind: 'arm', id: a ? 'EV_ARMED' : 'EV_DISARMED', label: a ? 'ARMED' : 'DISARMED' });
        armed = a;
      }
    }
    const st = log.get('STATUSTEXT');
    if (st) {
      // Firmware before ~3.4 used 1=LOW .. 3=HIGH instead of MAV_SEVERITY (0=EMERGENCY .. 7=DEBUG).
      // The version banner is INFO (6) on new firmware and LOW (1) on old firmware.
      const vi = st.data.text.findIndex((x) => /^(Ardu|APM:)/.test(x));
      const oldScheme = vi >= 0 && st.data.severity[vi] < 6;
      st.data.severity.forEach((sev, i) => {
        if (oldScheme ? sev >= 3 : sev <= 3) ev.push({ t: st.data.t[i], kind: 'error', id: 'TEXT', label: st.data.text[i] });
      });
    }
  }
  return ev.sort((a, b) => a.t - b.t);
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toR = Math.PI / 180;
  const dLat = (lat2 - lat1) * toR;
  const dLon = (lon2 - lon1) * toR;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** GPS track as [t, lat, lng, alt] points, invalid fixes removed. */
export function extractTrack(S) {
  if (!S.lat || !S.lng) return [];
  const n = Math.min(S.lat.v.length, S.lng.v.length);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const lat = S.lat.v[i];
    const lng = S.lng.v[i];
    if (!lat && !lng) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    pts.push([S.lat.t[i], lat, lng, sampleAt(S.alt, S.lat.t[i])]);
  }
  return pts;
}

/** Value of series `s` at time `t` (previous sample). */
export function sampleAt(s, t) {
  if (!s) return null;
  let lo = 0;
  let hi = s.t.length - 1;
  if (t < s.t[0]) return s.v[0];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s.t[mid] <= t) lo = mid; else hi = mid - 1;
  }
  return s.v[lo];
}

/** Armed intervals [start, end] in seconds. */
export function armedIntervals(events, duration) {
  const out = [];
  let start = null;
  for (const e of events) {
    if (e.kind !== 'arm') continue;
    if (e.id !== 'EV_DISARMED' && start === null) start = e.t;
    else if (e.id === 'EV_DISARMED' && start !== null) { out.push([start, e.t]); start = null; }
  }
  if (start !== null) out.push([start, duration]);
  return out;
}

const maxOf = (s) => (s ? arrMax(s.v) : null);
const minOf = (s) => (s ? arrMin(s.v) : null);

/** Headline numbers for the overview. */
export function computeMetrics(S, events, track, duration) {
  const armed = armedIntervals(events, duration);
  const flightTime = armed.reduce((a, [s, e]) => a + (e - s), 0);
  let maxDist = null;
  let pathLen = null;
  if (track.length) {
    const [, lat0, lng0] = track[0];
    maxDist = 0;
    pathLen = 0;
    for (let i = 0; i < track.length; i++) {
      const d = haversine(lat0, lng0, track[i][1], track[i][2]);
      if (d > maxDist) maxDist = d;
      if (i) {
        const step = haversine(track[i - 1][1], track[i - 1][2], track[i][1], track[i][2]);
        if (step < 200) pathLen += step; // ignore GPS glitches
      }
    }
  }
  // Minimum voltage while armed (ignore the unplugged 0 V readings).
  let minVolt = null;
  if (S.volt) {
    const inArm = (t) => !armed.length || armed.some(([a, b]) => t >= a && t <= b);
    for (let i = 0; i < S.volt.v.length; i++) {
      const v = S.volt.v[i];
      if (v > 1 && inArm(S.volt.t[i]) && (minVolt === null || v < minVolt)) minVolt = v;
    }
  }
  return {
    duration,
    flightTime: armed.length ? flightTime : null,
    armCount: armed.length,
    maxAlt: maxOf(S.alt),
    maxClimb: maxOf(S.climb),
    maxSink: S.climb ? -minOf(S.climb) : null,
    maxSpeed: maxOf(S.gpsSpd),
    maxDist,
    pathLen,
    startVolt: S.volt ? S.volt.v.find((v) => v > 1) ?? null : null,
    minVolt,
    maxCurr: maxOf(S.curr),
    mah: maxOf(S.mah),
    minSats: S.sats ? minOf({ v: S.sats.v.filter((x) => x > 0) }) : null,
    maxVibe: S.vibeX ? Math.max(maxOf(S.vibeX), maxOf(S.vibeY) ?? 0, maxOf(S.vibeZ) ?? 0) : null,
    errorCount: events.filter((e) => e.kind === 'error').length,
  };
}

/** Everything the UI needs, in one call. */
export function analyzeFlight(log) {
  const S = extractSeries(log);
  const events = extractEvents(log);
  const track = extractTrack(S);
  const metrics = computeMetrics(S, events, track, log.duration);
  return { series: S, events, track, metrics };
}
