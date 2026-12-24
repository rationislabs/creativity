"""Slow plucked-string music, computed note by note. No samples, no recordings.

By itself: uv run --with numpy music.py music.wav 28
"""

import sys
import wave

import numpy as np

RATE = 44100
BEAT = 0.75  # seconds
SCALE = [0, 1, 5, 7, 8]  # the Japanese "in" scale, in semitones above D
ROOT = 146.83  # D3

# (beat, step of the scale, loudness); step 5 is one octave above step 0
PHRASES = [
    [(0, 5, 1.0), (1.5, 7, 0.6), (2, 8, 0.8), (4, 7, 0.7), (5, 5, 0.6)],
    [(0, 8, 0.9), (1, 9, 0.6), (2, 10, 0.9), (4.5, 8, 0.6), (5, 7, 0.7), (6, 5, 0.6)],
    [(0, 10, 1.0), (1.5, 9, 0.6), (2, 8, 0.7), (3, 7, 0.7), (4, 6, 0.8), (6, 5, 0.7)],
    [(0, 3, 0.8), (1, 5, 0.6), (2, 6, 0.8), (4, 5, 0.9)],
]
BASS = [0, 3, -2, 0]  # one low note under each phrase


def pitch(step):
    octave, degree = divmod(step, len(SCALE))
    return ROOT * 2 ** (octave + SCALE[degree] / 12)


def pluck(frequency, seconds, rng):
    """One string (Karplus-Strong): a burst of noise runs round a loop and loses its edge."""
    dull = min(0.5, 70 / frequency)  # high strings lose their edge more slowly, so they ring on
    period = RATE / frequency - dull  # the averaging below adds this delay
    size = int(period)
    part = period - size
    loop = rng.uniform(-1, 1, size + 1)
    loop = np.convolve(np.concatenate([loop, loop]), np.ones(4) / 4, "same")[:size + 1]  # softer attack
    out = np.zeros(int(seconds * RATE))
    out[:size + 1] = loop - loop.mean()
    # a whole period at a time: each sample needs only samples from one period before
    for start in range(size + 1, len(out), size - 1):
        i = np.arange(start, min(start + size - 1, len(out)))
        now = (1 - part) * out[i - size] + part * out[i - size - 1]
        before = np.where(i - size - 2 >= 0, (1 - part) * out[i - size - 1] + part * out[i - size - 2], 0)
        out[i] = 0.9975 * ((1 - dull) * now + dull * before)
    return out / np.abs(out).max()


def compose(seconds):
    """Stereo sound (samples, 2) between -1 and 1."""
    rng = np.random.default_rng(1645)
    dry = np.zeros((int(seconds * RATE) + 8 * RATE, 2))

    def play(at, step, loud, length):
        start = int((at + rng.normal(0, 0.012)) * RATE)
        if 0 <= start < seconds * RATE:
            note = loud * pluck(pitch(step), length, rng)
            side = 0.5 + 0.25 * np.sin(step)
            dry[start:start + len(note)] += (note[:, None] * [1 - side, side])[:len(dry) - start]

    bar = 8 * BEAT
    for k in range(int(seconds / bar) + 1):
        at = 1 + k * bar
        for beat, step, loud in PHRASES[k % len(PHRASES)]:
            play(at + beat * BEAT, step, 0.55 * loud, 4)
        play(at, BASS[k % len(BASS)] - 5, 0.5, 7)

    # a quiet, slowly breathing chord underneath
    time = np.arange(len(dry)) / RATE
    for step, side in ((-5, 0.5), (-2, 0.35), (0, 0.65), (3, 0.5)):
        breath = 0.5 + 0.5 * np.sin(time * 0.45 + step)
        tone = np.sin(2 * np.pi * pitch(step) * time) + 0.3 * np.sin(4 * np.pi * pitch(step) * time + 1)
        dry += 0.030 * (breath * tone * np.clip(time / 4, 0, 1))[:, None] * [1 - side, side]

    # a large room: the sound meets fading noise
    tail = rng.normal(0, 1, (3 * RATE, 2)) * np.exp(-np.arange(3 * RATE) / RATE * 2.2)[:, None]
    tail /= np.sqrt((tail**2).sum(axis=0))
    size = len(dry) + len(tail)
    wet = np.fft.irfft(np.fft.rfft(dry, size, axis=0) * np.fft.rfft(tail, size, axis=0), size, axis=0)[:len(dry)]
    mix = (dry + 0.45 * wet)[:int(seconds * RATE)]
    mix *= np.clip((seconds - time[:len(mix)]) / 2.5, 0, 1)[:, None]
    return 0.8 * mix / np.abs(mix).max()


def save(path, seconds):
    with wave.open(str(path), "wb") as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((compose(seconds) * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    save(sys.argv[1], float(sys.argv[2]))
