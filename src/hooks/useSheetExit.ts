import { useEffect, useRef, useState } from 'react';

// Keep the existing panel mounted until its reverse animation finishes.
export function useSheetExit(dismiss: () => void) {
  const [closing, setClosing] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function onClose() {
    if (timer.current !== undefined) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return dismiss();
    setClosing(true);
    timer.current = window.setTimeout(dismiss, 180);
  }
  return { closing, onClose };
}
