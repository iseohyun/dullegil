import type { GpsPoint } from '../types/trail';

/**
 * 위치 추적 플랫폼 추상화(LocationTracker).
 * - 현재(웹앱): WebLocationAdapter (navigator.geolocation + Screen Wake Lock)
 * - 향후 앱 전환 시: CapacitorLocationAdapter(@capacitor-community/background-geolocation)로 교체해
 *   화면/비즈니스 코드를 수정하지 않고 백그라운드 GPS 추적을 지원한다.
 */
export interface LocationTracker {
  readonly capabilities: { background: boolean; wakeLock: boolean };
  getCurrent(): Promise<GpsPoint>;
  watch(onPoint: (pt: GpsPoint) => void, onError: (msg: string) => void): () => void;
}

class WebLocationAdapter implements LocationTracker {
  readonly capabilities = {
    background: false,
    wakeLock: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
  };

  getCurrent(): Promise<GpsPoint> {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('이 브라우저는 위치 정보를 지원하지 않습니다.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            ele: pos.coords.altitude ?? undefined,
            accuracy: pos.coords.accuracy || 0,
            timestamp: pos.timestamp,
          }),
        (err) =>
          reject(
            new Error(
              err.code === err.PERMISSION_DENIED
                ? '위치 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요.'
                : '현재 위치를 가져오지 못했습니다.',
            ),
          ),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
      );
    });
  }

  watch(onPoint: (pt: GpsPoint) => void, onError: (msg: string) => void): () => void {
    if (!('geolocation' in navigator)) {
      onError('이 브라우저는 위치 추적을 지원하지 않습니다.');
      return () => {};
    }
    let wakeSentinel: { release: () => Promise<void> } | null = null;
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    wl?.request('screen').then((s) => { wakeSentinel = s; }).catch(() => {});

    const watchId = navigator.geolocation.watchPosition(
      (pos) =>
        onPoint({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          ele: pos.coords.altitude ?? undefined,
          accuracy: pos.coords.accuracy || 0,
          timestamp: pos.timestamp,
        }),
      (err) =>
        onError(
          err.code === err.PERMISSION_DENIED
            ? '위치 권한이 거부되었습니다.'
            : 'GPS 신호를 기다리는 중입니다.',
        ),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      wakeSentinel?.release().catch(() => {});
    };
  }
}

export const locationTracker: LocationTracker = new WebLocationAdapter();
