import { memo, useEffect, useRef } from 'react';

// Равный шаг по длине дуги, а не по горизонтали. Крайние бусины
// остаются за экраном даже при максимальном отклонении нити.
const beads = (() => {
  const points = [{ x: 195, y: 369.5, gold: true }];
  const curvature = 189 / (2 * 215 ** 2);
  let x = 0;
  for (let i = 1; i <= 13; i++) {
    const step = (at: number) => 20 / Math.hypot(1, 2 * curvature * at);
    x += step(x + step(x) / 2);
    const y = 369.5 - curvature * x * x;
    for (const side of [-1, 1]) points.push({ x: 195 + side * x, y, gold: i % 6 === 0 });
  }
  return points;
})();

const fringe = ['#125447', '#2c8270', '#1a6f5b', '#07483c'];
const Thread = memo(function Thread() {
  return <>
    <path d="M-20 275 Q195 464 410 275" fill="none" stroke="#a48956" strokeWidth="2" />
    {beads.map(({ x, y, gold }, i) => (
      <circle key={i} cx={x} cy={y} r={i === 0 ? 11 : 9.6}
        fill={gold ? 'url(#tasbih-gold)' : 'url(#tasbih-jade)'} />
    ))}
  </>;
});

const Tassel = memo(function Tassel() {
  return <>
    <path d="M195 380v26" stroke="#ab854e" strokeWidth="4" />
    <rect x="188" y="383" width="14" height="19" rx="6" fill="url(#tasbih-jade)" />
    <path d="M189 399h12M189 402h12" stroke="#caa166" strokeWidth="2" strokeLinecap="round" />
    {Array.from({ length: 37 }, (_, index) => {
      const i = index - 18;
      return <path key={i} d={`M${195 + i * .23} 404 Q${195 + i * .34} 425 ${195 + i * .92} ${461 - .018 * i * i + Math.sin(i * 17) * 2}`}
        stroke={fringe[Math.abs(i) % 4]} strokeWidth="1.4" strokeLinecap="round" />;
    })}
  </>;
});

export const TasbihBeads = memo(function TasbihBeads({ count }: { count: number }) {
  const thread = useRef<SVGGElement>(null);
  const tassel = useRef<SVGGElement>(null);
  const previous = useRef(count);
  const taps = useRef<number[]>([]);

  useEffect(() => {
    const increased = count > previous.current;
    previous.current = count;
    const line = thread.current!;
    const pendant = tassel.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      taps.current = [];
      line.removeAttribute('transform');
      pendant.removeAttribute('transform');
    }
    // Короткий рывок нити и более медленный взмах кисточки. Импульсы
    // складываются, поэтому серия касаний не обрывает предыдущее движение.
    function animate(now: number) {
      let pull = 0, swing = 0;
      while (taps.current.length && now - taps.current[0] > 1000) taps.current.shift();
      if (!taps.current.length) { reset(); return; }
      for (const tap of taps.current) {
        const t = Math.max(0, now - tap) / 1000;
        pull += Math.exp(-10 * t) * Math.sin(21 * t);
        swing += Math.exp(-6 * t) * Math.sin(16 * t);
      }
      const dx = 25 * Math.tanh(1.52 * pull);
      line.setAttribute('transform', `translate(${dx} ${-dx * .28})`);
      pendant.setAttribute('transform', `rotate(${23 * Math.tanh(1.6 * swing)} 195 370)`);
      frame = requestAnimationFrame(animate);
    }
    if (!increased || reduced.matches) { reset(); return; }
    taps.current.push(performance.now());
    frame = requestAnimationFrame(animate);
    reduced.addEventListener('change', reset);
    return () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change', reset);
    };
  }, [count]);

  return (
    <svg className="tasbih-beads" viewBox="0 0 390 540" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="tasbih-jade" cx=".31" cy=".22" r=".78">
          <stop stopColor="#91bcaa" /><stop offset=".18" stopColor="#469580" />
          <stop offset=".56" stopColor="#167462" /><stop offset=".9" stopColor="#07483e" />
          <stop offset="1" stopColor="#205e50" />
        </radialGradient>
        <radialGradient id="tasbih-gold" cx=".34" cy=".19" r=".83">
          <stop stopColor="#fff8e2" /><stop offset=".35" stopColor="#e6c690" />
          <stop offset=".8" stopColor="#a77839" /><stop offset="1" stopColor="#caa76e" />
        </radialGradient>
      </defs>
      <g ref={thread}>
        <Thread />
        <g ref={tassel}><Tassel /></g>
      </g>
    </svg>
  );
});
