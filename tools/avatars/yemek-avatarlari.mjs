// Mobil uygulamanın profil avatarları: 30 yemek karakteri (bu projede çizildi, dış kaynak yok).
// Kullanım (Node 18+): npm install sharp  →  node yemek-avatarlari.mjs <çıkış klasörü>
// Çıkış: <klasör>/a01.png … a30.png (192 px, kare, açık renkli zemin; uygulama daireye kırpar) ve bu klasörde
// yemekler.png (önizleme). Sıra değişirse kullanıcıların seçtiği avatar da değişir: yeni karakter sona eklenir,
// AuthController.AvatarCount ve mobildeki Avatars.count birlikte artırılır.
import sharp from 'sharp';
import fs from 'fs';
const L = '#3d2b2b';
const O = `stroke="${L}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const O3 = `stroke="${L}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const BG = ['#f3e8ff','#ffe6d5','#dff5e8','#dcebff','#fff1c7','#ffe0ee'];
function face(cx, cy, s = 1, mood = 'smile') {
  s = s * 1.3;
  const e = 13 * s, r = 4.6 * s;
  let m;
  if (mood === 'open') m = `<path d="M${cx-6*s} ${cy+7*s} Q${cx} ${cy+17*s} ${cx+6*s} ${cy+7*s} Z" fill="#7a2e3a" stroke="${L}" stroke-width="${2.6*s}" stroke-linejoin="round"/>`;
  else if (mood === 'cat') m = `<path d="M${cx-7*s} ${cy+8*s} Q${cx-3.5*s} ${cy+12*s} ${cx} ${cy+8*s} Q${cx+3.5*s} ${cy+12*s} ${cx+7*s} ${cy+8*s}" fill="none" stroke="${L}" stroke-width="${2.6*s}" stroke-linecap="round"/>`;
  else m = `<path d="M${cx-6*s} ${cy+8*s} Q${cx} ${cy+14*s} ${cx+6*s} ${cy+8*s}" fill="none" stroke="${L}" stroke-width="${2.8*s}" stroke-linecap="round"/>`;
  const eyes = mood === 'happy'
    ? `<path d="M${cx-e-4*s} ${cy+1*s} Q${cx-e} ${cy-5*s} ${cx-e+4*s} ${cy+1*s}" fill="none" stroke="${L}" stroke-width="${2.8*s}" stroke-linecap="round"/><path d="M${cx+e-4*s} ${cy+1*s} Q${cx+e} ${cy-5*s} ${cx+e+4*s} ${cy+1*s}" fill="none" stroke="${L}" stroke-width="${2.8*s}" stroke-linecap="round"/>`
    : `<circle cx="${cx-e}" cy="${cy}" r="${r}" fill="${L}"/><circle cx="${cx+e}" cy="${cy}" r="${r}" fill="${L}"/><circle cx="${cx-e+1.6*s}" cy="${cy-1.6*s}" r="${1.6*s}" fill="#fff"/><circle cx="${cx+e+1.6*s}" cy="${cy-1.6*s}" r="${1.6*s}" fill="#fff"/>`;
  return eyes + `<ellipse cx="${cx-e-7*s}" cy="${cy+7*s}" rx="${5*s}" ry="${3*s}" fill="#ff7b9c" opacity=".55"/><ellipse cx="${cx+e+7*s}" cy="${cy+7*s}" rx="${5*s}" ry="${3*s}" fill="#ff7b9c" opacity=".55"/>` + m;
}
const dots = (pts, fill, rx = 3, ry = 1.8, rot = 0) => pts.map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" transform="rotate(${a ?? rot} ${x} ${y})"/>`).join('');
const F = {
  burger: () => `<path d="M42 132 h116 v10 q0 16 -16 16 h-84 q-16 0 -16 -16 z" fill="#f0a24a" ${O}/>
    <rect x="38" y="112" width="124" height="22" rx="11" fill="#7a4a2b" ${O}/>
    <path d="M40 112 l120 0 l-8 12 l-10 -6 l-10 8 l-10 -8 l-10 8 l-10 -8 l-10 8 l-10 -8 l-10 8 l-10 -8 l-10 8 l-10 -8 z" fill="#ffd23f" ${O}/>
    <path d="M36 106 q8 -8 16 0 q8 -8 16 0 q8 -8 16 0 q8 -8 16 0 q8 -8 16 0 q8 -8 16 0 q8 -8 16 0 q8 -8 16 0 v8 h-128 z" fill="#7cc04b" ${O}/>
    <path d="M40 104 q0 -58 60 -58 q60 0 60 58 z" fill="#f4a340" ${O}/>` + dots([[70,62,-20],[96,56,10],[124,62,25],[84,72,0],[114,74,-10]], '#fff3d6') + face(100, 84, 1),
  pizza: () => `<path d="M48 58 L152 58 L100 168 Z" fill="#ffd36b" ${O}/><rect x="40" y="42" width="120" height="22" rx="11" fill="#e0a050" ${O}/>
    <circle cx="80" cy="80" r="9" fill="#e0554f" ${O3}/><circle cx="122" cy="84" r="8" fill="#e0554f" ${O3}/><circle cx="102" cy="138" r="7" fill="#e0554f" ${O3}/>` + face(100, 104, 0.85),
  donut: () => `<circle cx="100" cy="102" r="62" fill="#f2c28b" ${O}/><path d="M100 46 q30 0 46 20 q14 16 10 34 q-6 6 -10 0 q-6 10 -12 2 q-8 12 -16 2 q-8 10 -18 0 q-8 10 -16 0 q-10 10 -16 -2 q-8 8 -12 -4 q-6 6 -10 -4 q-4 -22 10 -32 q16 -16 44 -16 z" fill="#ff8fb3" ${O}/>
    <circle cx="100" cy="82" r="14" fill="#fff1c7" ${O}/>` + ['#4fc3f7,70,64,30','#ffd23f,128,64,-30','#7cc04b,62,90,70','#fff,138,92,-60','#4fc3f7,116,104,10','#ffd23f,82,104,-20'].map(s => { const [c, x, y, a] = s.split(','); return `<rect x="${x-5}" y="${y-2}" width="10" height="4" rx="2" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`; }).join('') + face(100, 128, 0.85),
  icecream: () => `<path d="M68 104 L132 104 L100 176 Z" fill="#e8b06a" ${O}/><path d="M78 118 L118 150 M90 106 L124 132 M122 118 L84 150 M110 106 L76 132" stroke="#c98b4a" stroke-width="3" fill="none"/>
    <path d="M56 98 q-4 -50 44 -54 q48 4 44 54 q-6 10 -14 4 q-6 12 -16 2 q-8 12 -16 0 q-8 12 -16 0 q-10 10 -16 -2 q-8 6 -10 -4 z" fill="#ffb6c9" ${O}/><circle cx="100" cy="40" r="9" fill="#e0334f" ${O}/><path d="M100 31 q4 -10 12 -12" stroke="${L}" stroke-width="3" fill="none"/>` + face(100, 76, 0.9),
  coffee: () => `<path d="M146 96 q26 0 24 22 q-2 22 -28 20" fill="none" stroke="${L}" stroke-width="12" stroke-linecap="round"/><path d="M146 96 q26 0 24 22 q-2 22 -28 20" fill="none" stroke="#f7f1e8" stroke-width="5" stroke-linecap="round"/>
    <path d="M52 78 L148 78 L138 152 q-2 14 -16 14 h-44 q-14 0 -16 -14 z" fill="#f7f1e8" ${O}/><ellipse cx="100" cy="78" rx="48" ry="10" fill="#6b4226" ${O}/><path d="M56 110 L144 110 L140 132 L60 132 z" fill="#c98b5a"/>
    <path d="M84 60 q-8 -10 0 -20 q8 -10 0 -20 M104 60 q-8 -10 0 -20 q8 -10 0 -20" stroke="#bfa9c9" stroke-width="4" fill="none" stroke-linecap="round"/>` + face(100, 140, 0.75),
  cay: () => `<ellipse cx="100" cy="166" rx="54" ry="12" fill="#e0554f" ${O}/><path d="M68 50 h64 q-2 22 -12 40 q-6 12 8 34 q12 22 -4 38 h-48 q-16 -16 -4 -38 q14 -22 8 -34 q-10 -18 -12 -40 z" fill="#c8402b" ${O}/>
    <path d="M68 50 h64 q-1 8 -3 14 h-58 q-2 -6 -3 -14 z" fill="#f3e1d0" ${O}/><path d="M80 70 q4 14 -2 26" stroke="#ffffff" stroke-opacity=".5" stroke-width="4" fill="none" stroke-linecap="round"/>` + face(100, 132, 0.75, 'happy'),
  simit: () => `<circle cx="100" cy="100" r="44" fill="none" stroke="${L}" stroke-width="44"/><circle cx="100" cy="100" r="44" fill="none" stroke="#c8813a" stroke-width="36"/>
    ` + dots([[60,80,30],[72,62,60],[96,54,90],[122,58,120],[140,74,150],[148,100,0],[64,110,20],[58,96,80],[140,122,40],[126,140,70],[74,138,110]], '#fff3d6') + face(100, 136, 0.62, 'happy'),
  egg: () => `<path d="M46 98 q-10 -42 30 -50 q22 -20 50 -4 q36 2 34 36 q22 26 -2 50 q-14 28 -48 22 q-30 14 -50 -10 q-26 -14 -14 -44 z" fill="#ffffff" ${O}/><circle cx="102" cy="104" r="32" fill="#ffc93c" ${O}/><circle cx="90" cy="92" r="7" fill="#fff" opacity=".6"/>` + face(102, 106, 0.8),
  avocado: () => `<path d="M100 34 q24 0 30 34 q4 22 20 46 q14 46 -50 54 q-64 -8 -50 -54 q16 -24 20 -46 q6 -34 30 -34 z" fill="#4c8c2b" ${O}/><path d="M100 46 q16 0 20 28 q4 20 18 42 q10 38 -38 44 q-48 -6 -38 -44 q14 -22 18 -42 q4 -28 20 -28 z" fill="#c5e17a"/><circle cx="100" cy="132" r="20" fill="#a0632e" ${O}/>` + face(100, 86, 0.75),
  strawberry: () => `<path d="M100 172 q-58 -40 -56 -84 q2 -30 34 -30 q12 0 22 6 q10 -6 22 -6 q32 0 34 30 q2 44 -56 84 z" fill="#ef4b4b" ${O}/>` + dots([[72,90,0],[128,90,0],[84,126,0],[116,126,0],[100,150,0],[62,112,0],[138,112,0]], '#ffe27a', 2.5, 3.5) + `<path d="M74 58 l14 6 l12 -20 l12 20 l14 -6 l-6 14 h-40 z" fill="#5fae3b" ${O}/>` + face(100, 98, 0.95),
  watermelon: () => `<path d="M34 70 h132 q0 70 -66 70 q-66 0 -66 -70 z" fill="#5fae3b" ${O}/><path d="M44 70 h112 q-2 58 -56 58 q-54 0 -56 -58 z" fill="#ff6b6b"/><path d="M34 70 h132" stroke="${L}" stroke-width="4"/>` + dots([[64,92,20],[136,92,-20],[80,114,10],[120,114,-10]], L, 2.2, 3.4) + face(100, 88, 0.9, 'open'),
  cupcake: () => `<path d="M56 112 h88 l-10 54 h-68 z" fill="#6fc3df" ${O}/><path d="M76 112 l4 54 M100 112 v54 M124 112 l-4 54" stroke="#4aa3bf" stroke-width="3"/>
    <path d="M50 114 q-10 -20 10 -28 q-4 -24 22 -24 q8 -20 36 -10 q24 -2 22 22 q22 6 10 40 z" fill="#ffd1dc" ${O}/><circle cx="104" cy="44" r="9" fill="#e0334f" ${O}/>` + face(100, 140, 0.7),
  sushi: () => `<rect x="44" y="96" width="112" height="56" rx="26" fill="#fffaf0" ${O}/><path d="M38 100 q0 -40 62 -44 q62 4 62 44 q0 10 -12 10 h-100 q-12 0 -12 -10 z" fill="#ff8c5a" ${O}/>
    <path d="M62 74 q10 18 4 30 M88 62 q10 20 4 44 M116 62 q8 22 0 44 M140 74 q6 16 -2 30" stroke="#ffd1bf" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="88" y="54" width="24" height="98" fill="#2d3436" ${O3}/>` + face(70, 128, 0.62) ,
  onigiri: () => `<path d="M100 40 q14 0 26 22 l30 56 q14 30 -14 40 h-84 q-28 -10 -14 -40 l30 -56 q12 -22 26 -22 z" fill="#ffffff" ${O}/><rect x="70" y="124" width="60" height="36" rx="4" fill="#2d3436" ${O}/>` + face(100, 98, 0.9),
  fries: () => ['#ffd54f,66,40,-8','#ffca28,84,30,-3','#ffd54f,102,26,2','#ffca28,120,32,6','#ffd54f,136,42,10'].map(s => { const [c, x, y, a] = s.split(','); return `<rect x="${x-8}" y="${y}" width="16" height="80" rx="4" fill="${c}" ${O3} transform="rotate(${a} ${x} ${y})"/>`; }).join('') +
    `<path d="M48 86 q26 14 52 0 q26 14 52 0 l-12 82 h-80 z" fill="#e74c3c" ${O}/>` + face(100, 128, 0.85),
  hotdog: () => `<rect x="28" y="84" width="144" height="34" rx="17" fill="#c0392b" ${O}/><path d="M44 96 q8 -8 16 0 q8 8 16 0 q8 -8 16 0 q8 8 16 0 q8 -8 16 0 q8 8 16 0 q8 -8 16 0" fill="none" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/>
    <path d="M36 108 h128 q8 0 8 10 q0 34 -72 34 q-72 0 -72 -34 q0 -10 8 -10 z" fill="#f4b860" ${O}/>` + face(100, 126, 0.85),
  taco: () => `<path d="M40 128 q-4 -48 26 -64 q8 -12 20 -4 q8 -12 22 -2 q14 -8 22 6 q14 -2 16 14 q20 14 14 50 z" fill="#7cc04b" ${O}/><circle cx="70" cy="76" r="7" fill="#e0554f" ${O3}/><circle cx="120" cy="70" r="7" fill="#e0554f" ${O3}/>
    <path d="M30 140 q4 -64 70 -64 q66 0 70 64 z" fill="#f6c453" ${O}/>` + dots([[64,108,0],[136,110,0],[100,96,0]], '#e0a030', 3, 3) + face(100, 120, 0.85),
  lemon: () => `<path d="M30 100 q10 -6 16 -16 q22 -40 54 -40 q32 0 54 40 q6 10 16 16 q-10 6 -16 16 q-22 40 -54 40 q-32 0 -54 -40 q-6 -10 -16 -16 z" fill="#ffe14d" ${O}/><path d="M120 46 q20 -20 36 -10 q-10 18 -36 10 z" fill="#5fae3b" ${O}/>` + face(100, 98, 1, 'happy'),
  apple: () => `<path d="M100 64 q30 -20 54 4 q22 30 2 70 q-18 34 -40 22 q-16 -8 -32 0 q-22 12 -40 -22 q-20 -40 2 -70 q24 -24 54 -4 z" fill="#e8483e" ${O}/><path d="M100 64 q0 -20 8 -30" stroke="${L}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M108 46 q20 -18 34 -6 q-14 16 -34 6 z" fill="#5fae3b" ${O}/><ellipse cx="70" cy="86" rx="8" ry="12" fill="#fff" opacity=".35"/>` + face(100, 104, 1),
  cheese: () => `<path d="M34 92 L150 52 L168 92 L168 150 L34 150 Z" fill="#ffd84d" ${O}/><path d="M34 92 L168 92" stroke="${L}" stroke-width="4"/><circle cx="58" cy="132" r="8" fill="#f0b82e"/><circle cx="150" cy="118" r="10" fill="#f0b82e"/><circle cx="142" cy="72" r="6" fill="#f0b82e"/><circle cx="104" cy="74" r="5" fill="#f0b82e"/>` + face(100, 118, 0.9),
  cookie: () => `<circle cx="100" cy="100" r="62" fill="#d9a066" ${O}/>` + [[66,72],[132,70],[60,122],[140,126],[100,56],[86,150],[120,152]].map(([x,y]) => `<path d="M${x-6} ${y} l6 -6 l6 6 l-6 6 z" fill="#5d3a1a"/>`).join('') + face(100, 100, 1),
  tomato: () => `<ellipse cx="100" cy="108" rx="64" ry="56" fill="#ef4b4b" ${O}/><path d="M100 54 l10 -16 l4 18 l20 -6 l-12 14 l16 8 l-22 2 l-16 10 l-16 -10 l-22 -2 l16 -8 l-12 -14 l20 6 l4 -18 z" fill="#5fae3b" ${O}/><ellipse cx="68" cy="92" rx="8" ry="14" fill="#fff" opacity=".3"/>` + face(100, 112, 1),
  carrot: () => `<path d="M80 34 q-10 -16 6 -18 q4 14 8 22 M100 30 q0 -18 12 -16 q0 16 -6 24 M118 36 q10 -14 20 -6 q-8 12 -18 14" stroke="#5fae3b" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M60 52 q40 -24 80 0 q0 40 -32 112 q-8 14 -16 0 q-32 -72 -32 -112 z" fill="#ff8c2e" ${O}/><path d="M78 110 h14 M112 130 h-12 M86 146 h10" stroke="#d96a12" stroke-width="4" stroke-linecap="round"/>` + face(100, 82, 0.85),
  broccoli: () => `<path d="M84 110 h32 l8 58 h-48 z" fill="#a8d672" ${O}/><path d="M48 104 q-20 -6 -12 -30 q4 -20 26 -18 q4 -26 30 -24 q18 -14 38 0 q26 -2 28 24 q22 2 22 24 q2 24 -22 26 z" fill="#4ca63a" ${O}/>` + [[66,62],[98,50],[132,58],[152,80],[48,84]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#3a8a2c"/>`).join('') + face(100, 82, 0.9),
  baklava: () => `<path d="M100 40 L166 104 L100 168 L34 104 Z" fill="#e5a845" ${O}/><path d="M56 104 h88 M78 82 h44 M78 126 h44" stroke="#c9872a" stroke-width="3"/><path d="M100 40 L124 64 h-48 z" fill="#7cb342" ${O3}/>` + face(100, 106, 0.85),
  popsicle: () => `<rect x="90" y="128" width="20" height="46" rx="10" fill="#d9a066" ${O}/><path d="M56 70 q0 -36 44 -36 q44 0 44 36 v52 q0 14 -14 14 h-60 q-14 0 -14 -14 z" fill="#ff9ec4" ${O}/><path d="M56 104 h88 v18 q0 14 -14 14 h-60 q-14 0 -14 -14 z" fill="#ffd36b" ${O}/>` + face(100, 78, 0.95),
  manti: () => `<ellipse cx="100" cy="150" rx="70" ry="16" fill="#e0554f" opacity=".85"/><path d="M38 128 q2 -64 62 -76 q60 12 62 76 q-62 22 -124 0 z" fill="#fff4dc" ${O}/><path d="M100 52 v30 M78 60 l10 24 M122 60 l-10 24" stroke="#e3cfa6" stroke-width="4" stroke-linecap="round"/>` + dots([[70,146],[130,148],[100,156]], '#ffffff', 6, 3) + face(100, 108, 0.85),
  ayran: () => `<path d="M60 56 h80 l-8 108 q-1 8 -10 8 h-44 q-9 0 -10 -8 z" fill="#ffffff" ${O}/><rect x="52" y="44" width="96" height="16" rx="6" fill="#4fc3f7" ${O}/><path d="M64 120 h72 l-2 22 h-68 z" fill="#4fc3f7"/><path d="M68 64 q32 10 64 0" stroke="#e3f2fd" stroke-width="5" fill="none"/>` + face(100, 96, 0.85),
  pide: () => `<path d="M24 100 q20 -30 76 -34 q56 4 76 34 q-20 30 -76 34 q-56 -4 -76 -34 z" fill="#e8a04a" ${O}/><path d="M48 100 q16 -18 52 -20 q36 2 52 20 q-16 18 -52 20 q-36 -2 -52 -20 z" fill="#ffd36b"/><circle cx="72" cy="98" r="5" fill="#c0392b"/><circle cx="130" cy="96" r="5" fill="#c0392b"/>` + face(100, 98, 0.75),
  mushroom: () => `<path d="M78 104 h44 q6 34 -4 58 h-36 q-10 -24 -4 -58 z" fill="#fff4dc" ${O}/><path d="M34 108 q-4 -66 66 -70 q70 4 66 70 z" fill="#e0554f" ${O}/><circle cx="72" cy="70" r="9" fill="#fff"/><circle cx="128" cy="68" r="11" fill="#fff"/><circle cx="102" cy="52" r="6" fill="#fff"/><circle cx="148" cy="94" r="6" fill="#fff"/>` + face(100, 134, 0.6),
};
const keys = Object.keys(F);
const out = process.argv[2];
const tiles = [];
for (let i = 0; i < keys.length; i++) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="192" height="192"><rect width="200" height="200" fill="${BG[i % 6]}"/><g transform="translate(100 104) scale(1.0) translate(-100 -100)">${F[keys[i]]()}</g></svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  tiles.push(await sharp(png).resize(110, 110).composite([{ input: Buffer.from('<svg width="110" height="110"><circle cx="55" cy="55" r="55" fill="#000"/></svg>'), blend: 'dest-in' }]).png().toBuffer());
  if (out) fs.writeFileSync(`${out}/a${String(i + 1).padStart(2, '0')}.png`, await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true }).toBuffer());
}
const comp = tiles.map((b, i) => ({ input: b, left: 8 + (i % 6) * 118, top: 8 + Math.floor(i / 6) * 118 }));
await sharp({ create: { width: 6 * 118 + 8, height: Math.ceil(keys.length / 6) * 118 + 8, channels: 3, background: '#1a1020' } }).composite(comp).png().toFile('yemekler.png');
console.log(keys.length, keys.join(' '));
