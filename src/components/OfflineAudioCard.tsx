import { useEffect, useState } from 'react';
import { DEFAULT_RECITER, RECITERS, hasSurahAudio, reciterById, reciterHasSurah, type ReciterId } from '../lib/reciters';
import {
  getDownloadState, isBusy, startDownload, pauseDownload, removeDownload,
  replaceLibraries, subscribeDownloads, wholeTargets,
} from '../lib/audioDownloads';
import { optOutOfAutoDownload } from '../lib/audioAutoDownload';
import {
  TOTAL_SURAHS, downloadedCount, downloadedInSurah, hasSurahFile,
  isOfflineSupported, subscribeAudioStore, surahFileCount,
} from '../lib/audioStore';
import { SURAH_BY_NUMBER } from '../content/surahs';
import { Check, Download, Pause, Trash, Close } from './icons';
import './offlineAudio.css';

const libraries = RECITERS.filter(r => hasSurahAudio(r.id));

function useDownloadsTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick(t => t + 1);
    const un1 = subscribeAudioStore(bump);
    const un2 = subscribeDownloads(bump);
    bump();
    return () => { un1(); un2(); };
  }, []);
}

function countLabel(n: number) {
  const form = n % 100 >= 11 && n % 100 <= 14 ? 'сур'
    : n % 10 === 1 ? 'сура' : [2, 3, 4].includes(n % 10) ? 'суры' : 'сур';
  return `${n} ${form}`;
}

function Confirm({ title, remove, onCancel, onConfirm }: {
  title: string; remove?: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return <div className="offline-confirm" role="group" aria-label={title}>
    <strong>{title}</strong>
    {!remove && <p>Каждая старая запись удалится после проверки новой. Лучше по Wi-Fi.</p>}
    <div>
      <button onClick={onCancel}>Отмена</button>
      <button className={remove ? 'offline-danger' : 'offline-main'} onClick={onConfirm}>
        {remove ? 'Удалить' : 'Заменить'}
      </button>
    </div>
  </div>;
}

function DownloadRow({ id, surah }: { id: ReciterId; surah?: number }) {
  const [confirm, setConfirm] = useState<'delete' | 'update'>();
  const single = surah != null;
  const { label, availableSurahs } = reciterById(id);
  const title = single ? SURAH_BY_NUMBER[surah]?.transliteration ?? `Сура ${surah}` : label;
  const count = single ? Number(hasSurahFile(id, surah)) : surahFileCount(id);
  const legacy = single ? downloadedInSurah(id, surah) : downloadedCount(id);
  const total = single ? 1 : availableSurahs?.length ?? TOTAL_SURAHS;
  const ready = count === total;
  const st = getDownloadState(id);
  const busy = isBusy(id);
  const running = st.status === 'running';
  const queued = st.status === 'queued';
  const own = !single || (st.scope?.kind === 'surah' && st.scope.surah === surah);
  const retry = own && (st.status === 'paused' || st.status === 'error') && st.scope;
  const replacing = st.scope?.kind !== 'juz' && st.scope?.replace;
  const canDelete = !!(legacy || count || (retry && st.bytes > 0));
  const progress = (st.done + (st.bytesTotal ? st.bytes / st.bytesTotal : 0)) / Math.max(st.total, 1);
  const percent = Math.min(99, Math.floor(100 * progress));

  useEffect(() => { if (busy) setConfirm(undefined); }, [busy]);

  function start(replace = false) {
    setConfirm(undefined);
    if (replace && id === DEFAULT_RECITER) void optOutOfAutoDownload();
    void startDownload(id, single ? { kind: 'surah', surah, replace } : { kind: 'all', replace });
  }
  function pause() {
    pauseDownload(id);
    if (id === DEFAULT_RECITER && st.scope?.kind === 'all') void optOutOfAutoDownload();
  }

  const status = queued ? 'В очереди'
    : running ? `${replacing ? 'Обновление' : 'Загрузка'} · ${percent}%`
    : busy ? 'Удаление…'
    : own && st.error ? st.error
    : retry ? 'На паузе'
    : legacy ? (single ? 'Старый формат' : countLabel(wholeTargets(id, { kind: 'all', replace: true }).length) + ' · Старый формат')
    : ready ? (availableSurahs && !single ? `Скачано · ${countLabel(total)}` : 'Без пауз · Скачано')
    : count || (!single && availableSurahs) ? `${count} из ${countLabel(total)}` : 'Не скачано';
  const action = running ? 'Пауза' : queued ? 'Отменить' : retry ? 'Продолжить'
    : legacy ? 'Обновить' : count ? 'Докачать' : 'Скачать';

  return <section className="offline-item" aria-label={title}>
    {confirm && !busy ? <Confirm
      title={confirm === 'delete' ? `Удалить аудио с устройства? ${title}` : `Обновить записи? ${title}`}
      remove={confirm === 'delete'} onCancel={() => setConfirm(undefined)}
      onConfirm={() => {
        if (confirm === 'update') return start(true);
        setConfirm(undefined);
        if (id === DEFAULT_RECITER) void optOutOfAutoDownload();
        void removeDownload(id, surah);
      }} /> : <>
      <div className="offline-info">
        <strong>{title}</strong>
        {single && <span>{label}</span>}
        <span role="status" className={own && st.error ? 'offline-error' : ''}>
          {ready && !legacy && !busy && <Check size={15}/>}
          {status}
        </span>
      </div>
      <div className="offline-actions">
        {(running || queued || (!busy && (!ready || !!legacy))) &&
          <button className="offline-action" aria-label={`${action} · ${title}`} onClick={() => {
            if (running || queued) return pause();
            if (retry) return void startDownload(id, retry);
            if (legacy) return setConfirm('update');
            start();
          }}>
            {running ? <Pause size={16}/> : queued ? <Close size={16}/> : !legacy && !count && !retry ? <Download size={16}/> : null}
            {action}
          </button>}
        {!busy && canDelete && <button className="offline-trash" aria-label={`Удалить · ${title}`}
          onClick={() => setConfirm('delete')}><Trash size={17}/></button>}
      </div>
      {(running || (retry && progress > 0) || (!busy && !legacy && count > 0 && !ready)) &&
        <progress aria-label={title} max={1} value={running || retry ? progress : count / total}/>}
    </>}
  </section>;
}

function Unsupported() {
  return <p className="offline-notice">Скачивание доступно в мобильном приложении.</p>;
}

export function FullQuranAudioManager() {
  useDownloadsTick();
  const [confirm, setConfirm] = useState(false);
  if (!isOfflineSupported()) return <Unsupported/>;
  const old = libraries.filter(r => downloadedCount(r.id) > 0);
  const canBatch = old.length > 1 && !libraries.some(r => isBusy(r.id));
  return <div className="offline-library">
    {old.length > 0 && <div className="offline-upgrade">
      {confirm && canBatch ? <Confirm title="Обновить все скачанные записи?"
        onCancel={() => setConfirm(false)} onConfirm={() => {
          setConfirm(false);
          if (old.some(r => r.id === DEFAULT_RECITER)) void optOutOfAutoDownload();
          void replaceLibraries(old.map(r => r.id));
        }}/> : <>
        <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
          <path d="M6 20v5m6-12v18m6-24v30m6-21v12m6-17v22m6-15v8" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
        </svg>
        <div><strong>Без пауз между аятами</strong>
          <span>Обновятся только скачанные суры</span></div>
        {canBatch && <button className="offline-main" onClick={() => setConfirm(true)}>Обновить все</button>}
      </>}
    </div>}
    {libraries.map(r => <DownloadRow key={r.id} id={r.id}/>)}
  </div>;
}

export function OfflineAudioCard({ reciter, surahNumber }: {reciter: ReciterId; surahNumber?: number}) {
  useDownloadsTick();
  if (!isOfflineSupported()) return <Unsupported/>;
  if (!surahNumber || !reciterHasSurah(reciter, surahNumber) || !libraries.some(r => r.id === reciter)) {
    return <p className="offline-notice">Для этой суры загрузка недоступна.</p>;
  }
  return <div className="offline-library"><DownloadRow id={reciter} surah={surahNumber}/></div>;
}
