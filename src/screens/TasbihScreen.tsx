import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ScreenHeader, screenHeaderOffset } from '../components/ScreenHeader';
import { goals, insidePad, isTap, loadTasbih, storageKey, type TouchStart } from '../lib/tasbih';
import '../styles/tasbih.css';

const native = Capacitor.isNativePlatform();

function feedback(reached: boolean) {
  if (native) {
    void Haptics.impact({ style: reached ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {});
  } else {
    navigator.vibrate?.(reached ? [45, 60, 45] : 12);
  }
}

function Dial({ count, goal }: { count: number; goal: number }) {
  const ratio = goal ? Math.min(count / goal, 1) : (count % 33) / 33;
  const reached = goal > 0 && count >= goal;
  return (
    <span className="tasbih-dial" aria-hidden>
      <svg viewBox="0 0 320 320" fill="none">
        <circle cx="160" cy="160" r="134" stroke="currentColor" opacity=".16" strokeWidth="3" />
        <circle cx="160" cy="160" r="134" stroke="currentColor" strokeWidth="4"
          pathLength="1" strokeDasharray={`${ratio} 1`} strokeLinecap="round" transform="rotate(-90 160 160)" />
        {Array.from({ length: 33 }, (_, i) => (
          <circle key={i} cx="160" cy="10" r={i % 11 === 0 ? 5 : 3.6}
            fill="currentColor" opacity={i < ratio * 33 - 0.0001 ? 1 : .22}
            transform={`rotate(${i * 360 / 33} 160 160)`} />
        ))}
        <circle cx="160" cy="26" r="6" fill="currentColor" transform={`rotate(${ratio * 360} 160 160)`} />
      </svg>
      <span className="tasbih-number" style={{ fontSize: `${Math.min(29, 110 / String(count).length)}cqi` }}>{count}</span>
      <span className="tasbih-caption">{reached ? 'Цель достигнута' : goal ? `из ${goal}` : 'Без цели'}</span>
    </span>
  );
}

export default function TasbihScreen({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState(loadTasbih);
  const { count, goal, vibration } = state;
  const [unsaved, setUnsaved] = useState(false);
  const start = useRef<TouchStart | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      setUnsaved(false);
    } catch { setUnsaved(true); }
  }, [state]);

  // Второй палец отменяет жест, даже если он коснулся края вне кнопки.
  useEffect(() => {
    const cancel = () => { start.current = null; };
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointerdown', cancel, true);
      window.removeEventListener('blur', cancel);
    };
  }, []);

  function increment() {
    if (count >= Number.MAX_SAFE_INTEGER) return;
    setState(s => ({ ...s, count: s.count + 1 }));
    if (vibration) feedback(count + 1 === goal);
  }

  function inside(e: PointerEvent<HTMLButtonElement>) {
    return insidePad(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), innerWidth, innerHeight);
  }
  function begin(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || !inside(e)) return;
    start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function track(e: PointerEvent<HTMLButtonElement>) {
    const p = start.current;
    if (!p || p.id !== e.pointerId) return;
    if (!inside(e) || !isTap(p, e.clientX, e.clientY, e.timeStamp)) {
      start.current = null;
    } else if (e.type === 'pointerup') {
      start.current = null;
      increment();
    }
  }

  return (
    <main className="tasbih" style={{ paddingTop: screenHeaderOffset(16) }}>
      <ScreenHeader title="Тасбих" onBack={onBack} />
      <div className="tasbih-goals" role="group" aria-label="Цель">
        {goals.map(n => (
          <button key={n} aria-pressed={goal === n} aria-label={n ? `Цель ${n}` : 'Без цели'}
            onClick={() => setState(s => ({ ...s, goal: n }))}>{n || 'Без цели'}</button>
        ))}
      </div>
      <button className="tasbih-pad" aria-label="Добавить одно повторение"
        onPointerDown={begin} onPointerMove={track} onPointerUp={track}
        onPointerCancel={() => { start.current = null; }}
        onLostPointerCapture={() => { start.current = null; }}
        onContextMenu={e => e.preventDefault()}
        onKeyDown={e => { if (e.repeat) e.preventDefault(); }}
        onClick={e => { if (e.detail === 0) increment(); }}>
        <Dial count={count} goal={goal} />
        <span className="tasbih-hint">{goal > 0 && count >= goal ? 'Можно продолжить счёт' : 'Нажимайте в центре экрана'}</span>
      </button>
      <span role="status" className="sr-only">{count}{goal ? ` из ${goal}` : ''}</span>
      {unsaved && <small role="alert">Не удалось сохранить счёт на устройстве</small>}
      <div className="tasbih-tools">
        <button disabled={!count} onClick={() => setState(s => ({ ...s, count: Math.max(0, s.count - 1) }))}
          aria-label="Убавить на один">−1</button>
        {(native || typeof navigator.vibrate === 'function') && (
          <button aria-pressed={vibration} onClick={() => {
            setState(s => ({ ...s, vibration: !s.vibration }));
            if (!vibration) feedback(false);
          }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
              <rect x="8" y="4" width="8" height="16" rx="2" />
              <path d="M4.5 8v8M1 10v4M19.5 8v8M23 10v4" />
              {!vibration && <path d="M3 3l18 18" />}
            </svg>
            Вибрация
          </button>
        )}
        <button disabled={!count} onClick={() => dialog.current?.showModal()}>Сброс</button>
      </div>
      <dialog ref={dialog} aria-labelledby="tasbih-reset">
        <h2 id="tasbih-reset">Обнулить счёт?</h2>
        <p>Сейчас на счётчике {count}.</p>
        <form method="dialog">
          <button>Отмена</button>
          <button onClick={() => setState(s => ({ ...s, count: 0 }))}>Обнулить</button>
        </form>
      </dialog>
    </main>
  );
}
