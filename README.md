# HTML Games

Single-file, dependency-free HTML5 canvas games. No build step, no network, no assets — open and play.

## Games

- **Neon Asteroids** (`asteroids/`) — vector arcade shooter: inertia physics with friction, screen wrap, hyperspace, UFO saucers, escalating waves, WebAudio SFX. Keyboard + touch (virtual joystick: drag the left half to aim and thrust; PWA-ready for iOS Home Screen app mode).

More games (Tetris, Breakout) will land here once their mobile builds are polished.

## Run locally

Open `asteroids/index.html` directly in a browser, or serve the folder:

```sh
python3 -m http.server 8765
```

then visit <http://localhost:8765/>.

## Play on a phone

- **Android:** open the hosted URL in Chrome.
- **iPhone:** open the hosted URL in Safari → Share → **Add to Home Screen** for a chromeless app-mode launch.

## Controls (Asteroids)

← → / A D rotate · ↑ / W thrust · Space fire · H or Shift hyperspace · Ctrl / Z fine-aim · P pause (resume/restart/quit) · M mute · F fullscreen · touch: drag left half = joystick, FIRE / HYP / pause buttons.

## Notes

Each game is one self-contained HTML file — safe to share as-is; everything runs client-side, high scores live in the player's own browser (localStorage).
