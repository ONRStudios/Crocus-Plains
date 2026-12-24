/**
 * tools/bolge/sinir.js
 * ---------------------------------------------------------------------------
 * Buyuk bolgenin DIS SINIRI (tools/dunya/sinir.js fircalariyla):
 *
 *   kuzey      : boydan boya tek ucurum; dibinde yer yer kaya yigini. Nehir ucurumun
 *                yuzunden dogar, sinir orada delinmez.
 *   yan, guney : bandin onundeki doga bozkir ya da kayalik ise kaya, degilse orman.
 *   cikislar   : yolun gectigi aciklik; bariyeri tools/gen-bolge.js koyar.
 *   su         : kollar haritadan cikarken bant suyun kosesinde biter: aradaki karede
 *                iki su, iki sinir kosesi olur, ikisi de kati.
 *
 * Harfler: u ucurum, k kaya, o orman, bos: sinir degil. Iki firca arasinda bir kose satiri
 * (ya da sutunu) bos kalir: ikisinin de kenari cizilir, karelerin ikisi de iki sinir
 * koseli yani kati kalir. Bant hicbir yerde `enAz` koseden ince degildir ve komsu iki
 * satir en cok iki kose oynar: isik aradan sizmaz (bkz. tools/dunya/harita.js carpismaOto).
 * ---------------------------------------------------------------------------
 */
import { gurultu } from '../dunya/firca.js';
import { sinirHucresi } from '../dunya/sinir.js';

/** Haritada tekrar etmeyen gurultu [0, 1); kafes: leke boyu (karo). arazi.js de bunu kullanir. */
export const gur = (x, y, kafes, tohum) => gurultu(x, y, 1536, kafes, tohum);
const sikistir = (v, a, b) => Math.max(a, Math.min(b, v));

/** Kenar boyunca bandin fircasi: yakin cevrenin cogunlugu; her parca en az 14 kose. */
function fircalar(boy, dogaAt) {
  const tas = Array.from({ length: boy + 1 }, (_, i) => (dogaAt(i) >= 2 ? 1 : 0));
  const cogunluk = tas.map((_, i) => { let n = 0, s = 0; for (let j = Math.max(0, i - 10); j <= Math.min(boy, i + 10); j++) { n++; s += tas[j]; } return s * 2 > n ? 'k' : 'o'; });
  for (let i = 0, bas = 0; i <= boy; i++) {
    if (i < boy && cogunluk[i + 1] === cogunluk[i]) continue;
    if (i + 1 - bas < 14 && bas > 0) cogunluk.fill(cogunluk[bas - 1], bas, i + 1);
    bas = i + 1;
  }
  return cogunluk;
}

/** Bandin kalinligi (son kose indisi) kenar boyunca: dalgali, komsular en cok 2 oynar; duz(i) olan yerde taban. */
function kalinliklar(boy, tohum, { taban, enAz }, duz) {
  const t = Array.from({ length: boy + 1 }, (_, i) => (duz(i) ? taban : sikistir(Math.round(taban + 0.5 + (gur(i, tohum, 13, 81) - 0.5) * 7 + (gur(i, tohum, 4, 82) - 0.5) * 3), enAz - 1, taban + 3)));
  for (let i = 1; i <= boy; i++) if (!duz(i)) t[i] = sikistir(t[i], t[i - 1] - 2, t[i - 1] + 2);
  for (let i = boy - 1; i >= 0; i--) if (!duz(i)) t[i] = sikistir(t[i], t[i + 1] - 2, t[i + 1] + 2);
  return t;
}

/**
 * Sinir kareleri: kare basina { set, bit, cesit } ya da null.
 * kose: zemin harfleri (su kosesi sinir olmaz); doga: kose basina doga; bosluklar: cikislarin
 * kose dikdortgenleri { x0, y0, x1, y1 } (dahil).
 */
export function sinirKur(tarif, kose, doga, bosluklar) {
  const { W, H, sinir: S, dogus, cikislar } = tarif, M = W + 1;
  const harf = Array.from({ length: H + 1 }, () => new Array(W + 1).fill(''));
  const cikista = (kenar, i, pay) => cikislar.some((c) => c.kenar === kenar && Math.abs(i - c.orta) <= c.gen / 2 + pay);
  const dogaAt = (x, y) => doga[y * M + x], ICERI = 14;                         // bandin onundeki zemin

  // Kuzey: ucurumun son yuksek kose satiri alti karoluk basamaklarla oynar
  const kuzey = Array.from({ length: W + 1 }, (_, x) => {
    const q = Math.floor(x / 6) * 6;
    const duz = q < 18 || q > W - 24 || Math.abs(x - dogus.x) <= 12 || cikista('kuzey', x, 8);
    return S.kuzey + (duz ? 0 : sikistir(Math.round((gur(q, 5, 24, 71) - 0.5) * 4), -1, 1));
  });

  // Yan ve guney bantlar
  const yan = (kenar, tohum, x) => {
    const f = fircalar(H, (y) => dogaAt(x, y)), t = kalinliklar(H, tohum, S, (y) => cikista(kenar, y, 4));
    for (let y = S.kuzey + 2; y <= H; y++) if (f[y] === f[y - 1] || y === S.kuzey + 2) for (let i = 0; i <= t[y]; i++) harf[y][kenar === 'bati' ? i : W - i] = f[y];
  };
  const f = fircalar(W, (x) => dogaAt(x, H - ICERI)), t = kalinliklar(W, 300, S, () => false);
  for (let x = 0; x <= W; x++) if (x === 0 || f[x] === f[x - 1]) for (let i = 0; i <= t[x]; i++) harf[H - i][x] = f[x];
  yan('bati', 100, ICERI); yan('dogu', 200, W - ICERI);

  // Kuzey ucurumu ve dibindeki kaya yiginlari (yuzun bir satir altindan)
  for (let x = 0; x <= W; x++) {
    for (let y = 0; y <= kuzey[x] + 1; y++) harf[y][x] = y <= kuzey[x] ? 'u' : '';
    if (x < 16 || x > W - 16 || Math.abs(x - dogus.x) <= 8 || cikista('kuzey', x, 5)) continue;
    const boy = sikistir(Math.round((gur(x, 9, 11, 73) - 0.5) * 11), 0, 3);
    for (let y = kuzey[x] + 2; y <= Math.min(kuzey[x] + 1 + boy, S.enCok - 1); y++) harf[y][x] = 'k';
  }
  for (let y = 1; y < S.enCok; y++) for (let x = 0; x <= W; x++) {
    if (harf[y][x] && harf[y][x] !== 'u' && [-1, 0, 1].some((a) => harf[y - 1][x + a] === 'u' || harf[y][x + a] === 'u' || harf[y + 1][x + a] === 'u')) harf[y][x] = '';
  }

  for (const { x0, y0, x1, y1 } of bosluklar) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) harf[y][x] = '';
  for (let y = kuzey[0] + 1; y <= H; y++) for (let x = 0; x <= W; x++) if (harf[y][x] && harf[y][x] !== 'u' && 'wd'.includes(kose[y][x])) harf[y][x] = '';

  const kareler = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) kareler.push(sinirHucresi([harf[y][x], harf[y][x + 1], harf[y + 1][x], harf[y + 1][x + 1]], x, y));
  return kareler;
}
