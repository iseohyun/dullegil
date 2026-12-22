import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import type { TrailShareScope, UserTrailDoc } from '../types/trail';
import {
  createCompressedShareUrl,
  createGDriveShareLink,
  detachLinkedTrail,
  exportTrailJson,
  getGDriveToken,
  getLocalOwner,
  refreshLinkedTrail,
  type ByosOwner,
} from '../services/byosTrail';
import { downloadGpxFile } from '../services/gpx';
import { showToast } from '../services/toast';
import s from './ShareSheet.module.css';

interface Props {
  doc: UserTrailDoc;
  onClose: () => void;
  onUpdated: (next: UserTrailDoc) => void;
  onGoLogin: () => void;
}

export function ShareSheet({ doc, onClose, onUpdated, onGoLogin }: Props) {
  const [mode, setMode] = useState<'link' | 'copy'>('link');
  const [copyKind, setCopyKind] = useState<'json' | 'gpx' | 'z'>('json');
  const [expirePreset, setExpirePreset] = useState<'1' | '7' | '30' | 'none'>('30');
  const [audience, setAudience] = useState<'anyone' | 'emails'>('anyone');
  const [emailsText, setEmailsText] = useState('');
  const [scope, setScope] = useState<TrailShareScope>({ memo: true, waypoints: true, walkedDate: true });
  const [busy, setBusy] = useState(false);
  const [lastLink, setLastLink] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const owner = (doc.meta as { owner?: ByosOwner }).owner || getLocalOwner();
  const ownerTitle = owner?.name || owner?.email
    ? `사용자:${owner.name || ''}${owner.email ? `(${owner.email.length > 18 ? `${owner.email.slice(0, 15)}…` : owner.email})` : ''}`
    : '사용자: 이름없음';

  const imp = doc.meta.importedFrom;

  const handleRefresh = async () => {
    setBusy(true);
    const res = await refreshLinkedTrail(doc);
    setBusy(false);
    onUpdated(res.doc);
    showToast(
      res.status === 'updated'
        ? '원본 링크에서 최신 트랙을 반영했습니다'
        : res.status === 'broken'
          ? '원본 링크에 접근할 수 없습니다 (내 사본 유지)'
          : res.status === 'offline'
            ? '오프라인 상태입니다'
            : '이미 최신 버전입니다',
    );
  };

  const handleDetach = async () => {
    if (!window.confirm('실시간 링크 연결을 끊고 독립 트랙으로 전환할까요? (이미 받아 둔 사본은 유지됩니다)')) return;
    const next = await detachLinkedTrail(doc);
    onUpdated(next);
    showToast('링크 연결을 끊었습니다');
  };

  const handleShare = async () => {
    setBusy(true);
    try {
      if (mode === 'copy') {
        if (copyKind === 'json') {
          exportTrailJson(doc, scope);
          showToast('.trail.json 파일을 내려받았습니다');
        } else if (copyKind === 'gpx') {
          downloadGpxFile(doc.meta.title, doc.data.segments, scope.waypoints ? doc.data.waypoints : []);
          showToast('.gpx 파일을 내려받았습니다');
        } else {
          const url = await createCompressedShareUrl(doc, scope);
          setLastLink(url);
          await navigator.clipboard?.writeText(url).catch(() => {});
          showToast('압축 공유 링크를 복사했습니다');
        }
      } else {
        const token = getGDriveToken();
        if (token) {
          const exp = expirePreset === 'none'
            ? undefined
            : new Date(Date.now() + Number(expirePreset) * 86400_000).toISOString();
          const emails = audience === 'emails' ? emailsText.split(/[,\s]+/).filter(Boolean) : undefined;
          const res = await createGDriveShareLink(doc, scope, { audience, emails, expiresAt: exp }, token);
          setLastLink(res.url);
          onUpdated(res.updatedDoc);
          await navigator.clipboard?.writeText(res.url).catch(() => {});
          showToast('Google Drive 실시간 공유 링크를 복사했습니다');
        } else {
          // Google Drive 미연결 시 즉시 전달 가능한 압축 링크 폴백 안내
          const url = await createCompressedShareUrl(doc, scope);
          setLastLink(url);
          await navigator.clipboard?.writeText(url).catch(() => {});
          showToast('클라우드 미연결 · 압축 링크(#s/z/)를 복사했습니다');
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '공유 처리 중 오류가 발생했습니다');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className={s.backdrop} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={s.sheet} role="dialog" aria-label="트랙 공유">
        <div className={s.head}>
          <button
            type="button"
            className={s.ownerBtn}
            title={owner?.email || '로그인하여 사용자 정보 설정'}
            onClick={() => { if (!owner) { onClose(); onGoLogin(); } }}
          >
            {ownerTitle}
          </button>
          <div className={s.headIcons}>
            {imp?.ref && (
              <>
                <button type="button" className={s.iconBtn} onClick={() => void handleRefresh()} disabled={busy} title="업링크 새로고침" aria-label="업링크 새로고침">
                  <Icon name="i-refresh" />
                </button>
                <button type="button" className={s.iconBtn} onClick={() => void handleDetach()} disabled={busy} title="링크 연결 끊기" aria-label="링크 연결 끊기">
                  <Icon name={imp.status === 'broken' ? 'i-unlink' : 'i-link'} />
                </button>
              </>
            )}
            <button type="button" className={s.iconBtn} onClick={onClose} title="닫기" aria-label="닫기">
              <Icon name="i-x" />
            </button>
          </div>
        </div>

        <div className={s.form}>
          <div className={s.row}>
            <span className={s.lbl}>공유방식</span>
            <div>
              <div className={s.chips}>
                <button type="button" className={`${s.chip} ${mode === 'link' ? s.on : ''}`} onClick={() => setMode('link')}>
                  링크
                </button>
                <button type="button" className={`${s.chip} ${mode === 'copy' ? s.on : ''}`} onClick={() => setMode('copy')}>
                  파일복사
                </button>
              </div>
              <div className={s.desc}>
                {mode === 'link'
                  ? '사후 편집이 서로에게 업데이트 됩니다.'
                  : '독립적인 트랙으로 파일이 전달됩니다.'}
              </div>
            </div>
          </div>

          {mode === 'link' && (
            <div className={s.row}>
              <span className={s.lbl}>기간</span>
              <div className={s.chips}>
                {(['1', '7', '30', 'none'] as const).map((p) => (
                  <button key={p} type="button" className={`${s.chip} ${expirePreset === p ? s.on : ''}`} onClick={() => setExpirePreset(p)}>
                    {p === 'none' ? '제한 없음' : `${p}일`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'copy' && (
            <div className={s.row}>
              <span className={s.lbl}>파일 형식</span>
              <div className={s.chips}>
                <button type="button" className={`${s.chip} ${copyKind === 'json' ? s.on : ''}`} onClick={() => setCopyKind('json')}>.trail.json (BYOS)</button>
                <button type="button" className={`${s.chip} ${copyKind === 'gpx' ? s.on : ''}`} onClick={() => setCopyKind('gpx')}>.gpx</button>
                <button type="button" className={`${s.chip} ${copyKind === 'z' ? s.on : ''}`} onClick={() => setCopyKind('z')}>압축 링크 (#s/z/)</button>
              </div>
            </div>
          )}

          <div className={s.row}>
            <span className={s.lbl}>내용</span>
            <div className={s.checks}>
              <label><input type="checkbox" checked={scope.memo} onChange={(e) => setScope((v) => ({ ...v, memo: e.target.checked }))} /> 메모</label>
              <label><input type="checkbox" checked={scope.waypoints} onChange={(e) => setScope((v) => ({ ...v, waypoints: e.target.checked }))} /> 경유지</label>
              <label><input type="checkbox" checked={scope.walkedDate} onChange={(e) => setScope((v) => ({ ...v, walkedDate: e.target.checked }))} /> 걸은 날짜</label>
            </div>
          </div>

          {mode === 'link' && (
            <div className={s.row}>
              <span className={s.lbl}>받는 사람</span>
              <div>
                <div className={s.chips}>
                  <button type="button" className={`${s.chip} ${audience === 'anyone' ? s.on : ''}`} onClick={() => setAudience('anyone')}>
                    링크 있는 누구나
                  </button>
                  <button type="button" className={`${s.chip} ${audience === 'emails' ? s.on : ''}`} onClick={() => setAudience('emails')}>
                    구글 계정 지정
                  </button>
                </div>
                {audience === 'emails' && (
                  <input
                    className={s.input}
                    placeholder="이메일 주소 (쉼표로 구분)"
                    value={emailsText}
                    onChange={(e) => setEmailsText(e.target.value)}
                  />
                )}
              </div>
            </div>
          )}

          {lastLink && (
            <div className={s.resultBox}>
              <strong>생성된 링크:</strong> {lastLink}
            </div>
          )}
        </div>

        <div className={s.foot}>
          <button type="button" className={s.primaryBtn} onClick={() => void handleShare()} disabled={busy}>
            {busy ? '처리 중…' : '공유'}
          </button>
          <button type="button" className={s.cancelBtn} onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
