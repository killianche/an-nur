import { shouldTurn } from '../hooks/usePageSwipe';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Capacitor } from '@capacitor/core';
import { TABS, type TabId } from './TabBar';

export type IosBackPreview = { node: HTMLElement; scrollY: number };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easing = 'cubic-bezier(.22,.8,.25,1)';

type Drag = { move: (dx: number) => void; reset: () => void; commit: () => void };

// Lock direction once. A vertical scroll, pinch or nested carousel owns the
// entire touch sequence once rejected, even if it later changes direction.
function bindSwipe(el: HTMLElement, edge: boolean, begin: (sign: number) => Drag | null) {
  let start: { x: number; y: number; id: number } | null = null;
  let drag: Drag | null = null;
  let settling = false;
  let sign = 0, last = 0, time = 0, speed = 0, timer = 0;
  function cancel() {
    settling = false;
    el.removeEventListener('transitionend', settled);
    clearTimeout(timer);
    timer = 0;
    start = null;
    drag?.reset();
    drag = null;
  }
  function settled(e?: TransitionEvent) {
    if (e && (e.target !== el || e.propertyName !== 'transform')) return;
    clearTimeout(timer);
    timer = 0;
    el.removeEventListener('transitionend', settled);
    if (settling && drag) drag.commit();
    else cancel();
  }
  function down(e: TouchEvent) {
    if (timer || settling) return;
    if (drag) return interrupt();
    cancel();
    const target = e.target;
    if (!(target instanceof Element) || e.touches.length !== 1 || history.state?.sheet ||
        document.getSelection()?.isCollapsed === false ||
        target.closest('input,textarea,select,[contenteditable=true],[role=slider],[role=dialog],nav,video') ||
        (!edge && target.closest('button,a,summary')) ||
        document.querySelector('[aria-modal=true], [role=dialog]')) return;
    const t = e.touches[0];
    if (edge ? t.clientX > 24 : t.clientX <= 24 || t.clientX >= innerWidth - 24) return;
    if (!edge) {
      for (let n: Element | null = target; n && n !== el; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth && /auto|scroll/.test(getComputedStyle(n).overflowX)) return;
      }
    }
    start = { x: t.clientX, y: t.clientY, id: t.identifier };
    last = speed = 0;
    time = performance.now();
  }
  function move(e: TouchEvent) {
    if (!start) return;
    if (e.defaultPrevented || e.touches.length !== 1 || !e.cancelable) return interrupt();
    const t = e.touches[0];
    if (t.identifier !== start.id) return interrupt();
    const x = t.clientX - start.x;
    const y = t.clientY - start.y;
    if (!drag) {
      if (Math.max(Math.abs(x), Math.abs(y)) < 6) return;
      if (Math.abs(x) <= 1.35 * Math.abs(y) || (edge && x < 0)) return cancel();
      sign = Math.sign(x);
      drag = begin(sign);
      if (!drag) return cancel();
    }
    e.preventDefault();
    const dx = Math.max(0, Math.min(innerWidth, sign * x));
    const now = performance.now();
    const instant = (dx - last) / Math.max(8, now - time);
    speed = Math.sign(instant) === Math.sign(speed) ? .4 * speed + .6 * instant : instant;
    last = dx;
    time = now;
    if (!reduced()) drag.move(dx);
  }
  function end(e: TouchEvent) {
    if (e.type === 'touchcancel' || e.touches.length) return interrupt();
    settle(e);
  }
  function settle(e?: TouchEvent) {
    if (!start) return;
    start = null;
    if (!drag) return;
    if (e?.cancelable) e.preventDefault();
    const velocity = performance.now() - time < 90 ? speed : 0;
    const commit = !!e && shouldTurn(last, velocity, innerWidth);
    const remaining = commit ? innerWidth - last : last;
    const ms = reduced() || (commit && !edge) || remaining < 1 ? 0 :
      Math.round(Math.max(105, Math.min(295, 112 + 205 * remaining / innerWidth - 35 * Math.abs(velocity))));
    el.style.transition = 'transform ' + ms + 'ms ' + easing + ', opacity ' + ms + 'ms ease';
    if (!reduced()) drag.move(commit ? innerWidth : 0);
    settling = commit;
    if (!ms) return settled();
    el.addEventListener('transitionend', settled);
    timer = window.setTimeout(settled, ms + 60);
  }
  // A Safari toolbar resize during history.back() must not expose the
  // outgoing page between the last drag frame and popstate.
  function interrupt() {
    if (settling || timer) return;
    if (drag && start && !document.hidden) settle();
    else cancel();
  }
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('touchmove', move, { passive: false });
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
  window.addEventListener('resize', interrupt);
  document.addEventListener('visibilitychange', interrupt);
  return () => {
    cancel();
    el.removeEventListener('touchstart', down);
    el.removeEventListener('touchmove', move);
    el.removeEventListener('touchend', end);
    el.removeEventListener('touchcancel', end);
    window.removeEventListener('resize', interrupt);
    document.removeEventListener('visibilitychange', interrupt);
  };
}

export function TabPage({ tab, children, select }: {
  tab: TabId; children: ReactNode; select: (tab: TabId) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const action = useRef(select);
  action.current = select;
  useLayoutEffect(() => {
    const page = ref.current!;
    return bindSwipe(page, false, sign => {
      const next = TABS[TABS.findIndex(t => t.id === tab) - sign];
      if (!next) return null;
      return {
        move(dx) {
          page.style.transform = 'translate3d(' + sign * dx * .38 + 'px,0,0)';
          page.style.opacity = String(1 - dx / innerWidth * .65);
        },
        reset() { page.style.transform = page.style.opacity = page.style.transition = ''; },
        commit() { action.current(next.id); },
      };
    });
  }, [tab]);
  return <div ref={ref} className="tab-page">{children}</div>;
}

export function IosEdgeBackGesture({ currentScreenRef, preview, onBack }: {
  currentScreenRef: RefObject<HTMLDivElement | null>;
  preview?: IosBackPreview | null;
  onBack: () => void;
}) {
  const action = useRef(onBack);
  action.current = onBack;
  useLayoutEffect(() => {
    const el = currentScreenRef.current;
    if (!el || !preview || Capacitor.getPlatform() === 'android') return;
    return bindSwipe(el, true, () => {
      const behind = document.createElement('div');
      behind.setAttribute('aria-hidden', 'true');
      behind.className = 'back-preview';
      behind.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;background:var(--surface);z-index:0;transform:translateZ(0)';
      const content = el.querySelector<HTMLElement>('.screen-content')!;
      const savedY = window.scrollY;
      const height = innerHeight;
      const extent = Math.max(0, el.offsetHeight - height);
      const width = innerWidth;
      let mounted = false;
      return {
        move(dx) {
          if (!mounted) {
            mounted = true;
            preview.node.style.top = -preview.scrollY + 'px';
            behind.append(preview.node);
            el.before(behind);
            // Keep fixed chrome viewport-sized when the transformed route
            // becomes its containing block. Preserve document scroll extent.
            if (extent || savedY) {
              el.style.marginBottom = extent + 'px';
              el.style.height = height + 'px';
              content.style.top = -savedY + 'px';
            }
            el.style.boxShadow = '-6px 0 22px #24170220';
          }
          behind.style.transition = el.style.transition;
          const progress = dx / width;
          behind.style.opacity = String(.8 + .2 * progress);
          behind.style.transform = 'translate3d(' + (dx - width) * .18 + 'px,0,0)';
          el.style.transform = 'translate3d(' + dx + 'px,' + savedY + 'px,0)';
        },
        reset() {
          // Keep the final image over the restored tab for one paint. Let
          // updated progress and decoded artwork blend in, never replay push.
          if (el.dataset.returning && mounted && !reduced()) {
            behind.style.zIndex = '2';
            behind.style.transition = 'none';
            const fade = behind.animate([{ opacity: 1 }, { opacity: 0 }],
              { delay: 20, duration: 105, easing: 'ease-out', fill: 'both' });
            const cleanup = window.setTimeout(() => behind.remove(), 220);
            fade.onfinish = fade.oncancel = () => {
              clearTimeout(cleanup);
              behind.remove();
            };
          } else behind.remove();
          el.style.transform = el.style.transition = el.style.height = el.style.marginBottom = el.style.boxShadow = '';
          content.style.top = '';
        },
        commit() {
          el.dataset.returning = 'true';
          action.current();
        },
      };
    });
  }, [currentScreenRef, preview]);
  return null;
}
