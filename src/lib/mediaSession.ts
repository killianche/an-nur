import { Capacitor, registerPlugin } from '@capacitor/core';

const nativeControls = registerPlugin<{
  holdPause(options: { title?: string; artist?: string; position?: number; duration?: number }): Promise<void>;
  configure(options: { active: boolean; byTime: boolean }): Promise<void>;
}>('AyahControls');

export type MediaSessionMetadata = {
  /** Сура — название, напр. «Аль-Бакара». */
  title: string;
  /** Что-то типа «Аят 5 / 286». */
  album?: string;
  /** Имя чтеца. */
  artist?: string;
  /** Прямой URL обложки (PNG / JPG / SVG).  Apple Music Lock Screen
   *  использует это поле. */
  artworkUrl: string;
};

export type MediaSessionHandlers = {
  onPlay?: () => void;
  onPause?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSkip?: (seconds: number) => void;
  onSeekTo?: (positionSec: number) => void;
};

let controls: ((active: boolean) => void) | undefined;

let current: MediaSessionMetadata | undefined;
let progress = { position: 0, duration: 0 };
let held = false;

function holdPause(paused: boolean) {
  if (!paused && !held) return;
  if (Capacitor.getPlatform() !== 'ios' || !Capacitor.isPluginAvailable('AyahControls')) return;
  held = paused && !!current;
  if (!current && paused) return;
  const info = held ? { title: current?.title, artist: current?.artist, ...progress } : {};
  void nativeControls.holdPause(info).catch(() => { /* Older builds use WebKit alone. */ });
}

/** Установить metadata Now Playing card. */
export function setMediaSessionMetadata(meta: MediaSessionMetadata) {
  holdPause(false);
  current = meta;
  progress = { position: 0, duration: 0 };
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: meta.title,
    artist: meta.artist ?? 'QuranIng',
    album: meta.album ?? '',
    artwork: [
      // Несколько размеров — система подберёт лучшую под Lock Screen.
      { src: meta.artworkUrl, sizes: '96x96',   type: 'image/png' },
      { src: meta.artworkUrl, sizes: '192x192', type: 'image/png' },
      { src: meta.artworkUrl, sizes: '512x512', type: 'image/png' },
    ],
  });
}

/** Очистить metadata (когда аудио не играет, чтобы card исчез). */
export function clearMediaSessionMetadata() {
  holdPause(false);
  current = undefined;
  controls?.(false);
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.playbackState = 'none';
}

/** Установить состояние playback — system'у нужно для UI. */
export function setMediaSessionPlaybackState(
  state: 'playing' | 'paused' | 'none',
) {
  holdPause(state === 'paused');
  if (state !== 'paused') controls?.(state === 'playing');
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
  navigator.mediaSession.playbackState = state;
}

// Один источник команд за раз, чтобы одно нажатие не пропускало два аята.
export function bindMediaSessionHandlers(h: MediaSessionHandlers) {
  if (typeof window === 'undefined') return;
  const ms = navigator.mediaSession;
  const ios = Capacitor.getPlatform() === 'ios';
  let native = false;
  const byTime = !!h.onSkip;
  const resume = () => { if (held) h.onPlay?.(); };
  const previous = () => h.onSkip ? h.onSkip(-10) : h.onPrev?.();
  const next = () => h.onSkip ? h.onSkip(10) : h.onNext?.();

  function bind(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
    if (!ms) return false;
    try { ms.setActionHandler(action, handler); return true; }
    catch { return false; }
  }

  // Для записей без разметки предпочитаем системные кнопки перемотки.
  // Если WebView поддерживает только треки, они выполняют тот же шаг.
  function bindSteps(enabled: boolean) {
    const prevHandler = enabled && (byTime || h.onPrev) ? previous : null;
    const nextHandler = enabled && (byTime || h.onNext) ? next : null;
    const back = bind('seekbackward', ios || byTime ? prevHandler : null);
    const forward = bind('seekforward', ios || byTime ? nextHandler : null);
    if (byTime && back && forward) {
      bind('previoustrack', null);
      bind('nexttrack', null);
      return true;
    }
    const prevTrack = bind('previoustrack', prevHandler);
    const nextTrack = bind('nexttrack', nextHandler);
    return (prevTrack && nextTrack) || (ios && back && forward);
  }

  function bindWebControls() {
    bind('play', h.onPlay ?? null);
    bind('pause', h.onPause ?? null);
    if (h.onSeekTo) bind('seekto', ({ seekTime }) => {
      if (seekTime != null) h.onSeekTo?.(seekTime);
    });
  }

  // Нативный мост нужен только на старых WebView без пары команд.
  if (!bindSteps(true) && ios && Capacitor.isPluginAvailable('AyahControls')) {
    native = true;
    bindSteps(false);
  }
  window.addEventListener('anNurResume', resume);
  window.addEventListener('anNurPreviousAyah', previous);
  window.addEventListener('anNurNextAyah', next);
  bindWebControls();

  // WebKit может восстановить стандартные кнопки при смене источника.
  // Обновляем команды после успешного play(), сохраняя их на паузе.
  const configure = (active: boolean) => {
    if (!native) {
      if (active) { bindWebControls(); bindSteps(true); }
      return;
    }
    void nativeControls.configure({ active, byTime }).catch(() => {
      if (controls !== configure || !active) return;
      native = false;
      bindSteps(true);
    });
  };
  controls = configure;
  return () => {
    window.removeEventListener('anNurResume', resume);
    window.removeEventListener('anNurPreviousAyah', previous);
    window.removeEventListener('anNurNextAyah', next);
    if (controls !== configure) return;
    holdPause(false);
    controls = undefined;
    configure(false);
    bind('play', null);
    bind('pause', null);
    bindSteps(false);
    if (h.onSeekTo) bind('seekto', null);
  };
}

/** Обновить только position info — для прогресс-бара в Now Playing. */
export function setMediaSessionPosition(
  positionSec: number,
  durationSec: number,
  playbackRate = 1.0,
) {
  progress = { position: positionSec, duration: durationSec };
  if (held) holdPause(true);
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
  if (!('setPositionState' in navigator.mediaSession)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: durationSec || 0,
      playbackRate,
      position: Math.min(positionSec, durationSec || 0),
    });
  } catch {
    // setPositionState может бросать на старых WebKit — игнор.
  }
}

export function areMediaSessionHandlersBound(): boolean {
  return !!controls;
}
