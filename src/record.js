// Renders the scripted demo frame by frame into an MP4: only the game picture, never the screen.
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny';
import { createSounds, EVENT_SOUND } from './sound.js';
import { DEMO_SECONDS, demoFrames, speedAt } from './game.js';
import { addEvents, aim, cameraAt, drawHud, drawPopups, newSceneState } from './scene.js';
import { INTRO_SECONDS, introCamera, drawIntro } from './intro.js';

const W = 1080;
const H = 1350;
const FPS = 30;
const TOTAL = INTRO_SECONDS + DEMO_SECONDS;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function soundtrack(frames) {
  const ac = new OfflineAudioContext(2, 48000 * TOTAL, 48000);
  const sounds = createSounds(ac, 1);
  for (let t = 0; t < TOTAL;) {
    const { game } = frames[Math.max(0, Math.floor((t - INTRO_SECONDS) * FPS))];
    const v = Math.min(Math.max((speedAt(game.s) - 8) / 6, 0), 1);
    if (!game.over) sounds.thump(t, v);
    t += 1 / sounds.rate(v);
  }
  for (const f of frames) for (const e of f.events) if (EVENT_SOUND[e]) sounds[EVENT_SOUND[e]](f.t + INTRO_SECONDS);
  const buffer = await ac.startRendering();
  let peak = 0;
  for (let c = 0; c < 2; c++) for (const v of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  for (let c = 0; c < 2; c++) buffer.getChannelData(c).forEach((v, i, a) => { a[i] = (v / peak) * 0.7; });
  return buffer;
}

export async function record({ view, track, world, logos, drawMark, onProgress }) {
  const frames = demoFrames(FPS);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 8e6 });
  const audio = new AudioBufferSource({ codec: 'aac', bitrate: 128e3 });
  output.addVideoTrack(video, { frameRate: FPS });
  output.addAudioTrack(audio);
  await output.start();
  await Promise.all(['600 100px "Cormorant Garamond"', '800 40px Inter', '600 40px Inter'].map((f) => document.fonts.load(f)));
  let unsettled = 0;

  // draw the map at the current camera and wait for its tiles
  const stepMap = async () => {
    view.step(1000 / FPS);
    for (let n = 0; n < 40 && !view.isSettled(); n++) { await pause(50); view.step(0); }
    if (!view.isSettled()) unsettled++;
    view.step(0);
    view.captureFrame(canvas);
  };

  view.setPaused(true);
  view.setCaptureSize(W, H);
  try {
    for (let s = 0; s <= 400; s += 25) { // load the stretch of road first
      aim(view, track, s, 0);
      for (let i = 0; i < 60 && (view.step(0), !view.isSettled()); i++) await pause(100);
    }
    const scene = newSceneState();
    const start = frames[0].game;
    const intro = Math.round(INTRO_SECONDS * FPS);
    view.setLayerVisible('labels', true);
    for (let i = 0; i < intro; i++) {
      const t = i / FPS;
      if (t > 3.4) view.setLayerVisible('labels', false);
      view.setCamera(introCamera(cameraAt(view, track, 0, 0), t));
      await stepMap();
      if (t > INTRO_SECONDS - 1.5) ctx.drawImage(world.render(view, track, start, scene, W, H, 0), 0, 0);
      drawHud(ctx, start, W, H, { logos, bare: true });
      drawIntro(ctx, t, W);
      drawMark(ctx, W, H);
      await video.add(t, 1 / FPS);
      if (i % 30 === 0) onProgress(`intro ${i}/${intro}`);
    }
    for (const [i, f] of frames.entries()) {
      if (f.events.includes('restart')) scene.popups = [];
      addEvents(scene, f.events, f.game, f.t);
      aim(view, track, f.game.s, f.game.lane, scene, f.t);
      await stepMap();
      ctx.drawImage(world.render(view, track, f.game, scene, W, H, f.t), 0, 0);
      drawPopups(ctx, view, track, f.game, scene, f.t, W);
      drawHud(ctx, f.game, W, H, { logos });
      drawMark(ctx, W, H);
      await video.add(INTRO_SECONDS + i / FPS, 1 / FPS);
      if (i % 30 === 0) onProgress(`${i}/${frames.length}`);
    }
  } finally {
    view.setCaptureSize(null);
  }
  await audio.add(await soundtrack(frames));
  await output.finalize();
  const bytes = output.target.buffer;
  const saved = await fetch('/__video', { method: 'POST', body: bytes });
  return { savedTo: await saved.text(), sizeMB: +(bytes.byteLength / 1e6).toFixed(1), seconds: TOTAL, width: W, height: H, unsettledFrames: unsettled };
}
