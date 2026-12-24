#!/bin/sh
# Runs in the container: serves the video on port 8080 and renders it again
# whenever spiral.py changes.
python -m http.server 8080 --directory /out &
while true; do
  if [ ! -e /out/.done ] || [ /src/spiral.py -nt /out/.done ]; then
    echo "rendering"
    touch -r /src/spiral.py /tmp/version
    rm -rf /tmp/media
    python /src/spiral.py \
      && manim render --progress_bar none --media_dir /tmp/media -o prime-spiral.mp4 /src/spiral.py PrimeSpiral \
      && find /tmp/media -name prime-spiral.mp4 -exec mv {} /out/ \; \
      && echo "ready: prime-spiral.mp4" \
      || echo "render failed, waiting for a change to spiral.py"
    # only now: a container killed half way must start over
    touch -r /tmp/version /out/.done
  fi
  sleep 2
done
