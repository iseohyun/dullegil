import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { TrailMapCard } from './TrailMapCard';
import { ElevationChart } from './ElevationChart';
import { useSettings } from '../services/settings';
import { trailStore } from '../services/trail';
import { downloadGpxFile } from '../services/gpx';
import { openInMapApp } from '../services/mapApp';
import { provinceShort } from '../constants/regions';
import type { CourseTrackGeometry, TrailCourse, TrailRoute } from '../services/trail-store';
import { showToast } from '../services/toast';
import s from './Detail.module.css';

interface Props {
  course: TrailCourse;
  route?: TrailRoute;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onFork: (course: TrailCourse, geom: CourseTrackGeometry | null, routeName?: string) => void;
}

const LEVEL_TXT: Record<number, string> = { 1: '하', 2: '중', 3: '상' };

export function CourseDetailView({ course, route, canPrev, canNext, onPrev, onNext, onFork }: Props) {
  const { settings } = useSettings();
  const [geom, setGeom] = useState<CourseTrackGeometry | null>(null);
  const [cached, setCached] = useState(false);

  useEffect(() => {
    let alive = true;
    setGeom(null);
    if (!course.trackPack) return;
    trailStore()
      .tracks('kr', course.trackPack)
      .then((pack) => {
        if (!alive) return;
        setGeom(pack?.tracks?.[course.id] ?? null);
      })
      .catch(() => {});
    trailStore()
      .cachedRegions('kr')
      .then((list) => { if (alive) setCached(list.includes(course.regionCode)); })
      .catch(() => {});
    return () => { alive = false; };
  }, [course.id, course.trackPack, course.regionCode]);

  const startCoord = geom?.segments?.[0]?.[0] || course.start;

  const saveRegionOffline = async () => {
    try {
      trailStore().want([{ country: 'kr', tracks: [course.regionCode] }]);
      await trailStore().downloadNow();
      setCached(true);
      showToast(`${provinceShort(course.regionCode)} 지역 트랙을 기기에 오프라인 저장했습니다`);
    } catch {
      showToast('오프라인 저장 중 오류가 발생했습니다');
    }
  };

  return (
    <div className={s.wrap}>
      <TrailMapCard
        title={course.name}
        canPrev={canPrev}
        canNext={canNext}
        onPrev={onPrev}
        onNext={onNext}
        activeSegments={geom?.segments}
        activeWaypoints={geom?.waypoints}
        activeBbox={course.bbox}
      />

      <div className={s.metaRow}>
        <span className={`${s.pill} ${s.accent}`}>{course.kind === 'bike' ? '자전거길' : '걷기길'}</span>
        {route && <span className={s.pill}>{route.name}</span>}
        <span className={s.pill}>{course.sigun || provinceShort(course.regionCode)}</span>
        <span className={s.pill}>{course.distanceKm} km</span>
        {course.durationMin ? <span className={s.pill}>약 {Math.floor(course.durationMin / 60)}시간 {course.durationMin % 60}분</span> : null}
        {course.level ? <span className={s.pill}>난이도 {LEVEL_TXT[course.level] || course.level}</span> : null}
        {course.cycle && <span className={s.pill}>{course.cycle}</span>}
        <span className={s.pill}>{cached ? '오프라인 저장됨' : '온라인 전용'}</span>
      </div>

      <div className={s.actions}>
        <button type="button" className={s.btnPrimary} onClick={() => onFork(course, geom, route?.name)}>
          <Icon name="i-fork" size={14} />
          내 트랙으로 복제 (BYOS)
        </button>
        {geom?.segments?.length ? (
          <button type="button" className={s.btnSub} onClick={() => downloadGpxFile(course.name, geom.segments, geom.waypoints)}>
            <Icon name="i-download" size={14} />
            GPX 다운로드
          </button>
        ) : null}
        {startCoord && (
          <button type="button" className={s.btnSub} onClick={() => openInMapApp(settings.mapApp, startCoord[1], startCoord[0], course.name)}>
            <Icon name="i-pin" size={14} />
            들머리 지도 앱 열기
          </button>
        )}
        {!cached && course.trackPack && (
          <button type="button" className={s.btnSub} onClick={() => void saveRegionOffline()}>
            <Icon name="i-download" size={14} />
            이 지역 오프라인 저장
          </button>
        )}
      </div>

      {geom?.segments?.length ? (
        <ElevationChart
          segments={geom.segments}
          eleMin={geom.eleMin ?? course.eleMin}
          eleMax={geom.eleMax ?? course.eleMax}
          eleGainM={geom.eleGainM ?? course.eleGainM}
          eleLossM={geom.eleLossM ?? course.eleLossM}
        />
      ) : null}

      {course.summary && (
        <section className={s.section}>
          <h3 className={s.secTitle}>코스 개요</h3>
          <pre className={s.pre}>{course.summary}</pre>
        </section>
      )}
      {course.contents && (
        <section className={s.section}>
          <h3 className={s.secTitle}>상세 설명</h3>
          <pre className={s.pre}>{course.contents}</pre>
        </section>
      )}
      {course.tourInfo && (
        <section className={s.section}>
          <h3 className={s.secTitle}>관광 포인트</h3>
          <pre className={s.pre}>{course.tourInfo}</pre>
        </section>
      )}
      {course.travelerInfo && (
        <section className={s.section}>
          <h3 className={s.secTitle}>여행자 정보</h3>
          <pre className={s.pre}>{course.travelerInfo}</pre>
        </section>
      )}
    </div>
  );
}
