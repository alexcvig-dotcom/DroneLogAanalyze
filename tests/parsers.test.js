import { describe, it, expect } from 'vitest';
import { parseDataflash } from '../src/parsers/dataflash.js';
import { parseTlog } from '../src/parsers/tlog.js';
import { detectFormat } from '../src/parsers/index.js';
import DEFS from '../src/parsers/mavlink-defs.json';

// ---------- helpers to build synthetic logs ----------
function str(s, len) {
  const b = new Uint8Array(len);
  for (let i = 0; i < Math.min(s.length, len); i++) b[i] = s.charCodeAt(i);
  return b;
}
function concat(parts) {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function fmtRecord(type, length, name, format, columns) {
  return concat([
    new Uint8Array([0xa3, 0x95, 128, type, length]),
    str(name, 4), str(format, 16), str(columns, 64),
  ]);
}

function x25(bytes, crc = 0xffff) {
  for (const b of bytes) {
    let tmp = (b ^ (crc & 0xff)) & 0xff;
    tmp = (tmp ^ (tmp << 4)) & 0xff;
    crc = ((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4)) & 0xffff;
  }
  return crc;
}
function tlogRecord(tsUs, msgId, payload, { v2 = false, seq = 0 } = {}) {
  const ts = new Uint8Array(8);
  new DataView(ts.buffer).setBigUint64(0, BigInt(tsUs), false);
  const hdr = v2
    ? new Uint8Array([0xfd, payload.length, 0, 0, seq, 1, 1, msgId & 0xff, (msgId >> 8) & 0xff, msgId >> 16])
    : new Uint8Array([0xfe, payload.length, seq, 1, 1, msgId]);
  const crc = x25([DEFS[msgId].crc], x25(concat([hdr.subarray(1), payload])));
  return concat([ts, hdr, payload, new Uint8Array([crc & 0xff, crc >> 8])]);
}

// ---------- tests ----------
describe('MAVLink definitions', () => {
  it('has the well-known CRC_EXTRA values', () => {
    expect(DEFS[0].name).toBe('HEARTBEAT');
    expect(DEFS[0].crc).toBe(50);
    expect(DEFS[1].crc).toBe(124); // SYS_STATUS
    expect(DEFS[24].crc).toBe(24); // GPS_RAW_INT
    expect(DEFS[30].crc).toBe(39); // ATTITUDE
    expect(DEFS[33].crc).toBe(104); // GLOBAL_POSITION_INT
    expect(DEFS[148].name).toBe('AUTOPILOT_VERSION');
    expect(DEFS[148].crc).toBe(178);
    expect(DEFS[241].crc).toBe(90); // VIBRATION
    expect(DEFS[253].crc).toBe(83); // STATUSTEXT
  });
});

describe('DataFlash parser', () => {
  function buildBin() {
    // ATT: TimeUS(Q) Roll(f) Pitch(f) -> 3 + 8 + 4 + 4 = 19 bytes
    const att = (us, r, p) => {
      const b = new Uint8Array(19);
      const v = new DataView(b.buffer);
      b.set([0xa3, 0x95, 50]);
      v.setBigUint64(3, BigInt(us), true);
      v.setFloat32(11, r, true);
      v.setFloat32(15, p, true);
      return b;
    };
    // MSG: TimeUS(Q) Message(Z) -> 3 + 8 + 64 = 75
    const msg = (us, text) => {
      const b = new Uint8Array(75);
      b.set([0xa3, 0x95, 51]);
      new DataView(b.buffer).setBigUint64(3, BigInt(us), true);
      b.set(str(text, 64), 11);
      return b;
    };
    // MODE: TimeUS(Q) Mode(M) ModeNum(B) -> 3 + 8 + 1 + 1 = 13
    const mode = (us, m) => {
      const b = new Uint8Array(13);
      b.set([0xa3, 0x95, 52]);
      new DataView(b.buffer).setBigUint64(3, BigInt(us), true);
      b[11] = m; b[12] = m;
      return b;
    };
    return concat([
      fmtRecord(128, 89, 'FMT', 'BBnNZ', 'Type,Length,Name,Format,Columns'),
      fmtRecord(50, 19, 'ATT', 'Qff', 'TimeUS,Roll,Pitch'),
      fmtRecord(51, 75, 'MSG', 'QZ', 'TimeUS,Message'),
      fmtRecord(52, 13, 'MODE', 'QMB', 'TimeUS,Mode,ModeNum'),
      msg(1_000_000, 'ArduCopter V4.5.7 (2a3dc4b7)'),
      mode(1_000_000, 0),
      att(1_100_000, 1.5, -2.25),
      new Uint8Array([1, 2, 3, 4, 5]), // garbage in the middle must be skipped
      att(1_200_000, 3, 4),
      mode(5_000_000, 6),
    ]);
  }

  it('decodes records, time and metadata', () => {
    const bytes = buildBin();
    const log = parseDataflash(bytes.buffer);
    expect(log.vehicle).toBe('copter');
    expect(log.firmware).toMatch(/ArduCopter V4\.5\.7/);
    const att = log.get('ATT');
    expect(att.count).toBe(2);
    expect(att.data.Roll).toEqual([1.5, 3]);
    expect(att.data.Pitch).toEqual([-2.25, 4]);
    expect(att.data.t[0]).toBeCloseTo(0.1);
    expect(log.modes.map((m) => m.name)).toEqual(['STABILIZE', 'RTL']);
    expect(log.duration).toBeCloseTo(4);
    expect(log.stats.skippedBytes).toBe(5);
  });

  it('is detected by content', () => {
    expect(detectFormat('noext', buildBin().buffer)).toBe('bin');
  });
});

describe('tlog parser', () => {
  function heartbeat(customMode, type = 2) {
    // wire order: custom_mode u32, type, autopilot, base_mode, system_status, mavlink_version
    const p = new Uint8Array(9);
    new DataView(p.buffer).setUint32(0, customMode, true);
    p.set([type, 3, 0x81, 4, 3], 4);
    return p;
  }
  function attitude(timeBootMs, roll) {
    // time_boot_ms u32, roll, pitch, yaw, rollspeed, pitchspeed, yawspeed (floats)
    const p = new Uint8Array(28);
    const v = new DataView(p.buffer);
    v.setUint32(0, timeBootMs, true);
    v.setFloat32(4, roll, true);
    return p;
  }
  function statustext(text) {
    const p = new Uint8Array(51);
    p[0] = 6;
    p.set(str(text, 50), 1);
    return p;
  }

  it('decodes v1 and v2 packets, checks CRC and builds modes', () => {
    const base = 1_700_000_000_000_000;
    const good = tlogRecord(base + 2_000_000, 30, attitude(2000, 0.5));
    const corrupt = good.slice();
    corrupt[20] ^= 0xff; // flip a payload byte -> CRC must reject it
    const bytes = concat([
      tlogRecord(base, 0, heartbeat(5)),
      tlogRecord(base + 1_000_000, 253, statustext('ArduCopter V4.5.7 (2a3dc4b7)')),
      good,
      corrupt,
      // MAVLink 2 with truncated trailing zeros: only 8 bytes of ATTITUDE payload
      tlogRecord(base + 3_000_000, 30, attitude(3000, 0.25).subarray(0, 8), { v2: true }),
      tlogRecord(base + 4_000_000, 0, heartbeat(6)),
    ]);
    const log = parseTlog(bytes.buffer);
    expect(log.stats.badCrc).toBeGreaterThan(0);
    const att = log.get('ATTITUDE');
    expect(att.count).toBe(2);
    expect(att.data.roll[0]).toBeCloseTo(0.5);
    expect(att.data.roll[1]).toBeCloseTo(0.25);
    expect(att.data.pitch[1]).toBe(0);
    expect(att.data.t[1]).toBeCloseTo(3);
    expect(log.vehicle).toBe('copter');
    expect(log.modes.map((m) => m.name)).toEqual(['LOITER', 'RTL']);
    expect(log.startTime.getTime()).toBe(base / 1000);
    expect(detectFormat('x.tlog', bytes.buffer)).toBe('tlog');
  });
});
