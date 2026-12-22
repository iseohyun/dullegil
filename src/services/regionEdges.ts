import { polygonsOf, type GeoFeature } from './geo';

/**
 * 행정구역 지도의 면과 공유 경계선 한 겹 그리기(WebApp Common GUI 「지도」 「경계선 그리기」).
 */
export const EDGE_MIN_PX = 1.2;
export const EDGE_MARGIN_PX = 20;

export interface EdgeRing {
  arcs: number[];
  box: [number, number, number, number];
}

export interface EdgeTopo {
  arcs: Float64Array[];
  arcBox: Float64Array;
  rings: EdgeRing[][];
}

export function buildEdges(features: GeoFeature[], pt: (c: number[]) => number[]): EdgeTopo {
  const ids = new Map<string, number>();
  const xs: number[] = [];
  const ys: number[] = [];
  const idOf = (c: number[]) => {
    const key = `${c[0]},${c[1]}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = xs.length;
      ids.set(key, id);
      const [x, y] = pt(c);
      xs.push(x);
      ys.push(y);
    }
    return id;
  };

  const ringIds: number[][] = [];
  const ringOwner: number[] = [];
  features.forEach((f, fi) => {
    for (const poly of polygonsOf(f)) {
      for (const r of poly) {
        const out: number[] = [];
        for (const c of r) {
          const id = idOf(c);
          if (out[out.length - 1] !== id) out.push(id);
        }
        while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
        if (out.length < 3) continue;
        ringIds.push(out);
        ringOwner.push(fi);
      }
    }
  });

  const N = xs.length;
  const segOf = new Map<number, number>();
  const sa: number[] = [];
  const sb: number[] = [];
  const use: number[] = [];
  const sum: number[] = [];
  const sq: number[] = [];
  const ringSegs = ringIds.map((r, ri) => {
    const k = ri + 1;
    return r.map((a, i) => {
      const b = r[(i + 1) % r.length];
      const key = a < b ? a * N + b : b * N + a;
      let s = segOf.get(key);
      if (s === undefined) {
        s = sa.length;
        segOf.set(key, s);
        sa.push(a);
        sb.push(b);
        use.push(0);
        sum.push(0);
        sq.push(0);
      }
      use[s]++;
      sum[s] += k;
      sq[s] += k * k;
      return s;
    });
  });

  const S = sa.length;
  const deg = new Int32Array(N);
  const adj0 = new Int32Array(N).fill(-1);
  const adj1 = new Int32Array(N).fill(-1);
  for (let s = 0; s < S; s++) {
    for (const p of [sa[s], sb[s]]) {
      if (deg[p] === 0) adj0[p] = s;
      else if (deg[p] === 1) adj1[p] = s;
      deg[p]++;
    }
  }
  const sameRings = (s: number, t: number) => use[s] === use[t] && sum[s] === sum[t] && sq[s] === sq[t];
  const junction = new Uint8Array(N);
  for (let p = 0; p < N; p++) if (deg[p] !== 2 || !sameRings(adj0[p], adj1[p])) junction[p] = 1;

  const segArc = new Int32Array(S).fill(-1);
  const arcIds: number[][] = [];
  const walk = (start: number, first: number) => {
    const a = arcIds.length;
    const pts = [start];
    let p = start;
    let s = first;
    for (;;) {
      segArc[s] = a;
      p = sa[s] === p ? sb[s] : sa[s];
      pts.push(p);
      if (junction[p]) break;
      s = adj0[p] === s ? adj1[p] : adj0[p];
      if (segArc[s] >= 0) break;
    }
    arcIds.push(pts);
  };
  for (let s = 0; s < S; s++) {
    if (segArc[s] >= 0) continue;
    if (junction[sa[s]]) walk(sa[s], s);
    else if (junction[sb[s]]) walk(sb[s], s);
  }
  for (let s = 0; s < S; s++) if (segArc[s] < 0) walk(sa[s], s);

  const ringArcs = ringIds.map((r, ri): number[] => {
    const segs = ringSegs[ri];
    const n = r.length;
    const start = r.findIndex((p) => junction[p] === 1);
    if (start < 0) {
      const a = segArc[segs[0]];
      if (arcIds[a].length - 1 === n) return [a];
    } else {
      const out: number[] = [];
      let i = 0;
      while (i < n) {
        const j = (start + i) % n;
        const a = segArc[segs[j]];
        const pts = arcIds[a];
        const m = pts.length - 1;
        const fwd = pts[0] === r[j] && pts[1] === r[(j + 1) % n];
        const back = !fwd && pts[m] === r[j] && pts[m - 1] === r[(j + 1) % n];
        if ((!fwd && !back) || r[(j + m) % n] !== (fwd ? pts[m] : pts[0])) break;
        out.push(fwd ? a : ~a);
        i += m;
      }
      if (i === n) return out;
    }
    arcIds.push([...r, r[0]]);
    return [arcIds.length - 1];
  });

  const arcs = arcIds.map((pts) => {
    const a = new Float64Array(pts.length * 2);
    pts.forEach((p, i) => { a[i * 2] = xs[p]; a[i * 2 + 1] = ys[p]; });
    return a;
  });
  const arcBox = new Float64Array(arcs.length * 4);
  arcs.forEach((a, i) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let j = 0; j < a.length; j += 2) {
      x0 = Math.min(x0, a[j]); x1 = Math.max(x1, a[j]);
      y0 = Math.min(y0, a[j + 1]); y1 = Math.max(y1, a[j + 1]);
    }
    arcBox.set([x0, y0, x1, y1], i * 4);
  });
  const rings: EdgeRing[][] = features.map(() => []);
  ringArcs.forEach((refs, ri) => {
    const box: EdgeRing['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ref of refs) {
      const b = (ref < 0 ? ~ref : ref) * 4;
      box[0] = Math.min(box[0], arcBox[b]); box[1] = Math.min(box[1], arcBox[b + 1]);
      box[2] = Math.max(box[2], arcBox[b + 2]); box[3] = Math.max(box[3], arcBox[b + 3]);
    }
    rings[ringOwner[ri]].push({ arcs: refs, box });
  });
  return { arcs, arcBox, rings };
}

export interface EdgeFrame {
  x0: number; y0: number; x1: number; y1: number; tol: number; digits: number;
}

export function drawEdges(topo: EdgeTopo, fr: EdgeFrame): { fills: string[]; edges: string } {
  const { arcs, arcBox } = topo;
  const tol2 = fr.tol * fr.tol;
  const meets = (x0: number, y0: number, x1: number, y1: number) => x0 <= fr.x1 && x1 >= fr.x0 && y0 <= fr.y1 && y1 >= fr.y0;
  const thinned = new Map<number, number[]>();
  const thin = (i: number) => {
    const hit = thinned.get(i);
    if (hit) return hit;
    const a = arcs[i];
    const n = a.length / 2;
    let out = [a[0], a[1]];
    let lx = a[0], ly = a[1];
    for (let j = 1; j < n - 1; j++) {
      const x = a[j * 2], y = a[j * 2 + 1];
      if ((x - lx) ** 2 + (y - ly) ** 2 < tol2) continue;
      out.push(x, y); lx = x; ly = y;
    }
    out.push(a[n * 2 - 2], a[n * 2 - 1]);
    if (out.length < 8 && n >= 4 && a[0] === a[n * 2 - 2] && a[1] === a[n * 2 - 1]) {
      const k1 = Math.round((n - 1) / 3), k2 = Math.round(((n - 1) * 2) / 3);
      out = [a[0], a[1], a[k1 * 2], a[k1 * 2 + 1], a[k2 * 2], a[k2 * 2 + 1], a[0], a[1]];
    }
    thinned.set(i, out);
    return out;
  };
  const num = (v: number) => v.toFixed(fr.digits);

  let edges = '';
  for (let i = 0; i < arcs.length; i++) {
    const b = i * 4;
    if (!meets(arcBox[b], arcBox[b + 1], arcBox[b + 2], arcBox[b + 3])) continue;
    const p = thin(i);
    edges += `M${num(p[0])},${num(p[1])}`;
    for (let j = 2; j < p.length; j += 2) edges += `L${num(p[j])},${num(p[j + 1])}`;
  }

  const fills = topo.rings.map((rings) => {
    let d = '';
    for (const ring of rings) {
      if (!meets(...ring.box)) continue;
      let k = 0;
      let part = '';
      ring.arcs.forEach((ref, ai) => {
        const p = thin(ref < 0 ? ~ref : ref);
        const m = p.length / 2;
        const end = ai === ring.arcs.length - 1 ? m - 1 : m;
        for (let t = k ? 1 : 0; t < end; t++) {
          const j = ref < 0 ? m - 1 - t : t;
          part += `${k ? 'L' : 'M'}${num(p[j * 2])},${num(p[j * 2 + 1])}`;
          k++;
        }
      });
      if (k >= 3) d += `${part}Z`;
    }
    return d;
  });
  return { fills, edges };
}
