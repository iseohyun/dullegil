import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './Icon';
import { useSettings } from '../services/settings';
import { clipRing, contains, inRing, loadKoreaProvinces, loadRoadTiles, loadWorld, polygonsOf, type GeoFeature, type RoadTileData } from '../services/geo';
import { buildEdges, drawEdges, EDGE_MARGIN_PX, EDGE_MIN_PX } from '../services/regionEdges';
import { locationTracker } from '../services/locationTracker';
import { showToast } from '../services/toast';
import type { TrackPoint, TrailWaypoint } from '../services/trail-store';
import type { GpsPoint } from '../types/trail';
import s from './TrailMapCard.module.css';

export interface OverlayTrack {
  id: string;
  name: string;
  segments: TrackPoint[][];
  kind?: 'walk' | 'bike';
}

interface Props {
  title?: string;
  canPrev?: boolean;
  canNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  /** 시도별 코스 수 (홈 밀도 지도용) */
  regionCounts?: Record<string, number>;
  selectedRegion?: string | null;
  onSelectRegion?: (code: string | null) => void;
  /** 현재 포커스된 트랙 경로 */
  activeSegments?: TrackPoint[][];
  activeWaypoints?: TrailWaypoint[];
  activeBbox?: [number, number, number, number] | null;
  /** 배경에 함께 표시할 여러 코스 경로 */
  overlayTracks?: OverlayTrack[];
  onClickOverlayTrack?: (id: string) => void;
  /** 실시간 GPS 녹화 중인 트랙 */
  recordingPoints?: GpsPoint[];
  /** 편집 모드: 지도를 클릭해 새 점 추가 */
  editable?: boolean;
  onAddPoint?: (lng: number, lat: number) => void;
  pinned?: boolean;
  height?: number;
}

const KR_CENTER: [number, number] = [127.85, 36.35];
const COS_MID = Math.cos((36.35 * Math.PI) / 180);
const toXY = ([lng, lat]: [number, number]): [number, number] => [lng * COS_MID, -lat];
const fromXY = ([x, y]: [number, number]): [number, number] => [x / COS_MID, -y];

const KR_HOME_BOX: [number, number, number, number] = [125.7 * COS_MID, -38.75, 129.75 * COS_MID, -33.05];
const ROAD_MIN_PX_PER_DEG = 260;

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlapsBox = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const textWidthPx = (t: string, fs: number) =>
  [...t].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x1100 ? fs : fs * 0.56), 0);

/** 8방향 동심원 오프셋 방향 (Common GUI map-admin-label-avoid-omit 표준) */
const AVOID_DIRS: readonly [number, number][] = [
  [0, -1], [0, 1], [1, 0], [-1, 0],
  [0.707, -0.707], [-0.707, -0.707], [0.707, 0.707], [-0.707, 0.707],
];

interface AreaLabelCand {
  code: string;
  text: string;
  level: number;
  c: [number, number];
  box: [number, number, number, number];
  count?: number;
  foreign?: boolean;
  priority?: boolean;
  inLand: (x: number, y: number) => boolean;
}

/**
 * Common GUI 「행정 지도명 우선 회피 · 생략 규칙」 (plans RegionMap pickAreaLabels 표준):
 * 1) 우선순위: 활성 경로/핀 장애물 먼저 등록 → 시도(선택 우선) → 주변국, 같은 계층에서는 화면 면적이 큰 순
 * 2) 축소 생략: 구역 화면 폭·높이가 글자 크기 기준 미만이면 생략
 * 3) 우선 회피: 중심이 겹치면 해당 구역 육지 내부에서 8방향 동심원 오프셋 탐색, 자리 없으면 생략
 */
function pickAreaLabels(
  cands: AreaLabelCand[],
  vis: { x0: number; y0: number; x1: number; y1: number },
  ppu: number,
  fontScale: number,
  taken: Box[],
): AreaLabelCand[] {
  const placed: Box[] = [...taken];
  const areaOf = (a: AreaLabelCand) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]);
  const order = [...cands].sort(
    (a, b) =>
      Number(!!a.foreign) - Number(!!b.foreign) ||
      Number(!!b.priority) - Number(!!a.priority) ||
      a.level - b.level ||
      areaOf(b) - areaOf(a),
  );
  const out: AreaLabelCand[] = [];
  for (const a of order) {
    const [cx, cy] = a.c;
    if (cx < vis.x0 || cx > vis.x1 || cy < vis.y0 || cy > vis.y1) continue;
    const sw = (a.box[2] - a.box[0]) * ppu;
    const sh = (a.box[3] - a.box[1]) * ppu;
    const fs = (a.foreign ? 11.5 : 10.5) * fontScale;
    const tw = textWidthPx(a.text, fs);
    const countW = a.count ? textWidthPx(String(a.count), 9 * fontScale) : 0;
    const boxW = Math.max(tw, countW);
    // 축소로 구역이 글자보다 현저히 작아지면 생략 (표준: 폭·높이 기준 미만 생략)
    if (sw < Math.max(tw * 0.6, fs * 0.55) || sh < fs * (a.priority ? 0.6 : 0.95)) continue;
    const lines = a.count ? 2 : 1;

    const tryPos = (px: number, py: number): Box | null => {
      if (px < a.box[0] || px > a.box[2] || py < a.box[1] || py > a.box[3]) return null;
      if (px < vis.x0 || px > vis.x1 || py < vis.y0 || py > vis.y1) return null;
      if (!a.inLand(px, py)) return null;
      const sx = px * ppu;
      const sy = py * ppu;
      const b: Box = {
        x0: sx - boxW / 2 - 3,
        y0: sy - fs * 0.9 - 2,
        x1: sx + boxW / 2 + 3,
        y1: sy + fs * 0.35 + (lines - 1) * (11 * fontScale) + 2,
      };
      if (placed.some((p) => overlapsBox(p, b))) return null;
      return b;
    };

    let chosen: { c: [number, number]; box: Box } | null = null;
    const b0 = tryPos(cx, cy);
    if (b0) {
      chosen = { c: [cx, cy], box: b0 };
    } else {
      const radii = [fs * 0.95, fs * 1.8, fs * 2.7];
      outer: for (const rPx of radii) {
        const rU = rPx / ppu;
        for (const [dx, dy] of AVOID_DIRS) {
          const nx = cx + dx * rU;
          const ny = cy + dy * rU;
          const b = tryPos(nx, ny);
          if (b) {
            chosen = { c: [nx, ny], box: b };
            break outer;
          }
        }
      }
    }
    if (!chosen) continue;
    placed.push(chosen.box);
    out.push({ ...a, c: chosen.c });
  }
  return out;
}

function bboxToView(bbox: [number, number, number, number] | null | undefined): [number, number, number, number] {
  if (!bbox) return KR_HOME_BOX;
  const [w, so, e, n] = bbox;
  const x0 = w * COS_MID;
  const x1 = e * COS_MID;
  const y0 = -n;
  const y1 = -so;
  const padX = Math.max(0.02, (x1 - x0) * 0.16);
  const padY = Math.max(0.02, (y1 - y0) * 0.16);
  return [x0 - padX, y0 - padY, x1 + padX, y1 + padY];
}

export function TrailMapCard({
  title,
  canPrev,
  canNext,
  onPrev,
  onNext,
  regionCounts,
  selectedRegion,
  onSelectRegion,
  activeSegments,
  activeWaypoints,
  activeBbox,
  overlayTracks,
  onClickOverlayTrack,
  recordingPoints,
  editable,
  onAddPoint,
  pinned,
  height,
}: Props) {
  const { settings, patch } = useSettings();
  const isTouchPrimary = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const [locked, setLocked] = useState<boolean>(() => Boolean(isTouchPrimary));
  const [lockHint, setLockHint] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [popOpen, setPopOpen] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [hoverCode, setHoverCode] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // 지리 경계 & 도로 자료
  const [provinces, setProvinces] = useState<GeoFeature[]>([]);
  const [world, setWorld] = useState<GeoFeature[]>([]);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [roadTiles, setRoadTiles] = useState<Array<{ cell: string; data: RoadTileData }>>([]);

  // 뷰 상태 (지도 좌표 x0, y0, x1, y1)
  const baseView = useMemo(() => bboxToView(activeBbox), [activeBbox]);
  const [vb, setVb] = useState<[number, number, number, number]>(baseView);
  const vbRef = useRef(vb);
  vbRef.current = vb;

  const bodyRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState({ w: 600, h: 550 });

  // 내 위치 (i-locate)
  const [myLoc, setMyLoc] = useState<GpsPoint | null>(null);
  const [locating, setLocating] = useState(false);

  // 재생 (i-play / i-pause)
  const [playing, setPlaying] = useState(false);
  const [playRatio, setPlayRatio] = useState(0);

  // Leaflet 참조
  const leafletHostRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletLayerRef = useRef<L.LayerGroup | null>(null);

  // activeBbox 변경 시 뷰 맞춤
  useEffect(() => {
    setVb(baseView);
    setPlaying(false);
    setPlayRatio(0);
  }, [baseView]);

  // 컨테이너 크기 관찰
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setBoxSize({ w: Math.max(100, el.clientWidth), h: Math.max(100, el.clientHeight) });
      leafletMapRef.current?.invalidateSize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Esc로 전체화면 / 팝오버 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (popOpen) setPopOpen(false);
        else if (fullscreen) setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popOpen, fullscreen]);

  // 행정구역 & 세계지도 자세한 판 로드 (iseohyun/geo → geo-v1 오프라인 캐시)
  useEffect(() => {
    let alive = true;
    loadKoreaProvinces()
      .then((f) => { if (alive) { setProvinces(f); setGeoErr(null); } })
      .catch((err) => { if (alive) setGeoErr(err instanceof Error ? err.message : '지도 자료를 받지 못했습니다'); });
    loadWorld()
      .then((f) => { if (alive) setWorld(f); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const provTopo = useMemo(() => (provinces.length ? buildEdges(provinces, (c) => toXY([c[0], c[1]])) : null), [provinces]);

  // 주변국 · 세계지도 자세한 판(world/countries.json) + 국경 이음새 마스크(.cg-map-seam, plans RegionMap 표준)
  const seamMask = `seam${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const worldLayer = useMemo(() => {
    if (!provinces.length || !world.length) return null;
    const ring = (r: number[][]) =>
      r.map((c, i) => {
        const [x, y] = toXY([c[0], c[1]]);
        return `${i ? 'L' : 'M'}${x.toFixed(4)},${y.toFixed(4)}`;
      }).join('') + 'Z';
    const reach = [-179.5, -80, 179.5, 82];
    const covered = new Set(['kr']);
    const near = world
      .filter((f) => covered.has(f.properties.code))
      .map((f) => f.properties.bbox.map((v, i) => v + (i < 2 ? -0.2 : 0.2)));
    const meets = (b: number[], r: number[]) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1];
    let foreign = '';
    let border = '';
    let seam = '';
    const outlines: { code: string; text: string; rings: number[][][] }[] = [];
    for (const f of world) {
      const { code, bbox } = f.properties;
      if (!meets(bbox, reach)) continue;
      const polys = polygonsOf(f);
      const d = polys
        .map((p) => p.map((r) => clipRing(r, reach)).filter((r) => r.length > 2).map(ring).join(''))
        .join('');
      if (!d) continue;
      if (covered.has(code)) {
        seam += d;
        continue;
      }
      foreign += d;
      if (near.some((b) => meets(bbox, b))) border += d;
      const rings = polys
        .map((p) => clipRing(p[0], reach).map((c) => toXY([c[0], c[1]])))
        .filter((r) => r.length > 2);
      if (rings.length) outlines.push({ code, text: f.properties.shortName ?? f.properties.name, rings });
    }
    return { foreign, seam: border ? seam : '', border, band: (2 * 10) / 111.2, outlines };
  }, [provinces, world]);

  // 실제 가시 영역 & px/deg 축척 계산 (Common GUI map-viewport-cull)
  const viewport = useMemo(() => {
    const [x0, y0, x1, y1] = vb;
    const vw = Math.max(0.001, x1 - x0);
    const vh = Math.max(0.001, y1 - y0);
    const scale = Math.min(boxSize.w / vw, boxSize.h / vh);
    const visW = boxSize.w / scale;
    const visH = boxSize.h / scale;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    return {
      cx, cy, vw, vh, scale,
      x0: cx - visW / 2, x1: cx + visW / 2,
      y0: cy - visH / 2, y1: cy + visH / 2,
      pxPerDeg: scale,
    };
  }, [vb, boxSize]);

  // 도로 배경 동적 로드 (Common GUI map-dynamic-roads-threshold: 260px/deg 미만 시 숨김 & 요청 안 함)
  useEffect(() => {
    if (settings.mapMode !== 'region' || settings.mapRoads === 0 || viewport.pxPerDeg < ROAD_MIN_PX_PER_DEG) {
      setRoadTiles([]);
      return;
    }
    const [wLng, nLat] = fromXY([viewport.x0, viewport.y0]);
    const [eLng, sLat] = fromXY([viewport.x1, viewport.y1]);
    const padLng = (eLng - wLng) * 0.4;
    const padLat = (nLat - sLat) * 0.4;
    const timer = window.setTimeout(() => {
      loadRoadTiles([wLng - padLng, sLat - padLat, eLng + padLng, nLat + padLat])
        .then(setRoadTiles)
        .catch(() => {});
    }, 160);
    return () => window.clearTimeout(timer);
  }, [settings.mapMode, settings.mapRoads, viewport.x0, viewport.y0, viewport.x1, viewport.y1, viewport.pxPerDeg]);

  const provDrawn = useMemo(() => {
    if (!provTopo) return null;
    const margin = EDGE_MARGIN_PX / viewport.scale;
    const tol = EDGE_MIN_PX / viewport.scale;
    const digits = Math.min(5, Math.max(3, Math.ceil(Math.log10(10 * viewport.scale))));
    return drawEdges(provTopo, {
      x0: viewport.x0 - margin, y0: viewport.y0 - margin,
      x1: viewport.x1 + margin, y1: viewport.y1 + margin,
      tol, digits,
    });
  }, [provTopo, viewport]);

  // 재생 점 계산
  const flatActive = useMemo(() => {
    const pts: TrackPoint[] = [];
    for (const seg of activeSegments ?? []) for (const p of seg) pts.push(p);
    return pts;
  }, [activeSegments]);

  // 행정 지도명 우선 회피 · 축소 생략 (시도 + 주변국 통합 배치, Common GUI 표준)
  const areaLabels = useMemo(() => {
    if (!provinces.length) return [];
    const cands: AreaLabelCand[] = [];

    // 1) 국내 시도 후보
    for (const f of provinces) {
      const [cx, cy] = toXY(f.properties.center);
      const [w, so, e, n] = f.properties.bbox;
      const [bx0, by0] = toXY([w, n]);
      const [bx1, by1] = toXY([e, so]);
      const code = f.properties.code;
      cands.push({
        code,
        text: f.properties.shortName || f.properties.name,
        level: 1,
        c: [cx, cy],
        box: [bx0, by0, bx1, by1],
        count: regionCounts?.[code],
        foreign: false,
        priority: selectedRegion === code,
        inLand: (x, y) => {
          const [lng, lat] = fromXY([x, y]);
          return contains(f, lng, lat);
        },
      });
    }

    // 2) 주변국 후보 (실제 가시 영역 기준 클리핑)
    if (worldLayer) {
      const clipBox = [viewport.x0, viewport.y0, viewport.x1, viewport.y1];
      for (const o of worldLayer.outlines) {
        let best: { area: number; c: [number, number]; box: [number, number, number, number]; poly: number[][] } | null = null;
        for (const r of o.rings) {
          const q = clipRing(r, clipBox);
          if (q.length < 3) continue;
          let a = 0;
          let cx = 0;
          let cy = 0;
          for (let i = 0; i < q.length; i++) {
            const [x1, y1] = q[i];
            const [x2, y2] = q[(i + 1) % q.length];
            const k = x1 * y2 - x2 * y1;
            a += k;
            cx += (x1 + x2) * k;
            cy += (y1 + y2) * k;
          }
          if (Math.abs(a) < 1e-6) continue;
          const area = Math.abs(a) / 2;
          if (best && area <= best.area) continue;
          const c: [number, number] = [cx / (3 * a), cy / (3 * a)];
          if (!inRing(c[0], c[1], q)) continue;
          const [lng, lat] = fromXY(c);
          if (provinces.some((m) => contains(m, lng, lat))) continue;
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (const [qx, qy] of q) {
            if (qx < x0) x0 = qx;
            if (qx > x1) x1 = qx;
            if (qy < y0) y0 = qy;
            if (qy > y1) y1 = qy;
          }
          best = { area, c, box: [x0, y0, x1, y1], poly: q };
        }
        if (best) {
          const polyRef = best.poly;
          cands.push({
            code: `w-${o.code}`,
            text: o.text,
            level: 0,
            c: best.c,
            box: best.box,
            foreign: true,
            inLand: (x, y) => {
              if (!inRing(x, y, polyRef)) return false;
              const [lng, lat] = fromXY([x, y]);
              return !provinces.some((m) => contains(m, lng, lat));
            },
          });
        }
      }
    }

    // 3) 활성 출발 · 도착 · 경유지 핀을 우선 장애물로 등록
    const taken: Box[] = [];
    const pinPad = 10;
    const addPinObstacle = (lng: number, lat: number) => {
      const [px, py] = toXY([lng, lat]);
      const sx = px * viewport.scale;
      const sy = py * viewport.scale;
      taken.push({ x0: sx - pinPad, y0: sy - pinPad, x1: sx + pinPad, y1: sy + pinPad });
    };
    if (flatActive.length >= 1) {
      addPinObstacle(flatActive[0][0], flatActive[0][1]);
      if (flatActive.length >= 2) {
        const last = flatActive[flatActive.length - 1];
        addPinObstacle(last[0], last[1]);
      }
    }
    for (const w of activeWaypoints ?? []) addPinObstacle(w.lng, w.lat);

    return pickAreaLabels(cands, viewport, viewport.scale, settings.mapFontScale, taken);
  }, [provinces, worldLayer, regionCounts, selectedRegion, flatActive, activeWaypoints, viewport, settings.mapFontScale]);

  // 도로 선 SVG 경로 (map.css 3단계 분리: m 고속 · t 국도 · p 주요도로)
  const roadPaths = useMemo(() => {
    if (!roadTiles.length || settings.mapRoads === 0 || viewport.pxPerDeg < ROAD_MIN_PX_PER_DEG) return null;
    const maxKind = settings.mapRoads === 1 ? 1 : 2;
    let m = '';
    let t = '';
    let p = '';
    for (const { data } of roadTiles) {
      const n = data.n;
      const e = data.e;
      if (!n || !e) continue;
      let i = 0;
      while (i < e.length) {
        const a = e[i], b = e[i + 1], kind = e[i + 2], midCount = e[i + 4];
        const nextI = i + 5 + midCount * 2;
        if (kind <= maxKind) {
          let lx = n[a * 2] / 1e5;
          let ly = n[a * 2 + 1] / 1e5;
          const [sx, sy] = toXY([lx, ly]);
          let seg = `M${sx.toFixed(4)},${sy.toFixed(4)}`;
          for (let k = 0; k < midCount; k++) {
            lx += e[i + 5 + k * 2] / 1e5;
            ly += e[i + 6 + k * 2] / 1e5;
            const [mx, my] = toXY([lx, ly]);
            seg += `L${mx.toFixed(4)},${my.toFixed(4)}`;
          }
          const [ex, ey] = toXY([n[b * 2] / 1e5, n[b * 2 + 1] / 1e5]);
          seg += `L${ex.toFixed(4)},${ey.toFixed(4)}`;
          if (kind === 0) m += seg;
          else if (kind === 1) t += seg;
          else p += seg;
        }
        i = nextI;
      }
    }
    return m || t || p ? { m, t, p } : null;
  }, [roadTiles, settings.mapRoads, viewport.pxPerDeg]);

  useEffect(() => {
    if (!playing || flatActive.length < 2) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPlayRatio((r) => {
        const next = r + dt / 12; // 12초 완주
        if (next >= 1) { setPlaying(false); return 1; }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, flatActive.length]);

  const moverPt = useMemo(() => {
    if (flatActive.length < 2 || (!playing && playRatio === 0)) return null;
    const idx = Math.min(flatActive.length - 1, Math.floor(playRatio * (flatActive.length - 1)));
    return flatActive[idx];
  }, [flatActive, playing, playRatio]);

  // 레이어 전환 (Common GUI map-layer-view-sync: 중심 좌표 & 축척 양방향 동기화)
  const toggleLayer = useCallback(() => {
    if (settings.mapMode === 'region') {
      patch({ mapMode: 'leaflet' });
    } else {
      const map = leafletMapRef.current;
      if (map) {
        const c = map.getCenter();
        const b = map.getBounds();
        const [x0, y0] = toXY([b.getWest(), b.getNorth()]);
        const [x1, y1] = toXY([b.getEast(), b.getSouth()]);
        if (Number.isFinite(x0) && x1 > x0 && y1 > y0) {
          setVb([x0, y0, x1, y1]);
        } else {
          const [cx, cy] = toXY([c.lng, c.lat]);
          setVb([cx - 0.5, cy - 0.5, cx + 0.5, cy + 0.5]);
        }
      }
      patch({ mapMode: 'region' });
    }
  }, [settings.mapMode, patch]);

  // 내 위치 토글 (Common GUI map-remote-my-location)
  const toggleMyLocation = useCallback(async () => {
    if (locating) return;
    if (myLoc) {
      setMyLoc(null);
      showToast('내 위치 표시를 껐습니다');
      return;
    }
    setLocating(true);
    try {
      const pt = await locationTracker.getCurrent();
      setMyLoc(pt);
      const [cx, cy] = toXY([pt.lng, pt.lat]);
      const span = 0.06;
      setVb([cx - span, cy - span, cx + span, cy + span]);
      if (leafletMapRef.current) leafletMapRef.current.setView([pt.lat, pt.lng], Math.max(14, leafletMapRef.current.getZoom()));
      showToast('현재 위치로 이동했습니다');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '현재 위치를 가져오지 못했습니다.');
    } finally {
      setLocating(false);
    }
  }, [locating, myLoc]);

  // SVG 마우스/터치 확대·이동(두 손가락 핀치 줌 포함) 및 편집 클릭
  const dragRef = useRef<{ x: number; y: number; vb: [number, number, number, number]; moved: boolean } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number; vb: [number, number, number, number] } | null>(null);
  const lastMovedRef = useRef(false);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  const showLockedNotice = useCallback(() => {
    setLockHint(true);
    window.setTimeout(() => setLockHint(false), 3000);
  }, []);

  const zoomAroundScreenPx = useCallback((px: number, py: number, factor: number) => {
    const vp = viewportRef.current;
    const mx = vp.x0 + px / vp.scale;
    const my = vp.y0 + py / vp.scale;
    const [x0, y0, x1, y1] = vbRef.current;
    const nw = Math.min(80, Math.max(0.002, (x1 - x0) * factor));
    const nh = Math.min(80, Math.max(0.002, (y1 - y0) * factor));
    const rx = (mx - x0) / (x1 - x0);
    const ry = (my - y0) / (y1 - y0);
    setVb([mx - nw * rx, my - nh * ry, mx + nw * (1 - rx), my + nh * (1 - ry)]);
  }, []);

  // non-passive wheel 리스너로 페이지 스크롤 방지 및 커서 기준 확대·축소 보장
  useEffect(() => {
    const el = svgRef.current;
    if (!el || settings.mapMode !== 'region') return;
    const onWheel = (e: WheelEvent) => {
      if (lockedRef.current && !e.ctrlKey) {
        showLockedNotice();
        return;
      }
      e.preventDefault();
      if (lockedRef.current && e.ctrlKey) {
        setLocked(false);
        showToast('지도 움직이기를 켰습니다');
      }
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY > 0 ? 1.18 : 1 / 1.18;
      zoomAroundScreenPx(e.clientX - rect.left, e.clientY - rect.top, factor);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [settings.mapMode, showLockedNotice, zoomAroundScreenPx]);

  const onSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastMovedRef.current = false;

    if (pointersRef.current.size === 2) {
      if (locked) {
        setLocked(false);
        showToast('지도 움직이기를 켰습니다');
      }
      const [p1, p2] = [...pointersRef.current.values()];
      const rect = e.currentTarget.getBoundingClientRect();
      pinchRef.current = {
        dist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
        midX: (p1.x + p2.x) / 2 - rect.left,
        midY: (p1.y + p2.y) / 2 - rect.top,
        vb: vbRef.current,
      };
      dragRef.current = null;
      lastMovedRef.current = true;
      return;
    }

    if (locked && !editable) {
      dragRef.current = { x: e.clientX, y: e.clientY, vb: vbRef.current, moved: false };
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, vb: vbRef.current, moved: false };
  };

  const onSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [p1, p2] = [...pointersRef.current.values()];
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const factor = pinchRef.current.dist / dist;
      const [x0, y0, x1, y1] = pinchRef.current.vb;
      const vp = viewportRef.current;
      const mx = vp.x0 + pinchRef.current.midX / vp.scale;
      const my = vp.y0 + pinchRef.current.midY / vp.scale;
      const nw = Math.min(80, Math.max(0.002, (x1 - x0) * factor));
      const nh = Math.min(80, Math.max(0.002, (y1 - y0) * factor));
      const rx = (mx - x0) / (x1 - x0);
      const ry = (my - y0) / (y1 - y0);
      setVb([mx - nw * rx, my - nh * ry, mx + nw * (1 - rx), my + nh * (1 - ry)]);
      return;
    }

    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 4) {
      d.moved = true;
      lastMovedRef.current = true;
    }
    if (!d.moved) return;
    if (locked) {
      if (Math.abs(dx) > 10 || e.pointerType === 'mouse') showLockedNotice();
      return;
    }
    const sx = dx / viewport.scale;
    const sy = dy / viewport.scale;
    setVb([d.vb[0] - sx, d.vb[1] - sy, d.vb[2] - sx, d.vb[3] - sy]);
  };

  const onSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const d = dragRef.current;
    dragRef.current = null;
    if (d && !d.moved && editable && onAddPoint) {
      const rect = e.currentTarget.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const x = viewport.x0 + px / viewport.scale;
      const y = viewport.y0 + py / viewport.scale;
      const [lng, lat] = fromXY([x, y]);
      onAddPoint(Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5);
    }
  };

  const onSvgDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (locked || editable) return;
    const rect = e.currentTarget.getBoundingClientRect();
    zoomAroundScreenPx(e.clientX - rect.left, e.clientY - rect.top, e.shiftKey ? 2 : 0.5);
  };

  // Leaflet 초기화 & 양방향 동기화
  useEffect(() => {
    if (settings.mapMode !== 'leaflet' || !leafletHostRef.current) return;
    const [cLng, cLat] = fromXY([(vbRef.current[0] + vbRef.current[2]) / 2, (vbRef.current[1] + vbRef.current[3]) / 2]);
    const spanLng = Math.max(0.005, (vbRef.current[2] - vbRef.current[0]) / COS_MID);
    const z = Math.max(5, Math.min(18, Math.log2((360 * Math.max(200, boxSize.w)) / (256 * spanLng))));

    const map = L.map(leafletHostRef.current, {
      center: [Number.isFinite(cLat) ? cLat : KR_CENTER[1], Number.isFinite(cLng) ? cLng : KR_CENTER[0]],
      zoom: z,
      zoomControl: false, // Common GUI 표준: 확대/축소 버튼 없음
      zoomSnap: 0,
      fadeAnimation: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);
    const lg = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    leafletLayerRef.current = lg;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      leafletLayerRef.current = null;
    };
  }, [settings.mapMode]);

  // Leaflet 잠금 · 편집 클릭 동기화
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;
    if (locked) {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
      map.touchZoom.disable();
    } else {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.touchZoom.enable();
    }
    const onClick = (e: L.LeafletMouseEvent) => {
      if (editable && onAddPoint) {
        onAddPoint(Math.round(e.latlng.lng * 1e5) / 1e5, Math.round(e.latlng.lat * 1e5) / 1e5);
      }
    };
    map.on('click', onClick);
    return () => { map.off('click', onClick); };
  }, [settings.mapMode, locked, editable, onAddPoint]);

  // Leaflet 오버레이 그리기
  useEffect(() => {
    const lg = leafletLayerRef.current;
    const map = leafletMapRef.current;
    if (!lg || !map) return;
    lg.clearLayers();

    for (const tr of overlayTracks ?? []) {
      for (const seg of tr.segments) {
        const poly = L.polyline(seg.map((p) => [p[1], p[0]]), { color: '#2f7d5b', weight: 2.5, opacity: 0.65 });
        poly.bindTooltip(tr.name);
        if (onClickOverlayTrack) poly.on('click', () => onClickOverlayTrack(tr.id));
        poly.addTo(lg);
      }
    }

    for (const seg of activeSegments ?? []) {
      L.polyline(seg.map((p) => [p[1], p[0]]), { color: '#ffffff', weight: 6, opacity: 0.9 }).addTo(lg);
      L.polyline(seg.map((p) => [p[1], p[0]]), { color: '#2f7d5b', weight: 3.5 }).addTo(lg);
    }

    if (flatActive.length >= 2) {
      const start = flatActive[0];
      const end = flatActive[flatActive.length - 1];
      L.circleMarker([start[1], start[0]], { radius: 6, color: '#fff', weight: 2, fillColor: '#2f7d5b', fillOpacity: 1 }).bindTooltip('출발').addTo(lg);
      L.circleMarker([end[1], end[0]], { radius: 6, color: '#fff', weight: 2, fillColor: '#d32f2f', fillOpacity: 1 }).bindTooltip('도착').addTo(lg);
    }

    for (const w of activeWaypoints ?? []) {
      L.circleMarker([w.lat, w.lng], { radius: 5, color: '#2f7d5b', weight: 2, fillColor: '#fff', fillOpacity: 1 })
        .bindTooltip(w.name || '경유지')
        .addTo(lg);
    }

    if (recordingPoints && recordingPoints.length >= 2) {
      L.polyline(recordingPoints.map((p) => [p.lat, p.lng]), { color: '#d32f2f', weight: 3.5 }).addTo(lg);
    }

    if (moverPt) {
      L.circleMarker([moverPt[1], moverPt[0]], { radius: 7, color: '#fff', weight: 2.5, fillColor: '#d32f2f', fillOpacity: 1 }).addTo(lg);
    }

    if (myLoc) {
      if (myLoc.accuracy > 0) {
        L.circle([myLoc.lat, myLoc.lng], { radius: myLoc.accuracy, color: '#2563eb', weight: 1, fillColor: '#2563eb', fillOpacity: 0.14 }).addTo(lg);
      }
      L.circleMarker([myLoc.lat, myLoc.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 }).bindTooltip('내 위치').addTo(lg);
    }
  }, [settings.mapMode, overlayTracks, activeSegments, activeWaypoints, flatActive, recordingPoints, moverPt, myLoc, onClickOverlayTrack]);

  // 밀도 채우기 계산
  const maxCount = useMemo(() => {
    if (!regionCounts) return 0;
    return Math.max(0, ...Object.values(regionCounts));
  }, [regionCounts]);

  const fillForRegion = (code: string) => {
    if (selectedRegion === code) return 'color-mix(in srgb, var(--accent) 42%, var(--surface))';
    const c = regionCounts?.[code] ?? 0;
    if (!c || !maxCount) return 'var(--sunken)';
    const r = Math.log1p(c) / Math.log1p(maxCount);
    const pct = Math.round(14 + r * 54);
    return `color-mix(in srgb, var(--accent) ${pct}%, var(--surface))`;
  };

  const toPath = (seg: TrackPoint[], minPx = 0) => {
    if (!seg.length) return '';
    const minD2 = minPx > 0 ? (minPx / viewport.scale) ** 2 : 0;
    let d = '';
    let lx = 0;
    let ly = 0;
    for (let i = 0; i < seg.length; i++) {
      const [x, y] = toXY([seg[i][0], seg[i][1]]);
      if (i > 0 && i < seg.length - 1 && minD2 > 0 && (x - lx) ** 2 + (y - ly) ** 2 < minD2) continue;
      d += `${i ? 'L' : 'M'}${x.toFixed(4)},${y.toFixed(4)}`;
      lx = x;
      ly = y;
    }
    return d;
  };

  const rUnit = 5.5 / viewport.scale;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const resetView = () => {
    setVb(baseView);
    setPlaying(false);
    setPlayRatio(0);
    if (leafletMapRef.current) {
      if (activeBbox) {
        leafletMapRef.current.fitBounds([[activeBbox[1], activeBbox[0]], [activeBbox[3], activeBbox[2]]], { padding: [24, 24] });
      } else {
        leafletMapRef.current.setView([KR_CENTER[1], KR_CENTER[0]], 7);
      }
    }
  };

  return (
    <div className={`cg-map-card ${fullscreen ? 'is-fullscreen' : ''}`}>
      {settings.mapShowTitlebar && (
        <div className="cg-map-titlebar">
          <button type="button" className="cg-map-tb-btn" onClick={onPrev} disabled={!canPrev} title="이전 코스" aria-label="이전 코스">‹</button>
          <div className="cg-map-tb-main">{title || '대한민국 둘레길 지도'}</div>
          <button type="button" className="cg-map-tb-btn" onClick={onNext} disabled={!canNext} title="다음 코스" aria-label="다음 코스">›</button>
        </div>
      )}

      <div
        ref={bodyRef}
        className={`cg-map-body ${pinned ? s.bodyPinned : ''}`}
        style={height && !pinned && !fullscreen ? ({ '--map-h': `${height}px` } as React.CSSProperties) : undefined}
      >
        {/* 표준 리모컨(map.css .cg-map-controls · .cg-map-ctl): 잠금 → 크게보기 → 구분선 → 초기화 → 내 위치 → 레이어 → 설정 → 구분선 → 재생 */}
        <div className="cg-map-controls" role="toolbar" aria-label="지도 조작">
          <button
            type="button"
            className={`cg-map-ctl ${locked ? 'is-on' : ''}`}
            aria-pressed={locked}
            onClick={() => { setLocked((v) => !v); setLockHint(false); }}
            title={locked ? '지도 잠금 해제' : '현재 지도 잠금'}
            aria-label={locked ? '지도 잠금 해제' : '현재 지도 잠금'}
          >
            <Icon name={locked ? 'i-lock' : 'i-unlock'} />
          </button>
          <button
            type="button"
            className={`cg-map-ctl ${fullscreen ? 'is-on' : ''}`}
            aria-pressed={fullscreen}
            onClick={() => setFullscreen((v) => !v)}
            title={fullscreen ? '원래 크기' : '크게보기'}
            aria-label={fullscreen ? '원래 크기' : '크게보기'}
          >
            <Icon name={fullscreen ? 'i-minimize' : 'i-maximize'} />
          </button>
          <hr className="cg-map-ctl-sep" />
          <button type="button" className="cg-map-ctl" onClick={resetView} title="초기화" aria-label="초기화">
            <Icon name="i-reset" />
          </button>
          <button
            type="button"
            className={`cg-map-ctl ${myLoc ? 'is-on' : ''}`}
            aria-pressed={Boolean(myLoc)}
            disabled={locating}
            onClick={() => void toggleMyLocation()}
            title={myLoc ? '내 위치 끄기' : '내 위치 (GPS)'}
            aria-label={myLoc ? '내 위치 끄기' : '내 위치 (GPS)'}
          >
            <Icon name="i-locate" />
          </button>
          <button
            type="button"
            className={`cg-map-ctl ${settings.mapMode === 'leaflet' ? 'is-on' : ''}`}
            aria-pressed={settings.mapMode === 'leaflet'}
            onClick={toggleLayer}
            title={settings.mapMode === 'leaflet' ? '행정구역도로 전환' : '거리·위성 지도로 전환'}
            aria-label={settings.mapMode === 'leaflet' ? '행정구역도로 전환' : '거리·위성 지도로 전환'}
          >
            <Icon name="i-layers" />
          </button>
          <button
            type="button"
            className={`cg-map-ctl ${popOpen ? 'is-on' : ''}`}
            aria-expanded={popOpen}
            onClick={() => setPopOpen((v) => !v)}
            title="지도 설정"
            aria-label="지도 설정"
          >
            <Icon name="i-gear" />
          </button>
          <hr className="cg-map-ctl-sep" />
          <button
            type="button"
            className={`cg-map-ctl ${playing ? 'is-on' : ''}`}
            aria-pressed={playing}
            disabled={flatActive.length < 2}
            onClick={() => {
              if (flatActive.length < 2) return;
              if (playing) setPlaying(false);
              else {
                if (playRatio >= 1) setPlayRatio(0);
                setPlaying(true);
              }
            }}
            title={playing ? '코스 재생 멈춤' : '코스 경로 재생'}
            aria-label={playing ? '코스 재생 멈춤' : '코스 경로 재생'}
          >
            <Icon name={playing ? 'i-pause' : 'i-play'} />
          </button>
        </div>

        {/* 설정 팝오버(map.css .cg-map-pop): 도로 0/1/2 원형 버튼만(텍스트 미표시) + 범례 */}
        <div className="cg-map-pop" hidden={!popOpen} role="dialog" aria-label="지도 표시 설정">
          <div className="cg-map-pop-group">
            <span className="cg-map-pop-title">도로 표시</span>
            <div className="cg-map-pop-seg" role="group" aria-label="도로 표시 단계">
              {([0, 1, 2] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  className="cg-map-pop-circle"
                  aria-pressed={settings.mapRoads === lv}
                  onClick={() => patch({ mapRoads: lv })}
                  title={`도로 ${lv}단계`}
                  aria-label={`도로 ${lv}단계`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>
          <label className="cg-map-pop-chk">
            <input
              type="checkbox"
              checked={settings.mapShowLegend}
              onChange={(e) => patch({ mapShowLegend: e.target.checked })}
            />
            <span>범례 표시</span>
          </label>
        </div>

        {editable && <div className={s.editHint}>편집 모드 · 지도를 눌러 경로 점을 추가하세요</div>}
        {!editable && isOffline && settings.mapMode === 'leaflet' && (
          <div className={s.offlineBadge}>오프라인 상태 · 레이어 버튼으로 미리 받은 행정구역도를 볼 수 있습니다</div>
        )}

        {settings.mapMode === 'region' ? (
          <svg
            ref={svgRef}
            className={`cg-map-svg ${locked ? 'is-still' : ''}`}
            viewBox={`${vb[0]} ${vb[1]} ${vb[2] - vb[0]} ${vb[3] - vb[1]}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={onSvgPointerDown}
            onPointerMove={onSvgPointerMove}
            onPointerUp={onSvgPointerUp}
            onPointerCancel={onSvgPointerUp}
            onDoubleClick={onSvgDoubleClick}
            role="img"
            aria-label="대한민국 둘레길 행정구역 지도"
          >
            {/* 이웃 나라 땅(world/countries.json 자세한 판) + 국경 이음새 마스크(.cg-map-seam) */}
            {worldLayer?.foreign && (
              <g aria-hidden="true">
                {worldLayer.seam && (
                  <defs>
                    <mask id={seamMask}>
                      <path d={worldLayer.border} fill="none" stroke="#fff" strokeWidth={worldLayer.band} strokeLinejoin="round" />
                    </mask>
                  </defs>
                )}
                <path d={worldLayer.foreign} className="cg-map-foreign" />
                {worldLayer.seam && <path d={worldLayer.seam} className="cg-map-seam" mask={`url(#${seamMask})`} />}
              </g>
            )}
            {/* 국내 시도 면 */}
            {provDrawn && provinces.map((f, i) => {
              const d = provDrawn.fills[i];
              if (!d) return null;
              const code = f.properties.code;
              const cnt = regionCounts?.[code] ?? 0;
              return (
                <path
                  key={code}
                  className="cg-map-area"
                  d={d}
                  style={{ fill: fillForRegion(code), cursor: onSelectRegion ? 'pointer' : undefined }}
                  onMouseEnter={() => {
                    setHoverCode(code);
                    setHoverInfo(`${f.properties.shortName || f.properties.name}${cnt ? ` · ${cnt}코스` : ''}`);
                  }}
                  onMouseLeave={() => {
                    setHoverCode((cur) => (cur === code ? null : cur));
                    setHoverInfo(null);
                  }}
                  onClick={() => {
                    if (lastMovedRef.current || editable || !onSelectRegion) return;
                    onSelectRegion(selectedRegion === code ? null : code);
                  }}
                />
              );
            })}
            {/* 공유 경계 한 겹 */}
            {provDrawn && <path className="cg-map-edge" d={provDrawn.edges} />}
            {/* 배경 큰길 (3단계 선 굵기 분리: 주요도로 · 국도 · 고속도로) */}
            {roadPaths && (
              <g aria-hidden="true">
                {roadPaths.p && <path className="cg-map-road cg-map-road-p" d={roadPaths.p} />}
                {roadPaths.t && <path className="cg-map-road cg-map-road-t" d={roadPaths.t} />}
                {roadPaths.m && <path className="cg-map-road cg-map-road-m" d={roadPaths.m} />}
              </g>
            )}
            {/* 고른 구역 · 가리킨 구역 윤곽선 (map.css .cg-map-on / .cg-map-hover) */}
            {provDrawn && selectedRegion && provinces.map((f, i) =>
              f.properties.code === selectedRegion && provDrawn.fills[i]
                ? <path key={`on-${f.properties.code}`} className="cg-map-outline cg-map-on" d={provDrawn.fills[i]} />
                : null,
            )}
            {provDrawn && hoverCode && provinces.map((f, i) =>
              f.properties.code === hoverCode && provDrawn.fills[i]
                ? <path key={`hv-${f.properties.code}`} className="cg-map-outline cg-map-hover" d={provDrawn.fills[i]} />
                : null,
            )}

            {/* 행정 지도명 (시도 · 주변국 통합 우선 회피 · 축소 생략 · 화면 px 일정 크기 유지) */}
            {areaLabels.map((a) => (
              <text
                key={`lbl-${a.code}`}
                x={a.c[0]}
                y={a.c[1]}
                className={`cg-map-label ${a.foreign ? 'cg-map-label-foreign' : ''}`}
                style={{
                  fontSize: `${((a.foreign ? 11.5 : 10.5) * settings.mapFontScale) / viewport.scale}px`,
                  strokeWidth: `${3 / viewport.scale}px`,
                }}
              >
                {a.text}
                {a.count ? (
                  <tspan x={a.c[0]} dy={`${(11 * settings.mapFontScale) / viewport.scale}px`} style={{ fontSize: `${(9 * settings.mapFontScale) / viewport.scale}px` }}>
                    {a.count}
                  </tspan>
                ) : null}
              </text>
            ))}

            {/* 배경 코스들 */}
            {(overlayTracks ?? []).map((tr) =>
              tr.segments.map((seg, si) => (
                <path
                  key={`bg-${tr.id}-${si}`}
                  className={s.bgTrack}
                  d={toPath(seg, 1.5)}
                  onMouseEnter={() => setHoverInfo(tr.name)}
                  onMouseLeave={() => setHoverInfo(null)}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onClickOverlayTrack?.(tr.id);
                  }}
                />
              )),
            )}

            {/* 활성 트랙 */}
            {(activeSegments ?? []).map((seg, i) => (
              <g key={`act-${i}`}>
                <path className="cg-map-seg-case" d={toPath(seg)} />
                <path className="cg-map-seg" d={toPath(seg)} />
              </g>
            ))}

            {/* 재생 지나온 구간 */}
            {moverPt && flatActive.length >= 2 && (
              <path
                className="cg-map-seg is-now"
                d={toPath(flatActive.slice(0, Math.max(2, Math.floor(playRatio * (flatActive.length - 1)) + 1)))}
              />
            )}

            {/* 실시간 GPS 녹화 선 */}
            {recordingPoints && recordingPoints.length >= 2 && (
              <path className={s.recLine} d={toPath(recordingPoints.map((p) => [p.lng, p.lat]))} />
            )}

            {/* 출발 · 도착 · 경유지 점 */}
            {flatActive.length >= 1 && (() => {
              const [sx, sy] = toXY([flatActive[0][0], flatActive[0][1]]);
              const [ex, ey] = toXY([flatActive[flatActive.length - 1][0], flatActive[flatActive.length - 1][1]]);
              return (
                <>
                  <circle cx={sx} cy={sy} r={rUnit} className={s.pinStart} />
                  {flatActive.length >= 2 && <circle cx={ex} cy={ey} r={rUnit} className={s.pinEnd} />}
                </>
              );
            })()}
            {(activeWaypoints ?? []).map((w, i) => {
              const [wx, wy] = toXY([w.lng, w.lat]);
              return <circle key={`wpt-${i}`} cx={wx} cy={wy} r={rUnit * 0.8} className={s.pinWpt} />;
            })}

            {/* 재생 움직이는 점 */}
            {moverPt && (() => {
              const [mx, my] = toXY([moverPt[0], moverPt[1]]);
              return <circle cx={mx} cy={my} r={rUnit * 1.2} className="cg-map-mover" />;
            })()}

            {/* 내 위치 (파란 점 + 정확도 반경) */}
            {myLoc && (() => {
              const [lx, ly] = toXY([myLoc.lng, myLoc.lat]);
              const accDeg = Math.min(0.05, Math.max(0.0005, (myLoc.accuracy || 30) / 111320));
              return (
                <g>
                  <circle cx={lx} cy={ly} r={Math.max(rUnit * 2, accDeg)} className={s.myLocPulse} />
                  <circle cx={lx} cy={ly} r={rUnit} className={s.myLocDot} />
                </g>
              );
            })()}
          </svg>
        ) : (
          <div ref={leafletHostRef} className={`cg-map-api ${locked ? 'is-locked' : ''}`} />
        )}

        {settings.mapMode === 'region' && !provinces.length && (
          <div className={s.loading}>{geoErr || '행정구역 지도를 불러오는 중…'}</div>
        )}

        {hoverInfo && <div className="cg-map-tip">{hoverInfo}</div>}

        {settings.mapShowLegend && (
          <div className={`cg-map-corner ${s.hideMobile}`}>
            <div className="cg-map-legend">
              {activeSegments?.length ? (
                <>
                  <div className="cg-map-legend-row"><span className="cg-map-swatch" style={{ background: 'var(--accent)' }} /><span>코스 경로 · 출발</span></div>
                  <div className="cg-map-legend-row"><span className="cg-map-swatch" style={{ background: 'var(--alert)' }} /><span>도착 · 재생/녹화</span></div>
                </>
              ) : (
                <>
                  <div className="cg-map-legend-row"><span className="cg-map-swatch" style={{ background: 'var(--sunken)' }} /><span>0코스</span></div>
                  <div className="cg-map-legend-row"><span className="cg-map-swatch" style={{ background: 'color-mix(in srgb, var(--accent) 45%, var(--surface))' }} /><span>시도별 코스 밀도</span></div>
                </>
              )}
            </div>
          </div>
        )}

        {lockHint && (
          <div className="cg-map-toast-slot" role="status">
            <div className="cg-map-toast">
              <span>지도가 잠겨 있습니다</span>
              <button type="button" className="cg-map-toast-btn" onClick={() => { setLocked(false); setLockHint(false); }}>
                해제
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
