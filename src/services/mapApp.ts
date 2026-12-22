import type { MapAppKind } from './settings';

export function openInMapApp(app: MapAppKind, lat: number, lng: number, name = '둘레길') {
  const q = encodeURIComponent(name);
  const isAndroid = /Android/i.test(navigator.userAgent);
  let url = '';
  if (app === 'naver') {
    url = isAndroid
      ? `intent://place?lat=${lat}&lng=${lng}&name=${q}&appname=dullegil#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;end`
      : `https://map.naver.com/p/search/${q}?c=15.00,0,0,0,dh`;
  } else if (app === 'kakao') {
    url = `https://map.kakao.com/link/map/${q},${lat},${lng}`;
  } else if (app === 'apple') {
    url = `https://maps.apple.com/?ll=${lat},${lng}&q=${q}`;
  } else {
    url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
