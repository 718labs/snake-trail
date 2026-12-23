import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, createDailyGame, dailyConfig, queueDirection, step, tickMs, COLS, ROWS } from "../src/engine.js";

test("starts length 3 moving right, food on a free cell", () => {
  const g = createGame({ seed: 42 });
  assert.equal(g.snake.length, 3);
  assert.equal(g.dir, "right");
  assert.ok(g.food && !g.snake.some(s => s.x === g.food.x && s.y === g.food.y));
});

test("movement advances head, tail follows, length constant", () => {
  let g = createGame({ seed: 1 });
  const head = g.snake[0];
  g = step(g);
  assert.deepEqual(g.snake[0], { x: head.x + 1, y: head.y });
  assert.equal(g.snake.length, 3);
  assert.equal(g.score, 0);
});

test("queued turn applies next step; reversing is ignored", () => {
  let g = createGame({ seed: 1 });
  g = queueDirection(g, "left");
  assert.equal(g.queue.length, 0);
  g = queueDirection(g, "up");
  g = step(g);
  assert.equal(g.dir, "up");
});

test("eating grows by one, scores 10, respawns food off the snake", () => {
  let g = createGame({ seed: 7 });
  g = { ...g, food: { x: g.snake[0].x + 1, y: g.snake[0].y } };
  g = step(g);
  assert.equal(g.snake.length, 4);
  assert.equal(g.score, 10);
  assert.equal(g.eaten, 1);
  assert.ok(!g.snake.some(s => s.x === g.food.x && s.y === g.food.y));
});

test("wall collision ends run in walls mode", () => {
  let g = createGame({ seed: 1, mode: "walls" });
  g = { ...g, snake: [{ x: COLS - 1, y: 5 }, { x: COLS - 2, y: 5 }, { x: COLS - 3, y: 5 }], food: { x: 0, y: 0 } };
  g = step(g);
  assert.equal(g.alive, false);
  assert.equal(g.deathCause, "wall");
});

test("wrap mode exits the other side", () => {
  let g = createGame({ seed: 1, mode: "wrap" });
  g = { ...g, snake: [{ x: COLS - 1, y: 5 }, { x: COLS - 2, y: 5 }, { x: COLS - 3, y: 5 }], food: { x: 3, y: 3 } };
  g = step(g);
  assert.equal(g.alive, true);
  assert.deepEqual(g.snake[0], { x: 0, y: 5 });
});

test("self collision ends run; chasing the vacating tail is safe", () => {
  let g = createGame({ seed: 1 });
  // head moving right into its own body segment
  g = { ...g, dir: "right", queue: [], food: { x: 0, y: 0 },
    snake: [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }, { x: 6, y: 4 }] };
  assert.equal(step(g).deathCause, "self");
  // head moving right into the tail cell, which vacates this step
  g = { ...g, snake: [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }] };
  const after = step(g);
  assert.equal(after.alive, true);
  assert.deepEqual(after.snake[0], { x: 6, y: 5 });
});

test("obstacle collision ends run; food never spawns on obstacles", () => {
  let g = createGame({ seed: 3, obstacles: [{ x: 10, y: 9 }] });
  assert.ok(!(g.food.x === 10 && g.food.y === 9));
  g = { ...g, snake: [{ x: 9, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 9 }], food: { x: 0, y: 0 } };
  const after = step(g);
  assert.equal(after.alive, false);
  assert.equal(after.deathCause, "obstacle");
});

test("food spawn is deterministic for a seed and always on free cells", () => {
  const a = createGame({ seed: 123 }), b = createGame({ seed: 123 });
  assert.deepEqual(a.food, b.food);
  for (let seed = 0; seed < 200; seed++) {
    const g = createGame({ seed, obstacles: [{ x: 2, y: 2 }, { x: 15, y: 15 }] });
    assert.ok(g.food.x >= 0 && g.food.x < COLS && g.food.y >= 0 && g.food.y < ROWS);
    assert.ok(!g.snake.some(s => s.x === g.food.x && s.y === g.food.y));
    assert.ok(!g.obstacles.some(o => o.x === g.food.x && o.y === g.food.y));
  }
});

test("daily config is deterministic, obstacles clear of start lane", () => {
  const a = dailyConfig("2026-12-23"), b = dailyConfig("2026-12-23");
  assert.deepEqual(a, b);
  assert.ok(a.obstacles.length >= 10 && a.obstacles.length <= 18);
  const cy = Math.floor(ROWS / 2), cx = Math.floor(COLS / 2);
  for (const o of a.obstacles)
    assert.ok(!(Math.abs(o.y - cy) <= 1 && o.x >= cx - 4 && o.x <= cx + 3));
  const g1 = createDailyGame("2026-12-23"), g2 = createDailyGame("2026-12-23");
  assert.deepEqual(g1.food, g2.food);
  assert.deepEqual(g1.obstacles, g2.obstacles);
  assert.notDeepEqual(dailyConfig("2026-12-24").obstacles, a.obstacles);
});

test("speed levels order and acceleration floor", () => {
  const chill = createGame({ speed: "chill" }), turbo = createGame({ speed: "turbo" });
  assert.ok(tickMs(chill) > tickMs(turbo));
  assert.ok(tickMs({ ...turbo, eaten: 500 }) >= 55);
});

test("random playouts keep invariants", () => {
  let rng = 99;
  const rand = () => { rng = (Math.imul(rng, 1103515245) + 12345) >>> 0; return rng / 2 ** 32; };
  for (let game = 0; game < 30; game++) {
    let g = createGame({ seed: game * 17 + 1, mode: game % 2 ? "wrap" : "walls" });
    for (let t = 0; t < 400 && g.alive; t++) {
      if (rand() < 0.4) g = queueDirection(g, ["up", "down", "left", "right"][Math.floor(rand() * 4)]);
      g = step(g);
      assert.equal(g.snake.length, 3 + g.eaten);
      assert.equal(g.score, g.eaten * 10);
      const seen = new Set(g.snake.map(s => s.x + "," + s.y));
      assert.equal(seen.size, g.snake.length);
    }
  }
});
