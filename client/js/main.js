/**
 * client/js/main.js
 * ---------------------------------------------------------------------------
 * CROCUS PLAINS - ISTEMCI GIRIS NOKTASI
 *
 * Akis:
 *   1. data/*.json icerik tanimlarini cek
 *   2. Giris ekrani (isim + gorunum) - onizleme PNG'lerden cizilir
 *   3. Tum PNG'leri yukle
 *   4. WebSocket ile baglan, WELCOME'i bekle
 *   5. Tiled haritayi yukle, cizim hattini kur
 *   6. Oyun dongusu: girdi -> tahmin -> interpolasyon -> cizim
 *
 * ISTEMCI HICBIR SEYE KARAR VERMEZ. Sadece niyet gonderir, durumu gosterir.
 * ---------------------------------------------------------------------------
 */
import { DIRECTIONS, INTERACT_RANGE, PORTAL_USE_RANGE, ENTITY, HOTBAR_SLOTS, TILE_SIZE } from '/shared/constants.js';
import { C2S, S2C } from '/shared/protocol.js';
import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE, appearanceLabel } from '/shared/paperdoll.js';
import { entityStationKey } from '/shared/stations.js';
import { ZEMIN_KARE, cizgiKareleri } from '/shared/parselZemin.js';

import { loadContentData, loadImages, buildImageManifest, loadSurfaceMasks, buildMaskManifest, loadImage, PATHS, Data } from './assets.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { ClientWorld } from './world.js';
import { LocalPlayer } from './localPlayer.js';
import { Renderer } from './render/renderer.js';
import { HEDEF_MENZILI, hedefBilgisi, saldiriHedefMenzili } from './etkilesim.js';
import { FRAMES_PER_DIR, KARAKTER_BOY, mobDeadSize } from './render/sprites.js';
import { loadTiledMap, TilemapRenderer } from './render/tilemap.js';
import { HaritaOnbellek } from './render/haritaOnbellek.js';
import { Hud } from './ui/hud.js';
import { Panels } from './ui/panels.js';
import { $ } from './ui/common.js';
import { GirisSahnesi } from './ui/giris.js';
import { girisAyariniAl, girisAkisiKur } from './ui/girisAkisi.js';

const canvas = $('#game');
const loginScreen = $('#login');
const statusLine = $('#login-status');
const nameInput = $('#name');
const playBtn = $('#play');
const transitionScreen = $('#transition');
const transitionLabel = $('#transition-label');
/* Giris ekraninin hareketli manzarasi - sadece giris gorunurken doner. */
const girisSahnesi = new GirisSahnesi($('#login-bg'));

const net = new Net();
const input = new Input();
const world = new ClientWorld();
const local = new LocalPlayer(world, net);
const renderer = new Renderer(canvas, world);
let hud = null;
let panels = null;

const appearance = { ...DEFAULT_APPEARANCE };
let girisAkisi = null;     // firebase modunda hesap adimlari (dev modunda null)
let running = false;
let target = null;          // etkilesime girilecek entity
let portalTarget = null;    // etkilesime girilecek kapi (haritanin parcasi, entity degil)
let hedef = null;           // ikisinden secilenin adi, rozeti ve ust bandi (etkilesim.js)
let transitioning = false;  // sahne degisiyor: girdi gonderme, cizim yapma

/* ==========================================================================
 * GIRIS EKRANI
 * ========================================================================== */

const SWATCH_PX = 26;      // .choices button olcusu (client/css/style.css)
const PREVIEW_PX = 96;     // .preview olcusu (client/css/style.css)

/**
 * GORUNUM SECENEKLERI  (BLOK C)
 *
 * Ten rengi 9 secenek, aciktan koyuya - ve TAMAMEN KOZMETIKTIR: hicbir pasif
 * ya da fraksiyon ten rengine bagli degil (bkz. shared/paperdoll.js).
 *
 * Dugmenin uzerinde sprite'in KENDISI gorunur: PNG'den "asagi bakan idle"
 * hucresi kirpilir. HUCRE OLCUSU KODA YAZILMAZ - PNG genisliginden turetilir
 * (sheet / 4 sutun). Sanatci hucreyi 48x48 yaparsa burada tek satir degismez.
 */
async function buildAppearanceChoices() {
  const mk = async (key, containerId) => {
    const box = $(containerId);
    box.innerHTML = '';
    for (const name of APPEARANCE_OPTIONS[key]) {
      const b = document.createElement('button');
      b.title = appearanceLabel(name);
      b.dataset.value = name;
      b.classList.toggle('on', appearance[key] === name);
      b.style.backgroundPosition = '0px 0px';        // sutun 0, satir 0 = asagi bakan idle
      b.style.imageRendering = 'pixelated';
      try {
        const im = await loadImage(PATHS.character(name));
        b.style.backgroundImage = `url('${im.src}')`;   // loadImage'in surum ekli adresi (eski onbellek gorunmesin)
        const cell = im.width / FRAMES_PER_DIR;
        b.style.backgroundSize = `${im.width * (SWATCH_PX / cell)}px auto`;
      } catch { /* eksik PNG - dugme bos kalir, oyun yine acilir */ }
      b.addEventListener('click', () => {
        appearance[key] = name;
        [...box.children].forEach((c) => c.classList.toggle('on', c === b));
        updateAppearanceNote();
        drawPreview();
      });
      box.appendChild(b);
    }
  };
  await mk('base', '#choice-base');
  await mk('hair', '#choice-hair');
  updateAppearanceNote();
}

function updateAppearanceNote() {
  const note = $('#appearance-note');
  if (note) note.textContent = `${appearanceLabel(appearance.base)} ten · ${appearanceLabel(appearance.hair)}`;
}

/**
 * Onizleme: "asagi bakan idle" hucresinin TAMAMI cizilir.
 * Cizim hucrenin alt-ortasinda oturur; hucrenin ustundeki bosluk paperdoll
 * payidir (sapka, mizrak). Onizlemede de o bosluk gorunur - oyundaki gibi.
 */
async function drawPreview() {
  const cv = $('#preview');
  const katmanlar = [];
  for (const name of [appearance.base, appearance.hair]) {
    try { katmanlar.push(await loadImage(PATHS.character(name))); }
    catch { /* eksik PNG - sessizce gec */ }
  }
  if (!katmanlar.length) return;

  // Tam sayi buyutme: pixel art bulanmasin diye tuval hucrenin tam kati olur
  const cell = katmanlar[0].width / FRAMES_PER_DIR;
  const kat = Math.max(1, Math.floor(PREVIEW_PX / cell));
  if (cv.width !== cell * kat) { cv.width = cv.height = cell * kat; }

  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, cv.width, cv.height);
  for (const im of katmanlar) {
    const c = im.width / FRAMES_PER_DIR;
    g.drawImage(im, 0, 0, c, c, 0, 0, cv.width, cv.height);
  }
}

function initLogin() {
  nameInput.value = localStorage.getItem('crocus.name') || '';
  const savedApp = localStorage.getItem('crocus.appearance');
  if (savedApp) {
    try { Object.assign(appearance, JSON.parse(savedApp)); } catch { /* yoksay */ }
  }
  buildAppearanceChoices();
  drawPreview();

  playBtn.addEventListener('click', () => { if (!girisAkisi) startGame(); });

  /**
   * ISIM KUTUSU (BLOK L #31: "e, t gibi harfler yazilmiyordu")
   * Oyun tuslari belgeye baglidir; metin kutusundayken devreye girmemeli.
   * Iki katmanli koruma: burada odak bayragi, input.js'te de hedef kontrolu.
   */
  nameInput.addEventListener('focus', () => input.setTextFocus(true));
  nameInput.addEventListener('blur', () => input.setTextFocus(false));
  nameInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { if (girisAkisi) playBtn.click(); else startGame(); }
  });
}

/* ==========================================================================
 * HESAP GIRISI (firebase modu)
 * Dev modunda hicbir sey yapmaz: giris yukaridaki ad + gorunus akisidir.
 * Adimlarin DOM baglantisi client/js/ui/girisAkisi.js'te, kurallar ui/hesap.js'te.
 * ========================================================================== */

async function hesapGirisiniKur() {
  const ayar = await girisAyariniAl();
  if (ayar.mode !== 'firebase') return;
  girisAkisi = girisAkisiKur({
    firebase: ayar.firebase,
    input,
    oyunaGir,
    oyundaMi: () => running,
    adKutusu: nameInput,
  });
}

/* ==========================================================================
 * SAHNE YUKLEME
 * Hem ilk girise hem de sahneler arasi gecise ayni yol hizmet eder.
 * ========================================================================== */

/**
 * Sahnenin saat ve hava bilgisini HUD'a gecirir (BLOK H).
 * Ayri durmasi sart: loadScene ILK GIRISTE hud'dan once calisiyor, o yuzden
 * bilgi once world'e yaziliyor ve hud kurulunca burasi tekrar cagriliyor.
 */
function applySceneTime() {
  if (!hud || !world.sceneTime) return;
  hud.setSceneTime(world.sceneTime);
  hud.setWeather(world.weather);
}

/** Son dis harita bellekte kalir: dukkandan cikinca yeniden inmez, cozulmez. */
const haritaOnbellek = new HaritaOnbellek(async (adres) => {
  const { map, tilesets } = await loadTiledMap(adres);
  return { map, tilemap: new TilemapRenderer(map, tilesets) };
});
/** Son baslayan yuklemenin sirasi: gec inen eski harita yeni sahnenin ustune yazilmaz. */
let yuklemeSirasi = 0;

/** @returns sahne kuruldu mu (harita inerken baska sahneye gecildiyse false) */
async function loadScene(info) {
  const no = ++yuklemeSirasi;
  /* Kesif sisi sahne bilgisiyle birlikte gelir (sunucu karar verir, biz cizeriz).
   * Harita inmeden ONCE yazilir: vardigin yerin hucreleri harita inerken gelir ve
   * bir daha yollanmaz; sonra yazilsaydi tam maske onlari silerdi. */
  world.applyFog(info.fog, info.sis);
  const { map, tilemap } = await haritaOnbellek.getir(`/${info.map}`, { indoor: !!info.indoor });
  if (no !== yuklemeSirasi) return false;
  world.setMap(map);
  renderer.setTilemap(tilemap);
  world.sceneId = info.id;
  world.sceneName = info.name || info.id;
  world.light = info.light ?? 1;
  world.phase = info.phase ?? 'day';
  /* Saati ve rengi yerel yurutebilmek icin: gunun uzunlugu ve ic mekan mi.
   * Ic mekanda faz islemez - orada sunucunun sabit parlakligi gecerlidir. */
  world.dayLengthMs = (info.dayLengthMin ?? 48) * 60000;
  world.indoor = !!info.indoor;
  world.timeOfDay = info.timeOfDay ?? 0.2;
  /* Gunun uzunlugu ve baslangic saati SAHNEDEN gelir: HUD saati iki sunucu
   * paketi arasinda kendi yurutebilsin diye (BLOK H). */
  world.weather = info.weather ?? 'clear';
  // Gecisin ortasinda giren oyuncu da ayni noktadan devam etsin
  world.weatherPrev = info.weatherPrev ?? world.weather;
  /* Sunucu saatini YEREL saate cevir: cizim Date.now() ile karsilastiracak.
   * Cevrilmezse gecis, ping farki kadar erken ya da gec baslar. */
  world.weatherAt = info.weatherAt ? info.weatherAt - net.serverTimeOffset : 0;
  world.sceneTime = info;
  // ILK GIRISTE HUD HENUZ YOK: bu fonksiyon giris akisinda hud'dan once
  // calisiyor. Bilgi world'e yazildi; hud kurulunca applySceneTime okuyacak.
  applySceneTime();
  // Arazi sinirlari sahne bilgisiyle beraber geldi (BLOK E1)
  world.applyPlots({ sceneId: info.id, size: info.plotSize, plots: info.plots || [] });
  return true;
}

/**
 * SAHNE KARTI - gecis sirasindaki siyah ekran.
 *
 * Harita bazen 100 ms'de iniyor; kart goz kirpmasi gibi gecip gidiyordu ve
 * nereye vardigini okuyamiyordun. O yuzden kart bir SURE ekranda TUTULUR:
 * yukleme daha hizli bittiyse kalan sure beklenir, daha yavas bittiyse
 * beklenmez. Yani gecis hicbir zaman bu sureden KISA gorunmez.
 */
const SCENE_CARD_MS = 2000;
let transitionShownAt = 0;

function showTransition(on, name = '') {
  if (on) {
    transitionShownAt = performance.now();
    transitionLabel.textContent = name || 'Yükleniyor...';
    transitionScreen.classList.remove('hidden');
  } else {
    transitionScreen.classList.add('hidden');
  }
}

/** Kartin ekranda kalmasi gereken sure dolana kadar bekler. */
function transitionHold() {
  const kalan = SCENE_CARD_MS - (performance.now() - transitionShownAt);
  return kalan > 0 ? new Promise((r) => setTimeout(r, kalan)) : Promise.resolve();
}

let gecisNo = 0;            // son baslayan sahne gecisi

/**
 * SUNUCU "sahne degistin" dedi.
 *
 * SIRALAMA KRITIK: temizlik ve kilit await'ten ONCE olmali. Yeni sahnenin
 * snapshot'lari harita inerken cat kapi gelir; o ana kadar eski sahnenin
 * entity'leri silinmis, girdi gonderimi durmus olmalidir. Sahne kimligi de
 * oyle: harita inerken yeni sahneden gelen yildirim eski sahneye yazilmasin.
 *
 * UST USTE GECIS: bellekteki harita hemen gelir, once istenen dukkan ondan SONRA
 * inebilir. Eskiyen gecis ne konumu degistirir ne de karti kaldirir.
 */
async function enterScene(m) {
  const no = ++gecisNo;
  transitioning = true;
  world.sceneId = m.scene.id;
  world.clearEntities();
  target = null;
  portalTarget = null;
  hedef = null;
  hud.setTarget(null);
  hud.setProgress({ active: false });
  panels.closeAll();
  setBuildMode(null);
  showTransition(true, m.scene?.name || '');

  try {
    if (!await loadScene(m.scene)) return;
    local.reset(m.you.x, m.you.y, DIRECTIONS[m.you.f] ?? 'down');
    hud.setTime({ tod: world.timeOfDay, phase: world.phase, light: world.light });
    hud.addChat({ text: `${world.sceneName}`, channel: 'system' });
  } catch (e) {
    console.error(e);
    if (no === gecisNo) hud.toast('Harita yüklenemedi. Sayfayı yenile.', 'err');
  } finally {
    // Harita hazir olsa bile kart suresini doldur - nereye vardigin okunsun
    await transitionHold();
    if (no === gecisNo) {
      showTransition(false);
      transitioning = false;
    }
  }
}

/* ==========================================================================
 * OYUNA GIRIS
 * ========================================================================== */

/**
 * ayar yoksa DEV girisi (ad + gorunus, bugunku gibi). Firebase modunda
 * girisAkisi.js su alanlari verir: durum (mesaj satiri), hello (token + ad),
 * adGerekli, hata(e), basarili(welcome).
 */
/** DEV girisi: ad + gorunus. Parametre ALMAZ - olay nesnesi hicbir zaman ayar sanilmasin. */
async function startGame() {
  return girisCekirdegi(null);
}

/** Firebase girisi (girisAkisi.js'ten): ayar zorunlu. */
async function oyunaGir(ayar) {
  return girisCekirdegi(ayar);
}

async function girisCekirdegi(ayar) {
  const durum = ayar ? ayar.durum : statusLine;
  const name = nameInput.value.trim();
  const adGerekli = ayar ? ayar.adGerekli : true;
  if (adGerekli && name.length < 2) { durum.textContent = 'En az 2 karakterlik bir isim yaz.'; return; }

  // Kopan oturumdan yarim kalmis sahne gecisi: karti, kilidi ve gec gelen hatasi bu girise karismasin
  gecisNo++;
  transitioning = false;
  showTransition(false);

  if (!ayar) playBtn.disabled = true; // firebase modunda kilidi kilitliCalistir yonetir
  durum.textContent = 'Görseller yükleniyor...';

  try {
    await loadImages(buildImageManifest(APPEARANCE_OPTIONS));
    // Yuzey maskeleri (BLOK W3): yoksa sprite on yuz sayilir, oyun bekletmez
    await loadSurfaceMasks(buildMaskManifest());

    durum.textContent = 'Sunucuya bağlanılıyor...';
    const hello = ayar ? await ayar.hello() : { name };
    if (adGerekli) hello.appearance = appearance;
    const welcome = await net.connect(hello);
    if (ayar) ayar.basarili(welcome);

    durum.textContent = 'Harita yükleniyor...';
    const kuruldu = await loadScene(welcome.scene);

    world.selfId = welcome.you.id;
    // Arazi sahipligi karakter kimligiyle esleşir (BLOK E1)
    world.selfCharacterId = welcome.you.characterId;
    // Harita inerken baska sahneye gecildiyse yeri o gecis yazdi (enterScene)
    if (kuruldu) local.reset(welcome.you.x, welcome.you.y);

    localStorage.setItem('crocus.name', welcome.you.name);
    localStorage.setItem('crocus.appearance', JSON.stringify(appearance));

    hud = new Hud(net, input);
    panels = new Panels(net, hud, world, local);
    // Insa panelindeki dugmeler yerlestirme/sokme modunu buradan degistirir
    panels.onBuildMode = setBuildMode;
    wireNet();
    // Harita inerken gelen mesajlar (ilk snapshot dahil) simdi teslim edilsin
    const bekleyen = net.ready();
    if (bekleyen) console.info(`[ag] giris sirasinda bekleyen ${bekleyen} mesaj islendi`);
    input.attach(canvas);

    loginScreen.classList.add('hidden');
    girisSahnesi.durdur();
    hud.show();
    applySceneTime();                       // saat uzunlugu + hava (BLOK H)
    hud.setTime({ tod: world.timeOfDay, phase: world.phase, light: world.light });

    // Hata ayiklama kolu: tarayici konsolundan __crocus ile her seye bakabilirsin
    window.__crocus = {
      net, input, world, local, renderer, hud, panels, Data,
      ileri: (sn) => renderer.ileri(sn),
      kirp: (...a) => renderer.kirp(...a),
    };

    hud.addChat({ text: `${world.sceneName}, hoş geldin ${welcome.you.name}.`, channel: 'system' });
    if (welcome.you.isNew) {
      hud.toast('Çantanda bir balta ve kazma var. E ile ağaç kes.', 'info');
    }

    running = true;
    requestAnimationFrame(loop);
  } catch (e) {
    console.error(e);
    if (ayar) ayar.hata(e);
    else { statusLine.textContent = e.message || 'Bağlantı kurulamadı.'; playBtn.disabled = false; }
  }
}

/* ==========================================================================
 * AG OLAYLARI
 * ========================================================================== */

function wireNet() {
  net.on(S2C.SNAPSHOT, (m) => world.applySnapshot(m));

  net.on(S2C.SELF, (m) => {
    local.onServerSelf(m);
    hud.setVitals(m);
    panels.setVitals(m);
  });

  // Karakter penceresi: statlar SUNUCUDA hesaplanir, istemci sadece gosterir
  net.on(S2C.STATS, (m) => {
    panels.setStats(m);
    /* TAHMIN ICIN: bu yuzde ekipmani VE aktif etkileri (aclik, karanlik,
     * yagmur) birlikte tasiyor - sunucunun hiz hesabinda kullandigi sayinin
     * ta kendisi. Buraya yazilmazsa istemci gercekte olmayan bir hizla
     * kosar ve sunucu her tick geri ceker; bu da "kasma" olarak hissedilir. */
    local.moveSpeedPct = m.moveSpeed ?? 0;
  });

  net.on(S2C.INVENTORY, (m) => {
    hud.setInventory(m);
    panels.setInventory(m);
    /* AGIRLIK TAHMINE GIRER: asiri yuk sunucuda hizi %35'e kadar dusuruyor.
     * Istemci bunu bilmezse dolu cantayla yuruyen oyuncu surekli geri
     * cekilir. Ekipmanin hiz bonusunu artik burada TOPLAMIYORUZ - o zaten
     * STATS icindeki moveSpeed'in bir parcasi; iki yerden toplamak cift
     * sayardi. */
    local.weight = m.weight ?? 0;
    local.maxWeight = m.maxWeight ?? local.maxWeight;
  });

  net.on(S2C.SKILLS, (m) => {
    panels.setSkills(m.lines);
    if (m.open) panels.open('skills');
  });

  net.on(S2C.PROGRESS, (m) => hud.setProgress(m));
  net.on(S2C.TOAST, (m) => hud.toast(m.text, m.kind));
  // Menzilli vurusun atisi (canlinin ya da oyuncunun) - sadece cizim (BLOK F)
  net.on(S2C.SHOT, (m) => renderer.addShot(m));
  net.on(S2C.CHAT, (m) => hud.addChat(m));
  // Yeni yer gezildi: harita panelindeki sis oradan acilsin
  net.on(S2C.MAP_FOG, (m) => world.revealFog(m.add));

  net.on(S2C.XP, (m) => {
    const name = Data.skills[m.skill]?.name ?? m.skill;
    hud.toast(`+${m.amount} ${name}`, m.levelUp ? 'levelup' : 'loot');
  });

  net.on(S2C.TIME, (m) => {
    world.timeOfDay = m.tod;
    world.light = m.light;
    world.phase = m.phase;
    if (m.weather !== undefined && m.weather !== world.weather) {
      world.weatherPrev = world.weather;
      world.weatherAt = Date.now();
      world.weather = m.weather;
      hud.setWeather(m.weather);
    }
    hud.setTime(m);
  });

  // HAVA DEGISTI (BLOK H) - karari sunucu verdi, istemci sadece cizer
  net.on(S2C.WEATHER, (m) => {
    /* Sunucu degisim ANINI yolluyor, ilerlemeyi degil: gecis boyunca
     * saniyede 10 paket yerine tek paket, ve iki taraf ayni egriyi izler. */
    world.weatherPrev = m.prev ?? world.weather;
    world.weatherAt = m.at ? m.at - net.serverTimeOffset : Date.now();
    world.weather = m.id;
    hud.setWeather(m.id);
  });

  // Yildirim dustu: hasar sunucuda islendi, buradaki tek is carpma hissi
  net.on(S2C.BOLT, (m) => renderer.addBolt(m));

  // BASKA SAHNEYE GECTIN - karari sunucu verdi, istemci sadece uygular
  net.on(S2C.SCENE_CHANGE, (m) => { enterScene(m); });

  net.on(S2C.DIALOG, (m) => panels.showDialog(m));

  net.on(S2C.STATION, (m) => {
    panels.setNearStation({ station: m.station, name: m.name });
    panels.open('craft');
  });

  net.on(S2C.SHOP, (m) => panels.showShop(m));

  /**
   * ARAZI SINIRLARI (BLOK E1) - sahneye girerken tam liste, sahiplik
   * degisince tek satirlik yama gelir. Cizimi renderer yapar.
   */
  net.on(S2C.PLOTS, (m) => world.applyPlots(m));

  // Tapu masasi: bos parseller, bedel ve sartlar - hepsi sunucudan
  net.on(S2C.LAND_OFFICE, (m) => panels.showLandOffice(m));

  // Insa menusu ve sandik (BLOK E2)
  net.on(S2C.BUILD_MENU, (m) => panels.showBuildMenu(m));
  // Tabela: dunyadaki sabit yazar, arazidekini sahibi duzenler
  net.on(S2C.SIGN, (m) => panels.showSign(m));
  net.on(S2C.STORAGE, (m) => panels.showStorage(m));

  // Pazar standi (BLOK E3) - bos/kiralik, benim, satista ya da sahipsiz
  net.on(S2C.STALL, (m) => panels.showStall(m));

  // Kiralik bina tabelasi (BLOK E4)
  net.on(S2C.RENTAL, (m) => panels.showRental(m));



  // Ulasim: tek tip istasyon, iki hat. Fark menudeki resimde.
  // (BLOK B - tramvay iptal, yerine at arabasi / karavan)
  net.on(S2C.TRAVEL, (m) => panels.showTravel(m));

  net.on(S2C.ERROR, (m) => hud.toast(m.message || m.code, 'err'));

  net.on('close', () => {
    // Sunucu yeni haritayla kalkmis olabilir. Bu dinleyici ilk giris bitince baglanir; sonraki
    // girislerde giris surerken kopan baglanti da bosaltir.
    haritaOnbellek.bosalt();
    /* Oyun acik degilken gelen kapanis (bu dinleyici ONCEKI oturumdan kalma,
     * yeni bir giris denemesi reddedildi): giris akisinin gercek hata mesajini
     * "Bağlantı koptu" ile ezme. Oyun aciksa (dev dahil) davranis aynen. */
    if (!running) return;
    running = false;
    loginScreen.classList.remove('hidden');
    girisSahnesi.baslat();
    playBtn.disabled = false;
    if (girisAkisi) girisAkisi.baglantiKoptu(); // adimSec'in sectigi adima don
    else statusLine.textContent = 'Bağlantı koptu. Sayfayı yenile.';
  });
}

/* ==========================================================================
 * INSAAT MODU  (BLOK E2)
 *
 * Panel NE kurulacagini secer, fare NEREYE kurulacagini gosterir. Buradaki
 * gecerlilik kontrolu bir ONIZLEMEDIR - hayalet yesil yaniyor diye kurulur
 * anlamina gelmez. Son sozu her zaman sunucu soyler.
 * ========================================================================== */
let buildMode = null;              // { kind:'place', def } | { kind:'remove' } | { kind:'repair' } | null

function setBuildMode(mode) {
  buildMode = mode;
  renderer.ghost = null;
  zeminBirak();
  panels.setBuildMode(mode);
  if (mode?.def?.kind === 'floor') panels.close('build');      // pencere surukleyecegin yeri kapatmasin
  if (mode?.kind === 'place') hud.toast(`${mode.def.name} — ${mode.def.kind === 'floor' ? 'basılı tutup sürükle' : 'yeri seç'}, Esc ile vazgeç`, 'info');
}

/** Bir yapinin kapladigi tile'lar (sol-ust kosesinden). */
function buildTiles(def, tx, ty) {
  const w = def.tiles?.w ?? 1, h = def.tiles?.h ?? 1;
  const out = [];
  for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) out.push(`${x},${y}`);
  return out;
}

/** Dunyada duran yapilarin kapladigi tile'lar. */
function occupiedTiles() {
  const dolu = new Set();
  for (const e of world.entities.values()) {
    if (e.t !== ENTITY.BUILD) continue;
    const def = Data.buildables[e.k];
    if (!def) continue;
    const w = def.tiles?.w ?? 1, h = def.tiles?.h ?? 1;
    const tx = Math.round(e.x / TILE_SIZE - w / 2);
    const ty = Math.round(e.y / TILE_SIZE - h);
    for (const k of buildTiles(def, tx, ty)) dolu.add(k);
  }
  return dolu;
}

/** Fare nerede duruyorsa oraya hayalet koy ve kabaca gecerli mi diye bak. */
/**
 * CAPA ELDEYSE onundeki tile'a yesil/kirmizi kare koyar.
 *
 * Insaat hayaletinden farki NISAN ALMA: insaatta fareyle yer secersin,
 * capada onunde durdugun kareye bakarsin. Toprak islemek bir yer secme
 * isi degil, bulundugun yerde yaptigin bir is.
 *
 * @returns {boolean} kare yesil mi (E ile islenebilir mi)
 */
function updateHoeGhost() {
  const def = Data.buildables?.farm_plot;
  const el = panels.inventory?.equip?.mainhand;
  const capaVar = !!el && Data.items[el.item]?.tool?.type === 'hoe';
  if (!def || !capaVar) return false;

  // Onundeki tile - baktigin yon neresiyse orasi
  const yon = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[local.state.facing] || [0, 1];
  const tx = Math.floor(local.renderX() / TILE_SIZE) + yon[0];
  const ty = Math.floor(local.renderY() / TILE_SIZE) + yon[1];

  const merkezX = (tx + 0.5) * TILE_SIZE;
  const merkezY = (ty + 1) * TILE_SIZE;
  const parsel = world.plotAt(merkezX, merkezY - 1);

  let ok = !!parsel && parsel.oid === world.selfCharacterId;
  if (ok && occupiedTiles().has(`${tx},${ty}`)) ok = false;      // zaten bir sey var
  if (ok && world.map?.isSolidTile?.(tx, ty)) ok = false;         // kaya, su, duvar

  renderer.ghost = { def, tx, ty, ok };
  return ok;
}

/* --- Zemin doseme: basili tutup surukleyince gecilen kareler dosenir -------- */
const ZEMIN_ARALIK_MS = 100;       // saniyede en cok 10 mesaj: sunucunun eylem kotasi 30
let zeminSon = null;               // surukleme sirasinda dosenen son kare
let zeminKuyruk = [];              // henuz yollanmayan kareler
let zeminYollandi = 0;

function zeminBirak() { zeminSon = null; zeminKuyruk = []; }

/** Her karede: hayalet kare ve basili farenin gectigi kareler. */
function zeminDose(def, now) {
  const w = renderer.toWorld(input.mouse.x, input.mouse.y);
  const kare = [Math.floor(w.x / TILE_SIZE), Math.floor(w.y / TILE_SIZE)];
  const parsel = world.plotAt(local.renderX(), local.renderY());
  const benim = !!parsel && parsel.oid === world.selfCharacterId;
  const icinde = ([tx, ty]) => benim && world.plotAt((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE) === parsel;
  renderer.ghost = { def, tx: kare[0], ty: kare[1], ok: icinde(kare) };

  if (input.mouse.down && zeminSon && (zeminSon[0] !== kare[0] || zeminSon[1] !== kare[1])) {
    zeminKuyruk.push(...cizgiKareleri(zeminSon, kare).slice(1).filter(icinde));
    zeminSon = kare;
  }
  if (!input.mouse.down) zeminSon = null;
  if (zeminKuyruk.length && now - zeminYollandi >= ZEMIN_ARALIK_MS) {
    net.send(C2S.PLOT_FLOOR, { objectId: def.id, cells: zeminKuyruk.splice(0, ZEMIN_KARE) });
    zeminYollandi = now;
  }
}

function updateGhost(now) {
  // Insaat modu yoksa capa hayaleti devreye girer (ikisi ayni kareyi kullanir)
  if (buildMode?.kind !== 'place') { if (!updateHoeGhost()) renderer.ghost = null; return; }
  const def = buildMode.def;
  if (def.kind === 'floor') { zeminDose(def, now); return; }
  const fw = def.tiles?.w ?? 1, fh = def.tiles?.h ?? 1;
  const w = renderer.toWorld(input.mouse.x, input.mouse.y);
  const tx = Math.floor(w.x / TILE_SIZE - fw / 2 + 0.5);
  const ty = Math.floor(w.y / TILE_SIZE - fh / 2 + 0.5);

  const merkezX = (tx + fw / 2) * TILE_SIZE;
  const merkezY = (ty + fh) * TILE_SIZE;
  const parsel = world.plotAt(merkezX, merkezY - 1);

  let ok = !!parsel && parsel.oid === world.selfCharacterId;
  if (ok) {
    // Parselin disina tasmasin
    const p0x = Math.round(parsel.x / TILE_SIZE), p0y = Math.round(parsel.y / TILE_SIZE);
    const p1x = p0x + Math.round(parsel.w / TILE_SIZE), p1y = p0y + Math.round(parsel.h / TILE_SIZE);
    if (tx < p0x || ty < p0y || tx + fw > p1x || ty + fh > p1y) ok = false;
  }
  if (ok) {
    const dolu = occupiedTiles();
    for (const k of buildTiles(def, tx, ty)) {
      const [kx, ky] = k.split(',').map(Number);
      if (dolu.has(k) || world.map?.isSolidTile(kx, ky)) { ok = false; break; }
    }
  }
  if (ok && Math.hypot(local.renderX() - merkezX, local.renderY() - merkezY) > INTERACT_RANGE + TILE_SIZE * 3) {
    ok = false;
  }

  renderer.ghost = { def, tx, ty, ok };
}

/** Insaat modundayken fare tiklamasi: kur ya da sok. @returns islendi mi */
function handleBuildClick() {
  if (buildMode?.kind === 'place') {
    const g = renderer.ghost;
    // Ilk kare arazi disinda da yollanir: neden dosenmedigini sunucu soyler
    if (g && g.def.kind === 'floor') { zeminSon = [g.tx, g.ty]; zeminKuyruk.push(zeminSon); return true; }
    if (g) net.send(C2S.PLOT_BUILD, { objectId: g.def.id, tx: g.tx, ty: g.ty });
    return true;
  }
  if (buildMode?.kind === 'remove') {
    const w = renderer.toWorld(input.mouse.x, input.mouse.y);
    const hit = pickEntityAt(w.x, w.y);
    if (hit && hit.t === ENTITY.BUILD) net.send(C2S.PLOT_REMOVE, { targetId: hit.id });
    else hud.toast('Sökülecek bir yapıya tıkla.', 'err');
    return true;
  }
  if (buildMode?.kind === 'repair') {
    const w = renderer.toWorld(input.mouse.x, input.mouse.y);
    const hit = pickEntityAt(w.x, w.y);
    if (!hit || hit.t !== ENTITY.BUILD) hud.toast('Yıkık bir yapıya tıkla.', 'err');
    else if (hit.d !== 1) hud.toast('Bu yapı zaten sağlam.', 'err');
    else net.send(C2S.PLOT_REPAIR, { targetId: hit.id });
    return true;
  }
  return false;
}

/* ==========================================================================
 * GIRDI -> EYLEM
 * ========================================================================== */

function handleActions() {
  const uiLocked = hud.chatOpen;

  // Sohbet
  if (input.pressed('Enter') && !uiLocked) { hud.openChat(); return; }

  if (input.pressed('Escape')) {
    if (hud.chatOpen) hud.closeChat();
    else if (buildMode) setBuildMode(null);        // once elindeki isi birak
    else if (panels.anyOpen()) panels.closeAll();
    else net.send(C2S.CANCEL, {});
  }

  if (uiLocked) return;

  if (input.pressed('KeyP')) panels.toggle('character');
  if (input.pressed('KeyI')) panels.toggle('inventory');
  if (input.pressed('KeyK')) panels.toggle('skills');
  if (input.pressed('KeyC')) panels.toggle('craft');
  if (input.pressed('KeyM')) panels.toggle('map');
  // Menuyu panels.refresh('build') istiyor - tus ve HUD dugmesi ayni yoldan gecsin
  if (input.pressed('KeyB')) panels.open('build');
  if (input.pressed('F3')) renderer.showCollision = !renderer.showCollision;
  if (input.pressed('Equal') || input.pressed('NumpadAdd')) renderer.setZoom(renderer.zoom + 1);
  if (input.pressed('Minus') || input.pressed('NumpadSubtract')) renderer.setZoom(renderer.zoom - 1);

  for (let i = 0; i < HOTBAR_SLOTS; i++) {
    if (input.pressed(`Digit${i + 1}`)) hud.useHotbar(i);
  }

  // Etkilesim: kapi mi, entity mi - updateTarget hangisinin yakin oldugunu secti
  if (input.pressed('KeyE')) {
    if (portalTarget) net.send(C2S.USE_PORTAL, { id: portalTarget.id });
    else if (target) net.send(C2S.INTERACT, { targetId: target.id });
    else if (renderer.ghost?.ok && renderer.ghost.def?.kind === 'farm') {
      // Onundeki bos kare yesil: toprak isle. Hedef varsa o oncelikli -
      // tarlanin yaninda duran sandigi acmak isteyen sasirmasin.
      net.send(C2S.PLOT_BUILD, { objectId: renderer.ghost.def.id, tx: renderer.ghost.tx, ty: renderer.ghost.ty });
    }
  }

  // Saldiri
  if (input.pressed('Space')) {
    const mob = world.nearestMob(local.renderX(), local.renderY(), saldiriHedefMenzili(panels.inventory.equip, Data.items));
    // Bosluk SALDIRIDIR. Yagma icin E var - yoksa oldurdugun anda
    // yagma penceresi acilirdi (istemci mob'un oldugunu henuz bilmiyor).
    if (mob) net.send(C2S.ATTACK, { targetId: mob.id });
  }

  // Fare ile hedefe tikla
  if (input.mouse.clicked) {
    if (handleBuildClick()) return;               // insaat modu her seyin onunde
    const w = renderer.toWorld(input.mouse.x, input.mouse.y);
    const hit = pickEntityAt(w.x, w.y);
    if (hit) net.send(C2S.INTERACT, { targetId: hit.id });
    else if (portalTarget) net.send(C2S.USE_PORTAL, { id: portalTarget.id });
    else if (target) net.send(C2S.INTERACT, { targetId: target.id });
  }
}

/**
 * En yakin GIRILEBILIR kapi. Gecitler entity degil, haritanin parcasidir -
 * istemci ayni .tmj dosyasini okudugu icin onlari zaten biliyor.
 * Hedefi olmayan kapilar (henuz baglanmamis binalar) sayilmaz.
 */
function nearestUsePortal(px, py) {
  if (!world.map) return null;
  let best = null, bestD = PORTAL_USE_RANGE;
  for (const p of world.map.portals) {
    if (p.mode !== 'use' || !p.to) continue;
    const d = Math.hypot(px - p.cx, py - p.cy);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

/** Fare imlecinin altindaki entity (kaba kutu testi). */
function pickEntityAt(wx, wy) {
  let best = null, bestD = Infinity;
  for (const e of world.entities.values()) {
    if (e.id === world.selfId) continue;
    /* Canli yaratiga TIKLAMAK da saldiri degildir (BLOK T1): bu fonksiyonun
     * tek isi etkilesim hedefi secmek ve saldirinin tek tusu Bosluk.
     * Dokunmatikte de sorun degil - orada ayri bir saldiri dugmesi var. */
    if (e.t === ENTITY.MOB && e.s !== 'dead') continue;
    let cell = 16, en = null;
    if (e.t === ENTITY.NODE) cell = Data.nodes[e.k]?.cell ?? 32;
    else if (e.t === ENTITY.STATION) cell = Data.stations[e.k]?.cell ?? 32;
    else if (e.t === ENTITY.MOB) {
      // yalniz olu canavar buraya gelir: kutu lesin kendi en x boyu (alt kenar ayakta)
      const ol = mobDeadSize(Data.mobs[e.k]);
      if (ol) { en = ol.w; cell = ol.h; } else cell = Data.mobs[e.k]?.cell ?? 16;
    }
    else if (e.t === ENTITY.BUILD) cell = (Data.buildables[e.k]?.tiles?.w ?? 1) * 16;
    else if (e.t === ENTITY.STALL) cell = 32;
    else if (e.t === ENTITY.RENTAL) cell = 16;
    // oyuncu/NPC: 16 en x KARAKTER_BOY (20) boy, alt kenar ayakta
    const boy = e.t === ENTITY.PLAYER || e.t === ENTITY.NPC ? KARAKTER_BOY : cell;
    const yari = (en ?? cell) / 2;
    const left = e.rx - yari, right = e.rx + yari;
    const top = e.ry - boy, bottom = e.ry;
    if (wx < left || wx > right || wy < top || wy > bottom) continue;
    const d = Math.hypot(wx - e.rx, wy - e.ry);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

/** Hedef secimi + hedef bilgisi + yakindaki istasyon. */
function updateTarget() {
  const px = local.renderX(), py = local.renderY();
  target = world.nearestInteractable(px, py, HEDEF_MENZILI);
  portalTarget = nearestUsePortal(px, py);

  // Ikisi de menzildeyse YAKIN OLAN kazanir - E'nin ne yapacagi belirsiz kalmasin
  if (target && portalTarget) {
    const de = world.hedefUzakligi(px, py, target);
    const dp = Math.hypot(px - portalTarget.cx, py - portalTarget.cy);
    if (dp < de) target = null; else portalTarget = null;
  }

  hedef = hedefBilgisi({ e: target, kapi: portalTarget }, {
    Data,
    ad: (e) => world.displayName(e),
    benimId: world.selfCharacterId,
    seviye: (ugras) => panels.skills[ugras]?.level ?? 1,
    // Elde ya da cantada: sunucu cantadaki aleti kendisi kusandirir (inventory.js ensureTool)
    aletVar: (tur) => [panels.inventory.equip.mainhand, ...panels.inventory.slots]
      .some((s) => s && Data.items[s.item]?.tool?.type === tur),
    /* Yapinin ayagi karosunun ALT KENARIDIR; parselin en alt sirasindaki sandikta o nokta
     * parselin disina duser. Bir piksel yukarisi sorulur (sunucu da kurarken oyle bakar). */
    ayniParsel: !!target && world.plotAt(px, py)?.k === world.plotAt(target.rx, target.ry - 1)?.k,
  });

  // Ust bant yalniz rozetin soylemedigini yazar
  if (hedef) hud.setTarget(hedef.ust, hedef.uyari);
  else {
    // Hedef yoksa: uzerinde durdugun arazi (BLOK E1). Sinirlar zaten cizili;
    // burasi kimin oldugunu yaziyla soyler.
    const parsel = world.plotAt(px, py);
    if (!parsel) hud.setTarget(null);
    else if (parsel.oid === world.selfCharacterId) hud.setTarget(`<b>${parsel.k}</b> — senin arazin`);
    else if (parsel.o) hud.setTarget(`<b>${parsel.k}</b> — ${parsel.o} adına kayıtlı`);
    else hud.setTarget(`<b>${parsel.k}</b> — boş arazi, Kale'deki tapu masasından alınır`);
  }

  // Yakindaki uretim istasyonu (craft paneli filtresi icin)
  let station = null, sd = INTERACT_RANGE + 12;
  for (const e of world.entities.values()) {
    const st = istasyonBilgisi(e);
    if (!st) continue;
    const d = Math.hypot(px - e.rx, py - e.ry);
    if (d < sd) { station = st; sd = d; }
  }
  panels.setNearStation(station);
}

/**
 * Bir entity URETIM ISTASYONU mu, oyle ise hangisi?
 *
 * IKI YERDEN GELIR ve ikisi de aynidir: sehrin ortasindaki tezgah
 * (ENTITY.STATION) ve ARAZINE KURDUGUN tezgah (ENTITY.BUILD, kind
 * "station"). Sunucu uretim yaparken ikisini de kabul ediyor.
 *
 * Burada SADECE ENTITY.STATION taraniyordu: araziye kurulan tezgaha E ile
 * basinca uretim penceresi bir an aciliyor, sonraki karede bu tarama "hicbir
 * istasyon yok" deyip pencereyi "elde yapilabilenler"e dusuruyordu. Yapinin
 * kendisi calisiyordu, TARIFLER GORUNMUYORDU - yani tezgah kurulabiliyor ama
 * kullanilamiyordu.
 *
 * Kimlik/anahtar cevirisi shared/stations.js icinde, tek yerde.
 */
function istasyonBilgisi(e) {
  const anahtar = entityStationKey(e, Data);
  if (!anahtar) return null;
  const ad = (e.t === ENTITY.BUILD ? Data.buildables[e.k] : Data.stations[e.k])?.name;
  return { station: anahtar, name: ad || anahtar };
}

/* ==========================================================================
 * ANA DONGU
 * ========================================================================== */

let lastFrame = performance.now();
let fpsAcc = 0, fpsCount = 0, fps = 0, hudTimer = 0;

function loop(now) {
  if (!running) return;
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;

  // Sahne degisiyor: yeni harita inene kadar ne girdi gonderilir ne cizim
  // yapilir. Yoksa eski haritanin carpismasiyla tahmin yurutup sunucuya
  // yeni sahnede uygulanacak girdiler yollariz.
  if (transitioning) {
    input.endFrame();
    requestAnimationFrame(loop);
    return;
  }

  handleActions();

  const locked = hud.chatOpen;
  local.update(dt, input.keys, locked);
  world.interpolate();
  updateTarget();
  updateGhost(now);

  renderer.ustPay = hud.ustPay;
  renderer.render(local, hedef, now);

  // Gunun saati her karede ilerler; sunucu 5 sn'de bir hizalar (BLOK H)
  world.tickClock(dt);
  hud.tickProgress(Date.now() + net.serverTimeOffset);
  // Saat DAKIKA DAKIKA ilerler; sunucu 5 sn'de bir hizalar (BLOK H)
  hud.tickClock();
  panels.tickMap();

  // FPS / ping gostergesi (saniyede bir)
  fpsAcc += dt; fpsCount++; hudTimer += dt;
  if (hudTimer >= 1000) {
    fps = Math.round(1000 / (fpsAcc / fpsCount));
    hud.setNetInfo(net.ping, fps);
    fpsAcc = 0; fpsCount = 0; hudTimer = 0;
  }

  input.endFrame();
  requestAnimationFrame(loop);
}

/* ==========================================================================
 * BASLAT
 * ========================================================================== */
(async function boot() {
  // Manzara icerikten bagimsiz yuklenir: PNG gelmezse giris yine calisir
  girisSahnesi.baslat();
  girisSahnesi.yukle().catch((e) => console.warn('[giris] manzara yuklenemedi:', e.message));
  try {
    statusLine.textContent = 'İçerik yükleniyor...';
    await loadContentData();
    statusLine.textContent = '';
    initLogin();
    await hesapGirisiniKur();
  } catch (e) {
    console.error(e);
    statusLine.textContent = `İçerik yüklenemedi: ${e.message}`;
  }
})();
