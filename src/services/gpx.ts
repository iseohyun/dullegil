import type { TrackPoint, TrailWaypoint } from './trail-store';

const EARTH_R = 6371008.8;
const RAD = Math.PI / 180;

export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * RAD;
  const dLng = (lng2 - lng1) * RAD;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function roundTo(v: number, digits = 5): number {
  return Math.round(v * 10 ** digits) / 10 ** digits;
}

export interface TrackMetrics {
  distanceKm: number;
  pointCount: number;
  eleMin?: number;
  eleMax?: number;
  eleGainM?: number;
  eleLossM?: number;
  bbox?: [number, number, number, number];
}

export function computeTrackMetrics(segments: TrackPoint[][]): TrackMetrics {
  let totalM = 0;
  let pointCount = 0;
  let eleMin = Infinity;
  let eleMax = -Infinity;
  let eleGainM = 0;
  let eleLossM = 0;
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;

  for (const seg of segments) {
    let anchorEle: number | null = null;
    for (let i = 0; i < seg.length; i++) {
      const [lng, lat, ele] = seg[i];
      pointCount++;
      if (lng < west) west = lng;
      if (lng > east) east = lng;
      if (lat < south) south = lat;
      if (lat > north) north = lat;
      if (i > 0) totalM += haversineM(seg[i - 1][1], seg[i - 1][0], lat, lng);
      if (ele !== undefined && Number.isFinite(ele)) {
        if (ele < eleMin) eleMin = ele;
        if (ele > eleMax) eleMax = ele;
        if (anchorEle === null) anchorEle = ele;
        else {
          const diff = ele - anchorEle;
          if (Math.abs(diff) >= 3) {
            if (diff > 0) eleGainM += diff;
            else eleLossM += -diff;
            anchorEle = ele;
          }
        }
      }
    }
  }
  return {
    distanceKm: roundTo(totalM / 1000, 2),
    pointCount,
    ...(Number.isFinite(eleMin) ? { eleMin: Math.round(eleMin), eleMax: Math.round(eleMax), eleGainM: Math.round(eleGainM), eleLossM: Math.round(eleLossM) } : {}),
    ...(Number.isFinite(west) ? { bbox: [roundTo(west, 5), roundTo(south, 5), roundTo(east, 5), roundTo(north, 5)] } : {}),
  };
}

export function parseGpxXml(xml: string): {
  name?: string;
  segments: TrackPoint[][];
  waypoints: TrailWaypoint[];
  metrics: TrackMetrics;
} {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const titleEl = doc.querySelector('trk > name, metadata > name, rte > name');
  const name = titleEl?.textContent?.trim() || undefined;

  const segments: TrackPoint[][] = [];
  const trksegs = [...doc.querySelectorAll('trkseg')];
  for (const seg of trksegs) {
    const pts: TrackPoint[] = [];
    for (const pt of seg.querySelectorAll('trkpt')) {
      const lat = Number(pt.getAttribute('lat'));
      const lng = Number(pt.getAttribute('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const eleTxt = pt.querySelector('ele')?.textContent;
      const ele = eleTxt !== undefined && eleTxt !== null && Number.isFinite(Number(eleTxt)) ? roundTo(Number(eleTxt), 1) : undefined;
      pts.push(ele !== undefined ? [roundTo(lng, 5), roundTo(lat, 5), ele] : [roundTo(lng, 5), roundTo(lat, 5)]);
    }
    if (pts.length >= 2) segments.push(pts);
  }
  if (!segments.length) {
    const rtePts: TrackPoint[] = [];
    for (const pt of doc.querySelectorAll('rtept')) {
      const lat = Number(pt.getAttribute('lat'));
      const lng = Number(pt.getAttribute('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const eleTxt = pt.querySelector('ele')?.textContent;
      const ele = eleTxt !== undefined && eleTxt !== null && Number.isFinite(Number(eleTxt)) ? roundTo(Number(eleTxt), 1) : undefined;
      rtePts.push(ele !== undefined ? [roundTo(lng, 5), roundTo(lat, 5), ele] : [roundTo(lng, 5), roundTo(lat, 5)]);
    }
    if (rtePts.length >= 2) segments.push(rtePts);
  }

  const waypoints: TrailWaypoint[] = [];
  for (const w of doc.querySelectorAll('wpt')) {
    const lat = Number(w.getAttribute('lat'));
    const lng = Number(w.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const wName = w.querySelector('name')?.textContent?.trim();
    const wMemo = w.querySelector('desc')?.textContent?.trim();
    const eleTxt = w.querySelector('ele')?.textContent;
    const ele = eleTxt && Number.isFinite(Number(eleTxt)) ? roundTo(Number(eleTxt), 1) : undefined;
    waypoints.push({ lng: roundTo(lng, 5), lat: roundTo(lat, 5), ...(ele !== undefined ? { ele } : {}), ...(wName ? { name: wName } : {}), ...(wMemo ? { memo: wMemo } : {}) });
  }

  return { name, segments, waypoints, metrics: computeTrackMetrics(segments) };
}

const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildGpxXml(title: string, segments: TrackPoint[][], waypoints: TrailWaypoint[] = []): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Dullegil (SH BYOS)" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${escXml(title)}</name></metadata>`,
  ];
  for (const w of waypoints) {
    lines.push(`  <wpt lat="${w.lat}" lon="${w.lng}">`);
    if (w.ele !== undefined) lines.push(`    <ele>${w.ele}</ele>`);
    if (w.name) lines.push(`    <name>${escXml(w.name)}</name>`);
    if (w.memo) lines.push(`    <desc>${escXml(w.memo)}</desc>`);
    lines.push('  </wpt>');
  }
  lines.push(`  <trk><name>${escXml(title)}</name>`);
  for (const seg of segments) {
    lines.push('    <trkseg>');
    for (const p of seg) {
      if (p[2] !== undefined) lines.push(`      <trkpt lat="${p[1]}" lon="${p[0]}"><ele>${p[2]}</ele></trkpt>`);
      else lines.push(`      <trkpt lat="${p[1]}" lon="${p[0]}" />`);
    }
    lines.push('    </trkseg>');
  }
  lines.push('  </trk>', '</gpx>');
  return lines.join('\n');
}

export function downloadGpxFile(title: string, segments: TrackPoint[][], waypoints: TrailWaypoint[] = []) {
  const xml = buildGpxXml(title, segments, waypoints);
  const blob = new Blob([xml], { type: 'application/gpx+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || 'track'}.gpx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
