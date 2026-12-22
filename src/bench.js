// Open with ?bench to start a ride by itself, measure the frame rate and save the numbers to evidence/.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (k) => dispatchEvent(new KeyboardEvent('keydown', { key: k }));

const box = Object.assign(document.createElement('pre'), { textContent: 'Frame rate test: loading…' });
box.style.cssText = 'position:fixed;left:12px;top:45%;z-index:20;background:#000;color:#fff;padding:10px;font-size:18px';
document.body.append(box);

const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
const info = gl?.getExtension('WEBGL_debug_renderer_info');
const result = { gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown', fps: [] };

await sleep(1000);
document.getElementById('run').click();
for (let i = 0; i < 60 && window.__report.status !== 'ready' && !window.__report.errors.length; i++) await sleep(1000);
if (location.search.includes('record')) { // ?bench&record renders the video by itself
  document.getElementById('record').click();
  for (let i = 0; i < 1800 && !window.__report.video?.savedTo && !window.__report.errors.length; i++) {
    await sleep(1000);
    box.textContent = String(window.__report.video);
  }
  await fetch('/__bench', { method: 'POST', body: JSON.stringify({ gpu: result.gpu, video: window.__report.video, errors: window.__report.errors }) });
  box.remove();
} else {
for (let run = 0; run < 4; run++) {
  key('r');
  await sleep(run ? 200 : 2000);
  let frames = 0;
  const t0 = performance.now();
  await new Promise((done) => {
    const f = (now) => { frames++; if (now - t0 < 2500) requestAnimationFrame(f); else done(); };
    requestAnimationFrame(f);
  });
  result.fps.push(+(frames / ((performance.now() - t0) / 1000)).toFixed(1));
}
Object.assign(result, { view: [innerWidth, innerHeight], offsetPx: window.__report.offsetPx, errors: window.__report.errors, visible: document.visibilityState });
box.textContent = JSON.stringify(result, null, 1);
await fetch('/__bench', { method: 'POST', body: JSON.stringify(result) });
}
