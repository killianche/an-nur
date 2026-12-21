import { useState } from 'react';
import { SettingsSheet } from './ReadingSettings';
import { ChevronRight } from './icons';
import { AZKAR_FONTS, type AzkarFontId } from '../lib/azkarFonts';
import { LATIN_FONTS, SCALE_OPTIONS, type LatinFontId } from '../lib/typography';

export type AzkarTypographyProps = {
  showArabic: boolean;
  setShowArabic: (v: boolean) => void;
  showRussian: boolean;
  setShowRussian: (v: boolean) => void;
  showTranslit: boolean;
  setShowTranslit: (v: boolean) => void;

  arabicScale: number;
  setArabicScale: (v: number) => void;
  russianScale: number;
  setRussianScale: (v: number) => void;
  translitScale: number;
  setTranslitScale: (v: number) => void;

  arabicFont: AzkarFontId;
  setArabicFont: (v: AzkarFontId) => void;
  russianFont: LatinFontId;
  setRussianFont: (v: LatinFontId) => void;
  translitFont: LatinFontId;
  setTranslitFont: (v: LatinFontId) => void;

  onClose: () => void;
  dua?: boolean;
};

export function AzkarTypographySettings(p: AzkarTypographyProps) {
  const [index, setIndex] = useState<number>();
  const [all, setAll] = useState(false);
  const languages = [
    { name:'Арабский текст', mark:'ع', visible:p.showArabic, toggle:p.setShowArabic,
      scale:p.arabicScale, resize:p.setArabicScale, font:p.arabicFont, fonts:AZKAR_FONTS },
    { name:'Русский перевод', mark:'Яя', visible:p.showRussian, toggle:p.setShowRussian,
      scale:p.russianScale, resize:p.setRussianScale, font:p.russianFont, fonts:LATIN_FONTS },
    { name:'Транскрипция', mark:'Аа', visible:p.showTranslit, toggle:p.setShowTranslit,
      scale:p.translitScale, resize:p.setTranslitScale, font:p.translitFont, fonts:LATIN_FONTS },
  ];
  const select = (next?: number) => { setIndex(next); setAll(false); };
  const item = index === undefined ? undefined : languages[index];
  const label = (name?: string) => name?.replace(/ (Regular|SemiBold)$/,'');
  return <SettingsSheet reader title={item?.name ?? 'Текст'} onClose={p.onClose}
    onPrevious={item ? () => select() : undefined}>
    {index === undefined || !item ? <div className="reader-box">
      {languages.map((lang,i) => <button className="lang-row" key={lang.name} onClick={() => select(i)}>
        <span className="letter">{lang.mark}</span>
        <span><strong>{lang.name}</strong><small>{lang.visible ?
          label(lang.fonts.find(f => f.id === lang.font)?.label) + ' · ' + Math.round(100 * lang.scale) + '%' : 'Скрыто'}</small></span>
        <ChevronRight size={17}/>
      </button>)}
    </div> : <div key={index} className="type-controls">
      <button className="reader-box auto-row" role="switch" aria-checked={item.visible}
        disabled={item.visible && languages.filter(l => l.visible).length === 1}
        onClick={() => item.toggle(!item.visible)}>
        Показывать<span className="reader-switch"/>
      </button>
      <div><strong>Размер текста</strong><output>{Math.round(item.scale * 100)}%</output></div>
      <label><span>{index === 0 ? 'ع' : 'А'}</span>
        <input type="range" aria-label="Размер текста" min={0} max={SCALE_OPTIONS.length - 1}
          value={SCALE_OPTIONS.findIndex(s => s.value === item.scale)}
          onChange={e => item.resize(SCALE_OPTIONS[e.currentTarget.valueAsNumber].value)}/>
        <span>{index === 0 ? 'ع' : 'А'}</span>
      </label>
      <div><strong>Шрифт</strong>{item.fonts.length > 3 &&
        <button onClick={() => setAll(!all)}>{all ? 'Свернуть' : 'Все'} <ChevronRight size={15}/></button>}</div>
      <div className="font-tiles">
        {index === 0 ? AZKAR_FONTS.map(f =>
          <button key={f.id} aria-pressed={f.id === p.arabicFont} onClick={() => p.setArabicFont(f.id)}>
            <span style={{fontFamily:f.stack}}>ع</span>{label(f.label)}
          </button>) : LATIN_FONTS.map((f,i) => !all && i >= 3 && item.font !== f.id ? null :
          <button key={f.id} aria-pressed={f.id === item.font} onClick={() => (index === 1 ? p.setRussianFont : p.setTranslitFont)(f.id)}>
            <span style={{fontFamily:f.stack,fontWeight:f.weight}}>Аа</span>{label(f.label)}
          </button>)}
      </div>
      <div className="type-foot">
        <button onClick={() => {
          item.resize(index === 2 ? .85 : 1);
          if (index === 0) p.setArabicFont(p.dua ? 'noto-naskh-semibold' : 'kfgqpc-v22');
          else if (index === 1) p.setRussianFont(p.dua ? 'garamond' : 'inter-regular');
          else p.setTranslitFont('inter-regular');
        }}>↺ По умолчанию</button>
        <button onClick={() => select((index+1)%3)}>{languages[(index+1)%3].name}<ChevronRight size={15}/></button>
      </div>
    </div>}
  </SettingsSheet>;
}
