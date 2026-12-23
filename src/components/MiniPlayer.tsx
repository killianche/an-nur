import type { Theme } from '../hooks/useTheme';
import { SkipTime } from './SkipTime';
import { PlayerScreen } from '../screens/PlayerScreen';
import { ErrorBoundary } from './ErrorBoundary';
/** Shared playback controls for the home tabs and verse reader. */
import { useLayoutEffect, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, Close, ICON_SIZE } from './icons';
import { useAudioActions, useAudioState } from '../hooks/AudioProvider';
import { SURAH_BY_NUMBER } from '../content/surahs';
import { reciterById } from '../lib/reciters';
import { GLASS_BLUR } from '../lib/glass';
import { TabBar, TAB_BAR_BODY, TAB_BAR_BOTTOM, type TabId, type TabNavigation } from './TabBar';

/** Высота полоски и её зазор до панели вкладок. */
const HEIGHT = 58;
const GAP = 6;

type PanelProps = {
  reader?: boolean;
  // A long press in the mushaf selects a verse before any audio starts.
  selection?: { surah: number; ayah: number; play: () => void; unavailable: boolean };
  onClear?: () => void;
};

export function PlaybackPanel({ navigation, theme, setTheme, ...props }: PanelProps & {
  navigation?: TabNavigation; theme: Theme; setTheme: (theme: Theme) => void;
}) {
  const [open, setOpen] = useState(false);
  const pendingTab = useRef<TabId | null>(null);
  const popping = useRef(false);
  const dismiss = () => {
    setOpen(false);
    popping.current = false;
    const next = pendingTab.current;
    pendingTab.current = null;
    if (next && navigation && next !== navigation.active) navigation.onSelect(next);
  };
  // Pop only this sheet's entry, then navigate after its exit animation.
  // A second rapid tap must never pop the screen underneath the player.
  const close = (next?: TabId) => {
    if (popping.current || history.state?.readingSheetDepth !== 1) return;
    popping.current = true;
    pendingTab.current = next ?? null;
    history.back();
  };
  const tabs = navigation && <TabBar active={navigation.active} playerOpen={open}
    onPlayer={() => open ? close() : setOpen(true)}
    onSelect={open ? close : navigation.onSelect}/>;
  return <>
    <MiniPlayer {...props} covered={open && !!tabs} onOpen={() => setOpen(true)} />
    {!open && tabs}
    {open && <ErrorBoundary name="PlayerScreen" onReset={dismiss}>
      <PlayerScreen theme={theme} setTheme={setTheme} onBack={dismiss} tabs={tabs}/>
    </ErrorBoundary>}
  </>;
}

function MiniPlayer({ onOpen, reader, selection, onClear, covered }: PanelProps & { covered: boolean; onOpen: () => void }) {
  const state = useAudioState();
  const { reciter, playbackRate } = state;
  const currentSurah = selection?.surah ?? state.currentSurah;
  const currentAyah = selection?.ayah ?? state.currentAyah;
  const audioState = selection ? 'idle' : state.audioState;
  const audio = useAudioActions();

  // Полоска перекрывает низ экрана, а её высота известна только ей. Чтобы
  // последняя строка списка не пряталась под ней, она объявляет занятое
  // место переменной, а экраны вкладок добавляют его к своему отступу.
  // Иначе во время чтения сура 114 наполовину уходила под панель.
  const visible = Boolean(selection) || (Boolean(currentSurah) && audioState !== 'idle');
  const appear = useRef(!visible);
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (visible) root.style.setProperty('--mini-player-space', `${HEIGHT + GAP}px`);
    else root.style.removeProperty('--mini-player-space');
    return () => { root.style.removeProperty('--mini-player-space'); };
  }, [visible]);

  if (!visible || !currentSurah) return null;
  const meta = SURAH_BY_NUMBER[currentSurah];
  const whole = reciterById(reciter).timelineOnly;
  const playing = audioState === 'playing';
  const loading = audioState === 'loading';

  return (
    <div
      role="region"
      aria-label={selection ? 'Выбрано для чтения' : 'Звучит сейчас'}
      className="mini-player liquid-glass"
      data-appear={appear.current || undefined}
      style={{
        ...GLASS_BLUR,
        position: 'fixed',
        left: '12px',
        right: '12px',
        // Ровно над капсулой вкладок, с тем же зазором: две плавающие
        // панели должны читаться одной стопкой, а не случайной парой.
        // Считаем от той же координаты, что и сама капсула: иначе панель
        // опустилась бы, а полоска плеера осталась висеть на прежнем месте.
        bottom: reader ? 'max(12px,env(safe-area-inset-bottom))' : `calc(${TAB_BAR_BOTTOM} + ${TAB_BAR_BODY + GAP}px)`,
        zIndex: 39,
        visibility: covered ? 'hidden' : undefined,
        maxWidth: '560px',
        margin: '0 auto',
        height: `${HEIGHT}px`,
        borderRadius: '20px',
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
        padding: '0 8px 0 10px',
        boxSizing: 'border-box',
      }}
    >
      <button
        onClick={selection?.play ?? onOpen}
        aria-label={selection ? (selection.unavailable ? 'Сменить чтеца' : 'Слушать') : `Открыть плеер: ${meta?.transliteration ?? currentSurah}`}
        style={{
          flex: 1, minWidth: 0,
          display: 'flex', alignItems: 'center', gap: '10px',
          background: 'transparent', border: 'none', padding: 0,
          cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        {/* Якорь «звучит сейчас». Он же — понятная мишень для тапа по
            названию: попасть в квадрат легче, чем в строку текста. */}
        <span
          aria-hidden
          style={{
            flexShrink: 0,
            width: '34px', height: '34px',
            borderRadius: '11px',
            background: 'rgb(var(--ink-rgb) / 0.05)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-secondary)',
          }}
        >
          <span
            className="mini-eq"
            data-state={loading ? 'loading' : playing ? 'playing' : 'paused'}
          >
            <i /><i /><i />
          </span>
        </span>

        <span style={{
          flex: 1, minWidth: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '1px',
        }}>
          <span style={{
            maxWidth: '100%',
            fontSize: 'var(--font-caption1)',
            lineHeight: 'var(--leading-caption1)',
            fontWeight: 'var(--weight-semibold)',
            color: 'var(--text-primary)',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {meta?.transliteration ?? `Сура ${currentSurah}`}
          </span>
          {/* Аят впереди чтеца: он меняется всё время чтения, а чтец —
              раз в месяц. При нехватке ширины обрезается именно имя. */}
          <span style={{
            maxWidth: '100%',
            fontSize: 'var(--font-caption2)',
            lineHeight: 'var(--leading-caption2)',
            color: 'var(--text-tertiary)',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {selection?.unavailable ? 'Сменить чтеца' : <>
              {!whole && currentAyah ? `Аят ${currentAyah} · ` : ''}{reciterById(reciter).label}
            </>}
          </span>
        </span>
      </button>

      <button
        disabled={!!selection || loading}
        onClick={whole ? () => audio.skipSeconds(-10) : audio.prev}
        aria-label={whole ? 'Назад на 10 секунд' : 'Предыдущий аят'}
        className="icon-btn"
        style={{ flexShrink: 0, width: '38px', height: '44px', color: 'var(--text-secondary)' }}
      >
        {whole ? <SkipTime/> : <SkipBack size={ICON_SIZE.sm} />}
      </button>

      <button
        disabled={loading}
        onClick={() => {
          // Во время загрузки кнопка не работает: повторный тап запускал бы
          // воспроизведение заново поверх ещё не начавшегося.
          if (loading) return;
          if (selection) return selection.play();
          if (playing) audio.pause();
          // Продолжаем с места паузы: `resume` отпускает тот же элемент, а
          // не начинает аят заново.
          else audio.resume();
        }}
        aria-label={selection ? (selection.unavailable ? 'Сменить чтеца' : 'Воспроизвести') : loading ? 'Загрузка' : playing ? 'Пауза' : 'Продолжить'}
        className="icon-btn"
        style={{
          flexShrink: 0,
          width: '44px', height: '44px',
          borderRadius: '50%',
          // Единственная заполненная кнопка на полоске: пауза важнее всего
          // остального, и глаз должен находить её без поиска.
          background: 'rgb(var(--ink-rgb) / 0.07)',
          color: 'var(--text-primary)',
          opacity: loading ? 0.45 : 1,
        }}
      >
        {playing ? <Pause size={ICON_SIZE.md} /> : <Play size={ICON_SIZE.md} />}
      </button>

      <button
        disabled={!!selection || loading}
        onClick={whole ? () => audio.skipSeconds(10) : audio.next}
        aria-label={whole ? 'Вперёд на 10 секунд' : 'Следующий аят'}
        className="icon-btn"
        style={{ flexShrink: 0, width: '38px', height: '44px', color: 'var(--text-secondary)' }}
      >
        {whole ? <SkipTime forward/> : <SkipForward size={ICON_SIZE.sm} />}
      </button>

      <button
        onClick={() => audio.cyclePlaybackRate()}
        aria-label={`Скорость ${playbackRate}×, изменить`}
        style={{
          flexShrink: 0,
          minWidth: '38px', height: '44px',
          borderRadius: 'var(--radius-pill)',
          // Без рамки: скорость — самая редкая из кнопок, и обведённая
          // капсула делала её самым тяжёлым пятном на полоске.
          border: 'none',
          background: 'transparent',
          color: 'var(--text-tertiary)',
          fontFamily: 'inherit',
          fontSize: 'var(--font-caption2)',
          fontVariantNumeric: 'tabular-nums',
          cursor: 'pointer',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        {playbackRate}×
      </button>

      {/* Волосок-разделитель: остановка — не часть перемотки, и промах по
          ней стоит дороже прочих (звук выключается совсем). */}
      <span
        aria-hidden
        style={{
          flexShrink: 0,
          width: '1px', height: '20px',
          margin: '0 4px',
          background: 'var(--hairline)',
        }}
      />

      <button
        onClick={() => { if (!selection) audio.stopAll(); onClear?.(); }}
        aria-label={selection ? 'Закрыть' : 'Остановить чтение'}
        title={selection ? 'Закрыть' : 'Остановить чтение'}
        className="icon-btn"
        // Мишень 40×44 и цвет secondary: промах по этой кнопке стоит дороже
        // прочих (звук выключается совсем), а третичный цвет не дотягивал до
        // контраста 3:1, который Apple просит для нетекстовых элементов.
        style={{ flexShrink: 0, width: '40px', height: '44px', color: 'var(--text-secondary)' }}
      >
        <Close size={ICON_SIZE.sm} />
      </button>
    </div>
  );
}
