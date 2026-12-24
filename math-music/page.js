"use strict";
const { compile, render, wav, PIECE } = MathMusic;
const piece = structuredClone(PIECE);
const perBeat = piece.bpm / 60;
const playButton = document.getElementById("play"), status = document.getElementById("status");
let context, source, sound, startedAt = 0, dirty = true;

const cards = piece.tracks.map((track) => {
  const card = document.createElement("section");
  card.className = "track";
  card.style.setProperty("--colour", track.colour);
  card.innerHTML = `<h2><span></span><span></span></h2><p class="formula"></p><canvas aria-hidden="true"></canvas>
    <details><summary>Change the formula</summary><input spellcheck="false" autocomplete="off"><p class="error" aria-live="polite"></p></details>`;
  card.querySelector("h2 span").textContent = track.name;
  card.querySelector("h2 span:last-child").textContent =
    `${{ wave: "sound wave", notes: "notes", glide: "sliding pitch" }[track.mode]}, beats ${track.from} to ${track.to}`;
  const input = card.querySelector("input"), error = card.querySelector(".error");
  input.value = track.formula;
  input.setAttribute("aria-label", `Formula for ${track.name}`);
  const item = { track, card, canvas: card.querySelector("canvas"), formula: card.querySelector(".formula") };
  input.addEventListener("input", () => {
    try {
      setFormula(item, input.value);
      error.textContent = "";
      input.removeAttribute("aria-invalid");
      dirty = true;
    } catch (problem) {
      error.textContent = `${problem.message}, at character ${problem.at + 1}.`;
      input.setAttribute("aria-invalid", "true");
    }
  });
  input.addEventListener("change", () => { if (source && dirty) start(beatNow()); });
  setFormula(item, track.formula);
  document.getElementById("tracks").append(card);
  return item;
});

function setFormula(item, text) {
  const { run, terms } = compile(text);
  item.track.formula = text;
  item.run = run;
  item.terms = terms.map((term) => {
    const span = document.createElement("span");
    span.textContent = text.slice(term.start, term.end);
    return { ...term, span };
  });
  item.formula.replaceChildren(...item.terms.map((t, i) => [
    i ? document.createTextNode(text.slice(item.terms[i - 1].end, t.start)) : "", t.span]).flat());
}

const beatNow = () => (source ? (context.currentTime - startedAt) * perBeat : 0);

function compose() {
  if (!dirty) return;
  sound = render(piece);
  dirty = false;
}

function start(beat = 0) {
  status.textContent = "Composing…";
  setTimeout(() => { // let the page show the message first
    context ||= new AudioContext();
    compose();
    stop();
    const buffer = context.createBuffer(2, sound.left.length, sound.rate);
    buffer.copyToChannel(sound.left, 0);
    buffer.copyToChannel(sound.right, 1);
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => { if (source?.buffer === buffer) stop(); };
    source.start(0, beat / perBeat);
    startedAt = context.currentTime - beat / perBeat;
    playButton.textContent = "Stop";
    document.body.classList.add("playing");
    status.textContent = "";
  }, 20);
}

function stop() {
  if (!source) return;
  const old = source;
  source = null;
  old.onended = null;
  old.stop();
  playButton.textContent = "Play";
  document.body.classList.remove("playing");
}

playButton.addEventListener("click", () => (source ? stop() : start()));
document.getElementById("save").addEventListener("click", () => {
  status.textContent = "Composing…";
  setTimeout(() => {
    compose();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([wav(sound)], { type: "audio/wav" }));
    link.download = "duel-at-ganryujima.wav";
    link.click();
    status.textContent = "Saved.";
  }, 20);
});

function draw(item, x) {
  const { canvas, track, run } = item, g = canvas.getContext("2d");
  const w = (canvas.width = canvas.clientWidth * devicePixelRatio), h = (canvas.height = canvas.clientHeight * devicePixelRatio);
  const values = [], points = 240, on = x >= track.from && x < track.to;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i <= points; i++) {
    let v;
    if (track.mode === "wave") { // one beat of the sound wave
      const b = Math.max(Math.floor(x), track.from), p = i / points;
      v = run(b + p, b, p, p / perBeat);
    } else { // sixteen beats around now, as the notes will sound
      const at = x - 8 + (16 * i) / points, step = track.mode === "notes" ? track.grid : 0;
      const t = step ? Math.floor((at - track.from) / step) * step + track.from : at, b = Math.floor(t);
      v = run(t, b, t - b, (t - b) / perBeat);
      if (step) v = Math.round(v);
      if (at < track.from || at >= track.to) v = NaN;
    }
    if (!Number.isFinite(v)) v = NaN;
    else { v = Math.max(-30, Math.min(30, v)); low = Math.min(low, v); high = Math.max(high, v); }
    values.push(v);
  }
  if (track.mode === "wave") [low, high] = [-1, 1];
  const span = Math.max(high - low, 1e-6);
  g.lineWidth = 2 * devicePixelRatio;
  g.strokeStyle = track.colour;
  g.globalAlpha = on ? 1 : 0.35;
  g.beginPath();
  let down = false;
  values.forEach((v, i) => {
    if (Number.isNaN(v)) { down = false; return; }
    const px = (i / points) * w, py = h - 6 - ((v - low) / span) * (h - 12);
    down ? g.lineTo(px, py) : g.moveTo(px, py);
    down = true;
  });
  g.stroke();
  if (track.mode !== "wave") { // now
    g.globalAlpha = 0.5;
    g.fillStyle = "#e9e4d6";
    g.fillRect(w / 2 - devicePixelRatio, 0, 2 * devicePixelRatio, h);
  }
}

function frame() {
  const x = beatNow(), b = Math.floor(x), p = x - b;
  for (const item of cards) {
    const on = Boolean(source) && x >= item.track.from && x < item.track.to;
    item.card.classList.toggle("on", on);
    if (on) {
      const sizes = item.terms.map((t) => Math.abs(t.run(x, b, p, p / perBeat)) || 0), most = Math.max(...sizes, 1e-9);
      item.terms.forEach((t, i) => t.span.style.setProperty("--light", (sizes[i] / most).toFixed(2)));
    }
    draw(item, Math.max(x, item.track.from));
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
