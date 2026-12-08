// Generate compact MAVLink message definitions (with CRC_EXTRA) from the
// ArduPilot MAVLink XML dialect files.
//
// Usage: node scripts/gen-mavlink-defs.mjs <dir-with-xml-files> > src/parsers/mavlink-defs.json
//
// The XML files come from https://github.com/ArduPilot/mavlink/tree/master/message_definitions/v1.0
// Starting point is ardupilotmega.xml, includes are followed recursively.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: gen-mavlink-defs.mjs <xml-dir>');
  process.exit(1);
}

const TYPE_SIZE = {
  char: 1, int8_t: 1, uint8_t: 1, uint8_t_mavlink_version: 1,
  int16_t: 2, uint16_t: 2,
  int32_t: 4, uint32_t: 4, float: 4,
  int64_t: 8, uint64_t: 8, double: 8,
};

function x25(bytes, crc = 0xffff) {
  for (const b of bytes) {
    let tmp = (b ^ (crc & 0xff)) & 0xff;
    tmp = (tmp ^ (tmp << 4)) & 0xff;
    crc = ((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4)) & 0xffff;
  }
  return crc;
}
const enc = (s) => Array.from(Buffer.from(s, 'ascii'));

const messages = new Map();
const seen = new Set();

function load(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const xml = readFileSync(join(dir, file), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  for (const m of xml.matchAll(/<include>\s*([^<]+?)\s*<\/include>/g)) load(m[1]);

  for (const m of xml.matchAll(/<message\s+([^>]*)>([\s\S]*?)<\/message>/g)) {
    const attrs = m[1];
    const id = Number(/id="(\d+)"/.exec(attrs)[1]);
    const name = /name="([^"]+)"/.exec(attrs)[1];
    const body = m[2];
    const extPos = body.search(/<extensions\s*\/>/);
    const fields = [];
    for (const f of body.matchAll(/<field\s+([^>]*?)\/?>/g)) {
      const fa = f[1];
      let type = /type="([^"]+)"/.exec(fa)[1];
      const fname = /name="([^"]+)"/.exec(fa)[1];
      let len = 0;
      const arr = /^(\w+)\[(\d+)\]$/.exec(type);
      if (arr) { type = arr[1]; len = Number(arr[2]); }
      const ext = extPos >= 0 && f.index > extPos;
      fields.push({ name: fname, type, len, ext });
    }
    const base = fields.filter((f) => !f.ext);
    const ext = fields.filter((f) => f.ext);
    // Wire order: base fields sorted by type size (descending, stable), then extensions as declared.
    const sorted = base
      .map((f, i) => ({ f, i }))
      .sort((a, b) => TYPE_SIZE[b.f.type] - TYPE_SIZE[a.f.type] || a.i - b.i)
      .map((x) => x.f);

    let crc = x25(enc(name + ' '));
    for (const f of sorted) {
      const t = f.type === 'uint8_t_mavlink_version' ? 'uint8_t' : f.type;
      crc = x25(enc(t + ' '), crc);
      crc = x25(enc(f.name + ' '), crc);
      if (f.len) crc = x25([f.len], crc);
    }
    const crcExtra = (crc & 0xff) ^ (crc >> 8);

    const wire = [...sorted, ...ext].map((f) => {
      const t = f.type === 'uint8_t_mavlink_version' ? 'uint8_t' : f.type;
      return f.len ? [f.name, t, f.len] : [f.name, t];
    });
    messages.set(id, { name, crc: crcExtra, fields: wire });
  }
}

load('ardupilotmega.xml');

const out = {};
for (const [id, m] of [...messages].sort((a, b) => a[0] - b[0])) out[id] = m;
process.stdout.write(JSON.stringify(out));
