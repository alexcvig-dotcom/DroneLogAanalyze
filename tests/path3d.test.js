import { describe, it, expect } from 'vitest';
import { buildPath3d, lerpSeries, indexAt, pointColors, modeColor, rampColor } from '../src/path3d-data.js';

// 100 m east then 100 m north at 1 m/s, climbing to 20 m.
const lat0 = 25.0;
const mPerDegLat = 6378137 * Math.PI / 180;
const mPerDegLng = mPerDegLat * Math.cos(lat0 * Math.PI / 180);
const track = [];
for (let s = 0; s <= 200; s++) {
  const e = Math.min(s, 100);
  const n = Math.max(0, s - 100);
  track.push([s, lat0 + n / mPerDegLat, 121 + e / mPerDegLng, Math.min(20, s / 5)]);
}
const S = {
  roll: { t: [0, 200], v: [0, 20] },
  pitch: { t: [0, 200], v: [-10, -10] },
  yaw: { t: [0, 100, 101, 200], v: [350, 350, 10, 10] },
};
const modes = [{ t: 0, name: 'LOITER' }, { t: 50, name: 'AUTO' }];
const events = [{ t: 150, kind: 'error', label: 'GPS' }, { t: 10, kind: 'mode', label: 'x' }];

describe('3D path data', () => {
  const P = buildPath3d(track, S, modes, events);

  it('converts the track to local metres', () => {
    expect(P.n).toBe(201);
    expect(P.x[100]).toBeCloseTo(100, 1);
    expect(P.y[100]).toBeCloseTo(0, 1);
    expect(P.y[200]).toBeCloseTo(100, 1);
    expect(P.bounds.maxZ).toBe(20);
  });

  it('interpolates state, speed, mode and attitude', () => {
    const s = P.stateAt(50.5);
    expect(s.x).toBeCloseTo(50.5, 1);
    expect(s.spd).toBeCloseTo(1, 1);
    expect(s.mode).toBe('AUTO');
    expect(s.roll).toBeCloseTo(5.05, 2);
    expect(P.stateAt(20).mode).toBe('LOITER');
  });

  it('interpolates yaw the short way round 360°', () => {
    expect(lerpSeries(S.yaw, 100.5, { angle: true }) % 360).toBeCloseTo(0, 5);
  });

  it('places error events on the path', () => {
    expect(P.errors).toHaveLength(1);
    expect(P.errors[0].y).toBeCloseTo(50, 1);
  });

  it('colours points', () => {
    expect(pointColors(P, 'alt')).toHaveLength(P.n);
    expect(pointColors(P, 'mode')[0]).not.toEqual(pointColors(P, 'mode')[100]);
    expect(modeColor('Loiter')).toBe(modeColor('LOITER'));
    expect(rampColor(0)).toEqual([0.12, 0.35, 0.95]);
  });

  it('handles edge cases', () => {
    expect(buildPath3d([], S)).toBeNull();
    expect(buildPath3d([[0, 1, 1, 0]], S)).toBeNull();
    expect(indexAt([1, 2, 3], 2.5)).toBe(1);
    expect(indexAt([1, 2, 3], 0)).toBe(0);
  });
});
