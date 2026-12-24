import { illustration } from '../lib/themeArt';
import { useState, useLayoutEffect } from 'react';

/**
 * Темы хранятся по стабильным идентификаторам.
 *
 *   light   — белая бумага, чёрные чернила
 *   mushaf  — та же белая, но с фактурой настоящей бумаги («Бумага»)
 *   dark    — мягкий графит #1a1a1c
 *   aurora  — светло-бежевое поле с редкой сеткой точек
 *   aurora2 — чёрная канва + зелёное свечение, растекающееся из центра
 *
 * В QuranIng было двенадцать тем и одиннадцать пресетов поверх них,
 * плюс бумажные паттерны и фото-обои.  Здесь модель плоская: id темы
 * это и есть всё её состояние.  `themeMode` сохранён отдельной
 * функцией, потому что весь остальной код рассуждает в терминах
 * «светлая / тёмная / космос», а не конкретных id — и когда/если тем
 * снова станет больше, менять придётся только эту функцию.
 */

export type ThemeMode = 'light' | 'dark' | 'cosmic';

export type Theme = 'light' | 'mushaf' | 'dark' | 'aurora' | 'aurora2' | 'cosmos' | 'mist' | 'medina' | 'lapis'
  | 'noor' | 'pixels' | 'minaret' | 'velvet' | 'tawaf' | 'qalam' | 'palm';

export const ALL_THEMES: Theme[] = ['light', 'mushaf', 'aurora', 'dark', 'aurora2', 'cosmos', 'noor', 'pixels', 'minaret', 'velvet', 'medina', 'lapis', 'mist', 'tawaf', 'qalam', 'palm'];

export const THEME_LABELS: Record<Theme, string> = {
  light:  'Светлая',
  // Название поменяли на «Бумага» по решению владельца: слово точнее
  // описывает, что тема даёт (фактура листа), и снимает путаницу с
  // одноимённым вариантом арабского шрифта в настройках текста.
  // Идентификатор остался `mushaf` намеренно — он записан в
  // localStorage у всех, кто уже выбирал эту тему, и переименование
  // сбросило бы их выбор на дефолт.
  mushaf: 'Бумага',
  dark:   'Тёмная',
  // Внутренний id оставлен прежним: сохранённый выбор пользователей
  // автоматически получает новый фон, без сброса настроек при обновлении.
  aurora: 'Бежевая',
  aurora2: 'Аврора 2',
  // Звёздное небо. Тема существовала до 09.08.2026, потом её убрали вместе
  // с летящими звёздами; владелец попросил вернуть 07.09.2026 — отдельной
  // темой, чтобы у тех, кто выбрал «Тёмную» ради спокойного фона, ничего не
  // изменилось само.
  cosmos: 'Космос',
  noor: 'Нур',
  pixels: 'Пиксели',
  minaret: 'Минарет',
  velvet: 'Бархат',
  mist: 'Туман',
  medina: 'Медина',
  lapis: 'Лазурь',
  tawaf: 'Таваф',
  qalam: 'Калам',
  palm: 'Пальма',
};

export const FIRST_RUN_DEFAULT: Theme = 'velvet';

const STORAGE_KEY = 'theme';

/**
 * Миграция сохранённых значений из QuranIng: там id темы был вида
 * `light-ivory` / `dark-velvet` / `cosmic-night`.  Сводим всё
 * семейство к одной из трёх новых тем по префиксу, чтобы человек,
 * открывший приложение поверх старого localStorage, не улетел на
 * дефолт и не потерял «светлая была светлой».
 */
// ⚠️ Эта же логика продублирована инлайн-скриптом в index.html: тему надо
// поставить ДО первого кадра, а к тому моменту модуль ещё не выполнен.
// Меняешь правила миграции здесь — поменяй и там, иначе холодный старт
// даст один кадр не с той темой, и человек увидит вспышку.
function migrateLegacy(v: string): Theme | null {
  if (v.startsWith('cosmic')) return 'aurora2';
  // Кремовые светлые темы QuranIng ближе всего к «Мусхафу».
  if (v === 'light-cream' || v === 'light-ivory') return 'mushaf';
  if (v.startsWith('light'))  return 'light';
  if (v.startsWith('dark'))   return 'dark';
  // Совсем древние значения без префикса.
  if (v === 'parchment' || v === 'sepia') return 'mushaf';
  return null;
}

export function themeMode(t: Theme): ThemeMode {
  if (t === 'aurora2' || t === 'cosmos') return 'cosmic';
  if (t === 'medina' || t === 'pixels' || t === 'velvet' || t === 'minaret' || t === 'palm') return 'dark';
  if (t === 'mushaf' || t === 'aurora' || t === 'mist' || t === 'lapis' || t === 'noor' || t === 'tawaf' || t === 'qalam') return 'light';
  return t;
}

/** Светлая ли тема по существу.  Отдельная функция, потому что
 *  светлых тем несколько и сравнение `t === 'light'` то и дело
 *  оказывалось бы неполным — именно так и появлялись бы баги вида
 *  «на Мусхафе подсветка ведёт себя как на тёмной». */
export function isLightTheme(t: Theme): boolean {
  return themeMode(t) === 'light';
}

function readStoredTheme(): Theme {
  const v = localStorage.getItem(STORAGE_KEY);
  if (!v) return FIRST_RUN_DEFAULT;
  if ((ALL_THEMES as string[]).includes(v)) return v as Theme;
  return migrateLegacy(v) ?? FIRST_RUN_DEFAULT;
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    for (const section of ['quran', 'dua', 'tasbih', 'profile', 'prayer'] as const) {
      root.style.setProperty('--art-' + section, illustration(theme, section));
    }
    const canvas = getComputedStyle(root).getPropertyValue('--canvas').trim();
    if (canvas) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = (t: Theme) => setThemeState(t);
  return { theme, setTheme };
}
