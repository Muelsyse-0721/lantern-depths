// Canvas rendering for Lantern Depths: stone corridors, lantern light,
// remembered chart, the exit beacon, shades and fireflies.

export const THEMES = [
  { name: 'The Sunken Steps', floorA: '#12303f', floorB: '#0e2836', wall: '#2c5a72', wallTop: '#4d87a3', glow: '#ffb84d' },
  { name: 'The Flooded Arcade', floorA: '#10293d', floorB: '#0c2133', wall: '#27506e', wallTop: '#47809f', glow: '#ffc46b' },
  { name: 'The Ember Vaults', floorA: '#2b1d24', floorB: '#22161d', wall: '#5c3542', wallTop: '#8a5568', glow: '#ff9d5c' },
  { name: 'The Glass Grotto', floorA: '#0f2e33', floorB: '#0b2429', wall: '#25616a', wallTop: '#47979f', glow: '#ffe08a' },
  { name: 'The Heart of the Deep', floorA: '#1b1836', floorB: '#14122a', wall: '#403a73', wallTop: '#6a61ab', glow: '#ffb84d' },
];

export function layoutFor(canvas, maze) {
  const tile = Math.floor(Math.min(canvas.width / maze.cols, canvas.height / maze.rows));
  return {
    tile,
    ox: Math.round((canvas.width - tile * maze.cols) / 2),
    oy: Math.round((canvas.height - tile * maze.rows) / 2),
  };
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

// How lit a cell is: full inside the lantern's reach, a dim memory where
// the chart has been filled, near-dark where you have never walked.
function lightAt(state, cell) {
  const dx = cell.x + 0.5 - state.player.x;
  const dy = cell.y + 0.5 - state.player.y;
  const dist = Math.hypot(dx, dy);
  const lit = Math.max(0, 1 - dist / state.lanternRadius);
  const remembered = state.explored.has(cell.y * state.maze.cols + cell.x) ? 0.55 : 0.13;
  return Math.max(remembered, Math.pow(lit, 1.35));
}

function drawFloor(ctx, state, view) {
  const { maze, theme } = state;
  const { tile, ox, oy } = view;
  ctx.fillStyle = '#030d15';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const cell of maze.cells) {
    const light = lightAt(state, cell);
    ctx.globalAlpha = 0.4 + light * 0.6;
    ctx.fillStyle = (cell.x + cell.y) % 2 ? theme.floorA : theme.floorB;
    ctx.fillRect(ox + cell.x * tile, oy + cell.y * tile, tile, tile);
    if (hash2(cell.x, cell.y) > 0.72) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      const sx = ox + (cell.x + 0.2 + hash2(cell.y, cell.x) * 0.6) * tile;
      const sy = oy + (cell.y + 0.2 + hash2(cell.x + 9, cell.y) * 0.6) * tile;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.2, tile * 0.045), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function wallSegment(ctx, x1, y1, x2, y2, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function drawWalls(ctx, state, view) {
  const { maze, theme } = state;
  const { tile, ox, oy } = view;
  const thick = Math.max(6, tile * 0.3);
  for (const cell of maze.cells) {
    const light = lightAt(state, cell);
    const x = ox + cell.x * tile;
    const y = oy + cell.y * tile;
    ctx.globalAlpha = 0.5 + light * 0.5;
    if (cell.walls.n) wallSegment(ctx, x, y, x + tile, y, thick, theme.wall);
    if (cell.walls.w) wallSegment(ctx, x, y, x, y + tile, thick, theme.wall);
    if (cell.y === maze.rows - 1 && cell.walls.s) wallSegment(ctx, x, y + tile, x + tile, y + tile, thick, theme.wall);
    if (cell.x === maze.cols - 1 && cell.walls.e) wallSegment(ctx, x + tile, y, x + tile, y + tile, thick, theme.wall);
    ctx.globalAlpha = (0.3 + light * 0.7) * 0.85;
    if (cell.walls.n) wallSegment(ctx, x, y - thick * 0.22, x + tile, y - thick * 0.22, thick * 0.34, theme.wallTop);
    if (cell.walls.w) wallSegment(ctx, x - thick * 0.22, y, x - thick * 0.22, y + tile, thick * 0.34, theme.wallTop);
  }
  ctx.globalAlpha = 1;
}

function drawPortal(ctx, state, view, now) {
  const { tile, ox, oy } = view;
  const cx = ox + (state.exit.x + 0.5) * tile;
  const cy = oy + (state.exit.y + 0.5) * tile;
  // Beacon: a column of cyan light you can spot across the dark.
  const beam = ctx.createLinearGradient(cx, cy - tile * 3.4, cx, cy);
  beam.addColorStop(0, 'rgba(57,230,212,0)');
  beam.addColorStop(1, 'rgba(57,230,212,0.30)');
  ctx.fillStyle = beam;
  ctx.fillRect(cx - tile * 0.16, cy - tile * 3.4, tile * 0.32, tile * 3.4);

  const pulse = 1 + Math.sin(now / 320) * 0.08;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = '#39e6d4';
  ctx.shadowBlur = 22;
  ctx.strokeStyle = '#39e6d4';
  ctx.lineWidth = Math.max(3, tile * 0.1);
  ctx.beginPath(); ctx.arc(0, 0, tile * 0.34 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,255,246,0.9)';
  ctx.lineWidth = Math.max(1.5, tile * 0.045);
  for (let i = 0; i < 3; i++) {
    const a = now / 700 + (i * Math.PI * 2) / 3;
    ctx.beginPath(); ctx.arc(0, 0, tile * 0.24, a, a + 1.5); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(57,230,212,0.20)';
  ctx.beginPath(); ctx.arc(0, 0, tile * 0.3 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawFireflies(ctx, state, view, now) {
  const { tile, ox, oy } = view;
  for (const gem of state.gems) {
    if (gem.taken) continue;
    const cell = state.maze.at(gem.x, gem.y);
    const light = lightAt(state, cell);
    if (light < 0.12) continue;
    const bob = Math.sin(now / 380 + gem.x * 1.7 + gem.y) * tile * 0.06;
    const cx = ox + (gem.x + 0.5) * tile;
    const cy = oy + (gem.y + 0.5) * tile + bob;
    ctx.save();
    ctx.globalAlpha = Math.min(1, light + 0.25);
    ctx.shadowColor = '#ffe98a';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(2.4, tile * 0.09), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,233,138,0.35)';
    ctx.beginPath(); ctx.arc(cx, cy, tile * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawShades(ctx, state, view, now) {
  const { tile, ox, oy } = view;
  for (const shade of state.shades) {
    const cx = ox + shade.x * tile;
    const cy = oy + shade.y * tile + Math.sin(now / 260 + shade.phase) * tile * 0.04;
    const r = tile * 0.34;
    ctx.save();
    ctx.shadowColor = 'rgba(255,107,129,0.8)';
    ctx.shadowBlur = 16;
    const body = ctx.createRadialGradient(cx, cy - r * 0.4, r * 0.2, cx, cy, r * 1.25);
    body.addColorStop(0, '#3d2f5e');
    body.addColorStop(1, 'rgba(16,10,32,0.92)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy + r * 0.95);
    ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.9, cx, cy - r);
    ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.9, cx + r, cy + r * 0.95);
    for (let i = 0; i < 4; i++) {
      const wx = cx + r - (i + 0.5) * (r / 2);
      ctx.quadraticCurveTo(wx, cy + r * 0.55, wx - r / 4, cy + r * 0.95);
    }
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ff8fa0';
    const look = Math.atan2(state.player.y - shade.y, state.player.x - shade.x);
    const ex = Math.cos(look) * r * 0.14;
    const ey = Math.sin(look) * r * 0.1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * r * 0.34 + ex, cy - r * 0.18 + ey, Math.max(1.8, tile * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPlayer(ctx, state, view, now) {
  const { tile, ox, oy } = view;
  const cx = ox + state.player.x * tile;
  const cy = oy + state.player.y * tile;
  const bob = state.player.moving ? Math.sin(now / 90) * tile * 0.035 : 0;
  ctx.save();
  // Lantern halo under everything the player carries.
  const halo = ctx.createRadialGradient(cx, cy, tile * 0.2, cx, cy, tile * state.lanternRadius);
  halo.addColorStop(0, 'rgba(255,196,107,0.34)');
  halo.addColorStop(0.55, 'rgba(255,164,64,0.13)');
  halo.addColorStop(1, 'rgba(255,164,64,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - tile * state.lanternRadius, cy - tile * state.lanternRadius,
    tile * state.lanternRadius * 2, tile * state.lanternRadius * 2);

  // Cloak
  ctx.fillStyle = '#14586b';
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.3, cy + tile * 0.36 + bob);
  ctx.quadraticCurveTo(cx - tile * 0.34, cy - tile * 0.3 + bob, cx, cy - tile * 0.4 + bob);
  ctx.quadraticCurveTo(cx + tile * 0.34, cy - tile * 0.3 + bob, cx + tile * 0.3, cy + tile * 0.36 + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.55)';
  ctx.lineWidth = Math.max(1.2, tile * 0.035);
  ctx.stroke();
  // Hood and face
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(cx, cy - tile * 0.16 + bob, tile * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0e4256';
  ctx.beginPath(); ctx.arc(cx, cy - tile * 0.24 + bob, tile * 0.2, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  // The lantern itself, held toward the facing direction.
  const lx = cx + state.player.faceX * tile * 0.42;
  const ly = cy + tile * 0.08 + bob + state.player.faceY * tile * 0.3;
  ctx.shadowColor = '#ffb84d';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#ffe9bb';
  ctx.beginPath(); ctx.arc(lx, ly, Math.max(3, tile * 0.13), 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#8a5a1d';
  ctx.lineWidth = Math.max(1.2, tile * 0.04);
  ctx.strokeRect(lx - tile * 0.11, ly - tile * 0.16, tile * 0.22, tile * 0.32);
  ctx.restore();
}

function drawHintPath(ctx, state, view, now) {
  if (!state.hintPath || now > state.hintUntil) return;
  const { tile, ox, oy } = view;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,138,0.85)';
  ctx.lineWidth = Math.max(2.5, tile * 0.09);
  ctx.lineCap = 'round';
  ctx.setLineDash([tile * 0.22, tile * 0.2]);
  ctx.lineDashOffset = -now / 40;
  ctx.beginPath();
  state.hintPath.forEach((cell, i) => {
    const x = ox + (cell.x + 0.5) * tile;
    const y = oy + (cell.y + 0.5) * tile;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawDarkness(ctx, state, view) {
  const { tile, ox, oy } = view;
  const cx = ox + state.player.x * tile;
  const cy = oy + state.player.y * tile;
  const shade = ctx.createRadialGradient(cx, cy, tile * 1.4, cx, cy, tile * (state.lanternRadius + 1.6));
  shade.addColorStop(0, 'rgba(2,8,14,0)');
  shade.addColorStop(1, 'rgba(2,8,14,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export function drawGame(ctx, state, now) {
  const view = layoutFor(ctx.canvas, state.maze);
  drawFloor(ctx, state, view);
  drawHintPath(ctx, state, view, now);
  drawPortal(ctx, state, view, now);
  drawFireflies(ctx, state, view, now);
  drawWalls(ctx, state, view);
  drawShades(ctx, state, view, now);
  drawPlayer(ctx, state, view, now);
  drawDarkness(ctx, state, view);
  return view;
}

// The chart: corridors you have walked, the portal, and where you stand.
export function drawMinimap(ctx, state) {
  const { maze } = state;
  const size = ctx.canvas.width;
  const tile = size / Math.max(maze.cols, maze.rows);
  const ox = (size - tile * maze.cols) / 2;
  const oy = (size - tile * maze.rows) / 2;
  ctx.fillStyle = '#04121c';
  ctx.fillRect(0, 0, size, size);
  for (const cell of maze.cells) {
    if (!state.explored.has(cell.y * maze.cols + cell.x)) continue;
    ctx.fillStyle = '#2a647e';
    ctx.fillRect(ox + cell.x * tile, oy + cell.y * tile, tile, tile);
    ctx.strokeStyle = '#0a2436';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (cell.walls.n) { ctx.moveTo(ox + cell.x * tile, oy + cell.y * tile); ctx.lineTo(ox + (cell.x + 1) * tile, oy + cell.y * tile); }
    if (cell.walls.w) { ctx.moveTo(ox + cell.x * tile, oy + cell.y * tile); ctx.lineTo(ox + cell.x * tile, oy + (cell.y + 1) * tile); }
    if (cell.walls.s) { ctx.moveTo(ox + cell.x * tile, oy + (cell.y + 1) * tile); ctx.lineTo(ox + (cell.x + 1) * tile, oy + (cell.y + 1) * tile); }
    if (cell.walls.e) { ctx.moveTo(ox + (cell.x + 1) * tile, oy + cell.y * tile); ctx.lineTo(ox + (cell.x + 1) * tile, oy + (cell.y + 1) * tile); }
    ctx.stroke();
  }
  // Exit ring shows once its cell is charted; the beacon hints before that.
  const exitKnown = state.explored.has(state.exit.y * maze.cols + state.exit.x);
  ctx.strokeStyle = exitKnown ? '#39e6d4' : 'rgba(57,230,212,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (state.exit.x + 0.5) * tile, oy + (state.exit.y + 0.5) * tile, tile * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffb84d';
  ctx.shadowColor = '#ffb84d';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(ox + state.player.x * tile, oy + state.player.y * tile, Math.max(2.5, tile * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}
