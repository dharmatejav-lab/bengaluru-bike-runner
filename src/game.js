// Game rules only: no drawing, no sound, no map. s = metres along the route; lanes are -1, 0, 1.
export const LANE_M = 2.5;
const JUMP_V = 4.8;
const DUCK_S = 0.6;

// Box sizes in metres (length along the road, width across). The 3D models are drawn at these sizes.
export const SIZE = {
  bike: { len: 2.1, w: 1.0 },
  'indian-auto-rickshaw': { len: 2.7, w: 1.6 },
  'auto-rickshaw': { len: 2.6, w: 1.3 },
  'classic-indian-sedan-car': { len: 4.2, w: 1.9 },
  'low-poly-black-car': { len: 4.2, w: 1.85 },
  'low-poly-taxi': { len: 3.9, w: 1.8 },
  barricade: { len: 0.4, w: 1.8, top: 0.55 },
  boom: { len: 0.3, w: 2.2 },
  pothole: { len: 1.2, w: 1.2 },
  coin: { len: 0.8, w: 0.8 },
  boost: { len: 1.0, w: 1.0 },
};
export const VEHICLES = ['indian-auto-rickshaw', 'auto-rickshaw', 'classic-indian-sedan-car', 'low-poly-black-car', 'low-poly-taxi'];
export const sizeOf = (it) => SIZE[it.type === 'auto' ? it.model ?? VEHICLES[0] : it.type];

export function newGame(items) {
  return {
    items: items.map((it, id) => ({ ...it, id })),
    s: 0, speed: 8, lane: 0, target: 0, jumpT: null, duckLeft: 0,
    coins: 0, bonus: 0, streak: 0, lastCoin: -9, boost: 0, slow: 0, over: false, time: 0,
  };
}

export const height = (g) => (g.jumpT === null ? 0 : Math.max(0, JUMP_V * g.jumpT - 4.9 * g.jumpT ** 2));
export const score = (g) => Math.floor(g.s) + g.coins * 10 + g.bonus;
export const speedAt = (s) => Math.min(8 + s / 40, 14);

export function press(g, input) {
  if (g.over) return [];
  if (input === 'horn') return ['horn'];
  if (input === 'left' && g.target > -1) { g.target--; return ['lane']; }
  if (input === 'right' && g.target < 1) { g.target++; return ['lane']; }
  if (input === 'jump' && g.jumpT === null) { g.jumpT = 0; g.duckLeft = 0; return ['jump']; }
  if (input === 'duck' && g.jumpT === null) { g.duckLeft = DUCK_S; return ['duck']; }
  return [];
}

export function tick(g, dt) {
  const events = [];
  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)); // small steps: nothing can pass through a box
  for (let i = 0; i < steps && !g.over; i++) step(g, dt / steps, events);
  return events;
}

function step(g, dt, events) {
  g.time += dt;
  g.boost = Math.max(0, g.boost - dt);
  g.slow = Math.max(0, g.slow - dt);
  g.speed = speedAt(g.s) * (g.boost ? 1.35 : 1) * (g.slow ? 0.6 : 1);
  const before = g.s;
  const laneBefore = g.lane;
  g.s += g.speed * dt;
  g.lane += (g.target - g.lane) * Math.min(dt * 9, 1);
  g.duckLeft = Math.max(0, g.duckLeft - dt);
  if (g.jumpT !== null) {
    g.jumpT += dt;
    if (g.jumpT > 0.2 && height(g) === 0) { g.jumpT = null; events.push('land'); }
  }
  for (const it of g.items) {
    if (it.done) continue;
    const relBefore = it.s - before;
    if (it.v) it.s += it.v * dt; // slow traffic
    const passed = relBefore > 0 && it.s - g.s <= 0;
    if (it.type === 'puddle') continue;
    if (it.type === 'breaker') { // across the whole road: hop it, or lose speed
      if (passed) {
        if (height(g) > 0.1) { g.bonus += 15; events.push('hop'); } else { g.slow = 0.8; events.push('bump'); }
      }
      continue;
    }
    const size = sizeOf(it);
    const halfLen = (size.len + SIZE.bike.len) / 2;
    const halfW = (size.w + SIZE.bike.w) / 2;
    const x = (it.lane - g.lane) * LANE_M;
    const inside = Math.abs(it.s - g.s) < halfLen && Math.abs(x) < halfW;
    if (inside && it.type === 'coin') {
      it.done = true;
      g.coins++;
      g.streak = g.time - g.lastCoin < 1.5 ? g.streak + 1 : 1;
      g.lastCoin = g.time;
      if (g.streak >= 3) g.bonus += 5;
      events.push('coin');
    } else if (inside && it.type === 'boost') {
      it.done = true;
      g.boost = 4;
      events.push('boost');
    } else if (inside) {
      const cleared = (it.type === 'barricade' && height(g) >= size.top) // only barricades can be jumped
        || (it.type === 'boom' && g.duckLeft > 0)
        || (it.type === 'pothole' && height(g) > 0.2);
      if (cleared) continue;
      // Crash at first contact: back the bike out so the two never overlap.
      if (relBefore >= halfLen) g.s = it.s - halfLen - 0.02;
      else if (Math.abs((it.lane - laneBefore) * LANE_M) >= halfW) g.lane = it.lane - Math.sign(x) * ((halfW + 0.02) / LANE_M);
      else if (it.type === 'barricade') g.jumpT = 0.85; // came down on it: rest on top
      g.over = true;
      events.push('crash');
      return;
    }
    const gap = Math.abs(x) - halfW;
    if (it.type === 'auto' && passed && gap > 0 && gap < 1.6) {
      g.bonus += 25;
      events.push('nearmiss');
    }
  }
}

// Endless course. Slow traffic keeps to the left lane and each row holds at most one fixed hazard in the
// other two, so no stretch of road ever has all three lanes blocked.
export function randomCourse(length, random = Math.random) {
  const items = [];
  const pick = (list) => list[Math.floor(random() * list.length)];
  let row = 0;
  for (let s = 40; s < length - 30; s += 22, row++) {
    const roll = random();
    const lane = pick([0, 1]);
    if (row % 9 === 4) items.push({ type: 'breaker', s, lane: 0 });
    else if (row % 11 === 7) items.push({ type: 'boost', s, lane });
    else if (roll < 0.35) { const l = pick([-1, 0, 1]); for (let i = 0; i < 5; i++) items.push({ type: 'coin', s: s + i * 2.5, lane: l }); }
    else if (roll < 0.55) items.push({ type: 'auto', model: pick(VEHICLES), s, lane }); // stopped vehicle
    else items.push({ type: roll < 0.75 ? 'barricade' : roll < 0.9 ? 'pothole' : 'boom', s, lane });
    if (random() < 0.25) items.push({ type: 'puddle', s: s + 11, lane: pick([-1, 0, 1]) });
  }
  for (let s = 70; s < length - 30; s += 55 + random() * 30) items.push({ type: 'auto', model: pick(VEHICLES), s, lane: -1, v: 3.5 });
  return items;
}

// ---- The recorded demo: a fixed course and fixed button presses, by time in seconds. ----

export const DEMO_SECONDS = 23.5;
const GAME_OVER_SECONDS = 1.5;
export const DEMO_PRESSES = [[1.4, 'horn'], [2.9, 'left'], [6.6, 'jump'], [8.4, 'right'], [12.55, 'duck'], [14.0, 'right']];
const AFTER_RESTART = [[1.5, 'left'], [3.1, 'right']];

// Distance reached after t seconds of riding, stepped as tick() does.
export function distanceAt(t, fps = 30) {
  let s = 0;
  for (let i = 0; i < Math.round(t * fps) * 4; i++) s += speedAt(s) / (fps * 4);
  return s;
}

export function demoCourse() {
  const items = [];
  const put = (type, t, lane, model) => items.push({ type, s: distanceAt(t), lane, model });
  const coinLine = (from, lane, n) => { for (let i = 0; i < n; i++) put('coin', from + i * 0.25, lane); };
  put('puddle', 2, 0);
  coinLine(3.6, -1, 8);
  put('barricade', 7.0, -1);
  coinLine(9.0, 0, 5);
  put('puddle', 9.8, 1);
  put('auto', 10.8, 1, 'classic-indian-sedan-car'); // near miss
  put('auto', 12.2, -1, 'low-poly-taxi');
  put('boom', 12.8, 0); // duck under
  coinLine(14.8, 1, 6);
  put('auto', 17.5, 1, 'indian-auto-rickshaw'); // crash
  return items;
}

export function demoCourseAfterRestart() {
  const items = [];
  for (let i = 0; i < 6; i++) items.push({ type: 'coin', s: distanceAt(1.9 + i * 0.25), lane: -1 });
  for (let i = 0; i < 4; i++) items.push({ type: 'coin', s: distanceAt(3.4 + i * 0.25), lane: 0 });
  items.push({ type: 'auto', model: 'auto-rickshaw', s: distanceAt(3.6), lane: 1 });
  return items;
}

// Runs the whole demo and returns the state of every frame, so picture and sound share one timeline.
export function demoFrames(fps = 30) {
  let game = newGame(demoCourse());
  const presses = [...DEMO_PRESSES];
  const frames = [];
  let restartAt = null;
  for (let i = 0; i < DEMO_SECONDS * fps; i++) {
    const t = i / fps;
    const events = [];
    if (restartAt !== null && t >= restartAt) {
      presses.splice(0, presses.length, ...AFTER_RESTART.map(([at, key]) => [restartAt + at, key]));
      restartAt = null;
      game = newGame(demoCourseAfterRestart());
      events.push('restart');
    }
    while (presses.length && presses[0][0] <= t) events.push(...press(game, presses.shift()[1]));
    events.push(...tick(game, 1 / fps));
    if (events.includes('crash')) restartAt = t + GAME_OVER_SECONDS;
    frames.push({ t, events, game: { ...game, items: game.items.map((it) => ({ ...it })) } });
  }
  return frames;
}
