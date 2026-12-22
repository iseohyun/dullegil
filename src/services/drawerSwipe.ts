import { useEffect } from 'react';
import type { Axis } from './axis';
import type { RailSide } from './settings';

const EDGE_PX = 28;
const SWIPE_PX = 44;

export function useDrawerSwipe({
  axis,
  railSide,
  open,
  onOpen,
  onClose,
}: {
  axis: Axis;
  railSide: RailSide;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (axis === 'full') return;
    let start: { x: number; y: number; edge: boolean; closing: boolean } | null = null;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { start = null; return; }
      const target = e.target as Element | null;
      if (target?.closest('.cg-map-body:not(:has(.is-locked)), input, textarea, select')) {
        start = null;
        return;
      }
      const t = e.touches[0];
      const vw = window.innerWidth;
      const onRailEdge = railSide === 'right' ? t.clientX >= vw - EDGE_PX : t.clientX <= EDGE_PX;
      if (!open && onRailEdge) start = { x: t.clientX, y: t.clientY, edge: true, closing: false };
      else if (open) start = { x: t.clientX, y: t.clientY, edge: false, closing: true };
      else start = null;
    };

    const onEnd = (e: TouchEvent) => {
      if (!start || !e.changedTouches.length) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const cur = start;
      start = null;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      const inward = railSide === 'right' ? dx < 0 : dx > 0;
      if (cur.edge && inward) onOpen();
      else if (cur.closing && !inward) onClose();
    };

    const onCancel = () => { start = null; };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
    };
  }, [axis, railSide, open, onOpen, onClose]);
}
