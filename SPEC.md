# Snake Trail — SPEC

718labs client-only game. Original name and art (emerald trail, amber orb, slate board);
no third-party branding. Zero-build vanilla HTML/CSS/ES modules, GitHub Pages main/root.
Planned URL: https://718labs.github.io/snake-trail/

## Game
- 18×18 grid snake. Eat amber orbs: +10 points, +1 length, slight speed-up per orb.
- Speed levels: Chill 165ms / Classic 118ms / Turbo 82ms per step, floor 55ms.
- Edges: Walls (run ends) or Wrap (exit the other side).
- Death: wall, stone obstacle, or own trail. Chasing the vacating tail cell is safe.
  Reversing into yourself is ignored by the input queue (max 3 queued turns).
- Daily Trail: date-seeded stone field (10–18 stones, start lane kept clear) and food
  sequence, same for everyone that day; speed rotates by seed. Daily streak + daily best
  in localStorage; streak increments once per calendar day played.
- HUD: score, best (daily best in Daily mode), length, daily streak.
- Stats: games, best score, longest trail, orbs eaten, daily best/streak/played.
- Pause (button, pad center, Space/P, auto-pause when tab hidden), restart, game-over overlay.

## Input (unified Pointer Events)
- Swipe/drag on the board via pointerdown/pointermove — mouse, trackpad, touch, pen one path;
  chained swipes re-anchor for quick double turns. Board has `touch-action:none`.
- On-screen D-pad (pointerdown, 72px targets) for touch/mouse.
- Arrow keys + WASD; Space/P pause. Hover styles gated `@media (hover:hover) and (pointer:fine)`,
  never required. Mobile-first, no horizontal scroll, board `min(100%, 92vw, 520px)`.

## Presentation
- Canvas rendering, HiDPI-aware: checker-free grid, rounded trail segments with emerald
  gradient and direction-facing eyes, amber orb with leaf, rounded stone obstacles.
- Themes: dark (default), felt, light. Web Audio beeps with mute. Rules dialog includes
  permanent "Install on your phone" section. Stats dialog.

## Engine
`src/engine.js` pure/DOM-free/deterministic: `createGame`, `createDailyGame`, `dailyConfig`,
`queueDirection`, `step`, `tickMs`, seeded mulberry32 RNG carried in state, food spawns only
on free cells. AI/demo mode could drive `step` later; not in scope.

## PWA
Manifest standalone, start_url/scope ".", 192/512/maskable icons, Apple/mobile meta tags,
`sw.js` precaches app shell (cache-first static, network-first navigation fallback, old-cache
cleanup), install button via beforeinstallprompt, iOS Share → Add to Home Screen hint.

## Asset versioning
CSS/JS URLs carry `?v=20261223-snake01`; service-worker cache name `snake-trail-20261223-snake01`.
Bump both together on any CSS/JS change.

## Tests
`npm test` — movement, turns/no-reverse, growth/score, wall/wrap/self/obstacle collision,
tail-vacate safety, food spawn determinism/free-cell, daily determinism/start-lane,
speed ordering/floor, random-playout invariants, PWA wiring, pointer-input wiring.
`npm run check` — syntax check app/engine/pwa/sw.
