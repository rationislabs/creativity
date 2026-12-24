# /// script
# requires-python = "==3.14.*"
# dependencies = ["moderngl>=5.12", "numpy>=2.3", "pygame-ce>=2.5.6"]
# ///
"""A lily that grows as a wireframe, blooms and fills with colour.

Window: uv run lily.py        Video with music: uv run lily.py --video lily.mp4
"""

import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

import moderngl
import numpy as np
import pygame

import music

FPS, LENGTH = 30, 28  # length of the video in seconds
VIDEO_SIZE, WINDOW = (1080, 1920), (405, 720)
PETAL, GREEN, FILAMENT, ANTHER = range(4)  # what a surface is made of, for the shader
COLOUR_TIME = (13.5, 17.5)  # the colour sweeps from the ground to the top
FALL = 20.5  # one petal lets go

# From Musashi's Dokkodo (1645), translated for this repo, see ../text-eye
TITLE, SIGNATURE = "L I L I U M", "Miyamoto Musashi, 1645"
QUOTES = [
    (1.0, 7.0, "I do not turn from the way of the ages."),
    (8.0, 14.0, "In good or ill I envy no one."),
    (19.0, 99.0, "On no road do I grieve at parting."),
]

STEM_TOP = 2.35
# direction around the stem, height of the flower's axis, final opening, time it starts to open
FLOWERS = [(0.5, 0.25, 1.0, 8.0), (2.55, 0.10, 1.0, 9.0), (4.5, 0.35, 0.92, 10.0),
           (1.6, 1.15, 0.03, 11.0), (3.7, 1.00, 0.0, 11.0)]
LEAVES = 17


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def integral(f):
    """Running integral along the second axis, for a parameter from 0 to 1."""
    steps = (f[:, 1:] + f[:, :-1]) / 2 / (f.shape[1] - 1)
    return np.concatenate([np.zeros_like(f[:, :1]), np.cumsum(steps, axis=1)], axis=1)


def blade(base, axis, out, length, width, lean, wrap, ruffle, across=13):
    """Petals and leaves: M strips that start at `base` and lean away from `axis` towards `out`.

    lean (M, N) is the angle from the axis at each step along the strip, width (M, N) half its
    width. A small `wrap` rolls the strip around the axis, as in a closed bud.
    """
    v = np.linspace(-1, 1, across)
    up, away = length[:, None] * integral(np.cos(lean)), 0.03 + length[:, None] * integral(np.sin(lean))
    radius = np.maximum(away, 0.02) + wrap[:, None]
    turn = width[..., None] * v / radius[..., None]
    side = np.cross(axis, out)
    u = np.linspace(0, 1, lean.shape[1])[None, :, None]
    bump = 0.018 * np.exp(-((v / 0.13) ** 2)) * length[:, None, None] * np.sin(np.pi * u)
    bump = bump + (ruffle[:, None, None] * np.abs(v) ** 3 * np.sin(u * 17 + v * 2 + np.arange(len(base))[:, None, None])
                   * np.sin(np.pi * u))
    outward = away[..., None] - radius[..., None] * (1 - np.cos(turn)) + bump * np.cos(lean)[..., None]
    upward = up[..., None] - bump * np.sin(lean)[..., None]
    sideways = radius[..., None] * np.sin(turn)
    return (base[:, None, None] + upward[..., None] * axis[:, None, None] + outward[..., None] * out[:, None, None]
            + sideways[..., None] * side[:, None, None])


def tube(path, radius, around=9):
    """M round tubes along paths (M, N, 3) with radius (M, N)."""
    along = unit(np.gradient(path, axis=1) + 1e-9)
    first = unit(np.cross(along, [0.31, 0.12, 0.94]))
    second = np.cross(along, first)
    angle = np.linspace(0, 2 * np.pi, around)[:, None]
    ring = np.cos(angle) * first[:, :, None] + np.sin(angle) * second[:, :, None]
    return path[:, :, None] + radius[..., None, None] * ring


def stem_point(h):
    """The stem is slightly curved. h is 0 at the ground and 1 at the top."""
    h = np.asarray(h, float)
    return np.stack([0.10 * np.sin(h * 2.6), h * STEM_TOP, 0.07 * np.sin(h * 3.4 + 1) - 0.059], axis=-1)


def plant(t):
    """All surfaces at time t: a list of (points (M, N, K, 3), material, openness (M,))."""
    parts = []
    grown = smooth(t / 4.5)
    h = np.linspace(0, 1, 40)[None] * grown
    parts.append((tube(stem_point(h), 0.035 - 0.012 * h), GREEN, np.ones(1)))

    # leaves, from the bottom up, shorter near the top
    i = np.arange(LEAVES)
    at = 0.10 + 0.82 * i / (LEAVES - 1)
    grow = smooth((t - 0.6 - at * 3.6) / 2.2)
    azimuth = i * 2.39996
    out = np.stack([np.cos(azimuth), 0 * azimuth, np.sin(azimuth)], axis=1)
    u = np.linspace(0, 1, 22)[None]
    size = (0.95 - 0.45 * at) * grow
    lean = 0.45 + (1.25 + 0.3 * np.sin(i * 1.7))[:, None] * u**1.2
    width = 0.115 * size[:, None] * np.sin(np.pi * u**0.7) ** 0.9
    up = np.tile([0.0, 1, 0], (LEAVES, 1))
    parts.append((blade(stem_point(at * np.minimum(grown / at, 1)), up, out, size, width, lean,
                        np.full(LEAVES, 0.22), 0.015 * size, across=7), GREEN, np.ones(LEAVES)))

    # flower stalks
    azimuth, rise, most, start = np.array(FLOWERS).T
    grow = smooth((t - 3.8 - 0.25 * np.arange(len(FLOWERS))) / 2)
    axis = np.stack([np.cos(azimuth) * np.cos(rise), np.sin(rise), np.sin(azimuth) * np.cos(rise)], axis=1)
    level = np.array([0.90, 0.95, 1.0, 1.0, 0.97]) * grown
    root = stem_point(level)
    middle = root + 0.30 * unit(axis + [0, 1.2, 0])
    end = middle + 0.27 * axis
    s = (np.linspace(0, 1, 14)[None] * grow[:, None])[..., None]
    path = (1 - s) ** 2 * root[:, None] + 2 * s * (1 - s) * middle[:, None] + s**2 * end[:, None]
    parts.append((tube(path, np.full(path.shape[:2], 0.02)), GREEN, np.ones(len(FLOWERS))))
    base = path[:, -1]

    # petals: an outer ring of three narrow ones, an inner ring of three wide ones
    count = len(FLOWERS)
    size = np.repeat(smooth((t - 4.6 - 0.25 * np.arange(count)) / 3), 6)
    opened = np.repeat(most * smooth((t - start) / 4.5), 6)
    inner = np.tile([0, 1], 3 * count)
    angle = np.tile(np.arange(6) * np.pi / 3, count) + np.repeat(np.arange(count) * 0.7, 6)
    axis6, base6 = np.repeat(axis, 6, axis=0), np.repeat(base, 6, axis=0)
    first = unit(np.cross(axis6, [0.1, 1, 0.2]))
    out = np.cos(angle)[:, None] * first + np.sin(angle)[:, None] * np.cross(axis6, first)
    u = np.linspace(0, 1, 30)[None]
    closed, wide = 0.36 - 0.84 * u, 0.22 + (2.35 - 0.3 * inner)[:, None] * u**1.5
    lean = closed + (wide - closed) * opened[:, None]
    full = (0.20 + 0.09 * inner)[:, None] * (u + 0.02) ** 0.55 * (1 - u) ** 0.62 * 1.75
    tight = np.minimum(full, 0.11 * np.sin(np.pi * u**0.85) ** 0.55)
    width = (tight + (full - tight) * smooth(opened * 1.3)[:, None]) * size[:, None]
    petals = blade(base6 + 0.004 * (1 - inner)[:, None] * out, axis6, out, 1.08 * size, width, lean,
                   0.004 + 0.9 * opened**2, 0.05 * opened * size)
    drop = max(t - FALL, 0)
    if drop:
        petals[FALLING] = fall(petals[FALLING], drop)
    parts.append((petals, PETAL, opened))

    # stamens and the pistil, hidden until the flower opens
    show = np.repeat(smooth(most * (t - start - 1) / 3), 7)
    centre = np.tile(np.arange(7) == 6, count)
    angle = np.tile(np.arange(7) * np.pi / 3 + 0.5, count) + np.repeat(np.arange(count) * 0.7, 7)
    axis7, base7 = np.repeat(axis, 7, axis=0), np.repeat(base, 7, axis=0)
    first = unit(np.cross(axis7, [0.1, 1, 0.2]))
    out = np.cos(angle)[:, None] * first + np.sin(angle)[:, None] * np.cross(axis7, first)
    u = np.linspace(0, 1, 14)[None]
    lean = np.where(centre, 0.04, 0.20)[:, None] + np.where(centre, 0.10, 0.45)[:, None] * u**2
    reach = (np.where(centre, 0.92, 0.78) * show)[:, None]
    path = (base7[:, None] + (reach * integral(np.cos(lean)))[..., None] * axis7[:, None]
            + (reach * integral(np.sin(lean)))[..., None] * out[:, None])
    swell = np.where(centre[:, None], 0.013 + 0.022 * smooth((u - 0.9) * 10), 0.008)
    parts.append((tube(path, swell * show[:, None], around=7), FILAMENT, np.ones(len(show))))
    tip, long = path[~centre, -1], np.cross(axis7, out)[~centre]
    s = np.linspace(-1, 1, 9)[None, :, None]
    rod = tip[:, None] + 0.085 * show[~centre, None, None] * (s * long[:, None] - 0.25 * s**2 * axis7[~centre, None])
    thick = 0.024 * np.sqrt(np.clip(1.02 - s[..., 0] ** 2, 0, 1)) * show[~centre, None]
    parts.append((tube(rod, thick, around=7), ANTHER, np.ones(len(tip))))
    return parts


FALLING = 2  # this petal of the first flower lets go


def fall(petal, seconds):
    """Let one petal (N, K, 3) sink, sway and turn."""
    ease = smooth(seconds / 1.5) * seconds
    a, b = 0.9 * np.sin(1.3 * seconds) * min(seconds, 1), 0.55 * ease
    roll = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    turn = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    centre = petal.mean(axis=(0, 1))
    drift = np.array([0.30 * np.sin(1.3 * seconds), -0.24 * ease, 0.10 * ease])
    return (petal - centre) @ (roll @ turn).T + centre + drift


SOLID = """
#version 330
in vec3 point; in vec3 normal; in vec3 skin; in float opened;
uniform vec3 eye; uniform float level;
out vec4 colour;

float noise(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 petal(float u, float v) {
    vec3 c = vec3(0.98, 0.94, 0.95);
    float blush = exp(-v * v / 0.16) * smoothstep(0.03, 0.28, u) * (1.0 - smoothstep(0.55, 1.0, u));
    c = mix(c, vec3(0.88, 0.25, 0.47), 0.85 * blush);
    c = mix(c, vec3(0.62, 0.05, 0.24), 0.7 * exp(-v * v / 0.0022) * (1.0 - u));
    // freckles near the throat
    vec2 cell = vec2(u * 27.0, v * 7.0), id = floor(cell);
    vec2 shift = vec2(noise(id), noise(id + 7.0)) - 0.5;
    float freckle = smoothstep(0.27, 0.15, length(fract(cell) - 0.5 - 0.6 * shift)) * step(0.42, noise(id + 3.0));
    freckle *= smoothstep(0.10, 0.20, u) * smoothstep(0.64, 0.40, u) * smoothstep(0.85, 0.55, abs(v));
    c = mix(c, vec3(0.45, 0.02, 0.14), freckle);
    c = mix(vec3(0.60, 0.74, 0.34), c, smoothstep(0.0, 0.17, u));
    vec3 bud = mix(vec3(0.52, 0.66, 0.36), vec3(0.90, 0.62, 0.66), smoothstep(0.05, 0.6, u));
    return mix(bud, c, smoothstep(0.05, 0.5, opened));
}

void main() {
    if (point.y > level) discard;
    float u = skin.x, v = skin.y;
    int kind = int(skin.z + 0.5);
    vec3 base;
    if (kind == 0) base = petal(u, v);
    else if (kind == 1) base = mix(vec3(0.10, 0.36, 0.12), vec3(0.24, 0.54, 0.18), 0.5 + 0.5 * sin(v * 24.0))
                               * (1.0 - 0.25 * exp(-v * v / 0.004));
    else if (kind == 2) base = vec3(0.80, 0.90, 0.62);
    else base = vec3(0.62, 0.24, 0.07) * (0.8 + 0.4 * noise(floor(vec2(u, v) * 40.0)));
    base = pow(base, vec3(2.2));

    vec3 view = normalize(eye - point), n = normalize(normal);
    if (dot(n, view) < 0.0) n = -n;
    vec3 key = normalize(vec3(-0.5, 0.9, 0.7)), rim = normalize(vec3(0.8, 0.3, -0.8));
    float front = max(dot(n, key) * 0.8 + 0.2, 0.0);
    float through = max(dot(-n, key), 0.0) * (kind == 0 ? 0.55 : 0.30);  // light shining through
    vec3 lit = base * (0.10 + 0.95 * front + through) + base * vec3(0.5, 0.6, 1.0) * 0.45 * max(dot(n, rim), 0.0);
    lit += 0.10 * pow(max(dot(n, normalize(key + view)), 0.0), 30.0);
    lit += base * 0.35 * pow(1.0 - max(dot(n, view), 0.0), 3.0);
    lit += vec3(1.0, 0.75, 0.35) * exp(-(level - point.y) * 22.0);  // the glowing edge of the sweep
    colour = vec4(pow(lit / (lit * 0.25 + 0.85), vec3(1.0 / 2.2)), 1.0);
}
"""

WIRE = """
#version 330
in vec3 point; in vec3 normal; in vec3 skin; in float opened;
uniform vec3 eye; uniform float level;
out vec4 colour;
void main() {
    if (point.y < level) discard;
    int kind = int(skin.z + 0.5);
    vec3 c = kind == 0 ? vec3(1.0, 0.42, 0.68) : kind == 1 ? vec3(0.20, 0.85, 0.45)
           : kind == 2 ? vec3(0.8, 1.0, 0.6) : vec3(1.0, 0.6, 0.25);
    float near = clamp(1.6 - 0.5 * (distance(eye, point) - 6.6), 0.25, 1.0);
    colour = vec4(c * near, 0.34);
}
"""

SURFACE = """
#version 330
uniform mat4 camera;
in vec3 in_point; in vec3 in_normal; in vec3 in_skin; in float in_opened;
out vec3 point; out vec3 normal; out vec3 skin; out float opened;
void main() {
    point = in_point; normal = in_normal; skin = in_skin; opened = in_opened;
    gl_Position = camera * vec4(in_point, 1.0);
}
"""

DUST = ("""
#version 330
uniform mat4 camera; uniform float size;
in vec3 in_point; in float in_light;
out float light;
void main() {
    gl_Position = camera * vec4(in_point, 1.0);
    gl_PointSize = size / gl_Position.w; light = in_light;
}
""", """
#version 330
in float light; out vec4 colour;
void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    colour = vec4(1.0, 0.82, 0.5, light * exp(-d * d * 5.0) * (1.0 - smoothstep(0.8, 1.0, d)));
}
""")

SCREEN = """
#version 330
in vec2 in_place; out vec2 uv;
void main() { uv = in_place * 0.5 + 0.5; gl_Position = vec4(in_place, 0.0, 1.0); }
"""

BACKGROUND = """
#version 330
in vec2 uv; out vec4 colour;
void main() {
    float d = length((uv - vec2(0.5, 0.52)) * vec2(0.9, 1.0));
    vec3 c = mix(vec3(0.050, 0.055, 0.105), vec3(0.008, 0.008, 0.018), smoothstep(0.0, 0.62, d));
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    colour = vec4(c + (grain - 0.5) / 255.0, 1.0);  // the grain hides banding
}
"""

TEXT = """
#version 330
uniform sampler2D page; uniform float light; in vec2 uv; out vec4 colour;
void main() { colour = texture(page, vec2(uv.x, 1.0 - uv.y)) * vec4(1.0, 1.0, 1.0, light); }
"""


class Scene:
    """Draws the plant at any time into an OpenGL framebuffer."""

    def __init__(self, gl, size):
        self.gl, self.size = gl, size
        samples = min(4, gl.max_samples)
        self.canvas = gl.framebuffer(gl.renderbuffer(size, 4, samples=samples),
                                     gl.depth_renderbuffer(size, samples=samples))
        self.flat = gl.framebuffer(gl.renderbuffer(size, 4))
        self.solid = gl.program(vertex_shader=SURFACE, fragment_shader=SOLID)
        self.wire = gl.program(vertex_shader=SURFACE, fragment_shader=WIRE)
        self.dust = gl.program(vertex_shader=DUST[0], fragment_shader=DUST[1])
        corners = gl.buffer(np.array([-1, -1, 1, -1, -1, 1, 1, 1], "f4"))
        self.back = gl.vertex_array(gl.program(vertex_shader=SCREEN, fragment_shader=BACKGROUND), corners, "in_place")
        self.text = gl.program(vertex_shader=SCREEN, fragment_shader=TEXT)
        self.page = gl.vertex_array(self.text, corners, "in_place")
        self.pages = {}

        # the shape of the grids never changes, only the points move
        triangles, lines, self.skin, start = [], [], [], 0
        for points, kind, _ in plant(0):
            m, n, k, _ = points.shape
            index = start + np.arange(m * n * k).reshape(m, n, k)
            a, b, c, d = index[:, :-1, :-1], index[:, 1:, :-1], index[:, :-1, 1:], index[:, 1:, 1:]
            triangles.append(np.stack([a, b, c, c, b, d], -1).ravel())
            lines += [np.stack([a, b], -1).ravel(), np.stack([a, c], -1).ravel()]
            u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, k), indexing="ij")
            skin = np.stack([u, v, np.full_like(u, kind)], -1)
            self.skin.append(np.broadcast_to(skin, (m, n, k, 3)).reshape(-1, 3))
            start += m * n * k
        self.vertices = gl.buffer(reserve=start * 10 * 4, dynamic=True)
        layout = [(self.vertices, "3f 3f 3f 1f", "in_point", "in_normal", "in_skin", "in_opened")]
        bare = [(self.vertices, "3f 12x 3f 4x", "in_point", "in_skin")]  # the wireframe needs less
        self.faces = gl.vertex_array(self.solid, layout, gl.buffer(np.concatenate(triangles).astype("i4")))
        self.edges = gl.vertex_array(self.wire, bare, gl.buffer(np.concatenate(lines).astype("i4")))
        self.specks = gl.buffer(reserve=140 * 4 * 4, dynamic=True)
        self.cloud = gl.vertex_array(self.dust, self.specks, "in_point", "in_light")
        self.speck = np.random.default_rng(5).random((140, 5))

    def camera(self, t):
        """Slow orbit around the plant. Returns the matrix and the position of the eye."""
        angle = 0.9 + 0.22 * t
        eye = np.array([7.6 * np.cos(angle), 2.35 + 0.35 * np.sin(0.2 * t), 7.6 * np.sin(angle)])
        target = np.array([0, 1.72, 0])
        forward = unit(target - eye)
        right = unit(np.cross(forward, [0, 1, 0]))
        up = np.cross(right, forward)
        view = np.eye(4)
        view[:3, :3] = [right, up, -forward]
        view[:3, 3] = -view[:3, :3] @ eye
        near, far, zoom = 1, 30, 2.72
        lens = np.zeros((4, 4))
        lens[0, 0], lens[1, 1] = zoom * self.size[1] / self.size[0], zoom
        lens[2, 2:], lens[3, 2] = [(near + far) / (near - far), 2 * near * far / (near - far)], -1
        return (lens @ view).T.astype("f4", order="C"), eye

    def write(self, lines, light):
        """Show text lines: (height from the top 0..1, text, size, colour)."""
        if light <= 0:
            return
        if lines not in self.pages:
            w, h = self.size
            page = pygame.Surface(self.size, pygame.SRCALPHA)
            for y, text, size, colour in lines:
                font = pygame.font.SysFont("notoserif,dejavuserif,georgia,timesnewroman", round(size * h / 1920))
                image = font.render(text, True, colour)
                page.blit(image, image.get_rect(center=(w // 2, round(y * h))))
            self.pages[lines] = self.gl.texture(self.size, 4, pygame.image.tobytes(page, "RGBA"))
        self.pages[lines].use()
        self.text["light"] = light
        self.page.render(moderngl.TRIANGLE_STRIP)

    def draw(self, t):
        gl = self.gl
        data = []
        for (points, _, opened), skin in zip(plant(t), self.skin, strict=True):
            normal = np.cross(np.gradient(points, axis=1), np.gradient(points, axis=2))
            normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-12)
            spread = np.broadcast_to(opened[:, None, None], points.shape[:3]).reshape(-1, 1)
            data.append(np.hstack([points.reshape(-1, 3), normal.reshape(-1, 3), skin, spread]))
        self.vertices.write(np.concatenate(data).astype("f4"))

        camera, eye = self.camera(t)
        level = -0.2 + 4.4 * smooth((t - COLOUR_TIME[0]) / (COLOUR_TIME[1] - COLOUR_TIME[0]))
        self.canvas.use()
        self.canvas.clear()
        gl.disable(moderngl.DEPTH_TEST | moderngl.BLEND)
        self.back.render(moderngl.TRIANGLE_STRIP)
        for program in (self.solid, self.wire):
            program["camera"].write(camera)
            program["eye"] = tuple(eye)
            program["level"] = level
        gl.enable(moderngl.DEPTH_TEST)
        self.faces.render(moderngl.TRIANGLES)
        gl.enable(moderngl.BLEND | moderngl.PROGRAM_POINT_SIZE)
        gl.blend_func = moderngl.SRC_ALPHA, moderngl.ONE  # lines add up and glow
        self.canvas.depth_mask = False
        self.edges.render(moderngl.LINES)

        x, y, z, speed, phase = self.speck.T
        height = (y * 4 + t * (0.03 + 0.06 * speed)) % 4
        light = (0.25 + 0.75 * speed) * (0.5 + 0.5 * np.sin(t * (0.5 + speed) + phase * 6.3)) * smooth((t - 6) / 6)
        specks = np.stack([3 * x - 1.5 + 0.1 * np.sin(t * 0.4 + phase * 9), height - 0.2, 3 * z - 1.5, light], 1)
        self.specks.write(specks.astype("f4"))
        self.dust["camera"].write(camera)
        self.dust["size"] = self.size[1] * 0.075
        self.cloud.render(moderngl.POINTS)
        self.canvas.depth_mask = True

        gl.disable(moderngl.DEPTH_TEST)
        gl.blend_func = moderngl.SRC_ALPHA, moderngl.ONE_MINUS_SRC_ALPHA
        self.write(((0.07, TITLE, 40, "#d9cfc4"),), float(smooth(t - 0.5)))
        for start, end, quote in QUOTES:
            light = float(min(smooth(t - start), smooth(end - t)))
            self.write(((0.905, quote, 46, "#f3ebe2"), (0.938, SIGNATURE, 27, "#9a9088")), light)
        gl.copy_framebuffer(self.flat, self.canvas)


def save_image(scene, name):
    pygame.image.save(pygame.transform.flip(
        pygame.image.frombytes(scene.flat.read(), scene.size, "RGB"), False, True), name)


def window():
    pygame.init()
    for key, value in ((pygame.GL_CONTEXT_MAJOR_VERSION, 3), (pygame.GL_CONTEXT_MINOR_VERSION, 3),
                       (pygame.GL_CONTEXT_PROFILE_MASK, pygame.GL_CONTEXT_PROFILE_CORE)):
        pygame.display.gl_set_attribute(key, value)
    pygame.display.set_mode(WINDOW, pygame.OPENGL | pygame.DOUBLEBUF)
    pygame.display.set_caption("Lily  |  Space pause  R restart  S screenshot  Esc quit")
    gl = moderngl.create_context()
    scene, clock = Scene(gl, WINDOW), pygame.time.Clock()
    t, paused = 0.0, False
    while True:
        scene.draw(t)
        gl.copy_framebuffer(gl.screen, scene.flat)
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
                name = f"lily-{datetime.now():%Y%m%d-%H%M%S-%f}.png"
                save_image(scene, name)
                print("saved", name)
        if not paused:
            t += step


def video(target):
    """Render without a window and hand the frames to ffmpeg."""
    pygame.font.init()
    scene = Scene(moderngl.create_context(standalone=True, backend="egl"), VIDEO_SIZE)
    with tempfile.TemporaryDirectory() as folder:
        sound = Path(folder) / "music.wav"
        music.save(sound, LENGTH)
        encoder = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
             "-s", f"{VIDEO_SIZE[0]}x{VIDEO_SIZE[1]}", "-r", str(FPS), "-i", "-", "-i", str(sound),
             "-vf", f"vflip,fade=in:0:15,fade=out:st={LENGTH - 1.5}:d=1.5", "-c:v", "libx264", "-crf", "19",
             "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", target],
            stdin=subprocess.PIPE)
        for i in range(LENGTH * FPS):
            scene.draw(i / FPS)
            encoder.stdin.write(scene.flat.read())
        encoder.stdin.close()
        if encoder.wait():
            sys.exit("ffmpeg failed")
    print("saved", target)


def check():
    """Self-check: uv run lily.py --check"""
    for t in (0, 3, 9, 14, 22, 600):
        for points, kind, _ in plant(t):
            assert np.isfinite(points).all(), (t, kind)
    tip = [plant(t)[3][0][0, -1, 6] for t in (7.9, 13)]
    assert np.linalg.norm(tip[1] - tip[0]) > 0.5, "the first flower does not open"
    heights = [plant(t)[3][0][FALLING][..., 1].mean() for t in (FALL, FALL + 4)]
    assert heights[0] - heights[1] > 0.8, "the petal does not fall"

    pygame.font.init()
    scene = Scene(moderngl.create_context(standalone=True, backend="egl"), (270, 480))

    def picture(t):
        scene.draw(t)
        return np.frombuffer(scene.flat.read(), np.uint8).reshape(480, 270, 3).astype(int)

    assert picture(0)[100:400].max() < 60, "something shows before the plant grows"
    assert (picture(18)[100:400].min(axis=2) > 150).sum() > 400, "no white petals after the colour sweep"
    assert (picture(18) == picture(18)).all()
    print("ok")


if __name__ == "__main__":
    if "--check" in sys.argv:
        check()
    elif "--video" in sys.argv:
        video(sys.argv[sys.argv.index("--video") + 1])
    else:
        window()
