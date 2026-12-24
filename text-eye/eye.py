# /// script
# requires-python = "==3.14.*"
# dependencies = ["numpy>=2.3", "pygame-ce>=2.5.6"]
# ///
"""An eye made of Miyamoto Musashi's words. Run: uv run eye.py"""

import math
import sys
from datetime import datetime

import numpy as np
import pygame

# Dokkodo, "The Way of Walking Alone" (1645), all 21 precepts in order.
# Translated for this project from the Japanese original (public domain).
QUOTES = [
    "I do not turn from the way of the ages.",
    "I do not scheme for my own pleasure.",
    "I show no partiality in anything.",
    "I think lightly of myself and deeply of the world.",
    "All my life I keep clear of greed.",
    "I do not regret what I have done.",
    "In good or ill I envy no one.",
    "On no road do I grieve at parting.",
    "I hold no grudge and make no complaint, for myself or for others.",
    "I give no thought to the path of longing.",
    "I have no favorites among things.",
    "I ask nothing of the house I live in.",
    "I seek no fine food for this one body.",
    "I keep no old treasures to pass down.",
    "I follow no taboos for my own sake.",
    "Beyond the tools of war I collect none.",
    "On the Way I do not shrink from death.",
    "In old age I want no treasure and no land.",
    "I honor the gods and buddhas and do not lean on them.",
    "I may give up my life but never my honor.",
    "I never leave the way of strategy.",
]

FPS = 30
WINDOW = (1000, 620)
WIDTH, HEIGHT = 2000, 1240  # drawn at twice the window size, so zooming in stays sharp
CX, CY = WIDTH // 2, HEIGHT // 2
FONT_SIZE = 20

EYE_HALF_WIDTH, UPPER, LOWER = 900, 335, 310  # the opening between the lids
IRIS, PUPIL, RINGS = 345, 125, 12
BLINK_EVERY, BLINK_TIME, WAKE_TIME = 5.3, 0.4, 1.0  # seconds
ZOOM_MAX, ZOOM_PERIOD = 2.3, 18
ANGLE_STEPS = 120
LID_STEPS = 16  # lid positions, all drawn at startup because one takes 30 ms (about 10 MB each)

WHITES = [(95, 100, 110), (165, 170, 180), (245, 247, 250)]
SKIN = [(14, 22, 44), (24, 40, 78), (45, 72, 125), (225, 230, 240)]
PALETTES = [
    [(20, 75, 125), (35, 110, 175), (30, 160, 170), (70, 215, 205), (90, 95, 215), (240, 250, 255)],
    [(110, 55, 15), (165, 90, 25), (210, 135, 35), (245, 190, 80), (150, 60, 40), (255, 250, 235)],
    [(70, 35, 120), (110, 60, 180), (160, 85, 215), (215, 130, 240), (70, 90, 200), (255, 245, 255)],
]
SHINE = len(PALETTES[0]) - 1  # last palette colour is the reflection
KEY = (255, 0, 255)  # transparent colour of the lid layer


def smooth(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def openness(age):
    """Lid position during one blink that started `age` seconds ago: 1 open, 0 closed."""
    if not 0 <= age < BLINK_TIME:
        return 1.0
    return smooth(abs(2 * age / BLINK_TIME - 1))


def lids(t):
    """Automatic lid position at time t: wake up, then blink regularly."""
    return min(smooth(t / WAKE_TIME), openness(t % BLINK_EVERY - (BLINK_EVERY - 1)))


def auto_zoom(t):
    return 1 + (ZOOM_MAX - 1) * smooth(0.5 - 0.5 * math.cos(2 * math.pi * t / ZOOM_PERIOD))


def almond(x):
    """Height of the eye opening at canvas x, 0 at the corners and 1 in the middle."""
    u = np.clip((x - CX) / EYE_HALF_WIDTH, -1, 1)
    return (1 - u * u) ** 1.15


class Eye:
    def __init__(self):
        self.font = pygame.font.SysFont("dejavusans,verdana,arial,helvetica", FONT_SIZE, bold=True)
        self.rng = np.random.default_rng(21)
        self.sprites = {}
        self.canvas = pygame.Surface((WIDTH, HEIGHT))

        self.rings = []
        for k in range(RINGS):
            radius = PUPIL + 14 + (IRIS - PUPIL - 14) * k / (RINGS - 1)
            # every ring starts with another precept, so all of them appear in the iris
            line = self.line(2 * math.pi * radius, k * 2, len(PALETTES[0]) - 1, letters=True)
            self.rings.append((k / (RINGS - 1), line, (-1) ** k * (0.05 + 0.10 * self.rng.random())))

        self.white = pygame.Surface((WIDTH, HEIGHT))
        count = 28
        for i in range(count):
            line = self.line(2 * EYE_HALF_WIDTH, i, len(WHITES))
            f = 2 * (i + 0.5) / count - 1
            x = CX - EYE_HALF_WIDTH + line["x"]
            shape = almond(x)
            y = CY + f * np.where(f < 0, UPPER, LOWER) * shape
            # lines meet at the corners: drop every second one each time the gap gets too small
            gap = np.maximum(2 * UPPER / count * shape, 0.5)
            keep = i % 2 ** np.ceil(np.log2(np.maximum(20 / gap, 1))).astype(int) == 0
            self.draw(self.white, line, x, y, np.gradient(y, x), WHITES, line["colour"], keep)

        self.skin = [(k, side, self.line(WIDTH, k * 3 + (side > 0), 2)) for side in (-1, 1) for k in range(20)]
        self.lids = [self.lid_layer(i / LID_STEPS) for i in range(LID_STEPS + 1)]

    def line(self, length, first, colours, letters=False):
        """Precepts in a row, from number `first`, until `length` pixels are full.

        The pieces are whole words, or single letters for tight curves such as the rings.
        """
        pieces, xs, colour, x, n = [], [], [], 0.0, first
        while True:
            for word in QUOTES[n % len(QUOTES)].split():
                width = self.font.size(word + " ")[0]
                if x + width > length:
                    # spread the rest evenly, so a ring closes without a gap
                    return {"pieces": pieces, "x": np.array(xs) * length / x,
                            "colour": np.array(colour), "length": length}
                shade, start = self.rng.integers(colours), 0
                for piece in word if letters else [word]:
                    end = start + len(piece)
                    pieces.append(piece)
                    xs.append(x + (self.font.size(word[:start])[0] + self.font.size(word[:end])[0]) / 2)
                    colour.append(shade)
                    start = end
                x += width
            n += 1

    def sprite(self, piece, step, rgb):
        key = (piece, step, rgb)
        if key not in self.sprites:
            image = self.font.render(piece, True, rgb)
            image = pygame.transform.rotozoom(image, -step * 360 / ANGLE_STEPS, 1)
            self.sprites[key] = image, image.get_width() / 2, image.get_height() / 2
        return self.sprites[key]

    def draw(self, surface, line, x, y, slope, palette, colour, keep=None, angle=None):
        """Draw the pieces of a line, each one centred on (x, y) and turned along the curve."""
        if angle is None:
            angle = np.arctan(slope)
        step = np.rint(angle * ANGLE_STEPS / (2 * np.pi)).astype(int) % ANGLE_STEPS
        visible = (y > -20) & (y < HEIGHT + 20)
        if keep is not None:
            visible &= keep
        blits = []
        rows = zip(line["pieces"], x.tolist(), y.tolist(), step.tolist(), colour.tolist(), visible.tolist())
        for piece, px, py, turn, shade, show in rows:
            if show:
                image, half_w, half_h = self.sprite(piece, turn, palette[shade])
                blits.append((image, (px - half_w, py - half_h)))
        surface.fblits(blits)

    def lid_layer(self, opening):
        """Skin around the eye, transparent where the eye shows."""
        layer = pygame.Surface((WIDTH, HEIGHT))
        layer.set_colorkey(KEY)
        upper = 0.8 * LOWER + (-UPPER - 0.8 * LOWER) * opening
        lower = (0.8 + 0.2 * opening) * LOWER
        x = np.linspace(CX - EYE_HALF_WIDTH, CX + EYE_HALF_WIDTH, 90)
        top, bottom = CY + upper * almond(x), CY + lower * almond(x)
        if opening > 0.02:
            pygame.draw.polygon(layer, KEY, [*zip(x, top), *zip(x[::-1], bottom[::-1])])
        for k, side, line in self.skin:
            x = line["x"]
            bend = (upper if side < 0 else lower) * math.exp(-k / 25)  # flatter away from the eye
            y = CY + bend * almond(x) + side * (14 + 34 * k)
            on_lid = np.abs(x - CX) < EYE_HALF_WIDTH
            if k == 0:
                colour = np.where(on_lid, 3, 1)  # the lid edge
            elif k == 3 and side < 0:
                colour = np.where(on_lid, 2, 1)  # the crease
            else:
                colour = np.minimum(line["colour"] + (k < 7), 2 if k < 5 else 1)
            self.draw(layer, line, x, y, np.gradient(y, x), SKIN, colour)
        return layer

    def frame(self, t, opening=1.0, zoom=1.0, palette=0):
        """Draw the eye at time t and return a window-sized surface."""
        canvas = self.canvas
        canvas.blit(self.white, (0, 0))
        # small, slow drift of the gaze
        gx = CX + 26 * math.sin(t * 0.7) + 10 * math.sin(t * 1.9)
        gy = CY - 8 + 9 * math.sin(t * 0.9 + 1)
        pygame.draw.circle(canvas, "black", (gx, gy), IRIS + 16)
        pupil = PUPIL * (1 + 0.10 * math.sin(t * 0.8))
        for k, (depth, line, speed) in enumerate(self.rings):
            radius = pupil + 14 + (IRIS - pupil - 14) * depth
            angle = line["x"] / line["length"] * 2 * np.pi + k * 1.7 + t * speed
            x, y = gx + radius * np.cos(angle), gy + radius * np.sin(angle)
            shine = np.hypot((x - gx + 120) / 85, (y - gy + 150) / 60) < 1
            colour = np.where(shine, SHINE, line["colour"])
            if depth == 1:
                colour = np.where(shine, SHINE, 0)  # dark outer edge
            self.draw(canvas, line, x, y, None, PALETTES[palette], colour, angle=angle + np.pi / 2)
        canvas.blit(self.lids[round(opening * LID_STEPS)], (0, 0))

        w, h = int(WIDTH / zoom), int(HEIGHT / zoom)
        view = pygame.Rect((WIDTH - w) // 2, (HEIGHT - h) // 2, w, h)
        return pygame.transform.smoothscale(canvas.subsurface(view), WINDOW)


def main():
    pygame.init()
    screen = pygame.display.set_mode(WINDOW, pygame.SCALED | pygame.RESIZABLE)
    pygame.display.set_caption(
        "Text Eye  |  Space pause  B blink  Z zoom  C colour  R restart  S screenshot  Esc quit")
    eye, clock = Eye(), pygame.time.Clock()
    t, paused, zooming, zoom, palette, blinked = 0.0, False, True, 1.0, 0, -9.0
    while True:
        screen.blit(eye.frame(t, min(lids(t), openness(t - blinked)), zoom, palette), (0, 0))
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
            elif event.key == pygame.K_b:
                blinked = t
            elif event.key == pygame.K_z:
                zooming = not zooming
            elif event.key == pygame.K_c:
                palette = (palette + 1) % len(PALETTES)
            elif event.key == pygame.K_r:
                t, paused, zoom, blinked, step = 0.0, False, 1.0, -9.0, 0.0
            elif event.key == pygame.K_s:
                name = f"eye-{datetime.now():%Y%m%d-%H%M%S-%f}.png"
                pygame.image.save(screen, name)
                print("saved", name)
        if not paused:
            t += step
            # glide, so switching the zoom on or off does not jump
            zoom += ((auto_zoom(t) if zooming else 1.0) - zoom) * min(1, 4 * step)


def check():
    """Self-check: uv run eye.py --check"""
    pygame.init()
    pygame.display.set_mode(WINDOW)
    eye = Eye()
    assert len(QUOTES) == 21
    assert lids(0) == 0 and lids(WAKE_TIME) == 1
    assert openness(BLINK_TIME / 2) == 0 and openness(0) == openness(BLINK_TIME) == openness(-1) == 1

    def middle(**options):
        return pygame.surfarray.array3d(eye.frame(10, **options)).astype(int)[350:650, 160:460]

    opened, closed = middle(), middle(opening=0.0)
    assert opened[140:160, 140:160].max() == 0, "pupil is not empty"
    teal = lambda image: ((image[..., 1] > 120) & (image[..., 0] < 100)).sum()
    assert teal(opened) > 500 and teal(closed) == 0, "the lid does not cover the iris"

    for _, line, _ in eye.rings:
        assert line["x"].max() < line["length"], "a ring overlaps itself"
    everything = " ".join("".join(line["pieces"]) for _, line, _ in eye.rings)
    missing = [q for q in QUOTES if q.replace(" ", "") not in everything]
    assert not missing, f"not complete in the iris: {missing}"
    print("ok")


if __name__ == "__main__":
    check() if "--check" in sys.argv else main()
