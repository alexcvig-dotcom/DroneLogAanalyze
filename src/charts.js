// Time-axis charts built on uPlot. Each chart resamples its raw series to the
// visible range, so zooming into a 40-minute log still shows full detail.
// All charts share the x range (zoom one, the others follow) and the cursor.

import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { t } from './i18n.js';
import { resample, grid, fmtClock } from './resample.js';

export { resample, fmtClock };

const POINTS = 2000; // samples per series per redraw

const COLORS = ['#1f6feb', '#d1242f', '#1a7f37', '#bf8700', '#8250df', '#e16f24', '#0598bc', '#bf3989'];

/** Vertical markers for mode changes and errors, drawn on every chart. */
function markersPlugin(getMarkers) {
  return {
    hooks: {
      draw: (u) => {
        const { ctx } = u;
        const { top, height, left, width } = u.bbox;
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, width, height);
        ctx.clip();
        const dpr = uPlot.pxRatio;
        ctx.font = `${10 * dpr}px system-ui, sans-serif`;
        ctx.textBaseline = 'top';
        for (const m of getMarkers()) {
          const x = Math.round(u.valToPos(m.t, 'x', true));
          if (x < left || x > left + width) continue;
          ctx.strokeStyle = m.color;
          ctx.fillStyle = m.color;
          ctx.lineWidth = dpr;
          ctx.setLineDash(m.dash ? [4 * dpr, 3 * dpr] : []);
          ctx.beginPath();
          ctx.moveTo(x, top);
          ctx.lineTo(x, top + height);
          ctx.stroke();
          if (m.label) ctx.fillText(m.label, x + 3 * dpr, top + 2 * dpr);
        }
        ctx.restore();
      },
    },
  };
}

/** Horizontal reference lines (e.g. vibration limits). */
function thresholdPlugin(lines) {
  return {
    hooks: {
      draw: (u) => {
        const { ctx } = u;
        const { left, width } = u.bbox;
        const dpr = uPlot.pxRatio;
        ctx.save();
        for (const l of lines) {
          const y = Math.round(u.valToPos(l.value, l.scale || 'y', true));
          ctx.strokeStyle = l.color;
          ctx.setLineDash([6 * dpr, 4 * dpr]);
          ctx.lineWidth = dpr;
          ctx.beginPath();
          ctx.moveTo(left, y);
          ctx.lineTo(left + width, y);
          ctx.stroke();
        }
        ctx.restore();
      },
    },
  };
}

/**
 * Chart definitions. Each line: { key, label, scale?, agg?, color? }
 * Charts whose series are all missing are skipped.
 */
export function chartDefs() {
  return [
    {
      id: 'alt', title: t('chart.alt'),
      axes: [{ label: 'm' }, { label: 'm/s', scale: 'y2', side: 1 }],
      lines: [
        { key: 'alt', label: t('s.alt') },
        { key: 'altTarget', label: t('s.altTarget'), dash: true },
        { key: 'climb', label: t('s.climb'), scale: 'y2' },
      ],
    },
    {
      id: 'att', title: t('chart.att'),
      axes: [{ label: '°' }],
      lines: [
        { key: 'roll', label: t('s.roll') },
        { key: 'desRoll', label: t('s.desRoll'), dash: true },
        { key: 'pitch', label: t('s.pitch') },
        { key: 'desPitch', label: t('s.desPitch'), dash: true },
      ],
    },
    {
      id: 'power', title: t('chart.power'),
      axes: [{ label: 'V' }, { label: 'A', scale: 'y2', side: 1 }],
      lines: [
        { key: 'volt', label: t('s.volt') },
        { key: 'curr', label: t('s.curr'), scale: 'y2' },
      ],
    },
    {
      id: 'vibe', title: t('chart.vibe'),
      axes: [{ label: 'm/s²' }, { label: t('s.clip'), scale: 'y2', side: 1 }],
      thresholds: [{ value: 30, color: '#bf8700' }, { value: 60, color: '#d1242f' }],
      lines: [
        { key: 'vibeX', label: 'X', agg: 'max' },
        { key: 'vibeY', label: 'Y', agg: 'max' },
        { key: 'vibeZ', label: 'Z', agg: 'max' },
        { key: 'clip', label: t('s.clip'), scale: 'y2', agg: 'max' },
      ],
    },
    {
      id: 'gps', title: t('chart.gps'),
      axes: [{ label: t('s.sats') }, { label: 'HDop', scale: 'y2', side: 1 }],
      lines: [
        { key: 'sats', label: t('s.sats') },
        { key: 'hdop', label: 'HDop', scale: 'y2' },
      ],
    },
    {
      id: 'motors', title: t('chart.motors'),
      axes: [{ label: 'PWM' }],
      lines: [1, 2, 3, 4, 5, 6, 7, 8].map((c) => ({ key: `out${c}`, label: `${t('s.out')} ${c}` })),
    },
  ];
}

/**
 * Render all charts into `container`.
 * @param {HTMLElement} container
 * @param {Record<string, {t:number[], v:number[]}>} S series
 * @param {{t:number, label?:string, color:string, dash?:boolean}[]} markers
 * @param {number} duration
 * @param {{onCursor?: (t:number|null)=>void}} [opts]
 */
export function renderCharts(container, S, markers, duration, opts = {}) {
  container.innerHTML = '';
  const plots = [];
  let syncing = false;
  const sync = uPlot.sync('flight');
  const xmax = Math.max(duration, 1);

  const width = () => Math.max(300, container.clientWidth - 2);

  for (const def of chartDefs()) {
    const lines = def.lines.filter((l) => S[l.key]);
    if (!lines.length) continue;

    const wrap = document.createElement('div');
    wrap.className = 'chart';
    const h = document.createElement('h3');
    h.textContent = def.title;
    wrap.appendChild(h);
    container.appendChild(wrap);

    const build = (t0, t1) => {
      const data = [grid(t0, t1, POINTS)];
      for (const l of lines) data.push(resample(S[l.key], t0, t1, POINTS, l.agg));
      return data;
    };

    const scales = { x: { time: false, auto: false, range: (u, min, max) => [min, max] } };
    const axes = [{ values: (u, vals) => vals.map(fmtClock), stroke: 'currentColor', grid: { stroke: 'rgba(128,128,128,.15)' } }];
    def.axes.forEach((a, i) => {
      const scale = a.scale || 'y';
      scales[scale] = { auto: true };
      axes.push({
        scale, label: a.label, side: a.side ?? 3, stroke: 'currentColor',
        grid: { show: i === 0, stroke: 'rgba(128,128,128,.15)' }, size: 50,
      });
    });

    const series = [{ label: t('col.time'), value: (u, v) => (v == null ? '—' : fmtClock(v)) }];
    lines.forEach((l, i) => {
      series.push({
        label: l.label, scale: l.scale || 'y', stroke: COLORS[i % COLORS.length], width: 1.25,
        dash: l.dash ? [5, 4] : undefined, spanGaps: true, points: { show: false },
        value: (u, v) => (v == null ? '—' : v.toFixed(2)),
      });
    });

    const plugins = [markersPlugin(() => markers)];
    if (def.thresholds) plugins.push(thresholdPlugin(def.thresholds));

    const u = new uPlot({
      width: width(), height: 220, scales, axes, series, plugins,
      legend: { live: true },
      cursor: { sync: { key: sync.key, setSeries: false }, drag: { x: true, y: false }, bind: { dblclick: () => () => null } },
      hooks: {
        setScale: [(self, key) => {
          if (key !== 'x' || syncing) return;
          const { min, max } = self.scales.x;
          syncing = true;
          for (const p of plots) {
            if (p !== self) p.setScale('x', { min, max });
            p.setData(p._build(min, max), false);
          }
          syncing = false;
        }],
        setCursor: [(self) => {
          if (!opts.onCursor) return;
          const idx = self.cursor.idx;
          opts.onCursor(idx == null ? null : self.data[0][idx]);
        }],
      },
    }, build(0, xmax), wrap);
    u._build = build;
    u.over.addEventListener('dblclick', () => u.setScale('x', { min: 0, max: xmax }));
    u.setScale('x', { min: 0, max: xmax });
    plots.push(u);
  }

  const onResize = () => plots.forEach((p) => p.setSize({ width: width(), height: 220 }));
  window.addEventListener('resize', onResize);
  return {
    plots,
    zoomTo(t0, t1) { plots[0]?.setScale('x', { min: Math.max(0, t0), max: Math.min(xmax, t1) }); },
    destroy() { window.removeEventListener('resize', onResize); plots.forEach((p) => p.destroy()); },
  };
}
