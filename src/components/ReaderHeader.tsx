import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react';
import { BookOpen, ChevronLeft, More, Appearance } from './icons';
import { GLASS_BLUR } from '../lib/glass';
import './reader.css';

type Props = {
  title: string;
  subtitle?: string;
  visible?: boolean;
  onBack: () => void;
  bookLabel?: string;
  onBook?: () => void;
  onText: () => void;
  onListen?: () => void;
  active?: 'text' | 'listen';
  onTheme?: () => void;
  menu?: ReactNode;
};

export function ReaderHeader({title, subtitle, visible = true, onBack, onBook, bookLabel, onText, onListen, active, onTheme, menu}: Props) {
  const [more, setMore] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const scroll = (e?: Event) => {
      const target = e?.target;
      if (target instanceof HTMLElement && !target.matches('[data-azkar-card][aria-current]')) return;
      // A revisited azkar card may already be scrolled. Its scroll event
      // fired on the earlier visit, so read it once on a page change.
      const card = !e ? ref.current?.parentElement?.querySelector('[data-azkar-card][aria-current]') : null;
      setScrolled((target instanceof HTMLElement ? target.scrollTop : card?.scrollTop ?? window.scrollY) > 12);
    };
    scroll();
    document.addEventListener('scroll', scroll, true);
    return () => document.removeEventListener('scroll', scroll, true);
  }, [subtitle]);
  useEffect(() => {
    if (!more) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setMore(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMore(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [more]);
  return <header ref={ref} className="reader-head" data-compact={scrolled && !active}
    data-azkar={!onListen} aria-hidden={!visible} onClick={() => setMore(false)}>
    <button className="reader-pane" style={GLASS_BLUR} aria-label="Назад" onClick={onBack}><ChevronLeft size={21}/></button>
    <div className="reader-title">{title}{subtitle && <small>{subtitle}</small>}</div>
    <div className="reader-tools reader-pane" style={GLASS_BLUR}>
      {onBook && <button aria-label={bookLabel ?? 'Читать страницами мусхафа'} onClick={onBook}><BookOpen size={21}/></button>}
      <button aria-label="Текст и шрифты" aria-pressed={active==='text'} onClick={onText}>Аа</button>
      {onTheme && <button aria-label="Оформление" onClick={onTheme}><Appearance size={20}/></button>}
      {onListen && <button aria-label="Прослушивание" aria-pressed={active==='listen'} onClick={onListen}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 10v4m5-9v14m5-17v20m5-16v12m5-8v4"/></svg>
      </button>}
      {menu && <button aria-label="Ещё" aria-expanded={more} onClick={e => {e.stopPropagation();setMore(!more);}}><More size={22} style={{fill:"currentColor"}}/></button>}
    </div>
    {menu && <div aria-hidden={!more} role="group" aria-label="Дополнительно" className="reader-menu reader-pane" style={GLASS_BLUR}>
      {menu}
    </div>}
  </header>;
}
