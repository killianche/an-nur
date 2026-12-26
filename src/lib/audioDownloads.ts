/**
 * audioDownloads — загрузка аудио на устройство.
 *
 * The profile and reader download one continuous MP3 per surah. An upgrade
 * processes only surahs with legacy files. Juz downloads still use ayahs.
 *
 * Загрузка живёт в модуле, а не в компоненте: попап настроек можно
 * закрыть и уйти читать, задание продолжится.
 */

import type { ReciterId } from './reciters';
import { reciterById, supportsAyahOffline, surahAudioUrl, alternateSurahUrl, reciterHasSurah, hasSurahAudio } from './reciters';
import {
  globalAyahNumber, ayahsInSurah, firstGlobalOfSurah, juzRange,
  TOTAL_AYAHS, TOTAL_SURAHS,
} from './ayahNumbering';
import {
  hasAyah, markDownloaded, ayahFilePath, isOfflineSupported, persistNow, clearSurah, clearReciter,
  downloadedCount, downloadedInSurah,
  surahFilePath, hasSurahFile, markSurahFile, unmarkSurahFile, retireLegacySurah,
} from './audioStore';
import { remoteAyahAudioUrl } from './quranUtils';

/** Сколько аятов качаем одновременно. */
const CONCURRENCY = 4;

/** Что именно качаем — для подписи в интерфейсе. */
export type DownloadScope =
  | { kind: 'surah'; surah: number; replace?: boolean }
  | { kind: 'juz'; juz: number }
  | { kind: 'all'; replace?: boolean };

export type DownloadStatus = 'idle' | 'running' | 'paused' | 'error' | 'deleting' | 'queued';

export type DownloadState = {
  status: DownloadStatus;
  scope: DownloadScope | null;
  /** Готовые суры или аяты в текущем задании. */
  done: number;
  /** Сколько всего в задании (только недостающие на момент старта). */
  total: number;
  /** Байт записано за текущее задание. */
  bytes: number;
  /**
   * Сколько байт всего в задании — известно только для сплошной записи суры.
   * Для поаятных заданий 0: там ход показывается числом аятов, а полный
   * размер заранее неизвестен.
   */
  bytesTotal: number;
  error: string | null;
};

const IDLE: DownloadState = {
  status: 'idle', scope: null, done: 0, total: 0, bytes: 0, bytesTotal: 0, error: null,
};

const state = new Map<ReciterId, DownloadState>();
const cancelFlags = new Set<ReciterId>();
const listeners = new Set<() => void>();

export function subscribeDownloads(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function emit() {
  listeners.forEach(fn => fn());
}

export function getDownloadState(reciter: ReciterId): DownloadState {
  return state.get(reciter) ?? IDLE;
}

function patch(reciter: ReciterId, next: Partial<DownloadState>) {
  state.set(reciter, { ...getDownloadState(reciter), ...next });
  emit();
}

// ─── Оценка размера ─────────────────────────────────────────────────────

/**
 * Средний вес аята при 64 kbps.
 *
 * Замерено по 594 mp3 Аляфаси, лежащим в пакете (суры 67–114):
 * 54.2 МБ / 594 ≈ 93.5 КБ.  Это НИЖНЯЯ оценка: в джузе Амма аяты
 * короткие, в длинных сурах заметно длиннее.  По полной длительности
 * чтения (29.5 ч при 64 kbps ≈ 850 МБ / 6236) выходит ~139 КБ —
 * берём это как более честное среднее.
 * CHECK: уточнить после первой полной загрузки на устройстве.
 */
export const AVG_AYAH_BYTES_64KBPS = 139 * 1024;

export function estimateBytes(reciter: ReciterId, ayahCount: number): number {
  const bitrateRatio = reciterById(reciter).bitrateKbps / 64;
  return AVG_AYAH_BYTES_64KBPS * bitrateRatio * ayahCount;
}

export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} ГБ`;
  if (n >= 1024 ** 2) return `${Math.round(n / 1024 ** 2)} МБ`;
  return `${Math.round(n / 1024)} КБ`;
}

// ─── Разворачивание scope в список аятов ────────────────────────────────

/** Все пары (сура, аят) диапазона сквозных номеров. */
function ayahsInGlobalRange(from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  for (let surah = 1; surah <= TOTAL_SURAHS; surah++) {
    const first = firstGlobalOfSurah(surah);
    const count = ayahsInSurah(surah);
    const last = first + count - 1;
    if (last < from || first > to) continue;
    for (let a = 1; a <= count; a++) {
      const g = first + a - 1;
      if (g >= from && g <= to) out.push([surah, a]);
    }
  }
  return out;
}

/**
 * Развёрнутый список всех аятов в приоритетном порядке.
 *
 * Список статичен, а строился он заново на каждый вызов expandScope —
 * включая вызовы из рендера карточки загрузок.  Сортировка 6236
 * элементов компаратором со сквозной нумерацией стоила ~9 мс на
 * ноутбуке и в разы больше на телефоне; при активной загрузке это
 * складывалось в постоянный фриз интерфейса.  Считаем один раз.
 */
let cachedAll: [number, number][] | null = null;
function allAyahsPrioritised(): [number, number][] {
  if (!cachedAll) {
    cachedAll = prioritiseForFullDownload(ayahsInGlobalRange(1, TOTAL_AYAHS));
  }
  return cachedAll;
}

function expandScope(scope: DownloadScope): [number, number][] {
  if (scope.kind === 'surah') {
    const count = ayahsInSurah(scope.surah);
    return Array.from({ length: count }, (_, i) => [scope.surah, i + 1] as [number, number]);
  }
  if (scope.kind === 'juz') {
    const [from, to] = juzRange(scope.juz);
    return ayahsInGlobalRange(from, to);
  }
  return allAyahsPrioritised();
}

/**
 * Порядок для загрузки всего Корана.
 *
 * Полный чтец при 64 kbps весит ~850 МБ и качается десятки минут.
 * Качать его подряд с Аль-Фатихи и Бакары значит, что первые полчаса
 * офлайн не работает ровно то, что читают чаще всего: короткие суры
 * джуза Амма и Аль-Фатиха в намазе.
 *
 * Поэтому впереди Аль-Фатиха и весь 30-й джуз — это ~10 % объёма,
 * приезжает за пару минут и закрывает большинство повседневных
 * сценариев.  Остальное подтягивается следом обычным порядком.
 *
 * На саму модель это не влияет: очередь — просто список, порядок в
 * ней вопрос удобства, а не корректности.
 */
function prioritiseForFullDownload(all: [number, number][]): [number, number][] {
  const [juz30From] = juzRange(30);
  const rank = ([surah, ayah]: [number, number]): number => {
    if (surah === 1) return 0;                                   // Аль-Фатиха
    if (globalAyahNumber(surah, ayah) >= juz30From) return 1;    // джуз Амма
    return 2;                                                    // всё прочее
  };
  return [...all].sort((a, b) => {
    const d = rank(a) - rank(b);
    if (d !== 0) return d;
    return globalAyahNumber(a[0], a[1]) - globalAyahNumber(b[0], b[1]);
  });
}

/**
 * Какие суры ещё нужно скачать и в каком порядке.
 *
 * Отдельной чистой функцией, потому что ошибка здесь не видна: задание
 * просто качает не то или не в том порядке, а выглядит рабочим. Сперва
 * Аль-Фатиха, затем джуз Амма — то, что читают каждый день, приезжает
 * первым; остальное следом по номеру.
 */
export function fullDownloadSurahOrder(есть: (сура: number) => boolean): number[] {
  const [juz30From] = juzRange(30);
  const вес = (сура: number) => сура === 1
    ? 0
    : (firstGlobalOfSurah(сура) >= juz30From ? 1 : 2);
  const остались: number[] = [];
  for (let s = 1; s <= TOTAL_SURAHS; s++) if (!есть(s)) остались.push(s);
  return остались.sort((a, b) => вес(a) - вес(b) || a - b);
}

/** A partial legacy folder also counts: keep the whole surah for that user.
 * A duplicate is verified and retired without downloading the MP3 twice. */
export function wholeTargets(reciter: ReciterId, scope: Exclude<DownloadScope, {kind: 'juz'}>) {
  const needed = (n: number) => reciterHasSurah(reciter, n) && (scope.replace
    ? downloadedInSurah(reciter, n) > 0
    : !hasSurahFile(reciter, n));
  if (scope.kind === 'surah') return needed(scope.surah) ? [scope.surah] : [];
  return fullDownloadSurahOrder(n => !needed(n));
}

export function missingCount(reciter: ReciterId, scope: DownloadScope): number {
  if (scope.kind !== 'juz' && hasSurahAudio(reciter)) return wholeTargets(reciter, scope).length;
  if (scope.kind === 'all') {
    return TOTAL_AYAHS - downloadedCount(reciter);
  }
  if (scope.kind === 'surah') {
    return ayahsInSurah(scope.surah) - downloadedInSurah(reciter, scope.surah);
  }
  let n = 0;
  for (const [s, a] of expandScope(scope)) {
    if (!hasAyah(reciter, globalAyahNumber(s, a))) n++;
  }
  return n;
}

// ─── Скачивание одного аята ─────────────────────────────────────────────

/** URL аята у CDN — тот же, что использует стриминг. */
function cdnUrl(reciter: ReciterId, surah: number, ayah: number): string {
  return remoteAyahAudioUrl(surah, ayah, reciter);
}

/** Длина исходных данных по длине base64 — чтобы не декодировать
 *  строку обратно только ради счётчика байт. */
function base64ByteLength(b64: string): number {
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, (b64.length * 3) / 4 - padding);
}

/** Скачать и записать один аят.  Возвращает размер в байтах. */
async function fetchAndStore(reciter: ReciterId, surah: number, ayah: number): Promise<number> {
  const [{ CapacitorHttp }, { Filesystem, Directory }] = await Promise.all([
    import('@capacitor/core'),
    import('@capacitor/filesystem'),
  ]);

  const res = await CapacitorHttp.request({
    url: cdnUrl(reciter, surah, ayah),
    method: 'GET',
    // 'blob' на нативной платформе возвращает base64-строку — именно
    // то, что принимает Filesystem.writeFile.
    responseType: 'blob',
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`${surah}:${ayah} — HTTP ${res.status}`);
  }
  const data = res.data;
  if (typeof data !== 'string' || data.length === 0) {
    throw new Error(`${surah}:${ayah} — пустой ответ`);
  }

  await Filesystem.writeFile({
    directory: Directory.LibraryNoCloud,
    path: ayahFilePath(reciter, surah, ayah),
    data,
    recursive: true,
  });
  markDownloaded(reciter, surah, ayah);
  return base64ByteLength(data);
}

/**
 * Тихо положить аят на диск, если его там ещё нет.
 *
 * Вызывается после успешного воспроизведения со стрима: библиотека
 * растёт от обычного чтения.  Ошибки проглатываются — это фоновая
 * любезность, а не операция, о провале которой стоит сообщать.
 */
export function cacheAyah(reciter: ReciterId, surah: number, ayah: number): void {
  if (!isOfflineSupported()) return;
  if (!supportsAyahOffline(reciter)) return;
  if (hasAyah(reciter, globalAyahNumber(surah, ayah))) return;
  void fetchAndStore(reciter, surah, ayah).catch(() => { /* не мешаем чтению */ });
}


// ─── Сплошная запись суры ───────────────────────────────────────────────

/**
 * Размер куска при загрузке сплошной записи.
 *
 * Файл суры бывает большим — у Аль-Бакары 110 МБ. Целиком его тянуть нельзя:
 * `CapacitorHttp` возвращает тело в base64, и такая строка заняла бы около
 * 147 МБ в памяти. Поэтому качаем кусками и дописываем в файл: в памяти
 * одновременно живёт один кусок.
 *
 * 4 МБ — компромисс: меньше кусков (меньше обращений через мост Capacitor),
 * но пик памяти около 5.5 МБ в base64, что телефон переносит спокойно.
 */
const SURAH_CHUNK_BYTES = 4 * 1024 * 1024;

/** Verify both ends of every range before appending it to a resumable MP3. */
function rangeSize(response: { status: number; headers: Record<string, string> }, from: number, to: number) {
  const header = (name: string) => Object.entries(response.headers ?? {})
    .find(([key]) => key.toLowerCase() === name)?.[1];
  const range = /^bytes (\d+)-(\d+)\/(\d+)$/i.exec(header('content-range')?.trim() ?? '');
  const type = header('content-type');
  if (response.status !== 206 || !range || Number(range[1]) !== from || Number(range[2]) !== to ||
      !Number.isSafeInteger(Number(range[3])) || Number(range[3]) <= to ||
      (type && !/^(audio\/|application\/octet-stream)/i.test(type))) {
    throw new Error('Invalid audio range');
  }
  return Number(range[3]);
}

export async function downloadSurahFile(
  reciter: ReciterId,
  surah: number,
  onProgress?: (done: number, total: number) => void,
  verifyExisting = false,
): Promise<boolean> {
  if (!isOfflineSupported()) return false;
  const existing = hasSurahFile(reciter, surah);
  if (existing && !verifyExisting) return true;
  const url = surahAudioUrl(reciter, surah);
  if (!url) return false;

  const [{ CapacitorHttp }, { Filesystem, Directory }] = await Promise.all([
    import('@capacitor/core'), import('@capacitor/filesystem'),
  ]);
  const file = { directory: Directory.LibraryNoCloud, path: surahFilePath(reciter, surah) };
  let source = url;
  let fallback = alternateSurahUrl(reciter, surah, source);
  // Only retry network/response failures. Filesystem and cancellation errors
  // must never trigger a download from another origin.
  const read = async (from: number, to: number, expected?: number) => {
    for (;;) {
      try {
        const res = await CapacitorHttp.request({
          url: source, method: 'GET', responseType: 'blob', headers: { Range: `bytes=${from}-${to}` },
          connectTimeout: fallback ? 5000 : 15000, readTimeout: fallback && !expected ? 8000 : 60000,
        });
        const size = rangeSize(res, from, to);
        if ((expected !== undefined && size !== expected) || typeof res.data !== 'string' ||
            base64ByteLength(res.data) !== to - from + 1) throw new Error('Incomplete audio');
        return { size, data: res.data };
      } catch (error) {
        if (!fallback || cancelFlags.has(reciter)) throw error;
        source = fallback;
        fallback = null;
      }
    }
  };
  const { size: total } = await read(0, 0);
  if (cancelFlags.has(reciter)) return false;
  let done = (await Filesystem.stat(file).catch(() => null))?.size ?? 0;
  if (existing && done !== total) {
    unmarkSurahFile(reciter, surah);
    done = 0;
  }
  if (done > total) done = 0;
  while (done < total) {
    if (cancelFlags.has(reciter)) return false;
    const end = Math.min(done + SURAH_CHUNK_BYTES, total) - 1;
    const { data } = await read(done, end, total);
    if (cancelFlags.has(reciter)) return false;
    if (done === 0) await Filesystem.writeFile({ ...file, data, recursive: true });
    else await Filesystem.appendFile({ ...file, data });
    done = end + 1;
    onProgress?.(done, total);
  }
  if ((await Filesystem.stat(file)).size !== total) throw new Error('Incomplete file');
  if (!hasSurahFile(reciter, surah)) markSurahFile(reciter, surah);
  if (!(await persistNow())) throw new Error('Cannot save index');
  return true;
}

/** Снять отметку и удалить недокачанное — если загрузка сорвалась. */
export async function discardSurahFile(reciter: ReciterId, surah: number): Promise<void> {
  unmarkSurahFile(reciter, surah);
  try {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    await Filesystem.deleteFile({
      directory: Directory.LibraryNoCloud, path: surahFilePath(reciter, surah),
    });
  } catch {
    // Файла могло не быть — не ошибка.
  }
}

// ─── Задания ────────────────────────────────────────────────────────────

/** Reserve the rows before the first await. The queue outlives the sheet.
 * Stop on the first error or pause, leaving the other libraries untouched. */
export async function replaceLibraries(ids: ReciterId[]) {
  const pending = [...new Set(ids)].filter(id => downloadedCount(id) && hasSurahAudio(id) && !isBusy(id));
  for (const id of pending) patch(id, { ...IDLE, status: 'queued', scope: { kind: 'all', replace: true } });
  try {
    for (const id of pending) {
      if (getDownloadState(id).status !== 'queued') continue;
      resetDownloadState(id);
      await startDownload(id, { kind: 'all', replace: true });
      if (getDownloadState(id).status !== 'idle') break;
    }
  } finally {
    for (const id of pending) {
      if (getDownloadState(id).status === 'queued') resetDownloadState(id);
    }
  }
}

export function isBusy(id: ReciterId) {
  const { status } = getDownloadState(id);
  return status === 'running' || status === 'queued' || status === 'deleting';
}

export async function removeDownload(reciter: ReciterId, surah?: number) {
  if (isBusy(reciter)) return;
  patch(reciter, { ...IDLE, status: 'deleting' });
  try {
    if (surah == null) await clearReciter(reciter);
    else await clearSurah(reciter, surah);
    resetDownloadState(reciter);
  } catch {
    patch(reciter, { status: 'error', error: 'Не удалось удалить' });
  }
}

/**
 * Запустить (или продолжить) загрузку области.
 *
 * Повторный вызов после паузы просто пересобирает список недостающих —
 * поэтому докачка не требует ни курсора, ни отдельного кода
 * возобновления.
 */
export async function startDownload(reciter: ReciterId, scope: DownloadScope): Promise<void> {
  if (!isOfflineSupported()) {
    patch(reciter, {
      status: 'error',
      error: 'Скачивание доступно только в приложении для iOS и Android.',
    });
    return;
  }
  if (!supportsAyahOffline(reciter) && !surahAudioUrl(reciter, 1)) {
    patch(reciter, {
      status: 'error',
      error: 'Для этого чтеца пока доступно только потоковое воспроизведение.',
    });
    return;
  }
  if (isBusy(reciter)) return;

  cancelFlags.delete(reciter);

  if (scope.kind !== 'juz' && hasSurahAudio(reciter)) {
    const targets = wholeTargets(reciter, scope);
    const total = targets.length;
    patch(reciter, { ...IDLE, status: 'running', scope, total });
    let done = 0;
    try {
      for (const surah of targets) {
        if (cancelFlags.has(reciter)) break;
        patch(reciter, { bytes: 0, bytesTotal: 0 });
        const ok = await downloadSurahFile(reciter, surah, (bytes, bytesTotal) => {
          patch(reciter, { bytes, bytesTotal });
        }, scope.replace);
        if (cancelFlags.has(reciter)) break;
        if (!ok) throw new Error('No continuous audio');
        if (scope.replace) await retireLegacySurah(reciter, surah);
        patch(reciter, { done: ++done, bytes: 0, bytesTotal: 0 });
      }
      if (done === total) patch(reciter, { ...IDLE, scope, done, total });
      else patch(reciter, { status: 'paused' });
    } catch (error) {
      const full = /ENOSPC|no space|not enough space|disk is full|недостаточно места/i.test(String(error));
      patch(reciter, cancelFlags.has(reciter) ? { status: 'paused' } : {
        status: 'error', error: full ? 'Недостаточно места' : 'Загрузка прервана',
      });
    } finally {
      cancelFlags.delete(reciter);
    }
    return;
  }

  const targets = expandScope(scope)
    .filter(([s, a]) => !hasAyah(reciter, globalAyahNumber(s, a)));

  if (targets.length === 0) {
    patch(reciter, { ...IDLE, scope });
    return;
  }

  patch(reciter, {
    status: 'running', scope, done: 0, total: targets.length, bytes: 0, error: null,
  });

  let done = 0;
  let bytes = 0;
  let failed: string | null = null;
  let cursor = 0;

  const worker = async () => {
    for (;;) {
      if (cancelFlags.has(reciter) || failed) return;
      const i = cursor++;
      if (i >= targets.length) return;
      const [surah, ayah] = targets[i];
      try {
        bytes += await fetchAndStore(reciter, surah, ayah);
        done++;
        patch(reciter, { done, bytes });
      } catch (e) {
        failed = e instanceof Error ? e.message : 'ошибка загрузки';
        return;
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await persistNow();

  if (cancelFlags.has(reciter)) {
    cancelFlags.delete(reciter);
    patch(reciter, { status: 'paused', done, bytes });
  } else if (failed) {
    patch(reciter, { status: 'error', done, bytes, error: failed });
  } else {
    patch(reciter, { ...IDLE, scope });
  }
}

/** Остановить.  Скачанное остаётся, повторный запуск доберёт остальное. */
export function pauseDownload(reciter: ReciterId): void {
  if (getDownloadState(reciter).status === 'queued') return resetDownloadState(reciter);
  if (getDownloadState(reciter).status !== 'running') return;
  cancelFlags.add(reciter);
}

/** Сбросить состояние задания в интерфейсе (после удаления, например). */
export function resetDownloadState(reciter: ReciterId): void {
  cancelFlags.delete(reciter);
  state.set(reciter, IDLE);
  emit();
}
