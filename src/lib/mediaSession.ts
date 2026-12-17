import { Capacitor, registerPlugin } from '@capacitor/core';

const nativeControls = registerPlugin<{
  configure(options: { active: boolean }): Promise<void>;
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
  onSeekTo?: (positionSec: number) => void;
};

let controls: ((active: boolean) => void) | undefined;

/** Установить metadata Now Playing card. */
export function setMediaSessionMetadata(meta: MediaSessionMetadata) {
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
  controls?.(false);
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.playbackState = 'none';
}

/** Установить состояние playback — system'у нужно для UI. */
export function setMediaSessionPlaybackState(
  state: 'playing' | 'paused' | 'none',
) {
  if (state !== 'paused') controls?.(state === 'playing');
  if (typeof navigator === 'undefined' || !navigator.mediaSession) return;
  navigator.mediaSession.playbackState = state;
}

// Один источник команд за раз, чтобы одно нажатие не пропускало два аята.
export function bindMediaSessionHandlers(h: MediaSessionHandlers) {
  if (typeof window === 'undefined') return;
  const ms = navigator.mediaSession;
  let native = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AyahControls');
  const previous = () => h.onPrev?.();
  const next = () => h.onNext?.();

  function bind(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
    try { ms?.setActionHandler(action, handler); }
    catch { /* Поддержка отдельных команд зависит от версии браузера. */ }
  }

  function bindWebControls() {
    bind('play', h.onPlay ?? null);
    bind('pause', h.onPause ?? null);
    bind('seekbackward', null);
    bind('seekforward', null);
    bind('previoustrack', !native && h.onPrev ? previous : null);
    bind('nexttrack', !native && h.onNext ? next : null);
    if (h.onSeekTo) bind('seekto', ({ seekTime }) => {
      if (seekTime != null) h.onSeekTo?.(seekTime);
    });
  }

  window.addEventListener('anNurPreviousAyah', previous);
  window.addEventListener('anNurNextAyah', next);
  bindWebControls();

  // WebKit может восстановить стандартные кнопки при смене источника.
  // Обновляем команды после успешного play(), сохраняя их на паузе.
  const configure = (active: boolean) => {
    if (!native) {
      if (active) bindWebControls();
      return;
    }
    void nativeControls.configure({ active }).catch(() => {
      if (controls !== configure || !active) return;
      native = false;
      bindWebControls();
    });
  };
  controls = configure;
  return () => {
    window.removeEventListener('anNurPreviousAyah', previous);
    window.removeEventListener('anNurNextAyah', next);
    if (controls !== configure) return;
    controls = undefined;
    configure(false);
    bind('play', null);
    bind('pause', null);
    bind('previoustrack', null);
    bind('nexttrack', null);
    if (h.onSeekTo) bind('seekto', null);
  };
}

/** Обновить только position info — для прогресс-бара в Now Playing. */
export function setMediaSessionPosition(
  positionSec: number,
  durationSec: number,
  playbackRate = 1.0,
) {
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
