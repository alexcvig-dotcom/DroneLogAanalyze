// Diagnosis engine: runs every rule, then ranks the findings to estimate the
// most likely root cause of a crash or abnormal flight.

import { RULES } from './rules.js';
import { armedIntervals } from '../flight.js';
import { periods, valueAt } from './util.js';
import { spectrum } from './spectrum-rules.js';
import { analyzeSpectrum } from '../spectrum.js';

const SEV_WEIGHT = { critical: 3, warning: 1.2, info: 0.2 };

// How likely each category is to be a root cause (vs a consequence).
const CAT_PRIOR = {
  power: 1.25, motors: 1.25, imu: 1.2, rc: 1.15, compass: 1.05, gps: 1.0, baro: 1.0,
  vibration: 1.0, hardware: 1.1, failsafe: 0.9, ekf: 0.75, control: 0.6, crash: 0,
};

// Findings whose category is usually a consequence but that are themselves a root cause.
const ID_PRIOR = { oscillation: 1.0 };
const prior = (f) => ID_PRIOR[f.id] ?? CAT_PRIOR[f.cat] ?? 1;

function flightWindows(S, armed, duration) {
  const base = armed.length ? armed : [[0, duration]];
  // Shrink to time with throttle / altitude when we know it, to skip ground idle.
  const air = S.thrOut ? periods(S.thrOut, (v) => v > 0.15, base, { maxGap: 3 }).periods : [];
  if (air.length) return air.map(([a, b]) => [a, Math.min(duration, b + 2)]);
  return base;
}

/** Time actually off the ground: flying windows where altitude is > 1 m above the arming altitude. */
function airborneWindows(ctx) {
  const { S } = ctx;
  if (!S.alt) return ctx.flight;
  const res = [];
  for (const w of ctx.flight) {
    const ref = valueAt(S.alt, w[0]) ?? 0;
    res.push(...periods(S.alt, (v) => v > ref + 1, [w], { maxGap: 3 }).periods);
  }
  return res.length ? res : [];
}

/**
 * @param {import('../parsers/log-data.js').LogData} log
 * @param {{series:object, events:any[], track:any[], metrics:object}} flight
 */
export function diagnose(log, flight) {
  const armed = armedIntervals(flight.events, log.duration);
  const ctx = {
    log,
    S: flight.series,
    events: flight.events,
    track: flight.track,
    metrics: flight.metrics,
    params: log.params,
    vehicle: log.vehicle,
    duration: log.duration,
    armed: armed.length ? armed : [[0, log.duration]],
    flight: flightWindows(flight.series, armed, log.duration),
  };
  ctx.air = airborneWindows(ctx);
  try {
    ctx.spectrum = analyzeSpectrum(log, ctx.air.length ? ctx.air : ctx.flight);
  } catch (err) {
    console.warn('spectrum analysis failed', err);
    ctx.spectrum = null;
  }

  let findings = [];
  for (const rule of RULES) {
    try {
      findings.push(...rule(ctx));
    } catch (err) {
      // A rule failing on an unusual log must not break the whole report.
      console.warn(`diagnosis rule ${rule.name} failed`, err);
    }
  }
  try {
    findings.push(...spectrum({ ...ctx, prior: findings }));
  } catch (err) {
    console.warn('diagnosis rule spectrum failed', err);
  }
  findings = findings.filter((f) => f && Number.isFinite(f.t ?? 0)).map((f) => ({ ...f, t: f.t ?? 0 }));
  findings.sort((a, b) => a.t - b.t);

  // EKF rejecting the compass with no other sign of a magnetometer problem is more often the
  // estimator itself drifting (e.g. bad gyro bias); only blame the compass when corroborated.
  const smReject = findings.find((f) => f.id === 'compass_ekf_reject');
  if (smReject && !findings.some((f) => f.cat === 'compass' && f !== smReject)) smReject.cat = 'ekf';

  // The log ending in the air right after a crash/loss of control is the crash itself, not power loss.
  const end = findings.find((f) => f.id === 'log_ended_in_air');
  if (end && findings.some((f) => (f.id === 'control_loss' || f.cat === 'crash') && f.t <= end.t && end.t - f.t < 30)) {
    end.symptom = true;
    end.cat = 'crash';
  }

  return { findings, spectrum: ctx.spectrum, ...rank(findings, ctx) };
}

/** Pick the crash time and score candidate causes around it. */
export function rank(findings, ctx) {
  const symptoms = findings.filter((f) => f.symptom || f.cat === 'crash');
  const crashF = symptoms.filter((f) => f.cat === 'crash' || f.id === 'control_loss');
  const endInAir = findings.find((f) => f.id === 'log_ended_in_air');
  // A lone IMU impact spike (hard landing, bump) is weaker evidence than a detected crash,
  // loss of control or the log stopping in the air: only anchor on it when nothing else exists.
  const strong = [...crashF.filter((f) => f.id !== 'impact'), ...(endInAir ? [endInAir] : [])];
  const anchorF = (strong.length ? strong : crashF).sort((a, b) => a.t - b.t)[0] || null;
  const anchor = anchorF ? anchorF.t : null;

  const critical = findings.filter((f) => f.sev === 'critical');
  let verdict = 'healthy';
  if (anchorF) verdict = 'crash';
  else if (critical.length) verdict = 'issues';
  else if (findings.some((f) => f.sev === 'warning')) verdict = 'warnings';

  // Score per category
  const cats = new Map();
  const has = (cat, sev = 'critical') => findings.some((f) => f.cat === cat && f.sev === sev);
  for (const f of findings) {
    if (f.symptom || f.cat === 'crash') continue;
    let w = SEV_WEIGHT[f.sev] * prior(f);
    if (anchor != null) {
      const dt = anchor - f.t;
      if (dt < -2) w *= 0.25; // after the crash: consequence
      else if (dt <= 60) w *= 1.0;
      else w *= 0.6;
    }
    // EKF trouble is usually caused by a sensor problem found elsewhere.
    if (f.cat === 'ekf' && (has('gps') || has('compass') || has('imu') || has('baro') || has('vibration'))) w *= 0.4;
    // Battery failsafe right before the log ends -> power is the story
    if (f.cat === 'power' && endInAir) w *= 1.3;
    // Opposed motor saturation + loss of control = mechanical failure
    if (f.id === 'motor_opposed_saturation' && findings.some((x) => x.id === 'control_loss')) w *= 1.5;
    // An earlier finding is more likely the trigger: small bonus by order
    const c = cats.get(f.cat) || { cat: f.cat, score: 0, findings: [], t: f.t };
    c.score += w;
    c.findings.push(f);
    c.t = Math.min(c.t, f.t);
    cats.set(f.cat, c);
  }
  // Diminishing returns: many warnings in one category shouldn't outweigh one critical elsewhere.
  for (const c of cats.values()) c.score = Math.min(c.score, Math.max(...c.findings.map((f) => SEV_WEIGHT[f.sev] * prior(f))) * 1.6);
  const ranked = [...cats.values()].sort((a, b) => b.score - a.score || a.t - b.t);

  let rootCause = null;
  if (ranked.length && verdict === 'warnings') {
    // No crash and nothing critical: report the main concern, with low confidence.
    const top = ranked[0];
    rootCause = { cat: top.cat, confidence: 'low', score: top.score, findings: top.findings, concern: true };
  }
  if (ranked.length && (verdict === 'crash' || verdict === 'issues')) {
    const [top, second] = ranked;
    const hasCritical = top.findings.some((f) => f.sev === 'critical');
    let confidence = 'low';
    if (hasCritical && (!second || top.score >= second.score * 1.5)) confidence = 'high';
    else if (hasCritical || !second || top.score >= second.score * 1.2) confidence = 'medium';
    rootCause = { cat: top.cat, confidence, score: top.score, findings: top.findings };
  }
  // Multirotor lost attitude control with no sensor/power explanation before it:
  // the usual culprit is a motor, ESC or propeller failure.
  if (verdict === 'crash' && ctx.vehicle === 'copter' && anchorF && anchorF.id !== 'log_ended_in_air') {
    const before = ranked.filter((c) => c.findings.some((f) => f.t <= anchorF.t + 2 && f.sev === 'critical'));
    if (!before.length || (rootCause && rootCause.score < 2.5 && rootCause.cat !== 'motors')) {
      const f = { id: 'mech_suspected', cat: 'motors', sev: 'warning', t: anchorF.t, inferred: true };
      findings.push(f);
      findings.sort((a, b) => a.t - b.t);
      const m = ranked.find((c) => c.cat === 'motors');
      if (m) { m.findings.push(f); m.score = Math.max(m.score, 2.5); } else ranked.push({ cat: 'motors', score: 2.5, findings: [f], t: f.t });
      ranked.sort((a, b) => b.score - a.score || a.t - b.t);
      const top = ranked[0];
      rootCause = { cat: top.cat, confidence: top.cat === 'motors' && !top.findings.some((x) => x.sev === 'critical') ? 'low' : 'medium', score: top.score, findings: top.findings };
    }
  }
  if (!rootCause && verdict === 'crash' && anchorF) {
    rootCause = { cat: 'unknown', confidence: 'low', score: 0, findings: [] };
  }
  return { verdict, anchor: anchorF, rootCause, ranked };
}
