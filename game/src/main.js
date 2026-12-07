// main.js — boot, the frame loop, and everything the human player does:
// moving, sprinting, passing, charging shots, tackling, switching.
// Match law lives in match.js, opponent brains in ai.js, drawing in
// pitch/players/ball/hud. This file wires them together at 60fps with
// delta-time physics, so the game runs the same on any refresh rate.

import { VIEW, PITCH, clamp, dist } from './pitch.js';
import { drawPitch } from './pitch.js';
import { drawPlayers, moveInDirection, steerTo } from './players.js';
import { stepBall, dribbleBall, drawBall, ballSpeed } from './ball.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import {
  createMatch, startMatch, kickoff, tickMatch, registerGoal, registerOut,
  showMessage, spawnConfetti, stepParticles, ballOwner, controlledPlayer,
} from './match.js';
import { updateAI, bestPassTarget, executePass, executeShot } from './ai.js';
import {
  drawScoreboard, drawStamina, drawAim, drawBanner, drawMessage,
  drawConfetti, drawMenu, drawPaused, drawFullTime, drawHintBar, menuButtonAt,
} from './hud.js';
import { poseShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sound = new Sound();
const state = createMatch();
kickoff(state, 0);
state.phase = 'menu';
state.banner = '';
state.bannerTimer = 0;

// Screenshot mode: pose a deterministic scene and freeze it. The same
// renderer draws it, so screenshots are honest pictures of the game.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
let shotMouse = null;
if (shotName) {
  shotMouse = poseShot(state, shotName);
  state.time = 12.5;
}

let switchTimer = 0;
let shootWasHeld = false;
let tackleMsgCd = 0;

window.addEventListener('keydown', () => sound.unlock());
canvas.addEventListener('mousedown', () => sound.unlock());

const hooks = {
  onKick(kind, player) {
    // The kicker cannot instantly re-collect their own pass or shot.
    state.ball.grace = 0.28;
    state.ball.graceId = player.id;
    if (kind === 'shot') sound.kick(0.8);
    else sound.pass();
  },
};

function nearestTeammateToBall(team) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return { player: best, distance: bestD };
}

function switchPlayer(manual) {
  const current = controlledPlayer(state);
  const sorted = state.players
    .filter((p) => p.team === 0 && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y)
      - dist(b.x, b.y, state.ball.x, state.ball.y));
  if (!sorted.length) return;
  if (manual && current && sorted[0].id === current.id && sorted[1]) {
    state.controlledId = sorted[1].id;
  } else {
    state.controlledId = sorted[0].id;
  }
}

function humanPass() {
  const owner = ballOwner(state);
  if (!owner || owner.team !== 0) return false;
  const mate = bestPassTarget(state, owner, input.mouseX, input.mouseY);
  if (!mate) return false;
  executePass(state, owner, mate);
  hooks.onKick('pass', owner);
  // Control follows the pass so you are ready when it arrives.
  state.controlledId = mate.id;
  return true;
}

function humanShoot() {
  const owner = ballOwner(state);
  if (!owner || owner.team !== 0) return;
  const power = clamp(state.charge, 0.12, 1);
  // Aim at the mouse; clamp the target into the goal mouth area when the
  // mouse is beyond the right edge, so corners are hittable.
  const tx = clamp(input.mouseX, PITCH.x, PITCH.right + 6);
  const ty = input.mouseY;
  executeShot(state, owner, tx, ty, power);
  hooks.onKick('shot', owner);
  state.charge = 0;
  state.charging = false;
}

// A tackle attempt by `tackler` on the carrier. Close and goal-side
// tackles win the ball; lunging from far away mostly stumbles.
function attemptTackle(tackler, carrier, human) {
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d > 62 || tackler.tackleCd > 0) return false;
  tackler.tackleCd = human ? 0.55 : 1.15;
  tackler.kickAnim = 1;
  const goalSide = tackler.team === 0
    ? tackler.x < carrier.x
    : tackler.x > carrier.x;
  const chance = clamp(0.92 - d / 130 + (goalSide ? 0.12 : -0.08), 0.25, 0.95);
  sound.tackle();
  if (Math.random() < chance) {
    carrier.stumble = 0.85;
    carrier.vx *= 0.25;
    carrier.vy *= 0.25;
    state.ball.owner = tackler.id;
    state.ball.lastTouch = tackler.team;
    state.stats.tackles[tackler.team] += 1;
    if (tackler.team === 0) {
      state.controlledId = tackler.id;
      showMessage(state, 'Tackle won! Counter-attack!', 1.5);
    } else if (tackleMsgCd <= 0) {
      showMessage(state, 'Coral steal it back!', 1.5);
      tackleMsgCd = 4;
    }
    return true;
  }
  tackler.stumble = 0.6;
  if (human) showMessage(state, 'Missed tackle!', 1.1);
  return false;
}

// Loose-ball collection, interceptions, blocks, and goalkeeper saves.
function collectLooseBall() {
  const ball = state.ball;
  if (ball.owner !== null || ball.dead || state.phase !== 'play') return;
  ball.grace = Math.max(0, (ball.grace ?? 0) - 1 / 60);
  const speed = ballSpeed(ball);
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (ball.grace > 0 && p.id === ball.graceId) continue;
    if (p.stumble > 0.35) continue;
    const reach = p.role === 'GK' ? 30 : 21;
    const d = dist(p.x, p.y + 8, ball.x, ball.y);
    if (d < reach && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (!best || ball.height > 0.62) return;

  // A keeper facing a fast shot parries it away instead of catching.
  if (best.role === 'GK' && speed > 540) {
    const dir = best.team === 0 ? 1 : -1;
    ball.vx = dir * (300 + Math.random() * 220);
    ball.vy = (ball.y < PITCH.cy ? -1 : 1) * (190 + Math.random() * 190);
    ball.height = Math.max(ball.height, 0.25);
    ball.vHeight = 0.8;
    ball.lastTouch = best.team;
    ball.grace = 0.3;
    ball.graceId = best.id;
    best.dive = 1;
    best.diveDir = Math.sign(ball.vy) || 1;
    sound.thump(210, 0.4, 0.14);
    sound.cheer(false);
    showMessage(state, best.team === 0 ? 'Saved by your keeper!' : 'Saved! So close!', 1.7);
    return;
  }
  // Outfield players block rockets; anything slower they control.
  if (speed > 820) {
    ball.vx *= -0.32;
    ball.vy = (Math.random() - 0.5) * 420;
    ball.lastTouch = best.team;
    ball.grace = 0.25;
    ball.graceId = best.id;
    sound.thump(180, 0.35, 0.12);
    showMessage(state, 'Blocked!', 1.2);
    return;
  }
  ball.owner = best.id;
  ball.lastTouch = best.team;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  if (best.team === 0 && best.role !== 'GK') state.controlledId = best.id;
  if (best.role === 'GK') {
    // Keepers distribute quickly to a full-back.
    const mate = bestPassTarget(state, best, PITCH.cx, best.y < PITCH.cy ? 260 : 580);
    if (mate) {
      executePass(state, best, mate);
      hooks.onKick('pass', best);
    }
  }
}

function separatePlayers() {
  const ps = state.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 26) {
        const push = ((26 - d) / 2) * 0.7;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }
}

function handleBallEvent(event) {
  if (!event) return;
  if (event === 'post') {
    sound.post();
    sound.cheer(false);
    showMessage(state, 'Off the post!', 1.8);
    return;
  }
  if (event === 'goal-left' || event === 'goal-right') {
    const side = event === 'goal-left' ? 0 : 1;
    const scorer = registerGoal(state, side);
    spawnConfetti(state, side);
    sound.cheer(true);
    sound.whistle(1);
    if (scorer === 0) sound.fanfare();
    return;
  }
  registerOut(state, event);
  sound.whistle(1);
}

function updateHuman(dt) {
  const me = controlledPlayer(state);
  if (!me) return;
  const owner = ballOwner(state);
  const axis = input.axis();
  const wantSprint = input.sprint && (axis.x !== 0 || axis.y !== 0);
  const canSprint = me.stamina > 0.04;
  let pace = 1.02;
  if (wantSprint && canSprint) {
    pace = 1.34;
    me.stamina = Math.max(0, me.stamina - dt * 0.24);
  } else {
    me.stamina = Math.min(1, me.stamina + dt * 0.085);
  }
  if (me.stamina < 0.18) pace *= 0.88;
  if (me.stumble > 0) pace *= 0.35;
  // Carrying the ball is a touch slower than running without it.
  if (owner && owner.id === me.id) pace *= 0.94;
  moveInDirection(me, axis.x, axis.y, dt, pace);

  // Face the mouse while charging so the strike looks aimed.
  if (state.charging && owner && owner.id === me.id) {
    const dx = input.mouseX - me.x;
    const dy = input.mouseY - me.y;
    const d = Math.hypot(dx, dy) || 1;
    me.faceX = dx / d;
    me.faceY = dy / d;
  }

  if (input.justPressed('q', 'tab')) switchPlayer(true);

  if (input.passPressed) {
    if (owner && owner.team === 0) humanPass();
    else if (owner && owner.team === 1) attemptTackle(me, owner, true);
  }

  // Shot charging: hold K/L or the mouse, release to strike.
  const held = input.shootHeld;
  if (held && owner && owner.team === 0 && state.phase === 'play') {
    state.charging = true;
    state.charge = clamp(state.charge + dt / 0.85, 0, 1);
  } else if (shootWasHeld && state.charging) {
    humanShoot();
  }
  if (!owner || owner.team !== 0) {
    state.charging = false;
    state.charge = 0;
  }
  shootWasHeld = held;

  // Auto-switch to the nearest defender when Coral have the ball and
  // someone else is clearly better placed than you.
  switchTimer -= dt;
  if (switchTimer <= 0) {
    switchTimer = 0.35;
    if (owner && owner.team === 1) {
      const near = nearestTeammateToBall(0);
      const myD = dist(me.x, me.y, state.ball.x, state.ball.y);
      if (near.player && near.distance < myD - 85) {
        state.controlledId = near.player.id;
      }
    }
  }
}

// CPU and teammate tackling: pressing defenders occasionally win it,
// scaled by difficulty so Rookie is forgiving and Legend is ruthless.
function updateTackles(dt) {
  const owner = ballOwner(state);
  if (!owner || state.phase !== 'play') return;
  tackleMsgCd = Math.max(0, tackleMsgCd - dt);
  for (const p of state.players) {
    if (p.team === owner.team || p.role === 'GK' || p.id === state.controlledId) continue;
    const d = dist(p.x, p.y, owner.x, owner.y);
    if (d < 40 && p.tackleCd <= 0) {
      const rate = p.team === 1 ? [0.5, 0.95, 1.5][state.difficulty] : 0.8;
      if (Math.random() < rate * dt) attemptTackle(p, owner, false);
    }
  }
}

function updatePlay(dt) {
  updateHuman(dt);
  updateAI(state, dt, hooks);
  updateTackles(dt);
  separatePlayers();
  const owner = ballOwner(state);
  if (owner) dribbleBall(state.ball, owner, dt);
  else handleBallEvent(stepBall(state.ball, dt));
  collectLooseBall();
}

function updateCelebration(dt) {
  // Scorers jump where they stand; everyone else walks back to shape.
  for (const p of state.players) {
    if (p.celebrate > 0) {
      p.vx *= 0.85;
      p.vy *= 0.85;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else {
      steerTo(p, p.homeX, p.homeY, dt, 0.55);
    }
  }
  if (state.ball.owner === null && !state.ball.dead) {
    handleBallEvent(stepBall(state.ball, dt));
  }
}

function handleMenus() {
  if (input.justPressed('m')) {
    const muted = sound.toggleMute();
    showMessage(state, muted ? 'Sound off' : 'Sound on', 1.2);
  }
  if (state.phase === 'menu') {
    if (input.justPressed('1')) state.difficulty = 0;
    if (input.justPressed('2')) state.difficulty = 1;
    if (input.justPressed('3')) state.difficulty = 2;
    if (input.mousePressed) {
      const hit = menuButtonAt(state, input.mouseX, input.mouseY);
      if (typeof hit === 'number') {
        state.difficulty = hit;
        sound.click();
      } else if (hit === 'kickoff') {
        sound.click();
        sound.whistle(1);
        startMatch(state);
      }
    }
    if (input.justPressed('enter', ' ')) {
      sound.whistle(1);
      startMatch(state);
    }
    return;
  }
  if (state.phase === 'fulltime') {
    if (input.justPressed('r', 'enter') || input.mousePressed) {
      sound.click();
      sound.whistle(1);
      startMatch(state);
    }
    return;
  }
  if (input.justPressed('p', 'escape')) {
    if (state.phase === 'paused') {
      state.phase = state.phaseBeforePause;
    } else if (['play', 'goal', 'restart'].includes(state.phase)) {
      state.phaseBeforePause = state.phase;
      state.phase = 'paused';
    }
    sound.click();
    return;
  }
  if (state.phase === 'paused' && input.justPressed('r')) {
    sound.whistle(1);
    startMatch(state);
  }
}

function update(dt) {
  handleMenus();
  if (state.phase === 'paused') return;
  const event = tickMatch(state, dt);
  if (event === 'fulltime') {
    sound.whistle(3);
    if (state.score[0] > state.score[1]) {
      sound.cheer(true);
      sound.fanfare();
    }
  }
  stepParticles(state, dt);
  if (state.phase === 'play' || state.phase === 'restart') updatePlay(dt);
  else if (state.phase === 'goal') updateCelebration(dt);
  else if (state.phase === 'menu' || state.phase === 'fulltime') {
    // Gentle idle: players breathe in formation behind the panels.
    for (const p of state.players) {
      p.runPhase += dt * 1.2;
    }
  }
}

function render() {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate(
      (Math.random() - 0.5) * state.shake,
      (Math.random() - 0.5) * state.shake,
    );
  }
  drawPitch(ctx, state.time, state.excite, state.goalFlash);
  const mouseX = shotMouse ? shotMouse.mouseX : input.mouseX;
  const mouseY = shotMouse ? shotMouse.mouseY : input.mouseY;
  drawAim(ctx, state, mouseX, mouseY);
  drawPlayers(ctx, state.players, state.time, state.phase === 'menu' ? -1 : state.controlledId);
  drawBall(ctx, state.ball);
  drawConfetti(ctx, state);
  ctx.restore();

  drawScoreboard(ctx, state);
  if (state.phase !== 'menu') {
    drawStamina(ctx, state);
    drawHintBar(ctx);
  }
  drawBanner(ctx, state);
  drawMessage(ctx, state);
  if (state.phase === 'menu') drawMenu(ctx, state);
  if (state.phase === 'paused') drawPaused(ctx);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
}

if (shotName) {
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 1 / 30);
    last = now;
    update(dt);
    render();
    input.endFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void VIEW;
