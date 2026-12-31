# HTML Games

Single-file, dependency-free HTML5 canvas games. No build step, no network, no assets — open and play.

## Games

- **Pac-Man — Neon** (`pacman/`) — maze chase: 4 ghosts with distinct AI (chaser / ambusher / flanker / shy), power pellets with frightened flash, ghost-chain scoring, lives + levels, tunnel wrap, WebAudio SFX. Keyboard (arrows/WASD) + touch swipe; PWA-ready.
- **Flappy — Neon** (`flappy/`) — endless flappy-bird clone: tap/space to flap, procedural neon pipes, shrinking gap + speed ramp, WebAudio SFX, localStorage best score. Keyboard + touch (tap anywhere; PWA-ready).
- **Doodle Jump — Neon** (`doodle-jump/`) — endless vertical climber: auto-bounce, procedural platforms (static/moving/fragile — one bounce then crumbles), springs, jetpack + shield pickups (shield lasts 6s), drifting spike monsters shot down with diagonal-upward shots (hold to keep firing) from the doodler's trunk, WebAudio SFX, localStorage best score. Mobile: tilt to steer when the motion API is available; otherwise a drag joystick (left 55% of screen) steers and holding the right 45% fires continuously — the HUD shows which mode is active and why. Laptop: arrows + hold Space. PWA-ready. Headless-verified (`sim.js`).
- **Neon Asteroids** (`asteroids/`) — vector arcade shooter: inertia physics with friction, screen wrap, hyperspace, UFO saucers, escalating waves, WebAudio SFX. Keyboard + touch (virtual joystick: drag the left half to aim and thrust; PWA-ready for iOS Home Screen app mode).
- **Tetris — Neon** (`tetris/`) — guideline Tetris: SRS wall kicks, 7-bag randomizer, hold, ghost piece, DAS/ARR, lock delay, procedural synthwave soundtrack. Keyboard + touch (on-screen control bar; PWA-ready, portrait app mode).
- **Breakout** (`breakout/`) — brick breaker with multi-hit bricks, particle bursts, level ramp, WebAudio SFX. Keyboard/mouse + touch (drag to move, lift to launch; PWA-ready).
- **Temple Run — Neon** (`temple-run/`) — 3D endless-runner clone (Three.js, inlined): **winding 3-lane track with auto-rounded turns**, jump / slide / air-dive, escalating speed ramp, difficulty-weighted obstacle patterns (hurdles, walls, **fire barriers** to slide under, beam+hurdle combos, slalom, zigzag, **chasm gaps & lane pits** sized to the arrival-speed jump arc), coin pickups, procedural synthwave music loop (M mutes all), gradient night sky with stars + moon, stylized humanoid runner with run/slide/jump animation, localStorage best score. Keyboard + touch swipe; PWA-ready. Headless-verified (`sim.js`, 31-assertion gate + `SIM_SEEDS` stress sweeps).

More games may land here as they get polished.

## Run locally

Open any game's `index.html` directly in a browser, or serve the folder:

```sh
python3 -m http.server 8765
```

then visit <http://localhost:8765/>.

## Play on a phone

- **Android:** open the hosted URL in Chrome.
- **iPhone:** open the hosted URL in Safari → Share → **Add to Home Screen** for a chromeless app-mode launch.

## Controls

**Pac-Man:** arrows / WASD move · swipe on touch · P pause · R restart · Q title · L list · F fullscreen · M mute.

**Flappy:** Space / ↑ / W / tap flap · P pause · R restart · Q title · M mute · F fullscreen · L back to game list · mouse double-click fullscreen · touch: ❚❚ button (top-right) pauses, tap anywhere to resume.

**Doodle Jump:** mobile — tilt to steer when iOS/Android grants motion access (open in Safari; home-screen webapps never prompt); when tilt is unavailable the game switches to drag-joystick steering (drag anywhere on the left 55% of the screen) + hold the right 45% to keep firing; the amber HUD line explains the mode; laptop — ← → / A D move, hold Space to fire · Space / ↑ / W / tap start · P pause · R restart · Q title · M mute · F fullscreen · L back to game list · mouse double-click fullscreen · ❚❚ button (top-right) pauses, tap anywhere to resume from pause.

**Asteroids:** ← → / A D rotate · ↑ / W thrust · Space fire · H or Shift hyperspace · Ctrl / Z fine-aim · P pause · Q title · M mute · F fullscreen · L back to game list · touch: drag left half = joystick, FIRE / HYP / pause buttons.

**Tetris:** ← → move · ↓ soft drop · Space hard drop · ↑ / X rotate CW · Z rotate CCW · C / Shift hold · M music · P pause · R restart · Q title · F fullscreen · L back to game list · touch: on-screen bar (◀ ▼ ▶ · ↺ ↻ · HOLD · DROP · pause · restart).

**Breakout:** mouse or ← → / A D move · Space / click launch · P pause · R restart · Q title · F fullscreen · L back to game list · touch: drag to move, lift finger to launch, ❚❚ button to pause.

**Temple Run:** ← → / A D switch lane · ↑ / W / Space jump · ↓ / S slide (hold in air to dive) · P pause · R restart · Q title · M mute · F fullscreen · L back to game list · touch: swipe ← → lane, swipe ↑ jump, swipe ↓ slide, ❚❚ button to pause, double-tap fullscreen.

## Notes

Each game is one self-contained HTML file — safe to share as-is; everything runs client-side, high scores live in the player's own browser (localStorage).
