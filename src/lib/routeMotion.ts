import { flushSync } from 'react-dom';

let generation = 0;
export function routeMotion(direction: 'push' | 'pop' | 'tabs', render: () => void) {
  const id = ++generation;
  const root = document.documentElement;
  const interactive = document.querySelector('[data-returning=true]');
  if (direction === 'tabs' || interactive || !document.startViewTransition ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) {
    delete root.dataset.motion;
    render();
    return;
  }
  root.dataset.motion = direction;
  // Animate viewport snapshots, never transform the scrollable reading
  // surface or change the containing block of fixed controls.
  const transition = document.startViewTransition(() => {
    if (id === generation) flushSync(render);
  });
  void transition.finished.finally(() => {
    if (id === generation) delete root.dataset.motion;
  });
}
