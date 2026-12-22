import { ImmersiveView, isSupported, version } from '@mapplsworld/immersive';
import { MapplsClient, decodePolylineToLngLat } from '@mapplsworld/sdk';
import { buildTrack, fromStraight } from './lanes.js';
import { createSounds, EVENT_SOUND } from './sound.js';
import { newGame, press, tick, randomCourse, speedAt } from './game.js';
import { addEvents, aim, cameraAt, drawHud, drawPopups, newSceneState } from './scene.js';
import { createWorld } from './world3d.js';

const BASE = 'https://api.mappls.world';
const PLACES = { // approximate points; the start snaps to the nearest road
  'Indiranagar, 100 Feet Road': { lng: 77.6412, lat: 12.9719 },
  'Koramangala, 80 Feet Road': { lng: 77.6245, lat: 12.9352 },
  'MG Road': { lng: 77.6068, lat: 12.9756 },
  'Domlur': { lng: 77.6387, lat: 12.961 },
  'Ulsoor': { lng: 77.6237, lat: 12.9817 },
  'HSR Layout': { lng: 77.6389, lat: 12.9121 },
};
const $ = (id) => document.getElementById(id);
const report = { immersive: version, isSupported: isSupported(), errors: [] };
window.__report = report;

const timeOfDay = () => document.querySelector('input[name=time]:checked').value;
const scrub = (s) => String(s).replace(/(mpk|msk)_[\w-]+/g, '$1_***').replace(/([?&]key=)[^&\s"']+/g, '$1***');
const show = () => { $('out').textContent = scrub(JSON.stringify(report, null, 1)); };
const fail = (where, e) => {
  const what = [e?.status, e?.code, e?.message ?? e, e?.retryAfterS && `retry after ${e.retryAfterS}s`].filter(Boolean).join(' ');
  report.errors.push(scrub(`${where}: ${what}`));
  $('msg').textContent = scrub(`${where}: ${what}`);
  show();
};

for (const name of Object.keys(PLACES)) { $('spot').add(new Option(name)); $('to').add(new Option(name)); }
$('spot').value = 'Indiranagar, 100 Feet Road';
$('to').value = 'Koramangala, 80 Feet Road';
// in the game, the light-text version of the logo sits on a see-through backing
const hudLogo = Object.assign(new Image(), { src: '/logos/dharmalabs-light.png' });
const shownLogos = () => [hudLogo].filter((i) => i.complete && i.naturalWidth);
// The key comes from .env.local only: it is never typed into the page or written in the code.
const key = import.meta.env.VITE_MAPPLS_KEY ?? '';
if (!key) $('msg').textContent = 'No key found: add VITE_MAPPLS_KEY to .env.local';

let view, track, world, game, scene, sounds, loading = false;
let playing = false, paused = false, recording = false, showFps = false, avg = 1 / 60, slowFor = 0, level = 0, prefetched = 0;

async function load() {
  report.errors = [];
  if ($('spot').value === $('to').value) return fail('places', 'From and To are the same');
  if (!key) return fail('key', 'VITE_MAPPLS_KEY is missing from .env.local');
  report.key = { startsWithMpk: key.startsWith('mpk_'), hasSpaceOrQuote: /[\s"']/.test(key), origin: location.origin };
  const res = await fetch(`${BASE}/v1/immersive/config`, { headers: { 'X-Mappls-Key': key } });
  report.key.http = res.status;
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    return fail('key', { status: res.status, code: error?.code, message: error?.message, retryAfterS: res.headers.get('Retry-After') });
  }
  report.status = 'loading';
  $('msg').textContent = 'Loading Bengaluru…';
  show();

  if (!world) {
    world = await createWorld();
    world.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;object-fit:contain'; // same letterbox as the map while recording
    document.body.append(world.canvas);
  }
  const spot = PLACES[$('spot').value];
  game = null;
  view?.destroy();
  view = new ImmersiveView('world', {
    apiKey: key, baseUrl: BASE, lighting: timeOfDay(), weather: 'clear', quality: 'low', maxPixelRatio: 1,
    camera: { lookAt: spot, distanceM: 250, heading: 0, pitch: -30 },
    credit: { position: 'bottom-left' }, interactive: false, collision: false, // or the map nudges our camera near buildings
  });
  view.on('move', () => { movedAt = performance.now(); drawLayers(); });
  view.on('error', (e) => fail(`engine ${e.layer ?? ''}`, e));
  view.setLayerVisible('life', false); // the engine's own traffic is not part of the game
  view.setLayerVisible('labels', false);
  const road = (await view.standOnRoad(spot, { eyeM: 3, reachM: 200, timeoutMs: 15000 }))?.road;
  if (!road) return fail('road', 'none found here');

  const client = new MapplsClient({ apiKey: key, baseUrl: BASE });
  const answer = await client.routes.directions({
    origin: { lat: road.lat, lng: road.lng, bearing: Math.round(road.bearing) },
    destination: PLACES[$('to').value],
    profile: 'bike', alternatives: false,
  });
  track = fromStraight(buildTrack(decodePolylineToLngLat(answer.routes[0].geometry, 6)));
  report.route = { metres: Math.round(track.length) };

  world.setTime(timeOfDay());
  aim(view, track, 0, 0);
  for (let s = 100; s <= 600; s += 100) view.prefetch(cameraAt(view, track, s, 0)).catch(() => {});
  await view.whenSettled({ timeoutMs: 25000 }); // start only once the road is drawn
  $('start').hidden = true;
  $('play').disabled = $('record').disabled = false;
  report.status = 'ready';
  play();
  window.__ctx = { view, track, world }; // for console checks; holds no key
  show();
}

function reset() {
  scene = newSceneState();
  game = newGame(randomCourse(Math.min(track.length, 3000)));
  paused = false;
  prefetched = 0;
}

function play() {
  sounds ??= createSounds(new AudioContext()); // needs a click
  reset();
  playing = true;
  sounds.startEngine();
}

// Detail drops a step if frames stay slow for two seconds; it never climbs back during a ride.
function watchSpeed(dt) {
  avg += (dt - avg) * 0.05;
  slowFor = avg > 1 / 25 ? slowFor + dt : 0;
  if (slowFor < 2 || level >= 2) return;
  slowFor = 0;
  level++;
  view.setRenderScale(level === 1 ? 0.75 : 0.6);
}

const canvas = $('overlay');
const ctx = canvas.getContext('2d');
const banner = (text, y, size) => {
  ctx.font = `800 ${size}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = size / 5;
  ctx.strokeStyle = '#000';
  ctx.strokeText(text, innerWidth / 2, y);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, innerWidth / 2, y);
  ctx.textAlign = 'left';
};

// Runs inside the map's own frame, so the 3D objects use exactly the camera the map is drawing.
let movedAt = 0;
function drawLayers() {
  if (!game || recording) return;
  const time = performance.now() / 1000;
  world.render(view, track, game, scene, innerWidth, innerHeight, time);
  report.offsetPx = +world.offsetPx(view, track, game).toFixed(1); // measured on the frame just drawn
  const dpr = devicePixelRatio || 1;
  if (canvas.width !== Math.round(innerWidth * dpr) || canvas.height !== Math.round(innerHeight * dpr)) {
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  drawPopups(ctx, view, track, game, scene, time, Math.min(innerWidth, innerHeight));
  drawHud(ctx, game, innerWidth, innerHeight, { restartHint: 'Press R to restart', logos: shownLogos() });
  if (paused) banner('PAUSED · P to resume', innerHeight * 0.45, 28);
  if (showFps) banner(`${Math.round(1 / avg)} FPS · detail step ${level}`, innerHeight - 14, 16);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!game || recording) return;
  const time = now / 1000;
  if (playing && !paused) {
    watchSpeed(dt);
    const events = tick(game, dt);
    addEvents(scene, events, game, time);
    for (const e of events) {
      report.lastEvent = e;
      if (EVENT_SOUND[e]) sounds[EVENT_SOUND[e]]();
      if (e === 'crash') sounds.stopEngine();
    }
    sounds.setSpeed((speedAt(game.s) - 8) / 6);
    if (game.s > prefetched) { // ask for the tiles ahead before we get there
      prefetched = game.s + 150;
      view.prefetch(cameraAt(view, track, game.s + 300, 0)).catch(() => {});
    }
  }
  aim(view, track, game.s, game.lane, scene, time);
  if (now - movedAt > 100) drawLayers(); // standing still: the map sends no move events
  Object.assign(report, { lane: game.target, coins: game.coins, distanceM: Math.round(game.s), fps: Math.round(1 / avg) });
}
requestAnimationFrame(frame);

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.repeat) return;
  const k = e.key.toLowerCase();
  const input = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'jump', w: 'jump', ' ': 'jump', arrowdown: 'duck', s: 'duck', h: 'horn' }[k];
  if (k === '`') $('panel').hidden = !$('panel').hidden;
  else if (k === 'p' && playing && !game.over) { paused = !paused; if (paused) sounds.stopEngine(); else sounds.startEngine(); }
  else if (k === 'm') sounds?.toggleMute();
  else if (k === 'f') showFps = !showFps;
  else if (k === 'r' && game) { sounds.stopEngine(); play(); }
  else if (input) {
    if (!playing || paused || !game) return;
    for (const ev of press(game, input)) if (EVENT_SOUND[ev]) sounds[EVENT_SOUND[ev]]();
  } else return;
  e.preventDefault();
});

async function makeVideo() {
  playing = false;
  recording = true;
  sounds?.stopEngine();
  const [{ record }, { markDrawer }] = await Promise.all([import('./record.js'), import('./mark.js')]);
  report.video = 'rendering';
  try {
    report.video = await record({ view, track, world, logos: shownLogos(), drawMark: await markDrawer(), onProgress: (p) => { report.video = `rendering ${p}`; show(); } });
  } finally {
    recording = false;
    view.setPaused(false);
    reset();
    show();
  }
}

const on = (id, fn) => { $(id).onclick = (e) => { e.target.blur(); Promise.resolve(fn()).catch((err) => fail(id, err)); }; };
on('run', async () => {
  if (loading) return; // a second click must not destroy the view still loading
  loading = true;
  $('run').disabled = true;
  sounds ??= createSounds(new AudioContext());
  try { await load(); } finally { loading = false; $('run').disabled = false; }
});
on('play', () => { sounds?.stopEngine(); play(); });
on('record', makeVideo);
show();
if (import.meta.env.DEV && location.search.includes('bench')) import('./bench.js');
