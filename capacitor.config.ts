import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor — нативная обёртка веб-приложения.
 *
 * Сборка:
 *   npm run sync            # build + cap sync (обновить обе платформы)
 *   npx cap open ios        # Xcode
 *   npx cap open android    # Android Studio
 *
 * webDir: 'dist' — Capacitor берёт ровно вывод vite build.
 */
const config: CapacitorConfig = {
  // ВНИМАНИЕ: appId после первой публикации в сторах не меняется.
  // Значение временное — подтвердить у владельца до первого релиза.
  appId: 'ru.annur.quran',
  appName: 'an-Nur',
  webDir: 'dist',
  server: {
    // Без этого Android грузит WebView по http://, что блокирует
    // mixed-content и ломает MediaSession.
    androidScheme: 'https',
  },
  ios: {
    // contentInset='never': WebView занимает весь экран, включая
    // область под чёлкой и домашним индикатором, а отступы делает сама
    // страница через env(safe-area-inset-*).
    //
    // Было 'always' — и отступ считался дважды: Capacitor сдвигал
    // вьюшку под статус-бар, а вёрстка сверху добавляла ещё
    // env(safe-area-inset-top).  На экране это выглядело как лишние
    // ~60 pt пустоты над заголовком.  Один источник истины надёжнее:
    // теперь safe-area знает только CSS.
    contentInset: 'never',
    backgroundColor: '#d8edff',
  },
  android: {
    backgroundColor: '#d8edff',
  },
  plugins: {
    LocalNotifications: {
      sound: 'prayer_reminder.wav',
      iconColor: '#9B7B2F',
      presentationOptions: ['sound', 'banner', 'list'],
    },
    SplashScreen: {
      // Hand off to the themed first frame as soon as it paints.
      // This deadline only applies if JS fails before that handoff.
      launchShowDuration: 3000,
      launchAutoHide: true,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      // Тон статус-бара синхронится с темой в App.tsx через
      // StatusBar.setStyle().  При первом запуске фон светлый.
      style: 'LIGHT',
      backgroundColor: '#d8edff',
    },
  },
};

export default config;
