import { GLASS_BLUR } from '../lib/glass';
import { useEffect, useRef, useState } from 'react';
import * as adhan from 'adhan';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Appearance, ChevronLeft } from '../components/icons';
import { SettingsSheet, ThemeSettings } from '../components/ReadingSettings';
import type { Theme } from '../hooks/useTheme';
import { useQibla } from '../hooks/useQibla';
import { turnToQibla } from '../lib/qiblaDirection';
import { CITIES, KAABA, distanceKm, readPlace, writePlace } from '../lib/location';
import './qibla.css';

type Props = { theme: Theme; setTheme: (t: Theme) => void; onBack: () => void };

function Dial({heading, turn}: {heading: number; turn: number | null}) {
  return <svg className="q-dial" viewBox="-170 -170 340 340" aria-hidden="true">
    <circle r="156" fill="none" stroke="currentColor" opacity=".2"/>
    <g transform={`rotate(${-heading})`}>
      {Array.from({length:120}, (_,i) => <path key={i} transform={`rotate(${3*i})`}
        d={`M0 -149v${i%10===0?13:i%5===0?9:5}`} stroke={i===0?'var(--q-gold)':'currentColor'}
        opacity={i%10===0?1:.35} strokeWidth={i%10===0?2:1}/>)}
      {['С','В','Ю','З'].map((name,i) => <text key={name} textAnchor="middle" y="5"
        transform={`rotate(${90*i}) translate(0 -119) rotate(${heading-90*i})`}
        fontWeight="600" fontSize="14" fill={i?'currentColor':'var(--q-gold)'}>{name}</text>)}
    </g>
    <circle r="99" stroke="var(--q-gold)" opacity=".35" fill="none"/>
    <circle r="54" fill="var(--q-gold)" opacity=".08"/>
    {turn!==null && <>
      <path d="M-6 -168H6L0 -157Z" fill="var(--q-gold)"/>
      <g transform={`rotate(${turn})`}>
        <path d="M0 -107L-18 -48L0 -57Z" fill="var(--q-gold)"/>
        <path d="M0 -107L18 -48L0 -57Z" fill="var(--q-gold)" opacity=".64"/>
        <path d="M0 59V92" stroke="var(--q-gold)" strokeWidth="2" strokeLinecap="round"/>
        <circle cy="94" r="3" fill="var(--q-gold)"/>
      </g>
    </>}
    <path d="M-27 -19L0 -29L27 -19V19L0 30L-27 19Z" fill="#191a20"/>
    <path d="M-27 -19L0 -9L27 -19L0 -29Z" fill="#52515a"/>
    <path d="M0 -9L27 -19V19L0 30Z" fill="#303038"/>
    <path d="M-27 -11L0 -1L27 -11V-6L0 4L-27 -6Z M6 9L14 6V23L6 26Z" fill="#e5c37d"/>
  </svg>;
}

export function QiblaScreen({ theme, setTheme, onBack }: Props) {
  const [city, setCity] = useState(readPlace);
  const [themeOpen, setThemeOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const sensor = useQibla();
  const place = sensor.fix ?? city;
  const bearing = adhan.Qibla(new adhan.Coordinates(place.lat, place.lon));
  const distance = distanceKm(place, KAABA);
  const near = distance < 2;
  const uncertain = sensor.fix && sensor.fix.radius > distance * 100;
  const heading = sensor.course === null ? 0 : sensor.course + sensor.angle;
  const turn = sensor.fix && sensor.course !== null && !sensor.warning && !near && !uncertain
    ? turnToQibla(bearing, heading) : null;
  const aligned = turn !== null && Math.abs(turn) <= 3;
  const vibrated = useRef(false);
  useEffect(() => {
    if (aligned && !vibrated.current && sensor.native) {
      vibrated.current = true;
      void Haptics.impact({style:ImpactStyle.Light}).catch(() => {});
    }
    if (turn === null || Math.abs(turn) > 8) vibrated.current = false;
  }, [turn, aligned, sensor.native]);
  const status = near ? 'Рядом с Каабой' : turn === null ?
    (sensor.warning || uncertain ? 'Нет точного курса' : sensor.active ? 'Определяем курс…' : 'Направление на Каабу')
    : aligned ? 'Телефон направлен на Каабу' : `Поверните ${turn>0?'вправо':'влево'} на ${Math.round(Math.abs(turn))}°`;
  const warning = sensor.warning || (near ? 'Рядом с Каабой' : uncertain ? 'Уточните геопозицию телефона' : '');
  const start = () => { setPicking(false); sensor.start(); };
  return <main className="q-screen" aria-label="Кибла" data-aligned={aligned}>
    {themeOpen && <ThemeSettings theme={theme} setTheme={setTheme} onClose={() => setThemeOpen(false)} anchorEl={themeBtnRef.current}/>}
    <header>
      <button className="glass-control" style={GLASS_BLUR} aria-label="Назад" onClick={onBack}><ChevronLeft size={21}/></button>
      <button className="glass-control" style={GLASS_BLUR} aria-label="Местоположение" onClick={() => setPicking(true)}>
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
        </svg>
      </button>
      <button className="glass-control" style={GLASS_BLUR} aria-label="Оформление" ref={themeBtnRef} onClick={() => setThemeOpen(true)}><Appearance size={19}/></button>
    </header>
    <div className="q-main" role="img" aria-label={status}>
      <Dial heading={turn === null ? 0 : heading} turn={turn}/>
    </div>
    {turn === null && <div className="q-actions">
      {warning && <div role="status">{warning}</div>}
      {!sensor.active && !near && <div>{city.name} · {Math.round(bearing)%360}° от севера</div>}
      <button className="q-start glass-control" style={GLASS_BLUR} onClick={start}>
        {sensor.active ? (warning ? 'Повторить' : 'Определяем курс…') : 'Включить компас'}
      </button>
    </div>}
    {picking && <SettingsSheet reader title="Местоположение" onClose={() => setPicking(false)}>
      <div className="q-cities">
        <button onClick={start}>Моё место</button>
        {CITIES.map(c => <button key={c.name} onClick={() => {
          sensor.stop();
          const manual = {...c, source:'manual' as const};
          writePlace(manual); setCity(manual); setPicking(false);
        }}>{c.name}</button>)}
      </div>
    </SettingsSheet>}
  </main>;
}
