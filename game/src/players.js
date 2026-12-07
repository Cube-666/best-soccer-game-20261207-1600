// players.js — the fourteen footballers: formations, entity creation, and
// drawing each player as a little top-down kit with number, shadow, run
// bob, and a clear marker over the one you control.
//
// A player is a plain object: position/velocity, home spot in the
// formation, role, stamina, and small timers (tackle cooldown, stumble).
// Movement decisions live in ai.js and main.js; this file only owns what
// a player *is* and how a player *looks*.

import { PITCH, TEAM, clamp } from './pitch.js';

// 7-a-side shape, written for a team attacking right (team 0). Team 1 is
// the mirror image. fx/fy are fractions of the pitch; role drives the AI.
export const FORMATION = [
  { role: 'GK', fx: 0.035, fy: 0.50, number: 1 },
  { role: 'DF', fx: 0.20, fy: 0.24, number: 4 },
  { role: 'DF', fx: 0.20, fy: 0.76, number: 5 },
  { role: 'MF', fx: 0.40, fy: 0.30, number: 8 },
  { role: 'MF', fx: 0.40, fy: 0.70, number: 10 },
  { role: 'FW', fx: 0.46, fy: 0.42, number: 9 },
  { role: 'FW', fx: 0.46, fy: 0.58, number: 11 },
];

const SKIN = ['#f2c79b', '#c98a5a', '#8a5a36', '#f7d7b5', '#a9713f'];
const HAIR = ['#1f2937', '#111827', '#5b3a1e', '#0f172a', '#78350f', '#374151'];

export function homePosition(team, slot) {
  const fx = team === 0 ? slot.fx : 1 - slot.fx;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.fy * PITCH.h,
  };
}

export function createTeams() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    FORMATION.forEach((slot, i) => {
      const home = homePosition(team, slot);
      players.push({
        id: team * 7 + i,
        team,
        role: slot.role,
        number: slot.number,
        homeX: home.x,
        homeY: home.y,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        faceX: team === 0 ? 1 : -1,
        faceY: 0,
        speed: slot.role === 'GK' ? 235 : 252 + (i % 3) * 14,
        stamina: 1,
        runPhase: i * 1.37 + team * 2.1,
        tackleCd: 0,
        stumble: 0,
        kickAnim: 0,
        dive: 0,
        diveDir: 0,
        skin: SKIN[(i + team * 2) % SKIN.length],
        hair: HAIR[(i * 2 + team) % HAIR.length],
        celebrate: 0,
      });
    });
  }
  return players;
}

export function resetPositions(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.faceX = p.team === 0 ? 1 : -1;
    p.faceY = 0;
    p.stumble = 0;
    p.dive = 0;
    p.celebrate = 0;
  }
  // The kickoff team's centre-forward stands over the ball.
  const taker = players.find((p) => p.team === kickoffTeam && p.number === 9);
  if (taker) {
    taker.x = PITCH.cx + (kickoffTeam === 0 ? -22 : 22);
    taker.y = PITCH.cy;
  }
  return taker;
}

// Move one player toward a target point with simple steering. Returns the
// distance still to go. `pace` scales the player's top speed (sprint > 1,
// tired or stumbling < 1); stamina is spent by the caller.
export function steerTo(p, tx, ty, dt, pace = 1) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.7;
    p.vy *= 0.7;
    return d;
  }
  const want = Math.min(p.speed * pace, d * 4.5);
  const accel = 1500;
  p.vx += clamp((dx / d) * want - p.vx, -accel * dt, accel * dt);
  p.vy += clamp((dy / d) * want - p.vy, -accel * dt, accel * dt);
  integrate(p, dt);
  return d;
}

// Free movement in a direction (the human-controlled player).
export function moveInDirection(p, dx, dy, dt, pace = 1) {
  const len = Math.hypot(dx, dy);
  const accel = 1900;
  if (len > 0.01) {
    const want = p.speed * pace;
    p.vx += clamp((dx / len) * want - p.vx, -accel * dt, accel * dt);
    p.vy += clamp((dy / len) * want - p.vy, -accel * dt, accel * dt);
  } else {
    const damp = Math.max(0, 1 - dt * 9);
    p.vx *= damp;
    p.vy *= damp;
  }
  integrate(p, dt);
}

function integrate(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const margin = p.role === 'GK' ? 6 : 14;
  p.x = clamp(p.x, PITCH.x + margin - 30, PITCH.right - margin + 30);
  p.y = clamp(p.y, PITCH.y + 12, PITCH.bottom - 12);
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 24) {
    p.faceX = p.vx / speed;
    p.faceY = p.vy / speed;
    p.runPhase += dt * speed * 0.055;
  }
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  p.stumble = Math.max(0, p.stumble - dt);
  p.kickAnim = Math.max(0, p.kickAnim - dt * 3.2);
  p.dive = Math.max(0, p.dive - dt * 1.6);
  p.celebrate = Math.max(0, p.celebrate - dt);
}

// Draw one footballer from a slightly tilted top-down view: shadow, legs
// swinging with the run, shorts, shirt with number, arms, head. The kit
// colours make the teams readable even shrunk to a thumbnail.
export function drawPlayer(ctx, p, time, controlled) {
  const kit = TEAM[p.team];
  const shirt = p.role === 'GK' ? kit.keeper : kit.shirt;
  const speed = Math.hypot(p.vx, p.vy);
  const bob = Math.min(3, speed * 0.012) * Math.abs(Math.sin(p.runPhase));
  const jump = p.celebrate > 0 ? Math.abs(Math.sin(time * 7 + p.id)) * 9 : 0;
  const diveLean = p.dive > 0 ? p.diveDir * p.dive * 16 : 0;
  const x = p.x;
  const y = p.y - bob - jump;
  const lean = clamp(p.vx * 0.012, -4, 4);

  ctx.save();
  // Shadow stays on the grass while the body bobs above it.
  ctx.fillStyle = 'rgba(0, 35, 18, 0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 15, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (controlled) {
    // Ring + bouncing arrow: unmistakable at any size.
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 19, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    const ay = y - 34 + Math.sin(time * 5) * 3;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(x - 8, ay);
    ctx.lineTo(x + 8, ay);
    ctx.lineTo(x, ay + 11);
    ctx.closePath();
    ctx.fill();
  }

  ctx.translate(x + lean, y);
  ctx.rotate(diveLean * 0.02);
  ctx.scale(1.18, 1.18);

  // Legs: two boots swinging opposite each other; one leg kicks forward
  // briefly after a pass or shot.
  const swing = Math.sin(p.runPhase) * clamp(speed / 42, 0, 7);
  const kick = p.kickAnim > 0 ? Math.sin(p.kickAnim * Math.PI) * 11 : 0;
  ctx.strokeStyle = p.skin;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const footX = side * 5 + (side < 0 ? swing : -swing) + kick * p.faceX;
    const footY = 15 + (side < 0 ? -Math.abs(swing) * 0.3 : Math.abs(swing) * 0.3);
    ctx.beginPath();
    ctx.moveTo(side * 4, 6);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(footX + 2, footY + 1, 4.6, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Socks flash the team colour above the boot.
  ctx.fillStyle = kit.socks;
  ctx.fillRect(-8, 9, 5, 4);
  ctx.fillRect(3, 9, 5, 4);

  // Shorts.
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.roundRect(-9, 1, 18, 10, 3);
  ctx.fill();

  // Arms swinging against the legs.
  ctx.strokeStyle = shirt;
  ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    const handX = side * 13;
    const handY = 2 + (side < 0 ? -swing : swing) * 0.7;
    ctx.beginPath();
    ctx.moveTo(side * 8, -8);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(handX, handY, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shirt torso with a darker side stripe and the squad number.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(-10, -14, 20, 17, 6);
  ctx.fill();
  ctx.fillStyle = p.role === 'GK' ? 'rgba(0,0,0,0.18)' : kit.shirtDark;
  ctx.fillRect(-10, -3, 20, 3);
  ctx.fillStyle = p.team === 0 && p.role !== 'GK' ? '#ffffff' : '#111827';
  if (p.role === 'GK') ctx.fillStyle = '#111827';
  ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, -7);

  // Head with hair, nudged toward the facing direction.
  const hx = p.faceX * 2.5;
  const hy = -19 + p.faceY * 1.5;
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(hx, hy, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(hx, hy - 1.6, 6.2, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();

  ctx.restore();
}

// Players sorted by y so nearer ones overlap farther ones naturally.
export function drawPlayers(ctx, players, time, controlledId) {
  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    drawPlayer(ctx, p, time, p.id === controlledId);
  }
}
