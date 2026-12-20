import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { usableHeading } from '../lib/qiblaDirection';
import type { Place } from '../lib/location';

type Sample = { lat: number; lon: number; radius: number } | { heading: number; accuracy: number } | { error: string };
const compass = registerPlugin<{
  start(): Promise<void>;
  stop(): Promise<void>;
  addListener(event: 'reading', listener: (data: Sample) => void): Promise<PluginListenerHandle>;
}>('QiblaCompass');
const native = Capacitor.getPlatform() === 'ios';
const rotation = () => screen.orientation?.angle ?? window.orientation ?? 0;

export function useQibla() {
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(!document.hidden);
  const [angle, setAngle] = useState(rotation);
  const [fix, setFix] = useState<(Place & {radius: number}) | null>(null);
  const [course, setCourse] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [quality, setQuality] = useState('');
  const [permission, setPermission] = useState<Promise<string>>();
  const start = () => {
    if (!native) {
      const ctor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
      setPermission(ctor?.requestPermission?.().catch(() => 'denied') ?? Promise.resolve('granted'));
    }
    setAttempt(v => v + 1);
  };
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    const rotate = () => setAngle(rotation());
    document.addEventListener('visibilitychange', change);
    window.addEventListener('orientationchange', rotate);
    screen.orientation?.addEventListener('change', rotate);
    return () => {
      document.removeEventListener('visibilitychange', change);
      window.removeEventListener('orientationchange', rotate);
      screen.orientation?.removeEventListener('change', rotate);
    };
  }, []);
  useEffect(() => {
    setFix(null); setCourse(null); setQuality(''); setError('');
    if (!attempt || !visible) return;
    let closed = false;
    let listener: PluginListenerHandle | undefined;
    let watch: number | undefined;
    let received = false;
    const timer = window.setTimeout(() => {
      if (!closed && !received) setQuality('Нет данных компаса. Проверьте разрешения.');
    }, 15000);
    const update = (s: Sample) => {
      if (closed) return;
      if ('error' in s) {
        setError(s.error === 'denied' ? 'Разрешите доступ к геопозиции в настройках.' :
          s.error === 'compass' ? 'Нет доступа к компасу.' : 'Не удалось определить местоположение.');
        if (s.error !== 'compass') setFix(null);
        setCourse(null);
      } else if ('lat' in s) {
        setFix({ lat: s.lat, lon: s.lon, radius: s.radius, name: 'Моё местоположение', source: 'gps' });
        setError('');
      } else {
        received = true;
        const valid = usableHeading(s.heading, s.accuracy);
        setQuality(valid ? '' : 'Низкая точность. Отойдите от металла и магнитов.');
        setCourse(valid ? s.heading : null);
      }
    };
    const orient = (event: Event) => {
      const e = event as DeviceOrientationEvent & {webkitCompassHeading?: number; webkitCompassAccuracy?: number};
      if (typeof e.webkitCompassHeading === 'number') {
        update({heading:e.webkitCompassHeading, accuracy:e.webkitCompassAccuracy ?? 0});
      } else if (e.absolute && e.alpha != null) {
        update({heading:(360 - e.alpha) % 360, accuracy:0});
      }
    };
    if (native) {
      void compass.addListener('reading', update).then(async handle => {
        if (closed) return handle.remove();
        listener = handle;
        await compass.start();
      }).catch(() => update({error:'compass'}));
    } else {
      if (navigator.geolocation) {
        watch = navigator.geolocation.watchPosition(({coords:c}) => update({lat:c.latitude, lon:c.longitude, radius:c.accuracy}),
          e => update({error:e.code === 1 ? 'denied' : 'unavailable'}),
          {enableHighAccuracy:true, maximumAge:10000, timeout:15000});
      } else update({error:'unavailable'});
      void permission?.then(p => {
        if (closed) return;
        if (p !== 'granted') { received = true; setQuality('Разрешите доступ к компасу.'); return; }
        window.addEventListener('deviceorientationabsolute', orient);
        window.addEventListener('deviceorientation', orient);
      });
    }
    return () => {
      closed = true;
      clearTimeout(timer);
      if (listener) { void listener.remove(); void compass.stop().catch(() => {}); }
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      window.removeEventListener('deviceorientationabsolute', orient);
      window.removeEventListener('deviceorientation', orient);
    };
  }, [attempt, visible, permission]);
  return {start, stop: () => setAttempt(0), active: !!attempt, fix, course, angle, warning:error || quality, native};
}
