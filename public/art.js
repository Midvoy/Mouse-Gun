import { guns } from './game.js';

const ink = {
  X: '#242b29',
  L: '#d1dbd2',
  h: '#94a99f',
  m: '#647972',
  M: '#445852',
  x: '#9a9c80',
  W: '#e3a45d',
  w: '#a16a42',
};
const sprites = new Map();
export function sprite(id) {
  if (sprites.has(id)) return sprites.get(id);
  const g = guns[id],
    c = document.createElement('canvas');
  c.width = g.width;
  c.height = g.height;
  const ctx = c.getContext('2d');
  g.pixels.forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (ink[v]) {
        ctx.fillStyle = ink[v];
        ctx.fillRect(x, y, 1, 1);
      }
    }),
  );
  sprites.set(id, c);
  return c;
}
export function thumbnail(canvas, id, marker) {
  const ctx = canvas.getContext('2d'),
    img = sprite(id),
    w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  const scale = Math.min(Math.floor((w - 20) / img.width), Math.floor((h - 10) / img.height));
  const x = Math.floor((w - img.width * scale) / 2),
    y = Math.floor((h - img.height * scale) / 2);
  ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
  if (marker) {
    const mx = x + marker.ax * scale,
      my = y + marker.ay * scale;
    ctx.fillStyle = '#182920';
    ctx.fillRect(mx - 5, my - 1, 11, 3);
    ctx.fillRect(mx - 1, my - 5, 3, 11);
    ctx.fillStyle = '#9af3ac';
    ctx.fillRect(mx - 5, my, 11, 1);
    ctx.fillRect(mx, my - 5, 1, 11);
  }
  return { x, y, scale };
}
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function canyon() {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 192;
  const ctx = c.getContext('2d'),
    rand = random(27109);
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  }
  function poly(color, pts) {
    // Scanline rasterization preserves the stepped silhouettes at every zoom level.
    const min = Math.max(0, Math.floor(Math.min(...pts.map((p) => p[1])))),
      max = Math.min(192, Math.ceil(Math.max(...pts.map((p) => p[1]))));
    for (let y = min; y < max; y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length],
          scan = y + 0.5;
        if ((a[1] <= scan && b[1] > scan) || (b[1] <= scan && a[1] > scan))
          xs.push(a[0] + ((b[0] - a[0]) * (scan - a[1])) / (b[1] - a[1]));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        rect(color, Math.round(xs[i]), y, Math.round(xs[i + 1]) - Math.round(xs[i]), 1);
    }
  }
  const grad = ctx.createLinearGradient(0, 0, 0, 154);
  grad.addColorStop(0, '#ca846f');
  grad.addColorStop(0.37, '#eeb58b');
  grad.addColorStop(0.67, '#f8ce96');
  grad.addColorStop(1, '#f1b481');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 560, 192);
  function sun(cx, cy, r) {
    for (let y = -r; y <= r; y++) {
      const width = Math.floor(Math.sqrt(r * r - y * y));
      rect(y > r * 0.6 ? '#ffe3a7' : '#ffebbb', cx - width, cy + y, width * 2, 1);
    }
  }
  sun(365, 56, 24);
  function cloud(x, y, w, h, shade, light) {
    const points = [
      [0, 0.84],
      [0.14, 0.81],
      [0.18, 0.62],
      [0.29, 0.6],
      [0.33, 0.32],
      [0.44, 0.3],
      [0.48, 0.03],
      [0.6, 0.02],
      [0.65, 0.28],
      [0.73, 0.32],
      [0.77, 0.52],
      [0.88, 0.56],
      [0.91, 0.75],
      [1, 0.83],
      [1, 1],
      [0, 1],
    ];
    poly(
      shade,
      points.map(([a, b]) => [x + w * a, y + h * b]),
    );
    poly(light, [
      [x + w * 0.13, y + h * 0.81],
      [x + w * 0.32, y + h * 0.8],
      [x + w * 0.36, y + h * 0.62],
      [x + w * 0.55, y + h * 0.62],
      [x + w * 0.58, y + h * 0.48],
      [x + w * 0.77, y + h * 0.55],
      [x + w * 0.81, y + h * 0.75],
      [x + w * 0.94, y + h * 0.77],
      [x + w * 0.94, y + h * 0.86],
      [x + w * 0.13, y + h * 0.86],
    ]);
    rect(shade, x + w * 0.14, y + h + 2, w * 0.48, 1);
  }
  cloud(-17, 20, 109, 12, '#edb69a', '#f4c9a5');
  cloud(72, 46, 64, 7, '#f3c69f', '#f9d6ae');
  cloud(171, 23, 69, 8, '#efb99a', '#f4c5a2');
  cloud(250, 59, 70, 6, '#f7d3a2', '#ffe1b4');
  cloud(389, 24, 108, 12, '#edb497', '#f5c7a1');
  cloud(500, 51, 65, 6, '#f1bf98', '#f8d0a0');
  rect('#f6cc9c', 340, 66, 52, 2);
  rect('#f6cc9c', 375, 61, 35, 1);
  // Each ridge has its own terraced skyline and a sunlit western face.
  function ridge(points, base, pal, detail) {
    const [body, sunFace, shade, stripe] = pal;
    const top = [];
    for (let j = 0; j < points.length - 1; j++) {
      const [ax, ay] = points[j],
        [bx, by] = points[j + 1];
      for (let x = Math.max(0, ax); x < Math.min(560, bx); x++) {
        const u = (x - ax) / (bx - ax);
        top[x] = Math.round(ay + (by - ay) * u);
      }
    }
    let seam = 0,
      width = 14,
      face = 0.5;
    for (let x = 0; x < 560; x++) {
      const y = top[x] ?? base;
      if (x >= seam + width) {
        seam = x;
        width = 4 + Math.floor(rand() * 21);
        face = rand();
      }
      rect(body, x, y, 1, base - y + 1);
      const f = (x - seam) / width;
      const depth = Math.min(base - y, Math.max(0, Math.floor((base - y) * (0.2 + 0.6 * face) - f * 6)));
      if (face > 0.58) rect(shade, x, y + 1, 1, depth);
      else if (face < 0.39) rect(sunFace, x, y, 1, depth);
      if (detail && x % 7 !== 0) rect(sunFace, x, y, 1, 1);
    }
    if (!detail) return;
    for (let n = 0; n < 500; n++) {
      const x = Math.floor(rand() * 560),
        y = Math.floor(rand() * base),
        len = 2 + Math.floor(rand() * 13);
      for (let i = x; i < Math.min(560, x + len); i++)
        if (y > (top[i] ?? base) + 3 && (y % 11 < 3 || rand() < 0.04)) rect(stripe, i, y, 1, 1);
    }
  }
  ridge(
    [
      [0, 85],
      [16, 85],
      [28, 71],
      [47, 70],
      [54, 61],
      [74, 61],
      [80, 74],
      [91, 74],
      [103, 96],
      [133, 99],
      [140, 85],
      [158, 83],
      [168, 74],
      [184, 74],
      [188, 69],
      [204, 69],
      [209, 79],
      [217, 80],
      [223, 91],
      [252, 96],
      [268, 89],
      [282, 88],
      [295, 74],
      [312, 72],
      [319, 63],
      [332, 63],
      [337, 78],
      [344, 78],
      [350, 90],
      [377, 94],
      [393, 79],
      [418, 77],
      [424, 66],
      [435, 66],
      [449, 84],
      [471, 97],
      [495, 91],
      [507, 74],
      [540, 66],
      [560, 76],
    ],
    137,
    ['#d09b80', '#dba98b', '#c58f7b', '#cc967c'],
    false,
  );
  ridge(
    [
      [0, 69],
      [11, 68],
      [14, 57],
      [31, 57],
      [35, 48],
      [65, 48],
      [70, 52],
      [76, 52],
      [79, 69],
      [85, 69],
      [89, 80],
      [100, 83],
      [108, 97],
      [126, 106],
      [148, 107],
      [160, 111],
      [185, 119],
      [198, 119],
      [207, 103],
      [214, 102],
      [217, 93],
      [230, 93],
      [234, 86],
      [248, 86],
      [251, 100],
      [255, 100],
      [260, 109],
      [278, 116],
      [296, 116],
      [305, 107],
      [319, 106],
      [325, 98],
      [345, 98],
      [354, 111],
      [373, 118],
      [393, 117],
      [407, 109],
      [420, 92],
      [427, 91],
      [431, 68],
      [436, 68],
      [438, 53],
      [459, 53],
      [462, 59],
      [473, 59],
      [476, 79],
      [484, 80],
      [488, 91],
      [503, 93],
      [514, 102],
      [533, 97],
      [544, 82],
      [560, 80],
    ],
    144,
    ['#bf826c', '#d19673', '#ac7569', '#c88a6d'],
    true,
  );
  ridge(
    [
      [0, 83],
      [10, 84],
      [16, 95],
      [27, 96],
      [34, 104],
      [46, 104],
      [54, 115],
      [76, 120],
      [99, 119],
      [109, 111],
      [113, 98],
      [119, 97],
      [121, 85],
      [135, 85],
      [139, 90],
      [144, 90],
      [147, 106],
      [153, 106],
      [157, 115],
      [179, 125],
      [202, 130],
      [222, 132],
      [245, 123],
      [263, 123],
      [279, 134],
      [313, 134],
      [323, 125],
      [337, 124],
      [355, 116],
      [368, 116],
      [376, 124],
      [402, 134],
      [429, 131],
      [448, 120],
      [462, 114],
      [482, 112],
      [493, 105],
      [502, 104],
      [507, 90],
      [513, 89],
      [515, 77],
      [539, 77],
      [542, 67],
      [559, 66],
      [560, 66],
    ],
    151,
    ['#ab705d', '#bf805e', '#95665b', '#b77b60'],
    true,
  );
  poly('#d49c70', [
    [0, 126],
    [62, 123],
    [125, 134],
    [196, 135],
    [252, 139],
    [332, 135],
    [392, 141],
    [465, 133],
    [560, 121],
    [560, 171],
    [0, 171],
  ]);
  poly('#deaa79', [
    [0, 133],
    [53, 130],
    [132, 137],
    [219, 141],
    [281, 142],
    [307, 139],
    [361, 141],
    [380, 144],
    [445, 142],
    [500, 132],
    [560, 127],
    [560, 174],
    [0, 174],
  ]);
  poly('#b77f62', [
    [0, 139],
    [56, 139],
    [109, 143],
    [165, 142],
    [205, 146],
    [292, 145],
    [320, 148],
    [372, 147],
    [422, 146],
    [456, 142],
    [509, 141],
    [560, 134],
    [560, 182],
    [0, 182],
  ]);
  poly('#dc9e6e', [
    [0, 143],
    [66, 142],
    [136, 146],
    [214, 147],
    [237, 150],
    [307, 148],
    [343, 151],
    [427, 149],
    [472, 145],
    [560, 143],
    [560, 183],
    [0, 183],
  ]);
  // The dry wash winds down from the center of the valley.
  poly('#efba82', [
    [278, 138],
    [296, 138],
    [252, 144],
    [289, 146],
    [339, 146],
    [361, 150],
    [337, 155],
    [283, 159],
    [252, 165],
    [215, 166],
    [224, 161],
    [308, 154],
    [334, 151],
    [312, 148],
    [269, 148],
    [240, 145],
    [241, 143],
  ]);
  function cactus(x, y, s, colors, flip = false) {
    const r = (col, a, b, w, h) => rect(col, x + (flip ? -a - w : a) * s, y + b * s, w * s, h * s);
    const [dark, lit, mid] = colors;
    r(dark, -2, -27, 4, 27);
    r(dark, -1, -29, 2, 3);
    r(mid, -2, -26, 1, 24);
    r(dark, -7, -12, 6, 3);
    r(dark, -8, -20, 3, 9);
    r(dark, -7, -21, 1, 2);
    r(lit, -7, -19, 1, 6);
    r(dark, 1, -17, 5, 3);
    r(dark, 5, -23, 3, 8);
    r(dark, 6, -24, 1, 2);
    r(mid, 6, -22, 1, 6);
    r(lit, -1, -26, 1, 24);
  }
  for (let n = 0; n < 210; n++) {
    const x = rand() * 560,
      y = 144 + rand() * 28;
    rect(rand() > 0.5 ? '#eab485' : '#bd8867', x, y, 1 + rand() * 8, 1);
  }
  const far = ['#977e61', '#afa07b', '#aa9169'];
  cactus(87, 145, 0.48, far, true);
  cactus(404, 146, 0.45, far);
  cactus(235, 144, 0.27, far);
  cactus(473, 139, 0.3, far);
  poly('#ad7658', [
    [0, 151],
    [36, 147],
    [71, 152],
    [122, 151],
    [160, 157],
    [200, 159],
    [249, 159],
    [310, 163],
    [354, 158],
    [421, 157],
    [473, 153],
    [518, 148],
    [560, 147],
    [560, 192],
    [0, 192],
  ]);
  poly('#cb9165', [
    [0, 157],
    [35, 151],
    [69, 153],
    [105, 154],
    [136, 156],
    [159, 160],
    [213, 161],
    [250, 161],
    [309, 165],
    [361, 160],
    [403, 161],
    [471, 156],
    [513, 151],
    [560, 150],
    [560, 192],
    [0, 192],
  ]);
  function stone(x, y, s) {
    poly('#775c48', [
      [x - s * 2, y],
      [x - s, y - s],
      [x + s, y - s],
      [x + s * 2, y],
      [x + s, y + 1],
      [x - s * 2, y + 1],
    ]);
    rect('#dda575', x - s, y - s, s * 1.5, 1);
  }
  for (let n = 0; n < 100; n++) {
    const x = rand() * 560,
      y = 159 + rand() * 24;
    rect('#b57e5a', x, y, 1 + rand() * 8, 1);
    if (n % 6 === 0) stone(x, y, 1 + rand() * 2);
  }
  const sage = ['#536854', '#9b9b68', '#778765'];
  cactus(46, 161, 0.88, sage);
  cactus(497, 157, 0.64, sage, true);
  // Broken fence rails, foreground sandstone and prickly desert plants.
  for (let i = 0; i < 6; i++) {
    const x = 373 + i * 15,
      y = 157 - i;
    poly('#866d51', [
      [x, y - 4],
      [x + 15, y - 6],
      [x + 15, y - 5],
      [x, y - 3],
    ]);
    rect('#77654d', x, y - 8, 2, 11);
    rect('#b6976b', x, y - 8, 1, 3);
  }
  poly('#956b50', [
    [0, 164],
    [26, 160],
    [46, 160],
    [58, 164],
    [77, 164],
    [103, 169],
    [135, 169],
    [153, 173],
    [205, 175],
    [243, 173],
    [278, 177],
    [321, 175],
    [351, 172],
    [396, 173],
    [428, 169],
    [456, 169],
    [486, 164],
    [528, 161],
    [560, 163],
    [560, 192],
    [0, 192],
  ]);
  poly('#ae8058', [
    [0, 167],
    [21, 163],
    [51, 163],
    [79, 168],
    [113, 171],
    [143, 171],
    [173, 176],
    [223, 177],
    [252, 176],
    [283, 180],
    [321, 177],
    [351, 174],
    [395, 175],
    [437, 172],
    [471, 170],
    [503, 166],
    [540, 164],
    [560, 166],
    [560, 192],
    [0, 192],
  ]);
  function agave(x, y, s) {
    for (const [dx, dy] of [
      [-8, -5],
      [-5, -7],
      [-3, -11],
      [0, -8],
      [3, -10],
      [6, -6],
      [9, -4],
    ])
      poly(dx % 2 ? '#455a49' : '#64745a', [
        [x, y],
        [x + dx * s, y + dy * s],
        [x + dx * s * 0.47 + 1, y - 1 * s],
        [x + 2 * s, y],
      ]);
  }
  for (let n = 0; n < 120; n++) {
    const x = rand() * 560,
      y = 173 + rand() * 19;
    rect(rand() > 0.5 ? '#c49363' : '#98724f', x, y, 2 + rand() * 6, 1);
  }
  const near = ['#354f47', '#819272', '#5c7860'];
  cactus(16, 177, 1.63, near);
  cactus(535, 173, 1.55, near, true);
  cactus(510, 171, 0.64, near);
  function rock(x, y, w, h) {
    poly('#795c48', [
      [x, y],
      [x + w * 0.14, y - h * 0.5],
      [x + w * 0.3, y - h],
      [x + w * 0.72, y - h],
      [x + w * 0.92, y - h * 0.55],
      [x + w, y],
      [x + w * 0.88, y + 2],
      [x + w * 0.1, y + 2],
    ]);
    poly('#c18d61', [
      [x, y - 1],
      [x + w * 0.18, y - h * 0.53],
      [x + w * 0.32, y - h + 0.5],
      [x + w * 0.68, y - h + 0.5],
      [x + w * 0.49, y - h * 0.36],
      [x + w * 0.25, y - 1],
    ]);
    poly('#a17555', [
      [x + w * 0.29, y],
      [x + w * 0.51, y - h * 0.35],
      [x + w * 0.73, y - h + 0.5],
      [x + w * 0.87, y - h * 0.5],
      [x + w * 0.68, y],
    ]);
  }
  rock(-6, 185, 48, 11);
  rock(33, 183, 23, 6);
  agave(64, 178, 0.73);
  agave(6, 182, 1.25);
  rock(469, 184, 26, 7);
  rock(491, 182, 40, 11);
  agave(544, 180, 1.05);
  agave(460, 175, 0.6);
  for (let i = 0; i < 24; i++) stone(rand() * 560, 180 + rand() * 12, rand() * 2.5);
  return c;
}
