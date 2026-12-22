import { createTrailStore, type TrailStore, type TrailStoreOptions } from './trail-store';
import type { PrefetchMode } from './geo-store';
import { safeCacheStorage } from './geo';
import { DEFAULT_TRAIL_BASE } from './settings';

const prefetchHooks: { getMode: () => PrefetchMode; onChange: NonNullable<TrailStoreOptions['onChange']> } = {
  getMode: () => 'wifi',
  onChange: () => {},
};

export const connectTrailPrefetch = (hooks: Partial<typeof prefetchHooks>) => void Object.assign(prefetchHooks, hooks);

let currentBase = DEFAULT_TRAIL_BASE;
let store: TrailStore | null = null;

export function setTrailBase(base: string) {
  const next = (base || DEFAULT_TRAIL_BASE).trim().replace(/\/?$/, '/');
  if (next !== currentBase) {
    currentBase = next;
    store = null;
  }
}

export function getTrailBase() {
  return currentBase;
}

export function trailStore(): TrailStore {
  return (store ??= createTrailStore({
    base: currentBase,
    getMode: () => prefetchHooks.getMode(),
    onChange: (e) => prefetchHooks.onChange(e),
    cachesImpl: safeCacheStorage(typeof caches === 'undefined' ? undefined : caches),
  }));
}

/**
 * 기본 저장소(https://iseohyun.github.io/trail/) 접속을 먼저 시도하고,
 * 아직 GitHub Pages 배포 전 로컬 개발/미리보기 환경이면 이웃 로컬 저장소(/trail-local/ 또는 localhost:8792)로 자동 폴백한다.
 */
export async function resolveTrailStore(): Promise<TrailStore> {
  try {
    await trailStore().catalog();
    return trailStore();
  } catch (err) {
    if (currentBase !== DEFAULT_TRAIL_BASE || typeof window === 'undefined') throw err;
    const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
    const candidates = isLocalHost
      ? [new URL('./trail-local/', window.location.href).href, 'http://localhost:8792/']
      : [];
    for (const cand of candidates) {
      try {
        const res = await fetch(`${cand}catalog.json`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.countries?.kr?.status === 'ready') {
            setTrailBase(cand);
            await trailStore().catalog({ force: true });
            return trailStore();
          }
        }
      } catch {
        // 다음 후보 시도
      }
    }
    throw err;
  }
}

/**
 * Wi-Fi 등에서 행정지도 · 도로정보 · 둘레길 전체 트랙을 자동으로 미리 받아 오프라인 현장에 대비한다.
 */
export const KOREA_BBOX: [number, number, number, number] = [125.0, 33.0, 130.0, 38.7];
