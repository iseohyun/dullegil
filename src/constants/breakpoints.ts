/**
 * 폭 기준 한 곳 (WebApp Common GUI screen-axis · container-breakpoints).
 * - phone (600px): 모바일 서랍 · 좁은 화면 경계
 * - full (1280px): 전체(레일 + 본문 미는 패널)
 * - homeSide (900px): 본문 상자(@container content) 기준 지도·목록 2단 배치 경계
 */
export const BP = {
  phone: 600,
  full: 1280,
  homeSide: 900,
} as const;
