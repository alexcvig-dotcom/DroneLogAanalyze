// Parses logs off the main thread so the page stays responsive.
import { parseLog } from './parsers/index.js';

self.onmessage = (e) => {
  const { name, buffer } = e.data;
  try {
    const log = parseLog(name, buffer, (f) => self.postMessage({ type: 'progress', value: f }));
    self.postMessage({ type: 'done', log });
  } catch (err) {
    self.postMessage({ type: 'error', message: err.message || String(err) });
  }
};
