/**
 * server/net/port.js
 * ---------------------------------------------------------------------------
 * PORT BOS MU? - veritabani acilmadan once sorulur (server/index.js).
 *
 * Eski sunucu acik unutulup yenisi baslatilirsa yenisi kayitlara dokunmadan
 * cikmali: ikisi ayni dosyaya yazarsa eski sunucu 30 saniyede bir kendi
 * bildigi konumlari geri yazar. "Port dolu" hatasi yalniz listen'de, yani en
 * sonda ciksaydi is isten gecmis olurdu.
 * ---------------------------------------------------------------------------
 */
import net from 'node:net';

/** Sunucunun dinleyecegi port ve adresi dener. Doluysa EADDRINUSE ile reddeder; bossa portu birakip cozer. */
export function portuDene(port, host) {
  return new Promise((coz, reddet) => {
    const deneme = net.createServer((soket) => soket.destroy());
    deneme.once('error', reddet);
    deneme.listen(port, host, () => deneme.close(() => coz()));
  });
}
