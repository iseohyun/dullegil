import { useEffect, useState } from 'react';
import { BP } from '../constants/breakpoints';

export type Axis = 'mobile' | 'half' | 'full';

function currentAxis(): Axis {
  if (typeof window === 'undefined') return 'half';
  const w = window.innerWidth;
  if (w <= BP.phone) return 'mobile';
  if (w >= BP.full) return 'full';
  return 'half';
}

export function useAxis(): Axis {
  const [axis, setAxis] = useState<Axis>(currentAxis);
  useEffect(() => {
    const onResize = () => setAxis(currentAxis());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return axis;
}
