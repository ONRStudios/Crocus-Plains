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
import { DIRECTIONS, INTERACT_RANGE, PORTAL_USE_RANGE, ENTITY, HOTBAR_SLOTS } from '/shared/constants.js';
import { C2S, S2C } from '/shared/protocol.js';
import { APPEARANCE_OPTIONS, DEFAULT_APPEARANCE } from '/shared/paperdoll.js';

import { loadContentData, loadImages, buildImageManifest, loadImage, PATHS, Data } from './assets.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { ClientWorld } from './world.js';
import { LocalPlayer } from './localPlayer.js';
import { Renderer } from './render/renderer.js';
import { loadTiledMap, TilemapRenderer } from './render/tilemap.js';
import { Hud } from './ui/hud.js';
import { Panels } from './ui/panels.js';
import { $ } from './ui/common.js';

const canvas = $('#game');
const loginScreen = $('#login');
const statusLine = $('#login-status');
const nameInput = $('#name');
const playBtn = $('#play');
const transitionScreen = $('#transition');
const transitionLabel = $('#transition-label');

const net = new Net();
const input = new Input();
const world = new ClientWorld();
const local = new LocalPlayer(world, net);
const renderer = new Renderer(canvas, world);
let hud = null;
let panels = null;

const appearance = { ...DEFAULT_APPEARANCE };
let running = false;
let target = null;          // etkilesime girilecek entity
let portalTarget = null;    // etkilesime girilecek kapi (haritanin parcasi, entity degil)
let transitioning = false;  // sahne degisiyor: girdi gonderme, cizim yapma

/* ==========================================================================
 * GIRIS EKRANI
 * ========================================================================== */

function buildAppearanceChoices() {
  const mk = (key, containerId) => {
    const box = $(containerId);
    box.innerHTML = '';
    APPEARANCE_OPTIONS[key].forEach((name) => {
      const b = document.createElement('button');
      b.title = name;
      b.dataset.value = name;
      b.classList.toggle('on', appearance[key] === name);
      // Dugmenin uzerinde sprite'in kendisi gorunsun (PNG'den kirpilarak)
      b.style.backgroundImage = `url('${PATHS.character(name)}')`;
      b.style.backgroundSize = '104px auto';         // 64px sheet -> 26px hucre icin
      b.style.backgroundPosition = '0px 0px';
      b.style.imageRendering = 'pixelated';
      b.addEventListener('click', () => {
        appearance[key] = name;
        [...box.children].forEach((c) => c.classList.toggle('on', c === b));
        drawPreview();
      });
      box.appendChild(b);
    });
  };
  mk('base', '#choice-base');
  mk('hair', '#choice-hair');
}

async function drawPreview() {
  const cv = $('#preview');
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, cv.width, cv.height);
  for (const name of [appearance.base, appearance.hair]) {
    try {
      const im = await loadImage(PATHS.character(name));
      g.drawImage(im, 0, 0, 16, 16, 0, 0, 48, 48);
    } catch { /* eksik PNG - sessizce gec */ }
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

  playBtn.addEventListener('click', startGame);
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') startGame(); });
}

/* ==========================================================================
 * SAHNE YUKLEME
 * Hem ilk girise hem de sahneler arasi gecise ayni yol hizmet eder.
 * ========================================================================== */

async function loadScene(info) {
  const { map, tilesets } = await loadTiledMap(`/${info.map}`);
  world.setMap(map);
  renderer.setTilemap(new TilemapRenderer(map, tilesets));
  world.sceneId = info.id;
  world.sceneName = info.name || info.id;
  world.light = info.light ?? 1;
  world.phase = info.phase ?? 'day';
  world.timeOfDay = info.timeOfDay ?? 0.2;
}

function showTransition(on, name = '') {
  transitionLabel.textContent = name ? name : 'Yukleniyor...';
  transitionScreen.classList.toggle('hidden', !on);
}

/**
 * SUNUCU "sahne degistin" dedi.
 *
 * SIRALAMA KRITIK: temizlik ve kilit await'ten ONCE olmali. Yeni sahnenin
 * snapshot'lari harita inerken cat kapi gelir; o ana kadar eski sahnenin
 * entity'leri silinmis, girdi gonderimi durmus olmalidir.
 */
async function enterScene(m) {
  transitioning = true;
  world.clearEntities();
  target = null;
  portalTarget = null;
  hud.setTarget(null);
  hud.setProgress({ active: false });
  panels.closeAll();
  showTransition(true, m.scene?.name || '');

  try {
    await loadScene(m.scene);
    local.reset(m.you.x, m.you.y, DIRECTIONS[m.you.f] ?? 'down');
    hud.setTime({ tod: world.timeOfDay, phase: world.phase, light: world.light });
    hud.addChat({ text: `${world.sceneName}`, channel: 'system' });
  } catch (e) {
    console.error(e);
    hud.toast('Harita yuklenemedi. Sayfayi yenile.', 'err');
  } finally {
    showTransition(false);
    transitioning = false;
  }
}

/* ==========================================================================
 * OYUNA GIRIS
 * ========================================================================== */

async function startGame() {
  const name = nameInput.value.trim();
  if (name.length < 2) { statusLine.textContent = 'En az 2 karakterlik bir isim yaz.'; return; }

  playBtn.disabled = true;
  statusLine.textContent = 'Gorseller yukleniyor...';

  try {
    await loadImages(buildImageManifest(APPEARANCE_OPTIONS));

    statusLine.textContent = 'Sunucuya baglaniliyor...';
    const welcome = await net.connect({ name, appearance });

    statusLine.textContent = 'Harita yukleniyor...';
    await loadScene(welcome.scene);

    world.selfId = welcome.you.id;
    local.reset(welcome.you.x, welcome.you.y);

    localStorage.setItem('crocus.name', name);
    localStorage.setItem('crocus.appearance', JSON.stringify(appearance));

    hud = new Hud(net, input);
    panels = new Panels(net, hud);
    wireNet();
    input.attach(canvas);

    loginScreen.classList.add('hidden');
    hud.show();
    hud.setTime({ tod: world.timeOfDay, phase: world.phase, light: world.light });

    // Hata ayiklama kolu: tarayici konsolundan __crocus ile her seye bakabilirsin
    window.__crocus = { net, input, world, local, renderer, hud, panels, Data };

    hud.addChat({ text: `${world.sceneName}, hos geldin ${name}.`, channel: 'system' });
    if (welcome.you.isNew) {
      hud.toast('Cantanda bir balta ve kazma var. E ile agac kes.', 'info');
    }

    running = true;
    requestAnimationFrame(loop);
  } catch (e) {
    console.error(e);
    statusLine.textContent = e.message || 'Baglanti kurulamadi.';
    playBtn.disabled = false;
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
  });

  net.on(S2C.INVENTORY, (m) => {
    hud.setInventory(m);
    panels.setInventory(m);
    // Kusanilan esyalardan gelen hiz bonusu (sunucu da ayni hesabi yapar)
    let speed = 0;
    for (const e of Object.values(m.equip || {})) {
      speed += Data.items[e.item]?.stats?.moveSpeed ?? 0;
    }
    local.speedBonus = speed;
  });

  net.on(S2C.SKILLS, (m) => {
    panels.setSkills(m.lines);
    if (m.open) panels.open('skills');
  });

  net.on(S2C.PROGRESS, (m) => hud.setProgress(m));
  net.on(S2C.TOAST, (m) => hud.toast(m.text, m.kind));
  net.on(S2C.CHAT, (m) => hud.addChat(m));

  net.on(S2C.XP, (m) => {
    const name = Data.skills[m.skill]?.name ?? m.skill;
    hud.toast(`+${m.amount} ${name}`, m.levelUp ? 'levelup' : 'loot');
  });

  net.on(S2C.TIME, (m) => {
    world.timeOfDay = m.tod;
    world.light = m.light;
    world.phase = m.phase;
    hud.setTime(m);
  });

  // BASKA SAHNEYE GECTIN - karari sunucu verdi, istemci sadece uygular
  net.on(S2C.SCENE_CHANGE, (m) => { enterScene(m); });

  net.on(S2C.DIALOG, (m) => panels.showDialog(m));

  net.on(S2C.STATION, (m) => {
    panels.setNearStation({ station: m.station, name: m.name });
    panels.open('craft');
  });

  net.on(S2C.SHOP, (m) => panels.showShop(m));

  // Ulasim: tek tip istasyon, iki hat. Fark menudeki resimde.
  // (BLOK B - tramvay iptal, yerine at arabasi / karavan)
  net.on(S2C.TRAVEL, (m) => panels.showTravel(m));

  net.on(S2C.ERROR, (m) => hud.toast(m.message || m.code, 'err'));

  net.on('close', () => {
    running = false;
    statusLine.textContent = 'Baglanti koptu. Sayfayi yenile.';
    loginScreen.classList.remove('hidden');
    playBtn.disabled = false;
  });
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
    else if (panels.anyOpen()) panels.closeAll();
    else net.send(C2S.CANCEL, {});
  }

  if (uiLocked) return;

  if (input.pressed('KeyI')) panels.toggle('inventory');
  if (input.pressed('KeyK')) panels.toggle('skills');
  if (input.pressed('KeyC')) panels.toggle('craft');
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
  }

  // Saldiri
  if (input.pressed('Space')) {
    const mob = world.nearestMob(local.renderX(), local.renderY(), INTERACT_RANGE + 8);
    if (mob) net.send(C2S.INTERACT, { targetId: mob.id });
  }

  // Fare ile hedefe tikla
  if (input.mouse.clicked) {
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
    let cell = 16;
    if (e.t === ENTITY.NODE) cell = Data.nodes[e.k]?.cell ?? 32;
    else if (e.t === ENTITY.STATION) cell = Data.stations[e.k]?.cell ?? 32;
    else if (e.t === ENTITY.MOB) cell = Data.mobs[e.k]?.cell ?? 16;
    const left = e.rx - cell / 2, right = e.rx + cell / 2;
    const top = e.ry - cell, bottom = e.ry;
    if (wx < left || wx > right || wy < top || wy > bottom) continue;
    const d = Math.hypot(wx - e.rx, wy - e.ry);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

/** Hedef secimi + hedef bilgisi + yakindaki istasyon. */
function updateTarget() {
  const px = local.renderX(), py = local.renderY();
  target = world.nearestInteractable(px, py, INTERACT_RANGE + 8);
  portalTarget = nearestUsePortal(px, py);

  // Ikisi de menzildeyse YAKIN OLAN kazanir - E'nin ne yapacagi belirsiz kalmasin
  if (target && portalTarget) {
    const de = Math.hypot(px - target.rx, py - target.ry);
    const dp = Math.hypot(px - portalTarget.cx, py - portalTarget.cy);
    if (dp < de) target = null; else portalTarget = null;
  }

  if (portalTarget) {
    hud.setTarget(`<b>${portalTarget.label || 'Gecit'}</b> — <b>E</b> ile gir`);
  } else if (!target) { hud.setTarget(null); }
  else {
    const name = world.displayName(target);
    let hint = '', warn = false;

    if (target.t === ENTITY.NODE) {
      const def = Data.nodes[target.k];
      const lvl = panels.skills[def?.skill]?.level ?? 1;
      if (def && lvl < (def.reqLevel ?? 1)) {
        hint = ` — ${Data.skills[def.skill]?.name} sv.${def.reqLevel} gerekli`;
        warn = true;
      } else {
        hint = ' — <b>E</b> ile topla';
      }
    } else if (target.t === ENTITY.MOB) hint = ' — <b>Bosluk</b> ile saldir';
    else if (target.t === ENTITY.NPC) hint = ' — <b>E</b> ile konus';
    else if (target.t === ENTITY.STATION) hint = ' — <b>E</b> ile ac';

    hud.setTarget(`<b>${name}</b>${hint}`, warn);
  }

  // Yakindaki uretim istasyonu (craft paneli filtresi icin)
  let station = null, sd = INTERACT_RANGE + 12;
  for (const e of world.entities.values()) {
    if (e.t !== ENTITY.STATION) continue;
    const def = Data.stations[e.k];
    if (!def?.station) continue;
    const d = Math.hypot(px - e.rx, py - e.ry);
    if (d < sd) { station = { station: def.station, name: def.name }; sd = d; }
  }
  panels.setNearStation(station);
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

  renderer.render(local, target, now);

  hud.tickProgress(Date.now() + net.serverTimeOffset);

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
  try {
    statusLine.textContent = 'Icerik yukleniyor...';
    await loadContentData();
    statusLine.textContent = '';
    initLogin();
  } catch (e) {
    console.error(e);
    statusLine.textContent = `Icerik yuklenemedi: ${e.message}`;
  }
})();
