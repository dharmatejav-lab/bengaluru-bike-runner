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

// Optional voiceover (public/voice/): lines play one after another, so each caption matches its own audio.
async function loadVoice() {
  const res = await fetch('/voice/lines.json').catch(() => null);
  if (!res?.ok || !res.headers.get('content-type')?.includes('json')) return [];
  const ac = new OfflineAudioContext(1, 1, 48000);
  let at = 0.4;
  const lines = [];
  const script = await res.json();
  const decode = async (file) => ac.decodeAudioData(await (await fetch(`/voice/${file}`)).arrayBuffer());
  if (script.cues) { // one recording with a start and end time for each caption
    const buffer = await decode(script.file);
    return script.cues.map((c, i) => ({ text: c.text, at: at + c.start, seconds: c.end - c.start, buffer: i ? null : buffer, playAt: at }));
  }
  for (const line of script) {
    const buffer = await decode(line.file);
    const d = buffer.getChannelData(0);
    let end = d.length - 1;
    while (end > 0 && Math.abs(d[end]) < 0.01) end--; // ignore trailing silence
    const seconds = end / buffer.sampleRate;
    lines.push({ text: line.text, buffer, at, seconds });
    at += seconds + (/[.]$/.test(line.text) ? 0.55 : 0.15);
  }
  return lines;
}

function drawCaption(ctx, voice, t) {
  const i = voice.findIndex((l, k) => t >= l.at && t < (voice[k + 1]?.at ?? l.at + l.seconds + 0.8));
  if (i < 0) return;
  ctx.save();
  ctx.font = '800 52px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(voice[i].text).width;
  ctx.fillStyle = 'rgba(15,12,10,.74)';
  ctx.beginPath();
  ctx.roundRect((W - w) / 2 - 28, H - 236, w + 56, 92, 18);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(voice[i].text, W / 2, H - 172);
  ctx.restore();
}

async function soundtrack(frames, voice) {
  const ac = new OfflineAudioContext(2, 48000 * TOTAL, 48000);
  const sounds = createSounds(ac, voice.length ? 0.28 : 1); // game sounds sit under the voice
  for (const l of voice.filter((v) => v.buffer)) {
    const src = ac.createBufferSource();
    src.buffer = l.buffer;
    src.connect(ac.destination);
    src.start(l.playAt ?? l.at);
  }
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
  const voice = await loadVoice();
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
      drawCaption(ctx, voice, t);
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
      drawCaption(ctx, voice, INTRO_SECONDS + f.t);
      await video.add(INTRO_SECONDS + i / FPS, 1 / FPS);
      if (i % 30 === 0) onProgress(`${i}/${frames.length}`);
    }
  } finally {
    view.setCaptureSize(null);
  }
  await audio.add(await soundtrack(frames, voice));
  await output.finalize();
  const bytes = output.target.buffer;
  const saved = await fetch('/__video', { method: 'POST', body: bytes });
  return { savedTo: await saved.text(), sizeMB: +(bytes.byteLength / 1e6).toFixed(1), seconds: TOTAL, voiceLines: voice.length, width: W, height: H, unsettledFrames: unsettled };
}
