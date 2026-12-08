// ArduPilot DataFlash (.bin) log parser.
//
// Every record starts with the 3-byte header 0xA3 0x95 <msgId>. Record
// layouts are self-described by FMT records (msgId 128). Reference:
// https://ardupilot.org/dev/docs/code-overview-onboard-logging.html

import { LogData } from './log-data.js';

const HEAD1 = 0xa3;
const HEAD2 = 0x95;
const FMT_ID = 128;
const FMT_LEN = 89;

// format char -> [byte size, reader, scale]
const decoder = new TextDecoder('latin1');
function readStr(view, off, len) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset + off, len);
  let end = bytes.indexOf(0);
  if (end < 0) end = len;
  return decoder.decode(bytes.subarray(0, end)).trim();
}

const FORMAT = {
  a: [64, (v, o) => { const r = []; for (let i = 0; i < 32; i++) r.push(v.getInt16(o + i * 2, true)); return r; }],
  b: [1, (v, o) => v.getInt8(o)],
  B: [1, (v, o) => v.getUint8(o)],
  M: [1, (v, o) => v.getUint8(o)],
  h: [2, (v, o) => v.getInt16(o, true)],
  H: [2, (v, o) => v.getUint16(o, true)],
  i: [4, (v, o) => v.getInt32(o, true)],
  I: [4, (v, o) => v.getUint32(o, true)],
  f: [4, (v, o) => v.getFloat32(o, true)],
  d: [8, (v, o) => v.getFloat64(o, true)],
  n: [4, (v, o) => readStr(v, o, 4)],
  N: [16, (v, o) => readStr(v, o, 16)],
  Z: [64, (v, o) => readStr(v, o, 64)],
  c: [2, (v, o) => v.getInt16(o, true) / 100],
  C: [2, (v, o) => v.getUint16(o, true) / 100],
  e: [4, (v, o) => v.getInt32(o, true) / 100],
  E: [4, (v, o) => v.getUint32(o, true) / 100],
  L: [4, (v, o) => v.getInt32(o, true) / 1e7],
  q: [8, (v, o) => Number(v.getBigInt64(o, true))],
  Q: [8, (v, o) => Number(v.getBigUint64(o, true))],
};

function compileFormat(type, name, fmt, columns, length) {
  const cols = columns.split(',').map((c) => c.trim()).filter(Boolean);
  const readers = [];
  let off = 3;
  for (const ch of fmt) {
    const spec = FORMAT[ch];
    if (!spec) return null; // unknown format char: can't decode this type
    readers.push([off, spec[1]]);
    off += spec[0];
  }
  if (off !== length || cols.length !== readers.length) return null;
  return { type, name, fmt, cols, length, readers };
}

/**
 * Parse a DataFlash .bin log.
 * @param {ArrayBuffer} buffer
 * @param {(fraction:number)=>void} [onProgress]
 * @returns {LogData}
 */
export function parseDataflash(buffer, onProgress) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const size = bytes.length;
  const formats = new Map();
  const log = new LogData('bin');

  // FMT describes itself; seed it so we can bootstrap.
  formats.set(FMT_ID, compileFormat(FMT_ID, 'FMT', 'BBnNZ', 'Type,Length,Name,Format,Columns', FMT_LEN));

  let pos = 0;
  let skipped = 0;
  let inSync = true;
  let nextProgress = 0;
  while (pos + 3 <= size) {
    if (bytes[pos] !== HEAD1 || bytes[pos + 1] !== HEAD2) {
      pos++;
      skipped++;
      inSync = false;
      continue;
    }
    const id = bytes[pos + 2];
    const f = formats.get(id);
    if (!f) { pos++; skipped++; inSync = false; continue; }
    if (pos + f.length > size) break; // truncated tail

    // Guard against false sync after skipping corrupt bytes: the following
    // record must also start with a header (or be at EOF).
    const next = pos + f.length;
    if (!inSync && next + 2 <= size && (bytes[next] !== HEAD1 || bytes[next + 1] !== HEAD2)) {
      pos++; skipped++; continue;
    }

    const row = new Array(f.readers.length);
    for (let i = 0; i < f.readers.length; i++) {
      const [o, r] = f.readers[i];
      row[i] = r(view, pos + o);
    }

    if (id === FMT_ID) {
      const [type, length, name, fmt, columns] = row;
      const cf = compileFormat(type, name, fmt, columns, length);
      if (cf) formats.set(type, cf);
      log.addFormat(name, cf ? cf.cols : columns.split(','), fmt);
    } else {
      log.push(f.name, f.cols, row);
    }

    pos = next;
    inSync = true;
    if (onProgress && pos >= nextProgress) {
      onProgress(pos / size);
      nextProgress = pos + (1 << 20);
    }
  }
  log.stats.bytes = size;
  log.stats.skippedBytes = skipped;
  log.finalize();
  return log;
}

/** Quick check whether a buffer looks like a DataFlash log. */
export function looksLikeDataflash(bytes) {
  return bytes.length > 3 && bytes[0] === HEAD1 && bytes[1] === HEAD2 && bytes[2] === FMT_ID;
}
