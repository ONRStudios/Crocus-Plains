/**
 * client/js/input.js
 * ---------------------------------------------------------------------------
 * GIRDI: klavye + fare + DOKUNMATIK.
 *
 * Dokunmatik bastan dusunuldu: mobil tarayicida (ve ileride WebView/Capacitor
 * sarmalinda) sol altta sanal cubuk, sag altta eylem dugmeleri belirir.
 * ---------------------------------------------------------------------------
 */

export const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
};

export class Input {
  constructor() {
    this.keys = { up: false, down: false, left: false, right: false, run: false };
    this.actions = new Set();          // bu karede tetiklenen tek seferlik eylemler
    this.mouse = { x: 0, y: 0, down: false, clicked: false, rightClicked: false };
    this.touch = { active: false, dx: 0, dy: 0 };
    this.textFocused = false;
    this._bound = false;
  }

  /** Bir metin kutusu odaktayken oyun tuslari calismasin. */
  setTextFocus(v) {
    this.textFocused = v;
    if (v) for (const k of Object.keys(this.keys)) this.keys[k] = false;
  }

  /**
   * Tus, bir YAZI ALANINA mi gidiyor?  (BLOK L #31)
   *
   * Eski hata: oyun "W/A/S/D/E/Bosluk" gibi tuslari belge duzeyinde yakalayip
   * preventDefault ediyordu. Isim kutusuna "e" ya da "t" yazmak isteyen oyuncu
   * harfin ekrana gelmedigini goruyordu. Bayrak (setTextFocus) unutulabilir;
   * bu kontrol olayin HEDEFINE bakar, yani unutulacak bir yeri yoktur.
   */
  static isTextTarget(target) {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  attach(canvas) {
    if (this._bound) return;
    this._bound = true;

    addEventListener('keydown', (e) => {
      // Yazi alanindaysak tusa DOKUNMA: harf kutuya gitsin (BLOK L #31)
      if (Input.isTextTarget(e.target)) return;
      if (this.textFocused) {
        if (e.code === 'Escape' || e.code === 'Enter') this.actions.add(e.code);
        return;
      }
      const k = KEYMAP[e.code];
      if (k) { this.keys[k] = true; e.preventDefault(); }
      else this.actions.add(e.code);
      if (['Space', 'Tab', 'KeyE', 'Equal', 'Minus'].includes(e.code)) e.preventDefault();
    });

    addEventListener('keyup', (e) => {
      if (Input.isTextTarget(e.target)) return;
      const k = KEYMAP[e.code];
      if (k) this.keys[k] = false;
    });

    addEventListener('blur', () => {
      for (const k of Object.keys(this.keys)) this.keys[k] = false;
      this.mouse.down = false;
    });
    // Tuvalde DEGIL pencerede dinlenir: tus HUD'in ustunde de birakilabilir
    addEventListener('mouseup', () => { this.mouse.down = false; });

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      if (!(e.buttons & 1)) this.mouse.down = false;   // tus tarayicinin disinda birakildiysa mouseup gelmez
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.down = this.mouse.clicked = true;
      if (e.button === 2) this.mouse.rightClicked = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this._attachTouch();
  }

  _attachTouch() {
    const isTouch = matchMedia('(hover: none), (pointer: coarse)').matches || 'ontouchstart' in window;
    const panel = document.getElementById('touch');
    if (!isTouch || !panel) return;
    panel.classList.remove('hidden');

    const stick = document.getElementById('stick');
    const knob = stick.querySelector('i');
    const R = 46;
    let originX = 0, originY = 0, id = null;

    const setKnob = (dx, dy) => {
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };

    const start = (e) => {
      const t = e.changedTouches[0];
      id = t.identifier;
      const r = stick.getBoundingClientRect();
      originX = r.left + r.width / 2;
      originY = r.top + r.height / 2;
      this.touch.active = true;
      e.preventDefault();
    };
    const move = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        let dx = t.clientX - originX, dy = t.clientY - originY;
        const len = Math.hypot(dx, dy) || 1;
        if (len > R) { dx = dx / len * R; dy = dy / len * R; }
        setKnob(dx, dy);
        const nx = dx / R, ny = dy / R;
        const dead = 0.28;
        this.keys.left = nx < -dead;
        this.keys.right = nx > dead;
        this.keys.up = ny < -dead;
        this.keys.down = ny > dead;
        this.keys.run = Math.hypot(nx, ny) > 0.85;
      }
      e.preventDefault();
    };
    const end = () => {
      id = null;
      this.touch.active = false;
      setKnob(0, 0);
      this.keys.left = this.keys.right = this.keys.up = this.keys.down = this.keys.run = false;
    };

    stick.addEventListener('touchstart', start, { passive: false });
    stick.addEventListener('touchmove', move, { passive: false });
    stick.addEventListener('touchend', end);
    stick.addEventListener('touchcancel', end);

    document.querySelectorAll('#touch-buttons button').forEach((b) => {
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const act = b.dataset.act;
        if (act === 'interact') this.actions.add('KeyE');
        if (act === 'attack') this.actions.add('Space');
        if (act === 'inventory') this.actions.add('KeyI');
      }, { passive: false });
    });
  }

  /** Bu karede basildi mi? (tek seferlik) */
  pressed(code) { return this.actions.has(code); }

  /** Kare sonunda tek seferlik girdiyi temizle. */
  endFrame() {
    this.actions.clear();
    this.mouse.clicked = false;
    this.mouse.rightClicked = false;
  }
}
