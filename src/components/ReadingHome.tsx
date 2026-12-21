import type { ReactNode } from 'react';
import { ChevronRight } from './icons';
import { TAB_BAR_HEIGHT } from './TabBar';
import './readingHome.css';

export function ReadingHome({ children, prayer = false }: { children: ReactNode; prayer?: boolean }) {
  return (
    <div className={prayer ? 'reading-home prayer-home' : 'reading-home'} style={{
      paddingBottom: `calc(${TAB_BAR_HEIGHT}px + 24px + var(--mini-player-space, 0px) + env(safe-area-inset-bottom))`,
    }}>
      {children}
    </div>
  );
}

export function Arch({ image }: { image: 'quran' | 'morning' | 'evening' | 'tasbih' | 'dua' }) {
  return <span className={`home-arch home-arch-${image}`} aria-hidden="true">
    {(image !== 'morning' && image !== 'evening') && <img src={`/arches/${image === 'quran' ? 'morning' : image}.svg`} alt="" />}
  </span>;
}

export function ReadingCover({ label, title, subtitle, action, onClick, children }: {
  label: string;
  title: string;
  subtitle: string;
  action: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="home-cover" onClick={onClick}>
      <span className="home-copy">
        <span className="home-label">{label}</span>
        <span className="home-heading">{title}</span>
        <span className="home-secondary">{subtitle}</span>
        <span className="home-action">{action} <ChevronRight size={14} /></span>
      </span>
      {children}
    </button>
  );
}
