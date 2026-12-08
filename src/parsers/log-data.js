// Common in-memory representation for parsed logs (both .bin and .tlog).
//
// Each message type is stored column-wise: types.get('ATT').data.Roll -> number[]
// Every type gets a `t` column: seconds since the first timestamped record.

import { modeName, vehicleFromFirmware, vehicleFromMavType } from '../ardupilot.js';

export class LogData {
  /** @param {'bin'|'tlog'} format */
  constructor(format) {
    this.format = format;
    /** @type {Map<string, {name:string, cols:string[], fmt?:string, count:number, data:Record<string, any[]>}>} */
    this.types = new Map();
    /** @type {Map<string, number>} */
    this.params = new Map();
    /** @type {{t:number, text:string}[]} */
    this.texts = [];
    /** @type {{t:number, mode:number, name:string}[]} */
    this.modes = [];
    this.vehicle = 'unknown';
    this.firmware = '';
    this.duration = 0;
    this.startTime = null; // Date, when known (GPS time or tlog wall clock)
    this.stats = { bytes: 0, skippedBytes: 0, records: 0, badCrc: 0 };
  }

  addFormat(name, cols, fmt) {
    if (!this.types.has(name)) {
      const data = {};
      for (const c of cols) data[c] = [];
      this.types.set(name, { name, cols: [...cols], fmt, count: 0, data });
    }
  }

  push(name, cols, row) {
    let t = this.types.get(name);
    if (!t) {
      this.addFormat(name, cols);
      t = this.types.get(name);
    }
    const d = t.data;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      (d[c] || (d[c] = [])).push(row[i]);
    }
    t.count++;
    this.stats.records++;
  }

  has(name) {
    const t = this.types.get(name);
    return !!t && t.count > 0;
  }

  get(name) {
    return this.types.get(name);
  }

  finalize() {
    // Drop types that were declared but never logged.
    for (const [k, v] of this.types) if (v.count === 0) this.types.delete(k);

    // Build a relative time column `t` (seconds).
    let t0 = Infinity;
    let t1 = -Infinity;
    for (const ty of this.types.values()) {
      const us = ty.data.TimeUS;
      const ms = ty.data.TimeMS;
      if (us) ty._raw = us.map((x) => x / 1e6);
      else if (ms) ty._raw = ms.map((x) => x / 1e3);
      if (ty._raw && ty._raw.length) {
        // Ignore zero timestamps (records logged before the clock started).
        for (const x of ty._raw) if (x > 0) { if (x < t0) t0 = x; break; }
      }
    }
    if (!Number.isFinite(t0)) t0 = 0;
    for (const ty of this.types.values()) {
      if (ty._raw) {
        ty.data.t = ty._raw.map((x) => Math.max(0, x - t0));
        const last = ty.data.t[ty.data.t.length - 1];
        if (last > t1) t1 = last;
        delete ty._raw;
        if (!ty.cols.includes('t')) ty.cols.unshift('t');
      }
    }
    this.duration = Number.isFinite(t1) ? t1 : 0;

    if (this.format === 'bin') this._finalizeBin();
    else this._finalizeTlog();
  }

  _finalizeBin() {
    const parm = this.get('PARM');
    if (parm) {
      parm.data.Name.forEach((n, i) => this.params.set(n, parm.data.Value[i]));
    }
    const msg = this.get('MSG');
    if (msg) {
      msg.data.Message.forEach((m, i) => this.texts.push({ t: msg.data.t?.[i] ?? 0, text: m }));
      for (const { text } of this.texts) {
        const v = vehicleFromFirmware(text);
        if (v) { this.vehicle = v; this.firmware = text; break; }
      }
    }
    if (this.vehicle === 'unknown') this.vehicle = guessVehicleFromParams(this.params);
    const mode = this.get('MODE');
    if (mode) {
      const nums = mode.data.ModeNum || mode.data.Mode;
      nums.forEach((m, i) => this.modes.push({ t: mode.data.t?.[i] ?? 0, mode: m, name: modeName(this.vehicle, m) }));
    }
    // Start time from GPS week/ms if available.
    const gps = this.get('GPS');
    if (gps && gps.data.GWk && gps.data.GMS) {
      for (let i = 0; i < gps.count; i++) {
        const wk = gps.data.GWk[i];
        if (wk > 1000) {
          const gpsEpoch = Date.UTC(1980, 0, 6);
          const leap = 18; // GPS-UTC leap seconds (since 2017)
          const ms = gpsEpoch + wk * 604800000 + gps.data.GMS[i] - leap * 1000 - gps.data.t[i] * 1000;
          this.startTime = new Date(ms);
          break;
        }
      }
    }
  }

  _finalizeTlog() {
    const pv = this.get('PARAM_VALUE');
    if (pv) pv.data.param_id.forEach((n, i) => this.params.set(n, pv.data.param_value[i]));
    const st = this.get('STATUSTEXT');
    if (st) st.data.text.forEach((m, i) => this.texts.push({ t: st.data.t[i], text: m }));
    for (const { text } of this.texts) {
      const v = vehicleFromFirmware(text);
      if (v) { this.vehicle = v; this.firmware = text; break; }
    }
    const hb = this.get('HEARTBEAT');
    if (hb) {
      let last = null;
      for (let i = 0; i < hb.count; i++) {
        // Only heartbeats from the autopilot itself (skip GCS = type 6, autopilot invalid = 8).
        if (hb.data.type[i] === 6 || hb.data.autopilot[i] === 8) continue;
        if (this.vehicle === 'unknown') this.vehicle = vehicleFromMavType(hb.data.type[i]);
        const m = hb.data.custom_mode[i];
        if (m !== last) {
          this.modes.push({ t: hb.data.t[i], mode: m, name: modeName(this.vehicle, m) });
          last = m;
        }
      }
    }
  }

  /** Short summary used by the UI. */
  summary() {
    const types = [...this.types.values()]
      .map((t) => ({ name: t.name, count: t.count, cols: t.cols }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      format: this.format,
      vehicle: this.vehicle,
      firmware: this.firmware,
      duration: this.duration,
      startTime: this.startTime,
      paramCount: this.params.size,
      modes: this.modes,
      texts: this.texts,
      types,
      stats: this.stats,
    };
  }
}

function guessVehicleFromParams(params) {
  if (params.has('Q_ENABLE') || params.has('TECS_CLMB_MAX')) return 'plane';
  if (params.has('ATC_RAT_RLL_P') || params.has('MOT_SPIN_MIN')) return 'copter';
  if (params.has('CRUISE_SPEED') && params.has('WP_SPEED')) return 'rover';
  return 'unknown';
}

/** Restore a LogData received from a Web Worker (structured clone drops the prototype). */
export function reviveLogData(obj) {
  return Object.assign(Object.create(LogData.prototype), obj);
}
