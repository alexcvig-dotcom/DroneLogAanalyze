import { t, setLang, getLang, onLangChange, applyStatic, LANGS } from './i18n.js';
import { reviveLogData } from './parsers/log-data.js';
import { version } from '../package.json';

const $ = (sel) => document.querySelector(sel);
const drop = $('#drop');
const fileInput = $('#file');
const statusBox = $('#status');
const statusText = $('#status-text');
const barFill = $('#bar-fill');
const result = $('#result');

let current = null; // { name, log }

// ---------- language ----------
const langSel = $('#lang');
for (const [code, label] of Object.entries(LANGS)) {
  const o = document.createElement('option');
  o.value = code;
  o.textContent = label;
  langSel.appendChild(o);
}
langSel.value = getLang();
langSel.addEventListener('change', () => setLang(langSel.value));
onLangChange(() => {
  if (lastStatus) setStatus(...lastStatus);
  if (current) render(current);
});
document.documentElement.lang = getLang();
applyStatic();
$('#version').textContent = `v${version}`;

// ---------- file input ----------
fileInput.addEventListener('change', () => fileInput.files[0] && handleFile(fileInput.files[0]));
['dragenter', 'dragover'].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => {
  const f = e.dataTransfer?.files?.[0];
  if (f) handleFile(f);
});

let lastStatus = null;
function setStatus(key, vars = {}, fraction = null, isError = false) {
  lastStatus = [key, vars, fraction, isError];
  const text = t(key, vars);
  statusBox.hidden = false;
  statusBox.classList.toggle('error', isError);
  statusText.textContent = text;
  barFill.style.width = fraction == null ? '0%' : `${Math.round(fraction * 100)}%`;
}

async function handleFile(file) {
  result.innerHTML = '';
  current = null;
  setStatus('status.reading', {}, 0);
  const buffer = await file.arrayBuffer();
  const started = performance.now();
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'progress') {
      setStatus('status.parsing', { pct: Math.round(msg.value * 100) }, msg.value);
    } else if (msg.type === 'done') {
      worker.terminate();
      const log = reviveLogData(msg.log);
      if (!log.stats.records) {
        setStatus('error.empty', {}, null, true);
        return;
      }
      setStatus('status.done', { sec: ((performance.now() - started) / 1000).toFixed(1) }, 1);
      current = { name: file.name, log };
      render(current);
    } else if (msg.type === 'error') {
      worker.terminate();
      if (msg.message === 'UNSUPPORTED_FORMAT') setStatus('error.unsupported', {}, null, true);
      else setStatus('error.generic', { msg: msg.message }, null, true);
    }
  };
  worker.postMessage({ name: file.name, buffer }, [buffer]);
}

// ---------- rendering ----------
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function fmtTime(sec) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = (s % 60).toFixed(1).padStart(4, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

function render({ name, log }) {
  const s = log.summary();
  const locale = getLang() === 'en' ? 'en-US' : 'zh-TW';
  const rows = [
    ['summary.file', name],
    ['summary.format', s.format === 'bin' ? 'DataFlash (.bin)' : 'MAVLink telemetry (.tlog)'],
    ['summary.vehicle', t(`vehicle.${s.vehicle}`)],
    ['summary.firmware', s.firmware || '—'],
    ['summary.duration', fmtTime(s.duration)],
    ['summary.start', s.startTime ? new Date(s.startTime).toLocaleString(locale) : '—'],
    ['summary.records', s.stats.records.toLocaleString(locale)],
    ['summary.params', s.paramCount.toLocaleString(locale)],
  ];
  if (s.stats.skippedBytes) rows.push(['summary.skipped', s.stats.skippedBytes.toLocaleString(locale)]);
  if (s.stats.badCrc) rows.push(['summary.badcrc', s.stats.badCrc.toLocaleString(locale)]);

  const modes = s.modes.length
    ? `<table><thead><tr><th>${t('col.time')}</th><th>${t('col.mode')}</th></tr></thead><tbody>${s.modes
        .map((m) => `<tr><td class="num">${fmtTime(m.t)}</td><td>${esc(m.name)}</td></tr>`)
        .join('')}</tbody></table>`
    : `<p class="muted">${t('none')}</p>`;

  const texts = s.texts.length
    ? `<div class="scroll"><table><thead><tr><th>${t('col.time')}</th><th>${t('col.message')}</th></tr></thead><tbody>${s.texts
        .map((m) => `<tr><td class="num">${fmtTime(m.t)}</td><td>${esc(m.text)}</td></tr>`)
        .join('')}</tbody></table></div>`
    : `<p class="muted">${t('none')}</p>`;

  const types = `<div class="scroll"><table><thead><tr><th>${t('types.name')}</th><th>${t('types.count')}</th><th>${t('types.fields')}</th></tr></thead><tbody>${s.types
    .map((ty) => `<tr><td><code>${esc(ty.name)}</code></td><td class="num">${ty.count.toLocaleString(locale)}</td><td class="fields">${esc(ty.cols.filter((c) => c !== 't' && !c.startsWith('_')).join(', '))}</td></tr>`)
    .join('')}</tbody></table></div>`;

  result.innerHTML = `
    <section class="card">
      <h2>${t('summary.title')}</h2>
      <dl class="kv">${rows.map(([k, v]) => `<dt>${t(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    </section>
    <div class="grid2">
      <section class="card"><h2>${t('modes.title')}</h2>${modes}</section>
      <section class="card"><h2>${t('texts.title')}</h2>${texts}</section>
    </div>
    <details class="card">
      <summary><h2>${t('types.title')} (${s.types.length})</h2></summary>
      ${types}
    </details>`;
}
