/**
 * SH BYOS (sh-byos/1.0, kind: "trail") 사용자 트랙 저장 · 동기화 · 공유 서비스.
 * - 기본 저장소: Local-First IndexedDB (sh-byos-dullegil-v1)
 * - 선택 클라우드: Google Drive (drive.file, My Drive/iseohyun-data/trails/{id}.trail.json)
 * - 공유:
 *   - 링크 모드: Google Drive 실시간 링크(#s/gd/{fileId}) 또는 공개 HTTPS URL(#s/url/{url})
 *   - 파일복사 모드: 압축 스냅샷(#s/z/...) · .trail.json 파일 · .gpx 파일
 */
import './byos.js';
import type { ByosApi, ByosEnvelope, ByosMeta } from './byos';
import type { TrailCourse, CourseTrackGeometry, TrackPoint, TrailWaypoint } from './trail-store';
import type { TrailShareScope, UserTrailData, UserTrailDoc, UserTrailSummary } from '../types/trail';
import { computeTrackMetrics } from './gpx';

const ShByos = (globalThis as unknown as { ShByos: ByosApi }).ShByos;

const DB_NAME = 'sh-byos-dullegil-v1';
const OWNER_KEY = 'dullegil_owner_v1';
const GDRIVE_TOKEN_KEY = 'dullegil_gdrive_token_v1';

interface LocalAdapter {
  provider: 'local';
  list(kind?: string): Promise<Array<{ kind: string; id: string; title: string; path: string; rev: number; updatedAt: string }>>;
  load(path: string): Promise<{ doc: UserTrailDoc; etag: string }>;
  save(path: string, doc: UserTrailDoc, opts?: { expectedEtag?: string }): Promise<{ fileId: string; etag: string }>;
  remove(path: string): Promise<void>;
}

const local = ShByos.createLocalAdapter(DB_NAME) as LocalAdapter;

export interface ByosOwner {
  name: string;
  email: string;
}

export function getLocalOwner(): ByosOwner | null {
  try {
    const raw = localStorage.getItem(OWNER_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<ByosOwner>;
    if (!o.name && !o.email) return null;
    return { name: o.name || '', email: o.email || '' };
  } catch {
    return null;
  }
}

export function setLocalOwner(owner: ByosOwner | null) {
  if (!owner || (!owner.name.trim() && !owner.email.trim())) localStorage.removeItem(OWNER_KEY);
  else localStorage.setItem(OWNER_KEY, JSON.stringify({ name: owner.name.trim(), email: owner.email.trim() }));
}

export function getGDriveToken(): string | null {
  try {
    return sessionStorage.getItem(GDRIVE_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function setGDriveToken(token: string | null) {
  try {
    if (!token) sessionStorage.removeItem(GDRIVE_TOKEN_KEY);
    else sessionStorage.setItem(GDRIVE_TOKEN_KEY, token);
  } catch { /* ignore */ }
}

const pathOf = (id: string) => `trails/${id}.trail.json`;

export function makeTrailId(prefix = 'my') {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rnd = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${ymd}-${rnd}`;
}

export function createNewTrailDoc({
  title,
  kind = 'walk',
  segments,
  waypoints = [],
  regionCode,
  sigun,
  summary,
  memo,
  walkedDate,
  originCourseId,
  originRouteName,
  sourceMethod = 'draw',
}: {
  title: string;
  kind?: 'walk' | 'bike';
  segments: TrackPoint[][];
  waypoints?: TrailWaypoint[];
  regionCode?: string;
  sigun?: string;
  summary?: string;
  memo?: string;
  walkedDate?: string;
  originCourseId?: string;
  originRouteName?: string;
  sourceMethod?: UserTrailData['sourceMethod'];
}): UserTrailDoc {
  const metrics = computeTrackMetrics(segments);
  const owner = getLocalOwner();
  const data: UserTrailData = {
    kind,
    ...(originCourseId ? { originCourseId } : {}),
    ...(originRouteName ? { originRouteName } : {}),
    ...(regionCode ? { regionCode } : {}),
    ...(sigun ? { sigun } : {}),
    ...(walkedDate ? { walkedDate } : {}),
    distanceKm: metrics.distanceKm,
    ...(metrics.eleMin !== undefined ? { eleMin: metrics.eleMin, eleMax: metrics.eleMax, eleGainM: metrics.eleGainM, eleLossM: metrics.eleLossM } : {}),
    ...(metrics.bbox ? { bbox: metrics.bbox } : {}),
    ...(summary ? { summary } : {}),
    ...(memo ? { memo } : {}),
    segments,
    ...(waypoints.length ? { waypoints } : {}),
    recordedAt: new Date().toISOString(),
    sourceMethod,
  };
  const doc = ShByos.createEnvelope<UserTrailData>({
    kind: 'trail',
    id: makeTrailId(sourceMethod === 'gps' ? 'rec' : sourceMethod === 'fork' ? 'fork' : 'trail'),
    title: title.trim() || '새 트랙',
    updatedBy: 'dullegil-web',
    visibility: 'private',
    data,
  }) as UserTrailDoc;
  if (owner) (doc.meta as ByosMeta & { owner?: ByosOwner }).owner = owner;
  return doc;
}

export function forkOfficialCourse(course: TrailCourse, geom: CourseTrackGeometry | null, routeName?: string): UserTrailDoc {
  const segments = geom?.segments?.length
    ? geom.segments.map((seg) => seg.map((p) => [...p] as TrackPoint))
    : course.start && course.end
      ? [[course.start, course.end]]
      : [];
  const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  return createNewTrailDoc({
    title: `${course.name} (내 트랙)`,
    kind: course.kind,
    segments,
    waypoints: geom?.waypoints ? geom.waypoints.map((w) => ({ ...w })) : [],
    regionCode: course.regionCode,
    sigun: course.sigun,
    summary: course.summary || undefined,
    walkedDate: todayStr,
    originCourseId: course.id,
    originRouteName: routeName,
    sourceMethod: 'fork',
  });
}

export async function listUserTrails(): Promise<UserTrailDoc[]> {
  const rows = await local.list('trail');
  const docs: UserTrailDoc[] = [];
  for (const r of rows) {
    try {
      const { doc } = await local.load(r.path);
      docs.push(doc);
    } catch (err) {
      console.warn('[dullegil] BYOS 트랙 로드 실패', r.path, err);
    }
  }
  docs.sort((a, b) => (b.meta.updatedAt || '').localeCompare(a.meta.updatedAt || ''));
  return docs;
}

export function summarizeTrail(doc: UserTrailDoc): UserTrailSummary {
  return {
    id: doc.id,
    title: doc.meta.title,
    kind: doc.data.kind || 'walk',
    regionCode: doc.data.regionCode,
    distanceKm: doc.data.distanceKm ?? 0,
    walkedDate: doc.data.walkedDate,
    rev: doc.meta.rev,
    updatedAt: doc.meta.updatedAt,
    linkedStatus: doc.meta.importedFrom?.status,
    sourceMethod: doc.data.sourceMethod,
  };
}

export async function loadUserTrail(id: string): Promise<UserTrailDoc | null> {
  try {
    const { doc } = await local.load(pathOf(id));
    return doc;
  } catch {
    return null;
  }
}

export async function saveUserTrail(doc: UserTrailDoc, bumpRev = true): Promise<UserTrailDoc> {
  const metrics = computeTrackMetrics(doc.data.segments || []);
  const owner = getLocalOwner();
  const next: UserTrailDoc = {
    ...doc,
    spec: 'sh-byos/1.0',
    kind: 'trail',
    meta: {
      ...doc.meta,
      rev: bumpRev ? Math.max(1, (doc.meta.rev || 1) + 1) : Math.max(1, doc.meta.rev || 1),
      updatedAt: new Date().toISOString(),
      updatedBy: 'dullegil-web',
      ...(owner && !(doc.meta as ByosMeta & { owner?: ByosOwner }).owner ? { owner } : {}),
    },
    data: {
      ...doc.data,
      distanceKm: metrics.distanceKm || doc.data.distanceKm || 0,
      ...(metrics.eleMin !== undefined ? { eleMin: metrics.eleMin, eleMax: metrics.eleMax, eleGainM: metrics.eleGainM, eleLossM: metrics.eleLossM } : {}),
      ...(metrics.bbox ? { bbox: metrics.bbox } : {}),
    },
  };
  await local.save(pathOf(next.id), next);
  // Google Drive 토큰이 연결되어 있으면 백그라운드로 동기화 시도
  const token = getGDriveToken();
  if (token) void syncTrailToGDrive(next, token).catch((e) => console.warn('[dullegil] GDrive 동기화 생략', e));
  return next;
}

export async function deleteUserTrail(id: string): Promise<void> {
  await local.remove(pathOf(id));
}

export function buildTrailShareCopy(doc: UserTrailDoc, scope: TrailShareScope): UserTrailDoc {
  const cleanMeta: ByosMeta = { ...doc.meta, visibility: 'public' };
  delete cleanMeta.shares;
  const data: UserTrailData = {
    kind: doc.data.kind,
    distanceKm: doc.data.distanceKm,
    segments: doc.data.segments,
    ...(doc.data.originCourseId ? { originCourseId: doc.data.originCourseId } : {}),
    ...(doc.data.originRouteName ? { originRouteName: doc.data.originRouteName } : {}),
    ...(doc.data.regionCode ? { regionCode: doc.data.regionCode } : {}),
    ...(doc.data.sigun ? { sigun: doc.data.sigun } : {}),
    ...(doc.data.level ? { level: doc.data.level } : {}),
    ...(doc.data.cycle ? { cycle: doc.data.cycle } : {}),
    ...(doc.data.durationMin ? { durationMin: doc.data.durationMin } : {}),
    ...(doc.data.eleMin !== undefined ? { eleMin: doc.data.eleMin, eleMax: doc.data.eleMax, eleGainM: doc.data.eleGainM, eleLossM: doc.data.eleLossM } : {}),
    ...(doc.data.bbox ? { bbox: doc.data.bbox } : {}),
    ...(doc.data.summary ? { summary: doc.data.summary } : {}),
    ...(scope.memo && doc.data.memo ? { memo: doc.data.memo } : {}),
    ...(scope.waypoints && doc.data.waypoints?.length ? { waypoints: doc.data.waypoints } : {}),
    ...(scope.walkedDate && doc.data.walkedDate ? { walkedDate: doc.data.walkedDate } : {}),
  };
  return {
    $schema: doc.$schema || 'https://iseohyun.com/sh-standard/byos/schemas/envelope.v1.schema.json',
    spec: 'sh-byos/1.0',
    kind: 'trail',
    id: doc.id,
    meta: cleanMeta,
    data,
  };
}

export async function createCompressedShareUrl(doc: UserTrailDoc, scope: TrailShareScope): Promise<string> {
  const copy = buildTrailShareCopy(doc, scope);
  const hash = await ShByos.encodeShareHash(copy);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#s/z/${hash}`;
}

export function exportTrailJson(doc: UserTrailDoc, scope?: TrailShareScope) {
  const out = scope ? buildTrailShareCopy(doc, scope) : doc;
  ShByos.exportJsonFile(out, `${doc.id}.trail.json`);
}

export async function importTrailJsonFile(file: File): Promise<UserTrailDoc> {
  const doc = await ShByos.readJsonFile<UserTrailData>(file, 'trail');
  return saveUserTrail(doc as UserTrailDoc, false);
}

/** 공유 링크(#s/gd/... · #s/url/... · #s/z/...)를 열어 로컬 BYOS 저장소에 자동 보관(업링크 기억) */
export async function importSharedTrailRef(refStr: string): Promise<UserTrailDoc> {
  const parsed = ShByos.parseShareRef(refStr);
  if (!parsed) throw new Error('지원하지 않는 공유 링크 형식입니다.');
  const token = getGDriveToken() || undefined;
  const remote = (await ShByos.loadSharedJson<UserTrailData>(parsed, {
    expectedKind: 'trail',
    accessToken: token,
  })) as UserTrailDoc;

  const isLive = parsed.type === 'gd' || parsed.type === 'od' || parsed.type === 'url';
  const localId = `shared-${remote.id}`.slice(0, 76);
  const saved: UserTrailDoc = {
    ...remote,
    id: localId,
    meta: {
      ...remote.meta,
      ...(isLive
        ? {
            importedFrom: {
              ref: `#s/${parsed.type}/${parsed.type === 'url' ? encodeURIComponent(parsed.value) : parsed.value}`,
              title: remote.meta.title,
              rev: remote.meta.rev,
              remoteRev: remote.meta.rev,
              importedAt: new Date().toISOString(),
              lastCheckedAt: new Date().toISOString(),
              status: 'linked',
            },
          }
        : {}),
    },
  };
  await local.save(pathOf(saved.id), saved);
  return saved;
}

export async function refreshLinkedTrail(doc: UserTrailDoc): Promise<{ status: 'updated' | 'latest' | 'broken' | 'offline'; doc: UserTrailDoc }> {
  const imp = doc.meta.importedFrom;
  if (!imp?.ref) return { status: 'latest', doc };
  try {
    const token = getGDriveToken() || undefined;
    const remote = (await ShByos.loadSharedJson<UserTrailData>(imp.ref, { expectedKind: 'trail', accessToken: token })) as UserTrailDoc;
    const next: UserTrailDoc = {
      ...remote,
      id: doc.id,
      meta: {
        ...remote.meta,
        importedFrom: {
          ...imp,
          rev: remote.meta.rev,
          remoteRev: remote.meta.rev,
          lastCheckedAt: new Date().toISOString(),
          status: 'linked',
        },
      },
    };
    await local.save(pathOf(next.id), next);
    return { status: remote.meta.rev > (imp.rev || 1) ? 'updated' : 'latest', doc: next };
  } catch (err) {
    const msg = String(err);
    if (/HTTP (403|404|410)/.test(msg)) {
      const broken: UserTrailDoc = {
        ...doc,
        meta: { ...doc.meta, importedFrom: { ...imp, status: 'broken', lastCheckedAt: new Date().toISOString() } },
      };
      await local.save(pathOf(broken.id), broken);
      return { status: 'broken', doc: broken };
    }
    return { status: 'offline', doc };
  }
}

export async function detachLinkedTrail(doc: UserTrailDoc): Promise<UserTrailDoc> {
  const meta = { ...doc.meta };
  delete meta.importedFrom;
  const next: UserTrailDoc = { ...doc, meta };
  await local.save(pathOf(next.id), next);
  return next;
}

// ── Google Drive (drive.file) 경량 동기화 & 실시간 공유 사본 업로드 ──

async function ensureGDriveFolder(name: string, parentId: string | null, token: string): Promise<string> {
  const q = `name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentId ? ` and '${parentId}' in parents` : " and 'root' in parents"}`;
  const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!listRes.ok) throw new Error(`Drive 폴더 조회 실패 (${listRes.status})`);
  const list = (await listRes.json()) as { files?: Array<{ id: string }> };
  if (list.files?.length) return list.files[0].id;
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parentId ? { parents: [parentId] } : {}) }),
  });
  if (!createRes.ok) throw new Error(`Drive 폴더 생성 실패 (${createRes.status})`);
  return ((await createRes.json()) as { id: string }).id;
}

async function uploadJsonToGDrive(folderId: string, filename: string, doc: ByosEnvelope<unknown>, token: string): Promise<string> {
  const q = `name='${filename}' and '${folderId}' in parents and trashed=false`;
  const existing = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const found = existing.ok ? ((await existing.json()) as { files?: Array<{ id: string }> }).files?.[0]?.id : undefined;

  const boundary = 'sh_byos_boundary_' + Math.random().toString(36).slice(2);
  const metadata = found ? { name: filename } : { name: filename, parents: [folderId], mimeType: 'application/json' };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(doc, null, 2)}\r\n--${boundary}--`;

  const url = found
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(found)}?uploadType=multipart&fields=id`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
  const res = await fetch(url, {
    method: found ? 'PATCH' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) throw new Error(`Drive 파일 업로드 실패 (${res.status})`);
  return ((await res.json()) as { id: string }).id;
}

export async function syncTrailToGDrive(doc: UserTrailDoc, token: string): Promise<string> {
  const rootId = await ensureGDriveFolder('iseohyun-data', null, token);
  const trailsId = await ensureGDriveFolder('trails', rootId, token);
  return uploadJsonToGDrive(trailsId, `${doc.id}.trail.json`, doc, token);
}

export async function createGDriveShareLink(
  doc: UserTrailDoc,
  scope: TrailShareScope,
  opts: { audience: 'anyone' | 'emails'; emails?: string[]; expiresAt?: string },
  token: string,
): Promise<{ url: string; fileId: string; updatedDoc: UserTrailDoc }> {
  const copy = buildTrailShareCopy(doc, scope);
  const rootId = await ensureGDriveFolder('iseohyun-data', null, token);
  const sharedId = await ensureGDriveFolder('shared', rootId, token);
  const shareName = `${doc.id}-${Date.now().toString(36)}.share.json`;
  const fileId = await uploadJsonToGDrive(sharedId, shareName, copy, token);

  if (opts.audience === 'anyone') {
    await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    });
  } else if (opts.emails?.length) {
    for (const email of opts.emails) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: email.trim() }),
      });
    }
  }

  const shares = [...(doc.meta.shares ?? []), { provider: 'gdrive' as const, fileId, audience: opts.audience, emails: opts.emails, expiresAt: opts.expiresAt, scope: scope as unknown as Record<string, unknown> }];
  const updatedDoc = await saveUserTrail({ ...doc, meta: { ...doc.meta, shares } }, false);
  const url = `${window.location.origin}${window.location.pathname}#s/gd/${fileId}`;
  return { url, fileId, updatedDoc };
}
