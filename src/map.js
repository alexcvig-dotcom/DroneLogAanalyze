// GPS flight path map (Leaflet). Map tiles are loaded from OpenStreetMap / Esri;
// the log itself never leaves the browser.

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { t } from './i18n.js';
import { fmtClock } from './resample.js';

/**
 * @param {HTMLElement} el
 * @param {[number, number, number, number|null][]} track [t, lat, lng, alt]
 * @param {{t:number, label:string, kind:string}[]} events
 */
export function renderMap(el, track, events) {
  const map = L.map(el, { preferCanvas: true });
  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
  });
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19, attribution: 'Tiles &copy; Esri',
  });
  sat.addTo(map);
  L.control.layers({ [t('map.satellite')]: sat, [t('map.street')]: osm }).addTo(map);

  const latlngs = track.map((p) => [p[1], p[2]]);
  const line = L.polyline(latlngs, { color: '#ffb000', weight: 3 }).addTo(map);
  const start = track[0];
  const end = track[track.length - 1];
  L.circleMarker([start[1], start[2]], { radius: 7, color: '#fff', weight: 2, fillColor: '#1a7f37', fillOpacity: 1 })
    .bindTooltip(`${t('map.start')} ${fmtClock(start[0])}`).addTo(map);
  L.circleMarker([end[1], end[2]], { radius: 7, color: '#fff', weight: 2, fillColor: '#d1242f', fillOpacity: 1 })
    .bindTooltip(`${t('map.end')} ${fmtClock(end[0])}`).addTo(map);

  // Error events placed on the path at the time they happened.
  const at = (time) => {
    let lo = 0;
    let hi = track.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (track[mid][0] <= time) lo = mid; else hi = mid - 1;
    }
    return track[lo];
  };
  for (const e of events) {
    if (e.kind !== 'error' || e.t < start[0]) continue;
    const p = at(e.t);
    L.circleMarker([p[1], p[2]], { radius: 5, color: '#d1242f', weight: 2, fillColor: '#fff', fillOpacity: 1 })
      .bindTooltip(`${fmtClock(e.t)} ${e.label}`).addTo(map);
  }

  const cursor = L.circleMarker([start[1], start[2]], { radius: 6, color: '#000', weight: 2, fillColor: '#4c8dff', opacity: 0, fillOpacity: 0 }).addTo(map);
  map.fitBounds(line.getBounds(), { padding: [20, 20] });

  return {
    /** Move the cursor dot to the position at time `time` (null hides it). */
    setTime(time) {
      if (time == null || time < start[0]) { cursor.setStyle({ opacity: 0, fillOpacity: 0 }); return; }
      const p = at(time);
      cursor.setLatLng([p[1], p[2]]);
      cursor.setStyle({ opacity: 1, fillOpacity: 1 });
    },
    invalidate() { map.invalidateSize(); },
    destroy() { map.remove(); },
  };
}
