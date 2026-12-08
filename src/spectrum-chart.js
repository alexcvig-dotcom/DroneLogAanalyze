// Frequency-domain charts for the vibration spectrum (uPlot, log amplitude axis).

import uPlot from 'uplot';
import { t } from './i18n.js';
import { notchCentre } from './diagnosis/spectrum-rules.js';

// X/Y/Z colours, checked for colour-blind separation in light and dark mode.
const AXIS_COLORS = { x: '#1f6feb', y: '#e16f24', z: '#8250df' };
const FLOOR = 1e-4; // log axis can't show zero

/** Shaded notch stop bands (centre at hover ± BW/2, for each harmonic) and labelled peaks. */
function overlayPlugin(bands, peaks) {
  return {
    hooks: {
      drawClear: (u) => {
        const { ctx } = u;
        const { top, height, left, width } = u.bbox;
        ctx.save();
        ctx.fillStyle = 'rgba(128,128,128,.16)';
        for (const [a, b] of bands) {
          const x0 = Math.max(left, u.valToPos(a, 'x', true));
          const x1 = Math.min(left + width, u.valToPos(b, 'x', true));
          if (x1 > x0) ctx.fillRect(x0, top, x1 - x0, height);
        }
        ctx.restore();
      },
      draw: (u) => {
        const { ctx } = u;
        const { top, left, width } = u.bbox;
        const dpr = uPlot.pxRatio;
        ctx.save();
        ctx.font = `${11 * dpr}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = getComputedStyle(u.root).color || '#333';
        const placed = [];
        for (const p of peaks) {
          const x = u.valToPos(p.freq, 'x', true);
          if (x < left || x > left + width) continue;
          // One label per spot: skip peaks that would overlap an earlier (stronger) label.
          if (placed.some((px) => Math.abs(px - x) < 48 * dpr)) continue;
          placed.push(x);
          const y = Math.max(top + 12 * dpr, u.valToPos(Math.max(p.amp, FLOOR), 'y', true) - 8 * dpr);
          ctx.fillText(`${p.freq.toFixed(0)} Hz`, x, y);
        }
        ctx.restore();
      },
    },
  };
}

function notchBands(spec, hover, fmax) {
  const out = [];
  for (const n of spec.notches || []) {
    const c = notchCentre(n, hover);
    if (c == null) continue;
    const hm = n.harmonics > 0 ? n.harmonics : 1;
    const half = (n.bw || c / 2) / 2;
    for (let h = 1; h <= 16 && c * h - half * h < fmax; h++) if (hm & (1 << (h - 1))) out.push([(c - half) * h, (c + half) * h]);
  }
  return out;
}

/**
 * Render the spectrum charts.
 * @param {HTMLElement} container
 * @param {ReturnType<import('./spectrum.js').analyzeSpectrum>} spec
 * @param {Map<string, number>} params
 */
export function renderSpectrum(container, spec, params) {
  container.innerHTML = '';
  const plots = [];
  const hover = params.get('MOT_THST_HOVER') ?? params.get('Q_M_THST_HOVER');
  const width = () => Math.max(300, container.clientWidth - 2);

  for (const s of spec.sensors) {
    const wrap = document.createElement('div');
    wrap.className = 'chart';
    const h = document.createElement('h3');
    h.textContent = t(s.kind === 'gyro' ? 'fft.gyro' : 'fft.accel', { unit: s.unit });
    wrap.appendChild(h);
    container.appendChild(wrap);

    const fmax = s.fs / 2;
    const data = [s.freq, ...['x', 'y', 'z'].map((a) => s.axes[a].map((v) => Math.max(v, FLOOR)))];
    const top = s.peaks.slice(0, 3);
    const bands = s.kind === 'gyro' ? notchBands(spec, hover, fmax) : [];

    const u = new uPlot({
      width: width(), height: 240,
      scales: { x: { time: false, range: [0, fmax] }, y: { distr: 3 } },
      axes: [
        { label: 'Hz', stroke: 'currentColor', grid: { stroke: 'rgba(128,128,128,.15)' } },
        {
          label: s.unit, stroke: 'currentColor', grid: { stroke: 'rgba(128,128,128,.15)' }, size: 64,
          // Decades only: the 2–9 minor ticks make a log axis look like a solid block.
          splits: (_, __, min, max) => {
            const out = [];
            for (let e = Math.ceil(Math.log10(min) - 1e-9); e <= Math.floor(Math.log10(max) + 1e-9); e++) out.push(10 ** e);
            return out;
          },
          filter: (_, splits) => splits,
          values: (_, splits) => splits.map((v) => (v == null ? '' : v >= 0.01 ? String(+v.toPrecision(1)) : `1e${Math.round(Math.log10(v))}`)),
        },
      ],
      series: [
        { label: t('fft.freq'), value: (_, v) => (v == null ? '—' : `${v.toFixed(1)} Hz`) },
        ...['x', 'y', 'z'].map((a) => ({
          label: a.toUpperCase(), stroke: AXIS_COLORS[a], width: 1.5, points: { show: false },
          value: (_, v) => (v == null ? '—' : v.toFixed(3)),
        })),
      ],
      plugins: [overlayPlugin(bands, top)],
      cursor: { drag: { x: true, y: false } },
      legend: { live: true },
    }, data, wrap);
    u.over.addEventListener('dblclick', () => u.setScale('x', { min: 0, max: fmax }));
    plots.push(u);
  }

  const onResize = () => plots.forEach((p) => p.setSize({ width: width(), height: 240 }));
  window.addEventListener('resize', onResize);
  return { plots, destroy() { window.removeEventListener('resize', onResize); plots.forEach((p) => p.destroy()); } };
}
