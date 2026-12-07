// match.js — the state of one match and the laws that move it along:
// the clock (90 match-minutes in about two and a half real minutes), the
// score, kickoffs, restarts after the ball leaves play, goal celebrations,
// and full time. Rendering and moment-to-moment control live elsewhere;
// this file decides *what phase the match is in* and *what happens next*.

import { PITCH, GOAL, clamp } from './pitch.js';
import { createTeams, resetPositions } from './players.js';
import { createBall, placeBall } from './ball.js';

export const MATCH_SECONDS = 150; // real seconds for a full 90 minutes

export const DIFFICULTY = [
  { label: 'ROOKIE', cpuPace: 0.82, cpuReact: 0.55, cpuShoot: 0.30 },
  { label: 'PRO', cpuPace: 0.96, cpuReact: 0.85, cpuShoot: 0.48 },
  { label: 'LEGEND', cpuPace: 1.08, cpuReact: 1.15, cpuShoot: 0.66 },
];

export function createMatch() {
  const players = createTeams();
  return {
    phase: 'menu', // menu | play | goal | restart | paused | fulltime
    phaseBeforePause: 'play',
    difficulty: 1,
    players,
    ball: createBall(),
    score: [0, 0],
    clock: 0, // match minutes, 0..90
    time: 0, // wall-clock seconds for animation
    controlledId: 9, // team 0 number 10 starts under your control
    charge: 0, // shot power 0..1 while holding shoot
    charging: false,
    banner: '',
    bannerSub: '',
    bannerTimer: 0,
    phaseTimer: 0,
    excite: 0, // crowd excitement, decays after a goal
    goalFlash: [0, 0],
    shake: 0,
    lastScorer: null,
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      possession: [0, 0], // seconds each team owned the ball
    },
    particles: [],
    message: '',
    messageTimer: 0,
    restartLabel: '',
  };
}

export function controlledPlayer(state) {
  return state.players.find((p) => p.id === state.controlledId);
}

export function ballOwner(state) {
  if (state.ball.owner === null) return null;
  return state.players.find((p) => p.id === state.ball.owner) ?? null;
}

export function startMatch(state) {
  state.score = [0, 0];
  state.clock = 0;
  state.stats = {
    shots: [0, 0],
    passes: [0, 0],
    tackles: [0, 0],
    possession: [0, 0],
  };
  for (const p of state.players) p.stamina = 1;
  kickoff(state, 0);
  state.phase = 'play';
  showBanner(state, 'KICK OFF!', 'Neon Strikers vs Coral Rovers', 1.6);
}

export function kickoff(state, team) {
  const taker = resetPositions(state.players, team);
  placeBall(state.ball, PITCH.cx, PITCH.cy);
  state.ball.dead = false;
  state.ball.lastTouch = team;
  if (taker) {
    state.ball.owner = taker.id;
    if (team === 0) state.controlledId = taker.id;
  }
  state.charge = 0;
  state.charging = false;
}

export function showBanner(state, title, sub, seconds) {
  state.banner = title;
  state.bannerSub = sub;
  state.bannerTimer = seconds;
}

export function showMessage(state, text, seconds = 2.2) {
  state.message = text;
  state.messageTimer = seconds;
}

// A goal into `goalSide` (0 = left net, so team 1 scored). Starts the
// celebration phase; main.js plays the sound and confetti, then calls
// afterGoal() when the phase timer runs out.
export function registerGoal(state, goalSide) {
  const scorer = goalSide === 0 ? 1 : 0;
  state.score[scorer] += 1;
  state.lastScorer = scorer;
  state.phase = 'goal';
  state.phaseTimer = 2.8;
  state.excite = 1;
  state.goalFlash[goalSide] = 1;
  state.shake = scorer === 0 ? 7 : 4;
  state.ball.dead = true;
  state.ball.owner = null;
  for (const p of state.players) {
    if (p.team === scorer) p.celebrate = 2.6;
  }
  showBanner(
    state,
    scorer === 0 ? 'GOAL! NEON STRIKERS' : 'GOAL! CORAL ROVERS',
    `Neon ${state.score[0]} — ${state.score[1]} Coral`,
    2.8,
  );
  return scorer;
}

export function afterGoal(state) {
  // The team that conceded restarts play.
  const conceding = state.lastScorer === 0 ? 1 : 0;
  kickoff(state, conceding);
  state.phase = 'play';
}

// The ball left the pitch without a goal. Decide the restart the way the
// laws do, simplified to a placed ball and the nearest taker:
//  - over a touchline: throw-in to the other team
//  - behind a goal, last touched by attackers: goal kick
//  - behind a goal, last touched by defenders: corner
export function registerOut(state, event) {
  const ball = state.ball;
  const last = ball.lastTouch ?? 0;
  let team;
  let x;
  let y;
  let label;
  if (event === 'out-side') {
    team = 1 - last;
    x = clamp(ball.x, PITCH.x + 40, PITCH.right - 40);
    y = ball.y < PITCH.cy ? PITCH.y + 22 : PITCH.bottom - 22;
    label = 'THROW-IN';
  } else {
    const goalSide = event === 'out-end-left' ? 0 : 1;
    const defendingTeam = goalSide; // team 0 defends the left goal
    if (last === defendingTeam) {
      team = 1 - defendingTeam;
      x = goalSide === 0 ? PITCH.x + 26 : PITCH.right - 26;
      y = ball.y < PITCH.cy ? PITCH.y + 26 : PITCH.bottom - 26;
      label = 'CORNER';
    } else {
      team = defendingTeam;
      x = goalSide === 0 ? PITCH.x + 66 : PITCH.right - 66;
      y = PITCH.cy + (ball.y < PITCH.cy ? -40 : 40);
      label = 'GOAL KICK';
    }
  }
  // Nearest outfield player of the awarded team takes it; everyone else
  // drifts back toward shape during the short restart pause.
  let taker = null;
  let best = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best) {
      best = d;
      taker = p;
    }
  }
  placeBall(ball, x, y);
  ball.dead = false;
  ball.lastTouch = team;
  if (taker) {
    taker.x = x + (team === 0 ? -20 : 20);
    taker.y = y;
    taker.vx = 0;
    taker.vy = 0;
    ball.owner = taker.id;
    if (team === 0) state.controlledId = taker.id;
  }
  state.phase = 'restart';
  state.phaseTimer = 1.1;
  state.restartLabel = label;
  showMessage(state, `${label} — ${team === 0 ? 'Neon' : 'Coral'} ball`, 1.6);
  return { team, label };
}

// Advance timers that belong to the match rather than to any player.
// Returns 'fulltime' on the frame the clock runs out, else null.
export function tickMatch(state, dt) {
  state.time += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  state.excite = Math.max(0, state.excite - dt * 0.32);
  state.goalFlash[0] = Math.max(0, state.goalFlash[0] - dt * 1.4);
  state.goalFlash[1] = Math.max(0, state.goalFlash[1] - dt * 1.4);
  state.shake = Math.max(0, state.shake - dt * 16);

  if (state.phase === 'play' || state.phase === 'goal' || state.phase === 'restart') {
    state.clock += (dt / MATCH_SECONDS) * 90;
    const owner = ballOwner(state);
    if (owner) state.stats.possession[owner.team] += dt;
    if (state.clock >= 90 && state.phase === 'play') {
      state.clock = 90;
      state.phase = 'fulltime';
      state.ball.dead = true;
      return 'fulltime';
    }
  }
  if (state.phase === 'goal' || state.phase === 'restart') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      if (state.phase === 'goal') afterGoal(state);
      else state.phase = 'play';
    }
  }
  return null;
}

export function resultText(state) {
  const [a, b] = state.score;
  if (a > b) return 'YOU WIN!';
  if (a < b) return 'CORAL WIN';
  return 'DRAW';
}

export function possessionPct(state) {
  const [a, b] = state.stats.possession;
  const total = a + b;
  if (total < 0.5) return [50, 50];
  const pa = Math.round((a / total) * 100);
  return [pa, 100 - pa];
}

// Confetti burst for a goal, spawned at the scorer's end. Particles are
// plain data; main.js integrates and hud.js draws them.
export function spawnConfetti(state, goalSide) {
  const colours = ['#5eead4', '#facc15', '#f8fafc', '#fb7185', '#38bdf8'];
  const ox = goalSide === 0 ? PITCH.x + 30 : PITCH.right - 30;
  for (let i = 0; i < 130; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 90 + Math.random() * 330;
    state.particles.push({
      x: ox,
      y: PITCH.cy + (Math.random() - 0.5) * GOAL.half * 2,
      vx: Math.cos(angle) * speed + (goalSide === 0 ? 130 : -130),
      vy: Math.sin(angle) * speed - 170,
      life: 1.4 + Math.random() * 1.3,
      size: 3 + Math.random() * 5,
      colour: colours[i % colours.length],
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 12,
    });
  }
}

export function stepParticles(state, dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 330 * dt;
    pt.vx *= Math.max(0, 1 - dt * 1.1);
    pt.rot += pt.vrot * dt;
    pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}
