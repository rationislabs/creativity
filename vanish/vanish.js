"use strict";
/* Vanish: the page remembers the empty room, then paints that room over anything that differs
   from it, which is you. A few frames of history give the clones that follow you around.
   Plain canvas, no libraries, and the camera never leaves the browser. */

const BLOCK = 8; // the mask is worked out on blocks of this many pixels
const EVERY = 4; // keep one frame in this many for the clones
const CLONES = [[2, 0.6], [4, 0.45], [6, 0.32], [8, 0.2]]; // how far back (in kept frames) and how strong
const SHADOW = "rgb(22 16 44)";

const $ = (id) => document.getElementById(id);
const out = $("out"), status = $("status"), camera = $("camera");
const work = document.createElement("canvas"), pen = work.getContext("2d", { willReadFrequently: true });
const show = out.getContext("2d");
let w = 0, h = 0, cols = 0, rows = 0, room = null, roomPicture = null, learning = null, history = [], tick = 0;

function size(width, height) {
  const scale = Math.min(1, 640 / width);
  w = work.width = out.width = layer.width = Math.round(width * scale);
  h = work.height = out.height = layer.height = Math.round(height * scale);
  cols = Math.ceil(w / BLOCK);
  rows = Math.ceil(h / BLOCK);
}

function grab() { // the camera image, mirrored so it moves like a mirror
  pen.setTransform(-1, 0, 0, 1, w, 0);
  pen.drawImage(camera, 0, 0, w, h);
  return pen.getImageData(0, 0, w, h);
}

// how much each block differs from the empty room, as 0..1, smoothed so the edges are soft
function mask(frame, sensitivity) {
  const sum = new Float32Array(cols * rows), count = new Float32Array(cols * rows), p = frame.data, r = room;
  for (let y = 0; y < h; y += 2) { // every second pixel each way is plenty for an 8x8 block
    const row = ((y / BLOCK) | 0) * cols;
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4, b = row + ((x / BLOCK) | 0);
      sum[b] += Math.abs(p[i] - r[i]) + Math.abs(p[i + 1] - r[i + 1]) + Math.abs(p[i + 2] - r[i + 2]);
      count[b] += 3;
    }
  }
  let m = sum.map((s, b) => Math.min(1, Math.max(0, (s / count[b] - sensitivity) / sensitivity)));
  for (let pass = 0; pass < 2; pass++) { // blur 3x3, then grow a little so no edge of you shows
    const next = new Float32Array(m.length);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let total = 0, most = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const v = m[Math.min(rows - 1, Math.max(0, y + dy)) * cols + Math.min(cols - 1, Math.max(0, x + dx))];
            total += v;
            most = Math.max(most, v);
          }
        }
        next[y * cols + x] = Math.min(1, 0.5 * total / 9 + 0.6 * most);
      }
    }
    m = next;
  }
  return m;
}

const layer = document.createElement("canvas"), mix = layer.getContext("2d");
const canvas = (width, height) => Object.assign(document.createElement("canvas"), { width, height });

// the block mask as a small picture: white, as opaque as the block is "you"
function picture(m) {
  const small = canvas(cols, rows), image = new ImageData(cols, rows);
  m.forEach((v, b) => image.data.set([255, 255, 255, v * 255], b * 4));
  small.getContext("2d").putImageData(image, 0, 0);
  return small;
}

// paint `fill` (a colour or a picture) through a mask, minus another mask, onto the output
function through(mask, minus, fill, strength) {
  mix.globalCompositeOperation = "copy";
  mix.drawImage(mask, 0, 0, w, h); // the browser scales the blocks up smoothly
  if (minus) {
    mix.globalCompositeOperation = "destination-out";
    mix.drawImage(minus, 0, 0, w, h);
  }
  mix.globalCompositeOperation = "source-in";
  if (typeof fill === "string") {
    mix.fillStyle = fill;
    mix.fillRect(0, 0, w, h);
  } else mix.drawImage(fill, 0, 0);
  show.globalAlpha = strength;
  show.drawImage(layer, 0, 0);
  show.globalAlpha = 1;
}

function frame(sensitivity, clones) {
  const live = grab();
  if (learning) { // average a few frames of the empty room, so camera noise does not count as you
    learning.frames++;
    for (let i = 0; i < live.data.length; i++) learning.sum[i] += live.data[i];
    if (learning.frames >= learning.need) {
      room = learning.sum.map((s) => s / learning.frames);
      roomPicture = canvas(w, h);
      roomPicture.getContext("2d").putImageData(new ImageData(Uint8ClampedArray.from(room), w, h), 0, 0);
      learning = null;
      history = [];
      status.textContent = "";
    }
  }
  show.drawImage(work, 0, 0);
  if (!room) return;

  const now = picture(mask(live, sensitivity));
  if (clones !== "none") {
    for (const [back, strength] of [...CLONES].reverse()) { // oldest first, so newer clones lie on top
      const then = history[history.length - 1 - back];
      if (then) through(then.mask, now, clones === "copies" ? then.frame : SHADOW, strength);
    }
  }
  through(now, null, roomPicture, 1); // the room, painted over you
  if (tick++ % EVERY === 0) {
    const frame = canvas(w, h);
    frame.getContext("2d").drawImage(work, 0, 0);
    history.push({ mask: now, frame });
    if (history.length > 9) history.shift();
  }
}

function learnRoom(wait = 3) {
  room = null;
  let left = wait;
  const count = () => {
    if (left > 0) {
      status.textContent = `Step out of the picture. Learning the empty room in ${left}…`;
      left--;
      setTimeout(count, 1000);
    } else {
      status.textContent = "Learning the empty room. Stay out…";
      learning = { sum: new Float32Array(w * h * 4), frames: 0, need: 20 };
    }
  };
  count();
}

function run(stream, wait) {
  camera.srcObject = stream;
  return camera.play().then(() => {
    size(camera.videoWidth, camera.videoHeight);
    $("room").disabled = false;
    $("start").disabled = true;
    learnRoom(wait);
    const loop = () => {
      frame(Number($("sensitivity").value), $("clones").value);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

$("start").addEventListener("click", () => {
  status.textContent = "Asking for your camera…";
  navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
    .then((stream) => run(stream, 3))
    .catch((problem) => { status.textContent = `The camera did not start (${problem.name}). Allow camera access for this page and try again.`; });
});
$("room").addEventListener("click", () => learnRoom());

/* ---------- self-check: index.html?check, with a made-up camera instead of yours ---------- */

if (new URLSearchParams(location.search).has("check")) {
  const fake = document.createElement("canvas");
  fake.width = 640;
  fake.height = 480;
  const g = fake.getContext("2d", { willReadFrequently: true }), begin = performance.now();
  const person = { x: 60, y: 240 };
  let visitor = false;
  (function paint() {
    const t = (performance.now() - begin) / 1000;
    g.fillStyle = "#5a6a7a";
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#b08850";
    g.fillRect(380, 260, 200, 220); // a cupboard
    for (let i = 0; i < 400; i++) g.fillRect(Math.random() * 640, Math.random() * 480, 1, 1); // camera noise
    if (visitor) { // someone walks in, stops, and stands still: a body and a head
      person.x = t < 5.5 ? Math.min(200, 60 + (t - 2.5) * 140) : 200 + 150 * Math.sin((t - 5.5) * 2.5); // then walks to and fro
      g.fillStyle = "#d24a3a";
      g.fillRect(person.x - 50, person.y - 40, 100, 200);
      g.beginPath();
      g.arc(person.x, person.y - 80, 38, 0, Math.PI * 2);
      g.fill();
    }
    requestAnimationFrame(paint);
  })();
  const report = (text) => { document.title = text; console.log(text); };
  run(fake.captureStream(30), 0).then(() => {
    setTimeout(() => { visitor = true; }, 2500);
    setTimeout(() => {
      const shown = show.getImageData(0, 0, w, h).data;
      const pixel = (x, y) => { const i = ((y * w) + (w - 1 - x)) * 4; return [shown[i], shown[i + 1], shown[i + 2]]; }; // mirrored
      const problems = [];
      const body = pixel(person.x, person.y + 40), head = pixel(person.x, person.y - 80);
      for (const [name, c] of [["body", body], ["head", head]]) {
        if (Math.abs(c[0] - 0x5a) + Math.abs(c[1] - 0x6a) + Math.abs(c[2] - 0x7a) > 40) problems.push(`${name} still shows: ${c}`);
      }
      const cupboard = pixel(480, 400);
      if (Math.abs(cupboard[0] - 0xb0) + Math.abs(cupboard[1] - 0x88) + Math.abs(cupboard[2] - 0x50) > 30) problems.push(`room changed: ${cupboard}`);
      report(problems.length ? `fail: ${problems.join("; ")}` : "ok");
    }, 4500);
  });
}
