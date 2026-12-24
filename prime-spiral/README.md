# Prime spiral

A vertical video about a famous pattern. Put number *n* at distance *n*, turned by *n* radians,
keep only the primes, and zoom out: spiral arms appear, then straight rays. The second half shows
why, and it is less mysterious than it looks:

- 44 radians is 7.003 full turns, so every 44th number lands on the same arm. *All* whole numbers
  form 44 arms, prime or not.
- 24 of those arms hold only multiples of 2 or 11, so primes (except 2 and 11) cannot be there.
- The other 20 arms are the spiral. Further out, 710 radians (113.00001 turns) does the same and
  makes the rays.

## Render it

With the full version of Anastasis (the public GitHub version reads `compose.json`, not
`anastasis.json`), from this folder:

```
anastasis up
anastasis logs prime-spiral -follow
```

The service renders the video, serves it at `http://localhost:8010/prime-spiral.mp4`, and renders
again whenever `spiral.py` changes. One render takes about 20 minutes on two cores. Stop it with `anastasis down prime-spiral --volumes`.

Without it, install [manim](https://docs.manim.community) and run
`manim render spiral.py PrimeSpiral`.

`python spiral.py` checks every number the video shows.
