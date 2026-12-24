import { flushSync } from 'react-dom';

type Direction = 'push' | 'pop' | 'reader' | 'theme' | 'tabs';
let generation = 0;
let active: ViewTransition | undefined;
let fallback: Animation | undefined;

// A fade on the live tree is also safe when the reader has restored scroll.
// Transforming its ancestor would unpin the header and the player.
function reveal(direction: Direction) {
  const target = document.querySelector(direction === 'tabs'
    ? '[data-app-screen] .tab-page' : '[data-app-screen="current"]');
  fallback = target?.animate([{ opacity: direction === 'theme' ? .75 : .35 }, { opacity: 1 }], {
    duration: direction === 'tabs' ? 185 : 220, easing: 'cubic-bezier(.2,.7,.3,1)',
  });
}

export function routeMotion(direction: Direction, render: () => void) {
  const id = ++generation;
  const root = document.documentElement;
  active?.skipTransition();
  active = undefined;
  fallback?.cancel();
  delete root.dataset.motion;

  // The finger already finished the whole transition. Render the destination
  // under the last frame of the gesture, without a second entrance.
  if (document.querySelector('[data-returning=true]')) {
    flushSync(render);
    document.querySelector('[data-app-screen] .tab-page')?.setAttribute('data-restored', '');
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    flushSync(render);
    return;
  }
  if (direction === 'tabs' || !document.startViewTransition) {
    flushSync(render);
    reveal(direction);
    return;
  }

  root.dataset.motion = direction;
  let rendered = false;
  const update = () => {
    if (id !== generation || rendered) return;
    rendered = true;
    flushSync(render);
  };
  function recover() {
    if (id !== generation) return;
    delete root.dataset.motion;
    update();
    reveal(direction);
  }
  try {
    // Never hold a frozen frame waiting for a font, a chunk or network data.
    const transition = active = document.startViewTransition(update);
    // WebKit can expose the API but skip capture, e.g. on a viewport resize.
    void transition.ready.catch(recover);
    const done = () => {
      if (id !== generation) return;
      active = undefined;
      delete root.dataset.motion;
    };
    void transition.finished.then(done, done);
  } catch {
    recover();
  }
}
