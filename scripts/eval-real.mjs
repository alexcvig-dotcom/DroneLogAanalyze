// Accuracy check against labelled real-world logs (not committed: third-party data).
//
//   node scripts/eval-real.mjs <log-dir> <ground_truth.json> [--verbose]
//
// ground_truth.json follows BeastAyyG/ardupilot-log-diagnosis:
//   { "logs": [ { "filename": "...bin", "labels": ["vibration_high"] } ] }
// Pass --sitl to take the expected class from SITL file names (e.g. "__GPS_Failure_")
// instead of the labels; "No_Failure" logs pass when nothing critical is reported.
// A log counts as top-1 when the reported root cause matches one of its labels,
// and top-3 when one of its labels is among the three highest-ranked categories.

import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

// The app imports JSON the Vite way (no import attribute); teach Node to accept it.
registerHooks({
  load(url, context, next) {
    if (url.endsWith('.json')) return next(url, { ...context, importAttributes: { type: 'json' } });
    return next(url, context);
  },
});
const { parseLog } = await import('../src/parsers/index.js');
const { analyzeFlight } = await import('../src/flight.js');
const { diagnose } = await import('../src/diagnosis/index.js');

const LABEL_CAT = {
  vibration_high: 'vibration',
  compass_interference: 'compass',
  motor_imbalance: 'motors',
  power_instability: 'power',
  ekf_failure: 'ekf',
  rc_failsafe: 'rc',
  pid_tuning_issue: 'control',
  gps_quality_poor: 'gps',
  mechanical_failure: 'motors',
  thrust_loss: 'motors',
  imu_failure: 'imu',
  baro_failure: 'baro',
};

const SITL_CAT = { GPS: 'gps', Compass: 'compass', Gyro: 'imu', Accelerometer: 'imu', Barometer: 'baro', RC: 'rc', No: 'none' };

const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const sitl = args.includes('--sitl');
const [dir, gtPath] = args.filter((a) => !a.startsWith('--'));
if (!dir || !gtPath) {
  console.error('usage: node scripts/eval-real.mjs <log-dir> <ground_truth.json> [--verbose]');
  process.exit(2);
}
const gt = JSON.parse(fs.readFileSync(gtPath, 'utf8'));
const console_warn = console.warn;
console.warn = () => {};

const per = new Map();
let n = 0, top1 = 0, top3 = 0, skipped = 0;
for (const entry of gt.logs || gt) {
  const file = path.join(dir, entry.filename);
  if (!fs.existsSync(file) || fs.statSync(file).size < 1000) { skipped++; continue; }
  const m = /__([A-Za-z]+)_Failure_/.exec(entry.filename);
  const want = sitl ? (m && SITL_CAT[m[1]] ? [SITL_CAT[m[1]]] : []) : entry.labels.map((l) => LABEL_CAT[l]).filter(Boolean);
  if (!want.length) { skipped++; continue; }
  let res;
  try {
    const buf = fs.readFileSync(file);
    const log = parseLog(entry.filename, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    res = diagnose(log, analyzeFlight(log));
  } catch (err) {
    console.error(`! ${entry.filename}: ${err.message}`);
    skipped++;
    continue;
  }
  const order = [];
  if (!res.rootCause || (res.rootCause.concern && want[0] === 'none')) order.push('none');
  else order.push(res.rootCause.cat);
  for (const c of res.ranked) if (!order.includes(c.cat)) order.push(c.cat);
  const hit1 = want.includes(order[0]);
  const hit3 = order.slice(0, 3).some((c) => want.includes(c));
  n++; if (hit1) top1++; if (hit3) top3++;
  const key = sitl ? m[1] : entry.labels[0];
  const p = per.get(key) || { n: 0, top1: 0, top3: 0 };
  p.n++; if (hit1) p.top1++; if (hit3) p.top3++;
  per.set(key, p);
  if (verbose) {
    const detail = res.ranked.slice(0, 4).map((c) => `${c.cat}:${c.score.toFixed(2)}[${c.findings.map((f) => `${f.id}/${f.sev[0]}@${f.t.toFixed(0)}`).join(',')}]`).join('  ');
    console.log(`${hit1 ? '✓' : hit3 ? '~' : '✗'} ${entry.filename.padEnd(46)} want=${want.join('|').padEnd(10)} got=${(order[0] || '-').padEnd(10)} ${res.verdict} anchor=${res.anchor ? `${res.anchor.id}@${res.anchor.t.toFixed(0)}` : '-'}\n    ${detail}`);
  }
}
console.warn = console_warn;
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
console.log('\nlabel                    n  top1  top3');
for (const [k, p] of [...per.entries()].sort((a, b) => b[1].n - a[1].n)) console.log(`${k.padEnd(22)} ${String(p.n).padStart(3)} ${String(p.top1).padStart(5)} ${String(p.top3).padStart(5)}`);
console.log(`TOTAL                  ${String(n).padStart(3)} ${String(top1).padStart(5)} ${String(top3).padStart(5)}   top1 ${pct(top1, n)}  top3 ${pct(top3, n)}  (skipped ${skipped})`);
