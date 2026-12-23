import { useRef, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { TabQuran, TabAzkar, TabPrayer, TabDua } from './icons';
import { GLASS_BLUR } from '../lib/glass';

export type TabId = 'quran' | 'azkar' | 'dua' | 'prayer';

const TAB_ICON = 28; // --icon-tab

export const TABS: { id: TabId; label: string; icon: (selected: boolean) => ReactNode }[] = [
  { id: 'quran', label: 'Коран', icon: selected => <TabQuran size={TAB_ICON} isFilled={selected} /> },
  { id: 'azkar', label: 'Азкары', icon: selected => <TabAzkar size={TAB_ICON} isFilled={selected} /> },
  { id: 'dua', label: 'Дуа', icon: selected => <TabDua size={TAB_ICON} isFilled={selected} /> },
  { id: 'prayer', label: 'Намаз', icon: selected => <TabPrayer size={TAB_ICON} isFilled={selected} /> },
];

// Player is a toggle, never a destination in the horizontal swipe sequence.
const items = [
  ...TABS.slice(0, 2),
  { id: 'player' as const, label: 'Плеер', icon: (selected: boolean) =>
    <svg width="32" height="32" viewBox="0 0 32 32" fill="var(--dock-active)" aria-hidden>
      <circle cx="16" cy="16" r="15"/>
      {selected
        ? <path d="m10 14 6 6 6-6" stroke="var(--dock-pill)" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        : <path d="M12 10.9Q12 9 13.7 10L22 15Q23.5 16 22 17L13.7 22Q12 23 12 21.1Z" fill="var(--dock-pill)"/>}
    </svg> },
  ...TABS.slice(2),
];

const android = Capacitor.getPlatform() === 'android';
export const TAB_BAR_BODY = android ? 76 : 64;
export const TAB_BAR_BOTTOM = android
  ? 'env(safe-area-inset-bottom)'
  : 'max(8px, calc(env(safe-area-inset-bottom) - 14px))';
// Экраны добавляют нижнюю безопасную зону к этому отступу самостоятельно.
export const TAB_BAR_HEIGHT = TAB_BAR_BODY + (android ? 0 : 8);

const DOUBLE_TAP_MS = 420;

export type TabNavigation = {
  active: TabId;
  onSelect: (id: TabId) => void;
};

export function TabBar({ active, onSelect, playerOpen, onPlayer }: TabNavigation & {
  playerOpen: boolean;
  onPlayer: () => void;
}) {
  const selectedId = playerOpen ? 'player' : active;
  const lastActiveTapRef = useRef<{ id: TabId; at: number } | null>(null);

  return (
    <nav
      aria-label="Разделы"
      className={android ? 'app-tabs app-tabs-android' : 'app-tabs liquid-glass'}
      style={{
        ...(!android && GLASS_BLUR),
        bottom: android ? 0 : TAB_BAR_BOTTOM,
        paddingBottom: android ? TAB_BAR_BOTTOM : undefined,
      }}
    >
      <div className="tab-track" style={{
        height: TAB_BAR_BODY,
        gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
      }}>
        <span aria-hidden="true" className="tab-indicator" style={{
          width: `${100 / items.length}%`,
          transform: `translateX(${100 * items.findIndex(tab => tab.id === selectedId)}%)`,
        }} />
        {items.map(tab => {
          const selected = tab.id === selectedId;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'player') {
                  lastActiveTapRef.current = null;
                  if (Capacitor.getPlatform() === 'ios') void Haptics.impact({ style: ImpactStyle.Light });
                  onPlayer();
                  return;
                }
                if (selected) {
                  // Двойной тап по активной вкладке возвращает длинный
                  // список наверх. «Коран» — оглавление из 114 сур, «Дуа» —
                  // сборник, который листают вниз (владелец 10.09.2026:
                  // «дважды кликаю на кнопку дуа — пускай прокручивается
                  // вверх»). Экраны прокручивают само окно, поэтому
                  // обработчик в App один на обе.
                  if (tab.id !== 'quran' && tab.id !== 'dua') return;
                  const now = performance.now();
                  const previous = lastActiveTapRef.current;
                  const isDoubleTap = previous?.id === tab.id
                    && now - previous.at <= DOUBLE_TAP_MS;

                  if (!isDoubleTap) {
                    lastActiveTapRef.current = { id: tab.id, at: now };
                    return;
                  }

                  lastActiveTapRef.current = null;
                  // 🔴 impact, а не selectionChanged. В плагине selectionChanged
                  // срабатывает, только если генератор создан через selectionStart —
                  // а его никто не вызывал, и вибрация на iOS молчала с самого начала
                  // (Haptics.swift, ревью 10.09.2026).
                  if (Capacitor.getPlatform() === 'ios') void Haptics.impact({ style: ImpactStyle.Light });
                  onSelect(tab.id);
                  return;
                }

                lastActiveTapRef.current = null;
                if (Capacitor.getPlatform() === 'ios') void Haptics.impact({ style: ImpactStyle.Light });
                onSelect(tab.id);
              }}
              aria-current={selected && tab.id !== 'player' ? 'page' : undefined}
              aria-expanded={tab.id === 'player' ? playerOpen : undefined}
              aria-label={tab.label}
              className="ios-tab-item"
              data-active={selected}
            >
              <span aria-hidden="true" className="ios-tab-icon">{tab.icon(selected)}</span>
              <span className="tab-caption">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
