import { createGame, createDailyGame, dailyConfig, queueDirection, step, tickMs, COLS, ROWS } from "./engine.js";

const $ = (id) => document.getElementById(id);
const canvas = $("board"), ctx = canvas.getContext("2d");
const STORE = "snake-trail-v1";

let prefs = { theme: "dark", sound: true, speed: "classic", walls: "walls", mode: "classic" };
let stats = { games: 0, best: 0, bestLength: 3, totalEaten: 0, dailyBest: 0, dailyStreak: 0, dailyLast: null, dailyPlayed: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(STORE) || "{}");
  prefs = { ...prefs, ...(saved.prefs || {}) };
  stats = { ...stats, ...(saved.stats || {}) };
} catch {}
const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ prefs, stats })); } catch {} };

const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

let game = null, timer = null, running = false, paused = false, countedRun = false;

// --- sound (Web Audio, mutable) ---
let audio = null;
function beep(freq, dur = 0.08, type = "sine", gain = 0.06) {
  if (!prefs.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch {}
}

// --- game setup ---
function newGame() {
  stopTimer(); running = false; paused = false; countedRun = false;
  if (prefs.mode === "daily") {
    game = createDailyGame(todayStr());
  } else {
    game = createGame({ seed: (Math.random() * 2 ** 31) >>> 0, speed: prefs.speed, mode: prefs.walls });
  }
  syncControls(); draw(); updateHud();
  showOverlay("Ready?", prefs.mode === "daily"
    ? "Daily Trail " + todayStr() + " — same stone field for everyone. Speed: " + game.speed + "."
    : "Steer with a swipe, the pad below, or arrow / WASD keys.", "Start");
  $("pause-btn").disabled = true; $("pause-btn").textContent = "Pause";
}

function start() {
  if (!game || !game.alive) newGame();
  hideOverlay(); running = true; paused = false;
  $("pause-btn").disabled = false; $("pause-btn").textContent = "Pause";
  schedule();
}
function schedule() {
  stopTimer();
  if (!running || paused) return;
  timer = setTimeout(tick, tickMs(game));
}
function stopTimer() { if (timer) clearTimeout(timer); timer = null; }

function tick() {
  const before = game.eaten;
  game = step(game);
  if (game.eaten > before) beep(660 + game.eaten * 12, 0.07, "sine");
  draw(); updateHud();
  if (!game.alive) { endRun(); return; }
  schedule();
}

function endRun() {
  running = false; stopTimer();
  $("pause-btn").disabled = true;
  beep(game.won ? 880 : 160, 0.25, game.won ? "sine" : "sawtooth", 0.05);
  if (!countedRun) {
    countedRun = true;
    stats.games++;
    stats.totalEaten += game.eaten;
    stats.best = Math.max(stats.best, game.score);
    stats.bestLength = Math.max(stats.bestLength, game.snake.length);
    if (prefs.mode === "daily") {
      const today = todayStr();
      if (stats.dailyLast !== today) {
        const y = new Date(); y.setDate(y.getDate() - 1);
        const yStr = y.getFullYear() + "-" + String(y.getMonth() + 1).padStart(2, "0") + "-" + String(y.getDate()).padStart(2, "0");
        stats.dailyStreak = stats.dailyLast === yStr ? stats.dailyStreak + 1 : 1;
        stats.dailyLast = today;
        stats.dailyPlayed++;
      }
      stats.dailyBest = Math.max(stats.dailyBest, game.score);
    }
    save();
  }
  updateHud();
  const cause = { wall: "You hit the wall.", obstacle: "You hit a stone.", self: "You crossed your own trail." }[game.deathCause];
  showOverlay(game.won ? "Trail complete!" : "Run over",
    (game.won ? "You filled the board. " : cause + " ") +
    "Score " + game.score + " · length " + game.snake.length +
    (prefs.mode === "daily" ? " · daily streak " + stats.dailyStreak : ""),
    "Play again");
}

function togglePause() {
  if (!running) { if (game && game.alive) start(); return; }
  paused = !paused;
  $("pause-btn").textContent = paused ? "Resume" : "Pause";
  if (paused) { stopTimer(); showOverlay("Paused", "Score " + game.score + " · length " + game.snake.length, "Resume"); }
  else { hideOverlay(); schedule(); }
}

function steer(dir) {
  if (!game) return;
  if (!running && game.alive && !paused) start();
  if (paused) togglePause();
  game = queueDirection(game, dir);
}

// --- rendering ---
function themeColors() {
  const t = document.documentElement.dataset.theme;
  if (t === "light") return { bg: "#E8EEF4", grid: "rgba(15,23,42,.06)", stone: "#94A3B8", stoneEdge: "#64748B" };
  if (t === "felt") return { bg: "#0A4A33", grid: "rgba(248,250,252,.07)", stone: "#7C8DA6", stoneEdge: "#54677F" };
  return { bg: "#16233C", grid: "rgba(248,250,252,.05)", stone: "#64748B", stoneEdge: "#475569" };
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function draw() {
  const size = canvas.width, cell = size / COLS, c = themeColors();
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = c.grid; ctx.lineWidth = 1;
  for (let i = 1; i < COLS; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell); ctx.stroke();
  }
  // stones (original rounded rocks)
  for (const o of game.obstacles) {
    const x = o.x * cell, y = o.y * cell;
    ctx.fillStyle = c.stone; roundRect(x + cell * .12, y + cell * .18, cell * .76, cell * .64, cell * .3); ctx.fill();
    ctx.fillStyle = c.stoneEdge; roundRect(x + cell * .12, y + cell * .58, cell * .76, cell * .24, cell * .12); ctx.fill();
  }
  // food orb
  if (game.food) {
    const fx = (game.food.x + .5) * cell, fy = (game.food.y + .5) * cell;
    ctx.fillStyle = "#F59E0B"; ctx.beginPath(); ctx.arc(fx, fy, cell * .34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath();
    ctx.arc(fx - cell * .11, fy - cell * .12, cell * .1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#10B981"; ctx.lineWidth = Math.max(2, cell * .07);
    ctx.beginPath(); ctx.moveTo(fx, fy - cell * .3); ctx.quadraticCurveTo(fx + cell * .12, fy - cell * .5, fx + cell * .26, fy - cell * .46); ctx.stroke();
  }
  // snake trail, tail to head, emerald gradient
  const n = game.snake.length;
  for (let i = n - 1; i >= 0; i--) {
    const s = game.snake[i], t = n <= 1 ? 0 : i / (n - 1);
    const pad = cell * (0.08 + t * 0.14);
    ctx.fillStyle = i === 0 ? "#34D399" : "hsl(160 84% " + (42 - t * 14) + "%)";
    roundRect(s.x * cell + pad, s.y * cell + pad, cell - pad * 2, cell - pad * 2, cell * .32);
    ctx.fill();
  }
  // eyes on head, facing direction
  const h = game.snake[0], d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[game.dir];
  const px = -d[1], py = d[0];
  ctx.fillStyle = "#06281C";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc((h.x + .5 + d[0] * .16 + px * .18 * side) * cell,
            (h.y + .5 + d[1] * .16 + py * .18 * side) * cell, cell * .09, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!game.alive && !game.won) { ctx.fillStyle = "rgba(239,68,68,.18)"; ctx.fillRect(0, 0, size, size); }
}

// --- HUD / overlay / controls ---
function updateHud() {
  $("hud-score").textContent = game.score;
  $("hud-best").textContent = prefs.mode === "daily" ? Math.max(stats.dailyBest, game.score) : Math.max(stats.best, game.score);
  $("hud-length").textContent = game.snake.length;
  $("hud-streak").textContent = stats.dailyStreak;
}
function showOverlay(title, detail, btn) {
  $("overlay-title").textContent = title;
  $("overlay-detail").textContent = detail;
  $("start-btn").textContent = btn;
  $("overlay").hidden = false;
}
function hideOverlay() { $("overlay").hidden = true; }

function syncControls() {
  document.querySelectorAll("#mode-seg .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === prefs.mode));
  document.querySelectorAll("#speed-seg .seg-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.speed === prefs.speed);
    b.disabled = prefs.mode === "daily";
  });
  document.querySelectorAll("#walls-seg .seg-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.walls === prefs.walls);
    b.disabled = prefs.mode === "daily";
  });
  $("mode-note").textContent = prefs.mode === "daily"
    ? "Daily Trail " + todayStr() + " · " + dailyConfig(todayStr()).obstacles.length + " stones · speed " + dailyConfig(todayStr()).speed + " · streak " + stats.dailyStreak
    : "Swipe on the board, use the pad, or arrow / WASD keys.";
}

document.querySelectorAll("#mode-seg .seg-btn").forEach(b => b.addEventListener("click", () => { prefs.mode = b.dataset.mode; save(); newGame(); }));
document.querySelectorAll("#speed-seg .seg-btn").forEach(b => b.addEventListener("click", () => { prefs.speed = b.dataset.speed; save(); newGame(); }));
document.querySelectorAll("#walls-seg .seg-btn").forEach(b => b.addEventListener("click", () => { prefs.walls = b.dataset.walls; save(); newGame(); }));
$("start-btn").addEventListener("click", () => { if (paused) togglePause(); else if (!game.alive) { newGame(); start(); } else start(); });
$("pause-btn").addEventListener("click", togglePause);
$("pad-pause").addEventListener("click", togglePause);
$("restart-btn").addEventListener("click", () => { newGame(); start(); });

// --- input: unified Pointer Events swipe (mouse/trackpad/touch/pen) + pad + keys ---
let swipeStart = null;
canvas.addEventListener("pointerdown", (e) => {
  swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!swipeStart || e.pointerId !== swipeStart.id) return;
  const dx = e.clientX - swipeStart.x, dy = e.clientY - swipeStart.y;
  if (Math.hypot(dx, dy) < 24) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  swipeStart = { x: e.clientX, y: e.clientY, id: e.pointerId }; // allow chained swipes
});
const endSwipe = () => { swipeStart = null; };
canvas.addEventListener("pointerup", endSwipe);
canvas.addEventListener("pointercancel", endSwipe);

document.querySelectorAll(".pad-btn[data-dir]").forEach(b =>
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); steer(b.dataset.dir); }));

const KEYMAP = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" };
window.addEventListener("keydown", (e) => {
  if (e.key === " " || e.key === "p" || e.key === "P") { e.preventDefault(); togglePause(); return; }
  const dir = KEYMAP[e.key];
  if (dir) { e.preventDefault(); steer(dir); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden && running && !paused) togglePause(); });

// --- topbar ---
$("theme-btn").addEventListener("click", () => {
  const order = ["dark", "felt", "light"];
  prefs.theme = order[(order.indexOf(prefs.theme) + 1) % order.length];
  document.documentElement.dataset.theme = prefs.theme; save(); draw();
});
$("sound-btn").addEventListener("click", () => {
  prefs.sound = !prefs.sound; save();
  $("sound-btn").classList.toggle("off", !prefs.sound);
  if (prefs.sound) beep(660);
});
$("rules-btn").addEventListener("click", () => $("rules-dialog").showModal());
$("stats-btn").addEventListener("click", () => {
  $("stats-body").innerHTML = '<div class="stat-grid">' +
    "<span>Games played</span><b>" + stats.games + "</b>" +
    "<span>Best score</span><b>" + stats.best + "</b>" +
    "<span>Longest trail</span><b>" + stats.bestLength + "</b>" +
    "<span>Orbs eaten</span><b>" + stats.totalEaten + "</b>" +
    "<span>Daily best</span><b>" + stats.dailyBest + "</b>" +
    "<span>Daily streak</span><b>" + stats.dailyStreak + "</b>" +
    "<span>Daily trails played</span><b>" + stats.dailyPlayed + "</b></div>";
  $("stats-dialog").showModal();
});

// crisp canvas on hidpi
function fitCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(rect.width * scale) || 540;
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
  if (game) draw();
}
window.addEventListener("resize", fitCanvas);

document.documentElement.dataset.theme = prefs.theme;
$("sound-btn").classList.toggle("off", !prefs.sound);
newGame();
fitCanvas();
