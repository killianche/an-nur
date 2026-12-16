import { useEffect, useState } from 'react';
import type { AzkarEntry } from '../lib/azkar';

type Day = { date: string; counts: Record<string, number> };
const key = 'azkar.day.v1';
const today = () => new Date().toDateString();
let memory: Day | undefined;

function load(): Day {
  const date = today();
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved?.date === date && saved.counts && typeof saved.counts === 'object') return saved;
  } catch { /* Хранилище недоступно в приватном режиме. */ }
  return memory?.date === date ? memory : { date, counts: {} };
}

export function completed(entry: AzkarEntry, counts: Day['counts']) {
  return (counts[entry.id] ?? 0) >= (entry.recommended_count || 1);
}

export function useAzkarDay() {
  const [day, setDay] = useState(load);
  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const refresh = () => setDay(load());
    const timer = window.setTimeout(refresh, midnight.getTime() - Date.now() + 50);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [day.date]);

  function change(entry: AzkarEntry, reset = false) {
    const current = load();
    const value = reset ? 0 : Math.min(entry.recommended_count || 1, (current.counts[entry.id] ?? 0) + 1);
    memory = { date: current.date, counts: { ...current.counts, [entry.id]: value } };
    try { localStorage.setItem(key, JSON.stringify(memory)); } catch { /* До закрытия приложения. */ }
    setDay(memory);
  }
  return { counts: day.counts, change };
}
