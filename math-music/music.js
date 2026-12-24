"use strict";
/* Music from formulas: a small formula language, and the synth that plays it.
   Used by page.js in the browser and by check.js in Node. */

const MathMusic = (() => {
  const RATE = 44100;
  const ROOT = 146.83; // D3: degree 0 of every note track
  const MINOR = [0, 2, 3, 5, 7, 8, 10];

  const FUNCTIONS = {
    sin: "Math.sin", cos: "Math.cos", tan: "Math.tan", atan: "Math.atan", sinh: "Math.sinh", cosh: "Math.cosh",
    tanh: "Math.tanh", abs: "Math.abs", floor: "Math.floor", ceil: "Math.ceil", round: "Math.round",
    sqrt: "Math.sqrt", exp: "Math.exp", log: "Math.log", min: "Math.min", max: "Math.max", sign: "Math.sign",
    fract: "fract", noise: "noise", clamp: "clamp",
  };
  // x: beats since the start, b: the beat number, p: 0 to 1 within the beat, s: seconds since the beat
  const NAMES = { x: "x", b: "b", p: "p", s: "s", pi: "Math.PI", e: "Math.E" };
  const fract = (v) => v - Math.floor(v);
  const mod = (a, n) => a - n * Math.floor(a / n);
  const noise = (v) => fract(Math.sin(Math.floor(v) * 12.9898) * 43758.5453) * 2 - 1;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  function tokens(text) {
    const out = [], pattern = /\s*(?:((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)|([a-z]+)|(<=|>=|==|[-+*/%^()<>,]))/y;
    let at = 0;
    while (at < text.length) {
      pattern.lastIndex = at;
      const m = pattern.exec(text);
      if (!m) {
        if (!text.slice(at).trim()) break;
        throw Object.assign(new Error(`I don't know "${text.slice(at).trim()[0]}"`), { at });
      }
      const value = m[1] ?? m[2] ?? m[3];
      out.push({ type: m[1] ? "number" : m[2] ? "name" : "sign", value, start: at + m[0].length - value.length, end: at + m[0].length });
      at = pattern.lastIndex;
    }
    return out;
  }

  const build = (code) => new Function("fract", "noise", "mod", "clamp", `return (x, b, p, s) => ${code};`)(fract, noise, mod, clamp);

  // returns the function and its top-level terms (for lighting up the part that sounds)
  function compile(text) {
    const list = tokens(text);
    let k = 0;
    const peek = () => list[k];
    const fail = (message) => { throw Object.assign(new Error(message), { at: list[k] ? list[k].start : text.length }); };
    const take = (value) => (peek()?.value === value ? list[k++] : fail(`"${value}" is missing`));

    const atom = () => {
      const t = list[k++];
      if (!t) return fail("The formula ends too early");
      if (t.type === "number") return `(${t.value})`;
      if (t.value === "(") { const inner = compare(); take(")"); return `(${inner})`; }
      if (t.type === "name" && FUNCTIONS[t.value]) {
        take("(");
        const args = [compare()];
        while (peek()?.value === ",") { k++; args.push(compare()); }
        take(")");
        return `${FUNCTIONS[t.value]}(${args.join(",")})`;
      }
      if (t.type === "name" && NAMES[t.value]) return NAMES[t.value];
      k--;
      return fail(t.type === "name" ? `I don't know "${t.value}"` : `"${t.value}" can't go here`);
    };
    const power = () => {
      const base = atom();
      if (peek()?.value !== "^") return base;
      k++;
      return `Math.pow(${base},${unary()})`;
    };
    const unary = () => {
      if (peek()?.value === "-") { k++; return `(-${unary()})`; }
      if (peek()?.value === "+") { k++; return unary(); }
      return power();
    };
    const product = () => {
      let code = unary();
      for (;;) {
        const t = peek();
        if (t && "*/%".includes(t.value) && t.type === "sign") {
          k++;
          const right = unary();
          code = t.value === "%" ? `mod(${code},${right})` : `(${code}${t.value}${right})`;
        } else if (t && (t.type !== "sign" || t.value === "(")) {
          code = `(${code}*${unary()})`; // 2x, 3sin(x), 2(x+1)
        } else return code;
      }
    };
    const sum = (terms) => {
      let start = peek()?.start ?? 0, code = product();
      terms?.push({ code, start, end: list[k - 1].end });
      while (peek()?.value === "+" || peek()?.value === "-") {
        const sign = list[k++].value;
        start = list[k - 1].start;
        const term = product();
        terms?.push({ code: sign === "-" ? `(-${term})` : term, start, end: list[k - 1].end });
        code = `(${code}${sign}${term})`;
      }
      return code;
    };
    const compare = (terms) => {
      const left = sum(terms), t = peek();
      if (!t || !["<", ">", "<=", ">=", "=="].includes(t.value)) return left;
      k++;
      if (terms) terms.length = 0; // a comparison is one piece
      return `((${left})${t.value === "==" ? "===" : t.value}(${sum()})?1:0)`;
    };

    const parts = [];
    const code = compare(parts);
    if (k < list.length) fail(`"${peek().value}" can't go here`);
    if (!parts.length) parts.push({ code, start: 0, end: text.length });
    return { run: build(code), terms: parts.map((t) => ({ start: t.start, end: t.end, run: build(t.code) })) };
  }

  const pitch = (degree, octave = 0) =>
    ROOT * 2 ** (octave + Math.floor(degree / 7) + MINOR[mod(degree, 7)] / 12);

  const VOICES = {
    sine: (phase) => Math.sin(2 * Math.PI * phase),
    triangle: (phase) => 4 * Math.abs(fract(phase) - 0.5) - 1,
    square: (phase) => (fract(phase) < 0.5 ? 0.7 : -0.7),
    pulse: (phase) => (fract(phase) < 0.25 ? 0.7 : -0.7),
    saw: (phase) => 2 * fract(phase) - 1,
  };

  // one track into a mono buffer
  function play(track, piece, out) {
    const { run } = compile(track.formula);
    const perBeat = piece.bpm / 60, from = Math.floor((track.from / perBeat) * RATE);
    const to = Math.min(out.length, Math.floor((track.to / perBeat) * RATE));
    const voice = VOICES[track.voice] || VOICES.sine, cut = 1 - Math.exp(-2 * Math.PI * (track.tone || 3000) / RATE);
    let phase = 0, smooth = 0;
    for (let i = from; i < to; i++) {
      const x = (i / RATE) * perBeat, b = Math.floor(x), p = x - b, s = p / perBeat;
      let value;
      if (track.mode === "wave") {
        value = clamp(run(x, b, p, s) || 0, -1, 1);
      } else if (track.mode === "glide") {
        const degree = clamp(run(x, b, p, s) || 0, -21, 28);
        phase += (ROOT * 2 ** (track.octave + degree / 7)) / RATE;
        value = voice(phase);
      } else { // notes: one note per grid step, its pitch is the formula at the start of the step
        const n = Math.floor((x - track.from) / track.grid), start = track.from + n * track.grid;
        const sb = Math.floor(start), degree = Math.round(run(start, sb, start - sb, (start - sb) / perBeat));
        const age = (x - start) / perBeat, length = track.grid / perBeat;
        phase += pitch(degree, track.octave) / RATE;
        value = voice(phase) * Math.min(1, age / 0.004) * Math.exp(-age * (track.decay || 3))
          * Math.min(1, (length - age) / 0.01);
      }
      smooth += cut * (value - smooth); // a gentle low-pass against harsh edges
      out[i] += smooth * track.volume;
    }
  }

  function render(piece) {
    const length = Math.ceil((piece.beats * 60 / piece.bpm) * RATE);
    const left = new Float32Array(length), right = new Float32Array(length), mono = new Float32Array(length);
    for (const track of piece.tracks) {
      mono.fill(0);
      play(track, piece, mono);
      const pan = track.pan || 0;
      for (let i = 0; i < length; i++) {
        left[i] += mono[i] * (1 - pan) / 2 * 1.4;
        right[i] += mono[i] * (1 + pan) / 2 * 1.4;
      }
    }
    // a small room, then a soft limit
    const echo = Math.floor(0.19 * RATE);
    for (let i = echo; i < length; i++) {
      left[i] += 0.22 * right[i - echo];
      right[i] += 0.22 * left[i - echo];
    }
    for (let i = 0; i < length; i++) {
      const fade = Math.min(1, (length - i) / (1.5 * RATE));
      left[i] = Math.tanh(left[i]) * 0.9 * fade;
      right[i] = Math.tanh(right[i]) * 0.9 * fade;
    }
    return { left, right, rate: RATE };
  }

  function wav({ left, right, rate }) {
    const bytes = new DataView(new ArrayBuffer(44 + left.length * 4));
    const text = (at, s) => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF"); bytes.setUint32(4, 36 + left.length * 4, true); text(8, "WAVEfmt ");
    bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 2, true);
    bytes.setUint32(24, rate, true); bytes.setUint32(28, rate * 4, true); bytes.setUint16(32, 4, true);
    bytes.setUint16(34, 16, true); text(36, "data"); bytes.setUint32(40, left.length * 4, true);
    for (let i = 0; i < left.length; i++) {
      bytes.setInt16(44 + i * 4, clamp(left[i], -1, 1) * 32767, true);
      bytes.setInt16(46 + i * 4, clamp(right[i], -1, 1) * 32767, true);
    }
    return bytes.buffer;
  }

  // "Duel at Ganryujima": six equations, 96 beats
  const PIECE = {
    bpm: 150,
    beats: 96,
    tracks: [
      { name: "Heartbeat", mode: "wave", formula: "tanh(3sin(2pi(50s + 6(1 - exp(-25s))))exp(-7s)) (abs(b - 71.5) > 8)",
        from: 16, to: 96, volume: 0.9, tone: 9000, colour: "#ff5a4e" },
      { name: "Sand", mode: "wave", formula: "0.35noise(90000s) exp(-90fract(2p))",
        from: 16, to: 96, volume: 0.5, pan: 0.3, tone: 12000, colour: "#e8e2d0" },
      { name: "Footsteps", mode: "notes", voice: "saw", formula: "-7 + 7(fract(x) >= 0.5) + floor(3cos(pi x/16))",
        grid: 0.5, octave: 0, from: 0, to: 96, volume: 0.55, decay: 4, tone: 900, colour: "#7ad0ff" },
      { name: "Waves", mode: "notes", voice: "triangle", formula: "2floor(4fract(x)) + floor(3cos(pi x/16))",
        grid: 0.25, octave: 1, from: 0, to: 96, volume: 0.32, pan: -0.4, decay: 7, tone: 5000, colour: "#7dffb0" },
      { name: "The oar", mode: "notes", voice: "square", formula: "round(4sin(pi x/4) + 3sin(3pi x/8)) + floor(3cos(pi x/16)) + 7",
        grid: 0.5, octave: 0, from: 32, to: 96, volume: 0.3, pan: 0.15, decay: 2, tone: 3500, colour: "#ffc94d" },
      { name: "Walls", mode: "glide", voice: "saw", formula: "tan(pi x/8) - 7",
        from: 64, to: 80, volume: 0.22, pan: -0.2, octave: 0, tone: 2500, colour: "#c79bff" },
    ],
  };

  return { RATE, compile, pitch, render, wav, PIECE };
})();

if (typeof module !== "undefined") module.exports = MathMusic;
