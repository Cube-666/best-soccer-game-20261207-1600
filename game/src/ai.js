// ai.js — how the thirteen players you are not controlling think.
//
// Three jobs, in priority order:
//   1. Goalkeepers track the ball across their goal and dive at shots.
//   2. The ball carrier (when it is a CPU player) dribbles, looks for a
//      pass under pressure, and shoots when the angle opens up.
//   3. Everyone else keeps team shape: the whole block slides with the
//      ball, forwards make runs when their team has it, and the nearest
//      defenders press the carrier while the rest stay goal-side.
//
// Difficulty scales CPU pace, reaction (how quickly they re-decide), and
// how eagerly they shoot. Your own teammates use the same shape logic at
// a fair pace, so runs appear for your passes without stealing your ball.

import { PITCH, GOAL, clamp, dist } from './pitch.js';
import { steerTo } from './players.js';
import { kickBall } from './ball.js';
import { DIFFICULTY, ballOwner } from './match.js';

export function attackGoalX(team) {
  return team === 0 ? PITCH.right : PITCH.x;
}

export function defendGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.right;
}

// Where a player's home spot drifts to given the ball: teams compress
// toward the ball side and push up when they have possession.
function shapeTarget(state, p) {
  const ball = state.ball;
  const owner = ballOwner(state);
  const hasBall = owner && owner.team === p.team;
  const slideX = (ball.x - PITCH.cx) * 0.30;
  const slideY = (ball.y - PITCH.cy) * 0.22;
  const push = hasBall ? (p.team === 0 ? 46 : -46) : (p.team === 0 ? -26 : 26);
  let x = p.homeX + slideX + (p.role === 'GK' ? 0 : push);
  let y = p.homeY + slideY;
  // Forwards stretch the defence with a run beyond the ball carrier.
  if (hasBall && p.role === 'FW' && owner.id !== p.id) {
    x += p.team === 0 ? 90 : -90;
    y += (p.homeY < PITCH.cy ? -34 : 34);
  }
  // Defenders drop goal-side when the other team attacks.
  if (!hasBall && owner && p.role === 'DF') {
    x += p.team === 0 ? -38 : 38;
  }
  return {
    x: clamp(x, PITCH.x + 24, PITCH.right - 24),
    y: clamp(y, PITCH.y + 26, PITCH.bottom - 26),
  };
}

function nearestOpponent(state, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return { player: best, distance: bestD };
}

// Rank teammates as pass targets: prefer forward, open, and reachable.
// Shared by the CPU carrier and by the human's pass button (main.js),
// so both teams play by the same passing brain.
export function bestPassTarget(state, passer, aimX, aimY) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate.id === passer.id || mate.role === 'GK') continue;
    const d = dist(passer.x, passer.y, mate.x, mate.y);
    if (d < 46) continue;
    const toMate = Math.atan2(mate.y - passer.y, mate.x - passer.x);
    const aimAngle = Math.atan2(aimY - passer.y, aimX - passer.x);
    let angleDiff = Math.abs(toMate - aimAngle);
    if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
    const forward = passer.team === 0 ? mate.x - passer.x : passer.x - mate.x;
    const openness = nearestOpponent(state, mate).distance;
    const score = -angleDiff * 260 + forward * 0.55 + Math.min(openness, 150) * 0.8 - d * 0.22;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Execute a pass with lead: the ball is played into the space the
// receiver is running into, at a pace matched to the distance.
export function executePass(state, passer, receiver) {
  const ball = state.ball;
  const lead = 0.34;
  const tx = receiver.x + receiver.vx * lead;
  const ty = receiver.y + receiver.vy * lead;
  const d = dist(ball.x, ball.y, tx, ty);
  const power = clamp(300 + d * 1.55, 380, 860);
  kickBall(ball, tx, ty, power, d > 330 ? 0.55 : 0);
  ball.lastTouch = passer.team;
  passer.kickAnim = 1;
  state.stats.passes[passer.team] += 1;
}

// Execute a shot at a point in the goal mouth. Power maps to launch
// speed and lift, so a tapped shot rolls and a charged one rises.
export function executeShot(state, shooter, tx, ty, power01) {
  const ball = state.ball;
  const speed = 620 + power01 * 720;
  kickBall(ball, tx, ty, speed, power01 * 1.15);
  ball.lastTouch = shooter.team;
  shooter.kickAnim = 1;
  state.stats.shots[shooter.team] += 1;
}

function keeperAI(state, p, dt, pace) {
  const ball = state.ball;
  const goalX = defendGoalX(p.team);
  const dir = p.team === 0 ? 1 : -1;
  const ballDist = Math.abs(ball.x - goalX);
  // Come off the line a little as the ball approaches; stay big and
  // centred on the ball's line to goal.
  const out = clamp(58 - ballDist * 0.055, 16, 52);
  const targetX = goalX + dir * out;
  const targetY = clamp(
    PITCH.cy + (ball.y - PITCH.cy) * 0.62,
    GOAL.top - 6,
    GOAL.bottom + 6,
  );
  // A fast ball heading for the mouth triggers a dive across it.
  const incoming = ball.owner === null
    && Math.sign(ball.vx) === -dir
    && Math.abs(ball.vx) > 330
    && ballDist < 300;
  if (incoming && p.dive <= 0) {
    p.dive = 1;
    p.diveDir = Math.sign(ball.y - p.y) || 1;
  }
  const divePace = p.dive > 0.4 ? 1.9 : 1;
  steerTo(p, targetX, targetY, dt, pace * divePace);
}

function carrierAI(state, p, dt, diff, hooks) {
  const ball = state.ball;
  const goalX = attackGoalX(p.team);
  const goalDist = Math.abs(goalX - p.x);
  const pressure = nearestOpponent(state, p);
  p.decide = (p.decide ?? 0) - dt * diff.cpuReact;
  p.holdTime = (p.holdTime ?? 0) + dt;
  // Settle on the ball first: no instant ping-pong passing the moment a
  // player receives it — dribble, look up, then decide.
  if (p.holdTime < 0.5) {
    steerTo(p, goalX, PITCH.cy + clamp((p.y - PITCH.cy) * 0.4, -110, 110), dt, diff.cpuPace);
    return;
  }

  // Shoot when in range with a sight of goal; aim away from the keeper.
  if (goalDist < 330 && p.decide <= 0) {
    const keeper = state.players.find((q) => q.team !== p.team && q.role === 'GK');
    const aimY = keeper && keeper.y < PITCH.cy ? GOAL.bottom - 14 : GOAL.top + 14;
    const urgency = goalDist < 190 ? 1 : diff.cpuShoot;
    if (Math.random() < urgency) {
      executeShot(state, p, goalX, aimY + (Math.random() - 0.5) * 26, 0.55 + Math.random() * 0.4);
      hooks.onKick('shot', p);
      return;
    }
    p.decide = 0.35;
  }

  // Pass when genuinely pressed, or to switch play now and then.
  if (p.decide <= 0 && (pressure.distance < 76 || (p.holdTime > 1.6 && Math.random() < 0.3))) {
    const mate = bestPassTarget(state, p, goalX, PITCH.cy + (Math.random() - 0.5) * 260);
    if (mate) {
      executePass(state, p, mate);
      p.decide = 0.9;
      p.holdTime = 0;
      hooks.onKick('pass', p);
      return;
    }
    p.decide = 0.4;
  }

  // Dribble: head for goal, veering away from the nearest tackler and
  // cutting inside when wide.
  let tx = goalX;
  let ty = PITCH.cy + clamp((p.y - PITCH.cy) * 0.35, -90, 90);
  if (pressure.player && pressure.distance < 130) {
    const away = Math.atan2(p.y - pressure.player.y, p.x - pressure.player.x);
    tx = p.x + Math.cos(away) * 120 + (p.team === 0 ? 90 : -90);
    ty = p.y + Math.sin(away) * 120;
  }
  const sprinting = pressure.distance > 120 && goalDist > 240;
  steerTo(p, tx, ty, dt, diff.cpuPace * (sprinting ? 1.18 : 1.0));
  if (sprinting) p.stamina = Math.max(0.25, p.stamina - dt * 0.10);
  void ball;
}

function chaserIds(state) {
  // The nearest outfield player of each team hunts a loose ball; when a
  // team defends, its two nearest press the carrier.
  const ball = state.ball;
  const owner = ballOwner(state);
  const ids = new Set();
  for (let team = 0; team < 2; team++) {
    const sorted = state.players
      .filter((p) => p.team === team && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (!owner) {
      if (sorted[0]) ids.add(sorted[0].id);
    } else if (owner.team !== team) {
      if (sorted[0]) ids.add(sorted[0].id);
      if (sorted[1] && dist(sorted[1].x, sorted[1].y, ball.x, ball.y) < 260) {
        ids.add(sorted[1].id);
      }
    }
  }
  return ids;
}

export function updateAI(state, dt, hooks) {
  const diff = DIFFICULTY[state.difficulty];
  const owner = ballOwner(state);
  const chasers = chaserIds(state);
  const ball = state.ball;

  for (const p of state.players) {
    if (!owner || owner.id !== p.id) p.holdTime = 0;
    if (p.id === state.controlledId && state.phase === 'play') continue;
    const pace = p.team === 1 ? diff.cpuPace : 0.97;
    const tired = 0.78 + p.stamina * 0.22;

    if (p.role === 'GK') {
      keeperAI(state, p, dt, pace);
      continue;
    }
    if (owner && owner.id === p.id) {
      // A CPU carrier thinks for itself. (Your carrier is controlledId,
      // already skipped above.)
      carrierAI(state, p, dt, diff, hooks);
      continue;
    }
    if (chasers.has(p.id)) {
      // Press / chase: aim slightly goal-side of the ball so the tackle
      // angle cuts off the shot, and sprint when close.
      const goalSide = p.team === 0 ? -16 : 16;
      const leadX = ball.x + ball.vx * 0.16 + (owner ? goalSide : 0);
      const leadY = ball.y + ball.vy * 0.16;
      const d = dist(p.x, p.y, ball.x, ball.y);
      const sprint = d > 90 && p.stamina > 0.3;
      steerTo(p, leadX, leadY, dt, pace * tired * (sprint ? 1.22 : 1.02));
      if (sprint) p.stamina = Math.max(0.2, p.stamina - dt * 0.13);
      continue;
    }
    // Otherwise hold shape, jogging rather than sprinting.
    const target = shapeTarget(state, p);
    const d = dist(p.x, p.y, target.x, target.y);
    steerTo(p, target.x, target.y, dt, pace * tired * clamp(d / 130, 0.45, 1));
    p.stamina = Math.min(1, p.stamina + dt * 0.045);
  }
}
