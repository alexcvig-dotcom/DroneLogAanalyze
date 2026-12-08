import { parseDataflash, looksLikeDataflash } from './dataflash.js';
import { parseTlog, looksLikeTlog } from './tlog.js';
export { reviveLogData } from './log-data.js';

/**
 * Detect format by extension first, then by content.
 * @param {string} name
 * @param {ArrayBuffer} buffer
 * @returns {'bin'|'tlog'|null}
 */
export function detectFormat(name, buffer) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'bin' || ext === 'log') return 'bin';
  if (ext === 'tlog') return 'tlog';
  const head = new Uint8Array(buffer, 0, Math.min(32, buffer.byteLength));
  if (looksLikeDataflash(head)) return 'bin';
  if (looksLikeTlog(head)) return 'tlog';
  return null;
}

/**
 * @param {string} name
 * @param {ArrayBuffer} buffer
 * @param {(f:number)=>void} [onProgress]
 * @returns {LogData}
 */
export function parseLog(name, buffer, onProgress) {
  const fmt = detectFormat(name, buffer);
  if (fmt === 'bin') return parseDataflash(buffer, onProgress);
  if (fmt === 'tlog') return parseTlog(buffer, onProgress);
  throw new Error('UNSUPPORTED_FORMAT');
}
