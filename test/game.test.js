import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, press, tick, randomCourse, demoFrames, sizeOf, SIZE, LANE_M, VEHICLES, height } from '../src/game.js';

const run = (g, seconds, check) => {
  const seen = [];
  for (let i = 0; i < seconds * 30; i++) { seen.push(...tick(g, 1 / 30)); check?.(g); }
  return seen;
};
// true when the bike's box and an item's box overlap on the road
const overlaps = (g, it) => Math.abs(it.s - g.s) < (sizeOf(it).len + SIZE.bike.len) / 2 - 1e-6 && Math.abs(it.lane - g.lane) * LANE_M < (sizeOf(it).w + SIZE.bike.w) / 2 - 1e-6;

test('every vehicle stops the bike before any overlap, and cannot be jumped', () => {
  for (const model of VEHICLES) {
    for (const jumpAt of [null, 1.6]) {
      const g = newGame([{ type: 'auto', model, s: 20, lane: 0 }]);
      if (jumpAt) { run(g, jumpAt); press(g, 'jump'); }
      assert.ok(run(g, 4, (x) => assert.ok(!overlaps(x, x.items[0]), model)).includes('crash'), model);
    }
  }
});

test('steering into the side of a car crashes without overlap', () => {
  const g = newGame([{ type: 'auto', model: 'low-poly-black-car', s: 20, lane: 0 }]);
  press(g, 'left');
  run(g, 2.2); // alongside, one lane left
  press(g, 'right');
  assert.ok(run(g, 1, (x) => assert.ok(!overlaps(x, x.items[0]))).includes('crash'));
});

test('only a jump clears a barricade, with no overlap below its top', () => {
  assert.ok(run(newGame([{ type: 'barricade', s: 20, lane: 0 }]), 4, (x) => assert.ok(!overlaps(x, x.items[0]))).includes('crash'));
  const g = newGame([{ type: 'barricade', s: 20, lane: 0 }]);
  run(g, 2);
  press(g, 'jump');
  const seen = run(g, 2, (x) => assert.ok(!overlaps(x, x.items[0]) || height(x) >= SIZE.barricade.top));
  assert.ok(!seen.includes('crash'));
});

test('a boom needs a duck', () => {
  const g = newGame([{ type: 'boom', s: 20, lane: 0 }]);
  run(g, 2.2);
  press(g, 'duck');
  assert.ok(!run(g, 1).includes('crash'));
});

test('near miss only outside the box', () => {
  const g = newGame([{ type: 'auto', model: 'low-poly-taxi', s: 20, lane: 1 }]);
  const seen = run(g, 3);
  assert.ok(seen.includes('nearmiss') && !seen.includes('crash'));
});

test('traffic never blocks all three lanes', () => {
  for (let i = 0; i < 200; i++) {
    const items = randomCourse(1500);
    assert.ok(items.filter((it) => it.v).every((it) => it.lane === -1));
    const fixed = items.filter((it) => !it.v && ['auto', 'barricade', 'pothole', 'boom'].includes(it.type));
    assert.ok(fixed.every((it) => it.lane >= 0));
    for (let k = 1; k < fixed.length; k++) assert.ok(fixed[k].s - fixed[k - 1].s >= 22);
  }
});

test('boost, coin streak and speed breaker', () => {
  const g = newGame([{ type: 'boost', s: 10, lane: 0 }, ...[20, 22.5, 25].map((s) => ({ type: 'coin', s, lane: 0 })), { type: 'breaker', s: 40, lane: 0 }]);
  const seen = run(g, 5);
  assert.ok(seen.includes('boost') && seen.includes('bump'));
  assert.equal(g.coins, 3);
  assert.equal(g.bonus, 5);
});

test('the demo shows every beat in order, with a 1.5 s game over', () => {
  const frames = demoFrames();
  const log = frames.flatMap((f) => f.events.map((e) => [e, f.t]));
  const first = (name) => log.find(([e]) => e === name)?.[1];
  const count = (name) => log.filter(([e]) => e === name).length;
  assert.equal(count('crash'), 1, JSON.stringify(log));
  assert.ok(first('lane') < first('coin'));
  assert.ok(first('coin') < first('jump') && first('jump') < first('land'));
  assert.ok(first('nearmiss') > first('land') && first('nearmiss') < first('crash'));
  assert.equal(count('duck'), 1);
  assert.ok(first('crash') > 16 && first('crash') < 18.5);
  assert.ok(Math.abs(first('restart') - first('crash') - 1.5) < 0.05);
  assert.equal(frames.at(-1).game.over, false);
  assert.ok(count('coin') >= 20, `coins ${count('coin')}`);
});
