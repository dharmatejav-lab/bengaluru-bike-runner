// Original bike and rider, drawn in code. Classic single-cylinder styling; no logo, name, badge or copied art.
// A tiny 3D line model in metres (x right, y up, z forward from the rear axle), seen from behind and to the right.
const YAW = 0.68;   // how far the front swings left on screen, per metre forward
const RISE = 0.24;  // how far up the screen, per metre forward (camera looks down)
const P = (x, y, z) => [x - (z - 0.65) * YAW, -(y + (z - 0.65) * RISE)];

const BLACK = '#141518';
const TANK = '#1f4d46';
const CREAM = '#e8dcc0';

function path(ctx, pts, close) {
  ctx.beginPath();
  pts.forEach(([x, y, z], i) => ctx[i ? 'lineTo' : 'moveTo'](...P(x, y, z)));
  if (close) ctx.closePath();
}
const line = (ctx, pts, colour, width) => {
  path(ctx, pts);
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.stroke();
};
const solid = (ctx, pts, colour) => {
  path(ctx, pts, true);
  ctx.fillStyle = colour;
  ctx.fill();
};
const ball = (ctx, [x, y, z], rx, ry, colour) => {
  ctx.beginPath();
  ctx.ellipse(...P(x, y, z), rx, ry, 0, 0, 2 * Math.PI);
  ctx.fillStyle = colour;
  ctx.fill();
};

// Wheel in the y-z plane: tyre, chrome rim, turning spokes, hub.
function wheel(ctx, z, phase) {
  const ring = (r) => Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * 2 * Math.PI;
    return [0, 0.33 + r * Math.sin(a), z + r * Math.cos(a)];
  });
  for (let i = 0; i < 16; i++) {
    const a = phase + (i / 16) * 2 * Math.PI;
    line(ctx, [[0, 0.33, z], [0, 0.33 + 0.25 * Math.sin(a), z + 0.25 * Math.cos(a)]], '#c9ced4', 0.008);
  }
  path(ctx, ring(0.26), true);
  ctx.strokeStyle = '#dfe3e8';
  ctx.lineWidth = 0.03;
  ctx.stroke();
  path(ctx, ring(0.32), true);
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 0.1;
  ctx.stroke();
  ball(ctx, [0, 0.33, z], 0.05, 0.06, '#9aa0a6');
}

function draw(ctx, phase) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // front end
  wheel(ctx, 1.38, phase);
  for (const x of [-0.09, 0.09]) line(ctx, [[x, 0.33, 1.38], [x, 0.98, 1.12]], '#b9bfc6', 0.05);
  solid(ctx, [[-0.08, 0.66, 1.18], [-0.08, 0.7, 1.5], [0.08, 0.7, 1.55], [0.1, 0.6, 1.7], [0.06, 0.58, 1.25]], TANK); // front fender
  ball(ctx, [0, 0.93, 1.27], 0.13, 0.13, TANK);        // round headlamp shell
  ball(ctx, [-0.05, 0.945, 1.34], 0.085, 0.1, '#f4ecd2'); // lens
  line(ctx, [[-0.38, 1.1, 1.02], [-0.18, 1.04, 1.1], [0.18, 1.04, 1.1], [0.38, 1.1, 1.02]], '#c9ced4', 0.035);
  for (const x of [-0.38, 0.38]) {
    line(ctx, [[x, 1.1, 1.02], [x * 1.12, 1.11, 0.98]], BLACK, 0.06); // grips
    line(ctx, [[x, 1.11, 1.02], [x * 1.15, 1.27, 1.04]], '#b9bfc6', 0.015);
    ball(ctx, [x * 1.15, 1.29, 1.04], 0.055, 0.045, '#dfe3e8');       // round mirrors
  }

  // frame, engine
  line(ctx, [[0, 0.95, 1.12], [0, 0.45, 0.82], [0, 0.34, 0.45], [0, 0.33, 0]], BLACK, 0.07);
  solid(ctx, [[0.14, 0.26, 0.42], [0.14, 0.3, 0.88], [0.14, 0.52, 0.86], [0.14, 0.5, 0.46]], '#8d9298'); // crankcase
  ball(ctx, [0.15, 0.39, 0.55], 0.11, 0.12, '#c3c8ce');
  solid(ctx, [[0.1, 0.5, 0.64], [0.1, 0.52, 0.84], [0.1, 0.72, 0.9], [0.1, 0.7, 0.7]], '#4a4e54');     // one upright cylinder
  for (let i = 0; i < 4; i++) line(ctx, [[0.12, 0.54 + i * 0.047, 0.62 + i * 0.012], [0.12, 0.56 + i * 0.047, 0.88 + i * 0.012]], '#b9bfc6', 0.014);

  // teardrop tank: round and tall at the front, tapering to the seat
  path(ctx, [[0, 0.82, 0.56]], false);
  ctx.beginPath();
  ctx.moveTo(...P(0, 0.82, 0.55));
  ctx.bezierCurveTo(...P(0.1, 1.0, 0.7), ...P(0.24, 1.12, 1.0), ...P(0.04, 1.06, 1.12));
  ctx.bezierCurveTo(...P(-0.24, 1.04, 1.12), ...P(-0.24, 0.84, 0.95), ...P(0, 0.82, 0.55));
  ctx.fillStyle = TANK;
  ctx.fill();
  line(ctx, [[0.07, 0.9, 0.68], [0.12, 0.96, 0.88], [0.08, 0.97, 1.04]], CREAM, 0.022); // pin stripe
  ball(ctx, [0, 1.07, 0.95], 0.035, 0.022, '#dfe3e8'); // filler cap

  // side box, chrome exhaust on the right
  solid(ctx, [[0.13, 0.52, 0.22], [0.13, 0.52, 0.52], [0.13, 0.74, 0.5], [0.13, 0.7, 0.24]], TANK);
  line(ctx, [[0.12, 0.62, 0.86], [0.2, 0.34, 0.92], [0.22, 0.27, 0.55]], '#c9ced4', 0.05);
  line(ctx, [[0.22, 0.27, 0.55], [0.24, 0.3, -0.34]], '#9aa0a6', 0.1);
  line(ctx, [[0.22, 0.31, 0.5], [0.24, 0.34, -0.3]], '#f1f4f7', 0.028);
  ball(ctx, [0.24, 0.3, -0.35], 0.045, 0.045, BLACK);

  // rear end
  wheel(ctx, 0, phase);
  for (const x of [-0.14, 0.14]) line(ctx, [[x, 0.36, 0], [x, 0.74, 0.14]], '#b9bfc6', 0.045); // shocks
  solid(ctx, [[-0.12, 0.6, -0.34], [-0.13, 0.76, -0.08], [-0.1, 0.74, 0.3], [0.1, 0.74, 0.3], [0.13, 0.76, -0.08], [0.12, 0.6, -0.34]], TANK); // fender
  ball(ctx, [0, 0.66, -0.34], 0.055, 0.04, '#e0322b');
  solid(ctx, [[-0.07, 0.5, -0.37], [0.07, 0.5, -0.37], [0.07, 0.6, -0.36], [-0.07, 0.6, -0.36]], '#f2f2f2'); // blank plate

  // sprung solo seat: two coil springs under a saddle
  for (const x of [-0.11, 0.11]) {
    line(ctx, Array.from({ length: 9 }, (_, i) => [x + (i % 2 ? 0.035 : -0.035), 0.75 + i * 0.012, 0.22]), '#dfe3e8', 0.012);
  }
  solid(ctx, [[-0.17, 0.87, 0.2], [-0.12, 0.89, 0.42], [0, 0.88, 0.58], [0.12, 0.89, 0.42], [0.17, 0.87, 0.2], [0, 0.85, 0.14]], '#6b4329');

  // rider
  for (const s of [-1, 1]) {
    line(ctx, [[s * 0.08, 0.93, 0.33], [s * 0.2, 0.84, 0.72], [s * 0.21, 0.4, 0.82]], '#2c3550', 0.095); // legs
    line(ctx, [[s * 0.2, 0.37, 0.82], [s * 0.21, 0.35, 0.98]], BLACK, 0.09);
    line(ctx, [[s * 0.14, 1.34, 0.48], [s * 0.3, 1.18, 0.72], [s * 0.38, 1.11, 1.0]], '#e0701c', 0.07); // arms
  }
  solid(ctx, [[-0.09, 0.93, 0.3], [-0.16, 1.36, 0.46], [-0.07, 1.43, 0.5], [0.07, 1.43, 0.5], [0.16, 1.36, 0.46], [0.09, 0.93, 0.3]], '#f07d22');
  ball(ctx, [0, 1.56, 0.56], 0.125, 0.135, CREAM); // helmet
  line(ctx, [[0, 1.69, 0.56], [0, 1.6, 0.46]], TANK, 0.035); // helmet stripe
}

/**
 * x, y: screen point on the road under the middle of the bike. pxPerM: screen pixels per metre there.
 * lean in radians (+ right), lift in metres, squash 1 = normal (<1 flattened).
 */
export function drawBike(ctx, { x, y, pxPerM, lean = 0, lift = 0, squash = 1, phase = 0 }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pxPerM, pxPerM);
  // shadow stays on the road
  ctx.fillStyle = `rgba(0,0,0,${0.35 / (1 + lift)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.45, 0.2, 0.9, 0, 2 * Math.PI);
  ctx.fill();
  ctx.translate(0, -lift);
  ctx.rotate(lean);
  ctx.scale(1 / Math.sqrt(squash), squash);
  draw(ctx, phase);
  ctx.restore();
}
