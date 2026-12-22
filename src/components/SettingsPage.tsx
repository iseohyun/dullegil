import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import {
  DEFAULT_TRAIL_BASE,
  THEME_IDS,
  THEME_LABELS,
  useSettings,
  type FontKind,
  type MapAppKind,
  type SeaKind,
  type ThemeId,
} from '../services/settings';
import { autoAccent, autoFg, isDark, themeChecks } from '../services/themeColors';
import {
  downloadAllOfflineNow,
  formatBytes,
  getPrefetchSummary,
  getSavedDataRows,
  stopAllOfflineNow,
  subscribeOffline,
  type PrefetchSummary,
  type SavedDataRow,
} from '../services/offline';
import { geoStore } from '../services/geo';
import { setTrailBase, trailStore } from '../services/trail';
import { exportTrailJson, getGDriveToken, importTrailJsonFile } from '../services/byosTrail';
import type { UserTrailDoc } from '../types/trail';
import { showToast } from '../services/toast';
import s from './Settings.module.css';

interface Props {
  userTrails: UserTrailDoc[];
  onReloadUserTrails: () => void;
  onReloadOfficial: () => void;
}

const ACCENTS = [
  { label: '테마 기본', value: '' },
  { label: '숲 초록', value: '#2f7d5b' },
  { label: '바다 파랑', value: '#1d6fa5' },
  { label: '단풍 주황', value: '#c75b12' },
  { label: '보라', value: '#6941b6' },
];

const SEA_ITEMS: Array<{ id: SeaKind; label: string; color: string }> = [
  { id: 'theme', label: '하늘(기본)', color: '#add2ec' },
  { id: 'blue', label: '파랑', color: '#a3c0f0' },
  { id: 'teal', label: '청록', color: '#a3d9d6' },
  { id: 'gray', label: '회색', color: '#c3c8cc' },
  { id: 'custom', label: '직접', color: 'conic-gradient(#78b7e8, #5ec9b5, #9ea8b8, #78b7e8)' },
];

const MAP_APPS: Array<{ id: MapAppKind; label: string; mark: string; bg: string; fg: string }> = [
  { id: 'naver', label: '네이버 지도', mark: 'N', bg: '#03c75a', fg: '#fff' },
  { id: 'kakao', label: '카카오맵', mark: 'K', bg: '#fee500', fg: '#191919' },
  { id: 'google', label: '구글 지도', mark: 'G', bg: '#4285f4', fg: '#fff' },
  { id: 'apple', label: '애플 지도', mark: 'A', bg: '#1d1d1f', fg: '#fff' },
];

export function SettingsPage({ userTrails, onReloadUserTrails, onReloadOfficial }: Props) {
  const { settings, patch, reset } = useSettings();
  const [prefetch, setPrefetch] = useState<PrefetchSummary | null>(null);
  const [rows, setRows] = useState<SavedDataRow[]>([]);
  const [selectedByosId, setSelectedByosId] = useState<string>('');
  const [trailUrlInput, setTrailUrlInput] = useState(settings.trailBase);

  const refreshStorage = async () => {
    const [p, r] = await Promise.all([getPrefetchSummary(), getSavedDataRows()]);
    setPrefetch(p);
    setRows(r);
  };

  useEffect(() => {
    void refreshStorage();
    return subscribeOffline(() => void refreshStorage());
  }, [settings.mapPrefetch, settings.trailBase]);

  const pickTheme = (t: ThemeId) => {
    patch({ theme: t });
    showToast(`테마: ${THEME_LABELS[t]}`);
  };

  const checks = themeChecks(settings.customTheme);

  const handleImportByos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const doc = await importTrailJsonFile(f);
      onReloadUserTrails();
      showToast(`가져옴: ${doc.meta.title}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'BYOS JSON 가져오기 실패');
    }
  };

  const handleExportByos = () => {
    const target = userTrails.find((t) => t.id === selectedByosId) || userTrails[0];
    if (!target) {
      showToast('내보낼 BYOS 트랙이 없습니다');
      return;
    }
    exportTrailJson(target);
    showToast(`${target.meta.title}.trail.json 내보냄`);
  };

  return (
    <div className={s.page}>
      {/* 1. 기본세팅 */}
      <details className={`set-group ${s.group}`} open>
        <summary className={s.groupSum}>기본세팅</summary>
        <div className={s.groupBody}>
          <div className={s.row}>
            <span className={s.label}>테마</span>
            <div>
              <div className={s.themeGrid}>
                {THEME_IDS.map((t) => {
                  const customStyle =
                    t === 'custom'
                      ? ({
                          '--theme-ring': isDark(settings.customTheme.bg) ? '#141615' : '#ffffff',
                          '--theme-core': settings.customTheme.accent,
                        } as React.CSSProperties)
                      : undefined;
                  return (
                    <button
                      key={t}
                      type="button"
                      className={`theme-choice ${s.themeBtn} ${settings.theme === t ? s.on : ''}`}
                      onClick={() => pickTheme(t)}
                      title={THEME_LABELS[t]}
                      aria-label={THEME_LABELS[t]}
                    >
                      <span className="theme-icon" data-theme-icon={t} style={customStyle} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
              {settings.theme === 'custom' && (
                <div className={s.colorRow}>
                  <label className={s.colorPick}>
                    바탕
                    <input
                      type="color"
                      value={settings.customTheme.bg}
                      onChange={(e) => patch({ customTheme: { ...settings.customTheme, bg: e.target.value } })}
                    />
                  </label>
                  <label className={s.colorPick}>
                    글자 ({checks.fgBg.toFixed(1)}:1)
                    <input
                      type="color"
                      value={settings.customTheme.fg}
                      onChange={(e) => patch({ customTheme: { ...settings.customTheme, fg: e.target.value } })}
                    />
                  </label>
                  <label className={s.colorPick}>
                    강조 ({checks.accentBg.toFixed(1)}:1)
                    <input
                      type="color"
                      value={settings.customTheme.accent}
                      onChange={(e) => patch({ customTheme: { ...settings.customTheme, accent: e.target.value } })}
                    />
                  </label>
                  {!checks.fgOk && (
                    <button
                      type="button"
                      className={s.chip}
                      onClick={() => patch({ customTheme: { ...settings.customTheme, fg: autoFg(settings.customTheme.bg) } })}
                    >
                      글자색 자동
                    </button>
                  )}
                  {!checks.accentOk && (
                    <button
                      type="button"
                      className={s.chip}
                      onClick={() => patch({ customTheme: { ...settings.customTheme, accent: autoAccent(settings.customTheme.accent, settings.customTheme.bg) } })}
                    >
                      강조색 맞추기
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>글자 크기</span>
            <div className={s.controls}>
              <button type="button" className={s.chip} onClick={() => patch({ textScale: Math.max(0.8, Math.round((settings.textScale - 0.05) * 100) / 100) })}>
                더 작게
              </button>
              <button type="button" className={s.chip} onClick={() => patch({ textScale: 1 })}>
                기본크기 ({Math.round(settings.textScale * 100)}%)
              </button>
              <button type="button" className={s.chip} onClick={() => patch({ textScale: Math.min(1.4, Math.round((settings.textScale + 0.05) * 100) / 100) })}>
                더 크게
              </button>
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>글꼴</span>
            <div className={s.controls}>
              {(['default', 'sans', 'serif'] as FontKind[]).map((f) => (
                <button key={f} type="button" className={`${s.chip} ${settings.font === f ? s.on : ''}`} onClick={() => patch({ font: f })}>
                  {f === 'default' ? '기본' : f === 'sans' ? '고딕' : '명조'}
                </button>
              ))}
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>레일 위치</span>
            <div className={s.controls}>
              <button
                type="button"
                data-railside="left"
                className={`${s.chip} ${settings.railSide === 'left' ? s.on : ''}`}
                onClick={() => patch({ railSide: 'left' })}
              >
                왼쪽
              </button>
              <button
                type="button"
                data-railside="right"
                className={`${s.chip} ${settings.railSide === 'right' ? s.on : ''}`}
                onClick={() => patch({ railSide: 'right' })}
              >
                오른쪽 (기본)
              </button>
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>강조색</span>
            <div className={s.controls}>
              {ACCENTS.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  className={`${s.chip} ${settings.accent === a.value ? s.on : ''}`}
                  onClick={() => patch({ accent: a.value })}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>

      {/* 2. 지도세팅 */}
      <details className={`set-group ${s.group}`} open>
        <summary className={s.groupSum}>지도세팅 · 오프라인 자료</summary>
        <div className={s.groupBody}>
          <div className={s.row}>
            <span className={s.label}>바다색</span>
            <div>
              <div className={s.seaSwatches}>
                {SEA_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`${s.seaBtn} ${settings.sea === item.id ? s.on : ''}`}
                    style={{ background: item.color }}
                    onClick={() => patch({ sea: item.id })}
                    title={item.label}
                    aria-label={item.label}
                  />
                ))}
              </div>
              {settings.sea === 'custom' && (
                <div className={s.colorRow}>
                  <label className={s.colorPick}>
                    밝은 테마
                    <input type="color" value={settings.customSea.light} onChange={(e) => patch({ customSea: { ...settings.customSea, light: e.target.value } })} />
                  </label>
                  <label className={s.colorPick}>
                    어두운 테마
                    <input type="color" value={settings.customSea.dark} onChange={(e) => patch({ customSea: { ...settings.customSea, dark: e.target.value } })} />
                  </label>
                </div>
              )}
              <svg className={s.seaPreview} viewBox="0 0 240 80" aria-hidden="true">
                <rect width="240" height="80" fill="var(--map-sea, var(--map-sea-theme))" />
                <path d="M0,18 L78,12 L92,48 L64,74 L0,80 Z" fill="var(--sunken)" stroke="var(--map-edge)" strokeWidth="1.5" />
                <path d="M168,26 L218,16 L240,42 L240,80 L164,80 Z" fill="var(--sunken)" stroke="var(--map-edge)" strokeWidth="1.5" />
                <path d="M46,42 Q120,24 196,48" fill="none" stroke="var(--surface)" strokeWidth="5" />
                <path d="M46,42 Q120,24 196,48" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
                <circle cx="122" cy="36" r="4.5" fill="var(--alert)" stroke="var(--surface)" strokeWidth="2" />
              </svg>
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>화면 배치</span>
            <div className={s.controls}>
              {(['auto', 'vertical', 'split'] as const).map((m) => (
                <button key={m} type="button" className={`${s.chip} ${settings.mapLayout === m ? s.on : ''}`} onClick={() => patch({ mapLayout: m })}>
                  {m === 'auto' ? '자동' : m === 'vertical' ? '세로보기' : '2단 보기'}
                </button>
              ))}
              <button
                type="button"
                className={s.chip}
                onClick={() => patch({ mapVerticalOrder: settings.mapVerticalOrder === 'map-first' ? 'list-first' : 'map-first' })}
              >
                세로: {settings.mapVerticalOrder === 'map-first' ? '지도 우선' : '목록 우선'}
              </button>
              <button
                type="button"
                className={s.chip}
                onClick={() => patch({ mapSplitSide: settings.mapSplitSide === 'left' ? 'right' : 'left' })}
              >
                2단 지도: {settings.mapSplitSide === 'left' ? '왼쪽' : '오른쪽'}
              </button>
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>미리 받기</span>
            <div>
              <div className={s.controls}>
                {([
                  { id: 'wifi', label: 'Wi-Fi에서만' },
                  { id: 'always', label: '항상' },
                  { id: 'never', label: '미리 받지 않음' },
                ] as const).map((m) => (
                  <button key={m.id} type="button" className={`${s.chip} ${settings.mapPrefetch === m.id ? s.on : ''}`} onClick={() => patch({ mapPrefetch: m.id })}>
                    {m.label}
                  </button>
                ))}
              </div>
              <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: '0.8rem', color: 'var(--muted)' }}>
                {prefetch?.running ? (
                  <>
                    <span>오프라인 자료 내려받는 중…</span>
                    <button type="button" className={s.chip} onClick={stopAllOfflineNow}>멈추기</button>
                  </>
                ) : prefetch && prefetch.totalFiles > 0 ? (
                  <>
                    <span>미저장 {prefetch.totalFiles}파일 (약 {formatBytes(prefetch.totalGz)})</span>
                    <button type="button" className={s.chip} onClick={() => void downloadAllOfflineNow().then(() => showToast('오프라인 자료 다운로드를 마쳤습니다'))}>
                      지금 받기
                    </button>
                  </>
                ) : (
                  <span>행정지도 · 도로 · 둘레길 트랙이 기기에 최신 상태로 준비되어 있습니다.</span>
                )}
              </div>
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>저장한 지도 자료</span>
            <div>
              <table className={s.dataTable}>
                <thead>
                  <tr>
                    <th>나라</th>
                    <th>행정지도</th>
                    <th>도로정보</th>
                    <th>둘레길 트랙</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.country}>
                      <td>{r.name}</td>
                      <td>
                        {formatBytes(r.adminBytes)} {r.adminVer ? `(${r.adminVer})` : ''}
                        <span className={s.cellActs}>
                          <button type="button" className={s.miniIcon} title="새로고침" aria-label="행정지도 새로고침" onClick={() => void geoStore().downloadNow().then(refreshStorage)}>
                            <Icon name="i-refresh" size={14} />
                          </button>
                          <button type="button" className={s.miniIcon} title="삭제" aria-label="행정지도 삭제" onClick={() => void geoStore().remove('kr').then(refreshStorage)}>
                            <Icon name="i-trash" size={14} />
                          </button>
                        </span>
                      </td>
                      <td>
                        {formatBytes(r.roadsBytes)} {r.roadsVer ? `(${r.roadsVer})` : ''}
                        <span className={s.cellActs}>
                          <button type="button" className={s.miniIcon} title="삭제" aria-label="도로정보 삭제" onClick={() => void geoStore().remove('roads').then(refreshStorage)}>
                            <Icon name="i-trash" size={14} />
                          </button>
                        </span>
                      </td>
                      <td>
                        {formatBytes(r.trailBytes)} {r.trailVer ? `(${r.trailVer})` : ''}
                        <span className={s.cellActs}>
                          <button type="button" className={s.miniIcon} title="새로고침" aria-label="둘레길 트랙 새로고침" onClick={() => void trailStore().downloadNow().then(refreshStorage)}>
                            <Icon name="i-refresh" size={14} />
                          </button>
                          <button type="button" className={s.miniIcon} title="삭제" aria-label="둘레길 트랙 삭제" onClick={() => void trailStore().remove('kr').then(refreshStorage)}>
                            <Icon name="i-trash" size={14} />
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>기본 지도 앱</span>
            <div className={s.appMarks}>
              {MAP_APPS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`${s.appMark} ${settings.mapApp === a.id ? s.on : ''}`}
                  style={{ background: a.bg, color: a.fg }}
                  onClick={() => patch({ mapApp: a.id })}
                  title={a.label}
                  aria-label={a.label}
                >
                  {a.mark}
                </button>
              ))}
            </div>
          </div>

          <div className={s.row}>
            <span className={s.label}>트랙 저장소</span>
            <div className={s.controls}>
              <input
                className={s.input}
                value={trailUrlInput}
                onChange={(e) => setTrailUrlInput(e.target.value)}
                placeholder={DEFAULT_TRAIL_BASE}
              />
              <button
                type="button"
                className={s.chip}
                onClick={() => {
                  const next = trailUrlInput.trim() || DEFAULT_TRAIL_BASE;
                  patch({ trailBase: next });
                  setTrailBase(next);
                  onReloadOfficial();
                  showToast('트랙 저장소 주소를 적용했습니다');
                }}
              >
                적용
              </button>
              <button
                type="button"
                className={s.chip}
                onClick={() => {
                  setTrailUrlInput(DEFAULT_TRAIL_BASE);
                  patch({ trailBase: DEFAULT_TRAIL_BASE });
                  setTrailBase(DEFAULT_TRAIL_BASE);
                  onReloadOfficial();
                }}
              >
                기본값
              </button>
            </div>
          </div>
        </div>
      </details>

      {/* 3. 잔디 세팅 */}
      <details className={`set-group ${s.group}`} open>
        <summary className={s.groupSum}>잔디 세팅</summary>
        <div className={s.groupBody}>
          <div className={s.row}>
            <span className={s.label}>1년 잔디</span>
            <div className={s.controls}>
              <label className={s.checkLabel}>
                <input type="checkbox" checked={settings.yearShowWeekday} onChange={(e) => patch({ yearShowWeekday: e.target.checked })} />
                요일표시
              </label>
              <label className={s.checkLabel}>
                <input type="checkbox" checked={settings.yearShowMonthUnit} onChange={(e) => patch({ yearShowMonthUnit: e.target.checked })} />
                월 표시
              </label>
              <label className={s.checkLabel}>
                <input type="checkbox" checked={settings.yearShowHoliday} onChange={(e) => patch({ yearShowHoliday: e.target.checked })} />
                휴일표시
              </label>
            </div>
          </div>
        </div>
      </details>

      {/* 4. 기타 · BYOS 데이터 */}
      <details className={`set-group ${s.group}`} open>
        <summary className={s.groupSum}>기타 · BYOS 데이터</summary>
        <div className={s.groupBody}>
          <div className={s.row}>
            <span className={s.label}>BYOS 저장소</span>
            <div className={s.controls}>
              <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                로컬 IndexedDB ({userTrails.length}개 트랙) · {getGDriveToken() ? 'Google Drive 연결됨' : '클라우드 미연결'}
              </span>
            </div>
          </div>
          <div className={s.row}>
            <span className={s.label}>BYOS JSON</span>
            <div className={s.controls}>
              <label className={s.chip} style={{ cursor: 'pointer' }}>
                가져오기 (.trail.json)
                <input type="file" accept=".json" hidden onChange={(e) => void handleImportByos(e)} />
              </label>
              <select
                className={s.input}
                style={{ minWidth: 160 }}
                value={selectedByosId || userTrails[0]?.id || ''}
                onChange={(e) => setSelectedByosId(e.target.value)}
              >
                {userTrails.length ? userTrails.map((t) => (
                  <option key={t.id} value={t.id}>{t.meta.title}</option>
                )) : <option value="">트랙 없음</option>}
              </select>
              <button type="button" className={s.chip} onClick={handleExportByos}>내보내기</button>
            </div>
          </div>
          <div className={s.row}>
            <span className={s.label}>초기화</span>
            <div className={s.controls}>
              <button
                type="button"
                className={s.dangerBtn}
                onClick={() => {
                  if (window.confirm('모든 화면 설정을 기본값으로 되돌릴까요?')) {
                    reset();
                    showToast('설정을 기본값으로 되돌렸습니다');
                  }
                }}
              >
                설정 되돌리기
              </button>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
