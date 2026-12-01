import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';

const firstPort = Number(process.env.PORT || 4173);
let port = firstPort;
const openOnStart = process.argv.includes('--open');
const files = new Set([
  'index.html',
  'style.css',
  'app.js',
  'arena.js',
  'art.js',
  'game.js',
  'peer.js',
  'icon.svg',
  'dust-canyon.wav',
]);
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' };
function sendMusic(req, res, data) {
  let start = 0, end = data.length - 1;
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Accept-Ranges', 'bytes');
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + data.length }).end();
      return;
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + data.length);
  }
  res.setHeader('Content-Length', end - start + 1);
  res.end(req.method === 'HEAD' ? undefined : data.subarray(start, end + 1));
}
const ips = Object.entries(networkInterfaces())
  .sort(([a], [b]) => Number(!/^(en|eth|wl)/.test(a)) - Number(!/^(en|eth|wl)/.test(b)))
  .flatMap(([, entries]) => entries.filter((e) => e.family === 'IPv4' && !e.internal).map((e) => e.address));
const member = () => ({ key: randomUUID(), seen: Date.now(), queue: [] });
let room;
function expire() {
  if (room && Date.now() - room.host.seen > 65000) room = null;
  if (room?.guest && Date.now() - room.guest.seen > 65000) leave('guest');
}
function leave(role) {
  if (role === 'host') room = null;
  else {
    room.guest = null;
    room.host.queue = [{ type: 'left' }];
  }
}
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
async function json(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    if ((size += chunk.length) > 65536) fail(413, '请求太大。');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    fail(400, '无效的请求。');
  }
}
function signal(action, body, key) {
  expire();
  if (action === 'create') {
    if (room) fail(409, '这个地址已有房间。可以通过 IP 加入，或先关闭旧房间。');
    room = { host: member(), guest: null };
    return { key: room.host.key, address: ips[0] || '127.0.0.1', port };
  }
  if (!room) fail(404, '房间已关闭或尚未创建。');
  if (action === 'join') {
    if (room.guest) fail(409, '房间已满。');
    room.guest = member();
    room.host.queue.push({ type: 'joined', peer: room.guest.key.slice(0, 12) });
    return { key: room.guest.key, peer: room.guest.key.slice(0, 12) };
  }
  const role = key && key === room.host.key ? 'host' : key && key === room.guest?.key ? 'guest' : null;
  if (!role) fail(403, '房间连接已过期。');
  const self = room[role],
    other = room[role === 'host' ? 'guest' : 'host'];
  self.seen = Date.now();
  if (action === 'poll') return { events: self.queue.splice(0) };
  if (action === 'leave') {
    leave(role);
    return {};
  }
  if (action !== 'signal' || !['description', 'candidate'].includes(body.type)) fail(400, '无效的信令。');
  if (other && room.guest?.key.slice(0, 12) === body.peer && other.queue.length < 192)
    other.queue.push({ type: body.type, data: body.data, peer: body.peer });
  return {};
}
const server = http.createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'POST' && path.startsWith('/api/')) {
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
        fail(403, '请在房主的游戏页面加入。');
      if (!req.headers['content-type']?.startsWith('application/json')) fail(415, '需要 JSON 请求。');
      const result = signal(path.slice(5), await json(req), req.headers.authorization?.slice(7));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } else {
      const name = path === '/' ? 'index.html' : path.slice(1);
      if (!['GET', 'HEAD'].includes(req.method) || !files.has(name)) fail(404, '找不到该资源。');
      const data = await readFile(new URL('./public/' + name, import.meta.url));
      if (name === 'dust-canyon.wav') return sendMusic(req, res, data);
      res
        .writeHead(200, { 'Content-Type': types[name.split('.').pop()] + '; charset=utf-8' })
        .end(req.method === 'HEAD' ? undefined : data);
    }
  } catch (e) {
    res
      .writeHead(e.status || 500, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ error: e.status ? e.message : '服务暂时不可用。' }));
  }
});
function openGame() {
  const url = 'http://localhost:' + port + '/';
  const windows = process.platform === 'win32';
  const opener = windows ? 'rundll32.exe' : process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open';
  const args = windows ? ['url.dll,FileProtocolHandler', url] : [url];
  execFile(opener, args, { windowsHide: true }, (err) => {
    if (err) console.log('请在浏览器中打开 ' + url);
  });
}

async function isGameRunning() {
  try {
    // Older hosts cannot serve the bundled music. Keep their rooms running on their original port.
    const reply = await fetch('http://127.0.0.1:' + port + '/dust-canyon.wav', {
      method: 'HEAD',
      redirect: 'error',
      signal: AbortSignal.timeout(1500),
    });
    return (
      reply.ok &&
      reply.headers.get('content-type') === 'audio/wav' &&
      Number(reply.headers.get('content-length')) === (await stat(new URL('./public/dust-canyon.wav', import.meta.url))).size
    );
  } catch {
    return false;
  }
}

server.on('error', async (e) => {
  if (openOnStart && e.code === 'EADDRINUSE') {
    if (await isGameRunning()) {
      console.log('鼠标枪已运行，正在打开 http://localhost:' + port + '/');
      openGame();
      return;
    }
    if (port < Math.min(firstPort + 15, 65535)) {
      server.listen(++port, '0.0.0.0');
      return;
    }
  }
  console.error('启动失败：' + e.message);
  process.exitCode = 1;
});
server.on('listening', () => {
  port = server.address().port;
  console.log(
    ['鼠标枪  http://localhost:' + port, ...ips.map((ip) => '局域网  http://' + ip + ':' + port)].join('\n'),
  );
  if (openOnStart) {
    console.log('游戏运行中，请保留此窗口。按 Ctrl+C 可关闭服务。');
    openGame();
  }
});
server.listen(port, '0.0.0.0');
