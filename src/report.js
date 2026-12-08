// Printable diagnosis report. Built as HTML and printed with the browser's
// "Save as PDF", so Chinese text stays sharp and searchable without bundling fonts.

import { t, getLang } from './i18n.js';
import { CATEGORY, VERDICT, CONFIDENCE, SEVERITY, findingText, label } from './diagnosis/text.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Small SVG of the GPS track (no map tiles, prints anywhere). */
export function trackSvg(track, events, w = 520, h = 320) {
  if (track.length < 2) return '';
  const lat0 = track[0][1];
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = track.map((p) => p[2] * k);
  const ys = track.map((p) => p[1]);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1e-6;
  const pad = 16;
  const s = Math.min((w - 2 * pad) / ((maxX - minX) || span), (h - 2 * pad) / ((maxY - minY) || span));
  const px = (i) => pad + (xs[i] - minX) * s;
  const py = (i) => h - pad - (ys[i] - minY) * s;
  const step = Math.max(1, Math.floor(track.length / 1500));
  let d = '';
  for (let i = 0; i < track.length; i += step) d += `${d ? 'L' : 'M'}${px(i).toFixed(1)},${py(i).toFixed(1)}`;
  const at = (time) => {
    let best = 0;
    for (let i = 0; i < track.length; i++) if (track[i][0] <= time) best = i; else break;
    return best;
  };
  const errs = events.filter((e) => e.kind === 'error' && e.t >= track[0][0]).slice(0, 30)
    .map((e) => { const i = at(e.t); return `<circle cx="${px(i)}" cy="${py(i)}" r="4" fill="#fff" stroke="#d1242f" stroke-width="2"/>`; }).join('');
  const n = track.length - 1;
  // scale bar
  const meters = (span * 111320);
  const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((m) => m > meters / 5) || 10000;
  const barPx = (nice / 111320) * s;
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="track-svg" xmlns="http://www.w3.org/2000/svg">
    <rect width="${w}" height="${h}" fill="#f6f7f9" stroke="#ccc"/>
    <path d="${d}" fill="none" stroke="#e08a00" stroke-width="2"/>
    ${errs}
    <circle cx="${px(0)}" cy="${py(0)}" r="6" fill="#1a7f37" stroke="#fff" stroke-width="2"/>
    <circle cx="${px(n)}" cy="${py(n)}" r="6" fill="#d1242f" stroke="#fff" stroke-width="2"/>
    <line x1="${w - pad - barPx}" y1="${h - 10}" x2="${w - pad}" y2="${h - 10}" stroke="#333" stroke-width="2"/>
    <text x="${w - pad}" y="${h - 14}" text-anchor="end" font-size="10" fill="#333">${nice >= 1000 ? `${nice / 1000} km` : `${nice} m`}</text>
    <text x="${w / 2}" y="12" text-anchor="middle" font-size="10" fill="#666">N ↑</text>
  </svg>`;
}

/** Chart canvases as images, so they print at a predictable size. */
function chartImages(chartsEl) {
  return [...chartsEl.querySelectorAll('.chart')].map((c) => {
    const title = c.querySelector('h3')?.textContent || '';
    const canvas = c.querySelector('canvas');
    const legend = [...c.querySelectorAll('.u-legend .u-series')].slice(1).map((s) => {
      const color = s.querySelector('.u-marker')?.style.borderColor || '#000';
      return `<span class="lg"><i style="background:${color}"></i>${esc(s.querySelector('.u-label')?.textContent)}</span>`;
    }).join('');
    if (!canvas) return '';
    // Paint on the page background so dark-mode charts (light axis text) stay readable when printed.
    const bg = getComputedStyle(document.body).backgroundColor || '#fff';
    const off = document.createElement('canvas');
    off.width = canvas.width;
    off.height = canvas.height;
    const ctx = off.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, off.width, off.height);
    ctx.drawImage(canvas, 0, 0);
    return `<figure class="r-chart"><figcaption>${esc(title)}</figcaption><img src="${off.toDataURL('image/png')}" alt=""/><div class="r-legend">${legend}</div></figure>`;
  }).join('');
}

/**
 * @param {{name:string, log:any, flight:any, diagnosis:any}} current
 * @param {{fmtTime:(s:number)=>string, metricTiles:(m:any)=>string, summaryRows:[string,string][], chartsEl:HTMLElement}} ui
 */
export function buildReport(current, ui) {
  const { name, flight, diagnosis: d } = current;
  const lang = getLang();
  const L = (table, key) => label(table, key, lang);
  const locale = lang === 'en' ? 'en-US' : 'zh-TW';
  const colon = lang === 'en' ? ': ' : '：';

  let rc = '';
  if (d.rootCause) {
    const main = [...d.rootCause.findings].sort((a, b) => (a.sev === 'critical' ? 0 : 1) - (b.sev === 'critical' ? 0 : 1) || a.t - b.t)[0];
    const x = main ? findingText(main, lang) : null;
    rc = `<div class="r-rc">
      <div><span class="r-k">${t(d.rootCause.concern ? 'diag.concern' : 'diag.rootCause')}</span>
        <strong class="r-rc-cat">${esc(L(CATEGORY, d.rootCause.cat))}</strong>
        <span class="r-k">${t('diag.confidence')}${colon}${esc(L(CONFIDENCE, d.rootCause.confidence))}</span>
        ${d.anchor ? `<span class="r-k">${t('diag.crashAt')}${colon}${ui.fmtTime(d.anchor.t)}</span>` : ''}</div>
      ${x ? `<p><strong>${esc(x.title)}</strong> (${ui.fmtTime(main.t)})${colon}${esc(x.detail)}</p>` : ''}
    </div>`;
    const others = d.ranked.filter((c) => c.cat !== d.rootCause.cat).slice(0, 3);
    if (others.length) rc += `<p>${t('diag.others')}${colon}${others.map((c) => esc(L(CATEGORY, c.cat))).join(lang === 'en' ? ', ' : '、')}</p>`;
  }

  const findings = d.findings.length
    ? `<table class="r-table"><thead><tr><th>${t('col.time')}</th><th>${t('report.severity')}</th><th>${t('report.finding')}</th><th>${t('diag.fixes')}</th></tr></thead><tbody>${d.findings.map((f) => {
        const x = findingText(f, lang);
        return `<tr class="sev-${f.sev}"><td class="nowrap">${ui.fmtTime(f.t)}</td><td class="nowrap">${esc(L(SEVERITY, f.sev))}</td>
          <td><strong>${esc(x.title)}</strong><br/>${esc(x.detail)}</td>
          <td><ul>${x.fixes.map((y) => `<li>${esc(y)}</li>`).join('')}</ul></td></tr>`;
      }).join('')}</tbody></table>`
    : `<p>${t('diag.none')}</p>`;

  const notable = flight.events.filter((e) => e.kind === 'error' || e.kind === 'arm');
  const events = notable.length
    ? `<table class="r-table compact"><thead><tr><th>${t('col.time')}</th><th>${t('col.event')}</th></tr></thead><tbody>${notable.slice(0, 60).map((e) => `<tr><td class="nowrap">${ui.fmtTime(e.t)}</td><td>${esc(e.label)}</td></tr>`).join('')}</tbody></table>`
    : '';

  const modes = current.log.modes.map((m) => `${ui.fmtTime(m.t)} ${esc(m.name)}`).join(' → ');

  return `
    <header class="r-head">
      <img class="r-logo" src="./logo.png" alt="" />
      <div>
      <div class="r-org">${t('app.title')}</div>
      <h1>${t('report.title')}</h1>
      <div class="r-meta">${esc(name)} · ${t('report.generated')}${colon}${new Date().toLocaleString(locale)}</div>
      </div>
    </header>
    <section>
      <h2>${t('diag.title')}</h2>
      <div class="r-verdict verdict-${d.verdict}">${esc(L(VERDICT, d.verdict))}</div>
      ${rc}
    </section>
    <section class="r-two">
      <div>
        <h2>${t('summary.title')}</h2>
        <table class="r-kv">${ui.summaryRows.map(([k, v]) => `<tr><th>${t(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
        ${modes ? `<p class="r-modes"><strong>${t('modes.title')}</strong>${colon}${modes}</p>` : ''}
      </div>
      <div>
        <h2>${t('map.title')}</h2>
        ${trackSvg(flight.track, flight.events) || `<p>${t('none')}</p>`}
      </div>
    </section>
    <section>
      <h2>${t('metrics.title')}</h2>
      <div class="tiles">${ui.metricTiles(flight.metrics)}</div>
    </section>
    ${ui.path3dImg ? `<section><h2>${t('p3d.title')}</h2><img class="r-3d" src="${ui.path3dImg}" alt="" /></section>` : ''}
    <section class="r-break">
      <h2>${t('diag.findings')}</h2>
      ${findings}
    </section>
    <section class="r-break">
      <h2>${t('charts.title')}</h2>
      ${chartImages(ui.chartsEl)}
    </section>
    ${ui.spectrumEl?.querySelector('.chart') ? `<section class="r-break"><h2>${t('fft.title')}</h2>${chartImages(ui.spectrumEl)}</section>` : ''}
    ${events ? `<section><h2>${t('events.title')}</h2>${events}</section>` : ''}
    <footer class="r-foot">${t('diag.disclaimer')}<br/>© 2026 ${t('app.title')} · ${t('footer.designer')} · ${t('footer.version')} v${ui.version} · https://alexcvig-dotcom.github.io/DroneLogAanalyze/</footer>`;
}

/** Fill the hidden report container and open the print dialog. */
export function printReport(current, ui) {
  let el = document.getElementById('report');
  if (!el) {
    el = document.createElement('div');
    el.id = 'report';
    document.body.appendChild(el);
  }
  el.innerHTML = buildReport(current, ui);
  const oldTitle = document.title;
  // Browsers use the document title as the default PDF file name.
  document.title = `${t('report.fileprefix')}_${current.name.replace(/\.[^.]+$/, '')}`;
  const restore = () => { document.title = oldTitle; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  // Let images decode before printing.
  setTimeout(() => window.print(), 300);
}
