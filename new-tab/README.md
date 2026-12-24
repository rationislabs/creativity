# New tab

A Chrome new tab page with animals drawn in characters: butterflies, koi, birds, cats,
fireflies, jellyfish and spiders. It also shows a clock, a greeting, a line from Musashi's
Dokkōdō that changes each day, and a search box. Pick an animal with the buttons at the bottom;
the page remembers it.

The animals notice the pointer. Butterflies circle it, koi dart away, cats walk over to it,
fireflies drift towards it, and spiders climb up their thread when it comes below them.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder.
3. Open a new tab.

The search box uses your browser's own search engine. Nothing is sent anywhere else, and the
page loads nothing from the network. You can also open `newtab.html` as a plain file; its
search then goes to DuckDuckGo.

Plain HTML, CSS and JavaScript, no libraries. Each animal in `animals.js` makes its creatures,
moves them one step at a time and draws them as lines of text.

Self-check: open `newtab.html?check`. It runs every animal for a minute without drawing it and
checks that none strays. The tab title becomes `ok`.
