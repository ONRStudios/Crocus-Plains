/**
 * client/js/render/parselSus.js
 * ---------------------------------------------------------------------------
 * PARSEL KAZIKLARI VE SATILIK TABELASI: her arazinin dort kosesinde bir kazik,
 * sahibi yoksa alt kenarinin ortasinda "satilik" tabelasi.
 *
 * Haritada durmazlar: yer ve sahiplik world.plots'tan her karede okunur.
 * Parsel satilinca sunucunun tek satirlik yamasi tabelayi kaldirir, birakilinca
 * geri getirir. Resim adlari data/plots.json `gorsel`de (Data.parselGorsel).
 *
 * Yalniz gorunustur: carpisma ve insaat kurali yok. Ogeler renderer'in siralanan
 * listesine girer (_collectVisible), derinlik ayaga gore cikar.
 * ---------------------------------------------------------------------------
 */
import { Data, PATHS, img } from '../assets.js';

/** Ogelerin sahte entity turu (renderer'daki NESNE ve CANLI gibi). */
export const PARSEL = 'parsel';

/** Ust koselerdeki kazigin ayagi sinirin bu kadar icinde (px): dibindeki ot cizginin ustune biner. */
const UST_PAY = 3;

/** Kalici oge havuzu: `ogeler` bir kez uretilir, `liste` o karede gorunenler. */
export const parselHavuzu = () => ({ ogeler: [], liste: [] });

/** Resmin kutusu kameraya degiyorsa siradaki ogeyi yazar. (x, y) ayak (alt-orta). @returns yeni oge sayisi */
function koy(havuz, n, cam, dosya, resim, x, y) {
  const yari = resim.width / 2;
  if (x + yari < cam.x || x - yari > cam.x + cam.w || y < cam.y || y - resim.height > cam.y + cam.h) return n;
  const o = havuz.ogeler[n] ||= { t: PARSEL, dosya: '', x: 0, y: 0, sira: 0 };
  o.dosya = dosya; o.x = x; o.y = o.sira = y;
  havuz.liste[n] = o;
  return n + 1;
}

/**
 * Kameraya degen kazik ve tabelalar: { t, dosya, x (orta), y (ayak), sira (ayak) }, dunya px.
 * Donen dizi ve ogeler havuzundur, bir sonraki cagri ustlerine yazar.
 */
export function parselOgeleri(plots, cam, havuz) {
  const g = Data.parselGorsel;
  const kazik = g?.kazik ? img(PATHS.sprite(g.kazik)) : null;
  const tabela = g?.tabela ? img(PATHS.sprite(g.tabela)) : null;
  let n = 0;
  if (plots?.length && (kazik || tabela)) {
    const pay = Math.max(kazik?.height ?? 0, tabela?.height ?? 0);     // resim ayaktan yukari tasar
    for (const p of plots) {
      if (p.x + p.w < cam.x || p.x > cam.x + cam.w || p.y + p.h < cam.y || p.y - pay > cam.y + cam.h) continue;
      const alt = p.y + p.h;
      if (kazik) {
        const sol = p.x + kazik.width / 2, sag = p.x + p.w - kazik.width / 2;
        n = koy(havuz, n, cam, g.kazik, kazik, sol, p.y + UST_PAY);
        n = koy(havuz, n, cam, g.kazik, kazik, sag, p.y + UST_PAY);
        n = koy(havuz, n, cam, g.kazik, kazik, sol, alt);
        n = koy(havuz, n, cam, g.kazik, kazik, sag, alt);
      }
      if (tabela && !p.oid) n = koy(havuz, n, cam, g.tabela, tabela, p.x + p.w / 2, alt);
    }
  }
  havuz.liste.length = n;
  return havuz.liste;
}
