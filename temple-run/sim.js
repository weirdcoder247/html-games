#!/usr/bin/env node
// Headless harness for Temple Run — Neon.
// Extracts the game <script> from index.html (between the __GAME markers),
// runs it in a vm with stubbed DOM/localStorage/rAF (no THREE, no AudioContext
// so sfx bail), then runs the driver below in the same script scope.
// Usage: node sim.js   (exit 0 = all green)
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const htmlPath = path.join(__dirname, 'index.html');
if (!fs.existsSync(htmlPath)) {
  console.error('FAIL: index.html missing — run dev/build.sh first');
  process.exit(2);
}
const html = fs.readFileSync(htmlPath, 'utf8');
const parts = html.split('/*__GAME_START__*/');
if (parts.length < 2) {
  console.error('FAIL: game markers not found in index.html — run dev/build.sh first');
  process.exit(2);
}
const gameSrc = parts[1].split('/*__GAME_END__*/')[0];

// S9: seeded bot survives 90s of procedural spawns (5 seeds)
// SIM_SEEDS env (comma-separated) overrides the seed list for stress sweeps;
// the official gate is unchanged when the env is absent. (Computed Node-side:
// the vm sandbox has no `process`.)
const seedList = process.env.SIM_SEEDS
  ? process.env.SIM_SEEDS.split(',').filter(Boolean).map(Number)   // filter(Boolean): BSD seq emits a trailing comma
  : [42, 7, 2026, 1234, 99];
const driverSrc = `
// ---- harness driver (shares scope with the game script) ----
let hFail = 0, hPass = 0;
function hAssert(cond, name) {
  if (cond) { hPass++; console.log('PASS  ' + name); }
  else { hFail++; console.log('FAIL  ' + name); }
}
function hStep(seconds, dt) {
  dt = dt || 1 / 60;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    if (G.state !== 'play') break;
    stepSim(dt);
  }
}
function hPumpFrames(n) {
  let ts = hPumpFrames.ts || 0;
  for (let i = 0; i < n; i++) {
    ts += 16.7;
    const cb = window.__rafCb;
    window.__rafCb = null;
    if (cb) cb(ts);
  }
  hPumpFrames.ts = ts;
}

// S0/S1: boots into title; title idle frames are stable
hAssert(G.state === 'title', 'S0 boots to title');
hPumpFrames(5);
hAssert(G.state === 'title' && G.dist === 0, 'S1 title idle frames stable');

// S2: wall kills a runner who does not change lanes
primaryAction();
hAssert(G.state === 'play', 'S2a primaryAction starts run');
G.obs.push({ type: 'wall', lane: 1, z: -20, done: false });
hStep(4);
hAssert(G.state === 'over', 'S2b wall without dodge = game over');

// S3: best score persisted after death
hAssert(window.__store && window.__store[BEST_KEY] !== undefined, 'S3 best score saved to localStorage');

// S4: wall dodged by lane change
startRun();
inputLane(-1);
hAssert(G.lane === 0, 'S4a lane input moves target lane');
G.obs.push({ type: 'wall', lane: 1, z: -20, done: false });
hStep(4);
hAssert(G.state === 'play' && G.lane === 0, 'S4b wall dodged by changing lane');

// S5: hurdle kills without jump; timed jump clears it
startRun();
G.obs.push({ type: 'hurdle', lane: 1, z: -20, done: false });
hStep(4);
hAssert(G.state === 'over', 'S5a hurdle without jump = game over');
startRun();
const ho = { type: 'hurdle', lane: 1, z: -20, done: false };
G.obs.push(ho);
let guard = 0;
while (G.state === 'play' && ho.z < 1 && guard++ < 600) {
  if (ho.z > -G.speed * 0.3 && G.grounded) inputJump();
  stepSim(1 / 60);
}
hStep(2);
hAssert(G.state === 'play' && G.y === 0, 'S5b hurdle cleared with timed jump');

// S6: beam kills without slide; timed slide clears it
startRun();
G.obs.push({ type: 'beam', lane: -1, z: -20, done: false });
hStep(4);
hAssert(G.state === 'over', 'S6a beam without slide = game over');
startRun();
const bo = { type: 'beam', lane: -1, z: -20, done: false };
G.obs.push(bo);
guard = 0;
while (G.state === 'play' && bo.z < 1 && guard++ < 600) {
  if (bo.z > -G.speed * 0.25 && G.grounded && G.slide <= 0) inputSlide();
  stepSim(1 / 60);
}
hStep(2);
hAssert(G.state === 'play', 'S6b beam cleared with timed slide');

// S7: coin economy
startRun();
for (let i = 0; i < 5; i++) G.coinsArr.push({ lane: 1, z: -10 - i * 2.2, y: COIN_Y, dead: false });
hStep(4);
hAssert(G.state === 'play' && G.coins === 5, 'S7a five ground coins collected');
hAssert(G.score === Math.floor(G.dist) + 50, 'S7b score = dist + coins*10');

// S8: pause freezes the world; tap resumes
togglePause();
hAssert(G.state === 'pause', 'S8a pause enters pause state');
const d0 = G.dist;
hPumpFrames(10);
hAssert(G.dist === d0, 'S8b distance frozen while paused');
primaryAction();
hAssert(G.state === 'play', 'S8c tap resumes from pause');

// S11: gap chasms — kill grounded runner, clear with timed jump, lane pits
startRun();
G.obs.push({ type: 'gap', lane: -1, z: -20, w: 2.4, done: false });
hStep(4);
hAssert(G.state === 'over', 'S11a gap without jump = game over');
startRun();
const gp = { type: 'gap', lane: -1, z: -20, w: 2.4, done: false };
G.obs.push(gp);
guard = 0;
while (G.state === 'play' && gp.z < 1 && guard++ < 600) {
  const v = G.speed, e = -gp.z;
  const hi = Math.min(0.40 * v, 0.694 * v - gp.w - 0.4);
  const lo = Math.max(0.05 * v, 0.25 + 0.02 * v);
  if (G.grounded && e <= hi && e >= lo) inputJump();
  stepSim(1 / 60);
}
hStep(2);
hAssert(G.state === 'play', 'S11b gap cleared with timed jump');
startRun();
G.obs.push({ type: 'gap', lane: 1, z: -20, w: 2.4, done: false });
inputLane(-1);
hStep(4);
hAssert(G.state === 'play', 'S11c lane pit dodged by lane change');
startRun();
G.obs.push({ type: 'gap', lane: 1, z: -20, w: 2.4, done: false });
hStep(4);
hAssert(G.state === 'over', 'S11d lane pit in-lane = game over');

// S9: seeded bot survives 90s of procedural spawns
const seeds = ${JSON.stringify(seedList)};
for (let si = 0; si < seeds.length; si++) {
  G.rng = lcg(seeds[si]);
  startRun();
  let steps = 0;
  const dbg = [];
  while (G.state === 'play' && steps < 90 * 60) {
    botThink();
    stepSim(1 / 60);
    steps++;
    dbg.push('t=' + G.t.toFixed(2) + ' lane=' + G.lane + ' laneX=' + G.laneX.toFixed(2) + ' y=' + G.y.toFixed(2) + ' g=' + (G.grounded ? 1 : 0) + ' sl=' + G.slide.toFixed(2) + ' act=' + G.__act + ' obs=' + G.obs.map(function (o) { return o.type[0] + o.lane + '@' + o.z.toFixed(1) + (o.done ? '*' : ''); }).join(','));
    if (dbg.length > 150) dbg.shift();
  }
  if (G.state === 'over') {
    console.log('DBG seed ' + seeds[si] + ' last frames before death:');
    for (let i = Math.max(0, dbg.length - 40); i < dbg.length; i++) console.log('  ' + dbg[i]);
  }
  hAssert(G.state === 'play', 'S9.' + seeds[si] + ' bot survived 90s (state=' + G.state + ' dist=' + Math.floor(G.dist) + ')');
}
hAssert(G.dist > 600, 'S9b distance > 600m (got ' + Math.floor(G.dist) + ')');
hAssert(isFinite(G.laneX) && isFinite(G.y) && isFinite(G.speed), 'S9c no NaN in state');
hAssert(G.speed <= MAX_SPEED + 1e-9, 'S9d speed cap respected');

// S10: game over -> restart -> title loop
G.laneX = LANE_X[G.lane];
G.obs.push({ type: 'wall', lane: G.lane, z: -6, done: false });
hStep(3);
hAssert(G.state === 'over', 'S10a forced crash ends run');
primaryAction();
hAssert(G.state === 'play' && G.dist === 0 && G.coins === 0, 'S10b restart resets run');
toTitle();
hAssert(G.state === 'title', 'S10c Q-to-title works');

window.__failures = hFail;
console.log('---');
console.log(hPass + ' passed, ' + hFail + ' failed');

// ---- bot policy: per-lane threat evaluation ----
// Detection window is wide (-60m ≈ 2.3s at top speed) so commitments happen
// early; threat = anything in our physical lane (laneX) OR our committed lane
// (G.lane), because a lane change in progress must plan for where it lands.
function botThink() {
  G.__act = '';
  // 1) beams need a slide regardless of what else is nearby
  let beam = null;
  for (let i = 0; i < G.obs.length; i++) {
    const o = G.obs[i];
    if (o.done || o.type !== 'beam' || o.z < -60 || o.z > 0.5) continue;
    if (!beam || o.z > beam.z) beam = o;
  }
  if (beam && beam.z > -G.speed * 0.25 && G.grounded && G.slide <= 0) { inputSlide(); G.__act = 'slide@' + beam.z.toFixed(1); }
  // 2) closest threat in our physical lane OR committed lane
  let threat = null;
  for (let i = 0; i < G.obs.length; i++) {
    const o = G.obs[i];
    if (o.done || o.type === 'beam' || o.z < -60 || o.z > 0.5) continue;
    const phys = o.lane === -1 || Math.abs(G.laneX - LANE_X[o.lane]) < 1.05;
    if (!phys && o.lane !== G.lane) continue;
    if (!threat || o.z > threat.z) threat = o;
  }
  if (!threat) return;
  const z = threat.z;
  if (threat.type === 'wall') {
    // Closest wall in the COMMITTED lane (drives the mid-air lockout).
    let committedWallZ = -1e9;
    for (let i = 0; i < G.obs.length; i++) {
      const o = G.obs[i];
      if (o.done || o.type !== 'wall' || o.lane !== G.lane || o.z > 0.5) continue;
      if (o.z > committedWallZ) committedWallZ = o.z;
    }
    // MID-AIR LOCKOUT: a lane change committed mid-jump cannot be corrected by a
    // re-jump (seeds 7/2026: we landed ON a target-lane hurdle). Unless the wall
    // is imminent, land first, then re-plan from the ground. NOTE: this must NOT
    // short-circuit grounded re-planning (a HOLD here froze proactive lane choice
    // and seed 1234 died mid-transition through a hurdle lane).
    if (!G.grounded && committedWallZ < -G.speed * 1.2) { G.__act = 'airWaitWall@' + z.toFixed(1); return; }
    const order = [];
    if (G.lane - 1 >= 0) order.push(G.lane - 1);
    if (G.lane + 1 <= 2) order.push(G.lane + 1);
    for (let l = 0; l <= 2; l++) if (order.indexOf(l) < 0) order.push(l);
    let target = -1, fallback = -1, fallbackZ = 1e9;
    for (let k = 0; k < order.length; k++) {
      const cand = order[k];
      let safe = true, wallZ = -1e9;
      for (let i = 0; i < G.obs.length; i++) {
        const o = G.obs[i];
        if (o.done || o.type !== 'wall') continue;
        if (o.lane !== cand || o.z > 0.5) continue;  // ignore walls behind us
        if (o.z > wallZ) wallZ = o.z;                // CLOSEST wall in this lane
        // ABSOLUTE arrival window: a wall arriving within ~2.5s rules out the
        // lane — the bot must not sit in a lane that is walled when the wall
        // gets there (a 1s window let it commit to a lane walled 1.5s later)
        if (o.z > -G.speed * 2.5) safe = false;
      }
      if (safe) { target = cand; break; }
      // least-bad: lane whose CLOSEST wall arrives latest (smallest wallZ).
      // (min-wall was wrong: a lane with a 0.1s wall + a 4s wall looked safest)
      if (wallZ < fallbackZ) { fallbackZ = wallZ; fallback = cand; }
    }
    if (target < 0) target = fallback;  // all lanes threatened: go where the wall is latest
    // MID-AIR HURDLE GUARD: the wall lockout above only watches walls, but a
    // mid-air lane change is equally fatal onto a HURDLE lane — airborne we
    // cannot re-jump (seed 2: descended onto a target-lane hurdle 0.13s out).
    // If the chosen target lane has a hurdle arriving within ~1.2s and we are
    // airborne, hold and land first instead of switching into it.
    if (!G.grounded && target >= 0 && target !== G.lane) {
      let nearHurdle = false;
      for (let i = 0; i < G.obs.length; i++) {
        const o = G.obs[i];
        if (o.done || o.type !== 'hurdle' || o.lane !== target || o.z > 0.5) continue;
        if (o.z > -G.speed * 1.2) { nearHurdle = true; break; }
      }
      if (nearHurdle) { G.__act = 'airWaitHurdle@' + z.toFixed(1); return; }
    }
    if (target >= 0 && target !== G.lane) { inputLane(target > G.lane ? 1 : -1); G.__act = 'lane->' + target + ' threat@' + z.toFixed(1); }
    else if (target === G.lane) G.__act = 'stay(wall)@' + z.toFixed(1);
    // target === G.lane: already committed — let laneX catch up instead of
    // re-issuing a direction (which would oscillate back into the wall)
    return;
  }
  if (threat.type === 'gap') {
    // Chasm / lane pit: jump with a physics-derived takeoff window. The arc
    // stays above the 0.12m fall threshold between tUp and tDown; the gap band
    // (plus 0.25m collision tolerance) must fit inside that arc:
    //   takeoff distance e (m to near edge) <= 0.694v - w - 0.4   (clear far edge)
    //   e >= 0.25 + 0.02v                                          (leave ground in time)
    // The 0.40v cap keeps the jump from drifting late; margins cover frame
    // discretization. Gaps never co-spawn with beams (min separation 18m > the
    // window max), so the beam-slide rule can never conflict with this.
    const v = G.speed;
    const w = threat.w || 2;
    const e = -z;                                   // meters to the near edge
    const hi = Math.min(0.40 * v, 0.694 * v - w - 0.4);
    const lo = Math.max(0.05 * v, 0.25 + 0.02 * v);
    if (G.grounded && e <= hi && e >= lo) { inputJump(); G.__act = 'gapJump@' + z.toFixed(1); }
    else if (!G.grounded) G.__act = 'gapAir@' + z.toFixed(1);
    else G.__act = 'gapWait@' + z.toFixed(1);
    return;
  }
  if (threat.type === 'hurdle') {
    // never jump while an unresolved beam is closer: beamHurdle puts the
    // hurdle 13m behind the beam, and a jump would carry us into it
    if (beam && !beam.done && beam.z > z) { G.__act = 'waitBeam@' + z.toFixed(1); return; }
    if (G.slide > 0) {
      // Slide-cancel jump ONLY inside the physics-safe clearance arc: the bot
      // is above hurdle clearance (HURDLE_H-0.12) between tUp and tDown after
      // takeoff (roots of y(t)=clearance); the hurdle's |z|<0.8 collision band
      // must fit ENTIRELY inside that arc or we descend onto it. The old fixed
      // 0.15-0.55s window poked out both ends — seed 8 died cancel-jumping at
      // the 0.55s edge, already falling when the band's tail arrived. 1.6m
      // margin covers frame discretization.
      const halfG = -GRAV / 2;
      const sq = Math.sqrt(Math.max(0, JUMP_V * JUMP_V - 4 * halfG * (HURDLE_H - 0.12)));
      const tUp = (JUMP_V - sq) / (2 * halfG);
      const tDown = (JUMP_V + sq) / (2 * halfG);
      if (z > 1.6 - G.speed * tDown && z < -1.6 - G.speed * tUp) { inputJump(); G.__act = 'cancelJump@' + z.toFixed(1); }
      else G.__act = 'slidWait@' + z.toFixed(1);
      return;
    }
    if (z > -G.speed * 0.3 && G.grounded) { inputJump(); G.__act = 'jump@' + z.toFixed(1); }
    else if (z > -G.speed * 0.3) G.__act = 'jumpAir@' + z.toFixed(1);
    return;
  }
}
`;

function elStub() {
  return {
    style: {}, textContent: '', innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {},
    appendChild() {}, setAttribute() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 390, height: 844 }; },
  };
}

const store = {};
const sandbox = {
  console,
  performance: { now() { return Date.now(); } },
  localStorage: {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
  },
  navigator: { maxTouchPoints: 5 },
  location: { href: '' },
  requestAnimationFrame(cb) { sandbox.__rafCb = cb; return 1; },
  addEventListener() {},
  __store: store,
  innerWidth: 390, innerHeight: 844, devicePixelRatio: 3,
  document: {
    readyState: 'complete',
    hidden: false,
    fullscreenElement: null,
    getElementById() { return elStub(); },
    createElement(tag) {
      const el = elStub();
      if (tag === 'canvas') { el.width = 0; el.height = 0; el.getContext = () => null; }
      return el;
    },
    body: elStub(),
    documentElement: elStub(),
    addEventListener() {},
  },
};
sandbox.window = sandbox;

vm.createContext(sandbox);
try {
  vm.runInContext(gameSrc + '\n' + driverSrc, sandbox, { filename: 'temple-run-game.js' });
} catch (e) {
  console.log('FAIL  exception: ' + ((e && e.stack) || e));
  process.exit(1);
}
const fails = sandbox.__failures || 0;
process.exit(fails ? 1 : 0);