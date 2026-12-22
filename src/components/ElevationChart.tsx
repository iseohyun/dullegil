import { useMemo } from 'react';
import type { TrackPoint } from '../services/trail-store';
import { haversineM } from '../services/gpx';
import s from './ElevationChart.module.css';

interface Props {
  segments: TrackPoint[][];
  eleMin?: number;
  eleMax?: number;
  eleGainM?: number;
  eleLossM?: number;
}

export function ElevationChart({ segments, eleMin, eleMax, eleGainM, eleLossM }: Props) {
  const profile = useMemo(() => {
    const pts: Array<{ dKm: number; ele: number }> = [];
    let accM = 0;
    for (const seg of segments) {
      for (let i = 0; i < seg.length; i++) {
        if (i > 0) accM += haversineM(seg[i - 1][1], seg[i - 1][0], seg[i][1], seg[i][0]);
        const ele = seg[i][2];
        if (ele !== undefined && Number.isFinite(ele)) pts.push({ dKm: accM / 1000, ele });
      }
    }
    if (pts.length < 2) return null;
    // 최대 180샘플로 균등 추출
    const step = Math.max(1, Math.floor(pts.length / 180));
    const sampled = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    const maxD = sampled[sampled.length - 1].dKm || 1;
    let minE = Infinity, maxE = -Infinity;
    for (const p of sampled) {
      if (p.ele < minE) minE = p.ele;
      if (p.ele > maxE) maxE = p.ele;
    }
    const spanE = Math.max(10, maxE - minE);
    const padE = spanE * 0.1;
    const lo = minE - padE;
    const hi = maxE + padE;
    const W = 600, H = 110, L = 36, R = 8, T = 10, B = 20;
    const pw = W - L - R;
    const ph = H - T - B;
    const xy = sampled.map((p) => [
      L + (p.dKm / maxD) * pw,
      T + (1 - (p.ele - lo) / (hi - lo)) * ph,
    ]);
    const lineD = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
    const areaD = `${lineD}L${xy[xy.length - 1][0].toFixed(1)},${(T + ph).toFixed(1)}L${xy[0][0].toFixed(1)},${(T + ph).toFixed(1)}Z`;
    return { W, H, L, T, ph, maxD, minE: Math.round(minE), maxE: Math.round(maxE), lineD, areaD };
  }, [segments]);

  if (!profile) return null;

  return (
    <div className={s.wrap}>
      <div className={s.head}>
        <span className={s.title}>고도 프로필</span>
        <div className={s.stats}>
          <span>최저 {eleMin ?? profile.minE}m</span>
          <span>최고 {eleMax ?? profile.maxE}m</span>
          {eleGainM !== undefined && <span>상승 +{eleGainM}m</span>}
          {eleLossM !== undefined && <span>하강 -{eleLossM}m</span>}
        </div>
      </div>
      <svg className={s.svg} viewBox={`0 0 ${profile.W} ${profile.H}`} preserveAspectRatio="none" role="img" aria-label="고도 프로필">
        <line className={s.grid} x1={profile.L} y1={profile.T} x2={profile.W - 8} y2={profile.T} />
        <line className={s.grid} x1={profile.L} y1={profile.T + profile.ph / 2} x2={profile.W - 8} y2={profile.T + profile.ph / 2} />
        <line className={s.grid} x1={profile.L} y1={profile.T + profile.ph} x2={profile.W - 8} y2={profile.T + profile.ph} />
        <path className={s.area} d={profile.areaD} />
        <path className={s.line} d={profile.lineD} />
        <text className={s.lbl} x={2} y={profile.T + 8}>{profile.maxE}m</text>
        <text className={s.lbl} x={2} y={profile.T + profile.ph}>{profile.minE}m</text>
        <text className={s.lbl} x={profile.L} y={profile.H - 4}>0km</text>
        <text className={s.lbl} x={profile.W - 44} y={profile.H - 4}>{profile.maxD.toFixed(1)}km</text>
      </svg>
    </div>
  );
}
