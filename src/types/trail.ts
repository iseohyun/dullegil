import type { ByosEnvelope } from '../services/byos';
import type { TrackPoint, TrailKind, TrailWaypoint } from '../services/trail-store';

/**
 * SH BYOS 둘레길 · 사용자 트랙 도메인 데이터 (spec: "sh-byos/1.0", kind: "trail", 확장자 .trail.json).
 * - 사용자가 지도에서 직접 그리거나, GPX 가져오기, 공식 코스 복제(Fork), 실시간 GPS 녹화로 생성한다.
 * - Base64 이미지는 넣지 않는다(assets/ 분리 원칙).
 */
export interface UserTrailData {
  kind: TrailKind;
  originCourseId?: string;
  originRouteName?: string;
  regionCode?: string;
  sigun?: string;
  level?: 1 | 2 | 3;
  cycle?: string;
  walkedDate?: string; // YYYY-MM-DD (1년 잔디 HistoryGraph 표시 기준일)
  distanceKm: number;
  durationMin?: number;
  eleMin?: number;
  eleMax?: number;
  eleGainM?: number;
  eleLossM?: number;
  bbox?: [number, number, number, number];
  summary?: string;
  memo?: string; // 공유 시 scope.memo로 제어 가능
  segments: TrackPoint[][];
  waypoints?: TrailWaypoint[];
  recordedAt?: string;
  sourceMethod?: 'draw' | 'gpx' | 'fork' | 'gps';
}

export type UserTrailDoc = ByosEnvelope<UserTrailData>;

export interface UserTrailSummary {
  id: string;
  title: string;
  kind: TrailKind;
  regionCode?: string;
  distanceKm: number;
  walkedDate?: string;
  rev: number;
  updatedAt: string;
  linkedStatus?: 'linked' | 'update-available' | 'broken';
  sourceMethod?: UserTrailData['sourceMethod'];
}

export interface TrailShareScope {
  memo: boolean;
  waypoints: boolean;
  walkedDate: boolean;
}

export interface GpsPoint {
  lat: number;
  lng: number;
  ele?: number;
  accuracy: number;
  timestamp: number;
}
