# /// script
# requires-python = "==3.14.*"
# dependencies = ["numpy>=2.3", "pygame-ce>=2.5.6"]
# ///
"""A 3D Christmas tree made of characters. Run: uv run tree.py"""

import sys
from datetime import datetime

import numpy as np
import pygame

MESSAGE = "MERRY CHRISTMAS 2026"
FPS = 30
COLS, ROWS = 120, 60
CELL_W, CELL_H = 6, 11
SPIN = 0.6  # radians per second

# When each part appears: (start, end) in seconds.
T_TREE, T_GARLAND, T_BAUBLES = (0.5, 5.5), (5.5, 8.0), (7.5, 10.0)
T_LIGHTS, T_STAR, T_PRESENTS, T_MESSAGE = (9.5, 11.5), (11.5, 12.2), (12.0, 13.5), (13.5, 14.8)

RAMP = ".:;+=xoaXO$&%#@"  # dark to bright
CHARS = " " + RAMP + "*" + "".join(sorted(set(MESSAGE) - set(RAMP + "* ")))
CODE = {c: i for i, c in enumerate(CHARS)}

BACKGROUND = (4, 6, 16)
GREEN, BROWN, SNOW = (30, 150, 60), (110, 70, 35), (120, 140, 175)
GOLD, RED, SILVER, BLUE = (255, 195, 60), (225, 35, 40), (205, 215, 230), (50, 90, 225)
LIGHTS = [(255, 225, 130), (255, 80, 80), (100, 180, 255), (255, 130, 220)]

BASE, TOP, RADIUS, TIERS = 0.45, 2.0, 0.86, 6
LIGHT_DIR = np.array([-0.45, 0.55, -0.70], np.float32)  # from the upper left, towards the viewer
CAMERA_DISTANCE, CAMERA_PITCH, FOCAL = 5.0, 0.16, 1060


def envelope(y):
    """Tree radius at height y: a cone cut into tiers, each wider at its lower edge."""
    u = np.clip((y - BASE) / (TOP - BASE), 0, 1)
    return RADIUS * (1 - u) ** 0.9 * (0.62 + 0.38 * (1 - u * TIERS % 1)) + 0.01


def around(angle, radius, y):
    return np.stack([np.cos(angle) * radius, y, np.sin(angle) * radius], axis=-1)


def ball(n):
    """n evenly spread unit vectors."""
    y = 1 - 2 * (np.arange(n) + 0.5) / n
    return around(np.arange(n) * 2.39996, np.sqrt(1 - y * y), y)


def spread(span, x):
    """Map x in 0..1 to a time inside span."""
    return span[0] + (span[1] - span[0]) * x


def build():
    """Return every point of the scene as one dict of arrays."""
    rng = np.random.default_rng(7)
    parts = []

    def add(pos, normal, colour, birth, glow=0.0, blink=0.0):
        n = len(pos)
        parts.append({
            "pos": pos,
            "normal": normal / np.linalg.norm(normal, axis=1, keepdims=True),
            "colour": np.broadcast_to(np.asarray(colour, float), (n, 3)),
            "birth": np.broadcast_to(birth, n),
            "glow": np.broadcast_to(glow, n),  # brightness that ignores the light direction
            "blink": np.broadcast_to(blink, n),  # blink speed, 0 = steady
            "phase": rng.uniform(0, 2 * np.pi, n),
        })

    # ground: its normal points down so it stays dim and the tree stands out
    n = 7000
    pos = around(rng.uniform(0, 2 * np.pi, n), 2.6 * np.sqrt(rng.random(n)), np.zeros(n))
    add(pos, np.tile([0.0, -1, 0], (n, 1)), SNOW, -1)

    # trunk
    n = 700
    angle, y = rng.uniform(0, 2 * np.pi, n), rng.uniform(0, 0.6, n)
    add(around(angle, 0.1, y), around(angle, 1, 0 * y), BROWN, spread((0.2, 0.8), y / 0.6), 0.5)

    # needles: sqrt puts more points low down, where the surface is larger
    n = 16000
    angle, y = rng.uniform(0, 2 * np.pi, n), TOP - (TOP - BASE) * np.sqrt(rng.random(n))
    pos = around(angle, envelope(y) * rng.uniform(0.86, 1.0, n), y)
    normal = around(angle, 1, np.full(n, 0.45)) + rng.normal(0, 0.35, (n, 3))
    colour = np.array(GREEN) * rng.uniform(0.7, 1.25, (n, 1))
    add(pos, normal, colour, spread(T_TREE, (y - BASE) / (TOP - BASE)))

    # garland: a spiral from the bottom up
    n = 2600
    u = np.linspace(0, 1, n)
    angle, y = u * 2 * np.pi * 5.5, BASE + 0.08 + 1.38 * u
    pos = around(angle, envelope(y) + 0.03, y) + rng.normal(0, 0.012, (n, 3))
    add(pos, around(angle, 1, 0.3 + 0 * u), GOLD, spread(T_GARLAND, u), 0.25, 3)

    # baubles
    for k in range(30):
        u = (k + 0.5) / 30
        y, angle = BASE + 0.1 + 1.22 * u, k * 2.39996
        centre = around(angle, envelope(y) + 0.03, y)
        colour = [RED, GOLD, RED, SILVER, BLUE][k % 5]
        add(centre + ball(110) * (0.085 - 0.03 * u), ball(110), colour, spread(T_BAUBLES, u), 0.15)

    # fairy lights
    n = 170
    y = BASE + 0.04 + 1.45 * (1 - np.sqrt(rng.random(n)))
    angle = rng.uniform(0, 2 * np.pi, n)
    add(around(angle, envelope(y) + 0.06, y), around(angle, 1, 0 * y),
        np.array(LIGHTS)[rng.integers(0, len(LIGHTS), n)], spread(T_LIGHTS, rng.random(n)), 1, 4)

    # star: five points, thicker in the middle, filled from the centre out
    n = 1800
    angle, r = rng.uniform(0, 2 * np.pi, n), np.sqrt(rng.random(n))
    wave = np.abs((angle * 5 / (2 * np.pi)) % 1 - 0.5) * 2  # 1 at a tip, 0 in a notch
    edge = 0.07 + 0.11 * wave**1.5
    depth = rng.uniform(-1, 1, n) * 0.05 * (1 - r)
    pos = np.stack([np.sin(angle) * r * edge, np.cos(angle) * r * edge + TOP + 0.12, depth], -1)
    add(pos, np.stack([0 * r, 0 * r + 0.2, np.sign(depth)], -1), GOLD, spread(T_STAR, r), 0.75, 2)

    # presents: boxes with a ribbon cross
    boxes = [(0.75, 0.32, RED, GOLD), (2.2, 0.26, BLUE, SILVER), (3.5, 0.34, GOLD, RED),
             (4.6, 0.24, SILVER, RED), (5.6, 0.28, RED, SILVER)]
    for k, (angle, size, paper, ribbon) in enumerate(boxes):
        n = 1500
        p = rng.uniform(-0.5, 0.5, (n, 3))
        axis, side = rng.integers(0, 3, n), rng.choice([-0.5, 0.5], n)
        p[np.arange(n), axis] = side
        normal = np.zeros((n, 3))
        normal[np.arange(n), axis] = side
        on_ribbon = ((np.abs(p[:, [0, 2]]) < 0.1) & (axis[:, None] != [0, 2])).any(axis=1)
        colour = np.where(on_ribbon[:, None], ribbon, paper)
        birth = spread(T_PRESENTS, (k + p[:, 1] + 0.5) / len(boxes))
        add(p * size + around(angle, 0.92, size / 2), normal, colour, birth, 0.5)

    return {key: np.concatenate([p[key] for p in parts]).astype(np.float32) for key in parts[0]}


POINTS = build()
_rng = np.random.default_rng(3)
FLAKES = _rng.random((260, 4))  # column, row, speed, sway


def frame(t):
    """Scene at time t: character codes (ROWS, COLS) and colours (ROWS, COLS, 3)."""
    chars = np.zeros((ROWS, COLS), int)
    colours = np.zeros((ROWS, COLS, 3))

    # snow, behind everything else
    x, y, speed, sway = FLAKES.T
    col = (x * COLS + 1.5 * np.sin(t * (0.4 + sway) + sway * 9)).astype(int) % COLS
    row = ((y * ROWS + t * (2 + 4 * speed)) % ROWS).astype(int)
    chars[row, col] = np.where(speed > 0.6, CODE["*"], np.where(speed > 0.3, CODE["+"], CODE["."]))
    colours[row, col] = np.array(SILVER) * (0.25 + 0.6 * speed[:, None])

    p = {key: value[POINTS["birth"] <= t] for key, value in POINTS.items()}

    # spin around the tree, then tilt the camera down a little
    c, s = np.cos(t * SPIN), np.sin(t * SPIN)
    spin = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]], np.float32)
    pos, normal = p["pos"] @ spin.T, p["normal"] @ spin.T
    c, s = np.cos(CAMERA_PITCH), np.sin(CAMERA_PITCH)
    height = pos[:, 1] - 1.05
    up = height * c + pos[:, 2] * s
    depth = CAMERA_DISTANCE + pos[:, 2] * c - height * s

    col = np.floor((COLS * CELL_W / 2 + pos[:, 0] * FOCAL / depth) / CELL_W).astype(int)
    row = np.floor((ROWS * CELL_H * 0.47 - up * FOCAL / depth) / CELL_H).astype(int)

    light = np.clip(normal @ LIGHT_DIR, 0, 1)
    level = np.maximum(0.22 + 0.78 * light, p["glow"])
    blink = 0.5 + 0.5 * np.sin(t * p["blink"] + p["phase"])
    level = level * np.where(p["blink"] > 0, 0.55 + 0.45 * blink, 1)
    level = level * np.clip(1.15 - 0.35 * (depth - CAMERA_DISTANCE + 0.5), 0.35, 1)

    # far to near, so the nearest point of a cell is written last
    order = np.argsort(-depth)
    order = order[(col[order] >= 0) & (col[order] < COLS) & (row[order] >= 0) & (row[order] < ROWS)]
    ramp = 1 + np.clip(level * len(RAMP), 0, len(RAMP) - 1).astype(int)
    chars[row[order], col[order]] = ramp[order]
    colours[row[order], col[order]] = (p["colour"] * (0.35 + 0.85 * level[:, None]))[order]

    # message, typed letter by letter
    typed = int(len(MESSAGE) * np.clip((t - T_MESSAGE[0]) / (T_MESSAGE[1] - T_MESSAGE[0]), 0, 1))
    left = (COLS - 2 * len(MESSAGE)) // 2
    if typed:
        chars[ROWS - 4:ROWS - 1, left - 2:left + 2 * len(MESSAGE) + 1] = 0
    for i, letter in enumerate(MESSAGE[:typed]):
        chars[ROWS - 3, left + 2 * i] = CODE[letter]
        colours[ROWS - 3, left + 2 * i] = RED if i % 2 else GOLD
    return chars, np.clip(colours, 0, 255)


def glyphs():
    """Every character as a (CELL_W, CELL_H) brightness mask, 0..255."""
    font = pygame.font.SysFont("dejavusansmono,menlo,consolas,couriernew", 10, bold=True)
    masks = np.zeros((len(CHARS), CELL_W, CELL_H), np.uint16)
    for i, char in enumerate(CHARS):
        cell = pygame.Surface((CELL_W, CELL_H))
        image = font.render(char, True, "white")
        cell.blit(image, image.get_rect(center=(CELL_W // 2, CELL_H // 2)))
        masks[i] = pygame.surfarray.array3d(cell)[..., 0]
    return masks


def paint(masks, chars, colours):
    """Turn the two grids into an RGB pixel array (width, height, 3)."""
    cells = np.full((COLS, ROWS, CELL_W, CELL_H, 3), BACKGROUND, np.uint8)
    col, row = np.nonzero(chars.T)
    ink = masks[chars[row, col]][..., None] * colours[row, col].astype(np.uint16)[:, None, None]
    cells[col, row] = np.maximum(ink >> 8, np.array(BACKGROUND, np.uint16))
    return cells.transpose(0, 2, 1, 3, 4).reshape(COLS * CELL_W, ROWS * CELL_H, 3)


def main():
    pygame.init()
    size = (COLS * CELL_W, ROWS * CELL_H)
    screen = pygame.display.set_mode(size, pygame.SCALED | pygame.RESIZABLE)
    pygame.display.set_caption("ASCII Christmas Tree  |  Space pause  R restart  S screenshot  Esc quit")
    masks, clock = glyphs(), pygame.time.Clock()
    t, paused = 0.0, False
    while True:
        pygame.surfarray.blit_array(screen, paint(masks, *frame(t)))
        pygame.display.flip()
        step = clock.tick(FPS) / 1000
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                return
            if event.type != pygame.KEYDOWN:
                continue
            if event.key == pygame.K_ESCAPE:
                return
            if event.key == pygame.K_SPACE:
                paused = not paused
            elif event.key == pygame.K_r:
                t, paused, step = 0.0, False, 0.0
            elif event.key == pygame.K_s:
                name = f"tree-{datetime.now():%Y%m%d-%H%M%S-%f}.png"
                pygame.image.save(screen, name)
                print("saved", name)
        if not paused:
            t += step


def check():
    """Self-check: uv run tree.py --check"""
    def green(t):
        r, g, b = np.moveaxis(frame(t)[1], -1, 0)
        return (g > 1.5 * r) & (g > 1.5 * b)

    counts = [green(t).sum() for t in (0, 2, 4, 5.5)]
    assert counts[0] == 0 and counts == sorted(set(counts)), counts

    chars, colours = frame(16)
    middle = colours[:, COLS // 2 - 3:COLS // 2 + 3]
    gold = (middle[..., 0] > 150) & (middle[..., 1] > 110) & (middle[..., 2] < 110)
    assert gold.any(axis=1).argmax() < green(16).any(axis=1).argmax(), "star is not above the tree"
    text = "".join(CHARS[c] for c in chars[ROWS - 3])
    assert " ".join(MESSAGE) in text, text

    again = frame(16)
    assert (again[0] == chars).all() and (again[1] == colours).all()
    assert green(3600).sum() > 500
    print("ok")


if __name__ == "__main__":
    check() if "--check" in sys.argv else main()
