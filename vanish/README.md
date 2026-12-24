# Vanish

Your webcam, with you taken out of it. The page first learns the empty room, then paints that
room over anything that differs from it, which is you. As you move, clones follow you: dark
shadows, or faded copies of you from a moment ago.

Open `index.html` in Chrome or Firefox and press **Start camera**. Step out of the picture for
the count of three while it learns the room, then walk back in.

- Keep the camera still and the light steady. Anything that changes vanishes too, a TV included.
- If parts of the room vanish, lower **Sensitivity**; if parts of you stay, raise it.
- **Retake the empty room** after you move the camera or the light changes.

The video never leaves the browser. Plain HTML, CSS and JavaScript, no libraries: the mask is
the colour difference from the empty room, worked out on 8×8 blocks, blurred and grown a
little; the canvas then paints the room through it.

Self-check, with a made-up camera instead of yours: open `index.html?check`; the tab title
becomes `ok`.
