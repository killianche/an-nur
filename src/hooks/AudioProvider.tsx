/**
 * AudioProvider — одно звучание на всё приложение.
 *
 * ── Зачем ─────────────────────────────────────────────────────────────
 *
 * Раньше `useAyahAudio` вызывали ЛЕНТА и МУСХАФ по отдельности, каждый со
 * своим состоянием и своим чтецом. Пока звук был принадлежностью экрана
 * чтения, это работало. Но плеер обязан пережить уход с экрана: включил
 * суру, свернул, пошёл в намаз или азкары — чтение продолжается. С аудио
 * внутри экрана это невозможно: экран размонтируется, звук обрывается, а с
 * главного экрана суру и вовсе нельзя было включить — там просто не было
 * никакого аудиосостояния.
 *
 * Побочно чинится расхождение: чтец жил двумя независимыми `useState` в
 * ленте и в мусхафе. Оба читали один ключ хранилища, но смена в одном месте
 * не доходила до другого до перемонтирования.
 *
 * ── 🔴 Три контекста, а не один ───────────────────────────────────────
 *
 * Это не любовь к слоям, а цена ошибки. Сначала контекстов было два:
 * действия и «состояние». В состояние попали и прогресс, и позиция слова —
 * а они меняются несколько раз в секунду. Из-за этого список из 114 сур на
 * главном экране перерисовывался на каждом тике воспроизведения, хотя
 * комментарий здесь утверждал обратное. Список не виртуализован, в каждой
 * строке арабское имя суры — цена заметная.
 *
 * Поэтому частое отделено от редкого:
 *   • `AudioActionsContext` — объект действий, созданный один раз и больше
 *     никогда не меняющийся. Действия ходят через ref к свежему хуку, так
 *     что замыкание не устаревает, а ссылка остаётся прежней.
 *   • `AudioSessionContext` — что звучит: сура, аят, состояние, скорость,
 *     чтец. Меняется на границе аята, то есть раз в десятки секунд.
 *   • `AudioTickContext` — прогресс и позиция слова. Меняется постоянно, и
 *     подписываются на него только двое: полоса плеера и караоке-подсветка.
 *
 * Компоненту, которому нужны кнопка «включить» и название суры, тик не
 * приходит вовсе.
 */

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { useAyahAudio, type AudioFailure, type PlaybackMode, type PlaybackRate } from './useAyahAudio';
import { DEFAULT_RECITER, RECITERS, reciterById, reciterHasSurah, type ReciterId } from '../lib/reciters';
import { SURAH_BY_NUMBER } from '../content/surahs';
import { bindMediaSessionHandlers } from '../lib/mediaSession';
import { readPref } from '../lib/typography';

const RECITER_IDS = RECITERS.map(r => r.id);

/** Что звучит. Меняется на границе аята — редко. */
export type AudioSession = {
  activeKey: string | null;
  audioState: 'idle' | 'loading' | 'playing' | 'paused';
  playbackRate: PlaybackRate;
  loopSurah: boolean;
  ayahPlays: 1 | 2 | 3;
  currentSurah: number | null;
  currentAyah: number | null;
  reciter: ReciterId;
  /** Последний отказ воспроизведения, о котором надо сказать человеку. */
  failure: AudioFailure | null;
};

/** Время суры и позиция слова в текущем аяте. Меняется несколько раз в секунду. */
export type AudioTick = {
  timeline: import('../lib/surahTimeline').SurahTime;
  progress: number;
  currentWordPos: number | null;
};

/** Неизменная часть: ссылка на этот объект живёт всё время работы. */
export type AudioActions = {
  handlePlay: (surah: number, ayah: number, lastAyah?: number) => void;
  playFrom: (surah: number, fromAyah: number, lastAyah: number, mode?: PlaybackMode) => void;
  /** Включить суру целиком с начала — непрерывной записью, без швов. */
  playSurah: (surah: number, ayahCount: number) => void;
  next: () => void;
  prev: () => void;
  pause: () => void;
  /** Продолжить с места паузы. */
  resume: () => void;
  restorePlayer: () => void;
  seek: (seconds: number) => void;
  skipSeconds: (delta: number) => void;
  stopAll: () => void;
  cyclePlaybackRate: () => void;
  toggleSurahLoop: () => void;
  cycleAyahPlays: () => void;
  dismissFailure: () => void;
  currentMode: () => PlaybackMode;
  getRemainingSeconds: () => number;
  setReciter: (id: ReciterId) => void;
  playAyahWithReciter: (id: ReciterId, surah: number, ayah: number) => void;
};

const AudioSessionContext = createContext<AudioSession | null>(null);
const AudioTickContext = createContext<AudioTick | null>(null);
const AudioActionsContext = createContext<AudioActions | null>(null);

export function AudioProvider({ children }: { children: ReactNode }) {
  const [reciter, setReciterState] = useState<ReciterId>(
    () => readPref<ReciterId>('reciter', DEFAULT_RECITER, RECITER_IDS),
  );
  const audio = useAyahAudio(reciter);

  // Свежий хук под стабильными действиями: сами функции `useAyahAudio`
  // меняют ссылку при каждом обновлении состояния, и без этого объект
  // действий перестал бы быть неизменным.
  const live = useRef(audio);
  live.current = audio;

  /**
   * Смена чтеца на ходу перезапускает текущий аят новым голосом.
   *
   * 🔴 Без этого подпись и голос расходились: в полоске и на экране плеера
   * сразу появлялось новое имя, а звучал прежний чтец до конца аята. Человек
   * видел одно, слышал другое — и это тот же класс ошибки, что «показано не
   * то, что звучит».
   *
   * Перезапуск делается эффектом, а не прямо в `setReciter`: там состояние
   * ещё не применилось, и хук взял бы прежнего чтеца.
   */
  const requestedAyah = useRef<{id: ReciterId; surah: number; ayah: number} | null>(null);
  const prevReciter = useRef(reciter);
  useEffect(() => {
    if (prevReciter.current === reciter) return;
    prevReciter.current = reciter;
    const a = live.current;
    // A specific verse chosen while switching from a whole recording
    // takes priority over resuming the old queue with the new voice.
    const requested = requestedAyah.current;
    requestedAyah.current = null;
    if (requested?.id === reciter) {
      a.playFrom(requested.surah, requested.ayah, SURAH_BY_NUMBER[requested.surah].ayahs);
      return;
    }
    if (!a.currentSurah) return;
    if (a.audioState === 'paused' || !reciterHasSurah(reciter, a.currentSurah)) {
      a.stopAll();
      return;
    }
    if (a.audioState !== 'playing' && a.audioState !== 'loading') return;
    const meta = SURAH_BY_NUMBER[a.currentSurah];
    a.playFrom(a.currentSurah, a.currentAyah ?? 1, meta?.ayahs ?? 9999, a.currentMode());
  }, [reciter]);

  // Кнопки экрана блокировки зависят от наличия разметки аятов.
  const byTime = !!reciterById(reciter).timelineOnly;
  useEffect(() => {
    return bindMediaSessionHandlers({
      // Продолжаем с места паузы, а не с начала аята: это делает `resume`.
      onPlay: () => live.current.resume(),
      onPause: () => live.current.pause(),
      onPrev: () => live.current.prev(),
      onNext: () => live.current.next(),
      onSkip: byTime ? seconds => live.current.skipSeconds(seconds) : undefined,
    });
  }, [byTime]);

  const setReciter = useCallback((id: ReciterId) => {
    setReciterState(id);
    localStorage.setItem('reciter', id);
  }, []);

  const actions = useMemo<AudioActions>(() => ({
    playAyahWithReciter: (id, surah, ayah) => {
      if (reciterById(id).timelineOnly || !reciterHasSurah(id, surah)) return;
      if (id === prevReciter.current) {
        live.current.playFrom(surah, ayah, SURAH_BY_NUMBER[surah].ayahs);
      } else {
        requestedAyah.current = {id, surah, ayah};
        setReciter(id);
      }
    },
    handlePlay: (surah, ayah, lastAyah) => live.current.handlePlay(surah, ayah, lastAyah),
    playFrom: (surah, from, last, mode) => live.current.playFrom(surah, from, last, mode),
    playSurah: (surah, ayahCount) => live.current.playFrom(surah, 1, ayahCount, 'surah'),
    seek: seconds => live.current.seek(seconds),
    skipSeconds: delta => live.current.skipSeconds(delta),
    next: () => live.current.next(),
    prev: () => live.current.prev(),
    pause: () => live.current.pause(),
    resume: () => live.current.resume(),
    restorePlayer: () => live.current.restorePlayer(),
    stopAll: () => live.current.stopAll(),
    cyclePlaybackRate: () => live.current.cyclePlaybackRate(),
    toggleSurahLoop: () => live.current.toggleSurahLoop(),
    cycleAyahPlays: () => live.current.cycleAyahPlays(),
    dismissFailure: () => live.current.dismissFailure(),
    currentMode: () => live.current.currentMode(),
    getRemainingSeconds: () => live.current.getRemainingSeconds(),
    setReciter,
  }), [setReciter]);

  const session = useMemo<AudioSession>(() => ({
    activeKey: audio.activeKey,
    audioState: audio.audioState,
    failure: audio.failure,
    playbackRate: audio.playbackRate,
    loopSurah: audio.loopSurah,
    ayahPlays: audio.ayahPlays,
    currentSurah: audio.currentSurah,
    currentAyah: audio.currentAyah,
    reciter,
  }), [
    audio.activeKey, audio.audioState, audio.playbackRate, audio.failure, audio.loopSurah, audio.ayahPlays,
    audio.currentSurah, audio.currentAyah, reciter,
  ]);

  const tick = useMemo<AudioTick>(() => ({
    timeline: audio.timeline,
    progress: audio.progress,
    currentWordPos: audio.currentWordPos,
  }), [audio.timeline, audio.progress, audio.currentWordPos]);

  return (
    <AudioActionsContext.Provider value={actions}>
      <AudioSessionContext.Provider value={session}>
        <AudioTickContext.Provider value={tick}>
          {children}
        </AudioTickContext.Provider>
      </AudioSessionContext.Provider>
    </AudioActionsContext.Provider>
  );
}

/** Действия. Подписка на них НЕ вызывает перерисовок. */
export function useAudioActions(): AudioActions {
  const v = useContext(AudioActionsContext);
  if (!v) throw new Error('useAudioActions вызван вне AudioProvider');
  return v;
}

/**
 * Что звучит: сура, аят, состояние, скорость, чтец.
 *
 * Перерисовывает подписчика на границе аята, а не на каждом тике. Это то,
 * что нужно почти всем — спискам, полоске, экрану плеера.
 */
export function useAudioState(): AudioSession {
  const v = useContext(AudioSessionContext);
  if (!v) throw new Error('useAudioState вызван вне AudioProvider');
  return v;
}

/**
 * Прогресс и позиция слова.
 *
 * 🔴 Подписываться только там, где это правда нужно: полоса плеера и
 * караоке-подсветка. Значения меняются несколько раз в секунду, и лишний
 * подписчик означает перерисовку своего поддерева с той же частотой.
 */
export function useAudioTick(): AudioTick {
  const v = useContext(AudioTickContext);
  if (!v) throw new Error('useAudioTick вызван вне AudioProvider');
  return v;
}
