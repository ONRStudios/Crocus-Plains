/**
 * Tarayicisiz panel: client/js/ui/panels.js'in kullandigi kadar DOM. Ice aktarilinca document ve
 * addEventListener yerine gecer, '/shared/...' adreslerini diske baglar.
 *
 * Secici ilk soruldugunda bos bir dugum dogar ve hep ayni dugum doner; pencereler (#panel-...) index.html'deki
 * gibi gizli baslar. Yerlesim ve olay akisi yok: dugmeye basmak onclick'i cagirmaktir. Kullanan: shops.
 */
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve: (ad, baglam, sonraki) => (ad.startsWith('/shared/')
    ? { url: pathToFileURL(ROOT + ad).href, shortCircuit: true } : sonraki(ad, baglam)),
});

class Dugum {
  constructor() {
    this.children = []; this.style = {}; this.dataset = {}; this.textContent = ''; this.siniflar = new Set(); this.icindekiler = new Map();
    const s = this.siniflar;
    this.classList = {
      add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c),
      toggle: (c, acik = !s.has(c)) => { if (acik) s.add(c); else s.delete(c); },
    };
  }
  set className(v) { this.siniflar.clear(); for (const c of v.split(' ')) this.siniflar.add(c); }
  set innerHTML(v) { if (v !== '') throw new Error('sahte DOM yalniz bosaltmayi bilir'); this.children = []; }
  appendChild(d) { this.children.push(d); return d; }
  append(...d) { this.children.push(...d); }
  addEventListener() {}
  /** Alttaki dugum: sinifi tutan cocuk, yoksa bos bir dugum. */
  querySelector(secici) {
    const c = this.children.find((d) => d.siniflar.has(secici.slice(1)));
    if (c) return c;
    if (!this.icindekiler.has(secici)) this.icindekiler.set(secici, new Dugum());
    return this.icindekiler.get(secici);
  }
}

const sayfa = new Map();
const bul = (secici) => {
  if (!sayfa.has(secici)) {
    const d = new Dugum();
    if (secici.startsWith('#panel-')) d.classList.add('hidden');
    sayfa.set(secici, d);
  }
  return sayfa.get(secici);
};
const sekme = (tab) => { const d = new Dugum(); d.dataset.tab = tab; return d; };
const SEKMELER = ['sells', 'buys'].map(sekme);

globalThis.addEventListener ??= () => {};
globalThis.document = {
  createElement: () => new Dugum(), addEventListener() {}, removeEventListener() {},
  querySelector: bul, querySelectorAll: (secici) => (secici === '#panel-shop .shop-tabs button' ? SEKMELER : []),
};

/** Dukkan penceresinin o anki satirlari ve (varsa) ipucu yazisi. */
export function dukkanPenceresi() {
  const liste = bul('#shop-list').children;
  return {
    satirlar: liste.filter((d) => d.siniflar.has('shop-row')).map((d) => {
      const yazi = d.querySelector('.shop-text'), dugme = d.querySelector('.shop-btn');
      return {
        ad: yazi.querySelector('.shop-item').textContent, fiyat: parseInt(yazi.querySelector('.shop-price').textContent, 10),
        dugme: dugme.textContent, kapali: !!dugme.disabled, bas: (e) => dugme.onclick(e),
      };
    }),
    yazi: liste.find((d) => d.siniflar.has('panel-hint'))?.textContent ?? null,
  };
}
export const sekmeyeBas = (tab) => SEKMELER.find((d) => d.dataset.tab === tab).onclick();
