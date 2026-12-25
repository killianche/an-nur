import { type Theme, isLightTheme } from '../hooks/useTheme';
import { syncStatusBarToTheme } from '../lib/nativeStatusBar';
import { SkipTime } from '../components/SkipTime';
import { GLASS_BLUR } from '../lib/glass';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TAB_BAR_BODY, TAB_BAR_BOTTOM } from '../components/TabBar';
import { SettingsSheet, ThemeSettings } from '../components/ReadingSettings';
import { BookOpen, Appearance, SkipBack, SkipForward, ChevronDown, Check, Microphone, Search } from '../components/icons';
import { formatPlaybackTime } from '../lib/surahTimeline';
import { useAudioActions, useAudioState, useAudioTick } from '../hooks/AudioProvider';
import { SURAH_BY_NUMBER, SURAHS } from '../content/surahs';
import { adjacentSurah, reciterHasSurah, reciterById, RECITERS } from '../lib/reciters';
import '../components/reader.css';
import './player.css';

const sheets = { reciters: 'Чтец', surahs: 'Суры', repeat: 'Повтор аята' };
const bars = Array.from({ length: 73 }, (_, i) =>
  7 + Math.round((Math.abs(Math.cos(i / 5.8) * Math.cos(i * 1.22)) * .64 + Math.abs(Math.sin(i * .6) * Math.sin(i * .18)) * .36) * 79));

export function PlayerScreen({ onBack, theme, setTheme }: {
  onBack?: () => void; theme: Theme; setTheme: (theme: Theme) => void;
}) {
  const { currentSurah, currentAyah, audioState, playbackRate, reciter, loopSurah, ayahPlays } = useAudioState();
  const audio = useAudioActions();
  const [themeOpen, setThemeOpen] = useState(false);
  useEffect(() => {
    // Some light home screens have a dark full-screen player.
    if (!isLightTheme(theme) || ['light', 'mushaf', 'aurora'].includes(theme)) return;
    void syncStatusBarToTheme('dark');
    return () => { void syncStatusBarToTheme(theme); };
  }, [theme]);
  const [sheet, setSheet] = useState<keyof typeof sheets | null>(null);
  const [query, setQuery] = useState('');
  const picker = useRef<HTMLDivElement>(null);
  const lastSurah = useRef<number | null>(null);
  useEffect(() => {
    if (currentSurah) lastSurah.current = currentSurah;
  }, [currentSurah]);

  const idle = !currentSurah && !lastSurah.current;
  const surah = currentSurah ?? lastSurah.current ?? adjacentSurah(reciter, 0, 1);
  const meta = surah ? SURAH_BY_NUMBER[surah] : undefined;
  const whole = reciterById(reciter).timelineOnly;
  const previous = surah && adjacentSurah(reciter, surah, -1);
  const next = surah && adjacentSurah(reciter, surah, 1);
  const available = !!surah && reciterHasSurah(reciter, surah);
  const voices = sheet === 'repeat'
    ? RECITERS.filter(r => !r.timelineOnly && surah && reciterHasSurah(r.id, surah))
    : RECITERS;
  const total = meta?.ayahs ?? 1;
  const ayah = currentAyah ?? 1;
  const playing = audioState === 'playing';
  const loading = audioState === 'loading';
  const close = () => { setSheet(null); setQuery(''); };
  const playSurah = (n: number) => {
    const m = SURAH_BY_NUMBER[n];
    if (m) audio.playSurah(n, m.ayahs);
  };
  const term = query.toLowerCase().trim();
  const results = sheet === 'surahs' ? SURAHS.filter(s => reciterHasSurah(reciter, s.number) && (
    String(s.number).startsWith(term) ||
    [s.transliteration, s.russian, s.arabic].some(t => t.toLowerCase().includes(term)))) : [];

  // Position once before opening or after clearing search. Playback updates
  // must not move the list while the listener is browsing other surahs.
  useLayoutEffect(() => {
    if (sheet !== 'surahs' || !picker.current) return;
    const panel = picker.current.closest<HTMLElement>('[data-reading-sheet]');
    if (!panel) return;
    const row = picker.current.querySelector('.np-current-surah');
    const search = picker.current.querySelector('label');
    if (term || !row || !search) {
      panel.scrollTop = 0;
      return;
    }
    const header = parseFloat(getComputedStyle(search).top) + search.offsetHeight;
    const rect = row.getBoundingClientRect();
    const center = rect.top - panel.getBoundingClientRect().top + rect.height / 2;
    panel.scrollTop += center - (panel.clientHeight + header) / 2;
  }, [sheet, term]);

  return <>
    <main className="night-player" style={{paddingBottom: `calc(${TAB_BAR_BOTTOM} + ${TAB_BAR_BODY + 6}px)`}}>
      <div className="np-stage">
        <header>
          {onBack && <button className="glass-control" style={GLASS_BLUR} aria-label="Вернуться к чтению" onClick={onBack}><ChevronDown/></button>}
          <h1>Плеер</h1>
          <button className="glass-control" style={GLASS_BLUR} aria-label="Оформление" onClick={() => setThemeOpen(true)}><Appearance size={20}/></button>
        </header>
        {surah && meta && <>
          <div className="np-cover" aria-hidden="true" />
          <section className="np-select" aria-label="Выбор записи">
            <button aria-haspopup="dialog" aria-label={`Выбрать суру. ${meta.transliteration}`} onClick={() => setSheet('surahs')}>
              <BookOpen size={23}/><span key={surah} className="np-title">{meta.transliteration}</span><ChevronDown size={17}/>
            </button>
            <button aria-haspopup="dialog" aria-label={`Выбрать чтеца. ${reciterById(reciter).label}`} onClick={() => setSheet('reciters')}>
              <Microphone size={23}/><span>{reciterById(reciter).label}</span><ChevronDown size={17}/>
            </button>
          </section>
          <SurahProgress whole={whole} status={!available ? 'Нет записи' : loading ? 'Загрузка…' : !currentSurah && !idle ? 'Сура дочитана' : whole ? `Сура ${surah}` : `Аят ${ayah} из ${total}`} />
          <section className="np-controls" aria-label="Воспроизведение">
            {whole ? <button aria-label="Назад на 10 секунд" disabled={!currentSurah || loading} onClick={() => audio.skipSeconds(-10)}><SkipTime size={31}/>10 сек.</button>
              : <button aria-label="Предыдущий аят" disabled={!currentSurah || ayah <= 1} onClick={audio.prev}><AyahIcon back/>Аят</button>}
            <button aria-label="Предыдущая сура" disabled={!previous} onClick={() => previous && playSurah(previous)}><SkipBack size={33}/>Сура</button>
            <button className="np-play" disabled={loading || !available}
              aria-label={loading ? 'Загрузка' : playing ? 'Пауза' : 'Воспроизвести'}
              onClick={() => playing ? audio.pause() : currentSurah ? audio.resume() : playSurah(surah)}>
              <svg width="34" height="34" viewBox="0 0 32 32" fill="currentColor" aria-hidden>
                {playing ? <path d="M7 6Q7 4 9 4H12Q14 4 14 6V26Q14 28 12 28H9Q7 28 7 26ZM19 6Q19 4 21 4H24Q26 4 26 6V26Q26 28 24 28H21Q19 28 19 26Z"/>
                  : <path d="M8 6Q8 3 11 4.5l16 10q2 1.5 0 3l-16 10Q8 29 8 26Z"/>}
              </svg>
            </button>
            <button aria-label="Следующая сура" disabled={!next} onClick={() => next && playSurah(next)}><SkipForward size={33}/>Сура</button>
            {whole ? <button aria-label="Вперёд на 10 секунд" disabled={!currentSurah || loading} onClick={() => audio.skipSeconds(10)}><SkipTime forward size={31}/>10 сек.</button>
              : <button aria-label="Следующий аят" disabled={!available || ayah >= total}
                onClick={() => currentSurah ? audio.next() : audio.playFrom(surah, 2, total, 'surah')}><AyahIcon/>Аят</button>}
          </section>
          <section className="np-tools" aria-label="Параметры воспроизведения">
            <button data-active={playbackRate !== 1} onClick={audio.cyclePlaybackRate}>
              <strong>{String(playbackRate).replace('.', ',')}×</strong>Скорость
            </button>
            <button disabled={!available} data-active={!whole && ayahPlays > 1}
              aria-haspopup={whole ? 'dialog' : undefined}
              onClick={() => whole ? setSheet('repeat') : audio.cycleAyahPlays()}>
              <strong>{whole ? 1 : ayahPlays}×</strong>Повтор аята
            </button>
            <button aria-pressed={loopSurah} aria-label="Повтор суры" data-active={loopSurah} onClick={audio.toggleSurahLoop}>
              <strong><svg aria-hidden width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3M21 13v2a4 4 0 0 1-4 4H4m3-3-3 3 3 3"/>
              </svg></strong>Повтор суры
            </button>
          </section>
        </>}
      </div>
    </main>
    {themeOpen && <ThemeSettings theme={theme} setTheme={setTheme} onClose={() => setThemeOpen(false)}/>}

    {sheet && <SettingsSheet reader title={sheets[sheet]} onClose={close}>{closePicker =>
      <div className="np-picker" ref={picker}>
        {sheet === 'repeat' && <p>
          В этой записи нет отметок аятов. Выберите другого чтеца, чтобы слушать каждый аят по {ayahPlays === 1 ? 2 : ayahPlays} раза с начала суры.
        </p>}
        {(sheet === 'reciters' || sheet === 'repeat') && voices.map(r =>
          <button key={r.id} aria-pressed={r.id === reciter} onClick={() => {
            if (sheet === 'repeat' && ayahPlays === 1) audio.cycleAyahPlays();
            audio.setReciter(r.id);
            closePicker();
          }}>
            <Microphone size={19}/><span>{r.label}{r.timelineOnly && <small style={{color:'var(--night-muted)'}}>Целиком · {r.availableSurahs?.length} сур</small>}</span>{r.id === reciter && <Check/>}
          </button>)}
        {sheet === 'surahs' && <>
          <label><Search size={18}/><input type="search" aria-label="Поиск суры" placeholder="Название или номер суры"
            value={query} onChange={e => setQuery(e.target.value)}/></label>
          {!results.length && <p>Сура не найдена</p>}
          {results.map(s => <button key={s.number} aria-pressed={s.number === surah}
            className={s.number === surah ? 'np-current-surah' : undefined}
            onClick={() => { playSurah(s.number); closePicker(); }}>
            <b>{s.number}</b><span>{s.transliteration}</span>{s.number === surah && <Check/>}
            <em dir="rtl" lang="ar">{s.arabic}</em>
          </button>)}
        </>}
      </div>}
    </SettingsSheet>}
  </>;
}

function AyahIcon({ back }: { back?: boolean }) {
  return <svg width="29" height="33" viewBox="0 0 32 32" fill="currentColor" aria-hidden>
    <path transform={back ? 'translate(32 0) scale(-1 1)' : undefined}
      d="M3 8Q3 6 5 7L15 14V8Q15 6 17 7L27.5 14.5Q29.5 16 27.5 17.5L17 25Q15 26 15 24V18L5 25Q3 26 3 24Z"/>
  </svg>;
}

function SurahProgress({ status, whole }: { status: string; whole?: boolean }) {
  const { seek } = useAudioActions();
  const { timeline, progress } = useAudioTick();
  const percentage = Math.round(progress * 100);
  return <section className="np-time">
    {whole ? <input aria-label="Позиция записи" type="range" min={0} max={timeline.duration}
      step="any" value={timeline.position} disabled={!timeline.duration}
      style={{width:'100%', height:44, margin:0, accentColor:'var(--play-accent, #ffdc94)'}}
      onChange={e => seek(e.currentTarget.valueAsNumber)}/> : <div className="np-wave"  role="progressbar" aria-label="Прослушано" aria-valuenow={percentage}>
      {bars.map((height, index) => <i key={index} style={{height: height + '%', background: index < progress * bars.length ? 'var(--play-accent, #ffdc94)' : 'var(--wave-rest,#ffffff50)'}}/>)}
    </div>}
    <div className="np-times"><span>{formatPlaybackTime(timeline.position)}</span>{status}
      <span>{timeline.duration ? formatPlaybackTime(timeline.duration) : '—'}</span></div>
  </section>;
}
