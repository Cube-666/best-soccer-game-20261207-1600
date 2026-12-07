// shots.js — deterministic posed scenes for screenshots (?shot=play etc).
// Each scene arranges a real match state — same entities, same renderer —
// so a screenshot shows exactly what playing looks like, frozen at the
// most readable moment. The cover scene must tell the whole story at a
// glance: full pitch, both goals, both teams, ball, scoreboard, clock.

import { PITCH, seeded } from './pitch.js';
import { resetPositions } from './players.js';
import { placeBall } from './ball.js';

function place(state, id, x, y, faceX = 1, faceY = 0) {
  const p = state.players.find((q) => q.id === id);
  p.x = x;
  p.y = y;
  p.vx = faceX * 60;
  p.vy = faceY * 60;
  p.faceX = faceX;
  p.faceY = faceY;
  p.runPhase = id * 1.9;
  return p;
}

// A mid-attack freeze: Neon number 9 about to shoot at the Coral goal,
// teammates arriving, Coral pressing and covering, both keepers set.
function posePlay(state) {
  state.phase = 'play';
  state.score = [2, 1];
  state.clock = 67;
  state.banner = '';
  state.bannerTimer = 0;
  state.message = '';
  state.messageTimer = 0;
  // Neon (teal, attacking right): ids 0..6.
  place(state, 0, 168, 422, 1); // keeper
  place(state, 1, 330, 268, 1, 0.3);
  place(state, 2, 356, 566, 1, -0.2);
  place(state, 3, 560, 300, 1, 0.2);
  place(state, 4, 610, 540, 1, -0.3);
  const striker = place(state, 5, 938, 438, 1, -0.15); // #9 on the ball
  place(state, 6, 820, 590, 1, -0.4); // #11 arriving far side
  striker.stamina = 0.72;
  // Coral (attacking left): ids 7..13.
  place(state, 7, 1112, 408, -1); // keeper, set for the shot
  place(state, 8, 1006, 330, -1, 0.4); // defender closing down
  place(state, 9, 1024, 528, -1, -0.3);
  place(state, 10, 724, 356, -1, 0.2);
  place(state, 11, 700, 500, -1, -0.2);
  place(state, 12, 486, 398, -1, 0.1);
  place(state, 13, 452, 486, -1, -0.1);
  placeBall(state.ball, 962, 446);
  state.ball.owner = striker.id;
  state.ball.lastTouch = 0;
  state.controlledId = striker.id;
  state.charging = true;
  state.charge = 0.68;
  state.excite = 0.25;
  return { mouseX: 1162, mouseY: 392 };
}

// The second after a Neon goal: banner, confetti, celebrating scorers,
// crowd on its feet, ball resting in the Coral net.
function poseGoal(state) {
  posePlay(state);
  state.phase = 'goal';
  state.score = [3, 1];
  state.clock = 68;
  state.charging = false;
  state.charge = 0;
  state.excite = 1;
  state.goalFlash = [0, 1];
  placeBall(state.ball, PITCH.right + 18, 404);
  state.ball.owner = null;
  state.ball.dead = true;
  const scorer = place(state, 5, 1010, 452, 1, -0.2);
  scorer.celebrate = 2.4;
  for (const id of [3, 4, 6]) {
    const p = state.players.find((q) => q.id === id);
    p.celebrate = 2.2;
  }
  place(state, 6, 900, 540, 1, -0.5);
  place(state, 4, 760, 520, 1, -0.3);
  state.banner = 'GOAL! NEON STRIKERS';
  state.bannerSub = 'Neon 3 — 1 Coral';
  state.bannerTimer = 2.4;
  // Deterministic confetti so the shot is identical every run.
  const rand = seeded(20261207);
  const colours = ['#5eead4', '#facc15', '#f8fafc', '#fb7185', '#38bdf8'];
  state.particles = [];
  for (let i = 0; i < 150; i++) {
    state.particles.push({
      x: 830 + rand() * 380,
      y: 210 + rand() * 330,
      vx: 0,
      vy: 0,
      life: 0.6 + rand(),
      size: 4 + rand() * 6,
      colour: colours[i % colours.length],
      rot: rand() * Math.PI,
      vrot: 0,
    });
  }
  return { mouseX: 1162, mouseY: 392 };
}

function poseStart(state) {
  state.phase = 'menu';
  state.score = [0, 0];
  state.clock = 0;
  state.banner = '';
  state.bannerTimer = 0;
  state.charging = false;
  state.charge = 0;
  const taker = resetPositions(state.players, 0);
  placeBall(state.ball, PITCH.cx, PITCH.cy);
  state.ball.owner = taker ? taker.id : null;
  state.controlledId = taker ? taker.id : 5;
  return { mouseX: 900, mouseY: 420 };
}

function poseEnd(state) {
  posePlay(state);
  state.phase = 'fulltime';
  state.score = [3, 1];
  state.clock = 90;
  state.charging = false;
  state.charge = 0;
  state.banner = '';
  state.bannerTimer = 0;
  state.stats = {
    shots: [9, 6],
    passes: [42, 35],
    tackles: [11, 8],
    possession: [84, 66],
  };
  placeBall(state.ball, PITCH.cx, PITCH.cy);
  state.ball.owner = null;
  state.ball.dead = true;
  return { mouseX: 900, mouseY: 420 };
}

export function poseShot(state, name) {
  state.particles = [];
  state.goalFlash = [0, 0];
  state.excite = 0;
  state.shake = 0;
  if (name === 'goal') return poseGoal(state);
  if (name === 'start') return poseStart(state);
  if (name === 'end') return poseEnd(state);
  return posePlay(state);
}
