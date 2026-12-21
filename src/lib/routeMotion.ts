import { flushSync } from 'react-dom';

let generation = 0;
export function routeMotion(direction: 'push' | 'pop' | 'tabs', render: () => void) {
  const id = ++generation;
  const root = document.documentElement;
  const interactive = document.querySelector('[data-returning=true]');
  if (direction === 'tabs' || interactive || !document.startViewTransition ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) {
    delete root.dataset.motion;
    if (interactive) {
      // The outgoing DOM is gone by the time TabPage mounts. Keep the flag
      // across the whole commit so it cannot run a second entry animation.
      root.dataset.motion = 'interactive';
      try { flushSync(render); } finally { delete root.dataset.motion; }
    } else render();
    return;
  }
  root.dataset.motion = direction;
  // Animate viewport snapshots, never transform the scrollable reading
  // surface or change the containing block of fixed controls.
  const transition = document.startViewTransition(async () => {
    if (id !== generation) return;
    flushSync(render);
    // Let the local first page replace the skeleton before taking the
    // incoming snapshot. Never block a slow network on a full chapter.
    const placeholder = document.querySelector('[data-ayah-placeholder]');
    if (placeholder) await new Promise<void>(resolve => {
      const observer = new MutationObserver(() => { if (!placeholder.isConnected) finish(); });
      function finish() {
        observer.disconnect();
        clearTimeout(timer);
        resolve();
      }
      const timer = window.setTimeout(finish, 140);
      observer.observe(placeholder.parentElement!, { childList:true });
    });
  });
  void transition.finished.finally(() => {
    if (id === generation) delete root.dataset.motion;
  });
}
