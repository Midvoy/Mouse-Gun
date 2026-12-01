// Room codes are scoped to this game and protocol version on the shared PeerServer.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'midvoy-mousegun-v1-';
const LABEL = 'duel-v1';
const TIMEOUT = 22000;
const directFailure = '未能建立公网直连。可让一方换用手机热点后重试；当前免费版没有中继。';

export function createCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), n => ALPHABET[n % 32]).join('');
}
export function normalizeCode(input) {
  const code = input.trim().toUpperCase().replace(/[\s-]/g, '');
  return code.length === 8 && [...code].every(c => ALPHABET.includes(c)) ? code : '';
}

export class OnlineRoom {
  constructor(host, handlers, code) {
    this.host = host;
    this.handlers = handlers;
    this.code = host ? createCode() : code;
    this.connected = false;
    this.closed = false;
  }
  async open() {
    if (!window.RTCPeerConnection) throw new Error('此浏览器不支持 WebRTC，请使用新版桌面浏览器。');
    await import('./vendor/peerjs-1.5.5.min.js');
    if (this.closed) return;
    const id = this.host ? PREFIX + this.code : PREFIX + 'guest-' + crypto.randomUUID();
    const peer = new window.Peer(id, {
      secure: true,
      config: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }] },
    });
    this.peer = peer;
    return new Promise((resolve, reject) => {
      this.cancelOpen = reject;
      this.timer = setTimeout(() => this.handlers.error('配对服务连接超时，请稍后再试。'), TIMEOUT);
      peer.on('open', () => {
        if (this.closed) return;
        this.cancelOpen = null;
        clearTimeout(this.timer);
        if (!this.host) {
          const connection = peer.connect(PREFIX + this.code, { label: LABEL, serialization: 'raw', reliable: true });
          this.bind(connection);
        }
        resolve({ code: this.code });
      });
      peer.on('connection', connection => {
        if (this.closed || !this.host || connection.label !== LABEL || connection.serialization !== 'raw') {
          connection.close();
          return;
        }
        if (this.connection) {
          const timer = setTimeout(() => connection.close(), 5000);
          connection.on('open', () => connection.send('full'));
          connection.on('close', () => clearTimeout(timer));
          return;
        }
        this.handlers.joining();
        this.bind(connection);
      });
      peer.on('call', call => call.close());
      peer.on('error', error => {
        if (this.closed || this.connected) return;
        if (this.host && this.connection && error.type === 'webrtc') return;
        const reason = {
          'peer-unavailable': '找不到这个房间。请核对房间码，并确认房主仍在页面上。',
          'unavailable-id': '房间码已被占用，请重新创建房间。',
          webrtc: directFailure,
        }[error.type];
        this.handlers.error(reason || '无法连接公网配对服务，请检查网络后重试。');
      });
      peer.on('disconnected', () => {
        if (!this.closed && !this.connected) this.handlers.error('与配对服务的连接已断开，请重新进入房间。');
      });
    });
  }
  bind(connection) {
    this.connection = connection;
    const current = () => !this.closed && this.connection === connection;
    const lost = () => {
      if (!current()) return;
      const wasConnected = this.connected;
      clearTimeout(this.timer);
      this.connection = null;
      this.connected = false;
      connection.close();
      if (this.host && !this.peer.disconnected) this.handlers.left(wasConnected ? undefined : directFailure);
      else this.handlers.error(wasConnected ? '对方已离开或连接已断开。' : directFailure);
    };
    const accept = () => {
      clearTimeout(this.timer);
      this.connected = true;
      this.handlers.connected();
    };
    this.timer = setTimeout(() => {
      if (!current()) return;
      if (this.host) lost();
      else this.handlers.error(directFailure);
    }, TIMEOUT);
    connection.on('open', () => {
      if (!current() || !this.host) return;
      connection.send('accepted');
      accept();
    });
    connection.on('data', data => {
      if (!current() || typeof data !== 'string' || data.length > 32768) return;
      if (!this.connected) {
        if (!this.host && data === 'accepted') accept();
        if (!this.host && data === 'full') this.handlers.error('房间已满，只能容纳两位玩家。');
        return;
      }
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      if (msg && typeof msg.type === 'string') this.handlers.message(msg);
    });
    connection.on('close', lost);
    connection.on('error', lost);
  }
  send(msg, fast = false) {
    const c = this.connection;
    if (!this.connected || !c?.open || (fast && c.dataChannel.bufferedAmount > 48000)) return;
    c.send(JSON.stringify(msg));
  }
  close() {
    this.closed = true;
    this.connected = false;
    clearTimeout(this.timer);
    this.cancelOpen?.(new Error('房间已关闭。'));
    this.peer?.destroy();
  }
}
