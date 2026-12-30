/**
 * tools/dunya/topluYaz.js
 * ---------------------------------------------------------------------------
 * BIRDEN COK DOSYAYI YA HEP YA HIC yazar. Birbirine bagli dosyalar icin: haritanin
 * yarisi yeni, resmi eski kalmasin; elle duzenlenmis harita yarim yazilip bozulmasin.
 *
 *   0) Yarida kesilmis bir yazmanin yedekleri duruyorsa (surec kapatilmis, elektrik gitmis)
 *      hicbir seye dokunulmaz: eski haritanin tek kopyasi onlar olabilir. Hepsi listelenir.
 *   1) Hepsi yanina yazilir (<ad>.yazilan), eskisinin kopyasi alinir (<ad>.eski).
 *      Yer yoksa, dosya salt okunursa burada durulur: asil dosyalara dokunulmamistir.
 *   2) Okunduktan sonra degisen dosya var mi diye bakilir (uretim surerken kullanici
 *      Tiled'da kaydetmis olabilir). Varsa durulur.
 *   3) Yeniler sirayla yerine gecer; ad degistirmek icerigi yarim birakmaz. Biri
 *      gecemezse oncekiler kopyalarindan geri alinir.
 *
 * Hepsi eszamanlidir (await yok): 2 ile 3 arasina baska is girmez.
 * ---------------------------------------------------------------------------
 */
import fs from 'node:fs';
import path from 'node:path';

const GECICI = '.yazilan', YEDEK = '.eski';

/**
 * @param {{ hedef: string, veri: string | Uint8Array, beklenen?: Uint8Array | null }[]} isler bu sirayla yerine gecer.
 *   beklenen: dosyanin okundugu zamanki icerigi, null: yoktu; verilmezse degisip degismedigine bakilmaz
 * @param {object} [secenek] goster: yol -> iletide yazan ad; degistir: ad degistirme (testler icin)
 * @throws {Error} iletisi Turkce: neyin neden yazilamadigi, dosyalarin ne halde kaldigi
 */
export function topluYaz(isler, { goster = (d) => d, degistir = fs.renameSync } = {}) {
  /** Dosya islemi; hatasi "<dosya> <neden>" olur. */
  const dene = (dosya, is) => {
    try { return is(); } catch (e) { throw e.code ? new Error(`${goster(dosya)} ${nedeni(e)}`, { cause: e }) : e; }
  };
  const ayniMi = ({ hedef, beklenen }) => {
    if (beklenen === undefined) return;
    const simdi = fs.existsSync(hedef) ? dene(hedef, () => fs.readFileSync(hedef)) : null;
    if (simdi && beklenen ? !simdi.equals(beklenen) : simdi !== beklenen) {
      throw new Error(`${goster(hedef)} araç çalışırken değişti (Tiled'da kaydedilmiş olabilir), üstüne yazılmadı. Aracı yeniden çalıştır`);
    }
  };

  const kalan = yarimKalan(isler, goster);
  if (kalan) throw new Error(kalan);

  const geciciler = [], yedekler = new Set(), gecen = [];
  let yeniKalan = [];
  try {
    for (const { hedef, veri } of isler) {
      dene(path.dirname(hedef), () => fs.mkdirSync(path.dirname(hedef), { recursive: true }));
      geciciler.push(hedef + GECICI);                      // once listeye: yarim yazilan da silinsin
      dene(hedef + GECICI, () => fs.writeFileSync(hedef + GECICI, veri, { flush: true }));
      if (!dene(hedef, () => yazilirMi(hedef))) continue;
      dene(hedef + YEDEK, () => fs.copyFileSync(hedef, hedef + YEDEK, fs.constants.COPYFILE_EXCL));
      yedekler.add(hedef);
    }
    isler.forEach(ayniMi);
    for (const is of isler) {
      ayniMi(is);
      dene(is.hedef, () => degistir(is.hedef + GECICI, is.hedef));
      gecen.push(is.hedef);
    }
  } catch (e) {
    yeniKalan = gecen.reverse().filter((hedef) => !geriAl(hedef, yedekler.has(hedef), degistir));
    if (e.constructor !== Error) throw e;                  // kod hatasi: oldugu gibi dussun
    const kalan = yeniKalan.map((h) => `${goster(h)} (${yedekler.has(h) ? `eskisi: ${goster(h + YEDEK)}` : 'eskiden yoktu'})`);
    e.message += kalan.length
      ? `.\n  Geri alınamadı, dosyaların yarısı yeni. Yeni hali kalan: ${kalan.join(', ')}. Yeniden çalıştırmadan önce eskilerini yerine koy.`
      : '.\n  Hiçbir dosya değişmedi.';
    throw e;
  } finally {
    for (const g of geciciler) sil(g);
    for (const hedef of yedekler) if (!yeniKalan.includes(hedef)) sil(hedef + YEDEK);
  }
}

/**
 * Onceki yazma yarida kesildiyse iletisi, yoksa ''. Kesinti 3. adimdaysa dosyalarin bir kismi yenidir. Yedekler
 * hedeflerin klasorlerinde aranir: kesilen calisma bu seferkinden cok dosya (baska katlari da) yaziyor olabilirdi.
 */
function yarimKalan(isler, goster) {
  if (!isler.some(({ hedef }) => fs.existsSync(hedef + YEDEK))) return '';
  const bul = (ek) => [...new Set(isler.map(({ hedef }) => path.dirname(hedef)))]
    .flatMap((klasor) => fs.readdirSync(klasor).filter((ad) => ad.endsWith(ek)).sort().map((ad) => path.join(klasor, ad)));
  const geciciler = bul(GECICI);
  // Gecicisi duran dosyaya sira gelmemistir: asli saglam, yedegi ise yarim kopyalanmis olabilir
  const yedek = (dosya) => {
    const asil = dosya.slice(0, -YEDEK.length);
    return goster(dosya) + (geciciler.includes(asil + GECICI) ? `  (${path.basename(asil)} değişmemiş, bu yedek silinebilir)` : '');
  };
  return [
    'önceki bir yazma yarıda kesilmiş: dosyaların bir kısmı yeni, bir kısmı eski olabilir. Şimdi hiçbir şey yazılmadı',
    'Yazmadan önce alınan yedekler:', ...bul(YEDEK).map((dosya) => `  ${yedek(dosya)}`),
    ...(geciciler.length ? ['Yarım kalanlar (hepsi silinebilir):', ...geciciler.map((dosya) => `  ${goster(dosya)}`)] : []),
    'Eski haline dönmek için: yedeğin adından sondaki ".eski"yi sil, şimdiki dosyanın yerine geçsin.',
    'Şimdiki dosyaların doğru olduğuna eminsen: yedekleri sil.',
    'Yedek kalmayınca aracı yeniden çalıştır.',
  ].join('\n    ');
}

/** Dosya var mi? Varsa ve ustune yazilamazsa hata. */
function yazilirMi(hedef) {
  const durum = fs.statSync(hedef, { throwIfNoEntry: false });
  if (!durum) return false;
  if (durum.isDirectory()) throw Object.assign(new Error(), { code: 'EISDIR' });
  fs.accessSync(hedef, fs.constants.W_OK);                 // salt okunuru Linux'ta ad degistirme ezerdi
  return true;
}

/** Yerine gecmis dosyayi eski haline dondurur; eskiden yoksa siler. @returns {boolean} oldu mu */
function geriAl(hedef, yedekVar, degistir) {
  try {
    if (yedekVar) degistir(hedef + YEDEK, hedef); else fs.rmSync(hedef);
    return true;
  } catch { return false; }
}

/** Kendi gecicimizi siler. Olmazsa susar (asil hatayi ortmesin); ayni adli klasore dokunmaz. */
function sil(dosya) {
  try { fs.rmSync(dosya, { force: true }); } catch { /* gecicinin ustune sonraki calisma yazar, yedek kalirsa o durup soyler */ }
}

function nedeni({ code }) {
  if (code === 'EISDIR') return 'yazılamadı: yerinde aynı adlı bir klasör var';
  if (code === 'ENOSPC') return 'yazılamadı: diskte yer yok';
  if (['EPERM', 'EACCES', 'EBUSY', 'EROFS'].includes(code)) return `yazılamadı: dosya salt okunur ya da başka bir programda açık (${code})`;
  return `yazılamadı (${code})`;
}
