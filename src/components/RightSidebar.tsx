import { useRef, useState } from 'react';
import { Icon } from './Icon';
import { APP_VERSION_DISPLAY } from '../version';
import { checkForUpdate } from '../services/update';
import { usePwaInstall } from '../services/install';
import type { TrailRoute } from '../services/trail-store';
import type { UserTrailDoc } from '../types/trail';
import type { ByosOwner } from '../services/byosTrail';
import s from './RightSidebar.module.css';

export type SidebarTab = 'list' | 'info';

interface Props {
  panelOpen: boolean;
  panelTab: SidebarTab;
  railSide: 'left' | 'right';
  currentRoute: string;
  activeId?: string;
  routes: TrailRoute[];
  userTrails: UserTrailDoc[];
  owner: ByosOwner | null;
  onNavigate: (hash: string) => void;
  onToggleList: () => void;
  onOpenInfo: () => void;
  onClosePanel: () => void;
  onNewTrail: () => void;
  onResizeWidth: (w: number) => void;
  panelWidth: number;
}

export function RightSidebar({
  panelOpen,
  panelTab,
  railSide,
  currentRoute,
  activeId,
  routes,
  userTrails,
  owner,
  onNavigate,
  onToggleList,
  onOpenInfo,
  onClosePanel,
  onNewTrail,
  onResizeWidth,
  panelWidth,
}: Props) {
  const [listMode, setListMode] = useState<'my' | 'official'>('my');
  const { canInstall, install } = usePwaInstall();
  const dragRef = useRef<{ x: number; w: number } | null>(null);

  const onResizerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, w: panelWidth };
  };
  const onResizerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const next = railSide === 'right' ? dragRef.current.w - dx : dragRef.current.w + dx;
    onResizeWidth(Math.max(180, Math.min(480, Math.round(next))));
  };
  const onResizerUp = () => { dragRef.current = null; };

  const isSettings = currentRoute === 'settings';
  const isLogin = currentRoute === 'login';
  const isInfo = currentRoute === 'qna' || currentRoute === 'about' || currentRoute === 'opensource' || currentRoute === 'help';

  return (
    <aside className="cg-sidebar" aria-label="둘레길 탐색">
      <nav className="cg-rail" aria-label="주 메뉴">
        <div className="cg-rail-group">
          <button
            type="button"
            className={`cg-rail-btn ${currentRoute === 'home' ? 'active' : ''}`}
            onClick={() => onNavigate('#home')}
            title="둘레길 홈"
            aria-label="둘레길 홈"
          >
            <img src="./favicon.svg" alt="" className={s.logoImg} />
          </button>
          <button
            type="button"
            className={`cg-rail-btn ${panelOpen && panelTab === 'list' ? 'active' : ''}`}
            onClick={onToggleList}
            title="둘레길 목록"
            aria-label="둘레길 목록"
            aria-pressed={panelOpen && panelTab === 'list'}
          >
            <Icon name="i-list" size={24} />
          </button>
        </div>

        <div className="cg-rail-group">
          <button
            type="button"
            className={`cg-rail-btn ${isSettings ? 'active' : ''}`}
            onClick={() => onNavigate('#settings')}
            title="전체 설정"
            aria-label="전체 설정"
            aria-pressed={isSettings}
            aria-current={isSettings ? 'page' : undefined}
          >
            <Icon name="i-gear" size={24} />
          </button>
          <button
            type="button"
            className={`cg-rail-btn ${isLogin ? 'active' : ''}`}
            onClick={() => onNavigate('#login')}
            title={owner ? `계정 (${owner.name || owner.email})` : '로그인 · 계정'}
            aria-label={owner ? `계정 (${owner.name || owner.email})` : '로그인 · 계정'}
            aria-pressed={isLogin}
          >
            {owner?.name ? <span className={s.ownerBadge}>{owner.name.slice(0, 1)}</span> : <Icon name="i-user" size={24} />}
          </button>
          <button
            type="button"
            data-act="info"
            className={`cg-rail-btn ${isInfo ? 'active' : ''}`}
            onClick={onOpenInfo}
            title="정보 · 도움말"
            aria-label="정보 · 도움말"
            aria-pressed={isInfo}
          >
            <Icon name="i-info" size={24} />
          </button>
          {canInstall && (
            <button
              type="button"
              className="cg-rail-btn"
              onClick={() => void install()}
              title="앱 설치"
              aria-label="앱 설치"
            >
              <Icon name="i-install" size={24} />
            </button>
          )}
        </div>
      </nav>

      <div className="cg-panel" aria-hidden={!panelOpen}>
        <div
          className="cg-resizer"
          onPointerDown={onResizerDown}
          onPointerMove={onResizerMove}
          onPointerUp={onResizerUp}
          title="드래그해 패널 폭 조절"
        />

        {panelTab === 'info' ? (
          <>
            <div className={s.panelHead}>
              <span className={s.panelTitle}>정보 · 도움말</span>
              <button type="button" className={`${s.smallBtn} ${s.mobileHide}`} onClick={onClosePanel} title="닫기" aria-label="닫기">
                <Icon name="i-x" size={14} />
              </button>
            </div>
            <div className={s.listBody}>
              <div className={s.infoList}>
                <button type="button" className={`${s.infoBtn} ${currentRoute === 'about' ? s.cur : ''}`} onClick={() => onNavigate('#about')}>
                  1. 사이트 소개
                </button>
                <button type="button" className={`${s.infoBtn} ${currentRoute === 'opensource' ? s.cur : ''}`} onClick={() => onNavigate('#opensource')}>
                  2. 사용된 오픈소스
                </button>
                <button type="button" className={`${s.infoBtn} ${currentRoute === 'qna' ? s.cur : ''}`} onClick={() => onNavigate('#qna')}>
                  3. 도움말 · QnA
                </button>
                <button type="button" className={`${s.infoBtn} ${currentRoute === 'help' ? s.cur : ''}`} onClick={() => onNavigate('#help')}>
                  단축키 · 사용 예시
                </button>
              </div>
            </div>
            <div className={s.panelFoot}>
              <button
                type="button"
                className={s.verBtn}
                onClick={() => void checkForUpdate({ manual: true })}
                title="클릭해 최신 버전 수동 확인"
              >
                {APP_VERSION_DISPLAY} · 업데이트 확인
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={s.panelHead}>
              <span className={s.panelTitle}>
                {listMode === 'my' ? `내 트랙(${userTrails.length})` : `둘레길(${routes.length})`}
              </span>
              <div className={s.headBtns}>
                <button type="button" className={s.smallBtn} onClick={onNewTrail} title="새 트랙 만들기" aria-label="새 트랙 만들기">
                  <Icon name="i-plus" size={14} />
                </button>
                <button type="button" className={`${s.smallBtn} ${s.mobileHide}`} onClick={onClosePanel} title="닫기" aria-label="닫기">
                  <Icon name="i-x" size={14} />
                </button>
              </div>
            </div>

            <div className={s.tabs}>
              <button type="button" className={`${s.tab} ${listMode === 'my' ? s.on : ''}`} onClick={() => setListMode('my')}>
                내 트랙 ({userTrails.length})
              </button>
              <button type="button" className={`${s.tab} ${listMode === 'official' ? s.on : ''}`} onClick={() => setListMode('official')}>
                공식 길 ({routes.length})
              </button>
            </div>

            <div className={s.listBody}>
              {listMode === 'my' ? (
                userTrails.length ? (
                  <ul className={s.ul}>
                    {userTrails.map((t) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          className={`${s.item} ${activeId === t.id ? s.cur : ''}`}
                          onClick={() => onNavigate(`#my/${encodeURIComponent(t.id)}`)}
                        >
                          <span className={s.itemName}>{t.meta.title}</span>
                          <span className={s.itemSub}>{t.data.distanceKm}km</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className={s.empty}>
                    아직 만든 트랙이 없습니다.<br />위 <b>+</b> 버튼으로 직접 그리거나 GPX · GPS 녹화로 시작하세요.
                  </div>
                )
              ) : routes.length ? (
                <ul className={s.ul}>
                  {routes.slice(0, 120).map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        className={s.item}
                        onClick={() => onNavigate(`#home?route=${encodeURIComponent(r.id)}`)}
                      >
                        <span className={s.itemName}>{r.name}</span>
                        <span className={s.itemSub}>{r.courseCount}코스</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={s.empty}>
                  정적 둘레길 저장소(`trail`) 자료가 준비되면 여기에 표시됩니다.
                </div>
              )}
            </div>

            <div className={s.panelFoot}>
              <button
                type="button"
                className={s.verBtn}
                onClick={() => void checkForUpdate({ manual: true })}
                title="클릭해 최신 버전 수동 확인"
              >
                {APP_VERSION_DISPLAY}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
