import { describe, it, expect } from 'vitest';
import { rank } from '../src/diagnosis/index.js';
import { periods, intersect, quantile } from '../src/diagnosis/util.js';
import { vibration, power, gps } from '../src/diagnosis/rules.js';
import { TEXT, findingText } from '../src/diagnosis/text.js';

const series = (t, v) => ({ t, v });
const ramp = (n, f) => Array.from({ length: n }, (_, i) => f(i));

function baseCtx(S, extra = {}) {
  return {
    S, events: [], track: [], metrics: { startVolt: S.volt?.v.find((x) => x > 1) ?? null },
    params: new Map(), vehicle: 'copter', duration: 100, armed: [[0, 100]], flight: [[0, 100]], air: [[0, 100]],
    log: { format: 'bin', texts: [], has: () => false, get: () => null, modes: [] },
    ...extra,
  };
}

describe('util', () => {
  it('finds periods above a threshold', () => {
    const s = series(ramp(10, (i) => i), [0, 0, 5, 5, 5, 0, 0, 5, 0, 0]);
    const p = periods(s, (v) => v > 1, null);
    expect(p.periods).toEqual([[2, 4], [7, 7]]);
    expect(p.longest).toBe(2);
    expect(p.first).toBe(2);
  });
  it('intersects windows', () => {
    expect(intersect([[0, 10], [20, 30]], [[5, 25]])).toEqual([[5, 10], [20, 25]]);
  });
  it('computes quantiles', () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
  });
});

describe('rules', () => {
  it('flags high vibration', () => {
    const t = ramp(100, (i) => i * 0.5);
    const S = { vibeX: series(t, t.map((x) => (x > 20 && x < 30 ? 70 : 10))), vibeY: series(t, t.map(() => 5)), vibeZ: series(t, t.map(() => 5)) };
    const f = vibration(baseCtx(S, { events: [] }));
    expect(f[0].id).toBe('vibe_high');
    expect(f[0].sev).toBe('critical');
    expect(f[0].t).toBeCloseTo(20.5);
  });
  it('flags a battery voltage collapse and low cells', () => {
    const t = ramp(200, (i) => i * 0.5);
    const S = { volt: series(t, t.map((x) => (x < 60 ? 16.4 - x * 0.01 : 11.0))) };
    const ids = power(baseCtx(S)).map((f) => f.id);
    expect(ids).toContain('volt_collapse');
    expect(ids).toContain('batt_low');
  });
  it('flags GPS fix loss in flight', () => {
    const t = ramp(100, (i) => i);
    const S = { gpsFix: series(t, t.map((x) => (x > 40 && x < 50 ? 1 : 3))) };
    const f = gps(baseCtx(S));
    expect(f.map((x) => x.id)).toContain('gps_fix_lost');
  });
});

describe('ranking', () => {
  it('picks the cause just before the crash, not consequences after it', () => {
    const findings = [
      { id: 'vibe_elevated', cat: 'vibration', sev: 'warning', t: 10 },
      { id: 'motor_opposed_saturation', cat: 'motors', sev: 'critical', t: 50 },
      { id: 'control_loss', cat: 'control', sev: 'critical', t: 51, symptom: true },
      { id: 'volt_collapse', cat: 'power', sev: 'critical', t: 60 },
    ];
    const r = rank(findings, { vehicle: 'copter' });
    expect(r.verdict).toBe('crash');
    expect(r.anchor.id).toBe('control_loss');
    expect(r.rootCause.cat).toBe('motors');
  });
  it('reports healthy when nothing is found', () => {
    const r = rank([], { vehicle: 'copter' });
    expect(r.verdict).toBe('healthy');
    expect(r.rootCause).toBeNull();
  });
});

describe('texts', () => {
  it('has zh and en text with fixes for every finding id', () => {
    for (const [id, v] of Object.entries(TEXT)) {
      expect(v.zh?.title, id).toBeTruthy();
      expect(v.en?.title, id).toBeTruthy();
      expect(Array.isArray(v.zh.fixes) && Array.isArray(v.en.fixes), id).toBe(true);
    }
    expect(findingText({ id: 'batt_low', vars: { cells: 4, v: '3.10' } }, 'zh').detail).toContain('4S');
  });
});

describe('report track svg', async () => {
  const { trackSvg } = await import('../src/report.js');
  it('draws start/end markers and a path', () => {
    const svg = trackSvg([[0, 25, 121, 0], [10, 25.001, 121.001, 10], [20, 25.002, 121, 5]], [{ t: 15, kind: 'error' }]);
    expect(svg).toContain('<path');
    expect((svg.match(/<circle/g) || []).length).toBe(3);
  });
  it('returns empty for no track', () => {
    expect(trackSvg([], [])).toBe('');
  });
});
