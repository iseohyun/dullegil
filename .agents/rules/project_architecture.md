# dullegil 프로젝트 아키텍처 규칙

## 기술 구성
- React 18 + Vite 5 + TypeScript + Leaflet. 서버 없는 정적 웹앱(GitHub Pages, 상대 경로 빌드 `base: './'`).
- 지도는 **SVG 행정구역 보기(`RegionMap`)**와 **Leaflet + OpenStreetMap(`TrailLeafletMap`)** 이중 레이어로 동작하며, 전환 시 중심 좌표와 축척을 양방향 동기화한다(`zoomSnap: 0`).
- **정적 자료 저장소 연계 (오프라인 우선)**:
  - 행정경계 · 세계지도 · 큰길: `iseohyun/geo` (`services/geo-store.js`, Cache Storage `geo-v1`)
  - 둘레길 · 걷기길 · 자전거길 트랙: `iseohyun/trail` (`services/trail-store.js`, Cache Storage `trail-v1`)
  - Wi-Fi 등에서 행정지도 · 도로정보 · 둘레길 트랙을 미리 받아(`mapPrefetch`: `wifi` | `always` | `never` | `null`), 데이터 연결이 끊긴 현장에서도 앱 셸(`public/sw.js`) + `geo-v1` + `trail-v1` + 내 BYOS 트랙(`IndexedDB`)으로 오프라인 이용 가능.
- **사용자 트랙 생성 · 편집 · 기록 · 공유 (SH BYOS 표준 `sh-byos/1.0`)**:
  - `kind: "trail"`, 이중 확장자 `.trail.json`, 로컬 `IndexedDB` (`sh-byos-dullegil-v1`) 우선 저장 + Google Drive(`drive.file`, `iseohyun-data/trails/`) 연동 지원.
  - 공유 서랍은 Common GUI `share-sheet-owner-and-mode` 표준(`공유방식`: `링크` `#s/gd/` · `#s/url/` / `파일복사` `.trail.json` · `.gpx` · `#s/z/`)을 따른다.
- **GPS 위치 추적 어댑터 추상화 (`services/locationTracker.ts`)**:
  - 웹앱은 `WebLocationAdapter`(`navigator.geolocation` + `WakeLock`)를 사용하며, 향후 Capacitor 네이티브 백그라운드 GPS 확장 시 어댑터만 교체하도록 인터페이스를 분리한다.

## CSS 스타일링 정책
- **컴포넌트별 모듈형 CSS(CSS Modules)**: 컴포넌트마다 `이름.module.css`를 둔다.
- 전역 CSS는 `main.tsx`에서 `tokens.css` → `shell.css` → `theme-icon.css` → `map.css` (Common GUI 표준 원본 무수정 복사) → `app-tokens.css` → `base.css` 순으로 불러온다.
- 컴포넌트는 색 값을 직접 쓰지 않고 역할 토큰(`--bg`, `--fg`, `--accent`, `--surface`, `--line` 등)만 사용한다.

## 버전 관리와 캐시 버스팅
- `src/version.ts` 한 파일에서 `SEMVER`(사용자 승인 시에만 변경)와 `BUILD_TAG`(`YYYYMMDDvN`, 빌드 시 자동 갱신)를 관리한다.
- `vite.config.ts`가 `BUILD_TAG`를 번들 파일 이름에 넣어 배포 즉시 강제 새로고침 없이 새 번들을 받도록 한다.

## 화면 및 적합성
- WebApp Common GUI(`v0.7.0` + 2026-12-22 최신)와 **Plans 계열(`v0.3.0`)**을 따른다. 기록은 `.agents/rules/common-gui.md`.
- 폭 기준은 `src/constants/breakpoints.ts`의 `BP` 한 곳(`phone: 600`, `full: 1280`, `homeSide: 900`).
- 커밋/배포 전 `npm.cmd run build`, `check-app.mjs`, `cg-contract.mjs` 통과를 확인한다.
