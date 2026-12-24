"use strict";
/* Eight ink drawings moved by scrolling. Every picture is a pure function of the scroll position.
   The stage is always 900 units high; its width follows the window. */

const INK = "#000", PAPER = "#f3f4f0", RED = "#d4121f", DARK_RED = "#8f0a14", GOLD = "#f7b500";
const H = 900;
let g, W, focus, size; // context, stage width, x of the main figure, its scale

const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const rand = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const wobble = (x, seed = 0) => { // smooth noise, -1 to 1
  const i = Math.floor(x);
  return mix(rand(i + seed * 57), rand(i + 1 + seed * 57), ease(x - i)) * 2 - 1;
};

/* ---------- ink ---------- */

// smooth curve through the points (Catmull-Rom); a point may carry a width as third value
function curve(points, closed) {
  const out = [], n = points.length;
  const get = (i) => closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 7));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t
        + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

function trace(points) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
}

// filled shape with a slightly torn edge
function shape(points, colour, rough = 2, seed = 1) {
  trace(curve(points, true).map(([x, y], i) => [x + rough * wobble(i * 0.6, seed), y + rough * wobble(i * 0.6, seed + 9)]));
  g.fillStyle = colour;
  g.fill();
}

// line of changing width: points are [x, y, width]
function limb(points, colour, rough = 0.8) {
  const line = curve(points), left = [], right = [];
  line.forEach(([x, y, w], i) => {
    const a = line[Math.max(i - 1, 0)], b = line[Math.min(i + 1, line.length - 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (a[1] - b[1]) / length, ny = (b[0] - a[0]) / length;
    const r = Math.max(w, 0) / 2 + rough * wobble(i * 0.7, w);
    left.push([x + nx * r, y + ny * r]);
    right.unshift([x - nx * r, y - ny * r]);
  });
  trace([...left, ...right]);
  g.fillStyle = colour;
  g.fill();
}

// dry brush: many hairs, each with its own start and end
function brush(points, width, colour, seed = 1) {
  const line = curve(points), hairs = Math.ceil(width / 3);
  g.strokeStyle = colour;
  for (let k = 0; k < hairs; k++) {
    const side = (k / Math.max(hairs - 1, 1) - 0.5) * width;
    const from = Math.floor(line.length * 0.06 * rand(seed + k));
    const to = line.length * (1 - 0.45 * rand(seed * 3 + k) ** 2);
    g.lineWidth = 2 + 3 * rand(seed * 7 + k);
    g.beginPath();
    for (let i = from; i < to; i++) {
      const a = line[Math.max(i - 1, 0)], b = line[Math.min(i + 1, line.length - 1)];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      g.lineTo(line[i][0] + (a[1] - b[1]) / length * side, line[i][1] + (b[0] - a[0]) / length * side);
    }
    g.stroke();
  }
}

function disc(x, y, r, colour, rough = 3, seed = 1) {
  shape(Array.from({ length: 24 }, (_, i) => [x + r * Math.cos(i * Math.PI / 12), y + r * Math.sin(i * Math.PI / 12)]),
    colour, rough, seed);
}

function at(x, y, scale, draw, turn = 0, flip = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(scale * flip, scale);
  draw();
  g.restore();
}

const fill = (colour) => { g.fillStyle = colour; g.fillRect(-5, -5, W + 10, H + 10); };

/* ---------- people ---------- */

// the traveller, side view, about 300 high, feet at 0,0
function walker(phase, { cloak = INK, line = PAPER, scarf = RED } = {}) {
  const wind = (k) => 9 * Math.sin(phase * 0.8 + k);
  const bob = -5 * Math.abs(Math.sin(phase));
  for (const p of [phase + Math.PI, phase]) {
    const x = 50 * Math.cos(-p), y = -24 * Math.max(0, Math.sin(-p));
    limb([[-4, -120 + bob, 44], [x / 2 + 16, -62 + y / 2, 34], [x, -10 + y, 15]], cloak);
    limb([[x - 8, -5 + y, 11], [x + 10, -5 + y, 12], [x + 28, -3 + y, 7]], cloak);
  }
  at(0, bob, 1, () => {
    limb([[40, -128, 7], [-20, -146, 9], [-132, -186, 7]], cloak); // two swords
    limb([[38, -116, 6], [-20, -130, 8], [-104, -150, 6]], cloak);
    shape([[-10, -254], [24, -250], [44, -205], [50, -140], [56, -84], [26, -70], [-14, -78 + wind(1) / 3], [-56, -60 + wind(2) / 2],
      [-104, -82 + wind(3)], [-74, -140 + wind(4) / 3], [-42, -212]], cloak);
    for (const [a, b, c] of [[-22, -50, -84], [-10, -26, -46], [2, 0, -8], [14, 22, 22]]) {
      limb([[a, -226, 1], [b, -150, 3.5], [c, -92 + wind(a) / 3, 1]], line, 0.4);
    }
    if (scarf) {
      limb([[22, -240, 22], [-14, -240, 26], [-84, -256 + wind(0), 22], [-150, -236 + wind(2), 27], [-226, -262 + wind(4) * 1.6, 3]], scarf);
      limb([[10, -234, 12], [-60, -232 + wind(1), 15], [-128, -206 + wind(3), 2]], scarf);
    }
    shape([[-74, -250], [-34, -282], [2, -306], [40, -280], [80, -246], [40, -250], [0, -246], [-36, -252]], cloak, 1.2);
    for (const x of [-50, -28, -8, 12, 34, 56]) limb([[2 + x * 0.08, -298, 1], [x, -257, 2.6]], line, 0.2);
  });
}

// a swordsman in a deep stance, facing right, about 280 high
function fighter({ hands, blade, length, colour, line, band }) {
  shape([[-24, -134], [26, -134], [84, -98], [98, -16], [54, -12], [14, -72], [-54, -10], [-122, -14], [-66, -92]], colour);
  limb([[70, -6, 12], [112, -5, 8]], colour);
  limb([[-104, -6, 12], [-74, -5, 8]], colour);
  for (const [a, b] of [[[0, -120], [-84, -24]], [[-10, -122], [-104, -28]], [[14, -122], [74, -26]], [[22, -124], [88, -40]]]) {
    limb([[...a, 1], [(a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2 - 8, 3.5], [...b, 1]], line, 0.3);
  }
  shape([[-26, -128], [28, -126], [60, -186], [58, -226], [26, -238], [-8, -206]], colour);
  const tip = [hands[0] + length * Math.cos(blade), hands[1] + length * Math.sin(blade)];
  const sag = [(hands[0] + tip[0]) / 2 + 8 * Math.sin(blade), (hands[1] + tip[1]) / 2 - 8 * Math.cos(blade)];
  limb([[hands[0] - 30 * Math.cos(blade), hands[1] - 30 * Math.sin(blade), 8], [...hands, 9], [...sag, 8], [...tip, 1.5]], colour);
  limb([[34, -216, 34], [(34 + hands[0]) / 2 + 12, (-216 + hands[1]) / 2 + 18, 40], [...hands, 13]], colour);
  limb([[30, -228, 2], [44, -190, 4], [10, -138, 1]], line, 0.3);
  disc(52, -258, 23, colour, 1);
  limb([[38, -272, 18], [18, -290, 15], [4, -280, 3]], colour); // topknot
  if (band) {
    limb([[30, -262, 7], [74, -266, 7]], band, 0.4);
    limb([[32, -262, 8], [-10, -272, 11], [-62, -258, 2]], band);
  }
}

/* ---------- things ---------- */

function gate(x, scale, colour) {
  at(x, 800, scale, () => {
    limb([[-150, 0, 34], [-136, -420, 28]], colour);
    limb([[150, 0, 34], [136, -420, 28]], colour);
    limb([[-185, -330, 22], [185, -330, 22]], colour);
    limb([[-236, -452, 22], [-120, -430, 36], [120, -430, 36], [236, -452, 22]], colour);
    limb([[0, -420, 24], [0, -335, 24]], colour);
  });
}

function grass(y, height, count, shift, colour, seed) {
  const span = W + 200;
  for (let i = 0; i < count; i++) {
    const x = (((rand(i + seed) * span - shift) % span) + span) % span - 100;
    const h = height * (0.5 + 0.7 * rand(i * 3 + seed)), lean = -h * (0.25 + 0.35 * rand(i * 5 + seed));
    limb([[x, y, 7], [x + lean * 0.3, y - h * 0.6, 4], [x + lean, y - h, 0.5]], colour, 0.3);
  }
}

function leaf(x, y, r, turn, squash) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, d = i % 2 ? r * 0.42 : r * (i === 5 ? 0.6 : 1);
    points.push([x + d * Math.cos(a + turn), y + d * Math.sin(a + turn) * squash]);
  }
  trace(points);
  g.fillStyle = RED;
  g.fill();
}

function coin(x, y, r, squash, turn) {
  at(x, y, 1, () => {
    g.scale(1, Math.max(Math.abs(squash), 0.12));
    disc(0, 0, r, GOLD, 1);
    g.strokeStyle = g.fillStyle = INK;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, 0, r * 0.8, 0, 7);
    g.stroke();
    g.fillRect(-r * 0.24, -r * 0.24, r * 0.48, r * 0.48);
  }, turn);
}

function hand(open, sleeve) {
  shape([[-74, -470], [74, -470], [76, -170], [112, -40], [110, 80], [62, 124], [-60, 124], [-108, 84], [-102, -40], [-76, -170]], PAPER);
  const finger = (x, y, angle, length, width) => {
    const p = (d, side = 0) => [x + d * Math.sin(angle) + side * Math.cos(angle), y + d * Math.cos(angle) - side * Math.sin(angle)];
    const bone = (extra) => [[...p(-34), width + extra], [...p(length * 0.45), width * 0.93 + extra],
      [...p(length * 0.9), width * 0.74 + extra], [...p(length), width * 0.4 + extra]];
    limb(bone(9), INK);
    limb(bone(0), PAPER);
    for (const d of [0.4, 0.7]) limb([[...p(length * d, -width * 0.34), 1], [...p(length * d + 4), 4], [...p(length * d, width * 0.3), 1]], INK, 0.3);
  };
  const reach = mix(0.5, 1, open);
  finger(102, -20, mix(0.35, 0.95, open), 190 * mix(0.75, 1, open), 58);
  [[-82, 92, -0.30, 178, 44], [-30, 116, -0.09, 232, 50], [26, 118, 0.07, 240, 51], [78, 96, 0.25, 208, 48]]
    .forEach(([x, y, angle, length, width]) => finger(x, y, angle * mix(0.3, 1.15, open), length * reach, width));
  limb([[62, -78, 1], [8, -40, 5], [-14, 40, 4], [2, 108, 1]], INK, 0.5); // lines of the palm
  limb([[92, 20, 1], [30, 0, 5], [-70, 34, 1]], INK, 0.5);
  limb([[84, 62, 1], [10, 48, 4], [-88, 66, 1]], INK, 0.5);
  for (let i = 0; i < 9; i++) limb([[-66 - i * 2, -190 + i * 26, 1], [-44 - i, -176 + i * 26, 3.5], [-24, -172 + i * 26, 0.5]], INK, 0.3);
  shape([[-150, -sleeve], [150, -sleeve], [172, -330], [120, -290], [40, -304], [-60, -284], [-168, -318]], RED);
  for (const x of [-110, -60, 0, 60, 115]) limb([[x * 0.8, 60 - sleeve, 2], [x * 0.9, -470, 7], [x, -330, 1]], INK, 0.6);
}

// falls head first; drawn upright, the caller turns it
function falling(t) {
  const air = (k) => 12 * Math.sin(t * 13 + k);
  for (const side of [-1, 1]) {
    limb([[side * 24, 150, 40], [side * 46, 250, 32], [side * 60 + air(side) / 2, 330, 17]], PAPER);
    limb([[side * 60 + air(side) / 2, 326, 17], [side * 74 + air(side) / 2, 358, 9]], PAPER);
    limb([[side * 60, -130, 40], [side * 190, -172, 20], [side * 236, -190, 15]], PAPER); // arm and hand
    for (const a of [-0.5, -0.15, 0.2, 0.5]) {
      limb([[side * 232, -189, 7], [side * (236 + 34 * Math.cos(a)), -192 + 34 * Math.sin(a), 3]], PAPER, 0.2);
    }
    shape([[side * 34, -150], [side * 130, -176], [side * 206, -192], [side * 222, -140], [side * 252 + air(1), 50 + air(side)],
      [side * 196, 4 + air(2)], [side * 168, 60 + air(3)], [side * 118, -36], [side * 56, -50]], GOLD, 2, 3 + side);
    limb([[side * 90, -140, 2], [side * 156, -96, 6], [side * 206, 6 + air(2) / 2, 1]], INK, 0.5);
    limb([[side * 130, -160, 2], [side * 196, -110, 6], [side * 228, 16 + air(1) / 2, 1]], INK, 0.5);
  }
  shape([[-30, -152], [30, -152], [64, -104], [66, -24], [112, 84], [196 + air(1), 226 + air(2)], [124, 206], [84 + air(3), 268], [22, 222],
    [-34 + air(4), 284], [-88, 214], [-176 + air(5), 250 + air(1)], [-112, 84], [-64, -24], [-62, -104]], GOLD, 2, 5);
  for (const [a, b, c] of [[-34, -70, -132], [-14, -30, -60], [4, 6, 0], [20, 40, 62], [38, 84, 142]]) {
    limb([[a, 6, 2], [b, 110, 8], [c + air(a) / 2, 216, 1]], INK, 0.6);
  }
  limb([[-26, -150, 2], [2, -96, 7], [8, -44, 5]], INK, 0.5); // collar
  limb([[28, -150, 2], [10, -112, 6], [-2, -92, 2]], INK, 0.5);
  limb([[-66, -26, 34], [0, -20, 38], [66, -26, 34]], INK);
  limb([[50, -14, 18], [100 + air(2), 60, 20], [128 + air(4), 150, 3]], INK);
  for (const side of [-1, 1]) { // hair streams along the body
    for (let i = 0; i < 5; i++) {
      limb([[side * 22, -214 + i * 5, 13], [side * (50 + i * 5), -170 + i * 8, 12], [side * (54 + i * 16) + air(i), -90 + i * 15 + air(i + 2), 1]], INK);
    }
  }
  limb([[0, -170, 26], [0, -142, 28]], PAPER);
  shape([[-31, -206], [-24, -234], [24, -234], [31, -206], [24, -176], [0, -158], [-24, -176]], PAPER, 0.8);
  shape([[-36, -196], [-42, -234], [0, -262], [42, -234], [36, -196], [24, -222], [0, -230], [-24, -222]], INK, 1);
  for (const side of [-1, 1]) {
    limb([[side * 22, -199, 1], [side * 14, -195, 3.5], [side * 6, -199, 1]], INK, 0.2); // closed eyes
    limb([[side * 24, -212, 1], [side * 14, -216, 4], [side * 6, -211, 2]], INK, 0.2);
  }
  limb([[1, -198, 1], [4, -184, 2.5], [-2, -182, 1]], INK, 0.2);
  limb([[-8, -171, 1], [0, -172, 3], [8, -171, 1]], INK, 0.2);
}

function writer(t) {
  shape([[-118, 0], [124, 0], [138, -32], [92, -70], [58, -86], [54, -150], [26, -188], [-26, -184], [-66, -120], [-104, -50]], INK);
  for (const [a, b, c] of [[-20, -52, -84], [0, -14, -30], [18, 22, 40]]) limb([[a, -164, 1], [b, -90, 4], [c, -16, 1]], GOLD, 0.4);
  limb([[18, -196, 26], [26, -214, 28]], PAPER);
  shape([[2, -222], [10, -250], [36, -254], [50, -236], [58, -222], [50, -214], [48, -200], [26, -192], [8, -202]], PAPER, 1);
  for (let i = 0; i < 5; i++) limb([[34 + i * 4, -200, 8], [42 + i * 5, -176, 8], [40 + i * 7, -146 - i * 3, 1]], PAPER); // beard
  limb([[8, -240, 24], [-12, -232, 20], [-22, -206, 14], [-24, -176, 2]], PAPER);
  limb([[30, -262, 10], [4, -258, 22], [-18, -268, 15], [-26, -286, 3]], PAPER);
  limb([[36, -226, 1], [43, -224, 3], [49, -226, 1]], INK, 0.2);
  limb([[34, -235, 2], [44, -237, 5], [52, -233, 1]], INK, 0.2);
  const x = 176 + 9 * Math.sin(t * 60), y = -104 + 6 * Math.sin(t * 43); // the hand writes
  limb([[140, -62, 12], [300, -62, 12]], INK); // desk
  limb([[160, -60, 10], [154, 0, 10]], INK);
  limb([[284, -60, 10], [290, 0, 10]], INK);
  limb([[34, -150, 42], [100, -108, 46], [x - 16, y - 4, 20]], INK);
  limb([[60, -130, 2], [104, -92, 4], [146, -88, 1]], GOLD, 0.4);
  limb([[x - 18, y - 4, 15], [x, y, 13]], PAPER);
  limb([[x + 14, y - 58, 4], [x + 2, y, 5], [x - 3, -72, 2]], INK, 0.3);
}

/* ---------- scenes: t runs from 0 to 1, and from -0.28 while the scene appears ---------- */

const ridge = (x, seed, top, rise) => top - rise * Math.sin(x * 0.0021 + seed) - rise * 0.4 * Math.sin(x * 0.0063 + seed * 3) - 9 * wobble(x / 34, seed);
const hill = (seed, top, rise, colour) => {
  const points = [[W + 60, H + 60], [-60, H + 60]];
  for (let x = -60; x <= W + 60; x += 12) points.push([x, ridge(x, seed, top, rise)]);
  trace(points);
  g.fillStyle = colour;
  g.fill();
};

const scenes = [
  function start(t) {
    fill(RED);
    disc(focus, 440 - 130 * t, 270 * size, PAPER, 4);
    hill(2.2 + t * 0.12, 660 + 30 * t, 60, DARK_RED);
    hill(0.4, 770, 45, INK);
    const x = focus - 130 * size + 260 * size * t;
    at(x, ridge(x, 0.4, 770, 45) + 6, 0.62 * size, () => walker(t * 26, { scarf: RED }));
    grass(H + 12, 100, 60, t * 120, INK, 4);
  },
  function ages(t) {
    fill(PAPER);
    const far = W + 500;
    for (let i = 0; i < 3; i++) gate((((i * far / 3 + 560 - t * 500) % far) + far) % far - 250, 0.62, "#e9b9b6");
    gate(focus + 620 - t * 1150, 1.45, RED);
    shape([[-60, 800], [W * 0.3, 792], [W * 0.7, 806], [W + 60, 796], [W + 60, H + 60], [-60, H + 60]], INK, 4);
    grass(806, 70, 80, t * 1150, INK, 8);
    at(focus, 806, 1.5 * size, () => walker(t * 22));
    grass(H + 30, 170, 46, t * 1900, INK, 21);
  },
  function parting(t) {
    fill(GOLD);
    const deck = (x) => 742 - 74 * Math.cos(clamp((x - focus) / (430 * size), -1.6, 1.6) * Math.PI / 2 * 0.62);
    for (let i = 0; i < 9; i++) {
      const x = rand(i + 3) * W + 60 * t * (rand(i) + 0.4), y = 806 + i * 11;
      limb([[x - 130, y, 1], [x - 40, y - 4, 5], [x + 60, y + 2, 5], [x + 150, y, 1]], INK);
    }
    const from = focus - 520 * size, to = Math.max(W + 60, focus + 520 * size), path = [];
    for (let x = from; x <= to; x += 40) path.push([x, deck(x), 26]);
    limb(path, INK);
    for (let k = -2; k <= 3; k++) {
      const x = focus + k * 160 * size;
      limb([[x, deck(x), 16], [x, 880, 18]], INK);
      limb([[x, deck(x) - 74 * size, 11], [x, deck(x), 11]], INK);
    }
    limb(path.map(([x, y]) => [x, y - 62 * size, 9]), INK);
    const stay = focus - 330 * size, go = focus + mix(-170, 330, clamp(t + 0.28) / 1.1) * size;
    at(stay, deck(stay) - 8, 0.8 * size, () => walker(Math.PI / 2 + 0.1 * Math.sin(t * 9), { scarf: null, line: GOLD }));
    at(go, deck(go) - 8, 0.8 * size, () => walker(t * 18, { line: GOLD }));
    for (let i = 0; i < 46; i++) {
      const speed = 0.5 + rand(i * 7);
      const x = (((rand(i) * (W + 200) + t * 900 * speed) % (W + 200)) + W + 200) % (W + 200) - 100;
      const y = (((rand(i * 3) * 1000 + t * 420 * speed + 40 * Math.sin(t * 8 + i)) % 1000) + 1000) % 1000 - 50;
      leaf(x, y, 9 + 17 * rand(i * 11), i + t * 9 * speed, 0.35 + 0.65 * Math.abs(Math.sin(i + t * 11)));
    }
  },
  function greed(t) {
    fill(INK);
    const open = ease((t + 0.05) / 0.45), top = W > H ? 330 : 560; // lower on tall screens, under the text
    const coins = (front) => {
      for (let i = 0; i < 26; i++) {
        if ((i % 3 > 0) !== front) continue;
        const fall = Math.max(0, t * 1.35 - 0.05 - 0.55 * rand(i * 5));
        const x = (rand(i) - 0.5) * 170, y = -10 + 110 * rand(i * 3);
        coin(focus + size * (x * (1 + fall * 1.6)), top + size * (y + fall * 260 + fall * fall * 1500), size * (25 + 9 * rand(i * 9)),
          fall ? Math.cos(fall * 14 + i) : 0.75 + 0.25 * rand(i), i + fall * 5);
      }
    };
    coins(false);
    at(focus, top - 24 * open, size, () => hand(open, W > H ? 700 : 540), 0.05 * Math.sin(t * 5));
    coins(true);
  },
  function death(t) {
    fill(RED);
    for (let i = 0; i < 15; i++) {
      const x = (rand(i * 3 + 1) * 1.1 - 0.05) * W, length = 260 + 420 * rand(i);
      const y = H + 200 - (((t + 0.3) * (1500 + 1500 * rand(i * 5)) + rand(i * 7) * 1900) % 1900);
      brush([[x, y + length], [x + 4, y + length / 2], [x, y]], 10 + 46 * rand(i * 11) ** 2, i % 3 ? DARK_RED : INK, i + 1);
    }
    at(focus + 40 * Math.sin(t * 5), mix(330, 520, clamp((t + 0.28) / 1.28)), mix(1.16, 1.0, t) * size, () => falling(t), Math.PI - 0.55 + 0.5 * t);
  },
  function honor(t) {
    const hit = t > 0.62; // a single frame in reverse, like in a comic
    const [back, front] = hit ? [INK, PAPER] : [PAPER, INK];
    fill(back);
    disc(focus, 400, 190 * size, RED, 4);
    for (let i = 0; i < 7; i++) {
      const y = 690 + i * i * 4, x = rand(i + 40) * W - t * 60 * (i + 1);
      for (const k of [-1, 0, 1]) limb([[x + k * W * 0.6 - 240, y, 1], [x + k * W * 0.6, y - 6, 7], [x + k * W * 0.6 + 260, y + 2, 1]], front);
    }
    shape([[-60, 822], [W * 0.4, 808], [W + 60, 824], [W + 60, H + 60], [-60, H + 60]], front, 4);
    const gap = mix(250, 118, ease((t + 0.1) / 0.55) ** 2) * size, dash = ease((t - 0.45) / 0.17);
    at(focus - gap, 818, 1.12 * size, () => fighter({
      hands: [mix(62, 112, dash), mix(-292, -214, dash)], blade: mix(-2.4, -0.35, dash), length: 230, colour: front, line: back, band: RED,
    }));
    at(focus + gap, 818, 1.12 * size, () => fighter({
      hands: [mix(96, 116, dash), mix(-168, -190, dash)], blade: mix(-0.95, -0.2, dash), length: 250, colour: front, line: back,
    }), 0, -1);
  },
  function age(t) {
    fill(INK);
    for (let i = 0; i < 34; i++) { // rock walls, lit by the candle
      const a = i / 34 * Math.PI * 2, r = (390 + 210 * rand(i)) * size, x = focus + r * 1.15 * Math.cos(a), y = 500 + r * Math.sin(a);
      const l = 34 + 60 * rand(i * 3);
      limb([[x - l * Math.sin(a), y + l * Math.cos(a), 1], [x + 8, y + 5, 6], [x + l * Math.sin(a), y - l * Math.cos(a), 1]], DARK_RED);
    }
    disc(focus + 50 * size, 560, (292 + 7 * Math.sin(t * 50)) * size, GOLD, 5);
    shape([[-60, 806], [W * 0.5, 796], [W + 60, 810], [W + 60, H + 60], [-60, H + 60]], INK, 4);
    at(focus - 70 * size, 806, 1.15 * size, () => {
      writer(t);
      const roll = ease((t + 0.1) / 0.6) * 190; // the page grows as he writes
      shape([[204, -70], [268, -70], [270, -30], [272, 24], [290, 34 + roll * 0.3], [226, 36 + roll * 0.3], [206, 24], [204, -30]], PAPER, 0.8);
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 7; k++) {
          if (k * 13 < roll * 0.6 - i * 8) limb([[218 + i * 13, -60 + k * 13, 2], [222 + i * 13, -54 + k * 13, 4.5], [217 + i * 13, -51 + k * 13, 1]], INK, 0.4);
        }
      }
      limb([[322, 0, 12], [322, -104, 12]], INK); // candle
      limb([[322, -108, 22], [322, -148, 20]], PAPER);
      const f = 5 * Math.sin(t * 70);
      shape([[322, -150], [334, -166], [326 + f, -202], [312, -168]], RED, 0.8);
    });
  },
  function end(t) {
    fill(GOLD);
    disc(focus + 60 * size, 480 + 60 * t, 310 * size, RED, 4);
    hill(1.2, 640, 40, DARK_RED);
    hill(3.6, 760, 60, INK);
    const go = clamp((t + 0.28) / 0.95), x = focus + mix(-330, 90, go) * size;
    for (let i = 0; i < 16; i++) {
      const back = x - (30 + i * 34) * size;
      if (back > focus - 420 * size) limb([[back, ridge(back, 3.6, 760, 60) + 14, 7], [back + 14 * size, ridge(back + 14, 3.6, 760, 60) + 14, 5]], GOLD, 0.4);
    }
    at(x, ridge(x, 3.6, 760, 60) + 5, mix(1.0, 0.5, go) * size, () => walker(t * 24, { line: GOLD, scarf: PAPER }));
    grass(H + 14, 90, 60, t * 60, INK, 31);
  },
];

/* ---------- from one scene to the next: q runs from 0 to 1 ---------- */

// wide brush strokes pull the next picture in
function sweep(q, now, next) {
  now();
  const points = [[-80, H + 20], [-80, -20]], band = H / 5;
  for (let y = -20; y <= H + 20; y += 5) {
    const k = clamp(Math.floor(y / band), 0, 4), middle = clamp(1 - Math.abs((y / band - k) * 2 - 1));
    const front = ease(q * 1.75 - 0.75 * rand(k + 2)) * (W + 620) - 400;
    points.push([front + 110 * middle ** 0.5 + 210 * rand(y) * rand(y * 3), y]);
  }
  clipped(points, next);
}

// a drop of ink hits the page
function blot(q, now, next) {
  now();
  const reach = Math.hypot(W, H) * q ** 1.7 * 0.95, points = [];
  for (let i = 0; i < 240; i++) {
    const a = i / 240 * Math.PI * 2, spike = Math.max(0, wobble(i / 3, 5)) ** 3;
    const r = reach * (1 + 0.1 * Math.sin(a * 5 + 1) + 0.07 * Math.sin(a * 11) + 0.75 * spike * (1 - q));
    points.push([focus + r * Math.cos(a), 560 + r * Math.sin(a)]);
  }
  clipped(points, next);
}

// the sword cuts the page itself
function cut(q, now, next) {
  next();
  const angle = -0.42, far = W + H, open = 16 * ease(q * 8) + (W * 0.5 + H * 0.75) * ease((q - 0.2) / 0.8) ** 1.6;
  const along = [Math.cos(angle), Math.sin(angle)], across = [-along[1], along[0]];
  for (const side of [-1, 1]) {
    const shift = [across[0] * side * open + along[0] * side * open * 0.35, across[1] * side * open + along[1] * side * open * 0.35];
    const edge = (d, depth) => [focus + along[0] * d + across[0] * side * depth, 560 + along[1] * d + across[1] * side * depth];
    g.save();
    g.translate(...shift);
    clipped([edge(-far, 0), edge(far, 0), edge(far, far * 2), edge(-far, far * 2)], now);
    g.restore();
  }
}

function clipped(points, draw) {
  g.save();
  trace(points);
  g.clip();
  draw();
  g.restore();
}

const changes = [sweep, sweep, sweep, sweep, blot, cut, sweep];

// paint the story at position p: 2.5 is the middle of the third scene
function paint(context, width, height, p) {
  g = context;
  W = width / height * H;
  focus = W > H ? W * 0.66 : W * 0.5;
  size = Math.min(1, W / (W > H ? 1250 : 640));
  g.setTransform(height / H, 0, 0, height / H, 0, 0);
  g.lineCap = "round";
  const i = clamp(Math.floor(p), 0, scenes.length - 1), t = p - i, q = (t - 0.72) / 0.28;
  if (q <= 0 || i === scenes.length - 1) scenes[i](t);
  else changes[i](q, () => scenes[i](t), () => scenes[i + 1](t - 1));
}

/* ---------- page ---------- */

function run() {
  const stage = document.getElementById("stage"), context = stage.getContext("2d", { alpha: false });
  const sections = [...document.querySelectorAll(".scene")], words = sections.map((s) => s.querySelector(".words"));
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let shown = -1, busy = false;

  const target = () => {
    const p = clamp(scrollY / sections[0].offsetHeight, 0, scenes.length - 0.001);
    return still.matches ? Math.floor(p) + 0.45 : p; // one still picture per scene
  };

  function frame() {
    const goal = target(), last = shown;
    shown = still.matches || shown < 0 || Math.abs(goal - shown) < 0.0005 ? goal : mix(shown, goal, 0.16);
    paint(context, stage.width, stage.height, shown);
    words.forEach((word, i) => {
      const t = shown - i;
      word.style.opacity = Math.min(i ? ease((t - 0.02) / 0.1) : 1, 1 - ease((t - 0.54) / 0.08));
    });
    busy = shown !== goal || last !== shown;
    if (busy) requestAnimationFrame(frame);
  }
  const wake = () => { if (!busy) { busy = true; requestAnimationFrame(frame); } };

  function resize() {
    const sharp = Math.min(devicePixelRatio || 1, 2);
    stage.width = Math.round(stage.clientWidth * sharp);
    stage.height = Math.round(stage.clientHeight * sharp);
    wake();
  }
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", resize);
  still.addEventListener("change", wake);
  resize();
}

// self-check: open index.html?check
function check() {
  const fail = [], test = (ok, what) => { if (!ok) fail.push(what); };
  test(document.querySelectorAll(".scene").length === scenes.length && changes.length === scenes.length - 1, "scenes and texts differ");
  test(document.querySelectorAll("ol li").length === 21 && document.querySelectorAll(".scroll p").length === 21, "not 21 lines");
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  const lineTo = context.lineTo.bind(context);
  let bad = 0;
  context.lineTo = (x, y) => { if (!Number.isFinite(x + y)) bad++; lineTo(x, y); };
  for (const [w, h] of [[683, 384], [195, 422], [400, 400]]) {
    canvas.width = w;
    canvas.height = h;
    for (let p = 0; p < scenes.length; p += 0.05) paint(context, w, h, p);
    const pictures = scenes.map((_, i) => { paint(context, w, h, i + 0.4); return canvas.toDataURL(); });
    test(new Set(pictures).size === scenes.length, "two scenes look the same");
    paint(context, w, h, 2.4);
    test(canvas.toDataURL() === pictures[2], "the same position gives another picture");
  }
  test(!bad, bad + " broken points");
  document.body.textContent = document.title = fail.length ? "FAILED: " + fail.join("; ") : "ok";
}

if (typeof document !== "undefined") location.search === "?check" ? check() : run();
