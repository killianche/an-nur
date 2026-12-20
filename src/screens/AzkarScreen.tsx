import { GLASS_BLUR } from '../lib/glass';
import { useEffect, useRef, useState } from 'react';
import type { Theme } from '../hooks/useTheme';
import { Appearance, ChevronRight } from '../components/icons';
import { ThemeSettings } from '../components/ReadingSettings';
import { Arch, ReadingCover, ReadingHome } from '../components/ReadingHome';
import { completed, useAzkarDay } from '../hooks/useAzkarDay';
import { cachedAzkarData, loadAzkarData, type AzkarCategoryId, type AzkarData } from '../lib/azkar';

type Props = {
  theme: Theme;
  setTheme: (t: Theme) => void;
  // onBack убран: возврат к Корану — это переключение вкладки в
  // нижней панели, отдельная ссылка в шапке была бы вторым путём.
  onOpenTasbih: () => void;
  onOpenCategory: (category: AzkarCategoryId, resume?: boolean) => void;
};

/** Склонение слова «азкар». */
function azkarWord(n: number): string {
  const two = n % 100, one = n % 10;
  if (two >= 11 && two <= 14) return 'азкаров';
  if (one === 1) return 'азкар';
  if (one >= 2 && one <= 4) return 'азкара';
  return 'азкаров';
}

export function AzkarScreen({ theme, setTheme, onOpenCategory, onOpenTasbih }: Props) {
  const [data, setData] = useState<AzkarData | null>(cachedAzkarData);
  const [error, setError] = useState<string | null>(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const themeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    loadAzkarData()
      .then(d => { if (alive) setData(d); })
      .catch(e => { if (alive) setError(e?.message ?? String(e)); });
    return () => { alive = false; };
  }, []);

  const { counts } = useAzkarDay();
  const groups = data?.categories.flatMap(cat => {
    const entries = data.entries.filter(entry => entry.category === cat.id);
    if (!entries.length) return [];
    const done = entries.filter(entry => completed(entry, counts)).length;
    const started = entries.some(entry => counts[entry.id] > 0);
    return [{ ...cat, total: entries.length, done, started }];
  }) ?? [];
  const done = groups.reduce((n, group) => n + group.done, 0);
  const total = groups.reduce((n, group) => n + group.total, 0);
  const remaining = groups.filter(group => group.done < group.total);
  const next = remaining.find(group => group.started) ?? remaining[0];

  return (
    <ReadingHome>
      {themeOpen && (
        <ThemeSettings theme={theme} setTheme={setTheme}
          onClose={() => setThemeOpen(false)} anchorEl={themeBtnRef.current} />
      )}
      <header className="home-header">
        <h1>Азкары</h1>
        <button className="home-tool" style={GLASS_BLUR} ref={themeBtnRef} aria-label="Оформление"
          onClick={() => setThemeOpen(v => !v)}>
          <Appearance size={19} />
        </button>
      </header>
      {!data && !error && <p role="status">Загружаем азкары…</p>}
      {error && <p role="alert">Не удалось загрузить азкары. {error}</p>}
      {data && (
        <div className="azkar-home">
          {total > 0 ? (
            <ReadingCover label="Сегодня" title="Ваш день"
              subtitle={`Прочитано ${done} ${azkarWord(done)}`}
              action={!next ? 'Перечитать' : done || next.started ? 'Продолжить' : 'Начать'}
              onClick={() => onOpenCategory((next ?? groups[0]).id, !!next)}>
              <svg className="home-ring" viewBox="0 0 128 128" role="img" aria-label={`${done} из ${total}`}>
                <circle cx="64" cy="64" r="54" fill="none" stroke="var(--home-soft)" strokeWidth="6" />
                {done > 0 && <circle cx="64" cy="64" r="54" fill="none" stroke="var(--home-frame)"
                  strokeWidth="6" pathLength="100" strokeDasharray={`${100 * done / total} 100`}
                  strokeLinecap="round" transform="rotate(-90 64 64)" />}
                <text x="64" y="67" textAnchor="middle">{done}</text>
                <text x="64" y="85" textAnchor="middle">из {total}</text>
              </svg>
            </ReadingCover>
          ) : <p>Пока нет азкаров.</p>}
          {groups.map(group => (
            <button key={group.id} className="home-category" onClick={() => onOpenCategory(group.id)}>
              <Arch image={group.id === 'evening' ? 'evening' : 'morning'} />
              <span>
                <span className="home-category-title">{group.title_ru}</span>
                <span className="home-secondary">
                  {group.done ? `${group.done} из ${group.total} прочитано` : `${group.total} ${azkarWord(group.total)}`}
                </span>
                {group.done > 0 && <span className="home-meter">
                  <span style={{ width: `${group.done * 100 / group.total}%` }} />
                </span>}
              </span>
              <span className="home-arrow"><ChevronRight size={17} /></span>
            </button>
          ))}
        </div>
      )}
      <button className="home-category" onClick={onOpenTasbih}>
        <Arch image="tasbih" />
        <span>
          <span className="home-category-title">Тасбих</span>
          <span className="home-secondary">Счётчик зикра</span>
        </span>
        <span className="home-arrow"><ChevronRight size={17} /></span>
      </button>
    </ReadingHome>
  );
}
