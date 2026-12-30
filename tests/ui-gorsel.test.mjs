/**
 * tests/ui-gorsel.test.mjs
 * ---------------------------------------------------------------------------
 * ARAYUZ GORUNUSU (gorsel yenileme 1. parca) - sunucu gerekmez.
 *
 * Gorunusun gozle bakilmadan dogrulanabilen kismi: yazi tipleri oyunun
 * icinde ve Turkce harfleri ciziyor, palet tek yerde, cerceveler keskin,
 * ikon atlaslari dolu, giris manzarasi katmanlari dogru olcude.
 * Tasarim: docs/superpowers/specs/2026-11-30-gorsel-1-arayuz-design.md
 * ---------------------------------------------------------------------------
 */
import { ASCII_KALIPLAR, kalipBul } from './_turkce.mjs';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ttfKodlari } from './_ttf.mjs';
import { decodePNG } from '../tools/png.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = (f) => fs.readFileSync(path.join(ROOT, f));
const metin = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const var_ = (f) => fs.existsSync(path.join(ROOT, f));

/** Testte rastgele ama tekrarlanabilir sayilar (0..1) */
const hash01 = (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

let pass = 0, fail = 0;
const ok = (ad, kosul, detay = '') => {
  if (kosul) { pass++; console.log(`GECTI  ${ad}${detay ? `  (${detay})` : ''}`); }
  else { fail++; console.log(`KALDI  ${ad}  ${detay}`); }
};

console.log('=== ARAYUZ GORUNUSU ===\n');

/* --- 1) Yazi tipleri ------------------------------------------------------ */
const YAZI_TIPLERI = [
  'assets/fonts/pixelifysans/PixelifySans[wght].ttf',
  'assets/fonts/vt323/VT323-Regular.ttf',
];
const LISANSLAR = ['assets/fonts/pixelifysans/OFL.txt', 'assets/fonts/vt323/OFL.txt'];
{
  const eksik = [...YAZI_TIPLERI, ...LISANSLAR].filter((f) => !var_(f));
  const ttfDegil = YAZI_TIPLERI.filter((f) => var_(f) && oku(f).subarray(0, 4).toString('hex') !== '00010000');
  ok('1. Iki yazi tipi dosyasi ve OFL.txt yerinde', eksik.length === 0 && ttfDegil.length === 0,
    [...eksik.map((f) => `yok: ${f}`), ...ttfDegil.map((f) => `TTF degil: ${f}`)].join(', '));

  const harfler = 'çÇğĞıİöÖşŞüÜâÂ';
  const sorun = YAZI_TIPLERI.filter(var_).flatMap((f) => {
    const kod = ttfKodlari(oku(f));
    return [...harfler].filter((h) => !kod.has(h.codePointAt(0))).map((h) => `${path.basename(f)}: ${h}`);
  });
  ok('2. Turkce harflerin hepsi iki yazi tipinde de var',
    YAZI_TIPLERI.every(var_) && sorun.length === 0, sorun.join(', '));
}

const css = metin('client/css/style.css');
const html = metin('client/index.html');
ok('3. CSS dis yazi tipi adresine baglanmiyor',
  !/fonts\.(googleapis|gstatic)/.test(css + html));
ok('4. @font-face yerel dosyalari gosteriyor',
  css.includes("url('/assets/fonts/pixelifysans/PixelifySans[wght].ttf')")
  && css.includes("url('/assets/fonts/vt323/VT323-Regular.ttf')"));
ok("5. Sunucu .ttf'yi font/ttf olarak veriyor", metin('server/net/statik.js').includes("'.ttf': 'font/ttf'"));

/* --- 2) Palet ------------------------------------------------------------- */
const PALET = {
  '--bg': '#1b1622', '--panel': '#2b2233', '--panel-2': '#3a2f45', '--ink': '#140f18',
  '--text': '#f3e8d2', '--muted': '#b3a5bf', '--saffron': '#e9a93f', '--saffron-dark': '#9c6a2c',
  '--crocus': '#a283d8', '--crocus-dark': '#5d4a86', '--hp': '#d0524a', '--st': '#6fb35a', '--hu': '#e0a24a',
};
{
  const kok = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] || '';
  const yanlis = Object.entries(PALET).filter(([ad, deger]) =>
    !new RegExp(`${ad}:\\s*${deger}\\s*;`, 'i').test(kok)).map(([ad]) => ad);
  ok('6. Palet degiskenleri tanimli', yanlis.length === 0, yanlis.join(', '));
}

/* --- 3) Giris manzarasi --------------------------------------------------- */
const GIRIS = 'assets/sprites/ui/giris';
const pngOku = (f) => (var_(f) ? decodePNG(oku(f)) : null);
const pikselleri = (p) => p.data ?? p.rgba ?? p.pixels;
const saydamVar = (p) => { const d = pikselleri(p); for (let i = 3; i < d.length; i += 4) if (d[i] === 0) return true; return false; };
{
  const katman = Object.fromEntries(['gok', 'daglar', 'gol', 'tarla'].map((k) => [k, pngOku(`${GIRIS}/${k}.png`)]));
  const olcu = Object.entries(katman).filter(([, p]) => !p || p.width !== 320 || p.height !== 180).map(([k]) => k);
  const saydamlik = katman.gok && katman.daglar && katman.gol && katman.tarla
    && !saydamVar(katman.gok) && saydamVar(katman.daglar) && saydamVar(katman.gol) && saydamVar(katman.tarla);
  ok('7. Giris katmanlari 320x180', olcu.length === 0 && saydamlik,
    olcu.length ? `olcu/yok: ${olcu.join(', ')}` : (saydamlik ? '' : 'saydamlik beklenen gibi degil'));

  const ADLAR = ['bulut_0', 'bulut_1', 'bulut_2', 'cigdem_k_0', 'cigdem_k_1', 'cigdem_k_2',
    'cigdem_b_0', 'cigdem_b_1', 'cigdem_b_2', 'tac', 'safran', 'yaprak_0', 'yaprak_1',
    'kus_0', 'kus_1', 'parilti_0', 'parilti_1'];
  const atlas = pngOku(`${GIRIS}/parcalar.png`);
  const harita = var_(`${GIRIS}/parcalar.json`) ? JSON.parse(metin(`${GIRIS}/parcalar.json`)) : null;
  const sorun = [];
  if (!atlas || !harita) sorun.push('parcalar.png/json yok');
  else for (const ad of ADLAR) {
    const r = harita[ad];
    if (!r) { sorun.push(`${ad} yok`); continue; }
    if (r.x < 0 || r.y < 0 || r.w <= 0 || r.h <= 0 || r.x + r.w > atlas.width || r.y + r.h > atlas.height) { sorun.push(`${ad} disarida`); continue; }
    const d = pikselleri(atlas);
    let dolu = false;
    for (let y = r.y; y < r.y + r.h && !dolu; y++) for (let x = r.x; x < r.x + r.w; x++) if (d[(y * atlas.width + x) * 4 + 3]) { dolu = true; break; }
    if (!dolu) sorun.push(`${ad} bos`);
  }
  ok('8. Parca atlasi tam ve sinir icinde', sorun.length === 0, sorun.join(', '));

  const cicek = harita?._cicekler || [];
  ok('9. Tarla cicek listesi dolu',
    cicek.length >= 60 && cicek.every(([, y, tur]) => y > harita._ufuk && (tur === 'k' || tur === 'b')),
    `${cicek.length} cicek, ufuk ${harita?._ufuk}`);
}

/* --- 4) Giris sahnesi (istemci) ------------------------------------------- */
{
  const hareket = await import('../client/js/ui/girisHareket.js').catch(() => null);
  const sahneMod = await import('../client/js/ui/giris.js').catch(() => null);
  const h = hareket || {};

  const olcek = [[1920, 1080, 6], [1366, 768, 5], [375, 812, 5], [320, 180, 1], [100, 50, 1]];
  const olcekYanlis = olcek.filter(([w, hh, k]) => h.olcekHesapla?.(w, hh) !== k);
  ok('10. olcekHesapla ekrani kaplayan tam sayi olcek', !!hareket && olcekYanlis.length === 0,
    olcekYanlis.map(([w, hh, k]) => `${w}x${hh}: ${h.olcekHesapla?.(w, hh)} != ${k}`).join(', '));

  ok('11. sarmala negatifte de [0, w) araligina doner',
    !!hareket && h.sarmala(330, 320) === 10 && h.sarmala(-5, 320) === 315 && h.sarmala(0, 320) === 0);

  let dolasma = !!hareket;
  if (hareket) {
    for (let i = 0; i < 1000; i++) {
      const p = { x0: hash01(i, 1) * 320, y0: 20 + hash01(i, 2) * 140, v: 18 + hash01(i, 3) * 22, faz: hash01(i, 4) * 6, genlik: 6 };
      const { x, y } = h.parcaKonumu(p, hash01(i, 5) * 1000, 320);
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < -10 || x >= 330) { dolasma = false; break; }
    }
  }
  ok('12. parcaKonumu tam sayi ve ekrani dolasiyor', dolasma);

  /* Sahte rAF: istekleri sayar, iptalleri kaydeder. Gercek tarayici gerekmez. */
  const sahteRaf = () => {
    const s = { bekleyen: new Map(), iptal: [], sira: 0 };
    s.raf = (cb) => { const id = ++s.sira; s.bekleyen.set(id, cb); return id; };
    s.caf = (id) => { s.iptal.push(id); s.bekleyen.delete(id); };
    return s;
  };
  if (sahneMod) {
    const r = sahteRaf();
    const sahne = new sahneMod.GirisSahnesi(null, { raf: r.raf, caf: r.caf });
    sahne.baslat(); sahne.baslat();
    ok('13. GirisSahnesi iki kez baslatilinca tek dongu', r.bekleyen.size === 1 && r.sira === 1,
      `${r.bekleyen.size} bekleyen, ${r.sira} istek`);
    sahne.durdur();
    const durdu = !sahne.calisiyor && r.iptal.length === 1 && r.bekleyen.size === 0;
    sahne.baslat();
    ok('14. durdur donguyu keser, baslat yeniden acar', durdu && sahne.calisiyor && r.bekleyen.size === 1);
  } else {
    ok('13. GirisSahnesi iki kez baslatilinca tek dongu', false, 'client/js/ui/giris.js yok');
    ok('14. durdur donguyu keser, baslat yeniden acar', false, 'client/js/ui/giris.js yok');
  }

  const etiket = html.match(/<[^>]*id="login-hesap"[^>]*>/)?.[0] || '';
  const idler = ['login-hesap', 'hesap-eposta', 'hesap-sifre', 'hesap-giris', 'hesap-kayit', 'hesap-unuttum', 'hesap-durum',
    'hesap-google', 'login-dogrula', 'dogrula-metin', 'dogrula-tamam', 'dogrula-tekrar', 'dogrula-cikis', 'dogrula-durum',
    'login-karakter', 'karakter-yeni', 'yeni-cikis', 'karakter-donen', 'donen-ad', 'donen-gir', 'donen-cikis', 'donen-durum'];
  const gizliMi = (id) => /class="[^"]*\bhidden/.test(html.match(new RegExp(`<[^>]*id="${id}"[^>]*>`))?.[0] || '');
  const eksikId = idler.filter((id) => !html.includes(`id="${id}"`));
  ok('15. Hesap adimi isaretlemede var ve gizli', /class="[^"]*\bhidden\b/.test(etiket) && eksikId.length === 0
    && gizliMi('login-dogrula') && gizliMi('karakter-donen'),
    eksikId.length ? `yok: ${eksikId.join(', ')}` : (etiket ? '' : 'login-hesap yok'));
}

/* --- 4b) Google dugmesi --------------------------------------------------- *
 * KULLANICI KARARI (2026-12-04): dugme TAMAMEN piksel - "G" de piksel cizim
 * (tools/gen-google-piksel.js -> g-piksel.png, 12x12, keskin buyutulur), yazi
 * oyunun yazi tipi. Google'in marka kurali (logo degismez) bilerek asildi;
 * resmi logo assets/ui/google/g-logo.png'de duruyor, geri donus tek satir. */
{
  const dugme = html.match(/<button[^>]*id="hesap-google"[^>]*>([\s\S]*?)<\/button>/);
  const ic = dugme ? dugme[1] : '';
  const img = ic.match(/<img[^>]*src="([^"]+)"/);
  const dosya = img ? img[1].replace(/^\//, '') : '';
  const kural = css.match(/\.btn-google\s*\{([^}]*)\}/);
  const imgKural = css.match(/\.btn-google img\s*\{([^}]*)\}/);
  const png = dosya && var_(dosya) ? decodePNG(oku(dosya)) : null;
  ok('34. Google dugmesi: metin, piksel G (12x12, keskin), beyaz zemin, oyun yazi tipi',
    !!dugme && ic.replace(/<[^>]+>/g, '').trim() === 'Google ile giriş yap'
    && dosya === 'assets/ui/google/g-piksel.png' && png?.width === 12 && png?.height === 12
    && !!imgKural && /image-rendering\s*:\s*pixelated/.test(imgKural[1])
    && !!kural && /background(-color)?\s*:\s*#(fff|ffffff)/i.test(kural[1])
    && /font-family\s*:\s*var\(--metin\)/.test(kural[1]),
    `${dosya} ${png ? `${png.width}x${png.height}` : 'png yok'} ${imgKural ? imgKural[1].trim() : 'img css yok'}`);
}

/* --- 5) Cerceve kurallari: keskin piksel kenar ---------------------------- *
 * Yumusak golge ve yuvarlak kose piksel sanati "web sitesi"ne cevirir.
 * Golge sadece OFSET (bulaniklik 0); kose sadece daire icin (50%). */
{
  const yorumsuz = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const golgeler = [...yorumsuz.matchAll(/box-shadow\s*:\s*([^;]+);/g)].map((m) => m[1]);
  // var(...) / rgba(...) icindeki virgulleri bolmemek icin parantez derinligiyle ayir
  const parcala = (s) => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  const bulanik = [];
  for (const g of golgeler) {
    if (/^\s*none\s*$/.test(g)) continue;
    for (const p of parcala(g)) {
      const uzunluk = p.replace(/inset/, '').replace(/#[0-9a-f]{3,8}|var\([^)]*\)|rgba?\([^)]*\)|[a-z-]+\(.*\)/gi, '')
        .trim().split(/\s+/).filter((t) => /^-?[\d.]+(px|em|rem)?$/.test(t));
      if (uzunluk.length >= 3 && parseFloat(uzunluk[2]) !== 0) bulanik.push(p.trim());
    }
  }
  ok('16. Bulanik golge yok', bulanik.length === 0, bulanik.slice(0, 5).join(' | '));

  const koseler = [...yorumsuz.matchAll(/border-radius\s*:\s*([^;]+);/g)].map((m) => m[1].trim())
    .filter((v) => v !== '0' && v !== '50%');
  ok('17. Yuvarlak kose yok (sadece 0 ya da daire)', koseler.length === 0, koseler.slice(0, 6).join(', '));

  /* ui.png (eski 9-dilim cerceve) silindi: son kullanan dunyadaki sari hedef
   * kutusuydu, yerini E rozeti aldi (tests/etkilesim.test.mjs 2.13). */
  ok('18. ui.png yok (CSS kullanmiyor)', !/var\(--ui\)|ui\.png/.test(yorumsuz));

  /* Kalite renkleri TEK kaynakta: data/quality.json (arayuz adi oradan boyar).
   * Koyu pencerede okunmali (WCAG kontrast >= 4.5) ve komsu kademeden ayrilmali. */
  const parlaklik = (h) => {
    const k = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
  };
  const kontrast = (a, b) => { const [x, y] = [parlaklik(a), parlaklik(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const kademeler = JSON.parse(metin('data/quality.json')).tiers || [];
  const okunmaz = kademeler.filter((t) => kontrast(t.color, PALET['--panel']) < 4.5).map((t) => `${t.id} ${kontrast(t.color, PALET['--panel']).toFixed(1)}`);
  const ayni = kademeler.slice(1).filter((t, i) => t.color.toLowerCase() === kademeler[i].color.toLowerCase()).map((t) => t.id);
  ok('19. Kalite renkleri koyu pencerede okunur ve birbirinden ayri',
    kademeler.length === 6 && okunmaz.length === 0 && ayni.length === 0, [...okunmaz, ...ayni].join(', '));
}

/* --- 6) Esya ikonlari: harf izgarasi -> items.png (tools/gen-ikonlar.js) --- */
const ikonModul = await import('../tools/item-icons.js').catch(() => null);
const ITEM_ICONS = ikonModul?.ITEM_ICONS || [];
const paletMod = await import('../tools/ikonlar/palet.js').catch(() => null);
const esyaGruplari = await Promise.all(['esya-1', 'esya-2', 'esya-3'].map((g) =>
  import(`../tools/ikonlar/${g}.js`).then((m) => m.IKONLAR).catch(() => ({}))));
const IZGARALAR = Object.assign({}, ...esyaGruplari);
{
  ok('20. ITEM_ICONS ayri modulde ve 105 ad (98 + 5 kademe ikonu + ay mantari + magara kristali)', ITEM_ICONS.length === 105
    && !/const ITEM_ICONS\s*=\s*\[/.test(metin('tools/gen-placeholder-assets.js')), `${ITEM_ICONS.length} ad`);

  const harfler = new Set(['.', ...Object.keys(paletMod?.PALET || {})]);
  const bozuk = Object.entries(IZGARALAR).filter(([, rows]) =>
    rows.length !== 16 || rows.some((r) => r.length !== 16 || [...r].some((ch) => !harfler.has(ch)))).map(([ad]) => ad);
  ok('21. Her izgara 16x16 ve sadece palet harfleri', !!paletMod && Object.keys(IZGARALAR).length > 0 && bozuk.length === 0,
    bozuk.join(', '));

  const yabanci = Object.keys(IZGARALAR).filter((ad) => !ITEM_ICONS.includes(ad));
  ok("22. Her izgaranin adi ITEM_ICONS'ta var", yabanci.length === 0, yabanci.join(', '));

  const eksik1 = ITEM_ICONS.slice(0, 34).filter((ad) => !IZGARALAR[ad]);
  ok('23. Ilk grup (0-33) tamam', eksik1.length === 0, eksik1.join(', '));

  const grup2 = [...ITEM_ICONS.slice(34, 69), 'axe:iron', 'pickaxe:iron', 'sword:iron', 'sword:steel'];
  const eksik2 = grup2.filter((ad) => !IZGARALAR[ad]);
  ok('25. Ikinci grup (34-68 + alet/kilic kademeleri) tamam', eksik2.length === 0, eksik2.join(', '));

  const arac = await import('../tools/gen-ikonlar.js').catch(() => null);
  const eksikHepsi = arac ? arac.esyaAtlasi().eksik : ['gen-ikonlar yok'];
  ok('26. Butun ikonlar yeni cizim (eski cizimle kalan yok)', eksikHepsi.length === 0, eksikHepsi.join(', '));

  const atlas = pngOku('assets/sprites/items/items.png');
  const bosHucre = [];
  if (atlas) {
    const d = pikselleri(atlas);
    for (let i = 0; i < ITEM_ICONS.length; i++) {
      const ox = (i % 8) * 16, oy = Math.floor(i / 8) * 16;
      let dolu = false;
      for (let y = 0; y < 16 && !dolu; y++) for (let x = 0; x < 16; x++) if (d[((oy + y) * atlas.width + ox + x) * 4 + 3]) { dolu = true; break; }
      if (!dolu) bosHucre.push(i);
    }
  }
  ok('24. items.png 128x224 ve kullanilan her hucre dolu', atlas?.width === 128 && atlas?.height === 224 && bosHucre.length === 0,
    bosHucre.length ? `bos: ${bosHucre.join(', ')}` : '');

  /* Atlas bir satir uzadi: 0-103 (ilk 13 satir, 208 px) piksel piksel ayni kalir. */
  const eski = atlas && createHash('sha256').update(pikselleri(atlas).subarray(0, 128 * 208 * 4)).digest('hex');
  ok('24e. Atlasin ilk 104 hucresi bayt bayt ayni', eski === '62570081c6a5dc1c4cb83cb63686d9faf131b4bd8dc3e6822df353620e016d10', eski);

  /* Eski uretici items.png'ye YAZMAMALI: --force ile calisirsa yeni ikonlari ezerdi. */
  const eskiUretici = metin('tools/gen-placeholder-assets.js');
  ok('24b. Eski uretici esya atlasina dokunmuyor', !/genItems|drawItemIcon/.test(eskiUretici));

  /* Ayni ikonu paylasan kademeler ayrildi: bakir balta gri gorunmesin. */
  const esyalar = JSON.parse(metin('data/items.json'));
  const esyaListe = Array.isArray(esyalar) ? esyalar : (esyalar.items || Object.values(esyalar).find(Array.isArray));
  const KADEME = { axe_iron: 'axe:iron', pick_iron: 'pickaxe:iron', sword_iron: 'sword:iron', sword_steel: 'sword:steel', greatsword_steel: 'greatsword:steel' };
  const yanlisKademe = Object.entries(KADEME).filter(([id, ad]) => esyaListe.find((e) => e.id === id)?.icon !== ITEM_ICONS.indexOf(ad)).map(([id]) => id);
  /* Ay mantari cantada KIRMIZI mantar simgesiyle duruyordu; dunyada turkuaz. */
  const ay = esyaListe.find((e) => e.id === 'glowcap'), hucreRengi = (no) => { const d = pikselleri(atlas), t = [0, 0, 0]; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const o = ((Math.floor(no / 8) * 16 + y) * atlas.width + (no % 8) * 16 + x) * 4; if (d[o + 3]) for (let k = 0; k < 3; k++) t[k] += d[o + k]; } return t; };
  const [kr, ye, ma] = hucreRengi(ay.icon);
  ok('24d. Ay mantari kendi simgesinde ve turkuaz', ITEM_ICONS[ay.icon] === 'glowcap' && ye > kr * 1.2 && ma > kr * 1.2, `ikon ${ay.icon} (${ITEM_ICONS[ay.icon]}), r ${kr} y ${ye} m ${ma}`);
  ok('24c. Kademe esyalari kendi ikonunda', ITEM_ICONS.includes('axe:iron') && yanlisKademe.length === 0, yanlisKademe.join(', '));
}

/* --- 7) Hava, harita, yolculuk simgeleri ----------------------------------- */
{
  const hud = await import('../tools/ikonlar/hud.js').catch(() => null);
  const hava = JSON.parse(metin('data/weather.json'));
  const havaTurleri = (hava.types || hava.weather || Object.values(hava).find(Array.isArray) || []);
  const haritaAdlari = Object.keys(JSON.parse(metin('data/mapicons.json')).icons);
  const boyut = (g, w, h) => g && g.length === h && g.every((r) => r.length === w);
  const H = hud || {};
  ok('27. Hava ve harita izgaralari sira ve olcude',
    !!hud && H.HAVA?.length === 4 && H.HAVA.every((g) => boyut(g, 16, 16))
    && JSON.stringify(Object.keys(H.HARITA || {})) === JSON.stringify(haritaAdlari)
    && Object.values(H.HARITA || {}).every((g) => boyut(g, 16, 16))
    && boyut(H.CIZGI?.line_cart, 64, 40) && boyut(H.CIZGI?.line_caravan, 64, 40)
    && havaTurleri.every((t) => t.icon == null || t.icon < 4),
    hud ? `${H.HAVA?.length} hava, ${Object.keys(H.HARITA || {}).length} harita` : 'tools/ikonlar/hud.js yok');

  const dolu = (p, ox, oy, w, h) => { const d = pikselleri(p); for (let y = oy; y < oy + h; y++) for (let x = ox; x < ox + w; x++) if (d[(y * p.width + x) * 4 + 3]) return true; return false; };
  const hv = pngOku('assets/sprites/ui/weather.png'), hr = pngOku('assets/sprites/ui/map_icons.png');
  const ca = pngOku('assets/sprites/ui/line_cart.png'), kv = pngOku('assets/sprites/ui/line_caravan.png');
  const olcuTamam = hv?.width === 64 && hv?.height === 16 && hr?.width === haritaAdlari.length * 16 && hr?.height === 16
    && ca?.width === 64 && ca?.height === 40 && kv?.width === 64 && kv?.height === 40;
  const bosHucreler = olcuTamam ? [
    ...[0, 1, 2, 3].filter((i) => !dolu(hv, i * 16, 0, 16, 16)).map((i) => `hava ${i}`),
    ...haritaAdlari.map((_, i) => i).filter((i) => !dolu(hr, i * 16, 0, 16, 16)).map((i) => `harita ${i}`),
  ] : ['olcu'];
  ok('28. Uretilen dosyalar dogru olcude ve dolu', olcuTamam && bosHucreler.length === 0, bosHucreler.join(', '));

  ok('29. Eski uretici bu bolumleri yazmiyor',
    !/genWeatherIcons|genMapIcons|genTravelLineArt/.test(metin('tools/gen-placeholder-assets.js')));
}

/* --- 8) Turkce harfler (oyuncuya gorunen metin) ---------------------------- *
 * Bugune kadar yazilar Turkce harfsiz yaziliyordu ("Canta", "Mese Kutugu").
 * Bilinen ASCII kaliplari oyuncunun gordugu yerde KALMAMALI. Liste tek yerde;
 * veri dosyalari da ayni listeyi + kendi kaliplarini kullanir. */
{
  const govde = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  const kalan = kalipBul(govde, ASCII_KALIPLAR);
  ok('30. index.html metninde ASCII-Turkce kalinti yok', kalan.length === 0, kalan.join(', '));

  const auth = await import('../server/auth/auth.js');
  ok('31. Turkce harfli karakter adi gecerli',
    auth.sanitizeName('Ayşe') === 'Ayşe' && auth.sanitizeName('Gülşen İ.') !== null,
    `${auth.sanitizeName('Ayşe')} / ${auth.sanitizeName('Gülşen İ.')}`);
}

/* --- 9) Veri ve harita metinleri ------------------------------------------- *
 * Oyuncuya gorunen alanlar: data/*.json'da name/text/desc/label/sign/note,
 * .tmj'de label/displayName ozellikleri ve satilik parselin adi (kind=plot;
 * tapu masasinda ve parselin basinda yazar). Gerisi KIMLIK: ASCII kalmali, yoksa
 * kod onu bulamaz (id, item, skill, sprite yolu, kat adi...). "_" ile
 * baslayan anahtarlar gelistirici yorumu - ikisine de girmez. */
const VERI_GORUNEN = new Set(['name', 'text', 'desc', 'label', 'sign', 'note']);
const TMJ_GORUNEN = new Set(['label', 'displayName']);
const VERI_KALIPLAR = ['Kutugu', 'Mese', 'Hus', 'Kumas', 'Celik', 'Bakir', 'Kilic', 'Zirh', 'Gomlek', 'Agac',
  'Iksir', 'Isik', 'Mesale', 'Sut', 'Yagmur', 'Firtina', 'Acik', 'Kucuk', 'Buyuk', 'Guzel'];
{
  const gorunen = [], kimlikHatasi = [];
  const gez = (v, anahtar, yer, tmj) => {
    if (typeof v === 'string') {
      if (anahtar?.startsWith('_')) return;
      if (tmj ? anahtar === '#gorunen' : VERI_GORUNEN.has(anahtar)) gorunen.push(v);
      else if (/[^\x00-\x7F]/.test(v)) kimlikHatasi.push(`${yer} ${anahtar}=${v}`);
    } else if (Array.isArray(v)) v.forEach((x) => gez(x, anahtar, yer, tmj));
    else if (v && typeof v === 'object') {
      const tmjOzellik = tmj && TMJ_GORUNEN.has(v.name) && v.type === 'string', parsel = tmj && v.type === 'plot' && v.properties?.some((p) => p.name === 'kind' && p.value === 'plot');
      for (const [k, x] of Object.entries(v)) gez(x, (tmjOzellik && k === 'value') || (parsel && k === 'name') ? '#gorunen' : k, yer, tmj);
    }
  };
  for (const f of fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.json'))) {
    gez(JSON.parse(metin(`data/${f}`)), null, f, false);
  }
  for (const f of fs.readdirSync(path.join(ROOT, 'assets/maps')).filter((f) => f.endsWith('.tmj'))) {
    gez(JSON.parse(metin(`assets/maps/${f}`)), null, f, true);
  }
  /* "iksir" kucuk harfle DOGRU Turkce; hata sadece buyuk noktasiz "Iksir"de -> harf duyarli. */
  const tumu = gorunen.join('\n');
  const kalan = [...kalipBul(tumu, [...ASCII_KALIPLAR, ...VERI_KALIPLAR.filter((k) => k !== 'Iksir')]),
    ...kalipBul(tumu, ['Iksir'], 'u')];
  ok('32. Verideki oyuncu metinlerinde ASCII-Turkce kalinti yok', gorunen.length > 300 && kalan.length === 0,
    `${gorunen.length} metin / kalan: ${kalan.join(', ')}`);
  ok('33. Kimlikler ASCII kaldi (gorunen alan disinda Turkce harf yok)', kimlikHatasi.length === 0,
    kimlikHatasi.slice(0, 6).join(' | '));

  /** Turkce harfli bir parsel adi: 33 onu kimlik hatasi sayar mi? */
  const kimlikMi = (kind) => {
    const once = kimlikHatasi.length;
    gez({ name: 'Örnek 1', type: 'plot', properties: [{ name: 'kind', type: 'string', value: kind }] }, null, 'ornek', true);
    return kimlikHatasi.splice(once).length === 1;
  };
  ok('33b. Satilik parselin adi gorunen metin, kiralik binanin zemini (kind=building) kimlik', !kimlikMi('plot') && kimlikMi('building'));
}

/* --- 10) Dev giris yolu: olay nesnesi firebase yoluna sizmaz ---------------- *
 * startGame dev yoludur ve parametre ALMAZ; firebase girisi ayri oyunaGir(ayar)
 * fonksiyonundan gecer. Dugme/Enter dinleyicisi startGame'i dogrudan baglarsa
 * MouseEvent ayar sanilir ve dev girisi cokerdi. */
{
  const main = metin('client/js/main.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok('35. Dev girisi: startGame parametresiz, dinleyiciye dogrudan baglanmaz',
    /async function startGame\(\)/.test(main) && /async function oyunaGir\(ayar\)/.test(main)
    && !/addEventListener\([^)]*,\s*startGame\s*\)/.test(main) && !/oyunaGir:\s*startGame/.test(main),
    'startGame() ve oyunaGir(ayar) ayri olmali');
}

console.log(`\n${pass}/${pass + fail} gecti`);
process.exit(fail ? 1 : 0);
