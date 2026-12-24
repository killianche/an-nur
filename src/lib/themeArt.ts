import type { Theme } from '../hooks/useTheme';

type Scene = 'quran' | 'dua' | 'tasbih' | 'profile' | 'prayer' | 'launch';

// Resolve only the active theme. These are packaged locally for offline use.
// The first six themes have square covers, the rest use panoramic artwork.
const squareCovers = new Set<Theme>(['light', 'mushaf', 'aurora', 'dark', 'aurora2', 'cosmos']);

export function illustration(theme: Theme, scene: Scene): string {
  switch (scene) {
    case 'quran':
      return squareCovers.has(theme) ? `url("/themes/covers/${theme}.webp")` : 'var(--scene)';
    case 'prayer':
      return squareCovers.has(theme) ? 'var(--dawn)' : 'var(--scene)';
    case 'profile':
    case 'launch':
      return theme === 'velvet' ? 'var(--velvet-silk)' : `url("/themes/profile/${theme}.webp")`;
    case 'dua':
    case 'tasbih':
      return theme === 'velvet' ? `url("/themes/velvet-${scene}.webp")` : `url("/themes/${scene}/${theme}.webp")`;
  }
}
