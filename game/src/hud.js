// hud.js — everything drawn over the pitch: the scoreboard with clock,
// stamina and shot-power bars, aim arrow, banners, the start menu, the
// pause and full-time screens, and confetti. Text is sized to stay
// readable when a screenshot is shrunk to a thumbnail.

import { VIEW, PITCH, TEAM, clamp } from './pitch.js';
import { DIFFICULTY, possessionPct, resultText, controlledPlayer } from './match.js';

function panel(ctx, x, y, w, h, radius, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function text(ctx, str, x, y, size, colour, weight = 'bold', align = 'center') {
  ctx.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

// The broadcast scorebug: team chips, score, clock, difficulty. Always on
// screen during play so any screenshot shows the state of the match.
export function drawScoreboard(ctx, state) {
  const w = 560;
  const x = VIEW.w / 2 - w / 2;
  const y = 16;
  panel(ctx, x, y, w, 62, 14, 'rgba(6, 24, 40, 0.88)');
  ctx.strokeStyle = 'rgba(148, 233, 255, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 62, 14);
  ctx.stroke();

  // Team colour chips with names.
  for (const side of [0, 1]) {
    const chipX = side === 0 ? x + 14 : x + w - 14 - 150;
    panel(ctx, chipX, y + 8, 150, 34, 9, TEAM[side].shirtDark);
    panel(ctx, chipX, y + 8, 150, 6, 3, TEAM[side].accent);
    text(ctx, TEAM[side].name, chipX + 75, y + 27, 24, '#ffffff');
  }
  // Score and clock in the middle.
  text(ctx, `${state.score[0]}  –  ${state.score[1]}`, VIEW.w / 2, y + 27, 34, '#ffffff');
  const minute = Math.floor(state.clock);
  const clockLabel = state.phase === 'fulltime' ? 'FULL TIME' : `${minute}'`;
  text(ctx, clockLabel, VIEW.w / 2, y + 53, 17, '#fde68a');
  // Difficulty + mute hint, small at the right edge.
  text(ctx, DIFFICULTY[state.difficulty].label, x + w - 44, y + 53, 13, '#b9d6e8');
  text(ctx, 'NEON STRIKERS FC', x + 76, y + 53, 12, '#b9d6e8');
}

// Stamina of the controlled player, bottom-left; shot power appears above
// the ball carrier while charging (drawn in drawAim).
export function drawStamina(ctx, state) {
  const p = controlledPlayer(state);
  if (!p) return;
  const x = 26;
  const y = 52;
  panel(ctx, x - 8, y - 24, 216, 46, 10, 'rgba(6, 24, 40, 0.78)');
  text(ctx, `STAMINA  #${p.number}`, x + 2, y - 11, 13, '#b9d6e8', 'bold', 'left');
  panel(ctx, x, y, 200, 12, 6, 'rgba(255,255,255,0.18)');
  const f = clamp(p.stamina, 0, 1);
  const colour = f > 0.45 ? '#2dd4bf' : f > 0.22 ? '#facc15' : '#fb7185';
  if (f > 0.01) panel(ctx, x, y, 200 * f, 12, 6, colour);
}

// Aim arrow from the ball toward the mouse, plus the power bar while a
// shot is charging. This is what makes shooting readable in a still.
export function drawAim(ctx, state, mouseX, mouseY) {
  const owner = state.players.find((p) => p.id === state.ball.owner);
  if (!owner || owner.team !== 0 || state.phase !== 'play') return;
  const bx = state.ball.x;
  const by = state.ball.y;
  const dx = mouseX - bx;
  const dy = mouseY - by;
  const d = Math.hypot(dx, dy);
  if (d < 24) return;
  const ux = dx / d;
  const uy = dy / d;
  const len = 64 + state.charge * 120;
  const ex = bx + ux * len;
  const ey = by + uy * len;
  ctx.save();
  ctx.strokeStyle = state.charging ? '#facc15' : 'rgba(254, 240, 138, 0.75)';
  ctx.lineWidth = state.charging ? 5 : 3.5;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(bx + ux * 16, by + uy * 16);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(ex + ux * 13, ey + uy * 13);
  ctx.lineTo(ex - uy * 8, ey + ux * 8);
  ctx.lineTo(ex + uy * 8, ey - ux * 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (state.charging) {
    const w = 120;
    const x = owner.x - w / 2;
    const y = owner.y - 58;
    panel(ctx, x - 4, y - 20, w + 8, 40, 9, 'rgba(6, 24, 40, 0.85)');
    text(ctx, 'SHOT POWER', owner.x, y - 9, 12, '#fde68a');
    panel(ctx, x, y, w, 11, 5, 'rgba(255,255,255,0.20)');
    const f = clamp(state.charge, 0, 1);
    const colour = f < 0.55 ? '#2dd4bf' : f < 0.82 ? '#facc15' : '#fb4d6d';
    if (f > 0.01) panel(ctx, x, y, w * f, 11, 5, colour);
  }
}

// Big centre banner for goals and kickoff, scaling in with a soft shadow.
export function drawBanner(ctx, state) {
  if (state.bannerTimer <= 0 || !state.banner) return;
  const total = state.phase === 'goal' ? 2.8 : 1.6;
  const age = total - state.bannerTimer;
  const scale = age < 0.22 ? 0.7 + (age / 0.22) * 0.3 : 1;
  const fade = clamp(state.bannerTimer / 0.4, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(VIEW.w / 2, 300);
  ctx.scale(scale, scale);
  panel(ctx, -360, -62, 720, 124, 20, 'rgba(6, 24, 40, 0.88)');
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-360, -62, 720, 124, 20);
  ctx.stroke();
  text(ctx, state.banner, 0, -22, 52, '#ffffff');
  text(ctx, state.bannerSub, 0, 30, 26, '#fde68a');
  ctx.restore();
}

// Small toast for restarts and hints, above the bottom boards.
export function drawMessage(ctx, state) {
  if (state.messageTimer <= 0 || !state.message) return;
  const fade = clamp(state.messageTimer / 0.35, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
  const w = ctx.measureText(state.message).width + 44;
  panel(ctx, VIEW.w / 2 - w / 2, PITCH.bottom - 52, w, 40, 12, 'rgba(6, 24, 40, 0.85)');
  text(ctx, state.message, VIEW.w / 2, PITCH.bottom - 31, 21, '#ffffff');
  ctx.restore();
}

export function drawConfetti(ctx, state) {
  for (const pt of state.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
    ctx.restore();
  }
}

// Start menu: title, the two teams, controls, difficulty picker. Drawn
// over the live pitch so the cover shot still shows a football match.
export function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(4, 18, 32, 0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 760;
  const h = 470;
  const x = VIEW.w / 2 - w / 2;
  const y = 150;
  panel(ctx, x, y, w, h, 24, 'rgba(6, 24, 40, 0.93)');
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.7)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.stroke();

  text(ctx, 'NEON STRIKERS FC', VIEW.w / 2, y + 58, 58, '#ffffff');
  text(ctx, '7-a-side arcade soccer · 90 minutes in 2½', VIEW.w / 2, y + 100, 22, '#5eead4', 'normal');
  text(
    ctx,
    'NEON (you, teal)  vs  CORAL (CPU, coral)',
    VIEW.w / 2, y + 140, 24, '#fde68a',
  );

  const lines = [
    ['Move', 'WASD or Arrow keys'],
    ['Sprint', 'Hold Shift (drains stamina)'],
    ['Pass / Tackle', 'Space or J — aim with mouse'],
    ['Shoot', 'Hold K or mouse, release to strike'],
    ['Switch player', 'Q or Tab'],
    ['Pause / Mute', 'P or Esc  ·  M'],
  ];
  lines.forEach(([label, keys], i) => {
    const ly = y + 182 + i * 30;
    text(ctx, label, VIEW.w / 2 - 40, ly, 21, '#b9d6e8', 'bold', 'right');
    text(ctx, keys, VIEW.w / 2 - 14, ly, 21, '#ffffff', 'normal', 'left');
  });

  // Difficulty buttons (clickable; geometry shared with main.js).
  DIFFICULTY.forEach((diff, i) => {
    const bx = VIEW.w / 2 - 270 + i * 186;
    const by = y + h - 112;
    const active = state.difficulty === i;
    panel(ctx, bx, by, 168, 46, 12, active ? '#0f766e' : 'rgba(255,255,255,0.12)');
    if (active) {
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, 168, 46, 12);
      ctx.stroke();
    }
    text(ctx, `${i + 1} · ${diff.label}`, bx + 84, by + 24, 21, '#ffffff');
  });
  text(ctx, 'Press ENTER or click KICK OFF', VIEW.w / 2, y + h - 34, 24, '#facc15');
}

export function menuButtonAt(state, mx, my) {
  // Returns 'kickoff', a difficulty index, or null. Mirrors drawMenu.
  const w = 760;
  const h = 470;
  const x = VIEW.w / 2 - w / 2;
  const y = 150;
  for (let i = 0; i < 3; i++) {
    const bx = VIEW.w / 2 - 270 + i * 186;
    const by = y + h - 112;
    if (mx >= bx && mx <= bx + 168 && my >= by && my <= by + 46) return i;
  }
  if (mx >= x && mx <= x + w && my >= y + h - 60 && my <= y + h) return 'kickoff';
  void state;
  return null;
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 18, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 260, 300, 520, 180, 20, 'rgba(6, 24, 40, 0.94)');
  text(ctx, 'PAUSED', VIEW.w / 2, 360, 52, '#ffffff');
  text(ctx, 'Press P or Esc to resume · R to restart', VIEW.w / 2, 420, 22, '#b9d6e8', 'normal');
}

// Full-time screen: result, score, and the match stats that tell the
// story — shots, passes, tackles, possession.
export function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4, 18, 32, 0.48)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 720;
  const h = 500;
  const x = VIEW.w / 2 - w / 2;
  const y = 140;
  panel(ctx, x, y, w, h, 24, 'rgba(6, 24, 40, 0.94)');
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.stroke();

  text(ctx, 'FULL TIME', VIEW.w / 2, y + 52, 30, '#b9d6e8');
  text(ctx, resultText(state), VIEW.w / 2, y + 108, 64, '#ffffff');
  text(
    ctx,
    `NEON  ${state.score[0]}  –  ${state.score[1]}  CORAL`,
    VIEW.w / 2, y + 168, 40, '#fde68a',
  );

  const [possA, possB] = possessionPct(state);
  const rows = [
    ['Shots', state.stats.shots[0], state.stats.shots[1]],
    ['Passes', state.stats.passes[0], state.stats.passes[1]],
    ['Tackles won', state.stats.tackles[0], state.stats.tackles[1]],
    ['Possession', `${possA}%`, `${possB}%`],
  ];
  rows.forEach(([label, a, b], i) => {
    const ry = y + 232 + i * 46;
    text(ctx, String(a), VIEW.w / 2 - 190, ry, 28, '#5eead4');
    text(ctx, label, VIEW.w / 2, ry, 23, '#b9d6e8', 'normal');
    text(ctx, String(b), VIEW.w / 2 + 190, ry, 28, '#fda4af');
  });
  // Possession bar.
  const barW = 520;
  panel(ctx, VIEW.w / 2 - barW / 2, y + 232 + 4 * 46 - 8, barW, 14, 7, TEAM[1].shirtDark);
  panel(ctx, VIEW.w / 2 - barW / 2, y + 232 + 4 * 46 - 8, (barW * possA) / 100, 14, 7, TEAM[0].shirt);

  text(ctx, 'Press R or click to play again', VIEW.w / 2, y + h - 36, 24, '#facc15');
}

// One-line control reminder along the bottom during play.
export function drawHintBar(ctx) {
  text(
    ctx,
    'WASD move · Shift sprint · Space pass/tackle · Hold K/mouse shoot · Q switch · P pause',
    VIEW.w / 2, VIEW.h - 50, 16, 'rgba(220, 240, 255, 0.85)', 'normal',
  );
}
