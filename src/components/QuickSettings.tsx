import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { THEME_IDS, THEME_LABELS, useSettings, type ThemeId } from '../services/settings';
import { showToast } from '../services/toast';
import { isDark } from '../services/themeColors';
import s from './Settings.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  onGoFullSettings: () => void;
}

export function QuickSettings({ open, onClose, onGoFullSettings }: Props) {
  const { settings, patch } = useSettings();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pickTheme = (t: ThemeId) => {
    patch({ theme: t });
    if (t === 'custom') showToast('테마: 사용자 · 세 색은 전체 설정에서 고칩니다');
    else showToast(`테마: ${THEME_LABELS[t]}`);
  };

  return createPortal(
    <>
      <div className={s.backdrop} onClick={onClose} />
      <div id="settings-pop" className={`cg-settings-panel ${s.panel}`} role="dialog" aria-label="현재 화면 설정">
        <div className={s.row}>
          <span className={s.label}>화면 배치</span>
          <div className={s.controls}>
            {(['auto', 'vertical', 'split'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`${s.chip} ${settings.mapLayout === m ? s.on : ''}`}
                onClick={() => patch({ mapLayout: m })}
              >
                {m === 'auto' ? '자동' : m === 'vertical' ? '세로보기' : '2단 보기'}
              </button>
            ))}
          </div>
        </div>

        <div className={s.row}>
          <span className={s.label}>지도 표시</span>
          <div className={s.controls}>
            <label className={s.checkLabel}>
              <input
                type="checkbox"
                checked={settings.mapShowTitlebar}
                onChange={(e) => patch({ mapShowTitlebar: e.target.checked })}
              />
              타이틀바
            </label>
            <label className={s.checkLabel}>
              <input
                type="checkbox"
                checked={settings.mapShowLegend}
                onChange={(e) => patch({ mapShowLegend: e.target.checked })}
              />
              범례
            </label>
          </div>
        </div>

        <div className={s.row}>
          <span className={s.label}>지도 글자</span>
          <div className={s.controls}>
            <button
              type="button"
              className={s.chip}
              onClick={() => patch({ mapFontScale: Math.max(0.7, Math.round((settings.mapFontScale - 0.1) * 10) / 10) })}
            >
              더 작게
            </button>
            <button type="button" className={s.chip} onClick={() => patch({ mapFontScale: 1 })}>
              {Math.round(settings.mapFontScale * 100)}%
            </button>
            <button
              type="button"
              className={s.chip}
              onClick={() => patch({ mapFontScale: Math.min(1.6, Math.round((settings.mapFontScale + 0.1) * 10) / 10) })}
            >
              더 크게
            </button>
          </div>
        </div>

        <div className={s.row}>
          <span className={s.label}>잔디 표시</span>
          <div className={s.controls}>
            <label className={s.checkLabel}>
              <input type="checkbox" checked={settings.yearShowWeekday} onChange={(e) => patch({ yearShowWeekday: e.target.checked })} />
              요일
            </label>
            <label className={s.checkLabel}>
              <input type="checkbox" checked={settings.yearShowMonthUnit} onChange={(e) => patch({ yearShowMonthUnit: e.target.checked })} />
              월 표시
            </label>
            <label className={s.checkLabel}>
              <input type="checkbox" checked={settings.yearShowHoliday} onChange={(e) => patch({ yearShowHoliday: e.target.checked })} />
              휴일
            </label>
          </div>
        </div>

        {/* 공통 테마 줄 (12종 필수 · 상세 설정 버튼 중복 배치 금지) */}
        <div className={s.row}>
          <span className={s.label}>테마</span>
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
                  aria-pressed={settings.theme === t}
                >
                  <span className="theme-icon" data-theme-icon={t} style={customStyle} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>

        {/* 가장 아래 단독 행 필수 */}
        <div className={s.footerRow}>
          <a
            href="#settings"
            className={s.moreLink}
            onClick={(e) => {
              e.preventDefault();
              onClose();
              onGoFullSettings();
            }}
          >
            상세 설정으로 →
          </a>
        </div>
      </div>
    </>,
    document.body,
  );
}
