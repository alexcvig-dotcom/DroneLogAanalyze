// Mission Planner telemetry log (.tlog) parser.
//
// A .tlog is a sequence of: [uint64 big-endian timestamp in microseconds since
// Unix epoch][one MAVLink v1 or v2 packet]. Message layouts and CRC_EXTRA come
// from mavlink-defs.json, generated from the ArduPilot MAVLink dialect.

import { LogData } from './log-data.js';
import DEFS from './mavlink-defs.json';

const STX_V1 = 0xfe;
const STX_V2 = 0xfd;
const SIZE = { char: 1, int8_t: 1, uint8_t: 1, int16_t: 2, uint16_t: 2, int32_t: 4, uint32_t: 4, float: 4, int64_t: 8, uint64_t: 8, double: 8 };
const latin1 = new TextDecoder('latin1');

function x25(bytes, start, end, crc = 0xffff) {
  for (let i = start; i < end; i++) {
    let tmp = (bytes[i] ^ (crc & 0xff)) & 0xff;
    tmp = (tmp ^ (tmp << 4)) & 0xff;
    crc = ((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4)) & 0xffff;
  }
  return crc;
}
function x25byte(b, crc) {
  let tmp = (b ^ (crc & 0xff)) & 0xff;
  tmp = (tmp ^ (tmp << 4)) & 0xff;
  return ((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4)) & 0xffff;
}

function readScalar(view, off, type) {
  switch (type) {
    case 'int8_t': return view.getInt8(off);
    case 'uint8_t': return view.getUint8(off);
    case 'int16_t': return view.getInt16(off, true);
    case 'uint16_t': return view.getUint16(off, true);
    case 'int32_t': return view.getInt32(off, true);
    case 'uint32_t': return view.getUint32(off, true);
    case 'float': return view.getFloat32(off, true);
    case 'double': return view.getFloat64(off, true);
    case 'int64_t': return Number(view.getBigInt64(off, true));
    case 'uint64_t': return Number(view.getBigUint64(off, true));
    default: return 0;
  }
}

// Pre-compute decoders.
const MSGS = new Map();
for (const [id, def] of Object.entries(DEFS)) {
  let off = 0;
  const fields = def.fields.map(([name, type, len]) => {
    const f = { name, type, len: len || 0, off };
    off += SIZE[type] * (len || 1);
    return f;
  });
  MSGS.set(Number(id), { name: def.name, crc: def.crc, fields, size: off, cols: ['TimeUS', ...fields.map((f) => f.name)] });
}

function decodePayload(msg, payload) {
  // MAVLink 2 truncates trailing zero bytes; pad back to the full length.
  let buf = payload;
  if (payload.length < msg.size) {
    buf = new Uint8Array(msg.size);
    buf.set(payload);
  }
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out = new Array(msg.fields.length);
  for (let i = 0; i < msg.fields.length; i++) {
    const f = msg.fields[i];
    if (f.type === 'char') {
      const s = buf.subarray(f.off, f.off + (f.len || 1));
      let end = s.indexOf(0);
      if (end < 0) end = s.length;
      out[i] = latin1.decode(s.subarray(0, end));
    } else if (f.len) {
      const arr = [];
      const sz = SIZE[f.type];
      for (let j = 0; j < f.len; j++) arr.push(readScalar(view, f.off + j * sz, f.type));
      out[i] = arr;
    } else {
      out[i] = readScalar(view, f.off, f.type);
    }
  }
  return out;
}

/**
 * Parse a .tlog telemetry log.
 * @param {ArrayBuffer} buffer
 * @param {(fraction:number)=>void} [onProgress]
 * @returns {LogData}
 */
export function parseTlog(buffer, onProgress) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const size = bytes.length;
  const log = new LogData('tlog');
  let pos = 0;
  let skipped = 0;
  let nextProgress = 0;
  let firstTs = null;

  while (pos + 8 + 8 <= size) {
    const stx = bytes[pos + 8];
    if (stx !== STX_V1 && stx !== STX_V2) { pos++; skipped++; continue; }

    let hdrLen, len, msgId, sysId, compId, totalLen;
    len = bytes[pos + 9];
    if (stx === STX_V1) {
      hdrLen = 6;
      sysId = bytes[pos + 11];
      compId = bytes[pos + 12];
      msgId = bytes[pos + 13];
      totalLen = hdrLen + len + 2;
    } else {
      hdrLen = 10;
      const incompat = bytes[pos + 10];
      sysId = bytes[pos + 13];
      compId = bytes[pos + 14];
      msgId = bytes[pos + 15] | (bytes[pos + 16] << 8) | (bytes[pos + 17] << 16);
      totalLen = hdrLen + len + 2 + (incompat & 1 ? 13 : 0);
    }
    const pkt = pos + 8;
    if (pkt + totalLen > size) break;

    const msg = MSGS.get(msgId);
    if (!msg) { pos++; skipped++; continue; }

    // CRC over header (excluding STX) + payload + CRC_EXTRA
    let crc = x25(bytes, pkt + 1, pkt + hdrLen + len);
    crc = x25byte(msg.crc, crc);
    const got = bytes[pkt + hdrLen + len] | (bytes[pkt + hdrLen + len + 1] << 8);
    if (crc !== got) { log.stats.badCrc++; pos++; skipped++; continue; }

    const tsUs = Number(view.getBigUint64(pos, false));
    if (firstTs === null && tsUs > 0) firstTs = tsUs;
    const payload = bytes.subarray(pkt + hdrLen, pkt + hdrLen + len);
    const row = decodePayload(msg, payload);
    row.unshift(tsUs);
    // Keep only telemetry from the vehicle (ignore GCS heartbeats etc. where it matters).
    log.push(msg.name, msg.cols, row);
    const ty = log.get(msg.name);
    (ty.data._sys || (ty.data._sys = [])).push(sysId);
    (ty.data._comp || (ty.data._comp = [])).push(compId);

    pos = pkt + totalLen;
    if (onProgress && pos >= nextProgress) {
      onProgress(pos / size);
      nextProgress = pos + (1 << 20);
    }
  }
  if (firstTs) log.startTime = new Date(firstTs / 1000);
  log.stats.bytes = size;
  log.stats.skippedBytes = skipped;
  log.finalize();
  return log;
}

/** Heuristic: first record has an 8-byte timestamp followed by a MAVLink start byte. */
export function looksLikeTlog(bytes) {
  return bytes.length > 9 && (bytes[8] === STX_V1 || bytes[8] === STX_V2);
}
