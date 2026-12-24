"use strict";
/* The new tab page: clock, greeting, a line from Musashi, a search box, and the animals. */

const LINES = [
  "I do not turn from the way of the ages.", "I do not scheme for my own pleasure.", "I show no partiality in anything.",
  "I think lightly of myself and deeply of the world.", "All my life I keep clear of greed.", "I do not regret what I have done.",
  "In good or ill I envy no one.", "On no road do I grieve at parting.", "I hold no grudge and make no complaint, for myself or for others.",
  "I give no thought to the path of longing.", "I have no favorites among things.", "I ask nothing of the house I live in.",
  "I seek no fine food for this one body.", "I keep no old treasures to pass down.", "I follow no taboos for my own sake.",
  "Beyond the tools of war I collect none.", "On the Way I do not shrink from death.", "In old age I want no treasure and no land.",
  "I honor the gods and buddhas and do not lean on them.", "I may give up my life but never my honor.", "I never leave the way of strategy.",
];
const FONT = '14px "DejaVu Sans Mono", Menlo, Consolas, monospace';
const LINE_HEIGHT = 15;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- words ---------- */

function words() {
  const now = new Date(), hour = now.getHours();
  $("clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("greeting").textContent = hour < 5 ? "Good night." : hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";
  const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  $("line").textContent = LINES[day % LINES.length];
}
words();
setInterval(words, 10000);

$("search").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("query").value.trim();
  if (!text) return;
  if (globalThis.chrome?.search?.query) chrome.search.query({ text, disposition: "CURRENT_TAB" }); // your own search engine
  else location.href = `https://duckduckgo.com/?q=${encodeURIComponent(text)}`; // opened as a plain file
});

/* ---------- animals ---------- */

const canvas = $("zoo"), g = canvas.getContext("2d");
let w = 0, h = 0, cell = 8, kind, creatures, rng = seeded(Date.now() & 0xffff);
const mouse = { x: 0, y: 0, at: -1e9 };

let sharp = 1;
function size() {
  sharp = devicePixelRatio || 1;
  w = innerWidth;
  h = innerHeight;
  canvas.width = Math.round(w * sharp);
  canvas.height = Math.round(h * sharp);
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
  g.font = FONT;
  g.textBaseline = "top";
  cell = g.measureText("█").width;
  if (kind) creatures = ANIMALS[kind].make(rng, w, h);
}

function put(lines, x, y, colour, alpha) { // centred on x, y, at the animal's own size
  const size = ANIMALS[kind].size || 1;
  g.globalAlpha = alpha;
  g.fillStyle = colour;
  g.setTransform(sharp * size, 0, 0, sharp * size, sharp * x, sharp * y);
  lines.forEach((line, i) => g.fillText(line, -(line.length * cell) / 2, (i - lines.length / 2) * LINE_HEIGHT));
}

function choose(name) {
  kind = ANIMALS[name] ? name : "butterflies";
  try { localStorage.setItem("animal", kind); } catch { /* storage may be off */ }
  creatures = ANIMALS[kind].make(rng, w, h);
  for (const b of $("animals").children) b.setAttribute("aria-pressed", String(b.dataset.animal === kind));
}

for (const name of Object.keys(ANIMALS)) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = name;
  b.dataset.animal = name;
  b.addEventListener("click", () => choose(name));
  $("animals").append(b);
}

addEventListener("resize", size);
addEventListener("pointermove", (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY, at: performance.now() }));
size();
let saved = null;
try { saved = localStorage.getItem("animal"); } catch { /* storage may be off */ }
choose(params.get("animal") || saved || "butterflies");

function draw(t) {
  g.globalAlpha = 1;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  ANIMALS[kind].draw(creatures, t, put, w, h);
}

if (params.has("check")) { // index.html?check: run every animal for a while, off screen, and look for strays
  const problems = [];
  for (const [name, animal] of Object.entries(ANIMALS)) {
    const r = seeded(7), all = animal.make(r, 1200, 800);
    let drawn = 0;
    for (let i = 0; i < 1800; i++) {
      const t = i / 30, pointer = { x: 600 + 400 * Math.cos(t), y: 400 + 300 * Math.sin(t * 1.3), fresh: i % 300 < 150 };
      animal.step(all, 1 / 30, t, 1200, 800, pointer, r);
      animal.draw(all, t, (lines, x, y) => {
        drawn++;
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < -1000 || x > 1700 || y < -400 || y > 1200) problems.push(`${name} strayed to ${x},${y}`);
        if (lines.some((l) => l.length !== lines[0].length)) problems.push(`${name} has uneven art`);
      }, 1200, 800);
    }
    if (!drawn) problems.push(`${name} drew nothing`);
  }
  document.title = problems.length ? `fail: ${[...new Set(problems)].slice(0, 3).join("; ")}` : "ok";
}

if (params.has("t")) { // a still for tests: ?t=12&animal=koi
  const t = Number(params.get("t"));
  for (let i = 0; i < t * 30; i++) ANIMALS[kind].step(creatures, 1 / 30, i / 30, w, h, null, rng);
  draw(t);
} else if (matchMedia("(prefers-reduced-motion: reduce)").matches) draw(0);
else {
  let last = performance.now(), t = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    const pointer = now - mouse.at < 4000 ? { x: mouse.x, y: mouse.y, fresh: now - mouse.at < 300 } : null;
    ANIMALS[kind].step(creatures, dt, t, w, h, pointer, rng);
    draw(t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
