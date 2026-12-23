// Snake Trail engine — pure, DOM-free, deterministic.
// Grid snake: eat to grow, avoid walls (or wrap), obstacles, and your own trail.

export const COLS = 18;
export const ROWS = 18;
export const SPEEDS = { chill: 165, classic: 118, turbo: 82 };
export const DIRS = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};

// mulberry32 step: advance a 32-bit state, return [value 0..1, nextState]
export function nextRandom(state) {
  let t = (state + 0x6d2b79f5) >>> 0;
  let r = t;
  r = Math.imul(r ^ (r >>> 15), r | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, t];
}

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const key = (c) => c.x + "," + c.y;

export function freeCells(state) {
  const taken = new Set([...state.snake.map(key), ...state.obstacles.map(key)]);
  const cells = [];
  for (let y = 0; y < state.rows; y++)
    for (let x = 0; x < state.cols; x++)
      if (!taken.has(x + "," + y)) cells.push({ x, y });
  return cells;
}

function spawnFood(state) {
  const cells = freeCells(state);
  if (!cells.length) return { ...state, food: null, won: true, alive: false };
  const [v, rngState] = nextRandom(state.rngState);
  return { ...state, rngState, food: cells[Math.floor(v * cells.length)] };
}

export function createGame(opts = {}) {
  const cols = opts.cols ?? COLS;
  const rows = opts.rows ?? ROWS;
  const cy = Math.floor(rows / 2);
  const cx = Math.floor(cols / 2);
  let state = {
    cols, rows,
    mode: opts.mode === "wrap" ? "wrap" : "walls",
    speed: SPEEDS[opts.speed] ? opts.speed : "classic",
    snake: [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }],
    dir: "right",
    queue: [],
    obstacles: (opts.obstacles || []).map((o) => ({ x: o.x, y: o.y })),
    food: null,
    score: 0, eaten: 0, ticks: 0,
    alive: true, won: false, deathCause: null,
    rngState: (opts.seed ?? 1) >>> 0,
  };
  state = spawnFood(state);
  return state;
}

export function queueDirection(state, dir) {
  if (!DIRS[dir] || !state.alive) return state;
  const last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
  const a = DIRS[last], b = DIRS[dir];
  if (a.x + b.x === 0 && a.y + b.y === 0) return state; // no reversing
  if (last === dir || state.queue.length >= 3) return state;
  return { ...state, queue: [...state.queue, dir] };
}

export function tickMs(state) {
  const base = SPEEDS[state.speed] || SPEEDS.classic;
  return Math.max(55, base - state.eaten * 2);
}

export function step(state) {
  if (!state.alive) return state;
  const queue = [...state.queue];
  const dir = queue.length ? queue.shift() : state.dir;
  const d = DIRS[dir];
  let head = { x: state.snake[0].x + d.x, y: state.snake[0].y + d.y };

  if (state.mode === "wrap") {
    head = { x: (head.x + state.cols) % state.cols, y: (head.y + state.rows) % state.rows };
  } else if (head.x < 0 || head.y < 0 || head.x >= state.cols || head.y >= state.rows) {
    return { ...state, dir, queue, alive: false, deathCause: "wall", ticks: state.ticks + 1 };
  }
  if (state.obstacles.some((o) => o.x === head.x && o.y === head.y)) {
    return { ...state, dir, queue, alive: false, deathCause: "obstacle", ticks: state.ticks + 1 };
  }
  const eating = state.food && head.x === state.food.x && head.y === state.food.y;
  const body = eating ? state.snake : state.snake.slice(0, -1); // tail vacates
  if (body.some((s) => s.x === head.x && s.y === head.y)) {
    return { ...state, dir, queue, alive: false, deathCause: "self", ticks: state.ticks + 1 };
  }
  let next = {
    ...state, dir, queue,
    snake: [head, ...body],
    ticks: state.ticks + 1,
    score: state.score + (eating ? 10 : 0),
    eaten: state.eaten + (eating ? 1 : 0),
  };
  if (eating) next = spawnFood(next);
  return next;
}

// Daily Trail: same obstacle field + food seed for everyone on a date.
export function dailyConfig(dateStr) {
  const seed = hashSeed("snake-trail:" + dateStr);
  const speeds = ["chill", "classic", "classic", "turbo"];
  const speed = speeds[seed % speeds.length];
  const count = 10 + (seed % 9); // 10..18 stones
  const cx = Math.floor(COLS / 2), cy = Math.floor(ROWS / 2);
  const obstacles = [];
  const seen = new Set();
  let rng = seed;
  let guard = 0;
  while (obstacles.length < count && guard++ < 2000) {
    let vx, vy;
    [vx, rng] = nextRandom(rng);
    [vy, rng] = nextRandom(rng);
    const x = Math.floor(vx * COLS), y = Math.floor(vy * ROWS);
    // keep the start lane and its surroundings clear
    if (Math.abs(y - cy) <= 1 && x >= cx - 4 && x <= cx + 3) continue;
    const k = x + "," + y;
    if (seen.has(k)) continue;
    seen.add(k);
    obstacles.push({ x, y });
  }
  return { date: dateStr, seed, speed, mode: "walls", obstacles };
}

export function createDailyGame(dateStr) {
  const cfg = dailyConfig(dateStr);
  return createGame({ seed: cfg.seed, speed: cfg.speed, mode: cfg.mode, obstacles: cfg.obstacles });
}
