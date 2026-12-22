import { BUILD_TAG } from '../version';
import { showToast } from './toast';

const RELOAD_GUARD_KEY = 'dullegil_auto_reloaded_tag';
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const TAG_RE = /assets\/[^"']+-(\d{8}v\d+)-[^"']+\.js/;

let isBusyFn: () => boolean = () => false;
let pendingRemoteTag: string | null = null;

export function setUpdateBusyCheck(fn: () => boolean) {
  isBusyFn = fn;
}

async function fetchRemoteBuildTag(): Promise<string | null> {
  try {
    const res = await fetch(`./index.html?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const html = await res.text();
    const m = TAG_RE.exec(html);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

async function clearAppShellCache() {
  if (typeof caches === 'undefined') return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith('dullegil-')).map((k) => caches.delete(k)));
}

/**
 * Common GUI auto-manual-version-sync:
 * - manual=true: 쿨다운 무시 즉시 확인 → 새 판이면 캐시 정리 후 새로고침, 최신이면 토스트 알림
 * - manual=false: 유휴 화면이면 1회 가드로 자동 새로고침, 작업 중이면 대기 후 종료 시 반영
 */
export async function checkForUpdate({ manual = false } = {}): Promise<'latest' | 'updated' | 'pending' | 'offline'> {
  const remote = await fetchRemoteBuildTag();
  if (!remote) {
    if (manual) showToast('오프라인 상태이거나 개발 서버입니다.');
    return 'offline';
  }
  if (remote === BUILD_TAG) {
    if (manual) showToast('이미 최신 버전입니다');
    return 'latest';
  }
  if (manual) {
    showToast(`새 버전(${remote})을 적용합니다…`);
    await clearAppShellCache();
    window.location.reload();
    return 'updated';
  }
  if (isBusyFn()) {
    pendingRemoteTag = remote;
    return 'pending';
  }
  if (sessionStorage.getItem(RELOAD_GUARD_KEY) === remote) {
    return 'pending';
  }
  sessionStorage.setItem(RELOAD_GUARD_KEY, remote);
  await clearAppShellCache();
  window.location.reload();
  return 'updated';
}

export function flushPendingUpdate() {
  if (pendingRemoteTag && !isBusyFn()) {
    const tag = pendingRemoteTag;
    pendingRemoteTag = null;
    if (sessionStorage.getItem(RELOAD_GUARD_KEY) !== tag) {
      sessionStorage.setItem(RELOAD_GUARD_KEY, tag);
      void clearAppShellCache().then(() => window.location.reload());
    }
  }
}

export function startAutoUpdateWatcher() {
  void checkForUpdate({ manual: false });
  const onVis = () => {
    if (document.visibilityState === 'visible') void checkForUpdate({ manual: false });
  };
  document.addEventListener('visibilitychange', onVis);
  const timer = window.setInterval(() => void checkForUpdate({ manual: false }), CHECK_INTERVAL_MS);
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    window.clearInterval(timer);
  };
}
