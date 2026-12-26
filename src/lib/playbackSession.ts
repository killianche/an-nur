// One logical track, even when several ayahs share the same HTMLAudioElement.
// A paused session owns its position independently of WebKit's network/decoder state.
type Options = {
  seamless: boolean;
  continuous: boolean;
  position: number;
  rate: () => number;
  retrySource: () => string | null;
  playing: () => void;
  paused: () => void;
  ended: () => void;
  failed: (reason: unknown, resuming: boolean) => void;
};

export function playbackSession(audio: HTMLAudioElement, options: Options) {
  let position = options.position;
  let phase: 'starting' | 'playing' | 'retry' | 'paused' | 'closed' = options.seamless ? 'playing' : 'starting';
  let generation = 0;
  let timer: number | undefined;
  let retried = false;
  let resuming = false;

  function invalidate() {
    ++generation;
    window.clearTimeout(timer);
    timer = undefined;
  }

  function remember() {
    // load() and a discarded media pipeline may report zero before metadata returns.
    if (phase === 'playing' && audio.readyState > 0 && Number.isFinite(audio.currentTime)) {
      position = audio.currentTime;
    }
  }

  function pause() {
    if (phase === 'paused' || phase === 'closed') return;
    remember();
    invalidate();
    phase = 'paused';
    audio.pause();
    options.paused();
  }

  function fail(reason: unknown) {
    if (phase !== 'playing' && phase !== 'starting') return;
    remember();
    invalidate();
    if (!retried && (options.continuous || resuming)) {
      retried = true;
      phase = 'retry';
      timer = window.setTimeout(() => {
        if (phase !== 'retry') return;
        const src = options.retrySource();
        if (src) audio.src = src;
        void start(true);
      }, 900);
      return;
    }
    // Even a second failed Play must not erase the lock screen or the queue.
    if (resuming) pause();
    options.failed(reason, resuming);
  }

  function watch(ms: number) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (phase === 'playing' && !audio.paused && audio.readyState >= 3) return;
      fail('stalled');
    }, ms);
  }

  async function start(reload: boolean) {
    invalidate();
    const attempt = generation;
    phase = 'starting';
    try {
      if (reload) audio.load();
      if (reload || resuming) seek(position);
      audio.playbackRate = options.rate();
      watch(5000);
      await audio.play();
      if (generation !== attempt) return;
      window.clearTimeout(timer);
      phase = 'playing';
      resuming = false;
      options.playing();
    } catch (error) {
      if (generation === attempt) fail(error);
    }
  }

  function applyPosition() {
    try { audio.currentTime = position; } catch { /* retry on loadedmetadata */ }
  }

  function seek(seconds: number) {
    position = seconds;
    audio.removeEventListener('loadedmetadata', applyPosition);
    applyPosition();
    if (audio.readyState === 0) audio.addEventListener('loadedmetadata', applyPosition, { once: true });
  }

  audio.onended = () => { if (phase === 'playing') options.ended(); };
  audio.onerror = () => fail('media-error');
  audio.onwaiting = () => { if (phase === 'playing') watch(8000); };
  audio.onplaying = () => { if (phase === 'playing') window.clearTimeout(timer); };
  audio.onpause = () => {
    // Some system interruptions pause the element directly, without Media Session.
    if (phase === 'playing' && audio.paused && !audio.ended && !audio.error) pause();
  };
  audio.addEventListener('timeupdate', remember);

  return {
    play() { void start(false); },
    pause,
    seek,
    resume() {
      if (phase !== 'paused') return;
      retried = false;
      resuming = true;
      void start(!!audio.error || !audio.readyState);
    },
    close() {
      invalidate();
      phase = 'closed';
      audio.removeEventListener('loadedmetadata', applyPosition);
      audio.removeEventListener('timeupdate', remember);
      audio.onended = audio.onerror = audio.onwaiting = audio.onplaying = audio.onpause = null;
    },
  };
}
