// Self-check: node check.js
const assert = require("node:assert/strict");
const { compile, pitch, render, PIECE, RATE } = require("./music.js");

const at = (formula, x, b = 0, p = 0, s = 0) => compile(formula).run(x, b, p, s);
assert.equal(at("2x + 1", 3), 7);
assert.equal(at("2(x+1)", 3), 8);
assert.equal(at("-2^2", 0), -4);
assert.equal(at("3sin(pi/2)", 0), 3);
assert.equal(at("7 % 3 + (-1 % 3)", 0), 3);
assert.equal(at("(x > 2) + (x >= 9)", 3), 1);
assert.equal(at("exp(0) + e - e", 0), 1);
assert.equal(compile("a - b + c".replace(/[abc]/g, "x")).terms.length, 3);
for (const bad of ["foo(1)", "1 +", "sin 2", "2 $ 3", "(1"]) assert.throws(() => compile(bad), bad);
assert.ok(Math.abs(pitch(7) / pitch(0) - 2) < 1e-12 && Math.abs(pitch(4) / pitch(0) - 2 ** (7 / 12)) < 1e-12);

const { left, right } = render(PIECE);
assert.equal(left.length, Math.ceil(PIECE.beats * 60 / PIECE.bpm * RATE));
let peak = 0, energy = 0;
for (let i = 0; i < left.length; i++) {
  assert.ok(Number.isFinite(left[i] + right[i]));
  peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  energy += left[i] * left[i];
}
assert.ok(peak <= 0.9 && Math.sqrt(energy / left.length) > 0.05, "too loud or silent");
console.log("ok");
