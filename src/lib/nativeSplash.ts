import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import '../styles/launch.css';
import { illustration } from './themeArt';
import { ALL_THEMES, FIRST_RUN_DEFAULT, type Theme } from '../hooks/useTheme';

// One clock for the whole themed screen, including the exit. The system
// launch screen is only a bridge until the first local frame is ready.
const DURATION = 1000;
const EXIT = 180;
let started = false;

export function showLaunchScreen() {
  const native = Capacitor.isNativePlatform();
  const standalone = matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone;
  if (started || !(native || standalone)) return;
  started = true;

  const cover = document.createElement('div');
  cover.id = 'app-launch';
  const theme = document.documentElement.dataset.theme as Theme;
  cover.style.setProperty('--art', illustration(ALL_THEMES.includes(theme) ? theme : FIRST_RUN_DEFAULT, 'launch'));
  cover.setAttribute('aria-hidden', 'true');
  const mark = document.createElement('div');
  mark.className = 'launch-mark';
  mark.textContent = 'an-Nur';
  cover.append(mark);
  document.body.append(cover);

  const remove = () => cover.remove();
  // Also let an error boundary be seen if the web view never paints.
  const backup = window.setTimeout(remove, 4000);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!cover.isConnected) return;
    window.clearTimeout(backup);
    if (native) void SplashScreen.hide({ fadeOutDuration: 0 }).catch(() => {});
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      window.setTimeout(() => cover.classList.add('leaving'), DURATION - EXIT);
    }
    window.setTimeout(remove, DURATION);
  }));
}
