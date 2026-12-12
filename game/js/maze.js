// Maze generation and pathfinding for Lantern Depths.
// A maze is a grid of cells; each cell knows which of its four walls stand.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

function blankCells(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  return cells;
}

// Recursive-backtracker maze, then a few walls knocked down ("braiding")
// so wrong turns loop back instead of always dead-ending: routes become
// a choice, and a shade can cut you off.
export function generateMaze(cols, rows, seed, braidChance = 0.09) {
  const rng = makeRng(seed);
  const cells = blankCells(cols, rows);
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : cells[y * cols + x];

  const stack = [at(0, 0)];
  at(0, 0).visited = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter(({ next }) => next && !next.visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  for (const cell of cells) {
    const deadEnd = DIRS.filter((d) => !cell.walls[d.wall]).length === 1;
    if (!deadEnd || rng() > braidChance * 3) continue;
    const closed = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter(({ d, next }) => next && cell.walls[d.wall]);
    if (!closed.length) continue;
    const { d, next } = closed[Math.floor(rng() * closed.length)];
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
  }

  return { cols, rows, cells, at, seed };
}

// Breadth-first distances from one cell; -1 where unreachable (never, here).
export function distancesFrom(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start.y * maze.cols + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d0 = dist[cell.y * maze.cols + cell.x];
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const next = maze.at(cell.x + d.dx, cell.y + d.dy);
      if (!next || dist[next.y * maze.cols + next.x] !== -1) continue;
      dist[next.y * maze.cols + next.x] = d0 + 1;
      queue.push(next);
    }
  }
  return dist;
}

// Shortest open path between two cells, as a list of cells (start first).
export function findPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [from];
  const prev = new Map();
  const seen = new Set([from.y * maze.cols + from.x]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const next = maze.at(cell.x + d.dx, cell.y + d.dy);
      if (!next) continue;
      const key = next.y * maze.cols + next.x;
      if (seen.has(key)) continue;
      seen.add(key);
      prev.set(key, cell);
      if (next.x === to.x && next.y === to.y) {
        const path = [next];
        let cursor = cell;
        while (cursor) {
          path.unshift(cursor);
          cursor = prev.get(cursor.y * maze.cols + cursor.x);
        }
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

// The exit is the cell farthest (by corridor) from the entrance, so the
// winning route always crosses the whole maze.
export function farthestCell(maze, from) {
  const dist = distancesFrom(maze, from);
  let best = from;
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist[cell.y * maze.cols + cell.x];
    if (d > bestDist) { bestDist = d; best = cell; }
  }
  return { cell: best, distance: bestDist };
}

// Scatter pickups on dead ends and far corners, away from start and exit.
export function scatterPickups(maze, start, exit, count, seed) {
  const rng = makeRng(seed ^ 0x51ab);
  const dist = distancesFrom(maze, start);
  const candidates = maze.cells.filter((cell) => {
    if ((cell.x === start.x && cell.y === start.y) || (cell.x === exit.x && cell.y === exit.y)) return false;
    return dist[cell.y * maze.cols + cell.x] >= 4;
  });
  candidates.sort((a, b) => {
    const deadA = DIRS.filter((d) => !a.walls[d.wall]).length === 1 ? 0 : 1;
    const deadB = DIRS.filter((d) => !b.walls[d.wall]).length === 1 ? 0 : 1;
    return deadA - deadB || rng() - 0.5;
  });
  const picked = [];
  for (const cell of candidates) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 3)) continue;
    picked.push(cell);
  }
  return picked;
}
