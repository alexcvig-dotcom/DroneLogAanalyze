// Diagnosis rules. Each rule looks at one subsystem and returns findings:
// { id, cat, sev: 'critical'|'warning'|'info', t, tEnd?, vars?, symptom? }
// `id` selects the explanation text in text.js. `symptom: true` marks findings that
// describe what happened (crash, loss of control) rather than why.
//
// Thresholds follow the ArduPilot wiki where it gives numbers:
// - Vibration: https://ardupilot.org/copter/docs/common-measuring-vibration.html
// - EKF test ratios > 1 mean the innovation check failed.

import { periods, valuesIn, quantile, mean, correlation, valueAt, typeSeries, instances, findTexts, inWindows } from './util.js';

const errEvents = (ctx, subsys) => ctx.events.filter((e) => e.kind === 'error' && e.id === `ERR_${subsys}`);
const first = (arr) => (arr.length ? arr[0] : null);

// ---------------------------------------------------------------- vibration
export function vibration(ctx) {
  const { S, flight } = ctx;
  const out = [];
  if (S.vibeX) {
    const axes = ['vibeX', 'vibeY', 'vibeZ'].map((k) => S[k]).filter(Boolean);
    const hi60 = axes.map((s) => periods(s, (v) => v > 60, flight));
    const hi30 = axes.map((s) => periods(s, (v) => v > 30, flight));
    const peak = Math.max(...hi30.map((p) => p.peak ?? 0), ...axes.map((s) => quantile(valuesIn(s, flight), 0.999) ?? 0));
    const t60 = Math.max(...hi60.map((p) => p.total));
    const t30 = Math.max(...hi30.map((p) => p.total));
    const firstT = Math.min(...hi30.map((p) => p.first ?? Infinity));
    if (t60 >= 1) out.push({ id: 'vibe_high', cat: 'vibration', sev: 'critical', t: firstT, vars: { peak: peak.toFixed(0), secs: t60.toFixed(0) } });
    else if (t30 >= 3) out.push({ id: 'vibe_elevated', cat: 'vibration', sev: 'warning', t: firstT, vars: { peak: peak.toFixed(0), secs: t30.toFixed(0) } });
    ctx.vibePeak = peak;
  }
  if (S.clip) {
    // Clip counters are cumulative: count increases during flight.
    const vals = [];
    const ts = [];
    for (let i = 0; i < S.clip.t.length; i++) if (inWindows(S.clip.t[i], flight)) { vals.push(S.clip.v[i]); ts.push(S.clip.t[i]); }
    if (vals.length) {
      let inc = 0;
      let firstInc = null;
      for (let i = 1; i < vals.length; i++) {
        const d = vals[i] - vals[i - 1];
        if (d > 0) { inc += d; if (firstInc === null) firstInc = ts[i]; }
      }
      if (inc >= 100) out.push({ id: 'clipping', cat: 'vibration', sev: 'critical', t: firstInc, vars: { n: inc } });
      else if (inc >= 10) out.push({ id: 'clipping', cat: 'vibration', sev: 'warning', t: firstInc, vars: { n: inc } });
      else if (inc > 0) out.push({ id: 'clipping', cat: 'vibration', sev: 'info', t: firstInc, vars: { n: inc } });
    }
  }
  const fsv = errEvents(ctx, 'FAILSAFE_VIBE').filter((e) => e.code !== 0);
  if (fsv.length) {
    // Vibration failsafe with low measured vibration usually means a bad IMU, not real vibration.
    const lowVibe = ctx.vibePeak != null && ctx.vibePeak < 30;
    out.push({ id: lowVibe ? 'vibe_failsafe_lowvibe' : 'vibe_failsafe', cat: lowVibe ? 'imu' : 'vibration', sev: 'critical', t: fsv[0].t });
  }
  return out;
}

// ---------------------------------------------------------------- IMU consistency
export function imu(ctx) {
  const { log, flight } = ctx;
  const out = [];
  if (log.format !== 'bin' || !log.has('IMU')) return out;
  const { col, ids } = instances(log, 'IMU');
  if (col && ids.length >= 2) {
    const checks = [
      ['gyro', ['GyrX', 'GyrY', 'GyrZ'], 0.3],
      ['accel', ['AccX', 'AccY', 'AccZ'], 3],
    ];
    for (const [kind, fields, thr] of checks) {
      let worst = null;
      for (const f of fields) {
        const a = typeSeries(log, 'IMU', f, { instCol: col, inst: ids[0] });
        const b = typeSeries(log, 'IMU', f, { instCol: col, inst: ids[1] });
        if (!a || !b) continue;
        // Difference series sampled at a's timestamps, lightly smoothed (moving avg of 10).
        const diff = { t: [], v: [] };
        let acc = 0;
        const win = [];
        for (let i = 0; i < a.t.length; i++) {
          const d = a.v[i] - valueAt(b, a.t[i]);
          win.push(d); acc += d;
          if (win.length > 10) acc -= win.shift();
          diff.t.push(a.t[i]);
          diff.v.push(acc / win.length);
        }
        const p = periods(diff, (v) => Math.abs(v) > thr, flight, { maxGap: 0.5 });
        if (p.longest >= 1 && (!worst || p.longest > worst.longest)) worst = { ...p, f };
      }
      if (worst) out.push({ id: `imu_${kind}_mismatch`, cat: 'imu', sev: 'critical', t: worst.first, vars: { axis: worst.f, peak: worst.peak.toFixed(2), secs: worst.longest.toFixed(1) } });
    }
  }
  // Error counters / health flags
  const ty = log.get('IMU');
  for (const [f, id] of [['EG', 'imu_gyro_errors'], ['EA', 'imu_accel_errors']]) {
    const v = ty.data[f];
    if (!v) continue;
    let firstT = null;
    for (let i = 1; i < v.length; i++) if (v[i] > v[i - 1] && inWindows(ty.data.t[i], flight)) { firstT = ty.data.t[i]; break; }
    if (firstT !== null) out.push({ id, cat: 'imu', sev: 'warning', t: firstT });
  }
  const lane = errEvents(ctx, 'EKF_PRIMARY').filter((e) => e.code !== 0 && inWindows(e.t, ctx.armed));
  if (lane.length) out.push({ id: 'ekf_lane_switch', cat: 'imu', sev: 'warning', t: lane[0].t, vars: { n: lane.length } });
  return out;
}

// ---------------------------------------------------------------- power
export function power(ctx) {
  const { S, log, flight, metrics } = ctx;
  const out = [];
  if (S.volt && metrics.startVolt > 5) {
    const cells = Math.max(1, Math.min(14, Math.round(metrics.startVolt / 4.15)));
    const vals = valuesIn(S.volt, flight).filter((v) => v > 1);
    if (vals.length) {
      // 2nd percentile ignores single-sample glitches
      const low = quantile(vals, 0.02);
      const perCell = low / cells;
      const lowT = periods(S.volt, (v) => v > 1 && v / cells < 3.3, flight).first;
      if (perCell < 3.0) out.push({ id: 'batt_low', cat: 'power', sev: 'critical', t: lowT, vars: { cells, v: perCell.toFixed(2) } });
      else if (perCell < 3.3) out.push({ id: 'batt_low', cat: 'power', sev: 'warning', t: lowT, vars: { cells, v: perCell.toFixed(2) } });
    }
    // Sudden collapse: > 20 % drop within 1 s while flying.
    let drop = null;
    let j = 0;
    for (let i = 0; i < S.volt.t.length && !drop; i++) {
      if (!inWindows(S.volt.t[i], flight) || S.volt.v[i] < 1) continue;
      while (S.volt.t[j] < S.volt.t[i] - 1) j++;
      const vmax = Math.max(...S.volt.v.slice(j, i + 1));
      if (vmax > 5 && (vmax - S.volt.v[i]) / vmax > 0.2) drop = { t: S.volt.t[i], from: vmax, to: S.volt.v[i] };
    }
    if (drop) out.push({ id: 'volt_collapse', cat: 'power', sev: 'critical', t: drop.t, vars: { from: drop.from.toFixed(1), to: drop.to.toFixed(1) } });
  }
  const fs = errEvents(ctx, 'FAILSAFE_BATT').filter((e) => e.code !== 0);
  const fsText = findTexts(log, /battery failsafe|low battery|battery.*critical/i).filter((x) => inWindows(x.t, ctx.armed));
  if (fs.length || fsText.length) out.push({ id: 'batt_failsafe', cat: 'power', sev: 'warning', t: Math.min(fs[0]?.t ?? Infinity, fsText[0]?.t ?? Infinity) });

  // Flight controller supply (POWR.Vcc)
  const vcc = typeSeries(log, 'POWR', 'Vcc');
  if (vcc) {
    const vals = valuesIn(vcc, ctx.armed);
    if (vals.length > 10) {
      const lo = quantile(vals, 0.01);
      const hi = quantile(vals, 0.99);
      if (lo < 4.5 || hi - lo > 0.35) {
        const t = periods(vcc, (v) => v < 4.6, ctx.armed).first ?? ctx.armed[0]?.[0] ?? 0;
        out.push({ id: 'board_power', cat: 'power', sev: lo < 4.3 ? 'critical' : 'warning', t, vars: { lo: lo.toFixed(2), hi: hi.toFixed(2) } });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- GPS
export function gps(ctx) {
  const { S, log, flight } = ctx;
  const out = [];
  if (S.gpsFix) {
    // Lost 3D fix after having had one, while flying
    const had3d = S.gpsFix.t.findIndex((t, i) => S.gpsFix.v[i] >= 3);
    if (had3d >= 0) {
      const after = [S.gpsFix.t[had3d], Infinity];
      const lost = periods(S.gpsFix, (v) => v < 3, flight.map(([a, b]) => [Math.max(a, after[0]), b]).filter(([a, b]) => b > a), { maxGap: 5 });
      if (lost.longest >= 1) out.push({ id: 'gps_fix_lost', cat: 'gps', sev: 'critical', t: lost.first, vars: { secs: lost.total.toFixed(0) } });
    }
  }
  if (S.sats) {
    const p = periods(S.sats, (v) => v > 0 && v < 6, flight, { maxGap: 5 });
    if (p.total >= 3) out.push({ id: 'gps_few_sats', cat: 'gps', sev: 'warning', t: p.first, vars: { min: Math.min(...valuesIn(S.sats, flight).filter((v) => v > 0)) } });
  }
  if (S.hdop) {
    const p = periods(S.hdop, (v) => v > 2.5 && v < 99, flight, { maxGap: 5 });
    if (p.total >= 5) out.push({ id: 'gps_hdop', cat: 'gps', sev: 'warning', t: p.first, vars: { peak: p.peak.toFixed(1) } });
  }
  // Position jumps that imply impossible speed
  if (ctx.track.length > 2) {
    const tr = ctx.track;
    for (let i = 1; i < tr.length; i++) {
      const dt = tr[i][0] - tr[i - 1][0];
      if (dt <= 0 || !inWindows(tr[i][0], flight)) continue;
      const dLat = (tr[i][1] - tr[i - 1][1]) * 111320;
      const dLng = (tr[i][2] - tr[i - 1][2]) * 111320 * Math.cos((tr[i][1] * Math.PI) / 180);
      const v = Math.hypot(dLat, dLng) / dt;
      if (v > 60) { out.push({ id: 'gps_jump', cat: 'gps', sev: 'warning', t: tr[i][0], vars: { m: Math.hypot(dLat, dLng).toFixed(0) } }); break; }
    }
  }
  const glitch = [
    ...errEvents(ctx, 'GPS').filter((e) => e.code !== 0),
    ...findTexts(log, /GPS Glitch|GPS lost|GPS: .*lost/i),
    ...ctx.events.filter((e) => e.id === 'EV_LOST_GPS'),
  ].filter((e) => inWindows(e.t, ctx.armed));
  if (glitch.length && !out.some((f) => f.id === 'gps_jump')) out.push({ id: 'gps_glitch', cat: 'gps', sev: 'warning', t: Math.min(...glitch.map((e) => e.t)) });
  const fs = errEvents(ctx, 'FAILSAFE_GPS').filter((e) => e.code !== 0);
  if (fs.length) out.push({ id: 'gps_failsafe', cat: 'gps', sev: 'critical', t: fs[0].t });
  return out;
}

// ---------------------------------------------------------------- compass
export function compass(ctx) {
  const { log, S, flight } = ctx;
  const out = [];
  const err = errEvents(ctx, 'COMPASS').filter((e) => e.code !== 0);
  if (err.length) out.push({ id: 'compass_unhealthy', cat: 'compass', sev: 'critical', t: err[0].t });
  const txt = findTexts(log, /compass.*(inconsistent|variance|not healthy|anomaly)|mag anomaly|Error compass/i).filter((x) => inWindows(x.t, ctx.armed));
  if (txt.length) out.push({ id: 'compass_text', cat: 'compass', sev: 'warning', t: txt[0].t, vars: { text: txt[0].text } });

  // Field magnitude variation and correlation with current (motor/power-wire interference)
  if (log.format === 'bin' && log.has('MAG')) {
    const { col, ids } = instances(log, 'MAG');
    const opt = col ? { instCol: col, inst: ids[0] } : {};
    const mx = typeSeries(log, 'MAG', 'MagX', opt);
    const my = typeSeries(log, 'MAG', 'MagY', opt);
    const mz = typeSeries(log, 'MAG', 'MagZ', opt);
    if (mx && my && mz) {
      const mag = { t: mx.t, v: mx.v.map((x, i) => Math.hypot(x, my.v[i] ?? 0, mz.v[i] ?? 0)) };
      const vals = valuesIn(mag, flight);
      if (vals.length > 50) {
        const med = quantile(vals, 0.5);
        const spread = (quantile(vals, 0.98) - quantile(vals, 0.02)) / med;
        let corr = 0;
        if (S.curr) {
          const cur = [];
          const mv = [];
          for (let i = 0; i < mag.t.length; i += 5) {
            if (!inWindows(mag.t[i], flight)) continue;
            mv.push(mag.v[i]);
            cur.push(valueAt(S.curr, mag.t[i]));
          }
          corr = correlation(mv, cur);
        }
        if (spread > 0.35 || (Math.abs(corr) > 0.6 && spread > 0.15)) {
          out.push({ id: Math.abs(corr) > 0.6 ? 'compass_motor_interference' : 'compass_interference', cat: 'compass', sev: spread > 0.6 ? 'critical' : 'warning', t: flight[0]?.[0] ?? 0, vars: { pct: (spread * 100).toFixed(0), corr: corr.toFixed(2) } });
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- EKF
export function ekf(ctx) {
  const { log, flight } = ctx;
  const out = [];
  const type = log.has('XKF4') ? 'XKF4' : log.has('NKF4') ? 'NKF4' : null;
  if (type) {
    const names = { SV: 'velocity', SP: 'position', SH: 'height', SM: 'compass' };
    const bad = [];
    const { col, ids } = instances(log, type, ['C']);
    for (const f of Object.keys(names)) {
      for (const core of col ? ids : [null]) {
        const s = typeSeries(log, type, f, col ? { instCol: col, inst: core } : {});
        if (!s) continue;
        const p = periods(s, (v) => v > 1, flight, { maxGap: 1 });
        if (p.longest >= 1 && !bad.some((b) => b.f === f && b.first <= p.first)) bad.push({ f, name: names[f], ...p });
      }
    }
    if (bad.length) {
      bad.sort((a, b) => a.first - b.first);
      const navBad = bad.some((b) => b.f !== 'SM');
      out.push({ id: 'ekf_innovation', cat: 'ekf', sev: navBad ? 'critical' : 'warning', t: bad[0].first, vars: { which: bad.map((b) => b.f).join(', '), peak: Math.max(...bad.map((b) => b.peak)).toFixed(1) } });
    }
  } else if (log.has('EKF_STATUS_REPORT')) {
    const fields = ['velocity_variance', 'pos_horiz_variance', 'pos_vert_variance', 'compass_variance'];
    const bad = [];
    for (const f of fields) {
      const s = typeSeries(log, 'EKF_STATUS_REPORT', f);
      const p = periods(s, (v) => v > 0.8, flight, { maxGap: 3 });
      if (p.longest >= 2) bad.push({ f, ...p });
    }
    if (bad.length) out.push({ id: 'ekf_innovation', cat: 'ekf', sev: bad.some((b) => b.f !== 'compass_variance') ? 'critical' : 'warning', t: Math.min(...bad.map((b) => b.first)), vars: { which: bad.map((b) => b.f).join(', '), peak: Math.max(...bad.map((b) => b.peak)).toFixed(2) } });
  }
  const fs = [...errEvents(ctx, 'EKFCHECK'), ...errEvents(ctx, 'FAILSAFE_EKFINAV')].filter((e) => e.code !== 0);
  const txt = findTexts(log, /EKF variance|EKF Failsafe|EKF.*stopped aiding/i).filter((x) => inWindows(x.t, ctx.armed));
  if (fs.length || txt.length) out.push({ id: 'ekf_failsafe', cat: 'ekf', sev: 'critical', t: Math.min(fs[0]?.t ?? Infinity, txt[0]?.t ?? Infinity) });
  return out;
}

// ---------------------------------------------------------------- barometer
export function baro(ctx) {
  const { log, S, flight } = ctx;
  const out = [];
  const err = errEvents(ctx, 'BARO').filter((e) => e.code !== 0);
  if (err.length) out.push({ id: 'baro_error', cat: 'baro', sev: 'critical', t: err[0].t });
  const health = typeSeries(log, 'BARO', 'Health');
  const unhealthy = periods(health, (v) => v === 0, flight);
  if (unhealthy.longest >= 0.5) out.push({ id: 'baro_unhealthy', cat: 'baro', sev: 'critical', t: unhealthy.first });
  const txt = findTexts(log, /baro(meter)?.*(not healthy|fail|glitch)/i).filter((x) => x.t > (ctx.armed[0]?.[0] ?? Infinity) - 1);
  if (txt.length && !out.length) out.push({ id: 'baro_unhealthy', cat: 'baro', sev: 'warning', t: txt[0].t });
  // Stuck barometer: baro altitude flat while GPS altitude changes.
  const b = typeSeries(log, 'BARO', 'Alt', instances(log, 'BARO').col ? { instCol: instances(log, 'BARO').col, inst: 0 } : {});
  const g = typeSeries(log, 'GPS', 'Alt', instances(log, 'GPS').col ? { instCol: instances(log, 'GPS').col, inst: 0 } : {});
  if (b && g && S.gpsFix) {
    for (const [a, e] of flight) {
      for (let t0 = a; t0 + 10 <= e; t0 += 5) {
        const bv = valuesIn(b, [[t0, t0 + 10]]);
        const gv = valuesIn(g, [[t0, t0 + 10]]);
        if (bv.length < 5 || gv.length < 5) continue;
        const bRange = Math.max(...bv) - Math.min(...bv);
        const gRange = Math.max(...gv) - Math.min(...gv);
        if (bRange < 0.05 && gRange > 5) {
          out.push({ id: 'baro_stuck', cat: 'baro', sev: 'critical', t: t0 });
          return out;
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- motors / thrust
function motorChannels(ctx) {
  const ch = [];
  for (let i = 1; i <= 16; i++) {
    const f = ctx.params.get(`SERVO${i}_FUNCTION`);
    if (f >= 33 && f <= 40) ch.push({ out: i, motor: f - 32 });
  }
  if (ch.length) return ch.filter((c) => c.out <= 8);
  if (ctx.vehicle === 'copter') return [1, 2, 3, 4].map((i) => ({ out: i, motor: i }));
  return [];
}

export function motors(ctx) {
  const { S, flight, params, log } = ctx;
  const out = [];
  if (ctx.vehicle !== 'copter') return out;
  const ch = motorChannels(ctx).filter((c) => S[`out${c.out}`]);
  const thrustLoss = [...errEvents(ctx, 'THRUST_LOSS_CHECK').filter((e) => e.code !== 0), ...findTexts(log, /thrust loss/i)];
  if (thrustLoss.length) out.push({ id: 'thrust_loss', cat: 'motors', sev: 'critical', t: Math.min(...thrustLoss.map((e) => e.t)) });
  if (ch.length < 3) return out;

  let pmin = params.get('MOT_PWM_MIN') || 0;
  let pmax = params.get('MOT_PWM_MAX') || 0;
  if (!pmin || !pmax || pmax <= pmin) {
    const all = ch.flatMap((c) => valuesIn(S[`out${c.out}`], flight));
    pmin = pmin || Math.min(1000, quantile(all, 0.001) ?? 1000);
    pmax = pmax || Math.max(1900, quantile(all, 0.999) ?? 2000);
  }
  const range = pmax - pmin;
  // Only consider time airborne-ish: throttle output above 20 %
  const airborne = ctx.air;
  if (!airborne.length) return out;

  // Saturation: a motor at (near) max output while another is near min.
  const hiThr = pmax - 0.03 * range;
  const loThr = pmin + 0.12 * range;
  let sat = null;
  let opp = null;
  for (const c of ch) {
    const p = periods(S[`out${c.out}`], (v) => v >= hiThr, airborne, { maxGap: 0.5 });
    if (p.longest >= 0.5 && (!sat || p.first < sat.first)) sat = { ...p, c };
  }
  if (sat) {
    for (const c of ch) {
      if (c === sat.c) continue;
      const p = periods(S[`out${c.out}`], (v) => v <= loThr, sat.periods, { maxGap: 0.5 });
      if (p.longest >= 0.3) { opp = c; break; }
    }
    out.push({
      id: opp ? 'motor_opposed_saturation' : 'motor_saturation', cat: 'motors', sev: opp ? 'critical' : 'warning',
      t: sat.first, vars: { motor: sat.c.motor, out: sat.c.out, other: opp?.motor ?? '', secs: sat.longest.toFixed(1) },
    });
  }

  // Average imbalance in steady flight
  const means = ch.map((c) => ({ c, m: mean(valuesIn(S[`out${c.out}`], airborne)) })).filter((x) => x.m != null);
  if (means.length >= 3) {
    means.sort((a, b) => b.m - a.m);
    const spread = (means[0].m - means[means.length - 1].m) / range;
    if (spread > 0.15) out.push({ id: 'motor_imbalance', cat: 'motors', sev: spread > 0.25 ? 'critical' : 'warning', t: airborne[0][0], vars: { motor: means[0].c.motor, pct: (spread * 100).toFixed(0) } });
  }
  // Underpowered: hover throttle high
  const hover = params.get('MOT_THST_HOVER');
  if (hover && hover > 0.7) out.push({ id: 'underpowered', cat: 'motors', sev: 'warning', t: airborne[0][0], vars: { pct: (hover * 100).toFixed(0) } });
  return out;
}

// ---------------------------------------------------------------- attitude control
export function control(ctx) {
  const { S, log } = ctx;
  const flight = ctx.air;
  const out = [];
  if (!S.roll || !S.desRoll) return out;
  const acro = /ACRO|FLIP|MANUAL|TRAINING|STABILIZE|FBWA/; // plane manual modes skip desired tracking check
  const err = { t: [], v: [] };
  for (let i = 0; i < S.roll.t.length; i++) {
    const t = S.roll.t[i];
    const dr = valueAt(S.desRoll, t);
    const dp = S.desPitch ? valueAt(S.desPitch, t) : null;
    const p = S.pitch ? valueAt(S.pitch, t) : null;
    const e = Math.max(Math.abs(S.roll.v[i] - dr), dp != null && p != null ? Math.abs(p - dp) : 0);
    err.t.push(t);
    err.v.push(e);
  }
  const notAcro = flight.flatMap(([a, b]) => {
    // remove windows in acro-like modes for planes / acro for copter
    const res = [];
    let cur = a;
    for (const m of log.modes) {
      if (m.t <= a || m.t >= b) continue;
      res.push([cur, m.t]);
      cur = m.t;
    }
    res.push([cur, b]);
    return res.filter(([s]) => {
      const mode = [...log.modes].reverse().find((m) => m.t <= s + 0.01);
      return !(mode && (ctx.vehicle === 'copter' ? /ACRO|FLIP/ : acro).test(mode.name));
    });
  });
  const big = periods(err, (v) => v > 15, notAcro, { maxGap: 0.5 });
  if (big.longest >= 1) out.push({ id: 'control_loss', cat: 'control', sev: 'critical', t: big.first, symptom: true, vars: { peak: big.peak.toFixed(0) } });
  else {
    const mid = periods(err, (v) => v > 5, notAcro, { maxGap: 0.5 });
    if (mid.total >= 10) out.push({ id: 'tuning', cat: 'control', sev: 'warning', t: mid.first, vars: { secs: mid.total.toFixed(0) } });
  }
  // Extreme tilt for multirotors (not in acro/flip)
  if (ctx.vehicle === 'copter') {
    const tilt = { t: S.roll.t, v: S.roll.t.map((t, i) => Math.max(Math.abs(S.roll.v[i]), Math.abs(valueAt(S.pitch, t) ?? 0))) };
    const p = periods(tilt, (v) => v > 60, notAcro, { maxGap: 0.5 });
    if (p.longest >= 0.3) out.push({ id: 'extreme_tilt', cat: 'crash', sev: 'critical', t: p.first, symptom: true, vars: { peak: p.peak.toFixed(0) } });
  }
  return out;
}

// ---------------------------------------------------------------- RC / failsafes
const FS_SUBSYS = {
  FAILSAFE_RADIO: 'fs_radio', FAILSAFE_GCS: 'fs_gcs', FAILSAFE_FENCE: 'fs_fence', FAILSAFE_TERRAIN: 'fs_terrain',
  FAILSAFE_SENSORS: 'fs_sensors', FAILSAFE_DEADRECKON: 'fs_deadreckon', FAILSAFE_LEAK: 'fs_leak', FAILSAFE_ADSB: 'fs_adsb',
};
export function failsafe(ctx) {
  const { log, S, params } = ctx;
  const out = [];
  for (const [sub, id] of Object.entries(FS_SUBSYS)) {
    const ev = errEvents(ctx, sub).filter((e) => e.code !== 0);
    if (ev.length) out.push({ id, cat: sub === 'FAILSAFE_RADIO' ? 'rc' : 'failsafe', sev: sub === 'FAILSAFE_RADIO' ? 'critical' : 'warning', t: ev[0].t });
  }
  if (!out.some((f) => f.id === 'fs_radio')) {
    const txt = findTexts(log, /radio failsafe|RC failsafe|throttle failsafe/i).filter((x) => !/cleared|PreArm/i.test(x.text) && inWindows(x.t, ctx.armed));
    if (txt.length) out.push({ id: 'fs_radio', cat: 'rc', sev: 'critical', t: txt[0].t });
  }
  // RC throttle below failsafe value while armed (bin only, channel 3 by default)
  if (S.rc3 && log.format === 'bin') {
    const fsv = params.get('FS_THR_VALUE') || params.get('THR_FS_VALUE') || 975;
    const p = periods(S.rc3, (v) => v > 0 && v < fsv, ctx.armed, { maxGap: 1 });
    if (p.longest >= 0.5 && !out.some((f) => f.id === 'fs_radio')) out.push({ id: 'rc_lost', cat: 'rc', sev: 'critical', t: p.first, vars: { v: fsv } });
  }
  const radio = errEvents(ctx, 'RADIO').filter((e) => e.code !== 0 && inWindows(e.t, ctx.armed));
  if (radio.length && !out.some((f) => f.cat === 'rc')) out.push({ id: 'rc_late', cat: 'rc', sev: 'warning', t: radio[0].t });
  return out;
}

// ---------------------------------------------------------------- crash / end of flight
export function crash(ctx) {
  const { log, S, armed, duration } = ctx;
  const out = [];
  const cc = errEvents(ctx, 'CRASH_CHECK').filter((e) => e.code !== 0);
  const txt = findTexts(log, /crash|Hit ground at/i).filter((x) => !/SIM Hit ground at [0-2]\.\d/.test(x.text));
  // SITL prints "SIM Hit ground" on every landing; only count fast impacts (> 3 m/s)
  const fast = txt.filter((x) => { const m = /Hit ground at ([\d.]+)/.exec(x.text); return !m || Number(m[1]) > 3; });
  if (cc.length || fast.length) out.push({ id: 'crash_detected', cat: 'crash', sev: 'critical', t: Math.min(cc[0]?.t ?? Infinity, fast[0]?.t ?? Infinity), symptom: true });

  // Log stops while armed and airborne -> power loss, brownout or reboot
  const last = armed[armed.length - 1];
  if (last && duration - last[1] < 1 && S.alt) {
    const endAlt = valueAt(S.alt, duration);
    const hasDisarm = ctx.events.some((e) => e.id === 'EV_DISARMED' && e.t >= last[0]);
    if (!hasDisarm && endAlt != null && endAlt > 3) out.push({ id: 'log_ended_in_air', cat: 'power', sev: 'critical', t: duration, vars: { alt: endAlt.toFixed(1) } });
  }
  // Hard impact from IMU acceleration (> 4 g)
  if (log.format === 'bin' && log.has('IMU')) {
    const { col } = instances(log, 'IMU');
    const opt = col ? { instCol: col, inst: 0 } : {};
    const ax = typeSeries(log, 'IMU', 'AccX', opt);
    const ay = typeSeries(log, 'IMU', 'AccY', opt);
    const az = typeSeries(log, 'IMU', 'AccZ', opt);
    if (ax && ay && az) {
      const acc = { t: ax.t, v: ax.v.map((x, i) => Math.hypot(x, ay.v[i] ?? 0, az.v[i] ?? 0)) };
      const p = periods(acc, (v) => v > 40, armed, { maxGap: 0.2 });
      if (p.first !== null && !out.some((f) => f.id === 'crash_detected')) out.push({ id: 'impact', cat: 'crash', sev: 'warning', t: p.first, symptom: true, vars: { g: (p.peak / 9.81).toFixed(1) } });
    }
  }
  return out;
}

// ---------------------------------------------------------------- flight controller health
export function hardware(ctx) {
  const { log } = ctx;
  const out = [];
  const ie = errEvents(ctx, 'INTERNAL_ERROR').filter((e) => e.code !== 0);
  const txt = findTexts(log, /internal error|watchdog|out of memory|stack overflow/i);
  if (ie.length || txt.length) out.push({ id: 'internal_error', cat: 'hardware', sev: 'critical', t: Math.min(ie[0]?.t ?? Infinity, txt[0]?.t ?? Infinity) });
  const pm = log.get('PM');
  if (pm && pm.data.NLon && pm.data.NLoop) {
    let worst = 0;
    let wt = null;
    for (let i = 0; i < pm.count; i++) {
      if (!inWindows(pm.data.t[i], ctx.armed)) continue;
      const r = pm.data.NLoop[i] ? pm.data.NLon[i] / pm.data.NLoop[i] : 0;
      if (r > worst) { worst = r; wt = pm.data.t[i]; }
    }
    if (worst > 0.1) out.push({ id: 'cpu_overload', cat: 'hardware', sev: 'warning', t: wt, vars: { pct: (worst * 100).toFixed(0) } });
  }
  return out;
}

export const RULES = [vibration, imu, power, gps, compass, ekf, baro, motors, control, failsafe, crash, hardware];
