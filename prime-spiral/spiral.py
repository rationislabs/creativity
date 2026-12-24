"""Why primes form spirals: a vertical manim video.

anastasis.json renders it. By hand: manim render spiral.py PrimeSpiral
The numbers used on screen are checked by: python spiral.py
"""

import numpy as np
from manim import *

config.pixel_width, config.pixel_height = 1080, 1920
config.frame_width, config.frame_height = 9, 16
config.frame_rate = 30
config.background_color = BLACK

PRIME, PLAIN = ManimColor("#ffd166"), ManimColor("#5b76a8")
EVEN, ELEVEN = ManimColor("#e4572e"), ManimColor("#b96bff")
TOP = 6.7  # height of the captions

LIMIT = 820_000
FAR = 700_000  # number at the top edge when the rays show
NUMBERS = np.arange(LIMIT)
# number n sits at distance n, turned by n radians
SPIRAL = np.stack([NUMBERS * np.cos(NUMBERS), NUMBERS * np.sin(NUMBERS), 0 * NUMBERS], axis=1)


def sieve(limit):
    prime = np.ones(limit, bool)
    prime[:2] = False
    for n in range(2, int(limit**0.5) + 1):
        if prime[n]:
            prime[n * n::n] = False
    return prime


IS_PRIME = sieve(LIMIT)


class Cloud:
    """A group of numbers on the spiral, with one colour and one brightness."""

    def __init__(self, numbers, colour, size=1.0):
        self.numbers, self.colour, self.size = numbers, colour, size
        self.light = ValueTracker(0)  # 0 hidden, 1 full brightness


class Sky(ImageMobject):
    """All clouds, painted as round glowing dots. manim's own point clouds are square."""

    def __init__(self, view):
        w, h = config.pixel_width, config.pixel_height
        super().__init__(np.zeros((h, w, 4), np.uint8))
        self.set_resampling_algorithm(RESAMPLING_ALGORITHMS["nearest"])
        self.height = config.frame_height
        self.view, self.clouds = view, []
        self.add_updater(Sky.paint)

    def paint(self):
        h, w = self.pixel_array.shape[:2]
        scale = unit(self.view) * h / config.frame_height
        # large dots when close, tiny ones when far away
        radius = np.interp(self.view.get_value(), [1.7, 3.2, 5, 5.85], [7, 4.5, 1.6, 0.65])
        image = np.zeros((h * w, 3))
        for cloud in self.clouds:
            light, r = cloud.light.get_value(), radius * cloud.size
            if light < 0.01:
                continue
            points = SPIRAL[cloud.numbers[cloud.numbers * scale < np.hypot(w, h) / 2 + 20]] * scale
            x, y = w / 2 + points[:, 0, None], h / 2 - points[:, 1, None]
            reach = np.arange(-np.ceil(2 * r), np.ceil(2 * r) + 1)
            dx, dy = (grid.ravel() for grid in np.meshgrid(reach, reach))
            px, py = np.rint(x) + dx, np.rint(y) + dy
            away = np.hypot(px - x, py - y)
            ink = np.clip(r + 0.5 - away, 0, 1) + 0.25 * np.exp(-(away / r) ** 2)
            ok = (px >= 0) & (px < w) & (py >= 0) & (py < h)
            spot = (py[ok] * w + px[ok]).astype(int)
            ink = np.minimum(np.bincount(spot, ink[ok], h * w), 1) * light
            image += ink[:, None] * cloud.colour.to_rgb()
        self.pixel_array[..., :3] = (np.minimum(image, 1) * 255).reshape(h, w, 3)
        self.pixel_array[..., 3] = 255


def unit(view):
    """Screen size of 1. The tracker holds log10 of the number at the top edge."""
    return 8 / 10 ** view.get_value()


def walk(start, end, scale):
    """The spiral itself, from one number to another."""
    return ParametricFunction(
        lambda n: np.array([n * np.cos(n), n * np.sin(n), 0]) * scale,
        t_range=[start, max(end, start + 0.01), 0.1], color=WHITE, stroke_width=3)


class PrimeSpiral(Scene):
    caption = None

    def say(self, *lines, colour=WHITE, wait=0.0, also=()):
        """Replace the caption at the top, together with other animations."""
        text = VGroup(*[Text(line, font="Noto Sans", font_size=40, color=colour) for line in lines]).arrange(DOWN, buff=0.22)
        if text.width > 8.2:
            text.scale_to_fit_width(8.2)
        text.move_to(UP * TOP)
        new = VGroup(BackgroundRectangle(text, color=BLACK, fill_opacity=0.85, buff=0.25), text)
        new.set_z_index(10)
        if self.caption:
            self.play(FadeOut(self.caption), run_time=0.25)
        self.play(FadeIn(new), *also, run_time=0.7)
        self.caption = new
        if wait:
            self.wait(wait)

    def construct(self):
        self.number_line()
        self.zoom_out()
        self.explain()

    def number_line(self):
        last = 28
        wind = ValueTracker(0)  # 0 straight line, 1 spiral

        def place(n):
            w = wind.get_value()
            angle = PI / 2 + w * (n - PI / 2)
            return np.array([np.cos(angle), np.sin(angle), 0]) * n * interpolate(0.42, 0.15, w) \
                + DOWN * interpolate(6.2, 0, w)

        line = always_redraw(lambda: ParametricFunction(
            place, t_range=[0, last + 0.5, 0.1], color=PLAIN, stroke_width=2))
        dots, labels = {}, {}
        for n in range(1, last + 1):
            colour = PRIME if IS_PRIME[n] else PLAIN
            dots[n] = Dot(radius=0.07 if IS_PRIME[n] else 0.045, color=PLAIN)
            dots[n].add_updater(lambda m, n=n: m.move_to(place(n)))
            labels[n] = Text(str(n), font="Noto Sans", font_size=22, color=colour)
            labels[n].add_updater(lambda m, n=n: m.move_to(place(n) + RIGHT * 0.32))

        everything = VGroup(*dots.values(), *labels.values())
        for mob in everything:
            mob.update()
        self.play(Create(line), run_time=1)
        self.say("Whole numbers on a line.", also=[FadeIn(everything, lag_ratio=0.03)], wait=0.8)

        primes = [n for n in range(1, last + 1) if IS_PRIME[n]]
        self.say("The primes look random.", also=[dots[n].animate.set_color(PRIME) for n in primes])
        arcs = VGroup(*[
            ArcBetweenPoints(place(a), place(b), angle=PI, color=PRIME, stroke_width=3)
            for a, b in zip(primes, primes[1:])])
        self.play(LaggedStart(*[Create(arc) for arc in arcs], lag_ratio=0.35), run_time=3)
        self.wait(0.8)

        self.say("Now wind up the line:", "number n is turned by n radians.", also=[FadeOut(arcs)])
        self.play(wind.animate.set_value(1), run_time=3.5, rate_func=smooth)
        self.wait(0.6)

        # hand over to the fast point clouds; the scale matches: 8 / 0.15
        self.view = ValueTracker(np.log10(8 / 0.15))
        survivor = (NUMBERS % 2 > 0) & (NUMBERS % 11 > 0)
        groups = {
            "even": (NUMBERS % 2 == 0, EVEN), "eleven": (NUMBERS % 22 == 11, ELEVEN), "rest": (survivor, PLAIN)}
        near = NUMBERS < 2000  # only ever shown close up
        self.others = {key: Cloud(NUMBERS[mask & ~IS_PRIME & near], PLAIN)
                       for key, (mask, _) in groups.items()}
        self.lit = {key: colour for key, (_, colour) in groups.items()}
        self.primes = Cloud(NUMBERS[IS_PRIME], PRIME, size=1.15)
        self.sky = Sky(self.view)
        self.sky.clouds = [*self.others.values(), self.primes]
        self.sky.set_z_index(-1)
        self.add(self.sky)
        self.say("Keep only the primes.", also=[
            FadeOut(line), FadeOut(everything), self.primes.light.animate.set_value(1)])

    def zoom(self, top_number, run_time):
        self.play(self.view.animate.set_value(np.log10(top_number)), run_time=run_time, rate_func=smooth)

    def zoom_out(self):
        self.say("Zoom out.")
        self.zoom(2600, 6)
        self.say("Spiral arms.", wait=1.2)
        self.zoom(FAR, 7)
        self.say("And then straight rays.", wait=1.4)
        self.say("A hidden order in the primes?", colour=PRIME, wait=1.6)

    def explain(self):
        self.say("Not quite. Go back in,", "and show every whole number.")
        self.zoom(330, 4)
        others = [cloud.light for cloud in self.others.values()]
        self.play(*[light.animate.set_value(0.75) for light in others], run_time=1)

        # 44 steps along the spiral lead back to the same direction
        start, scale = 111, unit(self.view)
        step = ValueTracker(start)
        path = always_redraw(lambda: walk(start, step.get_value(), scale))
        head = always_redraw(lambda: Dot(path.get_end(), radius=0.13, color=WHITE))
        home = Dot(SPIRAL[start] * scale, radius=0.13, color=WHITE)
        self.say("Count 44 numbers further:", also=[FadeIn(home), *[
            light.animate.set_value(0.35) for light in [*others, self.primes.light]]])
        self.add(path, head)
        self.play(step.animate.set_value(start + 44), run_time=4, rate_func=smooth)
        self.say("44 radians = 7.003 turns.", "You land almost in the same direction.", wait=2.6)

        arm = Cloud(np.arange(start % 44, 2000, 44), WHITE, size=1.5)
        self.sky.clouds.append(arm)
        self.say("So every 44th number", "sits on the same arm.", also=[
            FadeOut(path), FadeOut(head), FadeOut(home), arm.light.animate.set_value(1)])
        self.zoom(1500, 3.5)
        self.wait(0.6)
        self.say("All whole numbers: 44 arms.", also=[
            arm.light.animate.set_value(0), self.primes.light.animate.set_value(0.8),
            *[light.animate.set_value(0.8) for light in others]], wait=1.8)

        for key, lines in {
            "even": ("22 arms hold only even numbers.", "No primes there, except 2."),
            "eleven": ("2 more hold only multiples of 11.", "No primes there, except 11."),
        }.items():
            cloud = self.others[key]
            cloud.colour = self.lit[key]
            self.say(*lines, also=[cloud.light.animate.set_value(1)], wait=1.6)
            self.play(cloud.light.animate.set_value(0), run_time=1)
        self.say("20 arms are left,", "and the primes share them.", also=[
            self.primes.light.animate.set_value(1)], wait=1.6)
        self.play(self.others["rest"].light.animate.set_value(0), run_time=1.5)
        self.wait(0.8)

        self.say("Far out it is 710 instead of 44:", "710 radians = 113.00001 turns.")
        self.zoom(FAR, 5)
        self.wait(1)
        self.say("The spiral comes from the circle.", "The primes just leave gaps.", colour=PRIME, wait=3.5)
        self.play(FadeOut(self.caption), self.primes.light.animate.set_value(0), run_time=1.5)


def check():
    """Check every claim the video makes."""
    assert round(44 / (2 * np.pi), 3) == 7.003
    assert round(710 / (2 * np.pi), 5) == 113.00001
    primes = NUMBERS[IS_PRIME]
    arms = set((primes[(primes != 2) & (primes != 11)] % 44).tolist())
    assert len(arms) == 20 and all(a % 2 and a % 11 for a in arms)
    assert len([a for a in range(44) if a % 2 == 0]) == 22
    assert len([a for a in range(44) if a % 2 and a % 11 == 0]) == 2
    assert IS_PRIME[:100_000].sum() == 9592
    print("ok")


if __name__ == "__main__":
    check()
