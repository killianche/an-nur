import { usePageSwipe } from '../hooks/usePageSwipe';
import { GLASS_BLUR } from '../lib/glass';
import {
  useLayoutEffect, useEffect, useMemo, useRef, useState,
} from 'react';
import '../components/reader.css';
import './dua-sheet.css';
import { Appearance, Search, Close, TabDua, Typography } from '../components/icons';
import { AzkarTypographySettings } from '../components/AzkarSettings';
import { SettingsSheet } from '../components/ReadingSettings';
import { TasbihPill } from '../components/DevotionalBits';
import { azkarFontConfig, type AzkarFontId } from '../lib/azkarFonts';
import {
  readDuaPrefs, writeDuaFont, writeDuaLatinFont, writeDuaPref, writeDuaScale,
  type DuaPrefs,
} from '../lib/duaPrefs';
import { latinSizeBump, latinStack, latinWeight, type LatinFontId } from '../lib/typography';
import { ThemeSettings } from '../components/ReadingSettings';
import { Arch, ReadingCover, ReadingHome } from '../components/ReadingHome';
import type { Theme } from '../hooks/useTheme';
import { cachedDuaData, loadDuaData, type DuaData, type DuaEntry } from '../lib/dua';
import { readFavorites, toggleDuaFavorite } from '../lib/duaFavorites';
import { HitArea } from '../components/HitArea';

type Props = {
  theme: Theme;
  setTheme: (t: Theme) => void;
};

function normalize(text: string) {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/[\u064b-\u065f\u0670]/g, '');
}

export function DuaScreen({ theme, setTheme }: Props) {
  const [data, setData] = useState<DuaData | null>(cachedDuaData);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [favorites, setFavorites] = useState(readFavorites);
  const [lastRead, setLastRead] = useState(() => {
    try { return localStorage.getItem('dua.lastRead'); } catch { return null; }
  });
  const [openId, setOpenId] = useState<string | null>(null);

  const [themeOpen, setThemeOpen] = useState(false);
  const [typographyOpen, setTypographyOpen] = useState(false);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const typographyBtnRef = useRef<HTMLButtonElement>(null);

  // Настройки текста — свои, не азкарные: попап подписан «Текст дуа» и
  // обязан менять только дуа (см. lib/duaPrefs.ts).
  const [prefs, setPrefs] = useState<DuaPrefs>(readDuaPrefs);
  const reloadPrefs = () => setPrefs(readDuaPrefs());

  // Счётчик повторов — в памяти, как у азкаров: он про «сколько раз я
  // прочитал сейчас», а не про историю, и переживать перезапуск ему не
  // нужно.
  const [counts, setCounts] = useState<Record<string, number>>({});
  const inc = (id: string) => setCounts(c => ({ ...c, [id]: (c[id] ?? 0) + 1 }));
  const reset = (id: string) => setCounts(c => ({ ...c, [id]: 0 }));

  useEffect(() => {
    let alive = true;
    loadDuaData().then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, []);

  const total = data?.entries.length ?? 0;

  const shown = useMemo(() => {
    const all = data?.entries ?? [];
    return category === null ? all : all.filter(e => e.category === category);
  }, [data, category]);

  const saved = shown.find(e => e.id === lastRead);
  const cover = saved ?? shown[0];
  const term = normalize(query.trim());
  const filtered = shown.filter(e => (!mine || favorites.includes(e.id)) &&
    (!term || normalize([e.title_ru, e.arabic, e.translit_ru, e.russian, ...(e.refs ?? [])].join(' ')).includes(term)));

  function open(entry: DuaEntry) {
    setOpenId(entry.id);
    setLastRead(entry.id);
    try { localStorage.setItem('dua.lastRead', entry.id); } catch { /* До закрытия вкладки. */ }
  }

  function toggleFavorite(id: string) {
    const ids = toggleDuaFavorite(favorites, id);
    setFavorites(ids);
    if (mine && id === openId) setOpenId(null);
    try { localStorage.setItem('dua.list', JSON.stringify(ids)); } catch { /* До закрытия вкладки. */ }
  }

  const index = filtered.findIndex(e => e.id === openId);
  const selected = filtered[index];
  const typography = (
        <AzkarTypographySettings
          dua
          showArabic={prefs.showArabic}
          setShowArabic={v => { writeDuaPref('showArabic', v); reloadPrefs(); }}
          showRussian={prefs.showRussian}
          setShowRussian={v => { writeDuaPref('showRussian', v); reloadPrefs(); }}
          showTranslit={prefs.showTranslit}
          setShowTranslit={v => { writeDuaPref('showTranslit', v); reloadPrefs(); }}
          arabicScale={prefs.arabicScale}
          setArabicScale={v => { writeDuaScale('arabicScale', v); reloadPrefs(); }}
          russianScale={prefs.russianScale}
          setRussianScale={v => { writeDuaScale('russianScale', v); reloadPrefs(); }}
          translitScale={prefs.translitScale}
          setTranslitScale={v => { writeDuaScale('translitScale', v); reloadPrefs(); }}
          arabicFont={prefs.arabicFont}
          setArabicFont={(v: AzkarFontId) => { writeDuaFont(v); reloadPrefs(); }}
          russianFont={prefs.russianFont}
          setRussianFont={(v: LatinFontId) => { writeDuaLatinFont('russianFont', v); reloadPrefs(); }}
          translitFont={prefs.translitFont}
          setTranslitFont={(v: LatinFontId) => { writeDuaLatinFont('translitFont', v); reloadPrefs(); }}
          onClose={() => setTypographyOpen(false)}
        />
  );

  return (
    <ReadingHome>
      {themeOpen && (
        <ThemeSettings
          theme={theme} setTheme={setTheme}
          onClose={() => setThemeOpen(false)}
          anchorEl={themeBtnRef.current}
        />
      )}

      {typographyOpen && typography}


      <header className="home-header">
        <h1>Дуа</h1>
        <button className="home-tool" style={GLASS_BLUR} ref={typographyBtnRef} aria-label="Текст и шрифты"
          onClick={() => { setTypographyOpen(v => !v); setThemeOpen(false); }}>
          <Typography size={19} />
        </button>
        <button className="home-tool" style={GLASS_BLUR} ref={themeBtnRef} aria-label="Оформление"
          onClick={() => { setThemeOpen(v => !v); setTypographyOpen(false); }}>
          <Appearance size={19} />
        </button>
      </header>

      {!data && <Skeleton />}
      {data && !total && <EmptyAll theme={theme} />}
      {cover && !term && (
        <ReadingCover label={saved ? 'Вы остановились' : 'Дуа из Корана'}
          title={cover.title_ru} subtitle={cover.refs?.join(' · ') ?? ''}
          action={saved ? 'Продолжить' : 'Начать чтение'}
          onClick={() => { setMine(false); open(cover); }}>
          <Arch image="dua" />
        </ReadingCover>
      )}
      {data && total > 0 && (
        <>
          <div className="home-search">
            <Search size={19} />
            <input type="text" enterKeyHint="search" placeholder="Поиск по сборнику" aria-label="Поиск по сборнику"
              value={query} onChange={e => { setQuery(e.target.value); setOpenId(null); }} />
            {query && <button className="home-clear" aria-label="Очистить" onClick={() => { setQuery(''); setOpenId(null); }}>
              <Close size={17} /><HitArea />
            </button>}
          </div>
          <div className="home-sort" role="group" aria-label="Списки дуа">
            <button aria-pressed={!mine} onClick={() => { setMine(false); setOpenId(null); }}>Все дуа</button>
            <button aria-pressed={mine} onClick={() => { setMine(true); setOpenId(null); }}>Мой список</button>
            <span>{filtered.length} дуа</span>
          </div>
          {data.categories.length > 1 && (
            <CategoryChips data={data} value={category} onChange={id => { setCategory(id); setOpenId(null); }} />
          )}
          {!filtered.length && <p className="home-secondary" role="status">
            {term || !mine ? 'Ничего не найдено'
              : 'Нажмите на сердце рядом с дуа, чтобы добавить его в свой список.'}
          </p>}
          {filtered.map((e, i) => {
            const active = openId === e.id;
            const favorite = favorites.includes(e.id);
            return (
              <div key={e.id} className="dua-item">
                <div className="home-row">
                  <button className="home-read" aria-expanded={active}
                    onClick={() => active ? setOpenId(null) : open(e)}>
                    <span className="home-number">{String(i + 1).padStart(2, '0')}</span>
                    <span className="home-name">{e.title_ru}<small>{e.refs?.join(' · ')}</small></span>
                  </button>
                  <button className="dua-heart" aria-pressed={favorite}
                    aria-label={`${favorite ? 'Убрать из моего списка' : 'Добавить в мой список'}: ${e.title_ru}`}
                    onClick={() => toggleFavorite(e.id)}>
                    <TabDua size={22} isFilled={favorite} />
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}
      {selected && <DuaCard entry={selected} previous={filtered[index-1]} next={filtered[index+1]} favorite={favorites.includes(selected.id)}
        onFavorite={() => toggleFavorite(selected.id)} onClose={() => setOpenId(null)}
        onText={() => setTypographyOpen(true)} onTheme={() => setThemeOpen(true)}
        onStep={step => { if (filtered[index + step]) open(filtered[index + step]); }}
        prefs={prefs} count={counts[selected.id] ?? 0} onCount={() => inc(selected.id)}
        onResetCount={() => reset(selected.id)} />}
    </ReadingHome>
  );
}
function CategoryChips({ data, value, onChange }: {
  data: DuaData;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  const chips: { id: string | null; label: string }[] = [
    { id: null, label: 'Все' },
    ...data.categories
      .filter(c => (data.by_category[c.id] ?? 0) > 0)
      .map(c => ({ id: c.id as string | null, label: c.title_ru })),
  ];

  return (
    <div
      style={{
        display: 'flex', gap: 'var(--space-snug)',
        overflowX: 'auto', overflowY: 'hidden',
        padding: '0 var(--space-hair) var(--space-margin)',
        // Полосу прокрутки не показываем: лента короткая, и её
        // продолжение видно по обрезанному краю.
        scrollbarWidth: 'none',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {chips.map(c => {
        const on = c.id === value;
        return (
          <button
            key={c.id ?? 'all'}
            onClick={() => onChange(c.id)}
            style={{
              flexShrink: 0, minHeight: '32px', padding: '0 var(--space-cozy)',
              borderRadius: 'var(--radius-pill)',
              border: `1px solid ${on ? 'var(--text-primary)' : 'var(--hairline)'}`,
              background: on
                ? 'rgb(var(--ink-rgb) / 0.08)'
                : 'transparent',
              color: on ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontFamily: 'inherit', fontSize: 'var(--font-footnote)',
              fontWeight: on ? 'var(--weight-semibold)' : 'var(--weight-regular)',
              cursor: 'pointer', whiteSpace: 'nowrap',
            }}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

function DuaCard({ entry, previous, next, favorite, onFavorite, onClose, onText, onTheme, onStep, prefs, count, onCount, onResetCount }: {
  entry: DuaEntry;
  previous?: DuaEntry;
  next?: DuaEntry;
  favorite: boolean;
  onFavorite: () => void;
  onClose: () => void;
  onText: () => void;
  onTheme: () => void;
  onStep: (step: -1 | 1) => void;
  prefs: DuaPrefs;
  count: number;
  onCount: () => void;
  onResetCount: () => void;
}) {
  const article = useRef<HTMLDivElement>(null);
  usePageSwipe(article, onStep);
  useLayoutEffect(() => {
    article.current?.closest('[data-reading-sheet]')?.scrollTo({top:0,behavior:'instant'});
    setNotice('');
  }, [entry.id]);
  const [translit, setTranslit] = useState(false);
  const [notice, setNotice] = useState('');
  const font = azkarFontConfig(prefs.arabicFont);
  const source = entry.refs?.join(' · ');
  const text = [entry.title_ru, entry.arabic, entry.russian, entry.translit_ru, source].filter(Boolean).join('\n\n');

  async function send(share: boolean) {
    setNotice('');
    try {
      if (share && navigator.share) await navigator.share({text});
      else {
        await navigator.clipboard.writeText(text);
        setNotice('Дуа скопировано');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setNotice('Не удалось отправить текст');
    }
  }

  return <SettingsSheet reader title={entry.title_ru} onClose={onClose}
    readerHeader={close => <div className="dua-meta">
      <button aria-pressed={favorite} aria-label={favorite ? 'Убрать из моего списка' : 'Добавить в мой список'} onClick={onFavorite}>
        <TabDua size={22} isFilled={favorite}/>
      </button>
      <span>{source}</span>
      <div className="reader-tools reader-pane" style={GLASS_BLUR}>
        <button aria-label="Текст и шрифты" onClick={onText}>Аа</button>
        <button aria-label="Оформление" onClick={onTheme}><Appearance size={19}/></button>
      </div>
      <button style={GLASS_BLUR} aria-label="Закрыть" onClick={close}><Close size={18}/></button>
    </div>}>
    <div ref={article} className="dua-deck">
      {previous && renderDua(previous, -1)}
      {renderDua(entry, 0)}
      {next && renderDua(next, 1)}
    </div>
  </SettingsSheet>;

  function renderDua(entry: DuaEntry, side: number) {
    const repeat = entry.repeat && entry.repeat > 1 ? entry.repeat : null;
    const russian = prefs.showRussian && entry.russian;
    const pronunciation = prefs.showTranslit && entry.translit_ru;
    const showPronunciation = pronunciation && (translit || !russian);

    return <article key={entry.id} className="dua-page" aria-current={!side || undefined}
      ref={node => { if (node) node.inert = !!side; }}
      aria-hidden={!!side} style={side ? {left:side * 100 + '%'} : undefined}>
      <h2>{entry.title_ru}</h2>
      {prefs.showArabic && <div lang="ar" dir="rtl" style={{
        fontFamily:font.stack, fontSize:30 * font.sizeMul * prefs.arabicScale, lineHeight:Math.max(font.lineHeight, 1.95)
      }}>{entry.arabic}</div>}
      {repeat && <TasbihPill current={side ? 0 : count} target={repeat} onTap={onCount} onReset={onResetCount}/>}
      {russian && pronunciation && <div className="dua-tabs">
        <button aria-pressed={!showPronunciation} onClick={() => setTranslit(false)}>Перевод</button>
        <button aria-pressed={!!showPronunciation} onClick={() => setTranslit(true)}>Транскрипция</button>
      </div>}
      <div className="dua-copy">
        {([['russian',russian,!!showPronunciation],['translit',pronunciation,!showPronunciation]] as const)
          .map(([lang,body,hidden]) => {
            if (!body) return null;
            const face = prefs[`${lang}Font`];
            return <p key={lang} aria-hidden={hidden} style={{
              fontFamily:latinStack(face), fontWeight:latinWeight(face),
              fontSize:18 * prefs[`${lang}Scale`] + latinSizeBump(face),
            }}>{body}</p>;
          })}
      </div>
      {!side && <>
        {notice && <small role="status">{notice}</small>}
        <footer>
          <button aria-label="Копировать" onClick={() => send(false)}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M8 8h13v13H8zM4 16H3V3h13v1"/></svg>
          </button>
          <button aria-label="Поделиться" onClick={() => send(true)}>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 15V2m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/></svg>
          </button>
        </footer>
      </>}
    </article>;
  }
}

function Rosette({ size = 76 }: { size?: number }) {
  const petals = Array.from({ length: 8 }, (_, i) => (i * 360) / 8);
  return (
    // Розетка — не иконка интерфейса, а орнамент пустого состояния, и
    // она остаётся в своей сетке 100×100: восемь лепестков через 45°
    // на 24 единицах округлились бы до заметно разной ширины, и
    // симметрия — единственное, ради чего фигура тут стоит, — сломалась
    // бы.  С набором её роднят правила, а не размер поля: одна толщина
    // на все линии (было 1.1 у лепестков и колец), одна прозрачность на
    // всю фигуру (было три разных — 0.5 / 0.75 / 0.5, из-за чего кольцо
    // выглядело обводкой другого веса), заливка только у сердцевины —
    // по тому же правилу «метка-указатель», что у компаса и цветка.
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden>
      <g
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        opacity="0.55"
      >
        {petals.map(a => (
          <ellipse
            key={a}
            cx="50" cy="27" rx="10.5" ry="20"
            transform={`rotate(${a} 50 50)`}
          />
        ))}
        <circle cx="50" cy="50" r="12" />
        <circle cx="50" cy="50" r="3" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

function EmptyAll({ theme }: { theme: Theme }) {
  return (
    <EmptyShell theme={theme}
      title="Тексты готовятся"
      text="Раздел собран и ждёт наполнения. Дуа переносятся из проверенного источника дословно, поэтому добавляются вручную, а не берутся откуда придётся."
    />
  );
}

function EmptyShell({ theme, title, text, action }: {
  theme: Theme;
  title: string;
  text: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      textAlign: 'center', padding: '44px 20px 40px',
      animation: 'card-in 0.4s cubic-bezier(0.22,1,0.36,1) both',
    }}>
      <span style={{
        color: 'var(--text-tertiary)', marginBottom: 'var(--space-section)',
      }}>
        {theme === 'velvet' ? <Arch image="dua" /> : <Rosette />}
      </span>
      <p className="display-serif" style={{
        margin: 0, fontSize: 'var(--font-title2)',
        lineHeight: 'var(--leading-title2)', fontWeight: 'var(--weight-regular)',
        color: 'var(--text-primary)', letterSpacing: '-0.015em',
      }}>
        {title}
      </p>
      <p style={{
        margin: 'var(--space-cozy) 0 0', maxWidth: '33ch',
        fontSize: 'var(--font-footnote)', lineHeight: 'var(--leading-footnote)',
        color: 'var(--text-tertiary)',
      }}>
        {text}
      </p>
      {action && (
        <button
          onClick={action.onClick}
          style={{
            marginTop: 'var(--space-section)', minHeight: 'var(--hit-min)',
            padding: '0 var(--space-margin)',
            borderRadius: 'var(--radius-control)', border: '1px solid var(--hairline)',
            background: 'rgb(var(--ink-rgb) / 0.05)',
            color: 'var(--text-primary)', cursor: 'pointer',
            fontFamily: 'inherit', fontSize: 'var(--font-subhead)',
            fontWeight: 'var(--weight-regular)',
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Заглушка повторяет геометрию карточки, чтобы при подмене не прыгало. */
function Skeleton() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--space-margin)' }} aria-hidden>
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="skeleton"
          style={{ height: '212px', borderRadius: 'var(--radius-card)' }}
        />
      ))}
    </div>
  );
}
