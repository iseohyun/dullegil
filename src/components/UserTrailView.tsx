import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { TrailMapCard } from './TrailMapCard';
import { ElevationChart } from './ElevationChart';
import { useSettings } from '../services/settings';
import { KR_PROVINCES, provinceShort } from '../constants/regions';
import { computeTrackMetrics, downloadGpxFile, haversineM, parseGpxXml } from '../services/gpx';
import { openInMapApp } from '../services/mapApp';
import { locationTracker } from '../services/locationTracker';
import { refreshLinkedTrail, saveUserTrail } from '../services/byosTrail';
import type { GpsPoint, UserTrailDoc } from '../types/trail';
import type { TrackPoint } from '../services/trail-store';
import { showToast } from '../services/toast';
import s from './Detail.module.css';

interface Props {
  doc: UserTrailDoc;
  editing: boolean;
  onStopEditing: () => void;
  onSaved: (next: UserTrailDoc) => void;
  onDelete: (id: string) => void;
  onOpenShare: () => void;
  onRecordingStateChange?: (recording: boolean) => void;
}

export function UserTrailView({
  doc,
  editing,
  onStopEditing,
  onSaved,
  onDelete,
  onOpenShare,
  onRecordingStateChange,
}: Props) {
  const { settings } = useSettings();
  const [title, setTitle] = useState(doc.meta.title);
  const [kind, setKind] = useState<'walk' | 'bike'>(doc.data.kind || 'walk');
  const [regionCode, setRegionCode] = useState(doc.data.regionCode || '');
  const [sigun, setSigun] = useState(doc.data.sigun || '');
  const [walkedDate, setWalkedDate] = useState(doc.data.walkedDate || '');
  const [summary, setSummary] = useState(doc.data.summary || '');
  const [memo, setMemo] = useState(doc.data.memo || '');
  const [segments, setSegments] = useState<TrackPoint[][]>(doc.data.segments || []);
  const [waypoints, setWaypoints] = useState(doc.data.waypoints || []);

  // 실시간 GPS 녹화 상태 (LocationTracker 어댑터 사용)
  const [recording, setRecording] = useState(false);
  const [recPts, setRecPts] = useState<GpsPoint[]>([]);
  const stopWatchRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setTitle(doc.meta.title);
    setKind(doc.data.kind || 'walk');
    setRegionCode(doc.data.regionCode || '');
    setSigun(doc.data.sigun || '');
    setWalkedDate(doc.data.walkedDate || '');
    setSummary(doc.data.summary || '');
    setMemo(doc.data.memo || '');
    setSegments(doc.data.segments || []);
    setWaypoints(doc.data.waypoints || []);
  }, [doc]);

  useEffect(() => () => { stopWatchRef.current?.(); }, []);

  const metrics = computeTrackMetrics(segments);
  const startCoord = segments[0]?.[0];

  const handleAddMapPoint = (lng: number, lat: number) => {
    setSegments((prev) => {
      const next = prev.length ? prev.map((seg) => [...seg]) : [[]];
      next[next.length - 1].push([lng, lat]);
      return next;
    });
  };

  const handleUndoPoint = () => {
    setSegments((prev) => {
      if (!prev.length) return prev;
      const next = prev.map((seg) => [...seg]);
      const last = next[next.length - 1];
      last.pop();
      if (!last.length) next.pop();
      return next;
    });
  };

  const handleReplaceGpx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const parsed = parseGpxXml(await f.text());
      if (!parsed.segments.length) {
        showToast('GPX 파일에 경로 좌표가 없습니다');
        return;
      }
      setSegments(parsed.segments);
      if (parsed.waypoints.length) setWaypoints(parsed.waypoints);
      if (parsed.name && title === '새 트랙') setTitle(parsed.name);
      showToast(`GPX 경로(${parsed.metrics.distanceKm}km)를 불러왔습니다`);
    } catch {
      showToast('GPX 파일을 읽지 못했습니다');
    }
  };

  const handleSave = async () => {
    const next = await saveUserTrail({
      ...doc,
      meta: { ...doc.meta, title: title.trim() || '제목 없는 트랙' },
      data: {
        ...doc.data,
        kind,
        regionCode: regionCode || undefined,
        sigun: sigun.trim() || undefined,
        walkedDate: walkedDate || undefined,
        summary: summary.trim() || undefined,
        memo: memo.trim() || undefined,
        segments,
        waypoints,
      },
    });
    onSaved(next);
    onStopEditing();
    showToast('BYOS 트랙을 저장했습니다');
  };

  const startRecording = () => {
    if (recording) return;
    setRecPts([]);
    setRecording(true);
    onRecordingStateChange?.(true);
    showToast('GPS 녹화를 시작했습니다 (화면을 켠 상태로 유지해 주세요)');
    stopWatchRef.current = locationTracker.watch(
      (pt) => {
        setRecPts((prev) => {
          const last = prev[prev.length - 1];
          if (last && haversineM(last.lat, last.lng, pt.lat, pt.lng) < 4) return prev;
          return [...prev, pt];
        });
      },
      (msg) => showToast(msg),
    );
  };

  const stopRecording = async () => {
    stopWatchRef.current?.();
    stopWatchRef.current = null;
    setRecording(false);
    onRecordingStateChange?.(false);
    if (recPts.length < 2) {
      showToast('기록된 GPS 지점이 부족해 저장하지 않았습니다');
      return;
    }
    const newSeg: TrackPoint[] = recPts.map((p) =>
      p.ele !== undefined ? [Math.round(p.lng * 1e5) / 1e5, Math.round(p.lat * 1e5) / 1e5, Math.round(p.ele * 10) / 10] : [Math.round(p.lng * 1e5) / 1e5, Math.round(p.lat * 1e5) / 1e5],
    );
    const merged = [...segments, newSeg];
    const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
    const saved = await saveUserTrail({
      ...doc,
      data: {
        ...doc.data,
        segments: merged,
        walkedDate: walkedDate || todayStr,
        sourceMethod: 'gps',
      },
    });
    setSegments(merged);
    setRecPts([]);
    onSaved(saved);
    showToast(`GPS 경로(${saved.data.distanceKm}km)를 BYOS 트랙에 저장했습니다`);
  };

  const handleDeleteConfirm = () => {
    const typed = window.prompt(`삭제하려면 트랙 제목을 그대로 입력하세요:\n${doc.meta.title}`);
    if (typed === null) return;
    if (typed.trim() !== doc.meta.title.trim()) {
      showToast('제목이 일치하지 않아 삭제를 취소했습니다');
      return;
    }
    onDelete(doc.id);
  };

  const imp = doc.meta.importedFrom;

  return (
    <div className={s.wrap}>
      {imp?.ref && (
        <div className={s.linkBar}>
          <span>
            <Icon name={imp.status === 'broken' ? 'i-unlink' : 'i-link'} size={14} />{' '}
            실시간 링크 연동 중 (v{imp.rev || doc.meta.rev})
            {imp.status === 'broken' ? ' · 원본 만료/삭제됨(내 사본 유지)' : ''}
          </span>
          <button
            type="button"
            className={s.btnSub}
            onClick={async () => {
              const res = await refreshLinkedTrail(doc);
              onSaved(res.doc);
              showToast(res.status === 'updated' ? '원본에서 업데이트했습니다' : res.status === 'latest' ? '최신 상태입니다' : '원본에 연결하지 못했습니다');
            }}
          >
            <Icon name="i-refresh" size={14} />
            업데이트 확인
          </button>
        </div>
      )}

      <TrailMapCard
        title={title}
        activeSegments={segments}
        activeWaypoints={waypoints}
        activeBbox={metrics.bbox || doc.data.bbox}
        recordingPoints={recording ? recPts : undefined}
        editable={editing}
        onAddPoint={handleAddMapPoint}
      />

      {recording && (
        <div className={s.recBanner} role="status">
          <span>
            <strong>GPS 녹화 중</strong> · 수집점 {recPts.length}개
          </span>
          <button type="button" className={s.btnDanger} onClick={() => void stopRecording()}>
            녹화 종료 및 저장
          </button>
        </div>
      )}

      <div className={s.metaRow}>
        <span className={`${s.pill} ${s.accent}`}>내 트랙 (BYOS v{doc.meta.rev})</span>
        <span className={s.pill}>{kind === 'bike' ? '자전거길' : '걷기길'}</span>
        <span className={s.pill}>{metrics.distanceKm} km</span>
        {regionCode && <span className={s.pill}>{provinceShort(regionCode)}</span>}
        {walkedDate && <span className={s.pill}>{walkedDate}</span>}
      </div>

      <div className={s.actions}>
        {!editing && !recording && (
          <button type="button" className={s.btnPrimary} onClick={startRecording}>
            <Icon name="i-record" size={14} />
            GPS 경로 녹화
          </button>
        )}
        <button type="button" className={s.btnSub} onClick={onOpenShare}>
          <Icon name="i-share" size={14} />
          트랙 공유
        </button>
        {segments.length > 0 && (
          <button type="button" className={s.btnSub} onClick={() => downloadGpxFile(title, segments, waypoints)}>
            <Icon name="i-download" size={14} />
            GPX 내보내기
          </button>
        )}
        {startCoord && (
          <button type="button" className={s.btnSub} onClick={() => openInMapApp(settings.mapApp, startCoord[1], startCoord[0], title)}>
            <Icon name="i-pin" size={14} />
            들머리 지도 앱
          </button>
        )}
      </div>

      {editing ? (
        <section className={s.section}>
          <h3 className={s.secTitle}>트랙 편집 (지도 클릭으로 경로 점 추가)</h3>
          <div className={s.actions}>
            <button type="button" className={s.btnSub} onClick={handleUndoPoint} disabled={!segments.length}>
              마지막 점 되돌리기
            </button>
            <button type="button" className={s.btnSub} onClick={() => setSegments([])} disabled={!segments.length}>
              경로 비우기
            </button>
            <label className={s.btnSub} style={{ cursor: 'pointer' }}>
              <Icon name="i-upload" size={14} />
              GPX 불러오기
              <input type="file" accept=".gpx,.xml" hidden onChange={(e) => void handleReplaceGpx(e)} />
            </label>
          </div>

          <div className={s.editGrid}>
            <div className={s.field}>
              <label htmlFor="tr-title">트랙 이름</label>
              <input id="tr-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className={s.field}>
              <label htmlFor="tr-kind">구분</label>
              <select id="tr-kind" value={kind} onChange={(e) => setKind(e.target.value as 'walk' | 'bike')}>
                <option value="walk">걷기길 (둘레길)</option>
                <option value="bike">자전거길</option>
              </select>
            </div>
            <div className={s.field}>
              <label htmlFor="tr-region">시도</label>
              <select id="tr-region" value={regionCode} onChange={(e) => setRegionCode(e.target.value)}>
                <option value="">선택 안 함</option>
                {KR_PROVINCES.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </select>
            </div>
            <div className={s.field}>
              <label htmlFor="tr-sigun">세부 지역</label>
              <input id="tr-sigun" value={sigun} onChange={(e) => setSigun(e.target.value)} placeholder="예: 경남 거제시" />
            </div>
            <div className={s.field}>
              <label htmlFor="tr-date">걸은 날짜 (1년 잔디 반영)</label>
              <input id="tr-date" type="date" value={walkedDate} onChange={(e) => setWalkedDate(e.target.value)} />
            </div>
          </div>

          <div className={s.field} style={{ marginTop: 10 }}>
            <label htmlFor="tr-sum">한 줄 소개</label>
            <input id="tr-sum" value={summary} onChange={(e) => setSummary(e.target.value)} />
          </div>
          <div className={s.field} style={{ marginTop: 10 }}>
            <label htmlFor="tr-memo">메모 (공유 시 선택 제외 가능)</label>
            <textarea id="tr-memo" rows={4} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </div>

          <div className={s.actions} style={{ marginTop: 14, justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className={s.btnPrimary} onClick={() => void handleSave()}>저장</button>
              <button type="button" className={s.btnSub} onClick={onStopEditing}>취소</button>
            </div>
            <button type="button" className={s.btnDanger} onClick={handleDeleteConfirm}>트랙 삭제</button>
          </div>
        </section>
      ) : (
        <>
          {segments.length > 0 && (
            <ElevationChart
              segments={segments}
              eleMin={metrics.eleMin}
              eleMax={metrics.eleMax}
              eleGainM={metrics.eleGainM}
              eleLossM={metrics.eleLossM}
            />
          )}
          {summary && (
            <section className={s.section}>
              <h3 className={s.secTitle}>소개</h3>
              <pre className={s.pre}>{summary}</pre>
            </section>
          )}
          {memo && (
            <section className={s.section}>
              <h3 className={s.secTitle}>메모</h3>
              <pre className={s.pre}>{memo}</pre>
            </section>
          )}
        </>
      )}
    </div>
  );
}
