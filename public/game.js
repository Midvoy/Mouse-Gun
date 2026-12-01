export const W = 1120,
  H = 384,
  STEP = 1 / 120;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const RELOAD_SETTLE = 0.5;
export const guns = [
  {
    name: '左轮手枪',
    code: 'REVOLVER',
    kind: '均衡',
    damage: 20,
    bulletSpeed: 875,
    shotHz: 140,
    period: 0.42,
    magazine: 6,
    reloadSeconds: 1.4,
    kick: 118,
    pellets: 1,
    spread: 0,
    scale: 3.1,
    presets: [
      [5, 10],
      [11, 6],
      [21, 5],
    ],
    muzzle: [28, 4.5],
    pixels: [
      '                          XX',
      '      XX    XXXX          XX',
      '    XXLLXXXXLLLLXXXXXXXXXXXX',
      '     XhhLLMMhhhhLLLLLLLLLLhX',
      '    XXLhXLLhLhLLhhhhhhhhhhmX',
      '   XmmMXXmLmLmMLXXXXXXXXXXXX',
      '   XmwwXhmhmhmhMX',
      '  XwwwwXXmmmmMMXX',
      '  XwWwwX XXXxX  X',
      ' XwWWwX    Xx   X',
      ' XwwWwX     XXXX',
      'XwwwwX',
      'XwWwwX',
      'XwwwX',
      ' XXXX',
    ],
  },
  {
    name: '冲锋枪',
    code: 'SMG',
    kind: '连发',
    damage: 9,
    bulletSpeed: 875,
    shotHz: 198,
    period: 0.135,
    magazine: 24,
    reloadSeconds: 2.1,
    kick: 67,
    pellets: 1,
    spread: 0.035,
    scale: 2.85,
    presets: [
      [8, 8],
      [15, 5],
      [26, 4],
    ],
    muzzle: [34, 4.5],
    pixels: [
      '           XX           XX',
      '        XXXhhXXXXXXXXXXXhX',
      '       XLLLLLLLLLLLhhhhhLXXXXXX',
      '  XXXXXXLhhMLMLMLMLLLLLLLhhhhMXXXX',
      ' XXhMhmXhhhhhhhhhhhMmMmMMmmmmMmhhX',
      ' XhhXXXMmmhmhmhmmmMMMMMMMXXXXXXXXX',
      ' XhX  XXMMMMXmmmXXXMMMXX',
      ' XX    XwWwXX  X  XmmMX',
      '       XWwX  XX   XmhMX',
      '      XwWwX        XmmMX',
      '      XwwX         XmhMX',
      '      XXXX         XmmmX',
      '                    XXXX',
    ],
  },
  {
    name: '霰弹枪',
    code: 'SHOTGUN',
    kind: '散射',
    damage: 8,
    bulletSpeed: 875,
    shotHz: 102,
    period: 0.76,
    magazine: 2,
    reloadSeconds: 1.8,
    kick: 174,
    pellets: 5,
    spread: 0.155,
    scale: 2.85,
    presets: [
      [4, 8],
      [16, 5],
      [28, 4],
    ],
    muzzle: [36, 3.5],
    pixels: [
      '                                XX',
      '           XXXXXXXXXXXXXXXXXXXXXhXXX',
      '          XLLLLLLLLLLLLLLLLLLLLLLLLX',
      '      XXXXXhLhhhhhhhhhhhhhhhhhhhhhmX',
      '    XXWwwwXmmhMMMMmmMmmmmmmmmmmmmMmX',
      '  XXWWwwwXMMMmmmXXWwWwWwWwWwWwXXXXX',
      ' XWWWWwwX XxX   XwwwwwwwwwwwX',
      'XWWwwwXX   X   X XXXXXXXXXXXX',
      'XWwwwX      XXX',
      'XwwXX',
      ' XXX',
    ],
  },
  {
    name: '狙击枪',
    code: 'SNIPER',
    kind: '高速单发',
    damage: 40,
    bulletSpeed: 1750,
    shotHz: 82,
    period: 1.1,
    magazine: 3,
    reloadSeconds: 2.4,
    kick: 190,
    pellets: 1,
    spread: 0,
    scale: 2.8,
    presets: [
      [5, 8],
      [18, 6],
      [34, 5],
    ],
    muzzle: [46, 5.5],
    pixels: [
      '             XXX        XXXX',
      '            XhLLXXXXXXXXhLLX',
      '            XmmmhhhhhhhhmhmX',
      '             XXXmX    XmXXXX',
      '               XmXXXXXXmXXXXX           XXXXXX',
      '   XXXXXX   XXXLLLLLLLLLLLhhhXXXXXXXXXXXhLLhhX',
      '  XWwwwwXXXXMMhhhhhhhhhmmmmmmhhhhhhhhhhhmmmmmX',
      ' XWWwwwwwwwwWwwwXmmmXXwwWwwwwXXXXXXXXXXXXXXXXX',
      ' XWwwwwwwXXXXwwX  Xx XXXXXX',
      ' XWwwXXX   XwwX    XX',
      ' XwXX      XwwX',
      ' XXX        XX',
    ],
  },
];
for (const g of guns) {
  g.width = Math.max(...g.pixels.map((row) => row.length));
  g.height = g.pixels.length;
  g.cells = g.pixels.flatMap((row, y) => [...row].flatMap((c, x) => (c !== ' ' ? [[x, y]] : [])));
  g.center = [0, 1].map((i) => g.cells.reduce((sum, c) => sum + c[i] + 0.5, 0) / g.cells.length);
}
export function config(gun = 0, preset = 0) {
  const [x, y] = guns[gun].presets[preset];
  return { gun, ax: x + 0.5, ay: y + 0.5, preset };
}
export function nearestAnchor(gun, x, y) {
  const cells = guns[gun].cells;
  let best = cells[0],
    d = Infinity;
  for (const cell of cells) {
    const cost = (cell[0] + 0.5 - x) ** 2 + (cell[1] + 0.5 - y) ** 2;
    if (cost < d) {
      best = cell;
      d = cost;
    }
  }
  return { ax: best[0] + 0.5, ay: best[1] + 0.5 };
}
export function cleanConfig(c) {
  if (!Number.isInteger(c?.gun) || !guns[c.gun]) return config();
  if (!Number.isFinite(c.ax) || !Number.isFinite(c.ay)) return config(c.gun);
  return {
    gun: c.gun,
    ...nearestAnchor(c.gun, c.ax, c.ay),
    preset: [-1, 0, 1, 2].includes(c.preset) ? c.preset : 0,
  };
}
export function makeWorld(configs, height = H) {
  return {
    height,
    time: 0,
    bullets: [],
    nextId: 0,
    winner: null,
    players: configs.map(cleanConfig).map((cfg, i) => ({
      ...cfg,
      x: W * (i ? 0.77 : 0.23),
      y: height * 0.54,
      a: i ? Math.PI : 0,
      hp: 100,
      ammo: guns[cfg.gun].magazine,
      reloadElapsed: 0,
      reloadAfter: 0,
      cool: 0,
      omega: 0,
      vx: 0,
      vy: 0,
      shots: 0,
      hits: 0,
      side: i,
    })),
  };
}
// Only accept complete renderable frames from the other browser.
export function validSnapshot(w) {
  if (!w || !Number.isFinite(w.time) || w.time < 0 ||
      !Number.isFinite(w.height) || w.height < 320 || w.height > 2400 ||
      ![null, -1, 0, 1].includes(w.winner) ||
      !Array.isArray(w.players) || w.players.length !== 2 ||
      !Array.isArray(w.bullets) || w.bullets.length > 128) return false;
  const finite = (v) => Number.isFinite(v) && Math.abs(v) < 1e9;
  return w.players.every((p, side) => p && p.side === side && Number.isInteger(p.gun) && guns[p.gun] &&
    [p.x, p.y, p.ax, p.ay, p.a, p.hp, p.ammo, p.reloadElapsed, p.reloadAfter, p.hits, p.shots].every(finite) &&
    p.hp >= 0 && p.hp <= 100 && p.ammo >= 0 && p.ammo <= guns[p.gun].magazine) &&
    w.bullets.every(b => b && (b.side === 0 || b.side === 1) && [b.x, b.y, b.vx, b.vy].every(finite));
}
export function worldPoint(p, gx, gy) {
  const s = guns[p.gun].scale,
    x = (gx - p.ax) * s,
    y = (gy - p.ay) * s * (p.side ? -1 : 1);
  const c = Math.cos(p.a),
    t = Math.sin(p.a);
  return [p.x + c * x - t * y, p.y + t * x + c * y];
}
function confine(p, x, y, height) {
  const g = guns[p.gun],
    points = [
      [0, 0],
      [g.width, 0],
      [0, g.height],
      [g.width, g.height],
    ].map(([a, b]) => worldPoint(p, a, b));
  const xs = points.map((pt) => pt[0] - p.x),
    ys = points.map((pt) => pt[1] - p.y);
  return [
    clamp(x, (p.side * W) / 2 - Math.min(...xs) + 2, ((p.side + 1) * W) / 2 - Math.max(...xs) - 2),
    clamp(y, 2 - Math.min(...ys), height - Math.max(...ys) - 2),
  ];
}
function move(p, input, dt, height) {
  const g = guns[p.gun],
    [tx, ty] = confine(p, input.x, input.y, height);
  // Filter pointer velocity so angular impulses remain comparable at different input rates.
  const k = 1 - Math.exp(-27 * dt);
  const vx = clamp((tx - p.x) / dt, -5400, 5400),
    vy = clamp((ty - p.y) / dt, -5400, 5400);
  const dvx = (vx - p.vx) * k,
    dvy = (vy - p.vy) * k;
  p.vx += dvx;
  p.vy += dvy;
  const [cx, cy] = worldPoint(p, ...g.center),
    rx = cx - p.x,
    ry = cy - p.y;
  const inertia = 360 + rx * rx + ry * ry;
  p.omega -= (rx * (dvy + p.vy * dt * 3.2) - ry * (dvx + p.vx * dt * 3.2)) / inertia;
  p.omega = clamp(p.omega * Math.exp(-2.35 * dt), -14, 14);
  p.a = (p.a + p.omega * dt) % (2 * Math.PI);
  [p.x, p.y] = confine(p, tx, ty, height);
}
function shoot(w, p, rand) {
  const g = guns[p.gun],
    [x, y] = worldPoint(p, ...g.muzzle);
  for (let n = 0; n < g.pellets; n++) {
    const offset =
      g.pellets === 1
        ? (rand() * 2 - 1) * g.spread
        : (((n + 0.2 + 0.6 * rand()) / g.pellets) * 2 - 1) * g.spread;
    const a = p.a + offset;
    w.bullets.push({
      id: ++w.nextId,
      side: p.side,
      x,
      y,
      vx: Math.cos(a) * g.bulletSpeed,
      vy: Math.sin(a) * g.bulletSpeed,
      damage: g.damage,
    });
  }
  // Fixed impulse magnitude per weapon. Its direction varies within a rear-facing cone.
  const direction = p.a + Math.PI + (rand() * 2 - 1) * 0.68;
  const dx = x - p.x,
    dy = y - p.y;
  p.omega +=
    ((dx * Math.sin(direction) - dy * Math.cos(direction)) * g.kick) /
    (480 + dx * dx * 0.22 + dy * dy * 0.22);
  p.cool = g.period;
  p.shots++;
  if (--p.ammo === 0) {
    p.reloadElapsed = 0;
    p.reloadAfter = w.time + RELOAD_SETTLE;
  }
}

function reload(w, p, input, dt) {
  const gun = guns[p.gun];
  // Raw motion also catches a cursor moving beyond the half-field clamp, or away and back between ticks.
  if (input.motion !== input.lastMotion || input.x !== input.lastX || input.y !== input.lastY)
    p.reloadAfter = w.time + RELOAD_SETTLE;
  p.reloadElapsed += clamp(w.time - p.reloadAfter, 0, dt);
  if (p.reloadElapsed + 1e-9 >= gun.reloadSeconds) {
    p.ammo = gun.magazine;
    p.reloadElapsed = 0;
  }
}
function hitsGun(p, x0, y0, x1, y1) {
  const g = guns[p.gun],
    r = Math.max(g.width, g.height) * g.scale * 1.2;
  if (
    Math.max(x0, x1) < p.x - r ||
    Math.min(x0, x1) > p.x + r ||
    Math.max(y0, y1) < p.y - r ||
    Math.min(y0, y1) > p.y + r
  )
    return false;
  const c = Math.cos(p.a),
    t = Math.sin(p.a),
    sy = p.side ? -1 : 1;
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (g.scale * 0.5));
  for (let n = 0; n <= steps; n++) {
    const q = n / (steps || 1),
      x = x0 + (x1 - x0) * q - p.x,
      y = y0 + (y1 - y0) * q - p.y;
    const ix = Math.floor(p.ax + (c * x + t * y) / g.scale),
      iy = Math.floor(p.ay + ((c * y - t * x) * sy) / g.scale);
    const cell = g.pixels[iy]?.[ix];
    if (cell && cell !== ' ') return true;
  }
  return false;
}
export function tick(w, inputs, dt = STEP, rand = Math.random) {
  if (w.winner !== null) return;
  w.time += dt;
  for (const p of w.players) {
    const i = inputs[p.side];
    move(p, i, dt, w.height);
    p.cool = Math.max(0, p.cool - dt);
    if (!p.ammo) reload(w, p, i, dt);
    if (p.ammo > 0 && (i.down || i.tap) && !p.cool) shoot(w, p, rand);
    i.lastX = i.x;
    i.lastY = i.y;
    i.lastMotion = i.motion;
    i.tap = false;
  }
  w.bullets = w.bullets.filter((b) => {
    const x = b.x,
      y = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const enemy = w.players[1 - b.side];
    if (hitsGun(enemy, x, y, b.x, b.y)) {
      enemy.hp = Math.max(0, enemy.hp - b.damage);
      enemy.hits++;
      return false;
    }
    return b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= w.height;
  });
  const [a, b] = w.players;
  if (!a.hp || !b.hp) w.winner = a.hp === b.hp ? -1 : a.hp ? 0 : 1;
}
export function bot(w, input, dt) {
  const [target, p] = w.players,
    t = w.time;
  if (!p.ammo) {
    input.down = false;
    return;
  }
  input.x = W * 0.77 + 52 * Math.sin(t * 0.77);
  input.y = w.height * 0.54 + 47 * Math.sin(t * 1.05) + 24 * Math.sin(t * 0.43);
  const [x, y] = worldPoint(target, ...guns[target.gun].center);
  const [mx, my] = worldPoint(p, ...guns[p.gun].muzzle);
  const aim = Math.atan2(y - my, x - mx) + 0.04 * Math.sin(t * 2);
  const delta = Math.atan2(Math.sin(aim - p.a), Math.cos(aim - p.a));
  p.omega += (delta * 18 - p.omega * 4) * dt;
  input.down = t > 1 && Math.abs(delta) < 0.13 && t % 1.6 < 0.63;
}
