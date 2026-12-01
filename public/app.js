import { W, H, STEP, guns, config, cleanConfig, nearestAnchor, makeWorld, validSnapshot, tick, bot, clamp } from './game.js';
import { thumbnail } from './art.js';
import { Arena, fieldView, INTRO_MS, StageTransition } from './arena.js';
import { PeerRoom } from './peer.js';

const $ = (id) => document.getElementById(id);
const online = document.documentElement.dataset.rooms === 'online' ? await import('./online-room.js') : null;
const inviteLabel = online ? '房间码' : 'IP 和端口';
const roomHelp = online
  ? '房主创建房间并私发 8 位房间码。朋友打开同一网址，点「输入房间码」加入。双方准备后开战。'
  : '房主点击房间地址复制 IP 和端口，朋友点「通过 IP 加入」并粘贴。异地组网时请使用房主的虚拟 IP。';
if (online) {
  $('join-label').textContent = '输入房间码';
  $('network-label').textContent = '公网 P2P 联机';
  $('invite').title = '复制房间码';
}
const icon = (name) => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const arena = new Arena($('field')),
  dialog = $('dialog');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const stage = new StageTransition($('viewport'), $('arena-slot'), motionPreference);
arena.resizeBuffer();
window.addEventListener('resize', () => {
  arena.resizeBuffer();
  if (stage.motion) stage.setExpanded(stage.expanded, true);
});
let mode = 'home',
  phase = 'setup',
  side = 0,
  net = null,
  busy = false,
  statusText = '',
  address = '',
  round = 0;
let configs = [config(), config(2)],
  ready = [false, false],
  world = makeWorld(configs);
let inputs = [],
  countEnd = 0,
  accumulator = 0,
  sendAt = 0,
  inputSeq = 0,
  remoteSeq = -1,
  lastSnap = -1,
  fromSnap = null,
  snapTime = 0;
let soundOn = true,
  musicOn = true,
  musicActivated = false,
  audio = null,
  toastTimer = 0,
  lastHp = [],
  lastMagazine = [],
  lastShot = '';
try {
  soundOn = localStorage.getItem('mousegun-sound') !== 'off';
  musicOn = localStorage.getItem('mousegun-music') !== 'off';
} catch {}
const soundtrack = $('soundtrack');
soundtrack.volume = 0.24;
function updateMusicButtons() {
  for (const button of document.querySelectorAll('[data-music]')) {
    button.setAttribute('aria-pressed', String(musicOn));
    button.title = musicOn ? '关闭背景音乐' : '开启背景音乐';
    button.innerHTML = icon(musicOn ? 'music' : 'music-off') + '<span>音乐</span>';
  }
}
function syncMusic() {
  if (!musicActivated || !musicOn || document.hidden) {
    soundtrack.pause();
  } else if (soundtrack.paused) {
    soundtrack.play().catch(() => {});
  }
}
updateMusicButtons();
document.addEventListener('click', (e) => {
  musicActivated = true;
  if (e.target.closest('[data-music]')) {
    musicOn = !musicOn;
    try {
      localStorage.setItem('mousegun-music', musicOn ? 'on' : 'off');
    } catch {}
    updateMusicButtons();
  }
  syncMusic();
});
soundtrack.addEventListener('error', () => notice('背景音乐加载失败，请用新版试玩包的启动文件打开游戏。'));
document.addEventListener('visibilitychange', syncMusic);
const initialQuery = new URLSearchParams(location.search);
const isIPv4 = (host) => /^\d+\.\d+\.\d+\.\d+$/.test(host);
const pageHasRoomIP = isIPv4(location.hostname) && !location.hostname.startsWith('127.');
try {
  const carried = new URLSearchParams(location.hash.slice(1)).get('kit');
  if (carried) configs[0] = cleanConfig(JSON.parse(carried));
} catch {}
function notice(s) {
  const e = $('toast');
  e.textContent = s;
  e.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (e.hidden = true), 4300);
}
function unlock() {
  if (!soundOn) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}
function noise(kind, gun = 0) {
  if (!soundOn || audio?.state !== 'running') return;
  const t = audio.currentTime,
    osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.type = kind === 'hit' ? 'triangle' : kind === 'shot' ? 'sawtooth' : 'square';
  const f = kind === 'shot' ? guns[gun].shotHz : kind === 'hit' ? 460 : 620,
    duration = kind === 'shot' ? 0.083 : 0.085;
  osc.frequency.setValueAtTime(f, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(34, f * 0.38), t + duration);
  gain.gain.setValueAtTime(kind === 'shot' ? 0.037 : 0.047, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t);
  osc.stop(t + duration);
}
function soundButton() {
  $('sound').setAttribute('aria-pressed', String(soundOn));
  $('sound').innerHTML = icon(soundOn ? 'sound' : 'mute') + '<span>音效</span>';
  $('sound').title = soundOn ? '关闭音效' : '开启音效';
}
soundButton();
$('sound').onclick = () => {
  soundOn = !soundOn;
  try {
    localStorage.setItem('mousegun-sound', soundOn ? 'on' : 'off');
  } catch {}
  soundButton();
  if (soundOn) {
    unlock();
    noise('tick');
  }
};
document.addEventListener('pointerdown', unlock, { once: true });
function resetInputs() {
  inputs = world.players.map((p) => ({ x: p.x, y: p.y, down: false, tap: false, motion: 0 }));
}
function preview(height = H) {
  world = makeWorld(configs, height);
  arena.reset();
  lastHp = [];
  lastMagazine = [];
  resetInputs();
}
function modal(title, html) {
  $('dialog-title').textContent = title;
  $('dialog-body').innerHTML = html;
  if (!dialog.open) dialog.showModal();
}
$('close').onclick = () => dialog.close();
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  }
});
$('help').onclick = () =>
  modal(
    '玩法说明',
    '<ul><li>选择枪械与鼠标锚点。自定锚点时，直接点枪身上的位置。</li><li>' + roomHelp + '</li><li>在自己的半场移动鼠标，枪会绕锚点摆动。试着向侧面轻甩，再停住鼠标。</li><li>按住左键持续开火。每种枪都有不同的固定后坐力度，每次开火的后坐方向会略有变化。</li><li>弹匣打空会自动换弹。鼠标连续静止 0.5 秒后换弹条开始推进，移动会暂停，停稳后接着装填。</li><li>子弹击中对手的枪身即可扣血，先将对手的 100 HP 打到零即可获胜。</li><li>青绿色短弹是你的射击，带红色长尾的亮弹来自对手。战斗中按 Esc 或右击可打开对战菜单。</li></ul>',
  );
guns.forEach((g, id) => {
  const b = document.createElement('button');
  b.className = 'weapon';
  b.dataset.gun = id;
  b.setAttribute('aria-label', g.name + '，' + g.kind + '，每发弹丸伤害 ' + g.damage);
  b.title =
    g.kind +
    ' · 单枚弹丸伤害 ' +
    g.damage +
    ' · 弹速 ' +
    g.bulletSpeed +
    ' 像素/秒' +
    ' · 每次发射 ' +
    g.pellets +
    ' 枚 · 弹匣 ' +
    g.magazine +
    ' 发 · 换弹 ' +
    g.reloadSeconds +
    ' 秒';
  b.innerHTML =
    '<span class="check">' +
    icon('check') +
    '</span><canvas width="150" height="52"></canvas><span class="weapon-text"><strong>' +
    g.name +
    '</strong><small>' +
    g.code +
    '</small></span>';
  thumbnail(b.querySelector('canvas'), id);
  b.onclick = () => {
    const pick = configs[side];
    choose(config(id, pick.preset < 0 ? 0 : pick.preset));
  };
  $('weapons').append(b);
});
function choose(c) {
  if (phase !== 'setup' || ready[side]) return;
  configs[side] = cleanConfig(c);
  preview();
  net?.send({ type: 'kit', cfg: configs[side], ready: false });
  refresh();
}
$('anchors').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button || button.disabled) return;
  const i = Number(button.dataset.preset),
    current = configs[side];
  if (i >= 0) {
    choose(config(current.gun, i));
    return;
  }
  modal(
    '自定鼠标锚点',
    '<p>点击枪身，十字标记处就是鼠标抓住的位置。</p><canvas id="anchor-map" width="360" height="142" aria-label="点击枪械选择锚点"></canvas><p></p><button id="apply-anchor" class="primary wide">使用此锚点</button>',
  );
  const canvas = $('anchor-map');
  let chosen = { ...current, preset: -1 };
  const box = thumbnail(canvas, chosen.gun, chosen);
  canvas.onpointerdown = (ev) => {
    const r = canvas.getBoundingClientRect();
    const x = (((ev.clientX - r.left) * canvas.width) / r.width - box.x) / box.scale,
      y = (((ev.clientY - r.top) * canvas.height) / r.height - box.y) / box.scale;
    chosen = { ...chosen, ...nearestAnchor(chosen.gun, x, y) };
    thumbnail(canvas, chosen.gun, chosen);
  };
  $('apply-anchor').onclick = () => {
    choose(chosen);
    dialog.close();
  };
});
function overlay(en, title, detail, button = false) {
  $('round-overlay').hidden = false;
  $('overlay-en').textContent = en;
  $('overlay-title').textContent = title;
  $('overlay-text').textContent = detail;
  $('overlay-action').hidden = !button;
}
function refresh() {
  const inDuel = phase === 'countdown' || phase === 'fight';
  stage.setExpanded(inDuel);
  if (inDuel) $('toast').hidden = true;
  if (phase !== 'countdown') {
    $('intro-caption').classList.remove('visible');
    $('viewport').classList.remove('intro-bars');
  }
  if (!inDuel && dialog.open && $('battle-return')) dialog.close();
  const local = configs[side],
    locked = phase !== 'setup' || ready[side] || busy;
  for (const b of $('weapons').children) {
    b.disabled = locked;
    b.setAttribute('aria-pressed', String(+b.dataset.gun === local.gun));
  }
  for (const b of $('anchors').children) {
    b.disabled = locked;
    b.setAttribute('aria-pressed', String(+b.dataset.preset === local.preset));
  }
  $('home-actions').hidden = mode !== 'home';
  $('room-actions').hidden = mode === 'home';
  $('create').disabled = $('join').disabled = $('practice').disabled = busy;
  $('phase').lastElementChild.textContent = {
    setup: '准备阶段',
    countdown: '即将开战',
    fight: '战斗进行中',
    over: '对局结束',
  }[phase];
  $('field').classList.toggle('playing', phase === 'fight');
  $('name0').textContent = mode === 'home' ? '玩家一' : side === 0 ? '你' : '房主';
  $('name1').textContent =
    mode === 'home'
      ? '玩家二'
      : mode === 'practice'
        ? '训练对手'
        : side === 1
          ? '你'
          : net?.connected
            ? '对手'
            : '等待加入';
  $('invite').hidden = !(mode === 'net' && side === 0 && address && phase === 'setup');
  $('addr').textContent = address;
  $('room-info').textContent =
    phase === 'setup'
      ? mode === 'practice'
        ? '训练对手已准备就绪'
        : !net?.connected
          ? statusText
          : ready[1 - side]
            ? '对手已准备就绪'
            : '对手正在配置武器'
      : phase === 'over'
        ? '本回合已结束'
        : mode === 'practice'
          ? '单人试枪进行中'
          : 'P2P 双人决斗进行中';
  $('ready').hidden = phase !== 'setup';
  $('ready').disabled = busy || (mode === 'net' && !net?.connected);
  $('ready').innerHTML =
    icon(ready[side] ? 'check' : 'play') + (ready[side] ? '已准备 · 取消准备' : '准备就绪');
  $('leave').textContent = mode === 'practice' ? '结束试枪' : '退出房间';
  $('round-overlay').hidden = phase !== 'over';
  if (phase === 'over') {
    const win = world.winner;
    overlay(
      'ROUND COMPLETE',
      win === -1 ? '平局' : win === side ? '你赢了！' : '你输了',
      '剩余生命值　' + world.players[side].hp + ' ∶ ' + world.players[1 - side].hp,
      true,
    );
  }
  hud();
}
function hud() {
  world.players.forEach((p, i) => {
    if (lastHp[i] !== p.hp) {
      $('hp' + i).textContent = p.hp;
      $('bar' + i).style.width = p.hp + '%';
      lastHp[i] = p.hp;
    }
    const gun = guns[p.gun];
    const ammo = p.ammo ?? gun.magazine;
    const reloading = phase === 'fight' && ammo === 0;
    const status = reloading ? (world.time < p.reloadAfter ? '停稳 0.5 秒' : '换弹中') : '';
    const percent = reloading ? Math.min(99, Math.floor((100 * p.reloadElapsed) / gun.reloadSeconds)) : 0;
    const count = ammo + ' / ' + gun.magazine;
    const key = count + status + percent;
    if (lastMagazine[i] === key) return;
    lastMagazine[i] = key;
    $('ammo' + i).textContent = count;
    $('reload-label' + i).textContent = status;
    const meter = $('reload' + i);
    meter.hidden = !reloading;
    meter.value = percent;
  });
}
function home(message) {
  const mine = configs[side];
  net?.close();
  net = null;
  side = 0;
  mode = 'home';
  phase = 'setup';
  ready = [false, false];
  configs = [mine, config(2)];
  busy = false;
  address = '';
  fromSnap = null;
  preview();
  refresh();
  if (message) notice(message);
}
$('leave').onclick = () => home();
function lobby() {
  phase = 'setup';
  ready = [false, mode === 'practice'];
  fromSnap = null;
  lastSnap = -1;
  remoteSeq = -1;
  preview();
  refresh();
}
function begin(id, height) {
  if (dialog.open) dialog.close();
  const slot = $('arena-slot').getBoundingClientRect();
  arena.dockHeight = (W * slot.height) / slot.width;
  arena.matchHeight = height;
  phase = 'countdown';
  round = id;
  countEnd = performance.now() + INTRO_MS;
  accumulator = 0;
  lastShot = '';
  sendAt = 0;
  inputSeq = 0;
  remoteSeq = -1;
  fromSnap = null;
  lastSnap = -1;
  preview(height);
  refresh();
  $('field').focus({ preventScroll: true });
}
function maybeStart() {
  if (side === 0 && phase === 'setup' && ready.every(Boolean) && (mode === 'practice' || net?.connected)) {
    const id = round + 1;
    const height = clamp(Math.round((W * innerHeight) / innerWidth), 320, 2400);
    net?.send({ type: 'start', id, configs, height });
    begin(id, height);
  }
}
$('ready').onclick = () => {
  if (phase !== 'setup' || (mode === 'net' && !net?.connected)) return;
  ready[side] = !ready[side];
  net?.send({ type: 'kit', cfg: configs[side], ready: ready[side] });
  refresh();
  maybeStart();
};
$('practice').onclick = () => {
  mode = 'practice';
  side = 0;
  configs[1] = config(0);
  lobby();
  ready[0] = true;
  maybeStart();
};
$('overlay-action').onclick = () => {
  if (phase !== 'over') return;
  if (mode === 'practice') {
    lobby();
    return;
  }
  if (side === 0) {
    net.send({ type: 'lobby', id: round });
    lobby();
  } else {
    net?.send({ type: 'again', id: round });
    $('overlay-action').textContent = '等待房主同步…';
  }
};
function receive(msg) {
  if (mode !== 'net') return;
  if ((msg.type === 'state' || msg.type === 'end') && (side !== 1 || !validSnapshot(msg.w))) return;
  if (msg.type === 'kit' && phase === 'setup') {
    configs[1 - side] = cleanConfig(msg.cfg);
    ready[1 - side] = msg.ready === true;
    preview();
    refresh();
    maybeStart();
  }
  if (
    msg.type === 'start' && Number.isSafeInteger(msg.id) && msg.id > 0 &&
    side === 1 &&
    phase === 'setup' &&
    Array.isArray(msg.configs) &&
    msg.configs.length === 2
  ) {
    configs = msg.configs.map(cleanConfig);
    begin(msg.id, Number.isFinite(msg.height) ? clamp(msg.height, 320, 2400) : H);
  }
  if (msg.id !== round) return;
  if (
    msg.type === 'input' &&
    side === 0 &&
    phase === 'fight' &&
    Number.isFinite(msg.x) &&
    Number.isFinite(msg.y) &&
    msg.seq > remoteSeq
  ) {
    remoteSeq = msg.seq;
    if (Number.isSafeInteger(msg.motion) && msg.motion >= inputs[1].motion) inputs[1].motion = msg.motion;
    Object.assign(inputs[1], {
      x: clamp(msg.x, W / 2, W),
      y: clamp(msg.y, 0, world.height),
      down: msg.down === true,
    });
  }
  if (msg.type === 'tap' && side === 0 && phase === 'fight') inputs[1].tap = true;
  if (
    msg.type === 'state' &&
    side === 1 &&
    ['fight', 'countdown'].includes(phase) &&
    msg.w?.time > lastSnap
  ) {
    lastSnap = msg.w.time;
    fromSnap = world;
    snapTime = performance.now();
    world = { ...msg.w, height: msg.w.height ?? H };
    if (phase === 'countdown') {
      phase = 'fight';
      refresh();
    }
    hud();
  }
  if (msg.type === 'end' && side === 1 && ['fight', 'countdown'].includes(phase)) {
    world = { ...msg.w, height: msg.w.height ?? H };
    finish();
  }
  if (msg.type === 'again' && side === 0) {
    if (phase === 'over') lobby();
    if (phase === 'setup') net.send({ type: 'lobby', id: round });
  }
  if (msg.type === 'lobby' && side === 1 && phase === 'over') lobby();
}
function finish() {
  phase = 'over';
  fromSnap = null;
  inputs.forEach((i) => {
    i.down = false;
    i.tap = false;
  });
  $('overlay-action').textContent = '再来一局';
  refresh();
}
async function connect(host, code) {
  if (busy || mode !== 'home') return;
  busy = true;
  const mine = configs[0];
  side = host ? 0 : 1;
  configs = host ? [mine, config(2)] : [config(), mine];
  ready = [false, false];
  mode = 'net';
  statusText = host ? '正在创建房间…' : '正在连接房主…';
  preview();
  refresh();
  const Room = online ? online.OnlineRoom : PeerRoom;
  const session = new Room(host, {
    error: (msg) => {
      if (net === session) home(msg);
    },
    joining: () => {
      statusText = '对手已加入，正在建立直连…';
      refresh();
    },
    left: (reason) => {
      if (net !== session) return;
      statusText = reason || '对手已离开，等待新玩家加入';
      configs[1] = config(2);
      lobby();
    },
    connected: () => {
      if (net !== session) return;
      busy = false;
      net.send({ type: 'kit', cfg: configs[side], ready: ready[side] });
      refresh();
      notice('双方已直连，可以准备了。');
    },
    message: receive,
  }, code);
  net = session;
  try {
    const result = await session.open();
    if (net !== session || !result) return;
    if (host) {
      address = online ? result.code : (pageHasRoomIP ? location.hostname : result.address) + ':' + result.port;
      statusText = '等待对手加入 · 点击复制' + inviteLabel;
    }
    busy = false;
    refresh();
  } catch (e) {
    if (net === session)
      home(online && e instanceof TypeError ? '无法加载公网联机组件，请刷新页面再试。' :
        e.message === 'Failed to fetch' ? '无法连接房间服务，请从房主的 IP 地址打开游戏。' : e.message);
  }
}
$('create').onclick = () => connect(true);
$('invite').onclick = async () => {
  const roomAddress = address;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(roomAddress);
      notice('已复制' + inviteLabel);
      return;
    } catch {}
  }
  // Plain HTTP on a LAN can still copy a selected field from a click handler.
  modal(
    '复制' + inviteLabel,
    '<p>按 Ctrl+C 或 ⌘C 复制，然后发给对手。</p><label>' + inviteLabel + '<input id="copy-address" readonly></label>',
  );
  const input = $('copy-address');
  input.value = roomAddress;
  input.focus();
  input.select();
  try {
    if (document.execCommand('copy')) {
      dialog.close();
      notice('已复制' + inviteLabel);
    }
  } catch {}
};
$('join').onclick = () => {
  if (online) {
    modal('输入房间码',
      '<p>输入房主发来的 8 位房间码。</p><form id="code-form"><label>房间码<input id="room-code" placeholder="例如 K8MF3R7P" maxlength="18" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label><div id="join-error" class="error" role="alert"></div><button class="primary wide" type="submit">加入房间</button></form>');
    $('room-code').focus();
    $('code-form').onsubmit = (e) => {
      e.preventDefault();
      const code = online.normalizeCode($('room-code').value);
      if (!code) {
        $('join-error').textContent = '请输入完整的 8 位房间码。';
        return;
      }
      dialog.close();
      connect(false, code);
    };
    return;
  }
  modal(
    '通过 IP 加入',
    '<p>粘贴房主复制的 IP 和端口。异地组网时请使用房主的虚拟 IP。</p><form id="join-form"><label>房主地址<input id="ip" placeholder="192.168.1.20:4173" autocomplete="off" spellcheck="false" required></label><div id="join-error" class="error" role="alert"></div><button class="primary wide" type="submit">加入房间</button></form>',
  );
  if (pageHasRoomIP) $('ip').value = location.host;
  $('ip').focus();
  $('ip').select();
  $('join-form').onsubmit = (e) => {
    e.preventDefault();
    const val = $('ip').value.trim();
    let url;
    try {
      url = new URL(val.includes('://') ? val : 'http://' + val);
      if (
        url.protocol !== 'http:' ||
        url.username ||
        url.password ||
        (!isIPv4(url.hostname) &&
          url.hostname !== 'localhost' &&
          !/^\[[0-9a-f:]+\]$/i.test(url.hostname))
      )
        throw Error();
      if (!url.port && !/:80(?:\/|$)/.test(val)) url.port = location.port || '4173';
    } catch {
      $('join-error').textContent = '请输入有效的 IP 地址，可附带端口。';
      return;
    }
    dialog.close();
    if (url.origin === location.origin) connect(false);
    else {
      url.pathname = '/';
      url.search = '?join=1';
      url.hash = new URLSearchParams({ kit: JSON.stringify(configs[0]) });
      location.assign(url.href);
    }
  };
};
function sendInput() {
  if (mode === 'net' && side === 1) {
    const i = inputs[1];
    net?.send(
      { type: 'input', id: round, seq: ++inputSeq, x: i.x, y: i.y, down: i.down, motion: i.motion },
      true,
    );
  }
}
const field = $('field');
function point(e) {
  if (phase !== 'fight' || dialog.open) return;
  const r = field.getBoundingClientRect();
  const view = fieldView(r.width, r.height, world.height);
  inputs[side].x = clamp((e.clientX - r.left - view.left) / view.scale, (side * W) / 2, ((side + 1) * W) / 2);
  inputs[side].y = clamp((e.clientY - r.top - view.top) / view.scale, 0, world.height);
}
window.addEventListener('pointermove', (e) => {
  if (phase !== 'fight') return;
  const input = inputs[side];
  if (input.clientX !== e.clientX || input.clientY !== e.clientY || e.movementX || e.movementY) {
    input.motion++;
    input.clientX = e.clientX;
    input.clientY = e.clientY;
  }
});
field.addEventListener('pointermove', point);
field.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || phase !== 'fight' || dialog.open) return;
  e.preventDefault();
  unlock();
  field.setPointerCapture(e.pointerId);
  point(e);
  inputs[side].down = true;
  inputs[side].tap = true;
  sendInput();
  if (side === 1) net?.send({ type: 'tap', id: round });
});
function release() {
  if (inputs[side]) {
    inputs[side].down = false;
    sendInput();
  }
}
function showBattleMenu(e) {
  if (!stage.expanded || dialog.open) return;
  e.preventDefault();
  release();
  modal(
    '对战菜单',
    '<button id="battle-return" class="primary wide">返回战斗</button><button class="nav-btn" data-music aria-label="背景音乐"></button><button id="battle-leave" class="text-btn"></button>',
  );
  updateMusicButtons();
  $('battle-return').onclick = () => dialog.close();
  $('battle-leave').textContent = mode === 'practice' ? '结束试枪' : '退出房间';
  $('battle-leave').onclick = () => {
    dialog.close();
    home();
  };
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.repeat) showBattleMenu(e);
});
field.addEventListener('contextmenu', showBattleMenu);
window.addEventListener('pointerup', release);
field.addEventListener('pointercancel', release);
window.addEventListener('blur', release);
window.addEventListener('pagehide', () => net?.close());
function interpolate(now) {
  if (!fromSnap || side !== 1 || phase !== 'fight') return world;
  const t = clamp((now - snapTime) / 34, 0, 1);
  return {
    ...world,
    players: world.players.map((p, i) => {
      const old = fromSnap.players[i],
        da = Math.atan2(Math.sin(p.a - old.a), Math.cos(p.a - old.a));
      return { ...p, x: old.x + (p.x - old.x) * t, y: old.y + (p.y - old.y) * t, a: old.a + da * t };
    }),
  };
}
let prev = performance.now();
function advance(now) {
  const dt = clamp((now - prev) / 1000, 0, document.hidden ? 1 : 0.08);
  prev = now;
  if (phase === 'countdown') {
    const t = introProgress(now);
    const shot =
      t < 0.13 ? '' : t < 0.36 ? 'own' : t < 0.55 ? '' : t < 0.78 ? 'enemy' : t < 0.91 ? '' : 'ready';
    if (shot !== lastShot) {
      lastShot = shot;
      const caption = $('intro-caption');
      caption.classList.toggle('visible', Boolean(shot));
      caption.classList.toggle('enemy', shot === 'enemy');
      if (shot) {
        const player = world.players[shot === 'enemy' ? 1 - side : side];
        $('intro-role').textContent =
          shot === 'ready' ? 'DUEL' : (shot === 'enemy' ? '对手' : '你') + ' · P' + (player.side + 1);
        $('intro-gun').textContent = shot === 'ready' ? '准备开火' : guns[player.gun].name;
        noise('tick');
      }
    }
    $('viewport').classList.toggle('intro-bars', t < 0.85);
    if (now >= countEnd && side === 0) {
      phase = 'fight';
      refresh();
    }
  }
  if (phase === 'fight') {
    if (side === 0) {
      accumulator += dt;
      while (accumulator >= STEP && world.winner === null) {
        if (mode === 'practice') bot(world, inputs[1], STEP);
        tick(world, inputs, STEP);
        accumulator -= STEP;
      }
      if (world.winner !== null) {
        net?.send({ type: 'end', id: round, w: world });
        finish();
      } else if (now >= sendAt && net) {
        net.send({ type: 'state', id: round, w: world }, true);
        sendAt = now + 32;
      }
    } else if (now >= sendAt) {
      sendInput();
      sendAt = now + 18;
    }
    hud();
  }
  return dt;
}
function introProgress(now) {
  return clamp(1 - (countEnd - now) / INTRO_MS, 0, 1);
}
function frame(now) {
  const dt = advance(now);
  arena.draw(interpolate(now), phase, now / 1000, dt, noise, side, stage.progress, introProgress(now));
  requestAnimationFrame(frame);
}
// A host testing in two tabs must keep simulating when its canvas is hidden.
setInterval(() => {
  if (document.hidden && mode === 'net' && side === 0) advance(performance.now());
}, 100);
preview();
refresh();
requestAnimationFrame(frame);
if (!online && initialQuery.get('join') === '1') {
  history.replaceState(null, '', location.pathname);
  connect(false);
}
