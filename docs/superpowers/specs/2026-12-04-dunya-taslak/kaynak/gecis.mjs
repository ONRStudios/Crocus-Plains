// Gecis takimlari katalogu: her satir bir cift, 16 kose kombinasyonu (bit 0 = sadece taban)
import { Tuval } from './firca.mjs';
import { kaydet } from './onizle.mjs';
import { cim, acikTakimi, yolTakimi, kumTakimi, suTakimi, derinTakimi, kumDoku, suDoku, CESIT } from './arazi.mjs';
const K = 16, ARA = 3, SOL = 3;
const CIM = cim(0);
const satir = [
  ['cim > acik cim', [CIM], acikTakimi],
  ['cim > yol', [CIM], yolTakimi],
  ['cim > kum (kiyi)', [CIM], kumTakimi],
  ['kum > sig su', [CIM, kumDoku], suTakimi[0]],
  ['sig su > derin', [CIM, kumDoku, suDoku[0]], derinTakimi],
];
const W = SOL + 16 * (K + ARA), H = ARA + satir.length * CESIT * (K + ARA) + (satir.length - 1) * 6;
const t = new Tuval(W, H);
t.kutu(0, 0, W, H, '#1b1622');
let y = ARA;
for (const [, tabanlar, takim] of satir) {
  for (let c = 0; c < CESIT; c++) {
    for (let bit = 0; bit < 16; bit++) {
      const x = SOL + bit * (K + ARA);
      tabanlar.forEach((b) => t.bas(b, x, y));
      if (bit) t.bas(takim, x, y, { kaynak: [bit * K, (bit === 15 ? 0 : c) * K, K, K] });
    }
    y += K + ARA;
  }
  y += 6;
}
kaydet(t, process.argv[2], 4);
console.log('ok', W, H);
