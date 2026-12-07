// ball.js — the ball: physics (friction, spin, post bounces, height) and
// drawing (shadow, pentagons, trail). Height is faked with scale: a struck
// shot rises, grows, and its shadow separates — the classic top-down trick
// that makes a shot *feel* struck rather than rolled.

import { PITCH, GOAL, clamp } from './pitch.js';

export function createBall() {
  return {
    x: PITCH.cx,
    y: PITCH.cy,
    vx: 0,
    vy: 0,
    height: 0, // 0 on the grass, up to ~1 at the top of a rising shot
    vHeight: 0,
    owner: null, // player id dribbling it, or null when loose
    lastTouch: null, // team index, for corners and goal kicks
    spin: 0,
    trail: [], // recent positions, for the motion streak
    dead: false, // true during goal/restart pauses
  };
}

export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.height = 0;
  ball.vHeight = 0;
  ball.owner = null;
  ball.trail.length = 0;
}

// Kick the ball toward a point. `power` is launch speed in px/s; `lift`
// pops it into the air so shots rise and long passes float.
export function kickBall(ball, tx, ty, power, lift = 0) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * power;
  ball.vy = (dy / d) * power;
  ball.vHeight = lift;
  ball.owner = null;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Advance a loose ball. Returns an event string when something the match
// must react to happens: 'goal-left' / 'goal-right' (into that goal),
// 'out-side' (over a touchline), 'out-end-left' / 'out-end-right'
// (behind a goal line without scoring), or null.
export function stepBall(ball, dt) {
  if (ball.owner !== null || ball.dead) return null;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += ballSpeed(ball) * dt * 0.045;

  // Rolling friction; an airborne ball keeps its pace until it lands.
  const friction = ball.height > 0.04 ? 0.35 : 1.55;
  const damp = Math.max(0, 1 - friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ballSpeed(ball) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Height arc.
  if (ball.height > 0 || ball.vHeight > 0) {
    ball.height += ball.vHeight * dt;
    ball.vHeight -= 2.6 * dt;
    if (ball.height <= 0) {
      ball.height = 0;
      ball.vHeight = 0;
      // A bouncing ball sheds pace on landing.
      ball.vx *= 0.78;
      ball.vy *= 0.78;
    }
  }

  // Trail for fast balls: the eye follows the streak, not the dot.
  ball.trail.push({ x: ball.x, y: ball.y, h: ball.height });
  if (ball.trail.length > 14) ball.trail.shift();
  if (ballSpeed(ball) < 260) ball.trail.length = Math.max(0, ball.trail.length - 2);

  // Posts: four little circles the ball can clang off.
  for (const px of [PITCH.x, PITCH.right]) {
    for (const py of [GOAL.top, GOAL.bottom]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      if (d < 11 && d > 0.01 && ball.height < 0.85) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.72 * dot * nx;
          ball.vy -= 1.72 * dot * ny;
          ball.x = px + nx * 11;
          ball.y = py + ny * 11;
          return 'post';
        }
      }
    }
  }

  const inMouth = ball.y > GOAL.top + 4 && ball.y < GOAL.bottom - 4;
  // Goals: fully across the line inside the mouth.
  if (ball.x < PITCH.x - 8 && inMouth) return 'goal-left';
  if (ball.x > PITCH.right + 8 && inMouth) return 'goal-right';
  // Net back/side walls keep a scored or wide ball from flying forever;
  // the match layer decides the restart from the event.
  if (ball.y < PITCH.y - 6 || ball.y > PITCH.bottom + 6) return 'out-side';
  if (ball.x < PITCH.x - 10 && !inMouth) return 'out-end-left';
  if (ball.x > PITCH.right + 10 && !inMouth) return 'out-end-right';
  return null;
}

// While dribbling, the ball sits just ahead of the owner's boots and
// nudges side to side with the run, so it reads as controlled, not glued.
export function dribbleBall(ball, owner, dt) {
  const lead = 17 + Math.hypot(owner.vx, owner.vy) * 0.045;
  const sway = Math.sin(owner.runPhase * 0.9) * 3;
  const tx = owner.x + owner.faceX * lead - owner.faceY * sway;
  const ty = owner.y + 8 + owner.faceY * lead + owner.faceX * sway;
  const k = Math.min(1, dt * 16);
  ball.x += (tx - ball.x) * k;
  ball.y += (ty - ball.y) * k;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.height = 0;
  ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
  ball.trail.length = 0;
}

export function drawBall(ctx, ball) {
  // Motion streak behind a travelling ball.
  if (ball.trail.length > 2 && ballSpeed(ball) > 240) {
    ctx.save();
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      const f = i / ball.trail.length;
      ctx.fillStyle = `rgba(255,255,255,${0.10 + f * 0.16})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.h * 26, 3 + f * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const r = 9 + ball.height * 7;
  const liftPx = ball.height * 30;
  // Shadow: stays on the grass, shrinks and fades as the ball rises.
  ctx.fillStyle = `rgba(0, 35, 18, ${0.38 - ball.height * 0.18})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 3 + ball.height * 8, ball.y + 7, r * (1 - ball.height * 0.25), r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  const bx = ball.x;
  const by = ball.y - liftPx;
  // Body with a soft top-left light.
  const grad = ctx.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.2, bx, by, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.75, '#eef2f7');
  grad.addColorStop(1, '#b6c2d2');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Pentagons rotating with the roll.
  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#111827';
  const patches = [
    [0, 0, 0.34], [0.75, 0.25, 0.30], [-0.72, 0.38, 0.30],
    [0.28, -0.78, 0.30], [-0.42, -0.68, 0.28], [0.1, 0.85, 0.28],
  ];
  for (const [ox, oy, s] of patches) {
    const cos = Math.cos(ball.spin);
    const sin = Math.sin(ball.spin);
    const px = bx + (ox * cos - oy * sin) * r;
    const py = by + (ox * sin + oy * cos) * r;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = ball.spin + (i / 5) * Math.PI * 2;
      const vx = px + Math.cos(a) * r * s;
      const vy = py + Math.sin(a) * r * s;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // A bright rim when the ball is airborne sells the height.
  if (ball.height > 0.05) {
    ctx.strokeStyle = `rgba(254, 240, 138, ${clamp(ball.height, 0, 0.8)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, r + 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}
