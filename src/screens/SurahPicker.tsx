import { GLASS_BLUR } from '../lib/glass';
import { useState, useMemo, useRef, useDeferredValue } from 'react';
import { FastScrubber } from '../components/FastScrubber';
import { FAST_SCROLL } from '../lib/fastScroll';
import { SURAHS, SURAH_BY_NUMBER, type SurahMeta } from '../content/surahs';
import { Arch, ReadingCover, ReadingHome } from '../components/ReadingHome';
import { readRecents } from '../lib/recents';
import { search, snippet, type AyahHit } from '../lib/search';
import { useQuranSources } from '../content/quran-sources-lazy';
import { Appearance, Search, Close, Bookmark as BookmarkIcon, Person, Play, Pause } from '../components/icons';
import { ThemeSettings } from '../components/ReadingSettings';
import { reciterHasSurah } from '../lib/reciters';
import { useAudioActions, useAudioState } from '../hooks/AudioProvider';
import { TAB_BAR_HEIGHT } from '../components/TabBar';
import type { Theme } from '../hooks/useTheme';
import { HitArea } from '../components/HitArea';

const CAP_LABEL: React.CSSProperties = {
  fontSize: 'var(--font-caption2)',
  lineHeight: 'var(--leading-caption2)',
  fontWeight: 'var(--weight-semibold)',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
};

type Props = {
  onSelectSurah: (number: number, ayah?: number) => void;
  onBookmarks?: () => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** Аккаунт переехал из нижнего меню сюда, в шапку. */
  onAccount?: () => void;
};

/** Склонение слова «аят». */
function ayahWord(n: number): string {
  const two = n % 100, one = n % 10;
  if (two >= 11 && two <= 14) return 'аятов';
  if (one === 1) return 'аят';
  if (one >= 2 && one <= 4) return 'аята';
  return 'аятов';
}

export function SurahPicker({ onSelectSurah, onBookmarks, onAccount, theme, setTheme }: Props) {
  const [query, setQuery] = useState('');
  const [themeOpen, setThemeOpen] = useState(false);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Поиск по 6236 переводам — работа заметная.  useDeferredValue
  // отдаёт вводу приоритет: буквы появляются сразу, список
  // догоняет следующим кадром.
  const deferredQuery = useDeferredValue(query);
  const searching = query.trim().length > 0;
  // Словарь переводов лежит отдельным чанком, чтобы не задерживать старт.
  // Начинаем тянуть его при первом же вводе; обычно он уже прогрет в простое
  // (см. warmQuranSources в App.tsx), и ждать не приходится.
  const sourcesReady = useQuranSources(searching) != null;
  const results = useMemo(
    () => search(deferredQuery),
    // sourcesReady в зависимостях намеренно: как только словарь доехал,
    // выдачу нужно пересчитать — сам запрос при этом не менялся.
    [deferredQuery, sourcesReady],
  );

  const lastRead = useMemo(() => readRecents().find(r =>
    Number.isInteger(r.ayah) && r.ayah > 0 && r.ayah <= SURAH_BY_NUMBER[r.surah]?.ayahs
  ), []);
  const resume = lastRead ? SURAH_BY_NUMBER[lastRead.surah] : SURAHS[0];
  const [alphabetic, setAlphabetic] = useState(() => {
    try { return localStorage.getItem('surahSort') === 'alpha'; } catch { return false; }
  });
  const sorted = useMemo(() => alphabetic
    ? [...SURAHS].sort((a, b) => a.transliteration.localeCompare(b.transliteration, 'ru'))
    : SURAHS, [alphabetic]);

  return (
    <ReadingHome>
      {themeOpen && (
        <ThemeSettings
          theme={theme}
          setTheme={setTheme}
          onClose={() => setThemeOpen(false)}
          anchorEl={themeBtnRef.current}
        />
      )}

      <header className="home-header">
        <h1>Коран</h1>
        {onBookmarks && (
          <IconAction label="Закладки" onClick={onBookmarks}>
            <BookmarkIcon size={19} />
          </IconAction>
        )}
        <IconAction
          label="Оформление"
          onClick={() => setThemeOpen(v => !v)}
          active={themeOpen}
          btnRef={themeBtnRef}
        >
          <Appearance size={19} />
        </IconAction>
        {/* Аккаунт переехал сюда из нижнего меню: там он занимал пятую часть
            самой дорогой полосы экрана, а открывают его редко. */}
        {onAccount && (
          <IconAction label="Аккаунт" onClick={onAccount}>
            <Person size={19} />
          </IconAction>
        )}
      </header>
      {!searching && (
        <ReadingCover
          label={lastRead ? 'Вы остановились' : 'Начало чтения'}
          title={resume.transliteration}
          subtitle={lastRead ? `Аят ${lastRead.ayah} из ${resume.ayahs}` : `${resume.ayahs} ${ayahWord(resume.ayahs)}`}
          action={lastRead ? 'Продолжить' : 'Начать чтение'}
          onClick={() => onSelectSurah(resume.number, lastRead?.ayah)}
        >
          <Arch image="morning" />
        </ReadingCover>
      )}
      <div className="home-search">
        <Search size={19} />
        <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Сура, номер или слово из перевода" aria-label="Поиск" enterKeyHint="search" />
        {query && (
          <button className="home-clear" aria-label="Очистить" onClick={() => { setQuery(''); inputRef.current?.focus(); }}>
            <Close size={17} /><HitArea />
          </button>
        )}
      </div>
      {searching
        ? <SearchResults results={results} onOpen={onSelectSurah} />
        : <>
            <div className="home-sort" role="group" aria-label="Сортировка сур">
              {['По порядку', 'По алфавиту'].map((text, i) => (
                <button key={text} aria-pressed={alphabetic === (i === 1)} onClick={() => {
                  setAlphabetic(i === 1);
                  try { localStorage.setItem('surahSort', i ? 'alpha' : 'number'); } catch { /* Только на этом экране */ }
                }}>{text}</button>
              ))}
              <span>{SURAHS.length} сур</span>
            </div>
            <SurahList surahs={sorted} onSelect={onSelectSurah} />
            {!alphabetic && (
              <FastScrubber enabled={FAST_SCROLL.surahList} count={SURAHS.length}
                topInset={72} bottomInset={TAB_BAR_HEIGHT + 24}
                startAt={сураПодПальцем} onScrub={кСуре} canStart={(t, y) =>
                  !!t?.closest('[data-surah]') || (!!t?.matches('.reading-home') &&
                    !!document.elementFromPoint(window.innerWidth / 2, y)?.closest('[data-surah]'))}
                label={n => ({ big: String(n), small: SURAH_BY_NUMBER[n]?.transliteration })} />
            )}
          </>
      }
    </ReadingHome>
  );
}

function IconAction({ label, onClick, children, active, btnRef }: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
  btnRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={btnRef}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="home-tool" style={GLASS_BLUR}
      data-active={active}
    >
      {children}
    </button>
  );
}

function сураПодПальцем(y: number): number {
  const el = document.elementFromPoint(window.innerWidth / 2, y)
    ?.closest<HTMLElement>('[data-surah]');
  const n = Number(el?.dataset.surah);
  if (Number.isFinite(n) && n > 0) return n;
  // Если палец между строками, берём ближайшую строку.
  let лучшая = 1, дистанция = Infinity;
  for (const row of Array.from(document.querySelectorAll<HTMLElement>('[data-surah]'))) {
    const r = row.getBoundingClientRect();
    const d = Math.abs((r.top + r.bottom) / 2 - y);
    if (d < дистанция) { дистанция = d; лучшая = Number(row.dataset.surah) || 1; }
  }
  return лучшая;
}

/** Прыжок к строке суры: по центру экрана, без плавности — палец ведёт сам. */
function кСуре(n: number) {
  document.querySelector<HTMLElement>(`[data-surah="${n}"]`)
    ?.scrollIntoView({ block: 'center', behavior: 'auto' });
}

function SurahList({ surahs, onSelect }: {
  surahs: SurahMeta[];
  onSelect: (n: number) => void;
}) {
  const { currentSurah, audioState, reciter } = useAudioState();
  const audio = useAudioActions();
  return surahs.map(meta => {
    const available = reciterHasSurah(reciter, meta.number);
    const sounding = audioState === 'playing' && currentSurah === meta.number;
    return (
      <div className="home-row" key={meta.number} data-surah={meta.number}>
        <button className="home-read" onClick={() => onSelect(meta.number)}>
          <span className={meta.number >= 100 ? 'home-number home-number-long' : 'home-number'}>
            {String(meta.number).padStart(2, '0')}
          </span>
          <span className="home-name">
            {meta.transliteration}
            <small>{meta.russian} · {meta.ayahs} {ayahWord(meta.ayahs)}</small>
          </span>
          <span className="home-arabic" lang="ar" dir="rtl">{meta.arabic}</span>
        </button>
        <button className="home-audio" disabled={!available} style={{opacity:available ? 1 : .3}} aria-pressed={sounding}
          onClick={() => sounding ? audio.pause() : audio.playSurah(meta.number, meta.ayahs)}
          aria-label={!available ? "Нет записи у выбранного чтеца" : sounding ? `Пауза: ${meta.transliteration}` : `Слушать суру ${meta.transliteration} целиком`}>
          {sounding ? <Pause size={17} /> : <Play size={17} />}
        </button>
      </div>
    );
  });
}

function SectionHeading({ text }: { text: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 'var(--space-cozy)',
      padding: 'var(--space-section) var(--space-hair) var(--space-snug)',
    }}>
      <span style={{
        ...CAP_LABEL,
        color: 'var(--text-tertiary)',
        flexShrink: 0,
      }}>
        {text}
      </span>
      <span aria-hidden style={{ flex: 1, height: '1px', background: 'var(--hairline)' }} />
    </div>
  );
}

function SearchResults({ results, onOpen }: {
  results: ReturnType<typeof search>;
  onOpen: (surah: number, ayah?: number) => void;
}) {
  const { surahs, ayahs, truncated, tooShortForText, notReady } = results;
  const nothing = surahs.length === 0 && ayahs.length === 0;

  if (nothing) {
    return (
      <p style={{
        textAlign: 'center',
        padding: 'calc(var(--space-section) * 2) var(--space-margin)',
        fontSize: 'var(--font-subhead)',
        lineHeight: 'var(--leading-subhead)',
        color: 'var(--text-tertiary)',
      }}>
        {notReady
          ? 'Готовим перевод…'
          : tooShortForText
            ? 'Введите хотя бы три буквы, чтобы искать по переводу'
            : 'Ничего не найдено'}
      </p>
    );
  }

  return (
    <div>
      {surahs.length > 0 && (
        <>
          <SectionHeading text={`Суры · ${surahs.length}`} />
          <SurahList surahs={surahs} onSelect={onOpen} />
        </>
      )}

      {ayahs.length > 0 && (
        <>
          <SectionHeading
            text={`В переводе · ${ayahs.length}${truncated ? '+' : ''}`}
          />
          {ayahs.map(h => (
            <AyahHitRow
              key={`${h.surah}:${h.ayah}`}
              hit={h}
              onClick={() => onOpen(h.surah, h.ayah)}
            />
          ))}
          {truncated && (
            <p style={{
              padding: 'var(--space-cozy) var(--space-hair) 0',
              fontSize: 'var(--font-caption1)',
              lineHeight: 'var(--leading-caption1)',
              color: 'var(--text-tertiary)',
            }}>
              Показаны первые {ayahs.length}. Уточните запрос, чтобы
              совпадений стало меньше.
            </p>
          )}
        </>
      )}

      {tooShortForText && surahs.length > 0 && (
        <p style={{
          padding: 'var(--space-margin) var(--space-hair) 0',
          fontSize: 'var(--font-caption1)',
          lineHeight: 'var(--leading-caption1)',
          color: 'var(--text-tertiary)',
        }}>
          Для поиска по переводу введите хотя бы три буквы.
        </p>
      )}
    </div>
  );
}

function AyahHitRow({ hit, onClick }: { hit: AyahHit; onClick: () => void }) {
  const [pressed, setPressed] = useState(false);
  const s = snippet(hit);
  return (
    <button
      onClick={onClick}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      style={{
        display: 'block', width: '100%', textAlign: 'left',
        padding: 'var(--space-cozy) var(--space-hair)',
        border: 'none',
        borderBottom: '1px solid var(--hairline-soft, var(--hairline))',
        background: pressed
          ? 'rgb(var(--ink-rgb) / 0.05)'
          : 'transparent',
        cursor: 'pointer', fontFamily: 'inherit', color: 'inherit',
        transition: 'background var(--dur-fast) var(--ease-standard)',
      }}
    >
      <span style={{
        display: 'inline-block', marginBottom: 'var(--space-snug)',
        padding: 'var(--space-tight) var(--space-snug)',
        borderRadius: 'var(--radius-pill)',
        border: '1px solid var(--hairline)',
        fontSize: 'var(--font-caption2)',
        fontWeight: 'var(--weight-regular)',
        lineHeight: 1,
        color: 'var(--text-tertiary)',
        fontVariantNumeric: 'tabular-nums',
      }}>
        {hit.surahTitle} · {hit.surah}:{hit.ayah}
      </span>
      <span style={{
        display: 'block',
        fontSize: 'var(--font-subhead)',
        lineHeight: 'var(--leading-subhead)',
        color: 'var(--text-secondary)',
        letterSpacing: 'var(--tracking-tight)',
      }}>
        {s.before}
        {/* Подсветка совпадения — фоном, а не цветом текста: цвет уже
            занят под караоке-подсветку в чтении, и два разных смысла
            одного приёма путали бы.

            Скругление 3px намеренно вне шкалы радиусов: она начинается
            с --radius-chip (8px), а это не плашка, а подложка под два-три
            слова внутри строки — на восьми пикселях она превращается в
            капсулу и рвёт строку на куски. */}
        <mark style={{
          background: 'rgb(var(--ink-rgb) / 0.14)',
          color: 'var(--text-primary)',
          borderRadius: '3px',
          padding: '0 var(--space-hair)',
          fontWeight: 'var(--weight-semibold)',
        }}>
          {s.match}
        </mark>
        {s.after}
      </span>
    </button>
  );
}
