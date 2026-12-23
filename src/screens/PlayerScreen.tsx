import { type Theme, isLightTheme } from '../hooks/useTheme';
import { syncStatusBarToTheme } from '../lib/nativeStatusBar';
import { SkipTime } from '../components/SkipTime';
import { GLASS_BLUR } from '../lib/glass';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { TAB_BAR_BODY, TAB_BAR_BOTTOM } from '../components/TabBar';
import { SettingsSheet, ThemeSettings } from '../components/ReadingSettings';
import { BookOpen, Appearance, SkipBack, SkipForward, ChevronDown, Check, Microphone, Search } from '../components/icons';
import { formatPlaybackTime } from '../lib/surahTimeline';
import { useAudioActions, useAudioState, useAudioTick } from '../hooks/AudioProvider';
import { SURAH_BY_NUMBER, SURAHS } from '../content/surahs';
import { adjacentSurah, reciterHasSurah, reciterById, RECITERS } from '../lib/reciters';
import '../components/reader.css';
import './player.css';

const sheets = { reciters: 'Чтец', surahs: 'Суры' };
const bars = Array.from({ length: 73 }, (_, i) =>
  7 + Math.round((Math.abs(Math.cos(i / 5.8) * Math.cos(i * 1.22)) * .64 + Math.abs(Math.sin(i * .6) * Math.sin(i * .18)) * .36) * 79));

export function PlayerScreen({ onBack, tabs, theme, setTheme }: {
  onBack: () => void; tabs?: ReactNode; theme: Theme; setTheme: (theme: Theme) => void;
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

  return <>
    <SettingsSheet reader fullScreen title="Плеер" onClose={onBack} dock={tabs}
      readerHeader={closePlayer =>
        <div className="night-player" style={{paddingBottom:tabs
          ? `calc(${TAB_BAR_BOTTOM} + ${TAB_BAR_BODY + 6}px)`
          : 'max(8px, env(safe-area-inset-bottom))'}}>
          <div className="np-stage">
            <header>
              {!tabs && <button className="glass-control" style={GLASS_BLUR} aria-label="Свернуть плеер" onClick={closePlayer}><ChevronDown/></button>}
              <h1>Плеер</h1>
              <button className="glass-control" style={GLASS_BLUR} aria-label="Оформление" onClick={() => setThemeOpen(true)}><Appearance size={20}/></button>
            </header>
            {surah && meta && <>
              <div className="np-cover" aria-hidden="true"><CoverArt theme={theme}/></div>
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
                <button disabled={!available || (whole && loading)} data-active={!whole && ayahPlays > 1}
                  onClick={() => whole ? playSurah(surah) : audio.cycleAyahPlays()}>
                  {whole ? <><strong>0:00</strong>С начала</> : <><strong>{ayahPlays}×</strong>Повтор аята</>}
                </button>
                <button aria-pressed={loopSurah} aria-label="Повтор суры" data-active={loopSurah} onClick={audio.toggleSurahLoop}>
                  <strong><svg aria-hidden width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3M21 13v2a4 4 0 0 1-4 4H4m3-3-3 3 3 3"/>
                  </svg></strong>Повтор суры
                </button>
              </section>
            </>}
          </div>
        </div>} />
    {themeOpen && <ThemeSettings theme={theme} setTheme={setTheme} onClose={() => setThemeOpen(false)}/>}

    {sheet && <SettingsSheet reader title={sheets[sheet]} onClose={close}>{closePicker =>
      <div className="np-picker">
        {sheet === 'reciters' && RECITERS.map(r =>
          <button key={r.id} aria-pressed={r.id === reciter} onClick={() => { audio.setReciter(r.id); closePicker(); }}>
            <Microphone size={19}/><span>{r.label}{r.timelineOnly && <small style={{color:'var(--night-muted)'}}>Целиком · {r.availableSurahs?.length} сур</small>}</span>{r.id === reciter && <Check/>}
          </button>)}
        {sheet === 'surahs' && <>
          <label><Search size={18}/><input type="search" aria-label="Поиск суры" placeholder="Название или номер суры"
            value={query} onChange={e => setQuery(e.target.value)}/></label>
          {!results.length && <p>Сура не найдена</p>}
          {results.map(s => <button key={s.number} aria-pressed={s.number === surah}
            onClick={() => { playSurah(s.number); closePicker(); }}>
            <b>{s.number}</b><span>{s.transliteration}</span>{s.number === surah && <Check/>}
            <em dir="rtl" lang="ar">{s.arabic}</em>
          </button>)}
        </>}
      </div>}
    </SettingsSheet>}
  </>;
}

// The illustrated themes use their own --scene. The six reading themes
// have no landscape asset, so their covers are drawn at the screen resolution.
const CoverArt = memo(function CoverArt({ theme }: { theme: Theme }) {
  let motif: ReactNode;
  switch (theme) {
    case 'light':
      motif = <>
        {Array.from({length:9}, (_, i) => <path key={i} transform={`translate(${i*5} ${i*6}) scale(${1-i/16})`}
          d="M10 180V85Q10 39 80 6Q150 39 150 85V180"/>)}
        <path fill="currentColor" stroke="none" d="M94 96a17 17 0 1 1-17-24 15 15 0 0 0 17 24"/>
      </>;
      break;
    case 'mushaf':
      motif = <>
        <circle cx="83" cy="74" r="55" strokeDasharray="1 4"/>
        <circle cx="83" cy="74" r="47" opacity=".5"/>
        <path d="M83 122V68M74 127h18M64 134h38"/>
        {[1,-1].map(side => <g key={side} transform={`translate(83 0) scale(${side} 1)`}>
          {Array.from({length:6}, (_, i) => <path key={i} d={`M0 120 Q19 ${106+i} ${34+6*i} ${95+4*i} v-49 Q15 ${54+i*3} 0 71`}/>)}
        </g>)}
      </>;
      break;
    case 'aurora':
      motif = <>
        <circle cx="98" cy="52" r="24" fill="currentColor" opacity=".6"/>
        {Array.from({length:13}, (_, i) =>
          <path key={i} d={`M0 ${72+i*8} Q45 ${126+i*2} 90 ${89+i*6} T175 ${71+i*8}`}/>)}
      </>;
      break;
    case 'dark':
      motif = <>
        {Array.from({length:11}, (_, i) => <circle key={i} cx="83" cy="78" r={30+i*4} opacity={1-i*.08}/>)}
        <path fill="currentColor" d="M101 91a23 23 0 1 1-26-35 23 23 0 0 0 26 35"/>
      </>;
      break;
    case 'aurora2':
      motif = <>
        {Array.from({length:36}, (_, i) => <path key={i} opacity=".7"
          d={`M0 ${136-i*2} Q56 ${107-i*4} 92 ${92-i*1.25} T178 ${78-i*2.3}`}/>)}
        <path d="M0 155 31 130 48 136 72 110 93 129 124 97 166 137V162H0Z" fill="var(--stage)" />
      </>;
      break;
    case 'cosmos':
      motif = <g transform="rotate(-24 80 80)">
        <circle cx="80" cy="80" r="42" fill="var(--stage)" />
        <path d="M58 44Q108 79 58 116A42 42 0 1 0 58 44" fill="currentColor"/>
        {[0,4,8].map(n => <path key={n} d={`M38 ${67-n} C-26 ${69-n} 0 ${96+n} 80 ${96+n} S186 ${69-n} 122 ${67-n}`}/>)}
        <circle cx="33" cy="34" r="7" fill="currentColor"/>
      </g>;
      break;
    default: return null;
  }
  return <div className="np-art" aria-hidden="true">
    <svg viewBox="0 0 160 160" fill="none" stroke="currentColor">{motif}</svg>
  </div>;
});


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
