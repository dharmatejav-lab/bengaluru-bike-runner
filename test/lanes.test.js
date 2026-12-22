import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, sharpestBend, turnDeg } from '../src/lanes.js';

const lat0 = 12.97;
const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
const ll = ([x, y]) => [77.64 + x / kx, lat0 + y / 111320];
const xy = (p) => [(p.lng - 77.64) * kx, (p.lat - lat0) * 111320];

// 100 m north, a right-hand quarter circle of radius 50 m, then 100 m east.
const coords = [[0, 0], [0, 100]];
for (let a = 5; a <= 90; a += 5) {
  const r = (a * Math.PI) / 180;
  coords.push([50 - 50 * Math.cos(r), 100 + 50 * Math.sin(r)]);
}
coords.push([150, 150]);
const track = buildTrack(coords.map(ll));

test('length is straight + arc + straight', () => {
  assert.ok(Math.abs(track.length - (200 + 25 * Math.PI)) < 0.2, String(track.length));
});

test('lanes keep their offset round the curve', () => {
  const centre = [50, 100];
  for (let s = 110; s <= 165; s += 5) {
    for (const lane of [-2.5, 0, 2.5]) {
      const [x, y] = xy(track.at(s, lane));
      const radius = Math.hypot(x - centre[0], y - centre[1]);
      // right of travel is toward the centre of a right-hand bend
      assert.ok(Math.abs(radius - (50 - lane)) < 0.25, `s=${s} lane=${lane} radius=${radius}`);
    }
  }
});

test('heading turns smoothly and the bend is found', () => {
  for (let s = 0; s < track.length - 1; s++) {
    assert.ok(Math.abs(turnDeg(track.headingAt(s), track.headingAt(s + 1))) < 3, `jump at ${s}`);
  }
  const bend = sharpestBend(track);
  assert.ok(bend.s > 100 && bend.s < 180 && bend.turn > 40, JSON.stringify(bend));
});

test('a ride skips a sharp turn at the start of the route', async () => {
  const { fromStraight } = await import('../src/lanes.js');
  const bent = buildTrack([[0, 0], [20, 0], [20, 300]].map(ll)); // 20 m east, then north
  const ride = fromStraight(bent);
  assert.ok(ride.startS >= 20 && ride.startS <= 40, String(ride.startS));
  assert.ok(Math.abs(turnDeg(0, ride.headingAt(0))) < 12);
});
