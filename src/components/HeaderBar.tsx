import { Icon } from './Icon';
import s from './HeaderBar.module.css';

interface Props {
  title: string;
  railSide: 'left' | 'right';
  isSettingsPage: boolean;
  showMapPin?: boolean;
  mapPinned?: boolean;
  onToggleMapPin?: () => void;
  showEdit?: boolean;
  editing?: boolean;
  onToggleEdit?: () => void;
  showShare?: boolean;
  onOpenShare?: () => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onBackFromSettings: () => void;
  onOpenMenu: () => void;
}

export function HeaderBar({
  title,
  railSide,
  isSettingsPage,
  showMapPin,
  mapPinned,
  onToggleMapPin,
  showEdit,
  editing,
  onToggleEdit,
  showShare,
  onOpenShare,
  settingsOpen,
  onToggleSettings,
  onBackFromSettings,
  onOpenMenu,
}: Props) {
  const menuButton = (
    <button
      type="button"
      className={`cg-menu-btn ${s.btn} ${s.menuBtn}`}
      onClick={onOpenMenu}
      title="메뉴 열기"
      aria-label="메뉴 열기"
    >
      <Icon name="i-menu" />
    </button>
  );

  return (
    <header className="cg-header">
      {railSide === 'left' && menuButton}
      <div className={s.title}>{title}</div>
      <div className={s.actions}>
        {showMapPin && (
          <button
            type="button"
            className={`${s.btn} ${mapPinned ? s.on : ''}`}
            onClick={onToggleMapPin}
            title={mapPinned ? '지도 붙이기 해제' : '지도 붙이기'}
            aria-label={mapPinned ? '지도 붙이기 해제' : '지도 붙이기'}
          >
            <Icon name="i-map" />
          </button>
        )}
        {showEdit && (
          <button
            type="button"
            className={`${s.btn} ${editing ? s.on : ''}`}
            onClick={onToggleEdit}
            title={editing ? '편집 끝내기' : '편집 모드'}
            aria-label={editing ? '편집 끝내기' : '편집 모드'}
          >
            <Icon name="i-edit" />
          </button>
        )}
        {showShare && (
          <button
            type="button"
            className={s.btn}
            onClick={onOpenShare}
            title="공유"
            aria-label="공유"
          >
            <Icon name="i-share" />
          </button>
        )}
        {isSettingsPage ? (
          <button
            type="button"
            data-act="settings-back"
            className={`${s.btn} ${s.backPulse}`}
            onClick={onBackFromSettings}
            title="이전 화면으로 돌아가기"
            aria-label="이전 화면으로 돌아가기"
          >
            <Icon name="i-undo" />
          </button>
        ) : (
          <button
            type="button"
            data-act="settings"
            className={`${s.btn} ${settingsOpen ? s.on : ''}`}
            onClick={onToggleSettings}
            title="현재 화면 설정"
            aria-label="현재 화면 설정"
            aria-expanded={settingsOpen}
          >
            <Icon name="i-gear" />
          </button>
        )}
        {railSide === 'right' && menuButton}
      </div>
    </header>
  );
}
