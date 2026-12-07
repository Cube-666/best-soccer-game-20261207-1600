// pitch.js — the stadium: geometry constants plus drawing the stands,
// the striped grass, every painted marking, and both goals with nets.
// Everything else in the game measures positions against PITCH and GOAL,
// so the field the player sees is exactly the field the physics uses.

export const VIEW = { w: 1280, h: 800 };

// The playing rectangle. Goals sit on its left and right edges; the space
// around it is crowd, advertising boards, and the scoreboard strip on top.
export const PITCH = { x: 118, y: 158, w: 1044, h: 528 };
PITCH.right = PITCH.x + PITCH.w;
PITCH.bottom = PITCH.y + PITCH.h;
PITCH.cx = PITCH.x + PITCH.w / 2;
PITCH.cy = PITCH.y + PITCH.h / 2;

// Goal mouths: centred vertically, deep enough to read as a net from above.
export const GOAL = { half: 56, depth: 36 };
GOAL.top = PITCH.cy - GOAL.half;
GOAL.bottom = PITCH.cy + GOAL.half;

export const TEAM = [
  {
    name: 'NEON',
    full: 'Neon Strikers',
    shirt: '#14b8a6',
    shirtDark: '#0f766e',
    shorts: '#f8fafc',
    socks: '#14b8a6',
    keeper: '#facc15',
    accent: '#5eead4',
  },
  {
    name: 'CORAL',
    full: 'Coral Rovers',
    shirt: '#fb4d6d',
    shirtDark: '#be123c',
    shorts: '#111827',
    socks: '#fb4d6d',
    keeper: '#38bdf8',
    accent: '#fda4af',
  },
];

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}

// Deterministic pseudo-random from an integer seed. The crowd is drawn from
// this every frame, so the same fans sit in the same seats all match and
// screenshot scenes look identical on every run.
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CROWD_COLOURS = [
  '#f8fafc', '#fde68a', '#93c5fd', '#fca5a5', '#86efac',
  '#c4b5fd', '#f9a8d4', '#fdba74', '#67e8f9', '#e2e8f0',
];

// One stand: rows of little heads. `excite` (0..1) makes the whole stand
// bounce after a goal; `phase` keeps neighbouring stands out of sync.
function drawStand(ctx, x, y, w, h, seed, excite, time, phase) {
  const rand = seeded(seed);
  ctx.fillStyle = '#12263d';
  ctx.fillRect(x, y, w, h);
  const rows = Math.max(2, Math.floor(h / 13));
  const cols = Math.max(2, Math.floor(w / 13));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const colour = CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)];
      const jitter = rand() * 4 - 2;
      const bounce = excite > 0.02
        ? Math.abs(Math.sin(time * 9 + phase + c * 0.55 + r)) * 5 * excite
        : Math.sin(time * 1.6 + phase + c * 0.3) * 0.7;
      const px = x + 7 + c * 13 + jitter;
      const py = y + 8 + r * 13 - bounce;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - 3.4, py + 3, 6.8, 4.5);
    }
  }
}

function drawBoards(ctx) {
  const boards = [
    ['NEON STRIKERS FC', '#0f766e'],
    ['PLAY FAIR · PLAY FAST', '#1d4ed8'],
    ['CORAL ROVERS', '#be123c'],
    ['90 MINUTES · ONE WINNER', '#7c3aed'],
    ['NEON STRIKERS FC', '#0f766e'],
  ];
  const y = PITCH.bottom + 10;
  const w = PITCH.w / boards.length;
  ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  boards.forEach(([label, colour], i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(PITCH.x + i * w + 2, y, w - 4, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(label, PITCH.x + i * w + w / 2, y + 14);
  });
}

// A goal: white frame, net mesh behind the line, and a soft flash inside
// the net for a moment after the ball crosses (`flash` 0..1).
function drawGoal(ctx, side, flash) {
  const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.right;
  const lineX = side === 0 ? PITCH.x : PITCH.right;
  ctx.save();
  ctx.fillStyle = 'rgba(226, 246, 255, 0.20)';
  ctx.fillRect(gx, GOAL.top, GOAL.depth, GOAL.half * 2);
  if (flash > 0) {
    ctx.fillStyle = `rgba(250, 204, 21, ${0.45 * flash})`;
    ctx.fillRect(gx, GOAL.top, GOAL.depth, GOAL.half * 2);
  }
  // Net mesh.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < 5; i++) {
    const nx = gx + (GOAL.depth / 5) * i;
    ctx.moveTo(nx, GOAL.top);
    ctx.lineTo(nx, GOAL.bottom);
  }
  for (let i = 1; i < 9; i++) {
    const ny = GOAL.top + ((GOAL.half * 2) / 9) * i;
    ctx.moveTo(gx, ny);
    ctx.lineTo(gx + GOAL.depth, ny);
  }
  ctx.stroke();
  // Frame and posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(gx, GOAL.top, GOAL.depth, GOAL.half * 2);
  ctx.fillStyle = '#ffffff';
  for (const py of [GOAL.top, GOAL.bottom]) {
    ctx.beginPath();
    ctx.arc(lineX, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawMarkings(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary and halfway line.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  line(ctx, PITCH.cx, PITCH.y, PITCH.cx, PITCH.bottom);
  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes at both ends: penalty box, six-yard box, penalty spot, arc.
  for (const side of [0, 1]) {
    const dir = side === 0 ? 1 : -1;
    const edge = side === 0 ? PITCH.x : PITCH.right;
    ctx.strokeRect(
      side === 0 ? edge : edge - 150, PITCH.cy - 148, 150, 296,
    );
    ctx.strokeRect(
      side === 0 ? edge : edge - 58, PITCH.cy - 78, 58, 156,
    );
    const spotX = edge + dir * 104;
    ctx.beginPath();
    ctx.arc(spotX, PITCH.cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (side === 0) ctx.arc(spotX, PITCH.cy, 66, -0.93, 0.93);
    else ctx.arc(spotX, PITCH.cy, 66, Math.PI - 0.93, Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs.
  const corners = [
    [PITCH.x, PITCH.y, 0],
    [PITCH.right, PITCH.y, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI],
    [PITCH.x, PITCH.bottom, -Math.PI / 2],
  ];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, start, start + Math.PI / 2);
    ctx.stroke();
  }
  ctx.restore();
}

// The whole stadium backdrop. `excite` lifts the crowd after a goal;
// `goalFlash` is [left, right] net flashes. Drawn first every frame.
export function drawPitch(ctx, time, excite, goalFlash) {
  // Night sky / stadium shell.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, '#0a1c30');
  sky.addColorStop(0.55, '#0d2b3a');
  sky.addColorStop(1, '#07131f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Floodlight glow from the four corners.
  for (const [fx, fy] of [[60, 60], [VIEW.w - 60, 60], [60, VIEW.h - 40], [VIEW.w - 60, VIEW.h - 40]]) {
    const glow = ctx.createRadialGradient(fx, fy, 8, fx, fy, 340);
    glow.addColorStop(0, 'rgba(255, 250, 205, 0.20)');
    glow.addColorStop(1, 'rgba(255, 250, 205, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 340, fy - 340, 680, 680);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(fx, fy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stands: a deep one up top (behind the scoreboard), sides, and a
  // shallow strip under the advertising boards.
  drawStand(ctx, 0, 92, VIEW.w, 52, 1103, excite, time, 0);
  drawStand(ctx, 0, PITCH.y, 74, PITCH.h, 2207, excite, time, 1.7);
  drawStand(ctx, VIEW.w - 74, PITCH.y, 74, PITCH.h, 3313, excite, time, 3.1);
  drawStand(ctx, 0, VIEW.h - 34, VIEW.w, 34, 4421, excite, time, 4.4);

  // Run-off apron around the grass.
  ctx.fillStyle = '#0a5c40';
  ctx.fillRect(PITCH.x - 42, PITCH.y - 14, PITCH.w + 84, PITCH.h + 28);

  // Mown stripes: alternating bands along the length of the pitch.
  const stripes = 14;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#159a5c' : '#128a51';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }
  // A gentle light falloff toward the edges keeps the centre readable.
  const shade = ctx.createRadialGradient(
    PITCH.cx, PITCH.cy, 220, PITCH.cx, PITCH.cy, 760,
  );
  shade.addColorStop(0, 'rgba(255,255,240,0.07)');
  shade.addColorStop(1, 'rgba(0,40,20,0.16)');
  ctx.fillStyle = shade;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  drawMarkings(ctx);
  drawGoal(ctx, 0, goalFlash[0]);
  drawGoal(ctx, 1, goalFlash[1]);
  drawBoards(ctx);
}
