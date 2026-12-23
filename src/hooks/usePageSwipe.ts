import { useLayoutEffect, useRef, type RefObject } from 'react';

type ChangePage = (step: -1 | 1) => void;

// WKWebView can cancel the pointer stream during a pan. Track one touch
// through touchend, claiming only horizontal movement before native scroll.
export function bindPageSwipe(el: HTMLElement, change: ChangePage) {
  let start: { id: number; x: number; y: number; horizontal: boolean } | null = null;
  const reset = () => { start = null; };
  function down(e: TouchEvent) {
    reset();
    if (e.touches.length !== 1 || e.defaultPrevented) return;
    const t = e.touches[0];
    if (t.clientX <= 24 || (e.target as Element).closest('input,textarea,select,[role=slider]')) return;
    start = { id: t.identifier, x: t.clientX, y: t.clientY, horizontal: false };
  }
  function move(e: TouchEvent) {
    if (!start || e.touches.length !== 1 || e.touches[0].identifier !== start.id) return reset();
    if (!start.horizontal) {
      const dx = Math.abs(e.touches[0].clientX - start.x);
      const dy = Math.abs(e.touches[0].clientY - start.y);
      if (Math.max(dx, dy) < 7) return;
      if (dx < dy * 1.3) return reset();
      start.horizontal = true;
    }
    if (e.cancelable) e.preventDefault();
  }
  function up(e: TouchEvent) {
    const origin = start;
    reset();
    const t = e.changedTouches[0];
    if (!origin || e.touches.length || t?.identifier !== origin.id) return;
    const dx = t.clientX - origin.x;
    // A quick flick may have no intermediate move. Never count a swipe as a tap.
    if (Math.abs(dx) < 36 || Math.abs(dx) <= Math.abs(t.clientY - origin.y) * 1.3) return;
    if (e.cancelable) e.preventDefault();
    change(dx < 0 ? 1 : -1);
  }
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('touchmove', move, { passive: false });
  el.addEventListener('touchend', up, { passive: false });
  el.addEventListener('touchcancel', reset);
  return () => {
    el.removeEventListener('touchstart', down);
    el.removeEventListener('touchmove', move);
    el.removeEventListener('touchend', up);
    el.removeEventListener('touchcancel', reset);
  };
}

export function usePageSwipe(ref: RefObject<HTMLElement>, change: ChangePage, enabled = true) {
  const latest = useRef(change);
  useLayoutEffect(() => { latest.current = change; });
  useLayoutEffect(() => {
    if (enabled && ref.current) return bindPageSwipe(ref.current, step => latest.current(step));
  }, [ref, enabled]);
}

export function revealPage(el: HTMLElement, step: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.animate([{transform:'translateX(' + step * 28 + 'px)',opacity:.6},
    {transform:'translateX(0)',opacity:1}],{duration:175,easing:'ease-out'});
}
