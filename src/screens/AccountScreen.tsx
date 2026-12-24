/**
 * AccountScreen — раздел «Аккаунт».
 *
 * ── Что это на самом деле ─────────────────────────────────────────────
 *
 * Не аккаунт в привычном смысле: у приложения нет ни сервера, ни входа,
 * и всё, что человек настроил, лежит у него на устройстве.  Экран
 * говорит это прямым текстом — иначе люди будут ждать, что их список
 * дуа переедет на новый телефон, и обидятся, когда не переедет.
 *
 * Настоящий аккаунт со входом и синхронизацией — отдельная большая
 * работа с бэкендом; начинать её без запроса нельзя.
 *
 * ── Зачем раздел нужен для App Store ──────────────────────────────────
 *
 * App Review проверяет несколько вещей, и без них приложение не
 * пропустят:
 *
 *   • политика конфиденциальности должна быть доступна — здесь она
 *     открывается из приложения и работает офлайн;
 *   • условия использования — там же;
 *   • данные о пользователе должны удаляться по его требованию
 *     (Guideline 5.1.1) — кнопка ниже действительно стирает всё, а не
 *     делает вид;
 *   • версия сборки — чтобы поддержка понимала, о чём речь.
 *
 * Чего этот экран закрыть не может, потому что нужны данные владельца:
 * правообладатель, контактный e-mail и публичный URL документов для
 * App Store Connect.  Они перечислены в STATUS.md как блокеры релиза, и
 * подставлять сюда выдуманный e-mail нельзя — он попадёт в магазин.
 *
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import './account.css';
import appIconLabels from '../lib/appIcons.json';
import { useEffect, useRef, useState } from 'react';
import {
  Appearance, ChevronLeft, ChevronRight, Document, Download, ICON_SIZE, TabAzkar, Trash, Check,
} from '../components/icons';
import { GLASS_BLUR } from '../lib/glass';
import { SettingsSheet, ThemeSettings } from '../components/ReadingSettings';
import { FullQuranAudioManager } from '../components/OfflineAudioCard';
import {
  AZKAR_ORDERS, readAzkarOrder, writeAzkarOrder, type AzkarOrder,
} from '../lib/azkarPrefs';
import { TAB_BAR_HEIGHT } from '../components/TabBar';
import type { Theme } from '../hooks/useTheme';
import { THEME_LABELS } from '../hooks/useTheme';
import {
  countLocalData, MAX_NAME_LENGTH, onProfileChange,
  readUserName, wipeLocalData, writeUserName,
} from '../lib/profile';
import type { DocumentId } from './DocumentScreen';

/** Версия из package.json, подставляется при сборке (см. vite.config.ts). */
declare const __APP_VERSION__: string;

const AUDIO_SECTION_TITLE = 'Скачанные аудио';

type Props = {
  theme: Theme;
  setTheme: (t: Theme) => void;
  onOpenDocument: (doc: DocumentId) => void;
  /** Экран открывается пушем из шапки главной, поэтому нужен возврат. */
  onBack?: () => void;
};

export function AccountScreen({ theme, setTheme, onBack, onOpenDocument }: Props) {
  const [name, setName] = useState(readUserName);
  const [audioOpen, setAudioOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [wipeArmed, setWipeArmed] = useState(false);
  const [wiped, setWiped] = useState<number | null>(null);
  const [stored, setStored] = useState(countLocalData);
  const [order, setOrder] = useState<AzkarOrder>(readAzkarOrder);
  const [editing, setEditing] = useState(false);
  const themeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => onProfileChange(() => setStored(countLocalData())), []);

  const commitName = (v: string) => {
    setName(v);
    writeUserName(v);
  };

  return (
    <div className="profile-screen" style={{
      minHeight: '100dvh',
      maxWidth: 'min(100%, 720px)',
      margin: '0 auto',
      padding: `0 var(--space-margin) calc(${TAB_BAR_HEIGHT}px + var(--space-section) + var(--mini-player-space, 0px) + env(safe-area-inset-bottom))`,
      position: 'relative',
      zIndex: 1,
    }}>
      {audioOpen && (
        <SettingsSheet reader title={AUDIO_SECTION_TITLE} onClose={() => setAudioOpen(false)}>
          <FullQuranAudioManager />
        </SettingsSheet>
      )}
      {themeOpen && (
        <ThemeSettings
          theme={theme} setTheme={setTheme}
          onClose={() => setThemeOpen(false)}
          anchorEl={themeBtnRef.current}
        />
      )}

      <div className="profile-cover">
        <Skyline />
        <header>
          {onBack && <button className="glass-control" style={GLASS_BLUR} aria-label="Назад" onClick={onBack}>
            <ChevronLeft size={22}/>
          </button>}
          {(editing || name.trim()) && <h1>Профиль</h1>}
          <button className="glass-control" style={GLASS_BLUR} aria-label="Изменить имя"
            onClick={() => setEditing(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
              <path d="m4 16 12.5-12.5a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>
            </svg>
          </button>
        </header>
        <div className="profile-identity">
          {editing ? <form onSubmit={e => { e.preventDefault(); setEditing(false); }}>
            <input autoFocus value={name} onChange={e => commitName(e.target.value)}
              maxLength={MAX_NAME_LENGTH} placeholder="Ваше имя" aria-label="Имя"
              onBlur={() => setEditing(false)} />
            <button aria-label="Готово" className="glass-control" style={GLASS_BLUR}
              onMouseDown={e => e.preventDefault()}><Check /></button>
          </form> : name.trim() ? <button onClick={() => setEditing(true)}>{name.trim()}</button> :
            <div><h1>Профиль</h1><button onClick={() => setEditing(true)}>Указать имя</button></div>}
        </div>
        <AppIconPicker />
      </div>

      <SectionTitle>Настройки</SectionTitle>
      <Card>
        <button ref={themeBtnRef} className="profile-row" onClick={() => setThemeOpen(true)}>
          <Appearance/><span>Оформление</span><small>{THEME_LABELS[theme]}</small><ChevronRight size={16}/>
        </button>
        <details>
          <summary className="profile-row">
            <TabAzkar size={21}/><span>Порядок азкаров</span>
            <small>{order === 'app' ? 'Привычный' : 'По номерам'}</small><ChevronRight size={16}/>
          </summary>
          <div className="profile-order">
            {AZKAR_ORDERS.map(value => <button key={value} className="profile-row"
              aria-pressed={order === value} onClick={() => { writeAzkarOrder(value); setOrder(value); }}>
              <span>{value === 'app' ? 'Как в приложении Azkar' : 'По номерам книги'}</span>
              {order === value && <Check size={18}/>}
            </button>)}
          </div>
        </details>
        <button className="profile-row" aria-haspopup="dialog" onClick={() => setAudioOpen(true)}>
          <Download/><span>{AUDIO_SECTION_TITLE}</span><ChevronRight size={16}/>
        </button>
      </Card>

      <SectionTitle>Об an-Nur</SectionTitle>
      <Card>
        <button className="profile-row" onClick={() => onOpenDocument('privacy')}>
          <Document/><span>Политика конфиденциальности</span><ChevronRight size={16}/>
        </button>
        <button className="profile-row" onClick={() => onOpenDocument('terms')}>
          <Document/><span>Условия использования</span><ChevronRight size={16}/>
        </button>
        <details>
          <summary className="profile-row"><span>О приложении</span><small>Версия {__APP_VERSION__}</small><ChevronRight size={16}/></summary>
          <p>Перевод Корана — Эльмир Кулиев. Арабский текст — Мусхаф Медины, QCF.</p>
          <p>Текст, перевод и расчёт времени намаза доступны без интернета.</p>
        </details>
      </Card>

      <SectionTitle>Мои данные</SectionTitle>
      <Card>
        {wiped === null ? (
          <>
            <button
              onClick={() => setWipeArmed(v => !v)}
              style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-snug)',
                width: '100%', minHeight: '50px',
                padding: 'var(--space-snug) var(--space-margin)',
                border: 'none', background: 'transparent',
                color: 'var(--danger)', cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: 'var(--font-subhead)',
                lineHeight: 'var(--leading-subhead)',
                textAlign: 'left',
              }}
            >
              <Trash size={ICON_SIZE.md} />
              <span style={{ flex: 1 }}>Удалить мои данные</span>
              <span style={{
                fontSize: 'var(--font-footnote)',
                lineHeight: 'var(--leading-footnote)',
                color: 'var(--text-tertiary)',
                fontVariantNumeric: 'tabular-nums',
              }}>
                {stored}
              </span>
            </button>

            {/*
              Второй шаг, а не диалог: тот же приём, что при удалении дуа.
              Но здесь потеря необратима — вернуть настройки будет нечем,
              поэтому текст говорит это прямо, а не «вы уверены?».
            */}
            {wipeArmed && (
              <div style={{
                padding: '0 var(--space-margin) var(--space-cozy)',
                animation: 'card-in var(--dur-base) var(--ease-standard) both',
              }}>
                <p style={{
                  margin: '0 0 var(--space-cozy)',
                  fontSize: 'var(--font-footnote)',
                  lineHeight: 'var(--leading-footnote)',
                  color: 'var(--text-secondary)',
                }}>
                  Удалятся имя, закладки, история чтения, список избранных
                  дуа, города намаза и все настройки текста. Отменить будет
                  нельзя. Скачанное аудио останется — его можно удалить в
                  разделе «{AUDIO_SECTION_TITLE}» выше.
                </p>
                <div style={{ display: 'flex', gap: 'var(--space-snug)' }}>
                  <button
                    onClick={() => { setWiped(wipeLocalData()); setWipeArmed(false); }}
                    style={{
                      flex: 1, minHeight: 'var(--hit-min)',
                      borderRadius: 'var(--radius-control)',
                      border: 'none', background: 'var(--danger)',
                      color: '#fff', cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: 'var(--font-subhead)',
                      lineHeight: 'var(--leading-subhead)',
                      fontWeight: 'var(--weight-semibold)',
                    }}
                  >
                    Удалить
                  </button>
                  <button
                    onClick={() => setWipeArmed(false)}
                    style={{
                      flex: 1, minHeight: 'var(--hit-min)',
                      borderRadius: 'var(--radius-control)',
                      border: '1px solid var(--hairline)', background: 'transparent',
                      color: 'var(--text-primary)', cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: 'var(--font-subhead)',
                      lineHeight: 'var(--leading-subhead)',
                      fontWeight: 'var(--weight-regular)',
                    }}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ padding: 'var(--space-margin)' }}>
            <p style={{
              margin: 0,
              fontSize: 'var(--font-subhead)',
              lineHeight: 'var(--leading-subhead)',
              color: 'var(--text-primary)',
            }}>
              Удалено записей: {wiped}.
            </p>
            <p style={{
              margin: 'var(--space-snug) 0 0',
              fontSize: 'var(--font-footnote)',
              lineHeight: 'var(--leading-footnote)',
              color: 'var(--text-tertiary)',
            }}>
              Часть экранов покажет прежние значения, пока приложение не
              перезапустится — они уже стёрты из памяти устройства.
            </p>
          </div>
        )}
      </Card>

      <p className="profile-local">Имя и настройки хранятся только на этом устройстве.</p>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2>{children}</h2>;
}

function Card({ children }: { children: React.ReactNode }) {
  return <section className="profile-group">{children}</section>;
}

function Skyline() {
  return <svg className="profile-sky" aria-hidden="true" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice">
    <circle className="profile-sun" cx="285" cy="116" r="34" fill="#fffbe9"/>
    <path className="profile-moon" fill="#fffbe9" d="M298 86a29 29 0 1 0 21 40 27 27 0 0 1-21-40Z"/>
    <g fill="currentColor">
      <path opacity=".17" d="M0 130Q57 141 111 173T238 165T335 145L400 116V310H0Z"/>
      <path opacity=".23" d="M400 154Q350 137 263 177T75 169L0 146V310H400Z"/>
      <path opacity=".3" d="M0 163Q70 147 166 192T319 176L400 164V310H0Z"/>
      <g opacity=".75">
        <path d="M298 197v-26h7c0-18 22-21 26-32 4 11 26 14 26 32h9v26zM330 144v-11h2v11z"/>
        {[267,374].map(x=><path key={x} transform={`translate(${x} 0)`}
          d="M-4 196l1-56-3-5h3v-12l3-18 3 18v12h3l-3 5 1 56z"/>)}
        <path d="M0 200Q63 164 137 198T280 185Q337 171 400 177V310H0Z"/>
      </g>
    </g>
    <path transform="translate(-8 -18)" d="M209 105q5-1 8 3 2-5 8-6m-24 17q4 0 6 2 1-3 5-4m28-31q3 0 5 2 1-3 5-4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
  </svg>;
}

type AppIconList = { names: string[]; primary: string; selected: string };
const appIcons = registerPlugin<{
  list(): Promise<AppIconList>;
  select(options: { name: string }): Promise<void>;
}>('AppIcons');

// Для каждого одобренного набора X.appiconset используется миниатюра /app-icons/X.png.
function AppIconPicker() {
  // Reserve the actual grid while the native bridge resolves. The rows
  // below it must not jump after the profile transition has finished.
  const [icons, setIcons] = useState<AppIconList | null | undefined>(() =>
    Capacitor.isPluginAvailable('AppIcons') ? undefined : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!Capacitor.isPluginAvailable('AppIcons')) return;
    void appIcons.list().then(setIcons).catch(() => setIcons(null));
  }, []);

  if (icons === null) return null;
  const choices = Object.entries(appIconLabels).filter(([name]) =>
    !icons || name === icons.primary || icons.names.includes(name),
  );
  if (choices.length < 2) return null;

  async function select(name: string) {
    if (!icons || busy || name === icons.selected) return;
    setBusy(true);
    setError(false);
    try {
      await appIcons.select({ name });
      setIcons(current => current && { ...current, selected: name });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="profile-icons" style={GLASS_BLUR} aria-label="Выбор иконки" aria-busy={!icons || busy}>
      <h2>Иконка приложения <small>{choices.find(([id]) => id === icons?.selected)?.[1]}</small></h2>
      <div className="profile-grid">
        {choices.map(([name, label]) => (
          <button key={name} type="button" disabled={busy || !icons} aria-label={label}
            aria-pressed={icons?.selected === name} onClick={() => void select(name)}>
            <span className="profile-art">
              <img src={`/app-icons/${encodeURIComponent(name)}.png`} alt="" width="68" height="68"/>
              {icons?.selected === name && <svg viewBox="0 0 18 18" aria-hidden="true">
                <path d="M4.5 9l3 3 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>}
            </span>
            <span className="profile-label">{label}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert">Не удалось сменить иконку. Попробуйте ещё раз.</p>}
    </section>
  );
}
