import { createGeoStore, type GeoStore, type GeoStoreOptions, type PrefetchMode } from './geo-store';

export interface GeoFeature {
  properties: {
    code: string;
    name: string;
    shortName?: string;
    parent?: string;
    level?: number;
    center: [number, number];
    bbox: [number, number, number, number];
  };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] };
}

export const PROVINCES_GEO = 'kr/1';
export const GEO_BASE = 'https://iseohyun.github.io/geo/';
export const KOREA_GEO_CREDIT = '행정구역: 통계청 SGIS(공공누리 제1유형) · 가공 vuski/admdongkor(CC BY 4.0)';

type GeoCaches = NonNullable<GeoStoreOptions['cachesImpl']>;

export function memoryCacheStorage(): GeoCaches {
  const stores = new Map<string, Map<string, { body: ArrayBuffer; headers: [string, string][] }>>();
  const urlOf = (r: RequestInfo | URL) => (typeof r === 'string' ? r : r instanceof URL ? r.href : r.url);
  return {
    async open(name: string) {
      let s = stores.get(name);
      if (!s) stores.set(name, (s = new Map()));
      const m = s;
      const cache = {
        async match(r: RequestInfo | URL) {
          const hit = m.get(urlOf(r));
          return hit ? new Response(hit.body, { headers: hit.headers }) : undefined;
        },
        async put(r: RequestInfo | URL, res: Response) {
          m.set(urlOf(r), { body: await res.arrayBuffer(), headers: [...res.headers] });
        },
        async keys() { return [...m.keys()].map((url) => new Request(url)); },
        async delete(r: RequestInfo | URL) { return m.delete(urlOf(r)); },
      };
      return cache as unknown as Cache;
    },
    async delete(name: string) { return stores.delete(name); },
  };
}

export function safeCacheStorage(real: GeoCaches | undefined): GeoCaches {
  const memory = memoryCacheStorage();
  let broken = !real;
  const guard = (c: Cache) =>
    ({
      match: c.match.bind(c),
      keys: c.keys.bind(c),
      delete: c.delete.bind(c),
      put: (r: RequestInfo | URL, res: Response) =>
        c.put(r, res).catch((err: unknown) => console.warn('[dullegil] 캐시 저장 건너뜀', err)),
    }) as unknown as Cache;
  return {
    async open(name: string) {
      if (!broken) {
        try { return guard(await real!.open(name)); } catch (err) {
          broken = true;
          console.warn('[dullegil] Cache Storage 불가, 메모리 폴백 사용', err);
        }
      }
      return memory.open(name);
    },
    async delete(name: string) {
      const inMem = await memory.delete(name);
      if (broken) return inMem;
      return real!.delete(name).catch(() => inMem);
    },
  };
}

const prefetchHooks: { getMode: () => PrefetchMode; onChange: NonNullable<GeoStoreOptions['onChange']> } = {
  getMode: () => 'wifi',
  onChange: () => {},
};
export const connectGeoPrefetch = (hooks: Partial<typeof prefetchHooks>) => void Object.assign(prefetchHooks, hooks);

let store: GeoStore | null = null;
export const geoStore = (): GeoStore =>
  (store ??= createGeoStore({
    base: GEO_BASE,
    getMode: () => prefetchHooks.getMode(),
    onChange: (e) => prefetchHooks.onChange(e),
    cachesImpl: safeCacheStorage(typeof caches === 'undefined' ? undefined : caches),
  }));

export function loadKoreaProvinces(): Promise<GeoFeature[]> {
  return geoStore()
    .admin('kr', { level: 1, lod: 'detail' })
    .then((g) => {
      if (!g) throw new Error('국내 시도 경계 자료가 없습니다');
      return g.features as GeoFeature[];
    });
}

/**
 * 세계지도 자세한 판(world/countries.json, lod: 'detail'):
 * - rules/map-data.md 「세계지도」: 화면 폭 60° 미만(한국 둘레 포함)에서는 반드시 자세한 판을 사용한다.
 * - 북한 · 한국 군사분계선이 kr/provinces.json 북쪽 선 322점으로 일치되어 있어 육지 사이 바다 틈이 생기지 않는다.
 */
export const WORLD_LOD = 'detail' as const;

export function loadWorld(): Promise<GeoFeature[]> {
  return geoStore().world(WORLD_LOD).then((g) => g.features as GeoFeature[]);
}

export function polygonsOf(f: GeoFeature): number[][][][] {
  return (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
}

/** 점(x, y)이 고리 안에 드는지(짝홀 규칙) */
export function inRing(x: number, y: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 점(경도 x, 위도 y)이 행정구역 안에 드는지 */
export function contains(f: GeoFeature, x: number, y: number) {
  const [x0, y0, x1, y1] = f.properties.bbox;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  return polygonsOf(f).some((poly) => inRing(x, y, poly[0]) && !poly.slice(1).some((hole) => inRing(x, y, hole)));
}

/** 고리를 사각형 [서, 남, 동, 북] 안으로 자른다(Sutherland–Hodgman) */
export function clipRing(ring: number[][], [w, s, e, n]: number[]): number[][] {
  type Side = [(p: number[]) => boolean, (a: number[], b: number[]) => number[]];
  const sides: Side[] = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((w - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((e - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((s - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((n - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), n]],
  ];
  let pts = ring;
  for (const [inside, cut] of sides) {
    const out: number[][] = [];
    pts.forEach((cur, i) => {
      const prev = pts[(i + pts.length - 1) % pts.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cut(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cut(prev, cur));
    });
    pts = out;
    if (!pts.length) break;
  }
  return pts;
}

export interface RoadTileData {
  v: number;
  n: number[];
  e: number[];
}

export async function loadRoadTiles(bbox: [number, number, number, number]): Promise<Array<{ cell: string; data: RoadTileData }>> {
  const res = await geoStore().roads(bbox);
  const out: Array<{ cell: string; data: RoadTileData }> = [];
  for (const item of res) {
    if ('data' in item && item.data) out.push({ cell: item.cell, data: item.data as RoadTileData });
  }
  return out;
}
