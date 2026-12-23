import { type Theme, isLightTheme } from '../hooks/useTheme';
import { syncStatusBarToTheme } from '../lib/nativeStatusBar';
import { SkipTime } from '../components/SkipTime';
import { GLASS_BLUR } from '../lib/glass';
import { memo, useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react';
import { TAB_BAR_BODY, TAB_BAR_BOTTOM } from '../components/TabBar';
import { SettingsSheet } from '../components/ReadingSettings';
import { Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, ChevronDown, Check, Microphone, Search } from '../components/icons';
import { formatPlaybackTime } from '../lib/surahTimeline';
import { useAudioActions, useAudioState, useAudioTick } from '../hooks/AudioProvider';
import { SURAH_BY_NUMBER, SURAHS } from '../content/surahs';
import { type ReciterId, adjacentSurah, reciterHasSurah, reciterById, RECITERS } from '../lib/reciters';
import '../components/reader.css';
import './player.css';

const sheets = { reciters: 'Чтец', surahs: 'Суры' };
const bars = Array.from({ length: 69 }, (_, j) =>
  6 + Math.round(Math.abs(Math.cos(j * .24) * Math.sin(j * 7.9) * 35)));

export function PlayerScreen({ onBack, tabs }: { onBack: () => void; tabs?: ReactNode }) {
  const { currentSurah, currentAyah, audioState, playbackRate, reciter, loopSurah, ayahPlays } = useAudioState();
  const audio = useAudioActions();
  const theme = (document.documentElement.dataset.theme || 'light') as Theme;
  useEffect(() => {
    // Some light home screens have a dark full-screen player.
    if (!isLightTheme(theme) || ['light', 'mushaf', 'aurora'].includes(theme)) return;
    void syncStatusBarToTheme('dark');
    return () => { void syncStatusBarToTheme(theme); };
  }, [theme]);
  const [sheet, setSheet] = useState<keyof typeof sheets | null>(null);
  const queue = useRef<HTMLDivElement>(null);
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

  const focusSurah = () => {
    const list = queue.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && active) list.scrollTop = active.offsetTop;
  };
  useLayoutEffect(focusSurah, [surah]);
  return <>
    <SettingsSheet reader fullScreen title="Плеер" onClose={onBack} dock={tabs}
      readerHeader={closePlayer =>
        <div className="night-player" style={{paddingBottom:tabs
          ? `calc(${TAB_BAR_BOTTOM} + ${TAB_BAR_BODY + 6}px)`
          : 'max(8px, env(safe-area-inset-bottom))'}}>
          <div className="np-stage">
            <header>
              <button className="glass-control" style={GLASS_BLUR} aria-label="Свернуть плеер" onClick={closePlayer}><ChevronDown /></button>
              Слушать
              <button className="glass-control" style={GLASS_BLUR} aria-label="Поиск суры" onClick={() => setSheet('surahs')}><Search size={21}/></button>
            </header>
            {surah && meta && <>
              <section className="np-cover" aria-label={meta.russian}>
                <CoverArt theme={theme}/>
                <div key={surah} className="np-name">
                  <div className="np-sky" dir="rtl" lang="ar">{meta.arabic}</div>
                  <h1>{meta.transliteration}</h1>
                </div>
                <button aria-label="Выбрать чтеца" onClick={() => setSheet('reciters')}>
                  <span>{reciterById(reciter).label}</span><ChevronDown size={15}/>
                </button>
              </section>
              {!available ? <button onClick={() => setSheet('surahs')}>Нет записи · Выбрать суру</button> : <>
              <SurahProgress whole={whole} status={loading ? 'Загрузка…' : !currentSurah && !idle ? 'Сура дочитана' : whole ? `Сура ${surah}` : `Аят ${ayah} из ${total}`} />
              <section className="np-controls" aria-label="Воспроизведение">
                <button aria-label={`Скорость ${playbackRate}×`} onClick={audio.cyclePlaybackRate}>{playbackRate}×</button>
                {whole ? <button aria-label="Назад на 10 секунд" disabled={!currentSurah || loading} onClick={() => audio.skipSeconds(-10)}><SkipTime size={35}/></button>
                  : <button aria-label="Предыдущий аят" disabled={!currentSurah || ayah <= 1} onClick={audio.prev}><SkipBack size={28}/></button>}
                <button className="np-play" disabled={loading}
                  aria-label={loading ? 'Загрузка' : playing ? 'Пауза' : 'Воспроизвести'}
                  onClick={() => playing ? audio.pause() : currentSurah ? audio.resume() : playSurah(surah)}>
                  <svg width="32" height="32" viewBox="0 0 32 32" fill="currentColor" aria-hidden>
                    {playing ? <path d="M7 7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Zm12 0a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2Z"/>
                      : <path d="M8 6Q8 3 11 4.5l16 10q2 1.5 0 3l-16 10Q8 29 8 26Z"/>}
                  </svg>
                </button>
                {whole ? <button aria-label="Вперёд на 10 секунд" disabled={!currentSurah || loading} onClick={() => audio.skipSeconds(10)}><SkipTime forward size={35}/></button>
                  : <button aria-label="Следующий аят" disabled={!currentSurah || ayah >= total} onClick={audio.next}><SkipForward size={28}/></button>}
                <button aria-label="Начать суру заново" disabled={loading} onClick={() => playSurah(surah)}>
                  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>
                  </svg>
                </button>
              </section>
              <section className="np-repeat" aria-label="Повтор">
                <button aria-pressed={loopSurah} aria-label="Повторять суру целиком" onClick={audio.toggleSurahLoop}>
                  <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3M21 13v2a4 4 0 0 1-4 4H4m3-3-3 3 3 3"/>
                  </svg>
                  {loopSurah ? 'Сура по кругу' : 'Повтор суры'}
                </button>
                {!whole && <button aria-label={`Чтений каждого аята: ${ayahPlays}. Изменить`}
                  data-active={ayahPlays > 1} onClick={audio.cycleAyahPlays}>
                  Каждый аят <b>{ayahPlays}×</b>
                </button>}
              </section>
              </>}
            </>}
            <div className="np-queue-heading">
              <button onClick={focusSurah} aria-label="К текущей суре">Очередь <small>{surah} / {SURAHS.length}</small></button>
              <button aria-label="Предыдущая сура" disabled={!previous} onClick={() => previous && playSurah(previous)}><ChevronLeft/></button>
              <button aria-label="Следующая сура" disabled={!next} onClick={() => next && playSurah(next)}><ChevronRight/></button>
            </div>
            <div className="np-queue" role="region" aria-label="Все суры" ref={queue}>
              <QueueItems current={surah} reciter={reciter} playing={playing} loading={loading} started={!!currentSurah}/>
            </div>
          </div>
        </div>} />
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


// Keep the 114 rows independent of changes to the current ayah and playback position.
const QueueItems = memo(function QueueItems({ current, reciter, playing, loading, started }: {
  current: number | null; reciter: ReciterId; playing: boolean; loading: boolean; started: boolean;
}) {
  const audio = useAudioActions();
  return <>{SURAHS.map(s => {
    const selected = s.number === current;
    const available = reciterHasSurah(reciter, s.number);
    const pause = selected && playing;
    return <button key={s.number} disabled={!available || (selected && loading)}
      aria-current={selected ? 'true' : undefined}
      aria-label={`${s.number}. ${s.transliteration}. ${!available ? 'Нет записи' : pause ? 'Пауза' : 'Воспроизвести'}`}
      onClick={() => selected && started ? (playing ? audio.pause() : audio.resume()) : audio.playSurah(s.number, s.ayahs)}>
      <b>{String(s.number).padStart(2,'0')}</b>
      <span>{s.transliteration}<small>{available ? s.russian : 'Нет записи'}</small></span>
      <em lang="ar" dir="rtl">{s.arabic}</em>
      {!available ? <span aria-hidden>—</span> : pause ? <Pause size={21}/> : <Play size={21}/>}
    </button>;
  })}</>;
});

function SurahProgress({ status, whole }: { status: string; whole?: boolean }) {
  const { seek } = useAudioActions();
  const { timeline, progress } = useAudioTick();
  const percentage = Math.round(progress * 100);
  return <section className="np-time">
    {whole ? <input aria-label="Позиция записи" type="range" min={0} max={timeline.duration}
      step="any" value={timeline.position} disabled={!timeline.duration}
      style={{width:'100%', height:44, margin:0, accentColor:'var(--play-accent, #ffdc94)'}}
      onChange={e => seek(e.currentTarget.valueAsNumber)}/> : <div className="np-wave"  role="progressbar" aria-label="Прослушано" aria-valuenow={percentage}>
      {bars.map((height, index) => <i key={index} style={{height, background: index < progress * bars.length ? 'var(--play-accent, #ffdc94)' : 'var(--wave-rest,#ffffff50)'}}/>)}
    </div>}
    <div className="np-times"><span>{formatPlaybackTime(timeline.position)}</span>{status}
      <span>{timeline.duration ? formatPlaybackTime(timeline.duration) : '—'}</span></div>
  </section>;
}
