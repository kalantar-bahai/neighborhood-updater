import { useEffect, useState } from 'react';

// The part of the screen the keyboard leaves visible. A phone keyboard covers a position: fixed sheet rather than
// pushing it up: it hid the Families matches (owner, 2026-11-28) and Edit details' Save (owner, 2026-12-01), so
// those are laid out inside this area instead.
export type VisibleArea = { top: number; height: number } | null;
function visibleArea(): VisibleArea {
  const vv = typeof window === 'undefined' ? null : window.visualViewport;
  return vv ? { top: vv.offsetTop, height: vv.height } : null;
}
export function useVisibleArea(): VisibleArea {
  const [area, setArea] = useState<VisibleArea>(visibleArea);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setArea(visibleArea());
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);
  return area;
}
