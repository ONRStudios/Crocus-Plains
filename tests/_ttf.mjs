/**
 * tests/_ttf.mjs - TTF yazi tipinin hangi karakterleri cizebildigini okur.
 *
 * Sadece 'cmap' tablosu (format 4 ve 12). Yazi tipi dosyasi oyunun icinde
 * duruyor (assets/fonts/); Turkce harflerden biri eksikse tarayici o harfi
 * BASKA bir yazi tipiyle cizer ve kelimenin ortasinda yamuk bir harf cikar.
 * Test bunu dosyanin kendisinden yakalar.
 */
export function ttfKodlari(buf) {
  const u16 = (o) => buf.readUInt16BE(o);
  const u32 = (o) => buf.readUInt32BE(o);
  const tabloSayisi = u16(4);
  let cmap = -1;
  for (let i = 0; i < tabloSayisi; i++) {
    const kayit = 12 + i * 16;
    if (buf.toString('ascii', kayit, kayit + 4) === 'cmap') cmap = u32(kayit + 8);
  }
  const kodlar = new Set();
  if (cmap < 0) return kodlar;
  const altTablo = u16(cmap + 2);
  for (let i = 0; i < altTablo; i++) {
    const off = cmap + u32(cmap + 4 + i * 8 + 4);
    const bicim = u16(off);
    if (bicim === 4) {
      const parca = u16(off + 6) / 2;
      const sonlar = off + 14, baslar = sonlar + parca * 2 + 2;
      for (let s = 0; s < parca; s++) {
        for (let c = u16(baslar + s * 2); c <= u16(sonlar + s * 2) && c !== 0xffff; c++) kodlar.add(c);
      }
    } else if (bicim === 12) {
      const grup = u32(off + 12);
      for (let g = 0; g < grup; g++) {
        const o = off + 16 + g * 12;
        for (let c = u32(o); c <= u32(o + 4); c++) kodlar.add(c);
      }
    }
  }
  return kodlar;
}
