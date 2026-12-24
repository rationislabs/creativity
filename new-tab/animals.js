"use strict";
/* Seven animals drawn in characters. Each kind makes its creatures for a screen, moves them one
   step at a time, and draws them through put(lines, x, y, colour, alpha), centred on x, y. */

const mirror = (lines) => lines.map((l) => [...l].reverse().map((c) => ({ "/": "\\", "\\": "/", "(": ")", ")": "(", "<": ">", ">": "<", "{": "}", "}": "{" })[c] || c).join(""));
const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

const BUTTERFLY = [
  ["▄▄▄   ▄▄▄", "████▄████", " ▀██▀██▀ ", "  ▀   ▀  "],
  ["  ▄▄ ▄▄  ", "  ███▄██ ", "  ▀█▀█▀  ", "         "],
  ["    ▄    ", "    █    ", "    ▀    ", "         "],
];
const KOI = [["><(((°>"], ["}<(((°>"]];
const BIRD = [["\\_/"], ["-v-"], ["/^\\"]];
const CAT = {
  sit: [" /\\_/\\ ", "( o.o )", " > ^ < ", " (   ) ", "  u u ~"],
  blink: [" /\\_/\\ ", "( -.- )", " > ^ < ", " (   ) ", "  u u ~"],
  walk: [[" /\\_/\\ ", "( o.o )", " > ^ < ", " (   ) ", " u   u~"], [" /\\_/\\ ", "( o.o )", " > ^ < ", " (   ) ", "  u u ~"]],
  sleep: ["        z", " /\\_/\\ z ", "( -.- )  ", " > ^ <   ", " (___)~  "],
};
const JELLY = [
  ["  .--.  ", " (    ) ", "  )()(  ", " ( )( ) ", "  ) ( ( "],
  ["  .--.  ", " (____) ", "  )()(  ", "  )()(  ", "   ()   "],
];
const SPIDER = [["\\\\(oo)//", "//(  )\\\\"], ["//(oo)\\\\", "\\\\(  )//"]];

const ANIMALS = {
  butterflies: {
    make(rng, w, h) {
      return Array.from({ length: 14 }, () => ({ x: rng() * w, y: rng() * h, a: rng() * 6.3, speed: 35 + rng() * 30, beat: rng() * 6,
        colour: pick(rng, ["#4cc9ff", "#7b8cff", "#5ef0d0", "#b48cff", "#ff9ad5", "#ffd36b"]) }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      for (const b of all) {
        b.a += (rng() - 0.5) * 3 * dt * 2;
        if (mouse && near(b, mouse, 320)) b.a += Math.sin(Math.atan2(mouse.y - b.y, mouse.x - b.x) + 0.9 - b.a) * dt * 2.5; // circle the pointer
        if (b.x < 40 || b.x > w - 40 || b.y < 40 || b.y > h - 40) b.a += Math.sin(Math.atan2(h / 2 - b.y, w / 2 - b.x) - b.a) * dt * 3;
        b.x += Math.cos(b.a) * b.speed * dt;
        b.y += Math.sin(b.a) * b.speed * dt + Math.sin(t * 11 + b.beat) * 12 * dt;
      }
    },
    draw(all, t, put) {
      for (const b of all) {
        const f = Math.floor(t * 9 + b.beat) % 4;
        put(BUTTERFLY[f === 3 ? 1 : f], b.x, b.y, b.colour, 0.95);
      }
    },
  },

  koi: {
    size: 1.7,
    make(rng, w, h) {
      return Array.from({ length: 13 }, () => ({ x: rng() * w, y: 60 + rng() * (h - 120), v: (rng() < 0.5 ? -1 : 1) * (30 + rng() * 40), wave: rng() * 6,
        colour: pick(rng, ["#ff8a3d", "#f3efe6", "#e8453c", "#ffc35a", "#ff8a3d"]) }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      for (const k of all) {
        let push = 0;
        if (mouse && near(k, mouse, 130)) { // a hand in the pond: dart away
          push = Math.sign(k.x - mouse.x || 1) * 220;
          k.y += Math.sign(k.y - mouse.y || 1) * 60 * dt;
        }
        k.x += (k.v + push) * dt;
        k.y += Math.sin(t * 0.8 + k.wave) * 10 * dt;
        k.y = Math.min(h - 40, Math.max(40, k.y));
        if (k.x > w + 80 || k.x < -80) { // swim out one side, come back from either
          k.v = (rng() < 0.5 ? -1 : 1) * (30 + rng() * 40);
          k.x = k.v > 0 ? -60 : w + 60;
          k.y = 60 + rng() * (h - 120);
        }
      }
    },
    draw(all, t, put) {
      for (const k of all) {
        const f = KOI[Math.floor(t * 4 + k.wave) % 2];
        put(k.v > 0 ? f : mirror(f), k.x, k.y, k.colour, 0.95);
      }
    },
  },

  birds: {
    size: 1.4,
    make(rng, w, h) {
      return [0, 1].map((n) => ({ x: -200 - n * 600, y: h * (0.2 + 0.25 * n), v: 70 + rng() * 30, size: 7 + Math.floor(rng() * 6), beat: rng() * 6 }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      for (const f of all) {
        f.x += f.v * dt;
        f.y += Math.sin(t * 0.5 + f.beat) * 8 * dt;
        if (f.x - f.size * 34 > w + 100) Object.assign(f, { x: -100, y: h * (0.12 + rng() * 0.5), v: 70 + rng() * 30, size: 7 + Math.floor(rng() * 6) });
      }
    },
    draw(all, t, put) {
      for (const f of all) {
        for (let i = 0; i < f.size; i++) { // a V: the leader in front, the others behind on alternate sides
          const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
          const beat = Math.floor(t * 5 + f.beat + i * 0.7) % 4;
          put(BIRD[beat === 3 ? 1 : beat], f.x - rank * 34, f.y + side * rank * 20 + Math.sin(t * 2 + i) * 2, "#cfd6e6", 0.9 - rank * 0.06);
        }
      }
    },
  },

  cats: {
    size: 1.6,
    make(rng, w, h) {
      return [0, 1].map((n) => ({ x: w * (0.25 + 0.5 * n), goal: w * (0.25 + 0.5 * n), rest: 2 + rng() * 4, idle: 0, face: n ? -1 : 1, blink: rng() * 5,
        colour: n ? "#c9c3d6" : "#ffc58a" }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      all.forEach((c, n) => {
        if (mouse && mouse.fresh) c.goal = Math.min(w - 50, Math.max(50, mouse.x + (n ? 70 : -70))); // come over to the pointer
        const gap = c.goal - c.x;
        if (Math.abs(gap) > 4) {
          c.face = Math.sign(gap);
          c.x += c.face * Math.min(Math.abs(gap), 70 * dt);
          c.idle = 0;
        } else if ((c.idle += dt) > c.rest) {
          c.goal = 50 + rng() * (w - 100);
          c.rest = 4 + rng() * 8;
          c.idle = -(rng() < 0.3 ? 12 : 0); // sometimes a long nap first
        }
      });
    },
    draw(all, t, put, w, h) {
      for (const c of all) {
        const walking = c.idle === 0, napping = c.idle < 0;
        let art = napping ? CAT.sleep : walking ? CAT.walk[Math.floor(t * 6) % 2] : (t + c.blink) % 4 < 0.15 ? CAT.blink : CAT.sit;
        if (c.face < 0) art = mirror(art);
        put(art, c.x, h - 130, c.colour, 0.95); // standing just above the animal buttons
      }
    },
  },

  fireflies: {
    size: 1.5,
    make(rng, w, h) {
      return Array.from({ length: 70 }, () => ({ x: rng() * w, y: rng() * h, a: rng() * 6.3, glow: rng() * 6, pace: 0.6 + rng() }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      for (const f of all) {
        f.a += (rng() - 0.5) * 4 * dt;
        if (mouse && near(f, mouse, 250)) f.a += Math.sin(Math.atan2(mouse.y - f.y, mouse.x - f.x) - f.a) * dt;
        f.x = (f.x + Math.cos(f.a) * 18 * dt + w) % w;
        f.y = (f.y + Math.sin(f.a) * 18 * dt + h) % h;
      }
    },
    draw(all, t, put) {
      for (const f of all) {
        const light = Math.max(0, Math.sin(t * f.pace + f.glow)) ** 2;
        if (light < 0.05) continue;
        put([light > 0.75 ? "*" : light > 0.35 ? "+" : "."], f.x, f.y, "#d8ff7a", 0.25 + 0.75 * light);
      }
    },
  },

  jellyfish: {
    size: 1.6,
    make(rng, w, h) {
      return Array.from({ length: 8 }, () => ({ x: rng() * w, y: rng() * h, beat: rng() * 6, sway: rng() * 6,
        colour: pick(rng, ["#ff9ad5", "#9ad7ff", "#c7a6ff", "#9ad7ff"]) }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      for (const j of all) {
        const pulse = Math.max(0, Math.sin(t * 1.6 + j.beat)); // each squeeze pushes it up
        j.y -= (6 + 34 * pulse) * dt;
        j.x += Math.sin(t * 0.3 + j.sway) * 10 * dt;
        if (j.y < -60) Object.assign(j, { y: h + 60, x: rng() * w });
      }
    },
    draw(all, t, put) {
      for (const j of all) put(JELLY[Math.sin(t * 1.6 + j.beat) > 0.3 ? 1 : 0], j.x, j.y, j.colour, 0.85);
    },
  },

  spiders: {
    size: 1.3,
    make(rng, w, h) {
      return Array.from({ length: 4 }, (_, n) => ({ x: w * (0.12 + 0.25 * n + rng() * 0.1), y: 80 + rng() * h * 0.3, goal: 0, wait: rng() * 4 }));
    },
    step(all, dt, t, w, h, mouse, rng) {
      for (const s of all) {
        const scared = mouse && Math.abs(mouse.x - s.x) < 70 && mouse.y > s.y - 40;
        if (scared) s.goal = 40; // a hand below: climb up the thread
        else if ((s.wait -= dt) < 0) {
          s.goal = 60 + rng() * h * 0.55;
          s.wait = 3 + rng() * 6;
        }
        s.y += Math.sign(s.goal - s.y) * Math.min(Math.abs(s.goal - s.y), (scared ? 260 : 40) * dt);
      }
    },
    draw(all, t, put) {
      for (const s of all) {
        for (let y = 0; y < s.y - 14; y += 15) put(["|"], s.x, y, "#5a5f73", 0.9);
        put(SPIDER[Math.floor(t * 3 + s.x) % 2], s.x, s.y, "#c9c9d6", 0.95);
      }
    },
  },
};
