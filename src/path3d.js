// 3D flight replay (Three.js): flight path in local metres, coloured by altitude,
// speed or flight mode, with a quadcopter model that flies the log in time using
// the logged position and attitude. Everything runs locally in the browser.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { t } from './i18n.js';
import { buildPath3d, pointColors, colorRange, modeColor, rampColor } from './path3d-data.js';

const DEG = Math.PI / 180;
const SPEEDS = [1, 2, 5, 10, 20, 50, 100, 200];
const VSCALES = [1, 2, 5];

/** Round up to a "nice" grid step (1, 2, 5 × 10^n). */
function niceStep(x) {
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

function textSprite(text, color = '#24292f', size = 1) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const fs = 48;
  ctx.font = `bold ${fs}px system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + 24;
  c.width = w;
  c.height = fs + 20;
  ctx.font = `bold ${fs}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.roundRect(0, 0, c.width, c.height, 12);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 12, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set((size * c.width) / c.height, size, 1);
  s.renderOrder = 10;
  return s;
}

/** Simple X-frame quadcopter. Forward is -Z, right is +X, up is +Y. */
function makeDrone(size) {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: 0x30363d });
  const red = new THREE.MeshLambertMaterial({ color: 0xd1242f });
  const prop = new THREE.MeshLambertMaterial({ color: 0x8c959f, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.BoxGeometry(size * 0.35, size * 0.12, size * 0.45), dark);
  g.add(body);
  const armLen = size * 0.75;
  for (let k = 0; k < 4; k++) {
    const ang = 45 * DEG + k * 90 * DEG; // FR, BR, BL, FL around the body
    const front = k === 0 || k === 3;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(size * 0.06, size * 0.05, armLen), front ? red : dark);
    const dx = Math.sin(ang) * armLen / 2;
    const dz = -Math.cos(ang) * armLen / 2;
    arm.position.set(dx, 0, dz);
    arm.rotation.y = -ang;
    g.add(arm);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(size * 0.28, 24), prop);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(dx * 2, size * 0.06, dz * 2);
    g.add(disc);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(size * 0.08, size * 0.25, 12), red);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -size * 0.32);
  g.add(nose);
  return g;
}

/**
 * @param {HTMLElement} el container
 * @param {object} opts { track, series, modes, events, fmtTime, onTime }
 * @returns controller with setTime, snapshot, destroy (or null if no data)
 */
export function renderPath3d(el, { track, series, modes, events, fmtTime, onTime }) {
  const P = buildPath3d(track, series, modes, events);
  if (!P) return null;
  if (!webglAvailable()) {
    el.innerHTML = `<p class="muted">${t('p3d.noWebgl')}</p>`;
    return null;
  }

  el.innerHTML = `
    <div class="p3d-wrap">
      <div class="p3d-view"></div>
      <div class="p3d-hud"></div>
      <div class="p3d-legend"></div>
    </div>
    <div class="p3d-controls">
      <button type="button" class="btn p3d-play" aria-label="${t('p3d.play')}">▶</button>
      <input type="range" class="p3d-slider" min="${P.t0}" max="${P.t1}" step="0.1" value="${P.t0}" aria-label="${t('p3d.time')}" />
      <span class="p3d-clock num"></span>
    </div>
    <div class="p3d-options">
      <label>${t('p3d.speed')} <select class="p3d-speed">${SPEEDS.map((s) => `<option value="${s}"${s === 5 ? ' selected' : ''}>${s}×</option>`).join('')}</select></label>
      <label>${t('p3d.colorBy')} <select class="p3d-color">
        <option value="alt">${t('p3d.c.alt')}</option><option value="speed">${t('p3d.c.speed')}</option><option value="mode">${t('p3d.c.mode')}</option>
      </select></label>
      <label>${t('p3d.vscale')} <select class="p3d-vscale">${VSCALES.map((s) => `<option value="${s}">${s}×</option>`).join('')}</select></label>
      <label><input type="checkbox" class="p3d-follow" /> ${t('p3d.follow')}</label>
      <button type="button" class="btn-link p3d-reset">${t('p3d.reset')}</button>
    </div>
    ${P.errors.length ? `<div class="p3d-events"><span class="muted small">${t('p3d.events')}</span>${P.errors.slice(0, 20).map((e) => `<button type="button" class="p3d-ev" data-t="${e.t}">${fmtTime(e.t)} ${escapeHtml(e.label)}</button>`).join('')}</div>` : ''}
    <p class="muted small">${t('p3d.hint')}</p>`;

  const q = (s) => el.querySelector(s);
  const viewEl = q('.p3d-view');
  const hud = q('.p3d-hud');
  const legend = q('.p3d-legend');
  const playBtn = q('.p3d-play');
  const slider = q('.p3d-slider');
  const clock = q('.p3d-clock');
  const speedSel = q('.p3d-speed');
  const colorSel = q('.p3d-color');
  const vSel = q('.p3d-vscale');
  const followChk = q('.p3d-follow');

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  viewEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeaf2fb);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(1, 2, 1.5);
  scene.add(sun);

  const { bounds: B, span } = P;
  const cx = (B.minX + B.maxX) / 2;
  const cy = (B.minY + B.maxY) / 2;
  const camera = new THREE.PerspectiveCamera(45, 1, Math.max(0.1, span / 2000), span * 50);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.maxPolarAngle = Math.PI * 0.495;

  // Ground and grid (static, independent of vertical scale).
  const gSize = niceStep(span * 1.6);
  const step = niceStep(gSize / 12);
  const divisions = Math.round(gSize / step);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gSize, gSize), new THREE.MeshBasicMaterial({ color: 0xd8e4d0, transparent: true, opacity: 0.85 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, -0.02, -cy);
  scene.add(ground);
  const grid = new THREE.GridHelper(gSize, divisions, 0x8c959f, 0xb8c2cc);
  grid.position.set(cx, 0, -cy);
  scene.add(grid);
  const north = textSprite(`N ↑  ${t('p3d.grid', { m: step })}`, '#24292f', span / 18);
  north.position.set(cx, span / 30, -cy - gSize / 2 + span / 12);
  scene.add(north);

  const home = new THREE.Mesh(new THREE.CylinderGeometry(span / 60, span / 60, span / 400, 24), new THREE.MeshBasicMaterial({ color: 0x1a7f37 }));
  home.position.set(P.x[0], 0.05, -P.y[0]);
  scene.add(home);
  const homeLbl = textSprite('H', '#1a7f37', span / 25);
  homeLbl.position.set(P.x[0], span / 25, -P.y[0]);
  scene.add(homeLbl);

  // Dynamic objects rebuilt when colour or vertical scale changes.
  const dyn = new THREE.Group();
  scene.add(dyn);
  const lineMats = [];
  let flown = null;
  let vscale = 1;

  const droneSize = Math.max(1.5, span / 16);
  const drone = makeDrone(droneSize);
  drone.rotation.order = 'YXZ';
  scene.add(drone);
  const dropLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0x57606a, dashSize: span / 80, gapSize: span / 120 }));
  scene.add(dropLine);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(droneSize * 0.7, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  const v3 = (i) => [P.x[i], P.z[i] * vscale, -P.y[i]];

  function buildDynamic() {
    for (const o of [...dyn.children]) { dyn.remove(o); o.geometry?.dispose(); o.material?.dispose?.(); }
    lineMats.length = 0;
    const by = colorSel.value;
    const cols = pointColors(P, by);
    const pos = [];
    const col = [];
    for (let i = 0; i < P.n; i++) { pos.push(...v3(i)); col.push(...cols[i]); }

    const mk = (opacity, width) => {
      const geo = new LineGeometry();
      geo.setPositions(pos);
      geo.setColors(col);
      const mat = new LineMaterial({ vertexColors: true, linewidth: width, transparent: opacity < 1, opacity, worldUnits: false });
      lineMats.push(mat);
      const line = new Line2(geo, mat);
      line.computeLineDistances();
      dyn.add(line);
      return line;
    };
    mk(0.3, 2);
    flown = mk(1, 4);

    // Ground shadow of the path and altitude "curtain".
    const sh = [];
    for (let i = 0; i < P.n; i++) sh.push(new THREE.Vector3(P.x[i], 0.03, -P.y[i]));
    dyn.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(sh), new THREE.LineBasicMaterial({ color: 0x57606a, transparent: true, opacity: 0.45 })));
    const every = Math.max(1, Math.round(P.n / 120));
    const cur = [];
    for (let i = 0; i < P.n; i += every) cur.push(new THREE.Vector3(P.x[i], 0, -P.y[i]), new THREE.Vector3(...v3(i)));
    dyn.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cur), new THREE.LineBasicMaterial({ color: 0x6e7781, transparent: true, opacity: 0.18 })));

    // Start / end / error markers.
    const ball = (i, color, r) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshLambertMaterial({ color }));
      m.position.set(...(typeof i === 'number' ? v3(i) : i));
      dyn.add(m);
    };
    ball(0, 0x1a7f37, span / 90);
    ball(P.n - 1, 0xd1242f, span / 90);
    for (const e of P.errors) ball([e.x, e.z * vscale, -e.y], 0xff4d4f, span / 110);

    // Legend.
    if (by === 'mode') {
      const names = [...new Set(P.modes.filter((m) => m.t <= P.t1).map((m) => m.name))];
      legend.innerHTML = names.map((nm) => `<span class="p3d-sw" style="--c:${modeColor(nm)}"></span>${escapeHtml(nm)}`).join(' ');
    } else {
      const [lo, hi] = colorRange(P, by);
      const unit = by === 'speed' ? 'm/s' : 'm';
      const css = [0, 0.25, 0.5, 0.75, 1].map((f) => `rgb(${rampColor(f).map((c) => Math.round(c * 255)).join(',')})`).join(',');
      legend.innerHTML = `<span>${lo.toFixed(0)} ${unit}</span><span class="p3d-ramp" style="background:linear-gradient(90deg,${css})"></span><span>${hi.toFixed(0)} ${unit}</span>`;
    }
    resize();
  }

  function frameView() {
    const midZ = ((B.minZ + B.maxZ) / 2) * vscale;
    controls.target.set(cx, midZ, -cy);
    const d = span * 1.05;
    camera.position.set(cx + d * 0.55, midZ + d * 0.6, -cy + d * 0.85);
    controls.update();
  }

  let time = P.t0;
  let playing = false;
  let last = 0;
  let raf = 0;
  const prevTarget = new THREE.Vector3();

  function place() {
    const s = P.stateAt(time);
    const y = s.z * vscale;
    drone.position.set(s.x, y, -s.y);
    const yaw = s.yaw ?? headingFromPath();
    drone.rotation.set(s.pitch * DEG, -yaw * DEG, -s.roll * DEG);
    dropLine.geometry.setFromPoints([new THREE.Vector3(s.x, y, -s.y), new THREE.Vector3(s.x, 0, -s.y)]);
    dropLine.computeLineDistances();
    shadow.position.set(s.x, 0.04, -s.y);
    if (flown) {
      const i = Math.min(P.n - 1, Math.max(0, indexOf(time)));
      flown.geometry.instanceCount = i; // segments flown so far
    }
    if (followChk.checked) {
      const delta = drone.position.clone().sub(prevTarget);
      camera.position.add(delta);
      controls.target.copy(drone.position);
      controls.update();
    }
    prevTarget.copy(drone.position);
    slider.value = String(time);
    clock.textContent = `${fmtTime(time)} / ${fmtTime(P.t1)}`;
    hud.innerHTML = `<b>${escapeHtml(s.mode || '—')}</b><br>${t('p3d.alt')} ${s.z.toFixed(1)} m · ${t('p3d.spd')} ${s.spd.toFixed(1)} m/s<br>`
      + `Roll ${s.roll.toFixed(0)}° · Pitch ${s.pitch.toFixed(0)}° · Yaw ${((((yaw) % 360) + 360) % 360).toFixed(0)}°`;
  }

  function indexOf(tm) {
    let lo = 0;
    let hi = P.n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (P.t[mid] <= tm) lo = mid; else hi = mid - 1; }
    return lo;
  }

  function headingFromPath() {
    const i = Math.min(P.n - 2, indexOf(time));
    return Math.atan2(P.x[i + 1] - P.x[i], P.y[i + 1] - P.y[i]) / DEG;
  }

  function render() { renderer.render(scene, camera); }

  function tick(now) {
    raf = 0;
    if (playing) {
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      time += dt * Number(speedSel.value);
      if (time >= P.t1) { time = P.t1; setPlaying(false); }
      place();
      onTime?.(time);
    }
    render();
    if (playing) raf = requestAnimationFrame(tick);
  }
  const redraw = () => { if (!raf) raf = requestAnimationFrame(tick); };

  function setPlaying(on) {
    playing = on;
    last = 0;
    playBtn.textContent = on ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', t(on ? 'p3d.pause' : 'p3d.play'));
    if (on) {
      if (time >= P.t1) time = P.t0;
      redraw();
    }
  }

  function resize() {
    const w = viewEl.clientWidth || 600;
    const h = viewEl.clientHeight || 420;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    for (const m of lineMats) m.resolution.set(w, h);
    redraw();
  }

  playBtn.addEventListener('click', () => setPlaying(!playing));
  slider.addEventListener('input', () => { time = Number(slider.value); place(); onTime?.(time); redraw(); });
  colorSel.addEventListener('change', () => { buildDynamic(); place(); });
  vSel.addEventListener('change', () => { vscale = Number(vSel.value); buildDynamic(); place(); frameView(); redraw(); });
  followChk.addEventListener('change', () => { prevTarget.copy(drone.position); if (followChk.checked) { controls.target.copy(drone.position); controls.update(); } redraw(); });
  q('.p3d-reset').addEventListener('click', () => { followChk.checked = false; frameView(); redraw(); });
  el.querySelectorAll('.p3d-ev').forEach((b) => b.addEventListener('click', () => {
    setPlaying(false);
    time = Math.max(P.t0, Math.min(P.t1, Number(b.dataset.t)));
    place();
    onTime?.(time);
    redraw();
  }));
  controls.addEventListener('change', redraw);
  const ro = new ResizeObserver(resize);
  ro.observe(viewEl);

  buildDynamic();
  frameView();
  place();
  resize();

  return {
    /** Move the replay to `time` (from the chart cursor); ignored while playing. */
    setTime(tm) {
      if (playing || tm == null || !Number.isFinite(tm)) return;
      time = Math.max(P.t0, Math.min(P.t1, tm));
      place();
      redraw();
    },
    /** PNG data URL of the current view, for the PDF report. */
    snapshot() {
      render();
      try { return renderer.domElement.toDataURL('image/png'); } catch { return null; }
    },
    destroy() {
      playing = false;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
      renderer.dispose();
      renderer.forceContextLoss?.();
      el.innerHTML = '';
    },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
