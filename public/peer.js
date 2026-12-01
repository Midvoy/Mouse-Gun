async function request(action, key, data = {}, keepalive = false) {
  const res = await fetch('/api/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (key || '') },
    body: JSON.stringify(data),
    cache: 'no-store',
    keepalive,
    signal: keepalive ? undefined : AbortSignal.timeout(8000),
  });
  const result = await res.json();
  if (!res.ok) throw Object.assign(new Error(result.error), { status: res.status });
  return result;
}
export class PeerRoom {
  constructor(host, handlers) {
    this.host = host;
    this.handlers = handlers;
    this.closed = false;
    this.connected = false;
    this.candidates = [];
  }
  async open() {
    if (!window.RTCPeerConnection)
      throw new Error('此浏览器无法建立 WebRTC 连接，请用桌面 Chrome 或 Edge 打开。');
    const result = await request(this.host ? 'create' : 'join');
    this.key = result.key;
    this.peer = result.peer;
    if (this.closed) {
      await request('leave', this.key, {}, true).catch(() => {});
      return;
    }
    if (!this.host) this.setup();
    this.poll();
    return result;
  }
  async poll() {
    if (this.closed) return;
    try {
      const { events } = await request('poll', this.key);
      if (this.closed) return;
      for (const event of events) await this.event(event);
      this.failedAt = 0;
    } catch (e) {
      if (!this.failedAt) this.failedAt = Date.now();
      if (!this.closed && (e.status || Date.now() - this.failedAt > 14000) && !this.connected) {
        this.handlers.error(e.message);
        return;
      }
    }
    if (!this.closed) this.timer = setTimeout(() => this.poll(), this.connected ? 2200 : 230);
  }
  async event(ev) {
    if (ev.type === 'left') {
      this.resetPeer();
      this.handlers.left();
      return;
    }
    if (ev.type === 'joined' && this.host) {
      this.resetPeer();
      this.peer = ev.peer;
      this.handlers.joining();
      this.setup();
      const pc = this.pc;
      await pc.setLocalDescription(await pc.createOffer());
      if (this.pc === pc) await this.signal('description', pc.localDescription);
      return;
    }
    if (ev.peer !== this.peer || !this.pc) return;
    if (ev.type === 'candidate') {
      if (!this.pc.remoteDescription) {
        this.candidates.push(ev.data);
        return;
      }
      await this.pc.addIceCandidate(ev.data);
    } else if (ev.type === 'description') {
      await this.pc.setRemoteDescription(ev.data);
      for (const c of this.candidates.splice(0)) await this.pc.addIceCandidate(c);
      if (ev.data.type === 'offer') {
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        await this.signal('description', this.pc.localDescription);
      }
    }
  }
  signal(type, data) {
    return request('signal', this.key, { type, data, peer: this.peer });
  }
  setup() {
    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    const lost = () => {
      if (!this.closed && this.pc === pc) this.handlers.error('与对手的直连已断开，请重新开房或加入。');
    };
    this.connectTimer = setTimeout(() => {
      if (!this.connected && this.pc === pc)
        this.handlers.error('直连超时。请确认双方在同一局域网或虚拟局域网，并允许浏览器访问该网络。');
    }, 25000);
    pc.onicecandidate = (e) => {
      if (e.candidate && this.pc === pc) this.signal('candidate', e.candidate.toJSON()).catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      clearTimeout(this.disconnectTimer);
      if (pc.connectionState === 'failed') lost();
      if (pc.connectionState === 'disconnected') this.disconnectTimer = setTimeout(lost, 7000);
    };
    const bind = (channel) => {
      const fast = channel.label === 'motion';
      if (fast) this.fast = channel;
      else this.control = channel;
      channel.onmessage = (ev) => {
        if (this.pc !== pc) return;
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg && typeof msg.type === 'string') this.handlers.message(msg);
      };
      if (!fast) {
        channel.onopen = () => {
          if (this.pc !== pc) return;
          clearTimeout(this.connectTimer);
          this.connected = true;
          this.handlers.connected();
        };
        channel.onclose = () => {
          if (this.pc === pc) this.disconnectTimer = setTimeout(lost, 3000);
        };
      }
    };
    if (this.host) {
      bind(pc.createDataChannel('control'));
      bind(pc.createDataChannel('motion', { ordered: false, maxRetransmits: 0 }));
    } else pc.ondatachannel = (e) => bind(e.channel);
  }
  send(msg, fast = false) {
    const channel = fast && this.fast?.readyState === 'open' ? this.fast : this.control;
    if (channel?.readyState === 'open' && (!fast || channel.bufferedAmount < 48000))
      channel.send(JSON.stringify(msg));
  }
  resetPeer() {
    clearTimeout(this.connectTimer);
    clearTimeout(this.disconnectTimer);
    const pc = this.pc;
    this.pc = null;
    this.connected = false;
    this.fast = null;
    this.control = null;
    this.candidates = [];
    pc?.close();
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    this.resetPeer();
    if (this.key) request('leave', this.key, {}, true).catch(() => {});
  }
}
