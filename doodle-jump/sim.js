// Headless verification harness for DOODLE JUMP — NEON.
// Runs the game <script> in a Node vm with a stubbed DOM (no canvas, no audio),
// then drives states + mechanics directly. Re-run after every tuning change:
//   node sim.js
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// seeded RNG so runs are deterministic
let seed = 42;
function lcg() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const M = Object.create(Math); M.random = lcg;

const ctxStub = new Proxy({}, {
  get(t, p) { if (p in t) return t[p]; return () => {}; },
  set(t, p, v) { t[p] = v; return true; }
});
const canvasStub = {
  getContext: () => ctxStub, style: {}, width: 0, height: 0,
  addEventListener: () => {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: 640 }),
  requestFullscreen: () => {}
};
const sandbox = {
  console, setTimeout, clearTimeout,
  addEventListener: () => {},
  Math: M,
  document: {
    getElementById: () => canvasStub,
    addEventListener: () => {},
    fullscreenElement: null
  },
  innerWidth: 840, innerHeight: 1280, devicePixelRatio: 1,
  localStorage: { getItem: () => null, setItem: () => {} },
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => 1
};
sandbox.window = sandbox;
vm.createContext(sandbox);

const driver = `
;(function driver() {
  let fails = 0;
  function check(name, cond, extra) {
    if (cond) { console.log("PASS " + name); }
    else { fails++; console.log("FAIL " + name + (extra ? " — " + extra : "")); }
  }
  function dxWrap(dx) {
    if (dx > LW / 2) dx -= LW; else if (dx < -LW / 2) dx += LW;
    return dx;
  }
  function clearInput() { keys.l = keys.r = false; }
  function botStep() {
    clearInput();
    let avoid = 0;
    for (const m of monsters) {
      const dy = player.y - m.y;
      if (dy > -40 && dy < 160) {
        const dx = dxWrap(m.x - player.x);
        if (Math.abs(dx) < 90) avoid = dx > 0 ? -1 : 1;
      }
    }
    let dir = avoid;
    if (!dir) {
      // reachable targets only: max jump height is BOUNCE^2/(2*GRAV) ~= 154px
      let target = null, bestKey = -1e18;
      for (const p of plats) {
        if (p.broken || p.type === "frag") continue;
        const dy = p.y - player.y; // negative = platform above player
        let ok;
        if (player.vy > 0) ok = dy >= -8 && dy < 360;   // falling: crossed below
        else ok = dy < -4 && dy > -170;                 // rising: reachable at apex
        if (!ok) continue;
        const dx = Math.abs(dxWrap(p.x + PW / 2 - player.x));
        // falling: first platform crossed wins; rising: highest reachable wins
        // dx weighted so unreachable-horizontal targets lose to nearby ones
        const key = -dy * 3 - dx * 2;
        if (key > bestKey) { bestKey = key; target = p; }
      }
      if (target) {
        const dx = dxWrap(target.x + PW / 2 - player.x);
        dir = Math.abs(dx) < 6 ? 0 : (dx > 0 ? 1 : -1);
      }
    }
    keys.l = dir < 0; keys.r = dir > 0;
  }

  // 1. title state renders without throwing (all-state coverage)
  try { draw(); check("title-draw", true); } catch (e) { check("title-draw", false, e.message); }

  // 2. climb: bot steers toward platforms, must gain altitude and stay bounded
  startPlay();
  check("climb-state", state === "play");
  let steps = 0, maxScore = 0, died = false;
  const CAP = 120 * 120;
  while (steps < CAP && state === "play") {
    botStep(); update(STEP); steps++;
    if (score > maxScore) maxScore = score;
    if (plats.length > 80) { check("climb-plat-bounded", false, "plats=" + plats.length); break; }
  }
  if (state !== "play") died = true;
  check("climb-score", maxScore >= 25, "maxScore=" + maxScore + " steps=" + steps + " died=" + died);
  check("climb-plat-bounded", plats.length <= 80, "plats=" + plats.length);
  try { draw(); check("play-draw", true); } catch (e) { check("play-draw", false, e.message); }

  // 3. pause freezes the world
  startPlay(); clearInput();
  state = "pause";
  const py0 = player.y, sc0 = score;
  for (let i = 0; i < 60; i++) update(STEP);
  check("pause-freeze", player.y === py0 && score === sc0 && state === "pause");
  try { draw(); check("pause-draw", true); } catch (e) { check("pause-draw", false, e.message); }

  // 4. spring gives the super bounce
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  player.x = 210; player.y = 300; player.vx = 0; player.vy = 200; player.jet = 0;
  const springPlat = { x: 176, y: 400, type: "static", vx: 0, broken: false, spring: true };
  plats = [springPlat];
  let bounced = 0;
  for (let i = 0; i < 300 && bounced === 0; i++) {
    const wasFalling = player.vy > 0;
    update(STEP);
    if (wasFalling && player.vy < 0) bounced = player.vy;
  }
  check("spring-bounce", bounced === SPRING, "vy=" + bounced);

  // 5. fragile platform: one bounce, then crumbles away
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  player.x = 210; player.y = 300; player.vx = 0; player.vy = 200; player.jet = 0;
  const fragPlat = { x: 176, y: 400, type: "frag", vx: 0, broken: false, spring: false };
  plats = [fragPlat];
  let fragBounce = 0;
  for (let i = 0; i < 300; i++) {
    const wasFalling = player.vy > 0;
    update(STEP);
    if (wasFalling && player.vy < 0) { fragBounce = player.vy; break; }
  }
  check("frag-bounce-once", fragBounce === BOUNCE, "vy=" + fragBounce);
  check("frag-break", fragPlat.broken === true);
  for (let i = 0; i < 120; i++) update(STEP); // fade window
  check("frag-crumbles-away", plats.indexOf(fragPlat) === -1);

  // 6. falling off the bottom kills
  startPlay(); clearInput();
  player.y = cam + LH + 200;
  update(STEP);
  check("fall-die", state === "dead");
  try { draw(); check("dead-draw", true); } catch (e) { check("dead-draw", false, e.message); }

  // 7. shield absorbs a monster hit
  startPlay(); clearInput();
  genY = -1000; items = [];
  player.shield = true; player.shieldT = SHIELD_T;
  monsters = [{ x: player.x, y: player.y, vx: 0, ph: 0, r: 15 }];
  update(STEP);
  check("shield-monster", monsters.length === 0 && !player.shield && state === "play",
    "monsters=" + monsters.length + " shield=" + player.shield + " state=" + state);

  // 8. monster without shield/invincibility kills
  startPlay(); clearInput();
  genY = -1000; items = [];
  player.shield = false; player.inv = 0;
  monsters = [{ x: player.x, y: player.y, vx: 0, ph: 0, r: 15 }];
  update(STEP);
  check("monster-kill", state === "dead");

  // 9. jetpack pickup fires
  startPlay(); clearInput();
  genY = -1000; monsters = [];
  items = [{ x: player.x, y: player.y, kind: "jet", ph: 0 }];
  update(STEP);
  check("jet-pickup", items.length === 0 && player.jet > 0 && player.vy === JETV,
    "items=" + items.length + " jet=" + player.jet + " vy=" + player.vy);

  // 10. horizontal screen wrap
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  player.x = LW + 20; player.vx = 0;
  update(STEP);
  check("wrap", player.x < 0 && player.x > -PR - 1, "x=" + player.x);

  // 11. moving platforms patrol and stay on screen
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  const mv = { x: 10, y: player.y + 200, type: "move", vx: 200, broken: false, spring: false };
  plats = [mv];
  let ok = true;
  for (let i = 0; i < 600; i++) { update(STEP); if (mv.x < 0 || mv.x + PW > LW) { ok = false; break; } }
  check("move-patrol", ok && mv.vx !== 0);

  // 12. restart from dead resets score
  startPlay(); clearInput();
  score = 999;
  startPlay(); clearInput();
  check("restart-reset", score === 0 && state === "play");

  // 13. tilt steering (deviceorientation gamma)
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  tiltOn = true; tiltGamma = 20;
  update(STEP); update(STEP);
  check("tilt-right", player.vx > 0, "vx=" + player.vx);
  tiltGamma = -20;
  update(STEP); update(STEP); update(STEP);
  check("tilt-left", player.vx < 0, "vx=" + player.vx);
  tiltGamma = 0; tiltOn = false;

  // 14. shooting kills monsters
  startPlay(); clearInput();
  genY = -1000; items = [];
  monsters = [{ x: player.x + 120, y: player.y - 159, vx: 0, ph: 0, r: 15 }];
  shoot(1);
  check("shot-fired", bullets.length === 1);
  const bAng = Math.atan2(-bullets[0].vy, bullets[0].vx) * 180 / Math.PI;
  check("shot-angle-45-60", bAng >= 45 && bAng <= 60, "ang=" + bAng.toFixed(1));
  let killed = false;
  for (let i = 0; i < 120; i++) { update(STEP); if (monsters.length === 0) { killed = true; break; } }
  check("shot-kills-monster", killed);

  // 15. shield expires on its timer
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  player.shield = true; player.shieldT = 0.3;
  for (let i = 0; i < 60; i++) update(STEP);
  check("shield-expires", player.shield === false);

  // 16. hold-steer fallback engages when tilt is unavailable
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  tiltAsked = true; tiltSeen = false; tiltDenied = false; tiltFB = false; tiltOn = false;
  for (let i = 0; i < 400; i++) update(STEP);
  check("tilt-fallback-after-3s", tiltFB === true);
  tiltAsked = false; tiltFB = false;

  // 17. hold-to-fire repeats while held, stops on release
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  fireHeld = true; fireDir = 1; fireId = 1; fireCd = 0;
  for (let i = 0; i < 60; i++) update(STEP);
  const s0 = shotsFired;
  check("hold-fire-repeats", s0 >= 3, "shots=" + s0);
  fireHeld = false; fireId = null;
  for (let i = 0; i < 30; i++) update(STEP);
  check("hold-fire-stops", shotsFired === s0, "before=" + s0 + " after=" + shotsFired);

  // 18. Space held auto-fires
  startPlay(); clearInput();
  genY = -1000; items = []; monsters = [];
  keysFire = true; fireCd = 0;
  for (let i = 0; i < 30; i++) update(STEP);
  check("space-autofire", bullets.length >= 1, "bullets=" + bullets.length);
  keysFire = false;

  // 19. fallback joystick steering (tilt unavailable)
  startPlay(); clearInput();
  tiltFB = true; tiltSeen = false; tiltDenied = false; tiltAsked = false;
  const jx0 = player.x;
  touchDir = -1;
  for (let i = 0; i < 30; i++) update(STEP);
  check("joystick-steer", player.x < jx0 - 1, "x " + jx0 + "->" + player.x);
  touchDir = 0;
  for (let i = 0; i < 30; i++) update(STEP);
  check("joystick-release", Math.abs(player.vx) < 0.01, "vx=" + player.vx);
  tiltFB = false;

  // 20. analog tilt steering: gentle near deadzone, full at deep tilt
  const tiltRun = (gamma) => {
    startPlay(); clearInput();
    tiltOn = true; tiltFB = false; tiltSeen = true; tiltDenied = false; tiltAsked = false;
    tiltGamma = gamma;
    const x0 = player.x;
    for (let i = 0; i < 40; i++) update(STEP);
    return Math.abs(player.x - x0);
  };
  const gGentle = tiltRun(TILT_DZ + 2);
  const gFull = tiltRun(60);
  check("tilt-analog", gGentle > 0 && gFull > gGentle * 1.5,
        "gentle=" + gGentle.toFixed(1) + " full=" + gFull.toFixed(1));
  tiltGamma = 0; tiltOn = false; tiltSeen = false;

  console.log(fails === 0 ? "ALL PASS" : fails + " FAILURES");
  if (fails > 0) { (typeof process !== "undefined" ? process : { exit: () => {} }).exit(1); }
})();
`;

vm.runInContext(src + "\n" + driver, sandbox, { filename: "doodle-game.js" });