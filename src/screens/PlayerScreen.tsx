import { SkipTime } from '../components/SkipTime';
import { GLASS_BLUR } from '../lib/glass';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TAB_BAR_BODY, TAB_BAR_BOTTOM } from '../components/TabBar';
import { SettingsSheet } from '../components/ReadingSettings';
import { Play, Pause, SkipBack, SkipForward, ChevronLeft, ChevronRight, ChevronDown, Check, Microphone, Search } from '../components/icons';
import { formatPlaybackTime } from '../lib/surahTimeline';
import { useAudioActions, useAudioState, useAudioTick } from '../hooks/AudioProvider';
import { SURAH_BY_NUMBER, SURAHS } from '../content/surahs';
import { adjacentSurah, reciterHasSurah, reciterById, RECITERS } from '../lib/reciters';
import '../components/reader.css';
import './player.css';

const sheets = { reciters: 'Чтец', surahs: 'Суры' };
const bars = Array.from({ length: 69 }, (_, j) =>
  6 + Math.round(Math.abs(Math.cos(j * .24) * Math.sin(j * 7.9) * 35)));

export function PlayerScreen({ onBack, tabs }: { onBack: () => void; tabs?: ReactNode }) {
  const { currentSurah, currentAyah, audioState, playbackRate, reciter, loopSurah, ayahPlays } = useAudioState();
  const audio = useAudioActions();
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
    <SettingsSheet reader title="Слушать" onClose={onBack}
      dock={tabs ? { content:tabs, offset:`calc(${TAB_BAR_BOTTOM} + ${TAB_BAR_BODY + 10}px)` } : undefined}
      readerHeader={closePlayer =>
      <div className="night-player">
    <div className="np-stage">
      <header>
        <button className="glass-control" style={GLASS_BLUR} aria-label="Свернуть плеер" onClick={closePlayer}><ChevronDown /></button>
        Слушать
        <button className="glass-control" style={GLASS_BLUR} aria-label="Начать суру заново" disabled={!available} onClick={() => surah && playSurah(surah)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>
          </svg>
        </button>
      </header>
      <div className="np-sky" dir="rtl" lang="ar">{meta?.arabic}</div>
      {surah && meta && <>
        <section className="np-titles" aria-label="Суры">
          <button aria-label="Предыдущая сура" disabled={!previous} onClick={() => previous && playSurah(previous)}><ChevronLeft /></button>
          <div><h1>{meta.transliteration}</h1><span>{meta.russian}</span></div>
          <button aria-label="Следующая сура" disabled={!next} onClick={() => next && playSurah(next)}><ChevronRight /></button>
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
            {playing ? <Pause size={31}/> : <Play size={31}/>}
          </button>
          {whole ? <button aria-label="Вперёд на 10 секунд" disabled={!currentSurah || loading} onClick={() => audio.skipSeconds(10)}><SkipTime forward size={35}/></button>
            : <button aria-label="Следующий аят" disabled={!currentSurah || ayah >= total} onClick={audio.next}><SkipForward size={28}/></button>}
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
      <footer>
        <button aria-label="Выбрать чтеца" onClick={() => setSheet('reciters')}><Microphone size={18}/>
          <span>{RECITERS.find(r => r.id === reciter)?.label}</span><ChevronDown size={15}/></button>
        <button onClick={() => setSheet('surahs')}>Суры <ChevronDown size={16}/></button>
      </footer>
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
