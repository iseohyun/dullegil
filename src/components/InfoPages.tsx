import { useMemo, useState } from 'react';
import { APP_VERSION_DISPLAY } from '../version';
import { getGDriveToken, getLocalOwner, setGDriveToken, setLocalOwner } from '../services/byosTrail';
import { showToast } from '../services/toast';
import s from './Page.module.css';

const QNA_ITEMS = [
  {
    q: '데이터 연결(통신)이 없는 산속이나 해안가 둘레길에서도 지도를 볼 수 있나요?',
    a: '네. 전체 설정의 「지도세팅 › 미리 받기」를 Wi-Fi에서만(기본) 또는 항상으로 두면 행정구역 지도(iseohyun/geo), 도로정보, 전국 둘레길 트랙(iseohyun/trail)을 기기에 미리 저장합니다. 현장에서는 지도 리모컨의 레이어 버튼으로 행정구역도를 선택하면 데이터 연결 없이도 경로와 내 GPS 위치를 확인할 수 있습니다.',
  },
  {
    q: '나만의 새 둘레길 트랙을 만들어 다른 사람과 공유할 수 있나요?',
    a: '네. SH BYOS 표준(.trail.json)으로 ① 지도 클릭 직접 그리기, ② 기존 GPX 파일 가져오기, ③ 공식 코스를 내 트랙으로 복제(Fork), ④ 실시간 GPS 녹화 네 가지 방식으로 새 트랙을 만들고, 헤더의 공유 버튼으로 링크(#s/gd/ · #s/z/)나 파일(.trail.json · .gpx)로 공유할 수 있습니다.',
  },
  {
    q: '걷기길과 자전거길을 모두 볼 수 있나요?',
    a: '네. 한국관광공사 두루누비의 걷기길(DNWW)과 자전거길(DNBW)을 모두 수집해 제공합니다. 홈 목록 상단 필터에서 전체 · 걷기길 · 자전거길을 자유롭게 전환할 수 있습니다.',
  },
  {
    q: '화면을 꺼도 GPS 경로 녹화가 계속되나요?',
    a: '웹앱(브라우저) 모드에서는 화면을 켠 상태(Wake Lock 지원)에서 실시간 GPS 추적이 동작합니다. 위치 추적 계층이 어댑터로 분리되어 있어 추후 Capacitor 앱으로 패키징하면 화면 꺼짐 백그라운드 GPS까지 그대로 확장됩니다.',
  },
  {
    q: '구글 드라이브(BYOS)를 연결하지 않아도 내 트랙이 저장되나요?',
    a: '네. 비로그인 상태에서도 브라우저 IndexedDB에 오프라인 우선으로 안전하게 저장되며, .trail.json / .gpx 내보내기와 압축 공유 링크(#s/z/)를 바로 사용할 수 있습니다.',
  },
];

export function QnaPage() {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QNA_ITEMS;
    return QNA_ITEMS.filter((item) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className={s.page}>
      <input
        id="qna-q"
        type="search"
        className={`qna-search ${s.searchInput}`}
        placeholder="궁금한 내용을 검색하세요 (예: 오프라인, GPX, BYOS, 공유)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {filtered.map((item, i) => (
        <details key={i} className={`qna-item ${s.qnaItem}`} open={i === 0 || Boolean(query.trim())}>
          <summary className={s.qnaSum}>
            <span className={s.badgeQ}>Q</span>
            <span>{item.q}</span>
          </summary>
          <div className={s.qnaAns}>
            <span className={s.badgeA}>A</span>
            <span>{item.a}</span>
          </div>
        </details>
      ))}
      {!filtered.length && <p className={s.lead}>검색 조건에 맞는 QnA 항목이 없습니다.</p>}
    </div>
  );
}

export function OpenSourcePage() {
  return (
    <div className={s.page}>
      <p className={s.lead}>둘레길(Dullegil)이 사용하는 정적 지도 · 트랙 자료와 오픈소스 라이브러리 출처입니다.</p>

      <h3 className={s.secTitle}>지도 자료 · 출처 (iseohyun/geo)</h3>
      <table className={s.table}>
        <thead><tr><th>항목</th><th>내용</th></tr></thead>
        <tbody>
          <tr><td>지도 저장소</td><td><a href="https://github.com/iseohyun/geo" target="_blank" rel="noreferrer">iseohyun/geo</a> (행정경계 · 세계지도 · 큰길 그래프) · 코드 MIT</td></tr>
          <tr><td>국내 경계</td><td>통계청 SGIS · 가공 vuski/admdongkor (ver20261001) · 공공누리 제1유형 · CC BY 4.0</td></tr>
          <tr><td>세계 · 주변국 경계</td><td>Natural Earth (5.1.1, Public Domain) · geoBoundaries gbOpen · Wikidata (CC0 1.0)</td></tr>
          <tr><td>도로 · 거리 지도</td><td>© OpenStreetMap 기여자 (Geofabrik 매일 갱신, ODbL 1.0) · OpenStreetMap 타일</td></tr>
        </tbody>
      </table>

      <h3 className={s.secTitle}>둘레길 · 트랙 자료 · 출처 (iseohyun/trail)</h3>
      <table className={s.table}>
        <thead><tr><th>항목</th><th>내용</th></tr></thead>
        <tbody>
          <tr><td>트랙 저장소</td><td><a href="https://github.com/iseohyun/trail" target="_blank" rel="noreferrer">iseohyun/trail</a> (정적 둘레길 · 걷기길 · 자전거길 데이터베이스) · 코드 MIT</td></tr>
          <tr><td>전국 걷기길 · 자전거길</td><td>한국관광공사 두루누비 정보 서비스 (TourAPI v4.1, 공공데이터포털) · 공공누리 제1유형 / CC0</td></tr>
        </tbody>
      </table>

      <h3 className={s.secTitle}>라이브러리 · 아이콘 · 글꼴</h3>
      <table className={s.table}>
        <thead><tr><th>항목</th><th>내용</th></tr></thead>
        <tbody>
          <tr><td>React · Vite · TypeScript</td><td>React 18 (MIT) · Vite 5 (MIT) · TypeScript 5 (Apache-2.0)</td></tr>
          <tr><td>Leaflet</td><td>Leaflet 1.9 (BSD-2-Clause)</td></tr>
          <tr><td>SH BYOS · Common GUI</td><td>iseohyun WebApp Common GUI (Plans 계열) · SH BYOS v1.0 · MIT</td></tr>
          <tr><td>아이콘 · 글꼴</td><td>Lucide 선형 아이콘 (ISC) · IBM Plex Sans KR (OFL-1.1)</td></tr>
        </tbody>
      </table>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className={s.page}>
      <div className={s.card}>
        <p style={{ marginTop: 0 }}>
          <strong>둘레길(Dullegil)</strong>은 대한민국의 코리아둘레길(해파랑길 · 남파랑길 · 서해랑길 · DMZ 평화의 길)과
          전국의 걷기길 · 자전거길을 한곳에서 탐색하고, <strong>오프라인 현장</strong>에서도 끊김 없이 이용할 수 있도록 만든 정적 웹앱입니다.
        </p>
        <p>
          <strong>SH BYOS(Bring Your Own Storage)</strong> 표준을 따라 사용자가 직접 그린 코스, GPX 가져오기, 실시간 GPS 녹화 트랙을
          내 기기(IndexedDB)와 개인 클라우드(Google Drive)에 보관하고 링크 또는 파일로 자유롭게 공유할 수 있습니다.
        </p>
        <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: 0 }}>
          현재 버전: {APP_VERSION_DISPLAY}
        </p>
      </div>
    </div>
  );
}

export function HelpPage() {
  return (
    <div className={s.page}>
      <h3 className={s.secTitle}>단축키</h3>
      <table className={s.table}>
        <thead><tr><th>키</th><th>동작</th></tr></thead>
        <tbody>
          <tr><td><code>Esc</code></td><td>열린 설정 서랍 · 공유 서랍 · 지도 크게보기 닫기</td></tr>
          <tr><td><code>,</code></td><td>현재 화면 설정 서랍 여닫기</td></tr>
          <tr><td><code>M</code></td><td>사이드바 목록 여닫기</td></tr>
        </tbody>
      </table>

      <h3 className={s.secTitle}>사용 예시</h3>
      <div className={s.card}>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>Wi-Fi 환경에서 <strong>전체 설정 › 지도세팅</strong>의 「지금 받기」로 행정지도 · 도로 · 둘레길 트랙을 미리 저장합니다.</li>
          <li>홈 지도에서 시도를 누르거나 검색해 걷고 싶은 코스를 선택하고 고도 프로필과 상세 안내를 확인합니다.</li>
          <li><strong>내 트랙으로 복제(Fork)</strong>하거나 <strong>+ 새 트랙</strong>으로 직접 경로를 그리고 GPS 녹화 · 공유를 활용합니다.</li>
        </ol>
      </div>
    </div>
  );
}

export function LoginPage({ onOwnerChanged }: { onOwnerChanged: () => void }) {
  const existing = getLocalOwner();
  const [name, setName] = useState(existing?.name || '');
  const [email, setEmail] = useState(existing?.email || '');
  const [token, setToken] = useState(getGDriveToken() || '');

  const saveProfile = () => {
    setLocalOwner(name.trim() || email.trim() ? { name, email } : null);
    onOwnerChanged();
    showToast('작성자(BYOS 소유자) 정보를 저장했습니다');
  };

  const saveToken = () => {
    setGDriveToken(token.trim() || null);
    onOwnerChanged();
    showToast(token.trim() ? 'Google Drive 세션을 연결했습니다' : 'Google Drive 연결을 해제했습니다');
  };

  return (
    <div className={s.page}>
      <div className={s.card}>
        <h3 style={{ marginTop: 0 }}>BYOS 작성자 정보</h3>
        <p className={s.lead}>공유 서랍 타이틀과 `.trail.json`의 `meta.owner`에 표시되는 이름과 이메일입니다.</p>
        <div className={s.field}>
          <label htmlFor="owner-name">이름</label>
          <input id="owner-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 홍길동" />
        </div>
        <div className={s.field}>
          <label htmlFor="owner-email">이메일</label>
          <input id="owner-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@gmail.com" />
        </div>
        <div className={s.btnRow}>
          <button type="button" className={s.btnPrimary} onClick={saveProfile}>저장</button>
          <button
            type="button"
            className={s.btnSub}
            onClick={() => {
              setName('');
              setEmail('');
              setLocalOwner(null);
              onOwnerChanged();
              showToast('작성자 정보를 지웠습니다');
            }}
          >
            로그아웃(초기화)
          </button>
        </div>
      </div>

      <div className={s.card}>
        <h3 style={{ marginTop: 0 }}>Google Drive BYOS 연결 (선택)</h3>
        <p className={s.lead}>
          연결하지 않아도 로컬 IndexedDB + 파일복사(.trail.json · .gpx) + 압축 링크(#s/z/)를 바로 이용할 수 있습니다.
          실시간 링크(#s/gd/)와 Drive 자동 백업(`My Drive/iseohyun-data/trails/`)을 쓰려면 Google OAuth `drive.file` 액세스 토큰을 연결하세요.
        </p>
        <div className={s.field}>
          <label htmlFor="gd-token">Google OAuth Access Token (세션 보관)</label>
          <input id="gd-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ya29...." />
        </div>
        <div className={s.btnRow}>
          <button type="button" className={s.btnPrimary} onClick={saveToken}>연결 적용</button>
        </div>
      </div>
    </div>
  );
}
