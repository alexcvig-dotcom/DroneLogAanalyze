// Generates the built-in demo logs (public/demo/*.bin).
//
// These are SIMULATED ArduCopter DataFlash logs written from scratch by this
// script, so they carry no third-party data or licence. Each scenario injects
// one well-known failure so the analyzer has something clear to find.
//
// Usage: node scripts/make-demo-logs.mjs [outDir]

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] || 'public/demo';

// ------------------------------------------------------------ DataFlash writer
const SIZES = { b: 1, B: 1, M: 1, h: 2, H: 2, i: 4, I: 4, f: 4, d: 8, n: 4, N: 16, Z: 64, c: 2, C: 2, e: 4, E: 4, L: 4, q: 8, Q: 8 };

class BinWriter {
  constructor() {
    this.chunks = [];
    this.types = new Map();
    this.nextId = 130;
    this.fmt('FMT', 'BBnNZ', 'Type,Length,Name,Format,Columns', 128);
  }

  fmt(name, format, columns, id = this.nextId++) {
    const len = 3 + [...format].reduce((a, c) => a + SIZES[c], 0);
    this.types.set(name, { id, format, len });
    if (name === 'FMT') {
      this._fmtRecord(id, len, name, format, columns);
      return;
    }
    this._fmtRecord(id, len, name, format, columns);
  }

  _fmtRecord(id, len, name, format, columns) {
    const b = Buffer.alloc(89);
    b[0] = 0xa3; b[1] = 0x95; b[2] = 128; b[3] = id; b[4] = len;
    b.write(name, 5, 4, 'latin1');
    b.write(format, 9, 16, 'latin1');
    b.write(columns, 25, 64, 'latin1');
    this.chunks.push(b);
  }

  write(name, ...vals) {
    const t = this.types.get(name);
    const b = Buffer.alloc(t.len);
    b[0] = 0xa3; b[1] = 0x95; b[2] = t.id;
    let o = 3;
    [...t.format].forEach((c, i) => {
      const v = vals[i];
      switch (c) {
        case 'b': b.writeInt8(Math.round(v), o); break;
        case 'B': case 'M': b.writeUInt8(Math.max(0, Math.min(255, Math.round(v))), o); break;
        case 'h': b.writeInt16LE(Math.round(v), o); break;
        case 'H': b.writeUInt16LE(Math.max(0, Math.min(65535, Math.round(v))), o); break;
        case 'i': b.writeInt32LE(Math.round(v), o); break;
        case 'I': b.writeUInt32LE(Math.max(0, Math.round(v)), o); break;
        case 'f': b.writeFloatLE(v, o); break;
        case 'L': b.writeInt32LE(Math.round(v * 1e7), o); break;
        case 'Q': b.writeBigUInt64LE(BigInt(Math.round(v)), o); break;
        case 'n': b.write(String(v), o, 4, 'latin1'); break;
        case 'N': b.write(String(v), o, 16, 'latin1'); break;
        case 'Z': b.write(String(v), o, 64, 'latin1'); break;
        default: throw new Error(`format ${c}`);
      }
      o += SIZES[c];
    });
    this.chunks.push(b);
  }

  buffer() {
    return Buffer.concat(this.chunks);
  }
}

// ------------------------------------------------------------ helpers
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const D2R = Math.PI / 180;

const HOME = { lat: 25.0838, lng: 121.5446, alt: 30 }; // a generic open field, Taipei area
const M_PER_DEG = 111320;

// ------------------------------------------------------------ flight simulation
/**
 * Simulate one flight. `scenario` hooks modify the state each step.
 * Returns a DataFlash buffer.
 */
function simulate(scenario) {
  const rand = rng(scenario.seed);
  const n = (sd) => (rand() + rand() + rand() - 1.5) * sd * 1.15; // ~normal
  const w = new BinWriter();

  w.fmt('PARM', 'QNf', 'TimeUS,Name,Value');
  w.fmt('MSG', 'QZ', 'TimeUS,Message');
  w.fmt('MODE', 'QMBB', 'TimeUS,Mode,ModeNum,Rsn');
  w.fmt('EV', 'QB', 'TimeUS,Id');
  w.fmt('ERR', 'QBB', 'TimeUS,Subsys,ECode');
  w.fmt('ATT', 'Qffffff', 'TimeUS,DesRoll,Roll,DesPitch,Pitch,DesYaw,Yaw');
  w.fmt('CTUN', 'Qffffffff', 'TimeUS,ThI,ThO,ThH,DAlt,Alt,BAlt,DCRt,CRt');
  w.fmt('BAT', 'QBfffff', 'TimeUS,Instance,Volt,VoltR,Curr,CurrTot,EnrgTot');
  w.fmt('VIBE', 'QBfffI', 'TimeUS,IMU,VibeX,VibeY,VibeZ,Clip');
  w.fmt('GPS', 'QBBIHBfLLfff', 'TimeUS,I,Status,GMS,GWk,NSats,HDop,Lat,Lng,Alt,Spd,GCrs');
  w.fmt('RCOU', 'QHHHHHHHH', 'TimeUS,C1,C2,C3,C4,C5,C6,C7,C8');
  w.fmt('RCIN', 'QHHHH', 'TimeUS,C1,C2,C3,C4');
  w.fmt('IMU', 'QBffffff', 'TimeUS,I,GyrX,GyrY,GyrZ,AccX,AccY,AccZ');
  w.fmt('MAG', 'QBfff', 'TimeUS,I,MagX,MagY,MagZ');
  w.fmt('XKF4', 'QBffff', 'TimeUS,C,SV,SP,SH,SM');
  w.fmt('BARO', 'QBffB', 'TimeUS,I,Alt,CRt,Health');
  w.fmt('POWR', 'Qf', 'TimeUS,Vcc');

  const us = (t) => Math.round((t + 2.5) * 1e6); // boot happened 2.5 s before logging
  const params = {
    FRAME_CLASS: 1, FRAME_TYPE: 1, SERVO1_FUNCTION: 33, SERVO2_FUNCTION: 34, SERVO3_FUNCTION: 35, SERVO4_FUNCTION: 36,
    MOT_PWM_MIN: 1000, MOT_PWM_MAX: 2000, MOT_SPIN_MIN: 0.15, MOT_THST_HOVER: 0.38, ATC_RAT_RLL_P: 0.135,
    FS_THR_ENABLE: 1, FS_THR_VALUE: 975, BATT_LOW_VOLT: 14.0, BATT_CRT_VOLT: 13.2, BATT_CAPACITY: 5200,
    INS_HNTCH_ENABLE: 1, INS_HNTCH_FREQ: 80, INS_HNTCH_MODE: 1, LOG_BITMASK: 176126, ...scenario.params,
  };
  for (const [k, v] of Object.entries(params)) w.write('PARM', us(0), k, v);
  w.write('MSG', us(0), 'ArduCopter V4.5.7 (demo)');
  w.write('MSG', us(0), 'DEMO: simulated flight log');
  w.write('MSG', us(0), 'Frame: QUAD/X');
  w.write('MODE', us(0), 0, 0, 0); // STABILIZE

  // mission: take-off, square, return
  const S = 120;
  const wps = [[0, 0], [S, 0], [S, S], [0, S], [0, 0]];
  const st = {
    t: 0, x: 0, y: 0, alt: 0, vz: 0, spd: 0, yaw: 0, armed: false, mode: 'STABILIZE', wp: 1, landed: true,
    volt: 16.7, mah: 0, clip: 0, roll: 0, pitch: 0, desRoll: 0, desPitch: 0, ended: false,
    motorFail: 0, vibeGain: 1, gpsBad: false, magGain: 0, ekfBad: 0, sag: 1, collapse: false,
  };
  const targetAlt = 30;
  const dt = 0.1;
  const END = scenario.duration || 200;
  const setMode = (name, num, rsn = 0) => { st.mode = name; w.write('MODE', us(st.t), num, num, rsn); };

  for (let step = 0; step * dt <= END && !st.ended; step++) {
    const t = (st.t = step * dt);
    // ---- mission logic
    if (!st.armed && t >= 5 && !st.done) {
      st.armed = true; st.landed = false;
      w.write('EV', us(t), 10); w.write('EV', us(t), 25);
      setMode('AUTO', 3);
      w.write('MSG', us(t), 'Mission: 1 Takeoff');
    }
    let desAlt = st.alt;
    let tx = st.x;
    let ty = st.y;
    if (st.armed) {
      if (st.mode === 'AUTO') {
        desAlt = targetAlt;
        if (st.alt > targetAlt - 2) {
          [tx, ty] = wps[st.wp];
          if (Math.hypot(tx - st.x, ty - st.y) < 3) {
            st.wp++;
            if (st.wp >= wps.length) { setMode('RTL', 6, 8); } else w.write('MSG', us(t), `Mission: ${st.wp + 1} WP`);
          }
        }
      } else if (st.mode === 'RTL') {
        tx = 0; ty = 0; desAlt = targetAlt;
        if (Math.hypot(st.x, st.y) < 2) setMode('LAND', 9, 0);
      } else if (st.mode === 'LAND') {
        desAlt = Math.max(0, st.alt - 1.5);
      }
    }
    scenario.step?.(st, t, { w, us, setMode, n });
    if (st.ended) break;

    // ---- dynamics (very simplified)
    const dx = tx - st.x;
    const dy = ty - st.y;
    const dist = Math.hypot(dx, dy);
    const wantSpd = st.armed && !st.landed && (st.mode === 'AUTO' || st.mode === 'RTL') ? Math.min(8, dist * 0.5) : 0;
    st.spd += clamp(wantSpd - st.spd, -1.5 * dt * 10, 1.5 * dt * 10) * 0.2;
    if (dist > 0.5 && st.spd > 0.1) {
      const hdg = Math.atan2(dx, dy); // north = +y
      let dyaw = hdg - st.yaw;
      while (dyaw > Math.PI) dyaw -= 2 * Math.PI;
      while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
      st.yaw += clamp(dyaw, -0.6 * dt, 0.6 * dt) + (st.magGain ? n(0.02 * st.magGain) : 0);
      st.x += Math.sin(st.yaw) * st.spd * dt;
      st.y += Math.cos(st.yaw) * st.spd * dt;
    }
    if (st.armed && !st.landed && st.motorFail === 0) {
      const errAlt = desAlt - st.alt;
      const wantVz = clamp(errAlt * 0.8, -1.5, 2.5);
      st.vz += (wantVz - st.vz) * 0.3 + n(0.05 * st.vibeGain);
      st.alt += st.vz * dt;
      if (st.mode === 'LAND' && st.alt <= 0.05) {
        st.alt = 0; st.vz = 0; st.landed = true;
        w.write('EV', us(t), 18);
        w.write('MSG', us(t), 'Land complete');
      }
    }
    if (st.landed && st.armed && st.mode === 'LAND') {
      st.landWait = (st.landWait || 0) + dt;
      if (st.landWait > 2) { st.armed = false; st.done = true; w.write('EV', us(t), 11); w.write('MSG', us(t), 'Disarming motors'); st.endAt = t + 5; }
    }
    if (st.endAt && t >= st.endAt) break;

    // attitude: pitch forward with speed, roll in turns
    if (st.motorFail === 0) {
      st.desPitch = -st.spd * 1.6 + n(0.2);
      st.desRoll = n(0.6);
      st.roll = st.desRoll + n(0.6 * st.vibeGain);
      st.pitch = st.desPitch + n(0.6 * st.vibeGain);
    }

    // ---- power
    const flying = st.armed && !st.landed;
    const hoverThr = 0.38 + (flying ? st.spd * 0.008 : 0);
    const thr = flying ? clamp(hoverThr + st.vz * 0.04 + n(0.01), 0.1, 1) : 0;
    const curr = flying ? 14 + thr * 30 + n(0.6) : 0.6 + n(0.05);
    st.mah += (curr * dt * 1000) / 3600;
    st.volt = (16.75 - (st.mah / 5200) * 2.2 * st.sag - curr * 0.012 * st.sag) + n(0.02);
    scenario.power?.(st, t);

    // ---- write messages
    const T = us(t);
    const motorBase = flying ? 1000 + thr * 1000 : st.armed ? 1100 : 1000;
    let m = [0, 1, 2, 3].map((i) => motorBase + n(12 * st.vibeGain) + [1, -1, 1, -1][i] * st.roll * 2);
    if (scenario.motors) m = scenario.motors(st, m, t);
    w.write('RCOU', T, ...m.map((v) => clamp(v, 1000, 2000)), 1500, 1500, 0, 0);
    w.write('RCIN', T, 1500 + n(2), 1500 + n(2), st.rcLost ? 900 : 1500, 1500);
    w.write('ATT', T, st.desRoll, st.roll, st.desPitch, st.pitch, (st.yaw / D2R + 360) % 360, (st.yaw / D2R + 360) % 360);
    w.write('CTUN', T, thr, thr, 0.38, desAlt, st.alt, st.alt + n(0.1), clamp((desAlt - st.alt) * 80, -150, 250), st.vz * 100);
    w.write('BAT', T, 0, st.volt, st.volt + curr * 0.012, curr, st.mah, st.mah * 0.0148);
    w.write('POWR', T, 5.1 + n(0.01));

    const vib = (flying ? 9 : 1.5) * st.vibeGain;
    if (st.vibeGain > 3 && rand() < 0.3) st.clip += Math.round(rand() * 6);
    w.write('VIBE', T, 0, Math.abs(vib + n(1.5)), Math.abs(vib * 1.1 + n(1.5)), Math.abs(vib * 1.4 + n(2)), st.clip);
    w.write('VIBE', T, 1, Math.abs(vib * 0.9 + n(1.5)), Math.abs(vib + n(1.5)), Math.abs(vib * 1.3 + n(2)), st.clip);

    for (let i = 0; i < 2; i++) {
      const acc = st.impact ? st.impact : 0;
      w.write('IMU', T, i, n(0.02 * st.vibeGain) + (st.gyroX || 0), n(0.02 * st.vibeGain) + (st.gyroY || 0), n(0.01),
        n(0.3 * st.vibeGain) + acc, n(0.3 * st.vibeGain), -9.8 + n(0.4 * st.vibeGain) - acc);
      const field = 1 + st.magGain * Math.max(0, curr - 14) / 10 * (i === 0 ? 1 : 0.4);
      w.write('MAG', T, i, 280 * Math.cos(-st.yaw) * field + n(3), 280 * Math.sin(-st.yaw) * field + n(3), 420 * field + n(3));
      const e = st.ekfBad;
      w.write('XKF4', T, i, Math.abs(0.15 + e * 1.8 + n(0.05)), Math.abs(0.12 + e * 2.2 + n(0.05)), Math.abs(0.1 + n(0.05)), Math.abs(0.1 + st.magGain * 0.25 + n(0.05)));
    }
    w.write('BARO', T, 0, st.alt + n(0.15), st.vz + n(0.1), 1);

    if (step % 2 === 0) { // GPS at 5 Hz
      const gpsOk = !st.gpsBad;
      const lat = HOME.lat + st.y / M_PER_DEG;
      const lng = HOME.lng + st.x / (M_PER_DEG * Math.cos(HOME.lat * D2R));
      const gms = 345600000 + Math.round(t * 1000);
      w.write('GPS', T, 0, gpsOk ? 3 : 1, gms, 2400, gpsOk ? 15 + Math.round(n(1)) : 3, gpsOk ? 0.7 + Math.abs(n(0.05)) : 9.5,
        gpsOk ? lat : st.lastLat ?? lat, gpsOk ? lng : st.lastLng ?? lng, HOME.alt + st.alt + n(0.3), st.spd, (st.yaw / D2R + 360) % 360);
      if (gpsOk) { st.lastLat = lat; st.lastLng = lng; }
    }
  }
  return w.buffer();
}

// ------------------------------------------------------------ scenarios
const SCENARIOS = {
  'demo-normal': { seed: 1, duration: 140 },

  'demo-vibration': {
    seed: 2,
    duration: 140,
    step(st, t, { w, us }) {
      if (t > 35) st.vibeGain = Math.min(7.5, 1 + (t - 35) * 0.25); // a prop gets damaged
      if (t > 55 && !st.vfs) { st.vfs = true; w.write('ERR', us(t), 29, 1); w.write('MSG', us(t), 'Vibration compensation ON'); }
    },
  },

  'demo-motor-failure': {
    seed: 3,
    duration: 140,
    step(st, t, { w, us, n }) {
      if (t >= 72 && !st.motorFail) { st.motorFail = t; }
      if (st.motorFail) {
        const k = t - st.motorFail;
        st.desRoll = n(1);
        st.desPitch = -2 + n(1);
        st.roll = Math.min(175, 4 + k * k * 35);
        st.pitch = -2 - k * 8;
        st.vz = Math.max(-14, st.vz - 9.8 * 0.1);
        st.alt = Math.max(0, st.alt + st.vz * 0.1);
        st.gyroX = k < 3 ? 2.5 : 0;
        if (st.roll > 60 && !st.thrustMsg) { st.thrustMsg = true; w.write('ERR', us(t), 25, 1); w.write('MSG', us(t), 'Potential Thrust Loss (1)'); }
        if (st.alt <= 0 && !st.crashed) {
          st.crashed = t;
          st.impact = 70;
          w.write('ERR', us(t), 12, 1);
          w.write('MSG', us(t), 'Crash: Disarming');
          w.write('EV', us(t), 11);
        } else st.impact = 0;
        if (st.crashed) { st.armed = false; st.done = true; st.landed = true; st.spd = 0; if (t - st.crashed > 3) st.ended = true; }
      }
    },
    motors(st, m) {
      if (!st.motorFail || st.crashed) return m;
      // motor 1 lost thrust: the controller pins it at max and drops the diagonal motor 2 to minimum
      return [2000, 1050, 1500 + (m[2] - 1500) * 0.5, 1500 + (m[3] - 1500) * 0.5];
    },
  },

  'demo-power-loss': {
    seed: 4,
    duration: 140,
    params: { BATT_CAPACITY: 2200 },
    power(st, t) {
      st.sag = 2.4; // worn battery: high internal resistance
      if (t >= 96 && !st.collapse) st.collapse = t;
      if (st.collapse) {
        const k = t - st.collapse;
        st.volt = Math.max(5.5, st.volt - k * 18);
        if (k > 0.6) st.ended = true; // flight controller browns out mid-air
      }
    },
  },

  'demo-gps-loss': {
    seed: 5,
    duration: 150,
    step(st, t, { w, us, setMode }) {
      if (t >= 60 && t < 100) st.gpsBad = true; else st.gpsBad = false;
      if (st.gpsBad) {
        st.ekfBad = Math.min(1, (t - 60) / 4);
        if (t >= 61 && !st.glitch) { st.glitch = true; w.write('ERR', us(t), 11, 2); w.write('MSG', us(t), 'GPS Glitch or Compass error'); }
        if (t >= 64.5 && !st.efs) {
          st.efs = true;
          w.write('ERR', us(t), 16, 2);
          w.write('ERR', us(t), 17, 1);
          w.write('MSG', us(t), 'EKF variance');
          w.write('MSG', us(t), 'EKF Failsafe: changed to LAND Mode');
          setMode('LAND', 9, 6);
        }
      } else st.ekfBad = Math.max(0, st.ekfBad - 0.05);
    },
  },

  'demo-compass': {
    seed: 6,
    duration: 140,
    step(st, t, { w, us }) {
      st.magGain = 0.9; // power wires routed under the GPS/compass mast
      if (t > 50 && !st.cmsg) { st.cmsg = true; w.write('MSG', us(t), 'Compass inconsistent'); }
    },
  },
};

mkdirSync(OUT, { recursive: true });
for (const [name, sc] of Object.entries(SCENARIOS)) {
  const buf = simulate(sc);
  writeFileSync(join(OUT, `${name}.bin`), buf);
  console.log(name, (buf.length / 1024).toFixed(0), 'KB');
}
