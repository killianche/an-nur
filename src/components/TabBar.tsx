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
    <svg width={TAB_ICON} height={TAB_ICON} viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="12" fill="currentColor" opacity={selected ? 1 : 0}/>
      <path d="M4 12v4m5-8v12m5-16v20m5-16v12m5-8v4"
        transform={selected ? 'translate(4 4) scale(.714)' : undefined}
        stroke={selected ? 'var(--tab-soft)' : 'currentColor'} strokeWidth="2.4" strokeLinecap="round"/>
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
