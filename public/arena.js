import { W, H, guns, worldPoint, clamp } from './game.js';
import { canyon, sprite } from './art.js';
const team = ['#bef0a5', '#ffb17d'];
export const INTRO_MS = 3800;

// The same fitted rectangle draws the battlefield and converts pointer positions back to world units.
export function fieldView(width, height, worldHeight) {
  const scale = Math.min(width / W, height / worldHeight);
  return { scale, left: (width - W * scale) / 2, top: (height - worldHeight * scale) / 2 };
}

function introCamera(players, side, t, height, worldHeight) {
  const middle = [W / 2, height / 2, 1];
  const focus = (p) => {
    const [x, y] = worldPoint(p, ...guns[p.gun].center);
    return [x, (p.y / worldHeight) * height + y - p.y, 3.6];
  };
  const own = focus(players[side]),
    enemy = focus(players[1 - side]);
  const bridge = [W / 2, (own[1] + enemy[1]) / 2, 1.18];
  const shots = [
    [0, middle],
    [0.22, own],
    [0.35, own],
    [0.49, bridge],
    [0.63, enemy],
    [0.76, enemy],
    [0.97, middle],
  ];
  for (let i = 1; i < shots.length; i++) {
    const [end, to] = shots[i];
    if (t > end) continue;
    const [start, from] = shots[i - 1];
    const u = clamp((t - start) / (end - start), 0, 1);
    const ease = u * u * (3 - 2 * u);
    return from.map((v, j) => v + (to[j] - v) * ease);
  }
  return middle;
}

export function drawProjectile(ctx, bullet, localSide) {
  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  ctx.rotate(Math.atan2(bullet.vy, bullet.vx));
  if (bullet.side === localSide) {
    ctx.fillStyle = '#184a49';
    ctx.fillRect(-15, -2, 16, 4);
    ctx.fillStyle = '#67e9d8';
    ctx.fillRect(-12, -1, 13, 2);
    ctx.fillStyle = '#dbfff2';
    ctx.fillRect(-3, -1, 4, 2);
  } else {
    // The stepped wake and bright head distinguish incoming fire even without color.
    ctx.fillStyle = '#6c203cd9';
    ctx.fillRect(-34, -2, 29, 4);
    ctx.fillRect(-21, -4, 20, 8);
    ctx.fillRect(-7, -6, 7, 12);
    ctx.fillRect(0, -3, 3, 6);
    ctx.fillStyle = '#ff455b';
    ctx.fillRect(-29, -1, 18, 2);
    ctx.fillRect(-18, -3, 17, 6);
    ctx.fillRect(-6, -5, 5, 10);
    ctx.fillStyle = '#fff2df';
    ctx.fillRect(-10, -1, 12, 2);
    ctx.fillRect(-5, -3, 4, 6);
  }
  ctx.restore();
}

// Animate the live canvas from its position in the page. The slot keeps scroll and layout stable.
export class StageTransition {
  constructor(viewport, slot, reducedMotion) {
    this.viewport = viewport;
    this.slot = slot;
    this.reducedMotion = reducedMotion;
    this.expanded = false;
    this.from = 0;
    this.motion = null;
    this.chrome = document.querySelectorAll('header, .sectionline, .stagefoot, .panels, footer');
  }
  get progress() {
    const to = Number(this.expanded);
    if (!this.motion) return to;
    const t = this.motion.effect.getComputedTiming().progress ?? 0;
    return this.from + (to - this.from) * t;
  }
  setExpanded(expanded, retarget = false) {
    if (expanded === this.expanded && !retarget) return;
    const start = this.viewport.getBoundingClientRect();
    this.from = this.progress;
    this.motion?.cancel();
    this.motion = null;
    this.expanded = expanded;
    document.documentElement.classList.toggle('in-duel', expanded);
    for (const element of this.chrome) element.inert = expanded;
    this.viewport.classList.add('expanded');
    const end = expanded ? this.viewport.getBoundingClientRect() : this.slot.getBoundingClientRect();
    const rect = (r) => ({
      left: r.left + 'px',
      top: r.top + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
    });
    if (this.reducedMotion.matches) {
      this.viewport.classList.toggle('expanded', expanded);
      return;
    }
    const animation = this.viewport.animate([rect(start), rect(end)], {
      duration: 720 * Math.abs(Number(expanded) - this.from),
      easing: 'cubic-bezier(.32,.04,.19,1)',
      fill: 'both',
    });
    this.motion = animation;
    animation.onfinish = () => {
      if (this.motion !== animation) return;
      this.viewport.classList.toggle('expanded', expanded);
      this.motion = null;
      animation.cancel();
    };
  }
}

export class Arena {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.back = canyon();
    this.fx = [];
    this.history = [];
    this.matchHeight = H;
    this.dockHeight = H;
    this.quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  reset() {
    this.fx = [];
    this.history = [];
  }
  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        v = 25 + Math.random() * 120;
      this.fx.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        color,
        life: 0.18 + Math.random() * 0.18,
      });
    }
  }
  resizeBuffer() {
    // Keep the backing store stable while the DOM animates the canvas through intermediate sizes.
    const density = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(innerWidth * density);
    this.canvas.height = Math.round(innerHeight * density);
  }
  draw(w, phase, now, dt, noise, side, expansion, intro) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    const cssWidth = this.canvas.clientWidth,
      cssHeight = this.canvas.clientHeight;
    if (!cssWidth || !cssHeight) return;
    const active = phase !== 'setup';
    const dockHeight = expansion === 0 ? (W * cssHeight) / cssWidth : this.dockHeight;
    const height = dockHeight + (this.matchHeight - dockHeight) * expansion;
    const view = fieldView(cssWidth, cssHeight, height);
    const sx = this.canvas.width / cssWidth,
      sy = this.canvas.height / cssHeight;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#19201c';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.setTransform(sx * view.scale, 0, 0, sy * view.scale, sx * view.left, sy * view.top);
    ctx.beginPath();
    ctx.rect(0, 0, W, height);
    ctx.clip();
    if (phase === 'countdown' && !this.quiet) {
      const [x, y, zoom] = introCamera(w.players, side, intro, height, w.height);
      const halfW = W / (2 * zoom),
        halfH = height / (2 * zoom);
      ctx.translate(W / 2, height / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-clamp(x, halfW, W - halfW), -clamp(y, halfH, height - halfH));
    }
    const backdropScale = Math.max(W / this.back.width, height / this.back.height);
    const bw = this.back.width * backdropScale,
      bh = this.back.height * backdropScale;
    ctx.drawImage(this.back, (W - bw) / 2, (height - bh) / 2, bw, bh);
    ctx.save();
    ctx.setLineDash([5, 8]);
    ctx.strokeStyle = '#fff8d873';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, height);
    ctx.stroke();
    ctx.restore();
    // Small center marks stay readable without covering the players.
    ctx.fillStyle = '#fcf1c9a6';
    ctx.fillRect(W / 2 - 7, height - 9, 14, 2);
    for (const p of w.players) {
      const g = guns[p.gun],
        last = this.history[p.side] || { shots: p.shots, hits: p.hits, flash: 0, damage: 0 };
      const bob = active || this.quiet ? 0 : Math.sin(now * 1.6 + p.side * 0.9) * 2;
      const pose = {
        ...p,
        y: (p.y * height) / w.height + bob,
        a: active ? p.a : p.a + (p.side ? 0.075 : -0.075),
      };
      const [cx, cy] = worldPoint(pose, ...g.center),
        [mx, my] = worldPoint(pose, ...g.muzzle);
      if (p.shots > last.shots) {
        last.flash = 0.085;
        noise('shot', p.gun);
      }
      if (p.hits > last.hits) {
        last.damage = 0.15;
        this.burst(cx, cy, '#fff1b7', 12);
        noise('hit', p.gun);
      }
      last.shots = p.shots;
      last.hits = p.hits;
      last.flash = Math.max(0, last.flash - dt);
      last.damage = Math.max(0, last.damage - dt);
      this.history[p.side] = last;
      ctx.save();
      ctx.translate(Math.round(pose.x), Math.round(pose.y));
      ctx.rotate(pose.a);
      ctx.scale(g.scale, g.scale * (p.side ? -1 : 1));
      ctx.shadowColor = '#443b3699';
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 4;
      ctx.drawImage(sprite(p.gun), -p.ax, -p.ay);
      ctx.restore();
      if (last.flash > 0) {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(p.a);
        ctx.fillStyle = '#ffcf65';
        ctx.beginPath();
        ctx.moveTo(-2, -4);
        ctx.lineTo(9, -7);
        ctx.lineTo(8, -3);
        ctx.lineTo(24, 0);
        ctx.lineTo(8, 3);
        ctx.lineTo(10, 7);
        ctx.lineTo(-2, 4);
        ctx.fill();
        ctx.fillStyle = '#fff9cc';
        ctx.fillRect(0, -2, 12, 4);
        ctx.restore();
      }
      // The cross is drawn at the actual selected pivot for both guns.
      const px = Math.round(pose.x),
        py = Math.round(pose.y);
      ctx.fillStyle = '#29362bd9';
      ctx.fillRect(px - 6, py - 2, 13, 5);
      ctx.fillRect(px - 2, py - 6, 5, 13);
      ctx.fillStyle = team[p.side];
      ctx.fillRect(px - 5, py - 1, 11, 3);
      ctx.fillRect(px - 1, py - 5, 3, 11);
      if (phase === 'fight' || phase === 'countdown') continue;
      const lx = Math.round(cx) - 14,
        ly = Math.max(6, Math.round(cy) - 42);
      ctx.fillStyle = last.damage ? '#e0a177' : '#2c352e';
      ctx.fillRect(lx, ly, 30, 16);
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = team[p.side];
      ctx.fillText('P' + (p.side + 1), lx + 15, ly + 12);
      ctx.fillStyle = '#2c352e';
      ctx.fillRect(lx + 12, ly + 16, 6, 2);
      ctx.fillRect(lx + 14, ly + 18, 2, 2);
    }
    for (const b of w.bullets) drawProjectile(ctx, { ...b, y: (b.y * height) / w.height }, side);
    this.fx = this.fx.filter((q) => q.life > 0);
    for (const q of this.fx) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += 210 * dt;
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x | 0, q.y | 0, 3, 3);
    }
    ctx.restore();
  }
}
