type Listener = (msg: string | null) => void;
const listeners = new Set<Listener>();
let timer: number | undefined;

/** Common GUI 토스트: 헤더 오른쪽 아래 1.6초 동안 한 줄로 알림 */
export function showToast(msg: string, ms = 1600) {
  window.clearTimeout(timer);
  listeners.forEach((fn) => fn(msg));
  timer = window.setTimeout(() => listeners.forEach((fn) => fn(null)), ms);
}

export function subscribeToast(fn: Listener) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
