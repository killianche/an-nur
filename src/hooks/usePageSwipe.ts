import { useRef, type PointerEvent } from 'react';

// Pan-y stays native. A new contact never inherits the axis or inertia of the last one.
export function usePageSwipe(change: (step: -1 | 1) => void) {
  const contact = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const reset = () => { contact.current = null; };
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      reset();
      if (!e.isPrimary || e.pointerType === 'mouse' || e.clientX <= 24 ||
          (e.target as Element).closest('input,textarea,select,[role=slider]')) return;
      contact.current = { id: e.pointerId, x:e.clientX, y:e.clientY, horizontal:false };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const start = contact.current;
      if (!start || start.id !== e.pointerId || start.horizontal) return;
      const dx = Math.abs(e.clientX - start.x), dy = Math.abs(e.clientY - start.y);
      if (Math.max(dx,dy) < 7) return;
      if (dx < dy * 1.45) return reset();
      start.horizontal = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const start = contact.current;
      reset();
      if (!start?.horizontal || start.id !== e.pointerId) return;
      const dx = e.clientX - start.x;
      if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.3) {
        change(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancel: reset,
  };
}

export function revealPage(el: HTMLElement, step: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.animate([{transform:'translateX(' + step * 28 + 'px)',opacity:.6},
    {transform:'translateX(0)',opacity:1}],{duration:175,easing:'ease-out'});
}
