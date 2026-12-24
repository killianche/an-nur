// One delegated handler also covers portals, lazy screens and iOS taps where
// :active can be over before the next paint. Never delay the click itself.
export function installPressMotion() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const options = { capture: true, passive: true };
  let held: { id: number; x: number; y: number; release: () => void } | undefined;
  const running = new WeakMap<Element, Animation>();

  function press(target: EventTarget | null, id: number, x = 0, y = 0) {
    if (reduced.matches || !(target instanceof Element)) return;
    const button = target.closest('button, [role="button"], summary, a[href], input:is([type=submit],[type=button])');
    if (!(button instanceof HTMLElement) || button.closest(':disabled,[aria-disabled=true],[inert]')) return;
    release();
    const width = button.offsetWidth;
    if (!width) return;
    // Rows should move by a few pixels at most. Individual scale leaves
    // the control's existing translations, rotation and layout intact.
    const scale = String(1 - Math.min(.075, 6 / width));
    const prev = running.get(button);
    const from = prev ? getComputedStyle(button).scale : '1';
    prev?.cancel();
    const down = button.animate([{ scale: from }, { scale }], {
      duration: 80, easing: 'ease-out', fill: 'forwards',
    });
    running.set(button, down);
    held = { id, x, y, release() {
      // Fast taps still get a visible press before springing back.
      down.finished.then(() => {
        if (running.get(button) !== down) return;
        down.cancel();
        running.delete(button);
        if (!button.isConnected || reduced.matches) return;
        const up = button.animate([{ scale }, { scale: '1' }], {
          duration: 210, easing: 'cubic-bezier(.2,.86,.32,1.16)',
        });
        running.set(button, up);
        up.onfinish = () => { if (running.get(button) === up) running.delete(button); };
      }, () => { /* superseded by a second tap */ });
    } };
  }
  function release(e?: PointerEvent) {
    if (!held || (e && held.id !== e.pointerId)) return;
    held.release();
    held = undefined;
  }
  document.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) press(e.target, e.pointerId, e.clientX, e.clientY);
    else release();
  }, options);
  document.addEventListener('pointermove', e => {
    if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 9) release(e);
  }, options);
  document.addEventListener('pointerup', release, options);
  document.addEventListener('pointercancel', release, options);
  document.addEventListener('keydown', e => {
    if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) press(e.target, -1);
  }, options);
  document.addEventListener('keyup', () => { if (held?.id === -1) release(); }, options);
  window.addEventListener('blur', () => release());
  document.addEventListener('visibilitychange', () => release());
}
