// Route geometry: distance along a [lng, lat] line, heading, and lane offsets.
const M_PER_DEG = 111320;
const rad = Math.PI / 180;

export function buildTrack(coords) {
  const points = coords.filter((c, i) => i === 0 || c[0] !== coords[i - 1][0] || c[1] !== coords[i - 1][1]);
  if (points.length < 2) throw new Error('route needs two different points');
  const kx = M_PER_DEG * Math.cos(points[0][1] * rad);
  const xy = points.map(([lng, lat]) => [(lng - points[0][0]) * kx, (lat - points[0][1]) * M_PER_DEG]);
  const cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  const length = cum[cum.length - 1];

  const xyAt = (s) => {
    const d = Math.min(Math.max(s, 0), length);
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    const t = (d - cum[lo]) / (cum[hi] - cum[lo]);
    return [xy[lo][0] + t * (xy[hi][0] - xy[lo][0]), xy[lo][1] + t * (xy[hi][1] - xy[lo][1])];
  };

  // Heading over a window, so the bike and camera turn smoothly instead of snapping at vertices.
  const headingAt = (s, window = 6) => {
    const a = xyAt(s - window);
    const b = xyAt(s + window);
    return (Math.atan2(b[0] - a[0], b[1] - a[1]) / rad + 360) % 360;
  };

  // Position at distance s, rightM metres to the right of the route (negative = left).
  const at = (s, rightM = 0) => {
    const [x, y] = xyAt(s);
    const heading = headingAt(s);
    const h = heading * rad;
    return {
      lng: points[0][0] + (x + rightM * Math.cos(h)) / kx,
      lat: points[0][1] + (y - rightM * Math.sin(h)) / M_PER_DEG,
      heading,
    };
  };

  return { length, at, headingAt };
}

export const turnDeg = (a, b) => ((b - a + 540) % 360) - 180;

// Distance along the track where the heading changes most over spanM.
export function sharpestBend(track, spanM = 40, fromM = 50) {
  let best = { s: fromM, turn: 0 };
  for (let s = fromM; s < track.length - spanM; s += 5) {
    const turn = turnDeg(track.headingAt(s), track.headingAt(s + spanM));
    if (Math.abs(turn) > Math.abs(best.turn)) best = { s: s + spanM / 2, turn };
  }
  return best;
}

// Skips a turn or junction at the very start: the ride begins where the next `span` metres run straight.
export function fromStraight(track, span = 60, maxTurn = 12, limit = 400) {
  for (let s0 = 0; s0 <= limit && s0 + span < track.length; s0 += 5) {
    const start = track.headingAt(s0);
    let straight = true;
    for (let d = 5; d <= span; d += 5) if (Math.abs(turnDeg(start, track.headingAt(s0 + d))) > maxTurn) straight = false;
    if (straight) {
      return { startS: s0, length: track.length - s0, at: (s, right) => track.at(s + s0, right), headingAt: (s, window) => track.headingAt(s + s0, window) };
    }
  }
  return track;
}
