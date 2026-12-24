# Flowers

A lily drawn by code. It grows as a glowing wireframe, opens its flowers, then colour sweeps up
from the ground. At the end one petal falls. Every surface is computed from formulas; there are no
3D models, images or recordings.

Needs [uv](https://docs.astral.sh/uv/) and a graphics driver with OpenGL 3.3:

```
uv run lily.py                    # live, in a window
uv run lily.py --video lily.mp4   # 28 seconds, 1080x1920, with music (needs ffmpeg)
```

| Key | Action |
|---|---|
| Space | pause or continue |
| R | restart |
| S | save a screenshot in the current folder |
| Esc | quit |

`music.py` makes the music: simulated plucked strings in a Japanese scale, note by note.
`uv run lily.py --check` runs the self-check.

The lines are from Miyamoto Musashi's *Dokkōdō* (1645); see [text-eye](../text-eye) for the source
and the translation.
