import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeaderBar } from './components/HeaderBar';
import { RightSidebar, type SidebarTab } from './components/RightSidebar';
import { QuickSettings } from './components/QuickSettings';
import { SettingsPage } from './components/SettingsPage';
import { HomeView } from './components/HomeView';
import { CourseDetailView } from './components/CourseDetailView';
import { UserTrailView } from './components/UserTrailView';
import { ShareSheet } from './components/ShareSheet';
import { AboutPage, HelpPage, LoginPage, OpenSourcePage, QnaPage } from './components/InfoPages';
import { Toast } from './components/Toast';
import {
  DEFAULTS,
  SettingsContext,
  applyLook,
  loadSettings,
  saveSettings,
  type Settings,
} from './services/settings';
import { useAxis } from './services/axis';
import { useDrawerSwipe } from './services/drawerSwipe';
import { initOfflinePrefetch } from './services/offline';
import { resolveTrailStore, setTrailBase } from './services/trail';
import type { CourseTrackGeometry, TrailCourse, TrailRoute } from './services/trail-store';
import {
  createNewTrailDoc,
  deleteUserTrail,
  forkOfficialCourse,
  getLocalOwner,
  importSharedTrailRef,
  listUserTrails,
  saveUserTrail,
  type ByosOwner,
} from './services/byosTrail';
import { parseGpxXml } from './services/gpx';
import { flushPendingUpdate, setUpdateBusyCheck, startAutoUpdateWatcher } from './services/update';
import { registerPwa } from './services/install';
import { showToast } from './services/toast';
import type { UserTrailDoc } from './types/trail';

interface ParsedHash {
  page: 'home' | 'course' | 'my' | 'settings' | 'login' | 'qna' | 'about' | 'opensource' | 'help' | 'share';
  id?: string;
  routeId?: string;
  raw?: string;
}

function parseHash(h: string): ParsedHash {
  const clean = (h || '').replace(/^#\/?/, '');
  if (!clean || clean.startsWith('home')) {
    const qIdx = clean.indexOf('?');
    const params = qIdx >= 0 ? new URLSearchParams(clean.slice(qIdx + 1)) : null;
    return { page: 'home', routeId: params?.get('route') || undefined };
  }
  if (clean.startsWith('s/')) return { page: 'share', raw: `#${clean}` };
  if (clean.startsWith('course/')) return { page: 'course', id: decodeURIComponent(clean.slice(7)) };
  if (clean.startsWith('my/')) return { page: 'my', id: decodeURIComponent(clean.slice(3)) };
  if (clean === 'settings') return { page: 'settings' };
  if (clean === 'login') return { page: 'login' };
  if (clean === 'qna' || clean === 'qna.html') return { page: 'qna' };
  if (clean === 'about') return { page: 'about' };
  if (clean === 'opensource') return { page: 'opensource' };
  if (clean === 'help') return { page: 'help' };
  return { page: 'home' };
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const axis = useAxis();
  const [hash, setHash] = useState(() => window.location.hash || '#home');
  const prevNonSettingsHash = useRef('#home');

  const [panelTab, setPanelTab] = useState<SidebarTab>('list');
  const [halfPanelOpen, setHalfPanelOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [shareDoc, setShareDoc] = useState<UserTrailDoc | null>(null);
  const [homeStacked, setHomeStacked] = useState(false);

  const [routes, setRoutes] = useState<TrailRoute[]>([]);
  const [courses, setCourses] = useState<TrailCourse[]>([]);
  const [officialStatus, setOfficialStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [userTrails, setUserTrails] = useState<UserTrailDoc[]>([]);
  const [owner, setOwner] = useState<ByosOwner | null>(getLocalOwner);

  const parsed = useMemo(() => parseHash(hash), [hash]);

  const patch = useCallback((partial: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    saveSettings({ ...DEFAULTS });
    setSettings({ ...DEFAULTS });
  }, []);

  // 테마 · 글꼴 · 바다색 적용
  useEffect(() => {
    applyLook(settings);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSys = () => { if (settingsRef.current.theme === 'system') applyLook(settingsRef.current); };
    mq.addEventListener?.('change', onSys);
    return () => mq.removeEventListener?.('change', onSys);
  }, [settings]);

  // 작업 중 업데이트 보류 상태 연결
  useEffect(() => {
    setUpdateBusyCheck(() => editing || recording);
    if (!editing && !recording) flushPendingUpdate();
  }, [editing, recording]);

  // 초기 등록: PWA · 업데이트 감시 · 오프라인 프리페치
  useEffect(() => {
    registerPwa();
    const stopUpdate = startAutoUpdateWatcher();
    setTrailBase(settingsRef.current.trailBase);
    initOfflinePrefetch(() => settingsRef.current.mapPrefetch);
    return stopUpdate;
  }, []);

  // 공식 둘레길 데이터 로드 (trail-store.js → Cache Storage trail-v1)
  const loadOfficial = useCallback(async () => {
    setOfficialStatus('loading');
    try {
      const ts = await resolveTrailStore();
      ts.want([{ country: 'kr', allTracks: true }]);
      const [r, c] = await Promise.all([ts.routes('kr'), ts.courses('kr')]);
      setRoutes(r.routes || []);
      setCourses(c.courses || []);
      setOfficialStatus(c.courses?.length ? 'ready' : 'empty');
    } catch {
      setRoutes([]);
      setCourses([]);
      setOfficialStatus('empty');
    }
  }, []);

  // 사용자 BYOS 트랙 로드 (IndexedDB)
  const loadMyTrails = useCallback(async () => {
    const list = await listUserTrails();
    setUserTrails(list);
  }, []);

  useEffect(() => {
    void loadOfficial();
    void loadMyTrails();
  }, [loadOfficial, loadMyTrails]);

  // 해시 변경 감지 및 공유 링크(#s/...) 자동 수신
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '#home');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (parsed.page !== 'settings') prevNonSettingsHash.current = hash;
    setEditing(false);
    setQuickSettingsOpen(false);
    if (parsed.page === 'share' && parsed.raw) {
      importSharedTrailRef(parsed.raw)
        .then((saved) => {
          void loadMyTrails();
          showToast(`공유 트랙을 내 저장소에 받았습니다: ${saved.meta.title}`);
          window.location.hash = `#my/${encodeURIComponent(saved.id)}`;
        })
        .catch((err) => {
          showToast(err instanceof Error ? err.message : '공유 링크를 열지 못했습니다');
          window.location.hash = '#home';
        });
    }
  }, [hash, parsed.page, parsed.raw, loadMyTrails]);

  const navigate = useCallback((nextHash: string) => {
    window.location.hash = nextHash;
    if (axis === 'mobile') setDrawerOpen(false);
    else if (axis === 'half') setHalfPanelOpen(false);
  }, [axis]);

  // 단축키
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ',') { e.preventDefault(); setQuickSettingsOpen((v) => !v); }
      else if (e.key === 'm' || e.key === 'M') {
        if (axis === 'mobile') setDrawerOpen((v) => !v);
        else if (axis === 'half') setHalfPanelOpen((v) => !v);
        else patch({ panelOpen: !settingsRef.current.panelOpen });
      } else if (e.key === 'Escape') {
        if (shareDoc) setShareDoc(null);
        else if (quickSettingsOpen) setQuickSettingsOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (halfPanelOpen) setHalfPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [axis, patch, shareDoc, quickSettingsOpen, drawerOpen, halfPanelOpen]);

  const panelOpen = axis === 'full' ? settings.panelOpen : axis === 'half' ? halfPanelOpen : drawerOpen;
  const openPanel = () => {
    if (axis === 'full') patch({ panelOpen: true });
    else if (axis === 'half') setHalfPanelOpen(true);
    else setDrawerOpen(true);
  };
  const closePanel = () => {
    if (axis === 'full') patch({ panelOpen: false });
    else if (axis === 'half') setHalfPanelOpen(false);
    else setDrawerOpen(false);
  };

  useDrawerSwipe({
    axis,
    railSide: settings.railSide,
    open: panelOpen,
    onOpen: openPanel,
    onClose: closePanel,
  });

  // 새 BYOS 트랙 만들기 / GPX 가져오기 / 공식 코스 복제
  const handleNewTrail = async () => {
    const doc = createNewTrailDoc({ title: '새 둘레길 트랙', segments: [], sourceMethod: 'draw' });
    const saved = await saveUserTrail(doc, false);
    await loadMyTrails();
    window.location.hash = `#my/${encodeURIComponent(saved.id)}`;
    setEditing(true);
    if (axis !== 'full') closePanel();
    showToast('새 BYOS 트랙을 만들었습니다 · 지도를 눌러 점을 찍어보세요');
  };

  const handleImportGpx = async (file: File) => {
    try {
      const parsedGpx = parseGpxXml(await file.text());
      if (!parsedGpx.segments.length) {
        showToast('GPX 파일에 경로가 없습니다');
        return;
      }
      const doc = createNewTrailDoc({
        title: parsedGpx.name || file.name.replace(/\.gpx$/i, ''),
        segments: parsedGpx.segments,
        waypoints: parsedGpx.waypoints,
        sourceMethod: 'gpx',
      });
      const saved = await saveUserTrail(doc, false);
      await loadMyTrails();
      window.location.hash = `#my/${encodeURIComponent(saved.id)}`;
      showToast(`GPX 가져오기 완료 (${saved.data.distanceKm}km)`);
    } catch {
      showToast('GPX 파일을 읽지 못했습니다');
    }
  };

  const handleForkCourse = async (course: TrailCourse, geom: CourseTrackGeometry | null, routeName?: string) => {
    const doc = forkOfficialCourse(course, geom, routeName);
    const saved = await saveUserTrail(doc, false);
    await loadMyTrails();
    window.location.hash = `#my/${encodeURIComponent(saved.id)}`;
    showToast('내 BYOS 트랙으로 복제했습니다');
  };

  // 현재 표시할 코스 / 사용자 트랙
  const activeCourseIndex = parsed.page === 'course' ? courses.findIndex((c) => c.id === parsed.id) : -1;
  const activeCourse = activeCourseIndex >= 0 ? courses[activeCourseIndex] : null;
  const activeRoute = activeCourse?.routeId ? routes.find((r) => r.id === activeCourse.routeId) : undefined;
  const activeUserTrail = parsed.page === 'my' ? userTrails.find((u) => u.id === parsed.id) ?? null : null;

  const pageTitle = (() => {
    if (parsed.page === 'course') return activeCourse?.name || '코스 상세';
    if (parsed.page === 'my') return activeUserTrail?.meta.title || '내 트랙';
    if (parsed.page === 'settings') return '전체 설정';
    if (parsed.page === 'login') return '계정 · BYOS';
    if (parsed.page === 'qna') return 'QnA';
    if (parsed.page === 'about') return '사이트 소개';
    if (parsed.page === 'opensource') return '사용된 오픈소스';
    if (parsed.page === 'help') return '단축키 · 사용 예시';
    return '둘레길';
  })();

  return (
    <SettingsContext.Provider value={{ settings, patch, reset }}>
      <ErrorBoundary scope="app">
        <div
          className="cg-shell"
          data-side={settings.railSide}
          data-panel={panelOpen && axis !== 'mobile' ? 'open' : undefined}
          data-drawer={drawerOpen && axis === 'mobile' ? 'open' : undefined}
          style={{ '--panel-w': `${settings.panelWidth}px` } as React.CSSProperties}
        >
          <RightSidebar
            panelOpen={panelOpen}
            panelTab={panelTab}
            railSide={settings.railSide}
            currentRoute={parsed.page}
            activeId={parsed.id}
            routes={routes}
            userTrails={userTrails}
            owner={owner}
            onNavigate={navigate}
            onToggleList={() => {
              if (panelOpen && panelTab === 'list') closePanel();
              else { setPanelTab('list'); openPanel(); }
            }}
            onOpenInfo={() => {
              setPanelTab('info');
              openPanel();
              if (parsed.page !== 'qna' && parsed.page !== 'about' && parsed.page !== 'opensource' && parsed.page !== 'help') {
                window.location.hash = '#qna';
              }
            }}
            onClosePanel={closePanel}
            onNewTrail={() => void handleNewTrail()}
            onResizeWidth={(w) => patch({ panelWidth: w })}
            panelWidth={settings.panelWidth}
          />

          <div className="cg-backdrop" onClick={() => setDrawerOpen(false)} />

          <div className="cg-column">
            <HeaderBar
              title={pageTitle}
              railSide={settings.railSide}
              isSettingsPage={parsed.page === 'settings'}
              showMapPin={parsed.page === 'home' && homeStacked}
              mapPinned={settings.mapPinned}
              onToggleMapPin={() => {
                const next = !settings.mapPinned;
                patch({ mapPinned: next });
                showToast(next ? '지도 붙이기 — 목록만 아래 상자 안에서 넘깁니다' : '지도 붙이기 해제 — 화면을 밀면 지도가 위로 올라갑니다');
              }}
              showEdit={parsed.page === 'my' && Boolean(activeUserTrail)}
              editing={editing}
              onToggleEdit={() => setEditing((v) => !v)}
              showShare={parsed.page === 'my' && Boolean(activeUserTrail)}
              onOpenShare={() => { if (activeUserTrail) setShareDoc(activeUserTrail); }}
              settingsOpen={quickSettingsOpen}
              onToggleSettings={() => setQuickSettingsOpen((v) => !v)}
              onBackFromSettings={() => navigate(prevNonSettingsHash.current || '#home')}
              onOpenMenu={() => setDrawerOpen((v) => !v)}
            />

            <main className="cg-main">
              <div className="cg-content">
                <ErrorBoundary scope="main">
                {parsed.page === 'home' && (
                  <HomeView
                    routes={routes}
                    courses={courses}
                    userTrails={userTrails}
                    officialStatus={officialStatus}
                    routeFilterId={parsed.routeId}
                    onSelectCourse={(id) => navigate(`#course/${encodeURIComponent(id)}`)}
                    onSelectUserTrail={(id) => navigate(`#my/${encodeURIComponent(id)}`)}
                    onNewTrail={() => void handleNewTrail()}
                    onImportGpx={(f) => void handleImportGpx(f)}
                    onStackedChange={setHomeStacked}
                  />
                )}
                {parsed.page === 'course' && activeCourse && (
                  <CourseDetailView
                    course={activeCourse}
                    route={activeRoute}
                    canPrev={activeCourseIndex > 0}
                    canNext={activeCourseIndex >= 0 && activeCourseIndex < courses.length - 1}
                    onPrev={() => navigate(`#course/${encodeURIComponent(courses[activeCourseIndex - 1].id)}`)}
                    onNext={() => navigate(`#course/${encodeURIComponent(courses[activeCourseIndex + 1].id)}`)}
                    onFork={(c, g, rn) => void handleForkCourse(c, g, rn)}
                  />
                )}
                {parsed.page === 'my' && activeUserTrail && (
                  <UserTrailView
                    doc={activeUserTrail}
                    editing={editing}
                    onStopEditing={() => setEditing(false)}
                    onSaved={() => void loadMyTrails()}
                    onDelete={async (id) => {
                      await deleteUserTrail(id);
                      await loadMyTrails();
                      showToast('트랙을 삭제했습니다');
                      navigate('#home');
                    }}
                    onOpenShare={() => setShareDoc(activeUserTrail)}
                    onRecordingStateChange={setRecording}
                  />
                )}
                {parsed.page === 'settings' && (
                  <SettingsPage
                    userTrails={userTrails}
                    onReloadUserTrails={() => void loadMyTrails()}
                    onReloadOfficial={() => void loadOfficial()}
                  />
                )}
                {parsed.page === 'login' && <LoginPage onOwnerChanged={() => setOwner(getLocalOwner())} />}
                {parsed.page === 'qna' && <QnaPage />}
                {parsed.page === 'about' && <AboutPage />}
                {parsed.page === 'opensource' && <OpenSourcePage />}
                {parsed.page === 'help' && <HelpPage />}
                </ErrorBoundary>
              </div>
            </main>
          </div>
        </div>

        <QuickSettings
          open={quickSettingsOpen}
          onClose={() => setQuickSettingsOpen(false)}
          onGoFullSettings={() => navigate('#settings')}
        />

        {shareDoc && (
          <ShareSheet
            doc={shareDoc}
            onClose={() => setShareDoc(null)}
            onUpdated={(next) => {
              setShareDoc(next);
              void loadMyTrails();
            }}
            onGoLogin={() => navigate('#login')}
          />
        )}

        <Toast />
      </ErrorBoundary>
    </SettingsContext.Provider>
  );
}
