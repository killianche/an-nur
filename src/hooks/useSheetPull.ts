import { useLayoutEffect, useRef } from 'react';

type Options = {
  close: () => void;
  enabled: boolean;
  headerOnly?: boolean;
  onTop?: () => boolean;
};

export function useSheetPull(options: Options) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const live = useRef(options);
  useLayoutEffect(() => { live.current = options; });
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !options.enabled) return;
    return bindSheetPull(sheet, backdrop.current, () => live.current);
  }, [options.enabled]);
  return { sheetRef, backdrop };
}

// A button is a valid origin for a pull. Only a tap should activate it.
export function bindSheetPull(sheet: HTMLElement, shade: HTMLElement | null, options: () => Options) {
  type Contact = {
    id: number; x: number; y: number; scroll: HTMLElement | null; offset: number;
    axis: 'pending' | 'down' | 'back'; lastY: number; lastTime: number; speed: number;
  };
  let contact: Contact | null = null;
  let distance = 0;
  let frame = 0;
  let blockClickUntil = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const top = () => options().onTop?.() ?? true;

  function paint(pixels: number) {
    if (distance === pixels) return;
    distance = pixels;
    sheet.toggleAttribute('data-sheet-pulling', pixels > 0);
    shade?.toggleAttribute('data-sheet-pulling', pixels > 0);
    sheet.style.setProperty('--sheet-pull', pixels + 'px');
    shade?.style.setProperty('--sheet-dim', String(Math.max(0, 1 - pixels / 240)));
  }

  function cancel() {
    cancelAnimationFrame(frame);
    contact = null;
    paint(0);
  }

  function start(e: TouchEvent) {
    cancel();
    blockClickUntil = 0;
    if (e.touches.length !== 1 || !top() || e.defaultPrevented) return;
    const target = e.target as Element;
    if (target.closest('input,textarea,select,[contenteditable=true],[role=slider]')) return;
    const { clientX: x, clientY: y, identifier: id } = e.touches[0];
    const header = target.closest('[data-sheet-header],.reader-bar,.dua-meta,header');
    if ((target === shade || (options().headerOnly && !header)) && x > 24) return;
    const scroll = header ? null : target.closest<HTMLElement>('[data-sheet-scroll]') ?? sheet;
    contact = { id, x, y, scroll, offset: Math.max(0, scroll?.scrollTop ?? 0),
      axis: 'pending', lastY: y, lastTime: e.timeStamp, speed: 0 };
  }

  function move(e: TouchEvent) {
    const c = contact;
    if (!c) return;
    if (e.touches.length !== 1 || e.touches[0].identifier !== c.id || e.defaultPrevented) return cancel();
    const {clientX: x, clientY: y} = e.touches[0];
    const dy = y - c.y, dx = x - c.x;
    if (c.axis === 'pending') {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      if (c.x <= 24 && dx > Math.abs(dy) * 1.3) c.axis = 'back';
      else if (dy > Math.abs(dx) * 1.2 && e.target !== shade &&
        (!options().headerOnly || (e.target as Element).closest('header'))) c.axis = 'down';
      else return cancel(); // native upward scroll, text selection or horizontal paging
    }
    // Keep ownership from the first downward move. Once WebKit takes over
    // native panning, it can cancel the stream before it reaches the top.
    if (!e.cancelable) return cancel();
    e.preventDefault();
    if (c.axis === 'back') return;
    const dt = e.timeStamp - c.lastTime;
    if (dt > 0) c.speed = (y - c.lastY) / dt;
    c.lastTime = e.timeStamp;
    c.lastY = y;
    if (c.scroll) c.scroll.scrollTop = Math.max(0, c.offset - dy);
    paint(Math.max(0, dy - c.offset));
  }

  // Momentum within a long list must stop at the boundary and never close it.
  function coast(scroll: HTMLElement, speed: number) {
    const origin = scroll.scrollTop, started = performance.now();
    const step = (now: number) => {
      const decay = Math.exp(-Math.max(0, now - started) / 240);
      scroll.scrollTop = origin - speed * 240 * (1 - decay);
      if (scroll.scrollTop > 0 && scroll.scrollTop < scroll.scrollHeight - scroll.clientHeight &&
          Math.abs(speed) * decay > .04) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function end(e: TouchEvent) {
    const c = contact;
    contact = null;
    if (!c || c.axis === 'pending' || !top() || e.changedTouches[0]?.identifier !== c.id) return cancel();
    if (e.cancelable) e.preventDefault();
    blockClickUntil = performance.now() + 400;
    const t = e.changedTouches[0];
    const speed = e.timeStamp - c.lastTime < 85 ? c.speed : 0;
    const threshold = Math.min(112, Math.max(64, sheet.clientHeight * .18));
    const dismiss = c.axis === 'back'
      ? t.clientX - c.x > Math.max(56, Math.abs(t.clientY - c.y) * 1.5)
      : speed > -.35 && (distance >= threshold || (distance >= 24 && speed > .55));
    if (dismiss) {
      // Keep the current transform as the starting frame of the exit.
      sheet.removeAttribute('data-sheet-pulling');
      shade?.removeAttribute('data-sheet-pulling');
      options().close();
    } else {
      if (!distance && c.scroll && Math.abs(speed) > .1 && !reduced()) coast(c.scroll, speed);
      paint(0);
    }
  }

  function click(e: MouseEvent) {
    if (!e.detail || performance.now() >= blockClickUntil) return;
    blockClickUntil = 0;
    e.preventDefault();
    e.stopPropagation();
  }

  const surfaces = shade ? [sheet, shade] : [sheet];
  for (const el of surfaces) {
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', cancel);
    el.addEventListener('click', click, true);
  }
  window.addEventListener('resize', cancel);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', cancel);
    for (const el of surfaces) {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
      el.removeEventListener('click', click, true);
    }
  };
}
