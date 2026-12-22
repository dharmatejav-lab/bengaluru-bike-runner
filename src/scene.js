// The camera, and the flat layer over the world: popups, score and messages.
import { LANE_M, score } from './game.js';

const UI = 'Inter, system-ui, sans-serif';

export const newSceneState = () => ({ landedAt: -1, airborne: false, popups: [], shakeAt: -9 });

export function addEvents(scene, events, game, time) {
  for (const e of events) {
    const text = e === 'nearmiss' ? 'NEAR MISS +25' : e === 'boost' ? 'BOOST!' : e === 'hop' ? 'CLEAN HOP +15' : e === 'bump' ? 'BUMP!' : e === 'coin' && game.streak >= 3 ? `COIN STREAK x${game.streak}` : null;
    if (e === 'land' || e === 'bump') scene.shakeAt = time;
    if (!text) continue;
    if (e === 'coin') scene.popups = scene.popups.filter((p) => !p.text.startsWith('COIN'));
    scene.popups.push({ text, at: time });
  }
  scene.popups = scene.popups.filter((p) => time - p.at < 1);
}

// Smoothed so the camera does not jitter when ground tiles sharpen.
let lastAlt;
function steadyAlt(value) {
  lastAlt = lastAlt === undefined || Math.abs(value - lastAlt) > 3 ? value : lastAlt + (value - lastAlt) * 0.12;
  return lastAlt;
}

export function cameraAt(view, track, s, lane, wobble = 0) {
  const bike = track.at(s, lane * LANE_M * 0.6);
  const heading = track.headingAt(s + 6, 16);
  // Look 6 m straight ahead of the bike, not along the route, so a sharp turn cannot push it off-screen.
  const h = (heading * Math.PI) / 180;
  const lat = bike.lat + (6 * Math.cos(h)) / 111320;
  const lng = bike.lng + (6 * Math.sin(h)) / (111320 * Math.cos((bike.lat * Math.PI) / 180));
  return { lookAt: { lng, lat, altitudeM: steadyAlt(view.groundHeightAt(lng, lat)) }, distanceM: 14, heading, pitch: -16 + wobble };
}

export function aim(view, track, s, lane, scene, time = 0) {
  const age = scene ? time - scene.shakeAt : 9;
  view.setCamera(cameraAt(view, track, s, lane, age >= 0 && age < 0.25 ? Math.sin(age * 60) * 0.5 * (1 - age * 4) : 0));
}

const label = (ctx, text, x, y, size, color = '#fff', align = 'left') => {
  ctx.font = `800 ${Math.round(size)}px ${UI}`;
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.18;
  ctx.strokeStyle = 'rgba(0,0,0,.8)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
};

export function drawPopups(ctx, view, track, game, scene, time, width) {
  const p = track.at(game.s, game.lane * LANE_M);
  const head = view.worldToScreen({ lng: p.lng, lat: p.lat, altitudeM: view.groundHeightAt(p.lng, p.lat) + 2.3 });
  if (!head.visible) return;
  for (const pop of scene.popups) {
    const age = time - pop.at;
    if (age < 0 || age > 1) continue;
    ctx.globalAlpha = 1 - age;
    label(ctx, pop.text, head.x, head.y - age * width * 0.09, width * 0.055, '#ffd21a', 'center');
    ctx.globalAlpha = 1;
  }
}

// Score and messages, sized for a phone. The bottom-left corner stays free for the map credit.
export function drawHud(ctx, game, width, heightPx, { restartHint, logos = [], bare } = {}) {
  const u = Math.min(width, heightPx) / 1080;
  let right = width - 30 * u;
  for (const img of logos) {
    const h = 66 * u;
    const w = (h * img.naturalWidth) / img.naturalHeight;
    right -= w + 16 * u;
    ctx.fillStyle = 'rgba(20,16,12,.45)';
    ctx.beginPath();
    ctx.roundRect(right - 6 * u, 28 * u, w + 28 * u, h + 20 * u, 18 * u);
    ctx.fill();
    ctx.drawImage(img, right + 8 * u, 38 * u, w, h);
    right -= 12 * u;
  }
  if (bare) return;
  label(ctx, 'SCORE', 40 * u, 68 * u, 34 * u);
  label(ctx, String(score(game)), 36 * u, 170 * u, 112 * u);
  label(ctx, `COINS ${game.coins}`, 40 * u, 238 * u, 54 * u, '#ffd21a');
  if (game.over) {
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(0, heightPx * 0.3, width, 340 * u);
    label(ctx, 'GAME OVER', width / 2, heightPx * 0.3 + 150 * u, 124 * u, '#fff', 'center');
    label(ctx, restartHint ?? 'Restarting…', width / 2, heightPx * 0.3 + 262 * u, 58 * u, '#fe710c', 'center');
  }
}
