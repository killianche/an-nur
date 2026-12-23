import type { Theme } from '../hooks/useTheme';

// Illustrations are local vector drawings. One set is constructed per theme
// change, never per card, audio tick, or frame.
const colours: Record<Theme, [string, string, string, string, string]> = {
  // zenith, horizon, distant ridge, foreground, light
  light:   ['a3d6ee','fff5d4','7da8b6','254e68','fff8d7'],
  mushaf:  ['c9b896','fff4cf','988260','493d2e','fff5cf'],
  aurora:  ['f09d66','ffe9af','cf7d41','713722','ffedb2'],
  dark:    ['11141c','838ea0','47546a','151924','eceef6'],
  aurora2: ['032338','53e8bd','0b7466','042532','c1ffd5'],
  cosmos:  ['020202','484848','232323','090909','ffffff'],
  noor:    ['dd9940','fff6bf','b58332','563413','fff1b0'],
  pixels:  ['351470','ff947c','bd417d','32144e','ffec87'],
  minaret: ['031675','4173f5','253495','080d39','ffb468'],
  velvet:  ['440a25','e99182','972044','39071d','ffdaae'],
  medina:  ['062144','7fbdbf','287161','062730','ffdc95'],
  lapis:   ['0c4dae','adf1ff','3489c7','0b356e','ddfaff'],
  mist:    ['a9cfcb','f1f7e9','72a199','234948','f5fff4'],
  tawaf:   ['cbb496','fff6de','b99c7d','292427','ffdb8a'],
  qalam:   ['e8d4af','fff6dc','967d66','231e1d','ffc293'],
  palm:    ['04252c','eb883b','b85a25','071e21','ffcc72'],
};

type Scene = 'quran' | 'dua' | 'tasbih' | 'player' | 'profile' | 'prayer' | 'launch';
const series = (n: number, draw: (i: number) => string) => Array.from({length:n}, (_,i) => draw(i)).join('');
const circle = (x:number,y:number,r:number,fill:string,opacity=1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;
const path = (d:string,fill:string,opacity=1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
const line = (d:string,stroke:string,width=1,opacity=1) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}"/>`;
const group = (transform:string, body:string) => `<g transform="${transform}">${body}</g>`;

function symbol(theme: Theme, ink: string, light: string, mid: string): string {
  const leaf = 'M0 0Q-29 -8 -29 -41Q-4 -33 0 0';
  const pine = 'M0 -66L-13 -34H-7L-19 -12H-11L-24 10H24L11 -12H19L7 -34H13Z';
  const tower = 'M-7 14L-5 -53H-10V-58H-5V-77L0 -96L5 -77V-58H10V-53H5L7 14Z';
  const palm = 'M-3 21Q6 -25 0 -52Q16 -45 6 21Z';
  switch (theme) {
    case 'light': return series(3,i=>line(`M${-68+i*40} ${-52+i%2*17}q10 -4 17 4q5 -12 21 -13`,ink,2));
    case 'mushaf': return line('M-27 14Q0 -26 4 -90',ink,3) +
      series(7,i=>group(`translate(${-14+i*3} ${-i*12}) scale(${i%2?-.72:.72} .64)`,path(leaf,i%2?mid:ink)));
    case 'aurora': return series(5,i=>path(`M${i*34-82} 6v-42l13 -18 13 18V6Z`,i%2?ink:mid)) +
      path('M-90 12Q0 -19 90 6V25H-90Z',ink);
    case 'dark': return path('M-83 15L-22 -74 0 -43 20 -65 80 15Z',ink)+path('M-46 -39L-22 -74 -2 -45 -19 -54 -15 -42 -26 -56Z',light,.8);
    case 'aurora2': case 'mist': return series(6,i=>group(`translate(${i*27-68} ${i%3*6}) scale(${[.82,1.24,.61,.93,1.36,.8][i]})`,path(pine,i%2?ink:mid)));
    case 'cosmos': return group('translate(0 -40) rotate(-25)',circle(0,0,36,'url(#pearl)')+
      line('M-34 -11C-100 -5 -72 15 0 13S100 -6 35 -11',light,3)+line('M-65 6Q5 31 70 4',light,1,.55));
    case 'noor': return series(24,i=>group(`translate(0 -32) rotate(${i*15})`,path('M-2 -26L0 -75 2 -26Z',light,.86)))+circle(0,-32,25,light);
    case 'pixels': return series(10,i=>path(`M${i*14-70} 20v-${[32,50,64,48,72,86,61,42,54,33][i]}h14V20Z`,ink))+
      series(14,i=>path(`M${i*9-64} ${-i%4*7-6}h4v4h-4Z`,light));
    case 'minaret': return path(tower,ink)+group('translate(-37 4) scale(.63)',path(tower,mid))+line('M-9 -56H9M0 -90V-107',light,2);
    case 'velvet': return group('translate(0 -37)',series(10,i=>group(`rotate(${i*36})`,path('M0 0Q-29 -30 0 -63Q29 -30 0 0',mid)+line('M0 0Q-29 -30 0 -63Q29 -30 0 0',light,1.2))))+circle(0,-37,10,light);
    case 'medina': return group('translate(49 -3) scale(.95)',path(tower,light))+path('M-42 12V-26Q-42 -52 0 -73Q42 -52 42 -26V12Z',ink)+line('M0 -72V-85M-41 -20H41',light,2)+series(5,i=>line(`M0 -72 Q${(i-2)*21} -53 ${(i-2)*17} -24`,mid,2));
    case 'lapis': return series(3,i=>group(`translate(${i*51-51} 0)`,path('M-26 10V-86H26V10H20V-36Q20 -54 0 -66Q-20 -54 -20 -36V10Z',ink)+line('M-23 0V-35Q-23 -57 0 -70Q23 -57 23 -35V0',light,2)));
    case 'tawaf': return path('M-44 -58L0 -80 44 -58V-3L0 18 -44 -3Z','#191719')+path('M-44 -58L0 -36V18L-44 -3Z','#363231')+path('M-44 -58L0 -80 44 -58 0 -36Z','#474343')+line('M-44 -47L0 -25 44 -47',light,5);
    case 'qalam': return path('M-72 9Q78 22 -6 -9T3 -72Q-50 -41 28 -24T-72 9',ink)+path('M-6 -14L13 -47 70 -93 83 -78 26 -24Z','#b34728')+path('M-6 -14L13 -47 26 -24Z','#f8be68')+line('M-7 -13L15 -36',ink,2);
    case 'palm': return path(palm,ink)+series(9,i=>group(`translate(0 -49) rotate(${i*26-105})`,path('M0 0Q-22 -39 14 -67Q-2 -45 1 -26L-6 -32Q-5 -12 0 0',ink)));
  }
}

function book(ink:string,light:string) {
  const half = path('M0 14L-79 -9V-52L0 -22Z',ink)+
    path('M0 8Q-29 -10 -73 -16V-58Q-28 -58 0 -32Z','#fffbeb')+
    path('M0 8Q-35 -13 -73 -16V-21Q-23 -13 0 4Z',light)+
    line('M0 6Q-28 -16 -71 -20M0 1Q-26 -22 -71 -24',ink,1,.42)+
    path('M0 -32Q-9 -44 -29 -50L0 6Z',ink,.09);
  return path('M-61 38L66 -19 69 -12 -45 42ZM61 38L-66 -19 -69 -12 45 42Z',ink)+
    half+group('scale(-1 1)',half)+path('M13 -41L15 -4 20 -11 25 -9 23 -46Z','#bf5538');
}
function lantern(ink:string,light:string) {
  return line('M0 -176V-46',ink,2)+circle(0,-45,5,ink)+
    path('M0 -44Q7 -32 27 -23L21 20 29 27 0 41 -29 27 -21 20 -27 -23Q-7 -32 0 -44Z',ink)+
    path('M-20 -18H20L15 18H-15Z','url(#lamp)')+
    line('M-26 -22H26M-25 25H25',light,2)+line('M-10 -18L-7 18M10 -18L7 18',ink,2);
}
function beads(ink:string,light:string) {
  return group('rotate(-24)',series(22,i=>{
    const a=i*Math.PI/11;
    return circle(Math.round(58*Math.sin(a)),Math.round(76*Math.cos(a)),9,i%7?'url(#pearl)':light);
  })+path('M-4 81H4L6 98H-6Z',ink)+circle(0,101,6,light)+
    series(11,i=>line(`M0 104Q${i-5} 123 ${i*2-10} 137`,light,2)));
}

export function illustration(theme: Theme, scene: Scene) {
  const [sky,horizon,mid,ink,light]=colours[theme].map(c=>'#'+c);
  const card = scene === 'quran' || scene === 'dua' || scene === 'tasbih';
  const w = card ? 240 : 600;
  const defs = `<defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".85" stop-color="${horizon}"/></linearGradient>
    <radialGradient id="lamp"><stop stop-color="white"/><stop offset="1" stop-color="${light}"/></radialGradient>
    <radialGradient id="pearl" cx=".34" cy=".21" r=".8"><stop stop-color="#fff"/><stop offset=".38" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></radialGradient>
    <linearGradient id="silk" x2="0" y2="1"><stop stop-color="${light}" stop-opacity="0"/><stop offset="1" stop-color="${horizon}"/></linearGradient>
  </defs>`;
  const night = ['cosmos','aurora2','dark','medina','minaret','velvet','pixels','palm'].includes(theme);
  const dust = series(night?38:15,i=>circle((i*79+11)%w,9+(i*i*19+27*i)%181,i%4?1:2,light,.68));
  const skyDetail = theme==='aurora2' ? path(`M0 12Q${w*.7} 149 ${w} 5V80Q${w*.64} 215 0 70Z`,'url(#silk)') :
    theme==='mushaf'||theme==='qalam' ? series(16,i=>line(`M0 ${12+i*19}h${w}`,ink,.6,.16)) :
    theme==='cosmos' ? line('M9 110L113 38M354 96L399 58',light,1,.5) : '';
  const x = card ? (scene==='dua'?63:165) : scene==='launch'?301:457;
  const sun = circle(x,100,62,light,.12)+circle(x,100,47,light,.19)+circle(x,100,33,light,.94);
  const ridges = series(4,i=>{
    const y=158+i*32;
    const shift=scene==='profile'?60:scene==='player'?20:scene==='dua'?-40:0;
    const d= theme==='pixels' ? `M0 ${y}h${w*.3}v-18h${w*.35}v30H${w}` :
      `M0 ${y} Q${w*.25} ${y-80+shift} ${w*.51} ${y-3} T${w} ${y-19-i*8+shift/3}`;
    return path(d+'V308H0Z',i%2?ink:mid,.34+i*.12)+line(d,light,1.3,.56);
  });
  const motif=symbol(theme,ink,light,mid);
  let art=sun+ridges;
  switch(scene) {
    case 'quran':
      art+=group('translate(111 149) scale(.73)',motif)+group('translate(120 226) scale(1.17)',book(ink,light));break;
    case 'dua':
      art+=group('translate(74 255) scale(.86)',motif)+circle(145,121,57,light,.25)+group('translate(145 121) scale(1.4)',lantern(ink,light))+group('translate(62 72) scale(.58)',lantern(ink,light));break;
    case 'tasbih':
      art=path('M0 0H240V300H0Z',ink,.68)+group('translate(107 131) scale(.52)',motif)+group('translate(108 129) scale(1.19)',beads(ink,light));break;
    case 'player':
      art+=group('translate(462 205) scale(1.36)',motif)+
        series(11,i=>line(`M${45+i*4} ${200+i*6}q42 -4 ${100-i*8} 0`,light,1.7,.55));break;
    case 'profile':
      art=group('translate(600 0) scale(-1 1)',ridges)+circle(468,111,92,light,.27)+
        series(4,i=>`<circle cx="468" cy="111" r="${85+i*14}" fill="none" stroke="${light}" stroke-opacity=".65" stroke-dasharray="${i%2?'2 6':'1 0'}"/>`)+
        group('translate(468 172) scale(1.32)',motif);break;
    case 'prayer':
      art+=group('translate(436 259) scale(1.31)',symbol('medina',ink,light,mid))+group('translate(540 243) scale(.72)',motif);break;
    case 'launch':
      art+=group('translate(307 209) scale(1.65)',motif);break;
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 300" width="${w}" height="300">${defs}<rect width="100%" height="100%" fill="url(#sky)"/>${skyDetail}${dust}${art}</svg>`;
  return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
}
