import { t, setLang, getLang, onLangChange, applyStatic, LANGS } from './i18n.js';
import { reviveLogData } from './parsers/log-data.js';
import { version } from '../package.json';
import { analyzeFlight } from './flight.js';
import { renderCharts } from './charts.js';
import { renderMap } from './map.js';
import { diagnose } from './diagnosis/index.js';
import { renderDiagnosis } from './diagnosis/render.js';
import { printReport } from './report.js';
import { renderSpectrum } from './spectrum-chart.js';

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
  showVersion();
  if (lastStatus) setStatus(...lastStatus);
  if (current) render(current);
});
document.documentElement.lang = getLang();
applyStatic();
const showVersion = () => { $('#version').textContent = `${t('footer.version')} v${version}`; };
showVersion();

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

// ---------- built-in demo logs (simulated, see scripts/make-demo-logs.mjs) ----------
const DEMOS = ['normal', 'vibration', 'motor-failure', 'power-loss', 'gps-loss', 'compass'];
function renderDemoButtons() {
  const box = $('#demo-buttons');
  box.innerHTML = '';
  for (const id of DEMOS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'demo-btn';
    b.textContent = t(`demo.${id}`);
    b.addEventListener('click', () => loadDemo(id));
    box.appendChild(b);
  }
}
async function loadDemo(id) {
  setStatus('status.reading', {}, 0);
  try {
    const res = await fetch(`./demo/demo-${id}.bin`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    handleFile(new File([blob], `demo-${id}.bin`));
  } catch (err) {
    setStatus('error.generic', { msg: err.message }, null, true);
  }
}
renderDemoButtons();
onLangChange(renderDemoButtons);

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
      const flight = analyzeFlight(log);
      current = { name: file.name, log, flight, diagnosis: diagnose(log, flight) };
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

let view = null; // live charts/map, destroyed on re-render

function fmtNum(v, digits, unit) {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)}${unit ? ` ${unit}` : ''}`;
}

function metricTiles(m) {
  const tiles = [
    ['m.flightTime', m.flightTime != null ? fmtTime(m.flightTime) : '—'],
    ['m.maxAlt', fmtNum(m.maxAlt, 1, 'm')],
    ['m.maxDist', fmtNum(m.maxDist, 0, 'm')],
    ['m.pathLen', m.pathLen != null ? (m.pathLen >= 1000 ? fmtNum(m.pathLen / 1000, 2, 'km') : fmtNum(m.pathLen, 0, 'm')) : '—'],
    ['m.maxSpeed', fmtNum(m.maxSpeed, 1, 'm/s')],
    ['m.maxClimb', m.maxClimb != null ? `${m.maxClimb.toFixed(1)} / ${m.maxSink.toFixed(1)} m/s` : '—'],
    ['m.volt', m.startVolt != null ? `${m.startVolt.toFixed(2)} → ${fmtNum(m.minVolt, 2, 'V')}` : '—'],
    ['m.maxCurr', fmtNum(m.maxCurr, 1, 'A')],
    ['m.mah', fmtNum(m.mah, 0, 'mAh')],
    ['m.minSats', fmtNum(m.minSats, 0)],
    ['m.maxVibe', fmtNum(m.maxVibe, 1, 'm/s²')],
    ['m.errors', String(m.errorCount)],
  ];
  return tiles.map(([k, v]) => `<div class="tile"><div class="tile-v">${esc(v)}</div><div class="tile-k">${t(k)}</div></div>`).join('');
}

function chartMarkers(log, events) {
  const out = log.modes.map((m) => ({ t: m.t, label: m.name, color: '#1f6feb', dash: true }));
  for (const e of events) {
    if (e.kind === 'error') out.push({ t: e.t, color: '#d1242f' });
    else if (e.kind === 'arm') out.push({ t: e.t, color: '#1a7f37', label: e.label });
  }
  return out;
}

function summaryRows(name, log) {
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

  return rows;
}

/** Explanation of where the spectrum came from, plus the main peaks. */
function spectrumInfo(spec, log) {
  if (!spec || !spec.source) {
    const key = log.format === 'bin' ? 'fft.none' : 'fft.tlog';
    return `<p class="muted">${t(key)}</p>`;
  }
  const s0 = spec.sensors[0];
  let html = `<p class="muted small">${t(spec.source === 'batch' ? 'fft.src.batch' : 'fft.src.imu', {
    fs: s0.fs.toFixed(0), n: s0.segments, filt: t(spec.postFilter ? 'fft.post' : 'fft.pre'),
  })}</p>`;
  if (spec.source === 'imu') html += `<p class="fft-tip">${t('fft.enableBatch', { nyq: (s0.fs / 2).toFixed(0) })}</p>`;
  const notches = spec.notches.filter((n) => n.enabled);
  html += `<p class="muted small">${notches.length
    ? t('fft.notchOn', { list: notches.map((n) => `${n.prefix}FREQ=${n.freq} BW=${n.bw} MODE=${n.mode}`).join('; ') })
    : t('fft.notchOff')}</p>`;
  const rows = spec.sensors.flatMap((s) => s.peaks.slice(0, 3).map((p) => `<tr><td>${t(s.kind === 'gyro' ? 'fft.k.gyro' : 'fft.k.accel')}</td><td>${p.axis.toUpperCase()}</td><td class="num">${p.freq.toFixed(1)}</td><td class="num">${p.amp.toFixed(3)} ${esc(s.unit)}</td><td class="num">${p.snr.toFixed(0)}</td></tr>`));
  html += rows.length
    ? `<div class="scroll"><table><thead><tr><th>${t('fft.col.sensor')}</th><th>${t('fft.col.axis')}</th><th>${t('fft.col.freq')}</th><th>${t('fft.col.amp')}</th><th>${t('fft.col.snr')}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : `<p class="muted small">${t('fft.noPeaks')}</p>`;
  return html;
}

function render({ name, log, flight, diagnosis }) {
  if (view) { view.charts?.destroy(); view.map?.destroy(); view.spectrum?.destroy(); view.p3d?.destroy(); view.dead = true; view = null; }
  const s = log.summary();
  const { metrics, events, track, series } = flight;
  const locale = getLang() === 'en' ? 'en-US' : 'zh-TW';
  const rows = summaryRows(name, log);

  const table = (head, body) => `<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  const timeCell = (sec) => `<td class="num"><a href="#" class="jump" data-t="${sec}">${fmtTime(sec)}</a></td>`;

  const modes = s.modes.length
    ? table([t('col.time'), t('col.mode')], s.modes.map((m) => `<tr>${timeCell(m.t)}<td>${esc(m.name)}</td></tr>`).join(''))
    : `<p class="muted">${t('none')}</p>`;
  const notable = events.filter((e) => e.kind !== 'event' || /LOST|EMERGENCY|RESET|CRASH/.test(e.id));
  const evTable = notable.length
    ? table([t('col.time'), t('col.event')], notable.map((e) => `<tr class="ev-${e.kind}">${timeCell(e.t)}<td>${esc(e.label)}</td></tr>`).join(''))
    : `<p class="muted">${t('none')}</p>`;
  const texts = s.texts.length
    ? table([t('col.time'), t('col.message')], s.texts.map((m) => `<tr>${timeCell(m.t)}<td>${esc(m.text)}</td></tr>`).join(''))
    : `<p class="muted">${t('none')}</p>`;
  const types = table([t('types.name'), t('types.count'), t('types.fields')], s.types
    .map((ty) => `<tr><td><code>${esc(ty.name)}</code></td><td class="num">${ty.count.toLocaleString(locale)}</td><td class="fields">${esc(ty.cols.filter((c) => c !== 't' && !c.startsWith('_')).join(', '))}</td></tr>`)
    .join(''));

  const hasMap = track.length > 1;
  result.innerHTML = `
    <div class="toolbar">
      <button id="pdf" class="btn">${t('report.button')}</button>
      <span class="muted small">${t('report.hint')}</span>
    </div>
    ${renderDiagnosis(diagnosis, fmtTime)}
    <div class="grid2">
      <section class="card">
        <h2>${t('summary.title')}</h2>
        <dl class="kv">${rows.map(([k, v]) => `<dt>${t(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      </section>
      <section class="card">
        <h2>${t('metrics.title')}</h2>
        <div class="tiles">${metricTiles(metrics)}</div>
      </section>
    </div>
    ${hasMap ? `<section class="card"><h2>${t('map.title')}</h2><div id="map" class="map"></div><p class="muted small">${t('map.note')}</p></section>
    <section class="card"><h2>${t('p3d.title')}</h2><div id="path3d" class="path3d"><p class="muted">${t('p3d.loading')}</p></div></section>` : ''}
    <section class="card">
      <h2>${t('charts.title')}</h2>
      <p class="muted small">${t('charts.hint')}</p>
      <div id="charts"></div>
    </section>
    <section class="card">
      <h2>${t('fft.title')}</h2>
      ${spectrumInfo(diagnosis.spectrum, log)}
      <div id="spectrum"></div>
      ${diagnosis.spectrum?.source ? `<p class="muted small">${t('fft.hint')}</p>` : ''}
    </section>
    <div class="grid3">
      <section class="card"><h2>${t('events.title')}</h2>${evTable}</section>
      <section class="card"><h2>${t('modes.title')}</h2>${modes}</section>
      <section class="card"><h2>${t('texts.title')}</h2>${texts}</section>
    </div>
    <details class="card">
      <summary><h2>${t('types.title')} (${s.types.length})</h2></summary>
      ${types}
    </details>`;

  const v = view = {};
  if (hasMap) {
    v.map = renderMap($('#map'), track, events);
    // Three.js is loaded only when there is a GPS track to show.
    import('./path3d.js').then(({ renderPath3d }) => {
      if (v.dead) return;
      v.p3d = renderPath3d($('#path3d'), {
        track, series, modes: log.modes, events, fmtTime,
        onTime: (time) => v.map?.setTime(time),
      });
    }).catch((err) => {
      console.error(err);
      const el = $('#path3d');
      if (el && !v.dead) el.innerHTML = `<p class="muted">${t('p3d.noWebgl')}</p>`;
    });
  }
  view.charts = renderCharts($('#charts'), series, chartMarkers(log, events), log.duration, {
    onCursor: (time) => { v.map?.setTime(time); v.p3d?.setTime(time); },
  });
  if (diagnosis.spectrum?.source) view.spectrum = renderSpectrum($('#spectrum'), diagnosis.spectrum, log.params);
  $('#pdf').addEventListener('click', () => printReport(current, {
    fmtTime, metricTiles, summaryRows: summaryRows(name, log), chartsEl: $('#charts'), spectrumEl: $('#spectrum'), version, path3dImg: view?.p3d?.snapshot() ?? null,
  }));
  result.querySelectorAll('a.jump').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const sec = Number(a.dataset.t);
    view.charts.zoomTo(sec - 15, sec + 15);
    $('#charts').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
