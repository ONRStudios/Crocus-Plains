/**
 * server/net/wsServer.js
 * ---------------------------------------------------------------------------
 * WebSocket sunucusu: HTTP sunucusuna baglanir, her baglanti icin bir Session
 * acar ve olu baglantilari ping/pong ile temizler.
 * ---------------------------------------------------------------------------
 */
import { WebSocketServer } from 'ws';
import { Session } from './session.js';
import { MAX_MSG_BYTES } from '../../shared/constants.js';

export function attachWebSocket(httpServer, ctx) {
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: MAX_MSG_BYTES,
    perMessageDeflate: false,     // kucuk paketlerde sikistirma zarar veriyor
  });

  const sessions = new Set();

  /**
   * "ws" HTTP sunucusunun hatalarini buraya yonlendirir. Dinleyici olmazsa
   * EventEmitter kurali geregi hata FIRLATILIR - tek bir soket sorunu tum
   * sunucuyu dusurebilir. Acilis hatalarini (port dolu vb.) server/index.js
   * zaten kendi dinleyicisinde ele alip surecten cikiyor.
   */
  wss.on('error', (e) => console.error('[ws] hata:', e.message));

  wss.on('connection', (ws, req) => {
    const ip = (req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || '?').trim();
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    const session = new Session(ws, { ...ctx, ip });
    sessions.add(session);
    ws.on('close', () => sessions.delete(session));
  });

  // Olu baglantilari 30 sn'de bir ele
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* yoksay */ }
    }
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));

  return { wss, sessions };
}
