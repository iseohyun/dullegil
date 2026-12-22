import { KOREA_BBOX, connectTrailPrefetch, trailStore } from './trail';
import { connectGeoPrefetch, geoStore } from './geo';
import type { PrefetchMode } from './geo-store';

export interface PrefetchSummary {
  geoPendingFiles: number;
  geoPendingGz: number;
  trailPendingFiles: number;
  trailPendingGz: number;
  totalFiles: number;
  totalGz: number;
  running: boolean;
  auto: boolean;
  offer: boolean;
  ask: boolean;
  reason: string;
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function subscribeOffline(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

let modeGetter: () => PrefetchMode = () => 'wifi';

/**
 * 행정지도(geo-v1) · 도로정보(geo-v1) · 둘레길 트랙(trail-v1) 전체 오프라인 미리 받기를 하나로 연결한다.
 * Wi-Fi 연결 시 자동으로 기기에 받아 두고, 통신 없는 현장에서도 그대로 쓸 수 있게 한다.
 */
export function initOfflinePrefetch(getMode: () => PrefetchMode) {
  modeGetter = getMode;
  connectGeoPrefetch({ getMode: () => modeGetter(), onChange: notify });
  connectTrailPrefetch({ getMode: () => modeGetter(), onChange: notify });

  geoStore().want([
    { world: true },
    { country: 'kr', levels: [1], roads: KOREA_BBOX },
  ]);
  trailStore().want([{ country: 'kr', allTracks: true }]);
}

export async function getPrefetchSummary(): Promise<PrefetchSummary> {
  const [g, t] = await Promise.all([
    geoStore().prefetchState().catch(() => null),
    trailStore().prefetchState().catch(() => null),
  ]);
  const geoFiles = g?.pending.files ?? 0;
  const geoGz = g?.pending.gz ?? 0;
  const trailFiles = t?.pending.files ?? 0;
  const trailGz = t?.pending.gz ?? 0;
  const base = g ?? t ?? { auto: false, offer: false, ask: false, reason: 'offline', running: false };
  return {
    geoPendingFiles: geoFiles,
    geoPendingGz: geoGz,
    trailPendingFiles: trailFiles,
    trailPendingGz: trailGz,
    totalFiles: geoFiles + trailFiles,
    totalGz: geoGz + trailGz,
    running: Boolean(g?.running || t?.running),
    auto: Boolean(base.auto),
    offer: Boolean(base.offer),
    ask: Boolean(base.ask),
    reason: base.reason,
  };
}

/** 지금 바로 행정지도 · 도로 · 둘레길 트랙 전체를 기기에 다운로드한다 */
export async function downloadAllOfflineNow() {
  await Promise.allSettled([geoStore().downloadNow(), trailStore().downloadNow()]);
  notify();
}

export function stopAllOfflineNow() {
  geoStore().stop();
  trailStore().stop();
  notify();
}

export interface SavedDataRow {
  country: string;
  name: string;
  adminBytes: number;
  adminVer?: string;
  roadsBytes: number;
  roadsVer?: string;
  trailBytes: number;
  trailVer?: string;
}

export async function getSavedDataRows(): Promise<SavedDataRow[]> {
  const [gUsage, tUsage, gCat, tCat] = await Promise.all([
    geoStore().usage().catch(() => []),
    trailStore().usage().catch(() => []),
    geoStore().catalog().catch(() => null),
    trailStore().catalog().catch(() => null),
  ]);
  const krAdmin = gUsage.find((u) => u.key === 'kr')?.bytes ?? 0;
  const krRoads = gUsage.find((u) => u.key === 'roads')?.bytes ?? 0;
  const krTrail = tUsage.find((u) => u.key === 'kr')?.bytes ?? 0;
  const worldBytes = gUsage.find((u) => u.key === 'world')?.bytes ?? 0;

  return [
    {
      country: 'kr',
      name: '대한민국',
      adminBytes: krAdmin + worldBytes,
      adminVer: gCat?.countries?.kr?.admin?.ver,
      roadsBytes: krRoads,
      roadsVer: gCat?.roads?.ver,
      trailBytes: krTrail,
      trailVer: tCat?.countries?.kr?.ver,
    },
  ];
}

export function formatBytes(n: number): string {
  if (!n) return '미저장';
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)}MB`;
  if (n >= 1024) return `${Math.round(n / 1024)}KB`;
  return `${n}B`;
}
