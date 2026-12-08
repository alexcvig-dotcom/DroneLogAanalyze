import { describe, it, expect } from 'vitest';
import { resample } from '../src/resample.js';
import { armedIntervals, computeMetrics, sampleAt, arrMax, arrMin } from '../src/flight.js';

describe('resample', () => {
  const s = { t: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], v: [0, 1, 2, 3, 100, 5, 6, 7, 8, 9] };
  it('averages into buckets', () => {
    expect(resample(s, 0, 10, 5)).toEqual([0.5, 2.5, 52.5, 6.5, 8.5]);
  });
  it('keeps spikes with max aggregation', () => {
    expect(resample(s, 0, 10, 5, 'max')[2]).toBe(100);
  });
  it('leaves empty buckets null', () => {
    const out = resample({ t: [0, 9], v: [1, 2] }, 0, 10, 5);
    expect(out[0]).toBe(1);
    expect(out[2]).toBeNull();
  });
  it('carries values over short gaps when zoomed in', () => {
    const out = resample({ t: [0, 0.2, 0.4], v: [1, 2, 3] }, 0, 0.5, 50);
    expect(out.every((x) => x != null)).toBe(true);
  });
});

describe('flight helpers', () => {
  it('min/max work on very large arrays', () => {
    const big = new Array(500000).fill(0).map((_, i) => i);
    expect(arrMax(big)).toBe(499999);
    expect(arrMin(big)).toBe(0);
  });

  it('samples previous value', () => {
    const s = { t: [0, 10, 20], v: [1, 2, 3] };
    expect(sampleAt(s, 15)).toBe(2);
    expect(sampleAt(s, 25)).toBe(3);
  });

  it('computes armed intervals and metrics', () => {
    const events = [
      { t: 5, kind: 'arm', id: 'EV_ARMED' },
      { t: 65, kind: 'arm', id: 'EV_DISARMED' },
      { t: 30, kind: 'error', id: 'ERR_GPS' },
    ].sort((a, b) => a.t - b.t);
    expect(armedIntervals(events, 100)).toEqual([[5, 65]]);
    const S = {
      alt: { t: [0, 30, 60], v: [0, 50, 2] },
      volt: { t: [0, 2, 30, 90], v: [0, 16.8, 15.1, 16.0] },
    };
    // ~111 m north of start
    const track = [[0, 25, 121, 0], [30, 25.001, 121, 50]];
    const m = computeMetrics(S, events, track, 100);
    expect(m.flightTime).toBe(60);
    expect(m.maxAlt).toBe(50);
    expect(m.startVolt).toBe(16.8);
    expect(m.minVolt).toBe(15.1); // 16.0 is after disarm, 0 V ignored
    expect(m.maxDist).toBeGreaterThan(110);
    expect(m.maxDist).toBeLessThan(112);
    expect(m.errorCount).toBe(1);
  });
});
