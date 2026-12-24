# Math music

A boss fight in six equations: *Duel at Ganryūjima*. Each track is one formula of time. Drums
are formulas of the sound wave itself; bass, arpeggio and melody are formulas whose value picks
a note of the D minor scale; one track slides its pitch along a curve. While it plays, every
graph scrolls and the part of each formula you are hearing lights up.

Open `index.html` in a browser and press Play. Under each track, "Change the formula" lets you
write your own; it plays from the next Play. "Save as WAV" downloads the piece.

Formulas use `x` (beats from the start), `b` (beat number), `p` (0 to 1 within the beat) and
`s` (seconds since the beat), with `+ - * / % ^`, comparisons (`<`, `>=` … give 1 or 0), `pi`,
`e`, and `sin cos tan atan sinh cosh tanh abs floor ceil round sqrt exp log min max sign fract
noise clamp`. `2x` and `3sin(x)` work without `*`.

No samples and no libraries: `music.js` reads the formulas and computes every sample.
`node check.js` runs the self-check.
