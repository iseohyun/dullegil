/**
 * trail-store.js의 TypeScript 타입 (c:\git\trail\client\trail-store.js 원본 복사본).
 */
import type { GeoConnection, PrefetchMode, PrefetchPolicy } from './geo-store';

export interface TrailCatalogCountry {
  name: string;
  nameEn?: string;
  status: 'ready' | 'none';
  manifest?: string;
  ver?: string;
  hash?: string;
  files?: number;
  bytes?: number;
  gz?: number;
  core?: { files: number; bytes: number; gz: number };
  lazy?: { files: number; bytes: number; gz: number };
  categories?: string[];
  sources?: string[];
}

export interface TrailCatalog {
  format: number;
  ver: string;
  title?: string;
  sources: Record<string, { name: string; version?: string; license?: string; attribution?: string; home?: string; status?: string }>;
  countries: Record<string, TrailCatalogCountry>;
}

export type TrailKind = 'walk' | 'bike';

export interface TrailRoute {
  id: string;
  source: string;
  kind: TrailKind;
  name: string;
  summary?: string;
  description?: string;
  courseCount: number;
  totalKm: number;
  regions: string[];
  bbox?: [number, number, number, number] | null;
  updatedAt?: string | null;
}

export interface TrailCourse {
  id: string;
  routeId: string | null;
  source: string;
  kind: TrailKind;
  name: string;
  regionCode: string;
  sigun: string;
  distanceKm: number;
  durationMin?: number;
  level?: number;
  cycle?: string | null;
  hasTrack: boolean;
  trackPack: string | null;
  start?: [number, number];
  end?: [number, number];
  bbox?: [number, number, number, number];
  eleMin?: number;
  eleMax?: number;
  eleGainM?: number;
  eleLossM?: number;
  summary?: string;
  contents?: string;
  tourInfo?: string;
  travelerInfo?: string;
  updatedAt?: string | null;
}

export interface TrailWaypoint {
  lng: number;
  lat: number;
  ele?: number;
  name?: string;
  memo?: string;
}

export type TrackPoint = [number, number] | [number, number, number];

export interface CourseTrackGeometry {
  segments: TrackPoint[][];
  waypoints?: TrailWaypoint[];
  lengthKm: number;
  eleMin?: number;
  eleMax?: number;
  eleGainM?: number;
  eleLossM?: number;
}

export interface TrailTrackPack {
  v: number;
  code: string;
  name: string;
  short: string;
  builtAt: string;
  count: number;
  pointCount: number;
  tracks: Record<string, CourseTrackGeometry>;
}

export interface TrailTrackIndex {
  v: number;
  builtAt: string;
  regionCount: number;
  totalTracks: number;
  totalPoints: number;
  regions: Array<{ code: string; name: string; short: string; count: number; pointCount: number; bytes: number; gz: number }>;
}

export interface TrailWant {
  country: string;
  allTracks?: boolean;
  tracks?: string[];
  categories?: string[];
  files?: string[];
}

export interface TrailStoreOptions {
  base: string;
  getMode?: () => PrefetchMode;
  cacheName?: string;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  cachesImpl?: Pick<CacheStorage, 'open' | 'delete'>;
  connection?: GeoConnection;
  pc?: boolean;
  catalogMaxAgeMs?: number;
  retryAfterMs?: number;
  memoryMaxBytes?: number;
  onlineTarget?: { addEventListener?: (type: 'online', listener: () => void) => void } | null;
  onChange?: (event: { type: string; [key: string]: unknown }) => void;
}

export interface TrailStore {
  catalog(options?: { force?: boolean }): Promise<TrailCatalog>;
  country(cc: string, relPath: string): Promise<unknown>;
  routes(cc?: string): Promise<{ v: number; builtAt: string; count: number; walkCount: number; bikeCount: number; routes: TrailRoute[] }>;
  courses(cc?: string): Promise<{ v: number; builtAt: string; count: number; walkCount: number; bikeCount: number; trackCount: number; courses: TrailCourse[] }>;
  trackIndex(cc?: string): Promise<TrailTrackIndex>;
  tracks(cc?: string, regionCode?: string): Promise<TrailTrackPack | null>;
  cachedRegions(cc?: string): Promise<string[]>;
  want(list: TrailWant | TrailWant[]): void;
  plan(): Promise<Array<{ path: string; hash: string; bytes: number; gz?: number }>>;
  prefetchState(): Promise<PrefetchPolicy & { running: boolean; forced: boolean; progress: { done: number; total: number; bytes: number; errors: string[] }; pending: { files: number; bytes: number; gz: number } }>;
  downloadNow(): Promise<{ done: number; left: number | null; reason?: string; errors?: string[] }>;
  run(options?: { force?: boolean }): Promise<{ done: number; left: number | null; reason?: string; errors?: string[] }>;
  stop(): void;
  usage(): Promise<Array<{ key: string; name: string; files: number; bytes: number }>>;
  remove(key: string): Promise<number>;
  clear(): Promise<boolean>;
  policy(): PrefetchPolicy;
}

export const CACHE_NAME: string;
export class TrailNotReady extends Error {
  constructor(country: string);
  code: 'not-ready';
  country: string;
}
export function createTrailStore(options: TrailStoreOptions): TrailStore;
