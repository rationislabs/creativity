# Text eye

An eye made entirely of words: the 21 precepts of Miyamoto Musashi's *Dokkōdō* ("The Way of
Walking Alone"). It wakes up, looks around and blinks while the camera moves in and out. All 21
precepts can be read in the iris.

Needs [uv](https://docs.astral.sh/uv/). It fetches Python 3.14, numpy and pygame-ce by itself:

```
uv run eye.py
```

| Key | Action |
|---|---|
| Space | pause or continue |
| B | blink |
| Z | camera zoom on or off |
| C | next eye colour (teal, amber, violet) |
| R | restart |
| S | save a screenshot in the current folder |
| Esc | quit |

`uv run eye.py --check` runs the self-check.

## The text

Musashi wrote the *Dokkōdō* in 1645, a week before he died. The original is in the public domain;
the [Japanese text is on Wikisource](https://ja.wikisource.org/wiki/獨行道). The English lines are
a new translation made for this project, not a scholarly one. In precept 20 the
original word 名利 can mean "fame and gain"; here it is read as "honor", as is common.
