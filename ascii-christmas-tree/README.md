# ASCII Christmas tree

A 3D Christmas tree made of characters. It grows from the ground up, gets its garland, baubles,
lights, star and presents in about 15 seconds, then keeps spinning in the snow.

Needs [uv](https://docs.astral.sh/uv/). It fetches Python 3.14, numpy and pygame-ce by itself:

```
uv run tree.py
```

| Key | Action |
|---|---|
| Space | pause or continue |
| R | restart |
| S | save a screenshot in the current folder |
| Esc | quit |

Change `MESSAGE` at the top of `tree.py` for your own text. `uv run tree.py --check` runs the
self-check.
