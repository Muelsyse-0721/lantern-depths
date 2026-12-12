// Lantern Depths — game state, input, shades, timing and level flow.
import { generateMaze, farthestCell, findPath, scatterPickups, distancesFrom, DIRS, makeRng } from './maze.js';
import { drawGame, drawMinimap, layoutFor, THEMES } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const LEVELS = [
  { cols: 15, rows: 11, gems: 5, shades: 1, shadeMs: 340, lantern: 3.4 },
  { cols: 17, rows: 12, gems: 6, shades: 1, shadeMs: 310, lantern: 3.2 },
  { cols: 19, rows: 13, gems: 7, shades: 2, shadeMs: 290, lantern: 3.0 },
  { cols: 21, rows: 14, gems: 8, shades: 2, shadeMs: 265, lantern: 2.9 },
  { cols: 23, rows: 15, gems: 9, shades: 3, shadeMs: 240, lantern: 2.8 },
];
const PLAYER_MS = 128;

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const minimapCtx = $('minimap').getContext('2d');
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed')) || (Date.now() % 2147483647);

const state = {
  level: 0,
  maze: null,
  theme: THEMES[0],
  exit: null,
  gems: [],
  shades: [],
  explored: new Set(),
  player: null,
  lanternRadius: 3.4,
  hintPath: null,
  hintUntil: 0,
  phase: 'title', // title | playing | paused | complete | victory
  startedAt: 0,
  elapsedMs: 0,
  penaltyMs: 0,
  steps: 0,
  gemsTaken: 0,
  combo: 0,
  invulnerableUntil: 0,
  totals: { ms: 0, steps: 0, gems: 0 },
};

const keys = new Set();
let clickPath = [];
let lastBumpAt = 0;
let lastShadeWarnAt = 0;

function makeEntity(cell, stepMs) {
  return {
    cx: cell.x, cy: cell.y,
    x: cell.x + 0.5, y: cell.y + 0.5,
    fromX: cell.x + 0.5, fromY: cell.y + 0.5,
    toX: cell.x + 0.5, toY: cell.y + 0.5,
    t: 1, stepMs, moving: false, faceX: 1, faceY: 0, phase: Math.random() * 6,
  };
}

function startLevel(level, seedOffset = 0) {
  const cfg = LEVELS[level];
  const seed = baseSeed + level * 7919 + seedOffset;
  state.level = level;
  state.theme = THEMES[level];
  state.maze = generateMaze(cfg.cols, cfg.rows, seed);
  state.lanternRadius = cfg.lantern;
  const start = state.maze.at(0, 0);
  state.exit = farthestCell(state.maze, start).cell;
  state.gems = scatterPickups(state.maze, start, state.exit, cfg.gems, seed)
    .map((cell) => ({ x: cell.x, y: cell.y, taken: false }));
  state.player = makeEntity(start, PLAYER_MS);
  state.explored = new Set();
  state.hintPath = null;
  state.elapsedMs = 0;
  state.penaltyMs = 0;
  state.steps = 0;
  state.gemsTaken = 0;
  state.combo = 0;
  state.startedAt = 0;
  clickPath = [];

  // Shades wake far from the entrance, spread across the maze.
  const rng = makeRng(seed ^ 0x5eed);
  const dist = distancesFrom(state.maze, start);
  const far = state.maze.cells.filter((c) => dist[c.y * cfg.cols + c.x] > cfg.cols * 0.8
    && !(c.x === state.exit.x && c.y === state.exit.y));
  state.shades = [];
  for (let i = 0; i < cfg.shades && far.length; i++) {
    const cell = far.splice(Math.floor(rng() * far.length), 1)[0];
    const shade = makeEntity(cell, cfg.shadeMs);
    shade.lastDir = null;
    state.shades.push(shade);
  }
  revealAround(state.player.cx, state.player.cy);
  $('level-label').textContent = `Depth ${level + 1} · ${state.theme.name}`;
  updateHud();
}

function revealAround(cx, cy) {
  const r = Math.ceil(state.lanternRadius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const cell = state.maze.at(x, y);
      if (cell && Math.hypot(x - cx, y - cy) <= state.lanternRadius + 0.4) {
        state.explored.add(y * state.maze.cols + x);
      }
    }
  }
}

function formatTime(ms) {
  const total = Math.max(0, ms) / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

function currentMs(now) {
  return state.elapsedMs + state.penaltyMs
    + (state.phase === 'playing' && state.startedAt ? now - state.startedAt : 0);
}

function bestKey() { return `lantern-depths-best-${state.level}`; }

function updateHud(now = performance.now()) {
  $('stat-time').textContent = formatTime(currentMs(now));
  $('stat-steps').textContent = String(state.steps);
  $('stat-gems').textContent = `${state.gemsTaken} / ${state.gems.length}`;
  const best = Number(localStorage.getItem(bestKey()));
  $('stat-best').textContent = best ? formatTime(best) : '—';
}

function ticker(text) { $('ticker-text').textContent = text; }

function openDirs(cell) {
  return DIRS.filter((d) => !cell.walls[d.wall])
    .map((d) => ({ d, next: state.maze.at(cell.x + d.dx, cell.y + d.dy) }))
    .filter(({ next }) => next);
}

function beginStep(entity, next, now) {
  entity.fromX = entity.x; entity.fromY = entity.y;
  entity.toX = next.x + 0.5; entity.toY = next.y + 0.5;
  entity.faceX = Math.sign(next.x - entity.cx) || entity.faceX;
  entity.faceY = Math.sign(next.y - entity.cy);
  entity.cx = next.x; entity.cy = next.y;
  entity.t = 0; entity.moving = true; entity.stepStartedAt = now;
}

function advanceEntity(entity, dt) {
  if (!entity.moving) return false;
  entity.t = Math.min(1, entity.t + dt / entity.stepMs);
  const ease = entity.t * entity.t * (3 - 2 * entity.t);
  entity.x = entity.fromX + (entity.toX - entity.fromX) * ease;
  entity.y = entity.fromY + (entity.toY - entity.fromY) * ease;
  if (entity.t >= 1) { entity.moving = false; return true; }
  return false;
}

function tryPlayerStep(dir, now) {
  const cell = state.maze.at(state.player.cx, state.player.cy);
  if (cell.walls[dir.wall]) {
    if (now - lastBumpAt > 260) { sfx.bump(); lastBumpAt = now; }
    return false;
  }
  const next = state.maze.at(cell.x + dir.dx, cell.y + dir.dy);
  if (!next) return false;
  if (!state.startedAt) state.startedAt = now;
  beginStep(state.player, next, now);
  state.steps++;
  sfx.step();
  return true;
}

function onPlayerArrive(now) {
  revealAround(state.player.cx, state.player.cy);
  const gem = state.gems.find((g) => !g.taken && g.x === state.player.cx && g.y === state.player.cy);
  if (gem) {
    gem.taken = true;
    state.gemsTaken++;
    state.combo++;
    sfx.firefly(state.combo);
    ticker(`Firefly gathered (${state.gemsTaken}/${state.gems.length}). The lantern burns a little brighter.`);
    state.lanternRadius = Math.min(4.2, state.lanternRadius + 0.12);
  }
  if (state.player.cx === state.exit.x && state.player.cy === state.exit.y) completeLevel(now);
  updateHud(now);
}

function completeLevel(now) {
  state.elapsedMs = currentMs(now);
  state.phase = state.level === LEVELS.length - 1 ? 'victory' : 'complete';
  state.totals.ms += state.elapsedMs;
  state.totals.steps += state.steps;
  state.totals.gems += state.gemsTaken;
  const best = Number(localStorage.getItem(bestKey()));
  if (!best || state.elapsedMs < best) localStorage.setItem(bestKey(), String(Math.round(state.elapsedMs)));
  sfx.portal();
  const last = state.phase === 'victory';
  showOverlay({
    kicker: last ? 'The deep is charted' : `Depth ${state.level + 1} cleared`,
    title: last ? 'You reached the Heart' : 'The portal takes you down',
    body: last
      ? 'Five depths, one lantern, and a chart filled with your own footsteps. The shades keep the dark now — you keep the light.'
      : `${state.theme.name} is behind you. Below, the corridors narrow and the shades move faster.`,
    stats: last
      ? [['Total time', formatTime(state.totals.ms)], ['Total steps', state.totals.steps], ['Fireflies', state.totals.gems]]
      : [['Time', formatTime(state.elapsedMs)], ['Steps', state.steps], ['Fireflies', `${state.gemsTaken}/${state.gems.length}`]],
    button: last ? 'Descend again' : `Descend to Depth ${state.level + 2}`,
  });
  ticker(last ? 'Every depth charted. The lantern rests.' : 'The portal hums. Down, then.');
}

function shadeDecide(shade, now) {
  const cell = state.maze.at(shade.cx, shade.cy);
  const options = openDirs(cell);
  if (!options.length) return;
  const dist = distancesFrom(state.maze, cell);
  const toPlayer = dist[state.player.cy * state.maze.cols + state.player.cx];
  let choice;
  if (toPlayer !== -1 && toPlayer <= 7 && state.phase === 'playing') {
    // Hunt: step along the shortest corridor toward the lantern.
    const path = findPath(state.maze, cell, state.maze.at(state.player.cx, state.player.cy));
    choice = path.length > 1 ? { next: path[1] } : options[0];
    if (toPlayer <= 4 && now - lastShadeWarnAt > 1800) {
      sfx.shadeNear();
      lastShadeWarnAt = now;
      ticker('A shade has your scent — keep moving.');
    }
  } else {
    const forward = options.filter(({ d }) => !shade.lastDir || d.wall !== shade.lastDir.opposite);
    choice = (forward.length ? forward : options)[Math.floor(Math.random() * (forward.length ? forward.length : options.length))];
    shade.lastDir = choice.d;
  }
  beginStep(shade, choice.next, now);
}

function checkShadeCatch(now) {
  if (state.phase !== 'playing' || now < state.invulnerableUntil) return;
  const caught = state.shades.some((s) => s.cx === state.player.cx && s.cy === state.player.cy
    && Math.hypot(s.x - state.player.x, s.y - state.player.y) < 0.55);
  if (!caught) return;
  state.penaltyMs += 10000;
  state.combo = 0;
  state.invulnerableUntil = now + 2500;
  sfx.caught();
  // The shade drags you back to the stairs; the chart stays filled.
  const start = state.maze.at(0, 0);
  state.player = makeEntity(start, PLAYER_MS);
  clickPath = [];
  ticker('A shade caught you — dragged back to the stairs, +10 seconds. Your chart remembers the way.');
  updateHud(now);
}

function useHint(now) {
  if (state.phase !== 'playing') return;
  const from = state.maze.at(state.player.cx, state.player.cy);
  state.hintPath = findPath(state.maze, from, state.exit);
  state.hintUntil = now + 4200;
  state.penaltyMs += 5000;
  sfx.hint();
  ticker('The lantern flares: a golden thread shows the way (+5 seconds).');
  updateHud(now);
}

function showOverlay({ kicker, title, body, stats, button }) {
  $('overlay-kicker').textContent = kicker;
  $('overlay-title').textContent = title;
  $('overlay-body').textContent = body;
  const statsEl = $('overlay-stats');
  if (stats) {
    statsEl.hidden = false;
    statsEl.innerHTML = stats.map(([label, value]) => `<div><b>${value}</b><span>${label}</span></div>`).join('');
  } else {
    statsEl.hidden = true;
    statsEl.innerHTML = '';
  }
  $('overlay-button').textContent = button;
  $('overlay').hidden = false;
}

function hideOverlay() { $('overlay').hidden = true; }

function overlayAction() {
  if (state.phase === 'title') {
    hideOverlay();
    state.phase = 'playing';
    ticker('Find the cyan portal. The chart fills as you walk.');
  } else if (state.phase === 'complete') {
    startLevel(state.level + 1);
    hideOverlay();
    state.phase = 'playing';
    sfx.descend();
    ticker(`Depth ${state.level + 1}: ${state.theme.name}.`);
  } else if (state.phase === 'victory') {
    state.totals = { ms: 0, steps: 0, gems: 0 };
    startLevel(0, Math.floor(Math.random() * 100000));
    hideOverlay();
    state.phase = 'playing';
  } else if (state.phase === 'paused') {
    hideOverlay();
    state.phase = 'playing';
    state.startedAt = performance.now();
  }
}

const KEY_DIRS = {
  arrowup: DIRS[0], w: DIRS[0],
  arrowright: DIRS[1], d: DIRS[1],
  arrowdown: DIRS[2], s: DIRS[2],
  arrowleft: DIRS[3], a: DIRS[3],
};

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (KEY_DIRS[key]) { keys.add(key); clickPath = []; event.preventDefault(); }
  if (key === 'h') useHint(performance.now());
  if (key === 'r' && (state.phase === 'playing' || state.phase === 'paused')) restartLevel();
  if (key === 'm') toggleSound();
  if (key === 'p' || key === 'escape') togglePause();
  if ((key === 'enter' || key === ' ') && state.phase !== 'playing') overlayAction();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

function restartLevel() {
  const level = state.level;
  startLevel(level, Math.floor(Math.random() * 100000));
  hideOverlay();
  state.phase = 'playing';
  ticker('A fresh chart, a fresh maze. The lantern is lit again.');
}

function togglePause() {
  if (state.phase === 'playing') {
    state.elapsedMs = currentMs(performance.now()) - state.penaltyMs;
    state.phase = 'paused';
    showOverlay({
      kicker: 'Paused', title: 'The lantern waits',
      body: 'The shades hold still while you breathe. Your time is frozen too.',
      stats: [['Time', formatTime(currentMs(performance.now()))], ['Steps', state.steps], ['Fireflies', `${state.gemsTaken}/${state.gems.length}`]],
      button: 'Keep walking',
    });
  } else if (state.phase === 'paused') {
    overlayAction();
  }
}

function toggleSound() {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? 'Sound off' : 'Sound on';
}

canvas.addEventListener('pointerdown', (event) => {
  if (state.phase !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const view = layoutFor(canvas, state.maze);
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const cellX = Math.floor((px - view.ox) / view.tile);
  const cellY = Math.floor((py - view.oy) / view.tile);
  const target = state.maze.at(cellX, cellY);
  if (!target) return;
  const from = state.maze.at(state.player.cx, state.player.cy);
  const path = findPath(state.maze, from, target);
  if (path.length > 1) {
    clickPath = path.slice(1);
    ticker('You pick a corridor and set off.');
  }
});

$('overlay-button').addEventListener('click', overlayAction);
$('btn-hint').addEventListener('click', () => useHint(performance.now()));
$('btn-restart').addEventListener('click', () => { if (state.phase !== 'title') restartLevel(); });
$('btn-sound').addEventListener('click', toggleSound);

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  if (state.phase === 'playing') {
    if (!state.player.moving) {
      const held = [...keys].map((k) => KEY_DIRS[k]).find(Boolean);
      if (held) tryPlayerStep(held, now);
      else if (clickPath.length) {
        const next = clickPath[0];
        const dir = DIRS.find((d) => state.player.cx + d.dx === next.x && state.player.cy + d.dy === next.y);
        if (dir && tryPlayerStep(dir, now)) clickPath.shift();
        else clickPath = [];
      }
    }
    if (advanceEntity(state.player, dt)) onPlayerArrive(now);
    for (const shade of state.shades) {
      if (!shade.moving) shadeDecide(shade, now);
      advanceEntity(shade, dt);
    }
    checkShadeCatch(now);
    updateHud(now);
  }
  drawGame(ctx, state, now);
  drawMinimap(minimapCtx, state);
  requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=start|play|portal|done&seed=N renders a real
// moment of the game (the same code paths a player reaches) for the
// entry's screenshots. It never runs during ordinary play.
function stageShot(kind) {
  startLevel(kind === 'portal' ? 2 : 0);
  const start = state.maze.at(0, 0);
  const solution = findPath(state.maze, start, state.exit);
  if (kind === 'start') {
    state.phase = 'title';
    // Chart a little of the entrance so the cover shows a living maze.
    solution.slice(0, 9).forEach((cell) => revealAround(cell.x, cell.y));
    return;
  }
  hideOverlay();
  state.phase = 'playing';
  const fraction = kind === 'portal' ? 0.93 : kind === 'done' ? 1 : 0.55;
  const upto = Math.max(1, Math.floor(solution.length * fraction));
  solution.slice(0, upto).forEach((cell) => revealAround(cell.x, cell.y));
  const here = solution[upto - 1];
  state.player = makeEntity(here, PLAYER_MS);
  state.steps = upto + 14;
  state.elapsedMs = kind === 'portal' ? 96400 : 58300;
  state.penaltyMs = 0;
  state.gems.forEach((gem, i) => { gem.taken = i < 3; });
  state.gemsTaken = Math.min(3, state.gems.length);
  state.hintPath = solution.slice(upto - 1);
  state.hintUntil = performance.now() + 600000;
  if (state.shades.length) {
    const near = solution[Math.min(solution.length - 1, upto + 3)];
    state.shades[0] = makeEntity(near, LEVELS[state.level].shadeMs);
  }
  if (kind === 'done') {
    state.player = makeEntity(state.exit, PLAYER_MS);
    completeLevel(performance.now());
  }
  ticker(kind === 'portal'
    ? 'The portal is close — one more corridor.'
    : 'A shade has your scent — keep moving.');
  updateHud();
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else startLevel(0);
requestAnimationFrame(frame);
