import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import { TrailMapCard, type OverlayTrack } from './TrailMapCard';
import { HistoryGraph } from './HistoryGraph';
import { useSettings } from '../services/settings';
import { BP } from '../constants/breakpoints';
import { KR_PROVINCES, provinceShort } from '../constants/regions';
import { trailStore } from '../services/trail';
import type { TrailCourse, TrailRoute } from '../services/trail-store';
import type { UserTrailDoc } from '../types/trail';
import { downloadAllOfflineNow, formatBytes, getPrefetchSummary, subscribeOffline, type PrefetchSummary } from '../services/offline';
import { showToast } from '../services/toast';
import s from './HomeView.module.css';

interface Props {
  routes: TrailRoute[];
  courses: TrailCourse[];
  userTrails: UserTrailDoc[];
  officialStatus: 'loading' | 'ready' | 'empty' | 'error';
  routeFilterId?: string | null;
  onSelectCourse: (id: string) => void;
  onSelectUserTrail: (id: string) => void;
  onNewTrail: () => void;
  onImportGpx: (file: File) => void;
  onStackedChange: (stacked: boolean) => void;
}

const LEVEL_TXT: Record<number, string> = { 1: '하', 2: '중', 3: '상' };

export function HomeView({
  routes,
  courses,
  userTrails,
  officialStatus,
  routeFilterId,
  onSelectCourse,
  onSelectUserTrail,
  onNewTrail,
  onImportGpx,
  onStackedChange,
}: Props) {
  const { settings } = useSettings();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [kindFilter, setKindFilter] = useState<'all' | 'walk' | 'bike' | 'my'>('all');
  const [levelFilter, setLevelFilter] = useState<number>(0);
  const [regionFilter, setRegionFilter] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(40);
  const [regionTracks, setRegionTracks] = useState<OverlayTrack[]>([]);
  const [prefetch, setPrefetch] = useState<PrefetchSummary | null>(null);

  // 본문 폭(900px) 관찰 → 헤더 「지도 붙이기」 노출 제어
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const isStacked = settings.mapLayout === 'vertical' || (settings.mapLayout === 'auto' && w < BP.homeSide);
      onStackedChange(isStacked);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { ro.disconnect(); onStackedChange(false); };
  }, [settings.mapLayout, onStackedChange]);

  // 오프라인 미리 받기 상태
  useEffect(() => {
    const load = () => void getPrefetchSummary().then(setPrefetch);
    load();
    return subscribeOffline(load);
  }, []);

  // 시도별 코스 수 (지도 밀도용: 지역 필터는 빼고 셈 — Common GUI overview 세는 범위)
  const regionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const q = query.trim().toLowerCase();
    for (const c of courses) {
      if (kindFilter === 'walk' && c.kind !== 'walk') continue;
      if (kindFilter === 'bike' && c.kind !== 'bike') continue;
      if (kindFilter === 'my') continue;
      if (levelFilter && c.level !== levelFilter) continue;
      if (routeFilterId && c.routeId !== routeFilterId) continue;
      if (q && !c.name.toLowerCase().includes(q) && !c.sigun.toLowerCase().includes(q)) continue;
      counts[c.regionCode] = (counts[c.regionCode] ?? 0) + 1;
    }
    if (kindFilter === 'all' || kindFilter === 'my') {
      for (const u of userTrails) {
        if (!u.data.regionCode) continue;
        counts[u.data.regionCode] = (counts[u.data.regionCode] ?? 0) + 1;
      }
    }
    return counts;
  }, [courses, userTrails, kindFilter, levelFilter, routeFilterId, query]);

  // 공식 코스와 내 트랙을 지도에 오버레이 (전국 기본 표시 + 시도/길/종류 필터 반영)
  useEffect(() => {
    let alive = true;
    const myOverlays: OverlayTrack[] = userTrails
      .filter((u) => (!regionFilter || u.data.regionCode === regionFilter) && u.data.segments?.length)
      .slice(0, 40)
      .map((u) => ({ id: `my:${u.id}`, name: u.meta.title, segments: u.data.segments, kind: u.data.kind }));

    if (kindFilter === 'my' || !courses.length) {
      setRegionTracks(myOverlays);
      return;
    }

    const wantedCourses = courses.filter((c) => {
      if (kindFilter === 'walk' && c.kind !== 'walk') return false;
      if (kindFilter === 'bike' && c.kind !== 'bike') return false;
      if (levelFilter && c.level !== levelFilter) return false;
      if (regionFilter && c.regionCode !== regionFilter) return false;
      if (routeFilterId && c.routeId !== routeFilterId) return false;
      return true;
    });
    const wantedIds = new Set(wantedCourses.map((c) => c.id));
    const regionCodes = [...new Set(wantedCourses.map((c) => c.regionCode).filter(Boolean))];
    const courseMap = new Map(wantedCourses.map((c) => [c.id, c]));

    Promise.allSettled(regionCodes.map((rc) => trailStore().tracks('kr', rc)))
      .then((results) => {
        if (!alive) return;
        const list: OverlayTrack[] = [];
        for (const r of results) {
          if (r.status !== 'fulfilled' || !r.value) continue;
          for (const [cid, tr] of Object.entries(r.value.tracks)) {
            if (!wantedIds.has(cid)) continue;
            const c = courseMap.get(cid);
            list.push({ id: `course:${cid}`, name: c?.name || cid, segments: tr.segments, kind: c?.kind });
          }
        }
        setRegionTracks([...list, ...myOverlays]);
      })
      .catch(() => { if (alive) setRegionTracks(myOverlays); });
    return () => { alive = false; };
  }, [regionFilter, routeFilterId, kindFilter, levelFilter, courses, userTrails]);

  const filteredOfficial = useMemo(() => {
    if (kindFilter === 'my') return [];
    const q = query.trim().toLowerCase();
    return courses.filter((c) => {
      if (kindFilter === 'walk' && c.kind !== 'walk') return false;
      if (kindFilter === 'bike' && c.kind !== 'bike') return false;
      if (levelFilter && c.level !== levelFilter) return false;
      if (regionFilter && c.regionCode !== regionFilter) return false;
      if (routeFilterId && c.routeId !== routeFilterId) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.sigun.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [courses, kindFilter, levelFilter, regionFilter, routeFilterId, query]);

  const filteredMy = useMemo(() => {
    if (kindFilter !== 'all' && kindFilter !== 'my') return [];
    const q = query.trim().toLowerCase();
    return userTrails.filter((u) => {
      if (regionFilter && u.data.regionCode !== regionFilter) return false;
      if (q && !u.meta.title.toLowerCase().includes(q) && !(u.data.sigun || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [userTrails, kindFilter, regionFilter, query]);

  const activeRouteName = useMemo(() => routes.find((r) => r.id === routeFilterId)?.name, [routes, routeFilterId]);

  const gridClass = [
    s.topGrid,
    settings.mapLayout === 'split' ? s.split : settings.mapLayout === 'auto' ? s.auto : '',
    settings.mapSplitSide === 'right' ? s.splitRight : '',
  ].filter(Boolean).join(' ');

  const mapNode = (
    <div className={`${s.mapCol} ${settings.mapPinned ? s.pinned : ''}`}>
      <TrailMapCard
        title={activeRouteName || (regionFilter ? `${provinceShort(regionFilter)} 둘레길` : '대한민국 둘레길')}
        regionCounts={regionCounts}
        selectedRegion={regionFilter}
        onSelectRegion={(code) => { setRegionFilter(code); setVisibleLimit(40); }}
        overlayTracks={regionTracks}
        onClickOverlayTrack={(key) => {
          if (key.startsWith('my:')) onSelectUserTrail(key.slice(3));
          else if (key.startsWith('course:')) onSelectCourse(key.slice(7));
        }}
        pinned={settings.mapPinned}
      />
    </div>
  );

  const listNode = (
    <div className={s.listCol}>
      {prefetch && prefetch.totalFiles > 0 && !prefetch.running && (
        <div className={s.banner}>
          <span>오프라인 자료 {prefetch.totalFiles}개 (약 {formatBytes(prefetch.totalGz)})를 기기에 미리 저장할 수 있습니다.</span>
          <button
            type="button"
            className={s.subBtn}
            onClick={() => void downloadAllOfflineNow().then(() => showToast('오프라인 자료 다운로드를 마쳤습니다'))}
          >
            지금 받기
          </button>
        </div>
      )}

      <div className={s.toolbar}>
        {([
          { id: 'all', label: '전체' },
          { id: 'walk', label: '걷기길' },
          { id: 'bike', label: '자전거길' },
          { id: 'my', label: `내 트랙 (${userTrails.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            className={`${s.chip} ${kindFilter === t.id ? s.on : ''}`}
            onClick={() => { setKindFilter(t.id); setVisibleLimit(40); }}
          >
            {t.label}
          </button>
        ))}
        <select
          className={s.select}
          value={regionFilter || ''}
          onChange={(e) => { setRegionFilter(e.target.value || null); setVisibleLimit(40); }}
          aria-label="시도 필터"
        >
          <option value="">전국 시도</option>
          {KR_PROVINCES.map((p) => <option key={p.code} value={p.code}>{p.short}</option>)}
        </select>
        <select
          className={s.select}
          value={levelFilter}
          onChange={(e) => setLevelFilter(Number(e.target.value))}
          aria-label="난이도 필터"
        >
          <option value={0}>난이도 전체</option>
          <option value={1}>하</option>
          <option value={2}>중</option>
          <option value={3}>상</option>
        </select>
        <input
          type="search"
          className={s.search}
          placeholder="코스명 · 시군구 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className={s.actionBar}>
        <span className={s.countText}>
          {filteredMy.length + filteredOfficial.length}건
          {regionFilter ? ` · ${provinceShort(regionFilter)}` : ''}
          {activeRouteName ? ` · ${activeRouteName}` : ''}
        </span>
        <div className={s.actBtns}>
          <label className={s.subBtn}>
            <Icon name="i-upload" size={14} />
            GPX 가져오기
            <input
              type="file"
              accept=".gpx,.xml"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) onImportGpx(f);
              }}
            />
          </label>
          <button type="button" className={s.primaryBtn} onClick={onNewTrail}>
            <Icon name="i-plus" size={14} />
            새 트랙
          </button>
        </div>
      </div>

      <div className={`${s.listScroll} ${settings.mapPinned ? s.pinned : ''}`}>
        {filteredMy.map((u) => (
          <button key={`my-${u.id}`} type="button" className={s.rowItem} onClick={() => onSelectUserTrail(u.id)}>
            <div className={s.rowTop}>
              <span className={s.rowTitle}>{u.meta.title}</span>
              <span className={`${s.badge} ${s.byos}`}>BYOS · {u.data.kind === 'bike' ? '자전거' : '걷기'}</span>
            </div>
            <div className={s.rowMeta}>
              <span>{u.data.distanceKm}km</span>
              {u.data.eleGainM !== undefined && <span>+{u.data.eleGainM}m</span>}
              {u.data.sigun && <span>{u.data.sigun}</span>}
              {u.data.walkedDate && <span>{u.data.walkedDate}</span>}
            </div>
          </button>
        ))}

        {filteredOfficial.slice(0, visibleLimit).map((c) => (
          <button key={c.id} type="button" className={s.rowItem} onClick={() => onSelectCourse(c.id)}>
            <div className={s.rowTop}>
              <span className={s.rowTitle}>{c.name}</span>
              <span className={s.badge}>{c.kind === 'bike' ? '자전거' : '걷기'}</span>
            </div>
            <div className={s.rowMeta}>
              <span>{c.sigun || provinceShort(c.regionCode)}</span>
              <span>{c.distanceKm}km</span>
              {c.durationMin ? <span>약 {Math.floor(c.durationMin / 60) ? `${Math.floor(c.durationMin / 60)}시간 ` : ''}{c.durationMin % 60}분</span> : null}
              {c.level ? <span>난이도 {LEVEL_TXT[c.level] || c.level}</span> : null}
              {c.cycle && <span>{c.cycle}</span>}
            </div>
          </button>
        ))}

        {filteredOfficial.length > visibleLimit && (
          <button type="button" className={s.moreBtn} onClick={() => setVisibleLimit((n) => n + 60)}>
            더 보기 ({filteredOfficial.length - visibleLimit}개 남음)
          </button>
        )}

        {!filteredMy.length && !filteredOfficial.length && (
          <div className={s.empty}>
            {officialStatus === 'loading'
              ? '둘레길 자료를 불러오는 중…'
              : officialStatus === 'empty' || officialStatus === 'error'
                ? '아직 정적 둘레길 저장소(trail) 데이터가 배포되지 않았거나 오프라인입니다. 상단 「새 트랙」 또는 「GPX 가져오기」로 바로 시작하거나, 설정에서 로컬 trail 저장소 주소를 지정할 수 있습니다.'
                : '조건에 맞는 둘레길 코스가 없습니다.'}
          </div>
        )}
      </div>
    </div>
  );

  const listFirst = settings.mapLayout === 'vertical' && settings.mapVerticalOrder === 'list-first';
  const swapSplit = settings.mapLayout !== 'vertical' && settings.mapSplitSide === 'right';

  return (
    <div ref={wrapRef} className={s.wrap}>
      <div className={gridClass}>
        {listFirst || swapSplit ? (
          <>
            {listNode}
            {mapNode}
          </>
        ) : (
          <>
            {mapNode}
            {listNode}
          </>
        )}
      </div>

      <HistoryGraph userTrails={userTrails} />
    </div>
  );
}
