// Video opening: look at Bengaluru from above, pull back, then dive down to the bike.
export const INTRO_SECONDS = 4.5;
const HEAD = '"Cormorant Garamond", Georgia, serif';
const UI = 'Inter, system-ui, sans-serif';

const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const mix = (a, b, k) => a + (b - a) * k;

// chase: the camera the ride starts with (scene.cameraAt)
export function introCamera(chase, t) {
  const out = Math.min(t / 1.5, 1); // zoom out
  const dive = ease(Math.min(Math.max((t - 1.5) / (INTRO_SECONDS - 1.5), 0), 1)); // zoom in
  const far = mix(2400, 5200, ease(out));
  return {
    lookAt: chase.lookAt,
    distanceM: Math.exp(mix(Math.log(far), Math.log(chase.distanceM), dive)),
    pitch: mix(mix(-42, -52, out), chase.pitch, dive),
    heading: chase.heading - 45 * (1 - dive),
  };
}

export function drawIntro(ctx, t, width) {
  const alpha = Math.min(1, Math.max(0, (3.4 - t) / 0.5));
  if (!alpha) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(250,246,238,.94)';
  ctx.fillRect(60, 250, width - 120, 400);
  ctx.fillStyle = '#fe710c';
  ctx.fillRect(width / 2 - 60, 290, 120, 6);
  ctx.fillStyle = '#161616';
  ctx.font = `600 140px ${HEAD}`;
  ctx.fillText('Bengaluru', width / 2, 440);
  ctx.font = `600 46px ${UI}`;
  ctx.fillText('I built a bike game', width / 2, 530);
  ctx.fillText('on Indiranagar roads.', width / 2, 592);
  ctx.restore();
}
