import { useLayoutEffect, useRef } from 'react';

export function StatusBarScrim({ tabs }: { tabs: boolean }) {
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const update = () => {
      top.current?.classList.toggle('scrolled', window.scrollY > 2);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  const blur = 'saturate(var(--edge-saturation, 125%)) blur(10px)';
  const style = { backdropFilter: blur, WebkitBackdropFilter: blur };
  return <>
    <div ref={top} className="edge-glass top" aria-hidden style={style} />
    <div className={tabs ? 'edge-glass bottom dock' : 'edge-glass bottom'} aria-hidden style={style} />
  </>;
}
