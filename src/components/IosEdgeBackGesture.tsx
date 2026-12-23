import { shouldTurn } from '../hooks/usePageSwipe';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Capacitor } from '@capacitor/core';
import { TABS, type TabId } from './TabBar';

export type IosBackPreview = { node: HTMLElement; scrollY: number };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const easing = 'cubic-bezier(.22,.75,.2,1)';

type Drag = { move: (dx: number) => void; reset: () => void; commit: () => void };

// Lock direction once. A vertical scroll, pinch or nested carousel owns the
// entire touch sequence once rejected, even if it later changes direction.
function bindSwipe(el: HTMLElement, edge: boolean, begin: (sign: number) => Drag | null) {
  let start: Touch | null = null;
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
    if (settling) drag?.commit();
    else cancel();
  }
  function down(e: TouchEvent) {
    if (timer || settling) return;
    cancel();
    const target = e.target;
    if (!(target instanceof Element) || e.touches.length !== 1 || history.state?.sheet ||
        document.getSelection()?.isCollapsed === false ||
        target.closest('button,a,summary,input,textarea,select,[contenteditable=true],[role=slider],[role=dialog],nav,video') ||
        document.querySelector('[aria-modal=true], [role=dialog]')) return;
    const t = e.touches[0];
    if (edge ? t.clientX > 24 : t.clientX <= 24 || t.clientX >= innerWidth - 24) return;
    if (!edge) {
      for (let n: Element | null = target; n && n !== el; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth && /auto|scroll/.test(getComputedStyle(n).overflowX)) return;
      }
    }
    start = t;
    last = speed = 0;
    time = performance.now();
  }
  function move(e: TouchEvent) {
    if (!start) return;
    if (e.defaultPrevented || e.touches.length !== 1 || !e.cancelable) return cancel();
    const t = e.touches[0];
    const x = t.clientX - start.clientX;
    const y = t.clientY - start.clientY;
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
    speed = (dx - last) / Math.max(8, now - time);
    last = dx;
    time = now;
    if (!reduced()) drag.move(dx);
  }
  function end(e: TouchEvent) {
    if (!start) return;
    start = null;
    if (!drag) return;
    if (e.cancelable) e.preventDefault();
    const velocity = performance.now() - time < 90 ? speed : 0;
    const commit = shouldTurn(last, velocity, innerWidth);
    const ms = reduced() ? 0 : commit && !edge ? 0 : 175;
    el.style.transition = 'transform ' + ms + 'ms ' + easing + ', opacity ' + ms + 'ms ease';
    if (ms) drag.move(commit ? innerWidth : 0);
    settling = commit;
    if (!ms) return settled();
    el.addEventListener('transitionend', settled);
    timer = window.setTimeout(settled, ms + 60);
  }
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('touchmove', move, { passive: false });
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', cancel);
  window.addEventListener('resize', cancel);
  document.addEventListener('visibilitychange', cancel);
  return () => {
    cancel();
    el.removeEventListener('touchstart', down);
    el.removeEventListener('touchmove', move);
    el.removeEventListener('touchend', end);
    el.removeEventListener('touchcancel', cancel);
    window.removeEventListener('resize', cancel);
    document.removeEventListener('visibilitychange', cancel);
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
    if (!document.documentElement.dataset.motion && history.state?.depth && !document.querySelector('[data-returning]')) {
      page.classList.add('tab-changing');
      page.addEventListener('animationend', () => page.classList.remove('tab-changing'), { once: true });
    }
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
      behind.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;background:var(--surface);z-index:0;transform:translateZ(0)';
      const content = el.querySelector<HTMLElement>('.screen-content')!;
      const savedY = window.scrollY;
      const extent = Math.max(0, el.offsetHeight - innerHeight);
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
            el.style.marginBottom = extent + 'px';
            el.style.height = innerHeight + 'px';
            content.style.top = -savedY + 'px';
            el.style.boxShadow = '-6px 0 22px #24170220';
          }
          behind.style.transition = el.style.transition;
          behind.style.transform = 'translate3d(' + (dx - width) * .2 + 'px,0,0)';
          el.style.transform = 'translate3d(' + dx + 'px,' + savedY + 'px,0)';
        },
        reset() {
          behind.remove();
          preview.node.remove();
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
