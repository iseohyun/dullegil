# Common GUI 동기화 기록

> 원본: https://iseohyun.com/#/sh-standard/webapp-common-gui/rules/changes.md (계열: `…/series/plans/rules/changes.md`)
> 이 파일은 `common-gui-sync` 절차가 고친다. 「확인한 판」 · 「계열 판」 뒤에 나온 항목만 다음에 묻는다.

- 기준 판(처음 만들 때 따른 판): v0.7.0 (2026-12-21)
- 확인한 판: v0.7.0 (2026-12-22)
- 화면 틀: 씀
- 계열: Plans 계열
- 계열 판: v0.3.0 (2026-12-21)
- 원본: 홈페이지 저장소의 `sh-standard/webapp-common-gui/` (rules/*.md, 공유 파일 manifest.json) · 계열 `series/plans/`

## 이 앱이 표준과 다르게 한 것

| 항목 | 이 앱 | 까닭 |
| :--- | :--- | :--- |
| 사이드바 위치 | Plans 계열 기본값은 오른쪽(`right`). 전체 설정 「레일 위치」로 왼쪽(`left`) · 오른쪽(`right`) 선택 가능 | Plans 계열 기본 오른쪽 + Common `rail-side` 적용 |
| 헤더 탭 | 두지 않음. 홈(지도 · 둘레길 목록 · 1년 걷기 잔디) 한 화면 구성 | Plans 계열 표준 |
| 공유 버튼 | 내 트랙(BYOS) · 공유 트랙 화면에서만 노출(opt-in) | Common `share-opt-in` 적용 |
| 테마 아이콘 크기 | 모든 화면 아이콘만(이름은 `title` · `aria-label`), 6×2 격자 배치 | `plans` 기준 통일 |
| 저장한 지도 자료 | 행정지도(`geo-v1`) · 도로정보(`geo-v1`) + **둘레길 트랙(`trail-v1`)** 3열 표로 관리 | 오프라인 트랙 미리 받기 핵심 기능 |

## Common 항목

| 항목 ID | 판 | 결정 | 날짜 | 메모 |
| :--- | :--- | :--- | :--- | :--- |
| map-world-detail-and-seam | 다음 판(미정) | 적용 | 2026-12-22 | `geo.ts`/`TrailMapCard.tsx`: `world('detail')` + `.cg-map-seam` 국경 ±10km `<mask>` + 소수 4~5자리 정밀도 + 주변국 이름표(`.cg-map-label-foreign`) 적용 |
| map-remote-no-border | 다음 판(미정) | 적용 | 2026-12-22 | `TrailMapCard.tsx`: 표준 `.cg-map-ctl` · `.cg-map-ctl-sep` · `.cg-map-pop-*` · `.cg-map-tb-btn` 적용(리모컨 버튼 border 0) |
| map-remote-my-location | 다음 판(미정) | 적용 | 2026-12-22 | 지도 리모컨 초기화 바로 아래 내 위치(`i-locate`) GPS 토글 + 파란 점·정확도 반경 표시 |
| auto-manual-version-sync | 다음 판(미정) | 적용 | 2026-12-22 | 유휴 자동 새로고침 + 정보 서랍 하단 버전 클릭 수동 확인(`services/update.ts`) |
| rail-settings-active-and-map-sidebar-list-only | 다음 판(미정) | 적용 | 2026-12-22 | 전체 설정 활성 시 레일 `i-gear` 하이라이트 + 사이드바 목록 깔끔 구성 |
| info-rail-default-qna | 다음 판(미정) | 적용 | 2026-12-22 | 레일 정보(`i-info`) 클릭 시 정보 서랍 열기 + 기본 QnA 페이지 표시 |
| opensource-attribution-table-and-transit | 다음 판(미정) | 적용 | 2026-12-22 | 정보 › 사용된 오픈소스 카테고리별 2열 표(`geo` · `trail` · 두루누비 · Leaflet 등) |
| share-sheet-owner-and-mode | 다음 판(미정) | 적용 | 2026-12-22 | 공유 서랍 타이틀 원본 사용자 + 업링크 새로고침/링크끊기, `공유방식`(`링크`/`파일복사`), 100% 폭 하단 `공유`/`취소` |
| settings-drawer-fit-and-footer-link | 다음 판(미정) | 적용 | 2026-12-22 | 설정 서랍 `max-height: calc(100dvh - var(--header-h) - 12px)` + `overflow-y: auto` + 하단 단독 「상세 설정으로 →」 |
| share-sheet-and-byos-settings | 다음 판(미정) | 적용 | 2026-12-22 | BYOS 공유 서랍 + 전체 설정 BYOS 저장소 · BYOS JSON 입출력 |
| map-layout-modes | 다음 판(미정) | 적용 | 2026-12-22 | 세로보기(`map-first`/`list-first`) · 2단 보기(`left`/`right` + 모서리 크기 조절) |
| byos-data-standard | 다음 판(미정) | 적용 | 2026-12-22 | `sh-byos/1.0` `kind: "trail"` Local-First `IndexedDB` + Google Drive `drive.file` 동기화 및 공유 |
| map-titlebar | 다음 판(미정) | 적용 | 2026-12-22 | 지도 카드 상단 `.cg-map-titlebar`(이전/다음 코스 + 현재 코스명), 설정 켜기/끄기 동기화 |
| settings-back-undo-icon | 다음 판(미정) | 적용 | 2026-12-22 | 설정 화면 헤더 `i-gear` 숨김 + `i-undo` 되돌아가기 깜빡임 |
| map-saved-data-table | 다음 판(미정) | 적용 | 2026-12-22 | 나라별 행 × 행정지도 · 도로정보 · 둘레길 트랙 표 + 용량(버전) + 새로고침/삭제 아이콘 |
| map-layer-view-sync | 다음 판(미정) | 적용 | 2026-12-22 | SVG 행정구역도 ↔ Leaflet 거리/위성 지도 중심·축척 양방향 동기화(`zoomSnap: 0`) |
| map-settings-plans-ui | 다음 판(미정) | 적용 | 2026-12-22 | 바다색 스와치 + 240×80 SVG 미리보기 · 미리 받기 세그먼트 · 저장 자료 · 기본 지도 앱 |
| map-zindex-isolation | 다음 판(미정) | 적용 | 2026-12-22 | 공유 `map.css` `isolation: isolate` 격리(내부 `z-index < 60`) |
| map-display-standard | 다음 판(미정) | 적용 | 2026-12-22 | 공유 `map.css` + 표준 리모컨 순서(잠금 · 크게보기 · 초기화 · 내 위치 · 레이어 · 설정 · 재생) |
| year-view-settings | 다음 판(미정) | 적용 | 2026-12-22 | 1년 잔디 요일/월/휴일 표시 설정 + PC 1줄 · 모바일 2줄 |
| share-opt-in | 다음 판(미정) | 적용 | 2026-12-22 | 공유 아이콘은 내 트랙/공유 트랙 화면에서만 노출 |
| menu-mobile-only-and-search-pos | 다음 판(미정) | 적용 | 2026-12-22 | `.cg-menu-btn` 모바일(600px 이하) 전용 노출 |
| drawer-resize-swipe | 다음 판(미정) | 적용 | 2026-12-22 | `.cg-resizer` 드래그 폭 조절 + 좌·우 가장자리 스와이프 |
| rail-top-home | 다음 판(미정) | 적용 | 2026-12-22 | 레일 최상단 앱 대표 아이콘 → 홈 이동 |
| qna-page | 다음 판(미정) | 적용 | 2026-12-22 | Q/A 원형 배지 · 접기/펼치기 · 실시간 검색 |
| no-dup-page-title | 다음 판(미정) | 적용 | 2026-12-22 | 보조 페이지 본문 상단 중복 `<h1>` 제거 |
| settings-sections | 다음 판(미정) | 적용 | 2026-12-22 | 번호·테두리 없는 접기/펼치기 `<details class="set-group">` 섹션 |
| rail-bottom | 다음 판(미정) | 적용 | 2026-12-22 | 레일 아래쪽 설정(`i-gear`) · 로그인(`i-user`) · 정보(`i-info`) 3종 |
| rail-side | 다음 판(미정) | 적용 | 2026-12-22 | 전체 설정 「레일 위치」(왼쪽·오른쪽) + `.cg-shell[data-side]` 연동 |
| series | v0.7.0 | 적용 | 2026-12-22 | Common + Plans 계열 단일 기록 파일 |
| screen-axis | v0.7.0 | 적용 | 2026-12-22 | 세 칸 축 `600` · `1280` (+ 본문 `900`) |
| shared-files | v0.7.0 | 적용 | 2026-12-22 | `tokens.css` · `shell.css` · `theme-icon.css` · `map.css` · `icon-roles.json` · `plans-icon-roles.json` 원본 복사 |
| icon-roles | v0.7.0 | 적용 | 2026-12-22 | 로그인 `i-user`, 설정 `i-gear` |
| rail-icon-only | v0.6.7 | 적용 | 2026-12-22 | 레일 아이콘 전용 + `title`/`aria-label` |
| theme-icon | v0.6.5 | 적용 | 2026-12-22 | 공유 `theme-icon.css` 원본 사용 |
| theme-set-2 | v0.6.4 | 적용 | 2026-12-22 | 12종 필수 테마 + 사용자 테마 세 색 계산 |
| map-data | v0.6.4 | 적용 | 2026-12-22 | `iseohyun/geo` + `iseohyun/trail` 정적 저장소 사용 |
| map-offline | v0.6.0 | 적용 | 2026-12-22 | Wi-Fi 미리 받기 + 오프라인 현장 이용(`sw.js` · `geo-v1` · `trail-v1`) |
| install | v0.5.6 | 적용 | 2026-12-22 | 매니페스트 · 서비스 워커 · 레일 설치 버튼 |

## 계열 항목

| 항목 ID | 판 | 결정 | 날짜 | 메모 |
| :--- | :--- | :--- | :--- | :--- |
| series-plans | v0.3.0 | 적용 | 2026-12-22 | Plans 계열 신규 채택 |
| frame-axis | v0.3.0 | 적용 | 2026-12-22 | 오른쪽 레일/패널 + 세 칸 축 |
| rail-gear | v0.3.0 | 적용 | 2026-12-22 | 레일 톱니 `i-gear` · 계정 `i-user` + `plans-icon-roles.json` |
| home-stack | v0.1.4 | 적용 | 2026-12-22 | 본문 `@container` 900px + 헤더 「지도 붙이기」 |
| map-lock | v0.1.2 | 적용 | 2026-12-22 | 터치 기본 잠금 · PC 기본 해제 · 확대/축소 버튼 없음 |
| no-header-tabs | v0.1.0 | 적용 | 2026-12-22 | 헤더 탭 없음 |
| right-sidebar | v0.1.0 | 적용 | 2026-12-22 | 기본 오른쪽 레일 · 패널 |
| read-edit-mode | v0.1.0 | 적용 | 2026-12-22 | 내 트랙 읽기/편집 모드 전환 |
| two-settings | v0.1.0 | 적용 | 2026-12-22 | 헤더 현재 화면 설정 서랍 + 전체 설정 페이지 |
| share-sheet | v0.1.0 | 적용 | 2026-12-22 | BYOS 공유 서랍 |
| map-app-open | v0.1.0 | 적용 | 2026-12-22 | 네이버 · 카카오 · 구글 지도 앱 열기 |
| timeline-rows | v0.1.0 | 해당 없음 | 2026-12-22 | 일정 타임라인 대신 둘레길 코스 · 경유지 · 고도 프로필 표시 |
