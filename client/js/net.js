/**
 * client/js/net.js
 * ---------------------------------------------------------------------------
 * WEBSOCKET BAGLANTISI.
 *
 * Sunucu ile ayni kokene baglanir (ws:// veya wss://). Boylece kendi PC'nde
 * de, Oracle Cloud'da da, telefondaki WebView'da da adres degistirmen gerekmez.
 * ---------------------------------------------------------------------------
 */
import { PROTOCOL_VERSION } from '/shared/constants.js';
import { C2S, S2C } from '/shared/protocol.js';

export class Net {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.connected = false;
    this.ping = 0;
    this.serverTimeOffset = 0;
    this._pingTimer = null;
    this._outCount = 0;
  }

  url() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${location.host}/ws`;
  }

  on(type, fn) { this.handlers.set(type, fn); return this; }

  connect(hello) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.url());
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.send(C2S.HELLO, { v: PROTOCOL_VERSION, ...hello });
        // Ping'i WELCOME gelmeden baslatma: sunucu giris tamamlanmadan
        // gelen mesajlari reddediyor.
      };

      ws.onmessage = (ev) => {
        let m;
        try { m = JSON.parse(ev.data); } catch { return; }

        if (m.t === S2C.PONG) {
          this.ping = Math.round(performance.now() - (m.ts || 0));
          this.serverTimeOffset = m.serverTime - Date.now();
          return;
        }
        if (m.t === S2C.WELCOME && !settled) { settled = true; this._startPing(); resolve(m); }
        if (m.t === S2C.ERROR && !settled) { settled = true; reject(new Error(m.message || m.code)); }

        this.handlers.get(m.t)?.(m);
        this.handlers.get('*')?.(m);
      };

      ws.onclose = (ev) => {
        this.connected = false;
        this._stopPing();
        const h = this.handlers.get('close');
        if (h) h(ev);
        if (!settled) { settled = true; reject(new Error('Sunucuya baglanilamadi.')); }
      };

      ws.onerror = () => { /* onclose zaten tetiklenecek */ };
    });
  }

  send(type, payload = {}) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this._outCount++;
    // Tip alani her zaman kazanir (payload icinde kazara "t" olabilir)
    this.ws.send(JSON.stringify({ ...payload, t: type }));
  }

  close() { this._stopPing(); try { this.ws?.close(); } catch { /* yoksay */ } }

  _startPing() {
    this._stopPing();
    const beat = () => this.send(C2S.PING, { ts: performance.now() });
    beat();
    this._pingTimer = setInterval(beat, 3000);
  }

  _stopPing() { if (this._pingTimer) clearInterval(this._pingTimer); this._pingTimer = null; }
}
