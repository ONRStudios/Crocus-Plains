/**
 * tools/ikonlar/palet.js
 * ---------------------------------------------------------------------------
 * IKONLARIN ORTAK PALETI (gorsel yenileme 1. parca).
 *
 * Her ikon 16x16 harf izgarasidir; bir harf = bir renk, '.' = saydam.
 * Butun ikonlar AYNI paleti kullanir: ayni malzeme her ikonda ayni renk
 * (bakir her yerde ayni turuncu, mese her yerde ayni kahve). Yeni renk
 * gerekirse buraya eklenir, ikona degil.
 *
 * Aileler ucer ton: ISIK (sol ust) / ORTA / GOLGE (sag alt). Dis cizgi K:
 * saf siyah degil, sicak koyu kahve.
 * ---------------------------------------------------------------------------
 */
export const PALET = {
  // Cizgi ve notr
  K: '#3b2a2a',  // dis cizgi
  1: '#ffffff',  // parlama
  2: '#f3e8d2',  // krem / kagit / kemik
  3: '#c9c0d6',  // cam parlamasi
  4: '#2b2233',  // derin golge / delik

  // Ahsap (mese ve islenmis tahta)
  a: '#f0cf96', A: '#d8a466', w: '#a8723f', W: '#7a4e2c', X: '#5a3820',
  // Cam kabugu (kizil) ve hus (beyaz)
  p: '#9a5a38', P: '#6e3a24',
  v: '#f2ece2', V: '#c9c0b2',
  // Saman / bugday / ip
  y: '#f6d88a', Y: '#d9a84a', u: '#a8782e',
  // Tas
  r: '#b0a89e', R: '#8a8178', q: '#66605a',
  // Komur
  m: '#8c8a9c', n: '#4a4552', N: '#2e2a34',
  // Bakir
  c: '#f6be86', C: '#e08a48', o: '#a85a2a',
  // Demir
  i: '#dde3e8', I: '#9aa3ad', j: '#646d78',
  // Celik (mavimsi)
  s: '#dceaf8', S: '#8fa8c4', t: '#566a86',
  // Altin / safran
  g: '#ffe28a', G: '#e9a93f', h: '#a8752a',
  // Kil / patates (toprak kahve)
  e: '#ddb08e', E: '#b77d62', f: '#86563f',
  // Tugla / pas
  b: '#e8866a', B: '#b4553a', F: '#7e3a28',
  // Kirmizi (meyve, et, iksir)
  5: '#ff9a8a', 6: '#e04848', 7: '#962838',
  // Yesil (yaprak, ot, iksir)
  l: '#b4e486', L: '#6fb35a', d: '#3d7a3a', D: '#25502a',
  // Mavi (su, iksir)
  8: '#b0e0ff', 9: '#4a9ae0', 0: '#2a5a9a',
  // Turkuaz (ay mantari: dunyadaki cizimin renkleri)
  M: '#d2fff2', O: '#6fe6dc', Q: '#3aa6a8',
  // Mor (cigdem, buyu)
  x: '#cdb6f2', Z: '#a283d8', z: '#6d55a3',
  // Deri / kumas tonlari
  k: '#c58a56', T: '#94603a', H: '#6a4026',
};
