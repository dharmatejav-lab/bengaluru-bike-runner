// All sounds are synthesised here with Web Audio. No samples, no audio files.
// Every effect takes an optional start time, so the video's sound can be rendered off-line.
export const VOLUME = 0.35;

export function createSounds(ac, volume = VOLUME) {
  const master = ac.createGain();
  master.gain.value = volume;
  const limiter = ac.createDynamicsCompressor();
  master.connect(limiter).connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // source -> optional filter -> envelope -> master
  const play = ({ at = ac.currentTime, dur, gain, type, from, to = from, filter, f0, f1 = f0, q = 1 }) => {
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let src;
    if (type) {
      src = ac.createOscillator();
      src.type = type;
      src.frequency.setValueAtTime(from, at);
      src.frequency.exponentialRampToValueAtTime(to, at + dur);
    } else {
      src = ac.createBufferSource();
      src.buffer = noise;
    }
    let node = src;
    if (filter) {
      const biquad = ac.createBiquadFilter();
      biquad.type = filter;
      biquad.Q.value = q;
      biquad.frequency.setValueAtTime(f0, at);
      biquad.frequency.exponentialRampToValueAtTime(f1, at + dur);
      node = node.connect(biquad);
    }
    node.connect(env).connect(master);
    src.start(at);
    src.stop(at + dur + 0.02);
  };

  let speed = 0; // 0 = idle, 1 = flat out
  let next = 0;
  let timer = null;
  let muted = false;
  // One low thump per firing of a single cylinder.
  const thump = (at, v = speed) => {
    play({ at, dur: 0.11, gain: 0.8, type: 'sine', from: 85 + v * 75, to: 42 + v * 40 });
    play({ at, dur: 0.06, gain: 0.3, filter: 'lowpass', f0: 420 + v * 700 });
  };
  const rate = (v) => 8 + v * 18; // thumps a second

  return {
    thump,
    rate,
    startEngine() {
      timer ??= setInterval(() => {
        if (next < ac.currentTime) next = ac.currentTime + 0.02;
        for (; next < ac.currentTime + 0.15; next += 1 / rate(speed)) thump(next);
      }, 40);
    },
    stopEngine() { clearInterval(timer); timer = null; },
    setSpeed(v) { speed = Math.min(Math.max(v, 0), 1); },
    toggleMute() {
      muted = !muted;
      master.gain.setValueAtTime(muted ? 0 : volume, ac.currentTime);
      return muted;
    },
    pop(at = ac.currentTime) { // duck and landing
      play({ at, dur: 0.09, gain: 0.9, filter: 'bandpass', f0: 900, f1: 260, q: 1.2 });
      play({ at, dur: 0.12, gain: 0.6, type: 'triangle', from: 190, to: 55 });
    },
    coin(at = ac.currentTime) {
      play({ at, dur: 0.18, gain: 0.35, type: 'sine', from: 1568 });
      play({ at: at + 0.05, dur: 0.3, gain: 0.25, type: 'sine', from: 2349 });
    },
    whoosh(at = ac.currentTime) { // near miss
      play({ at, dur: 0.45, gain: 2.5, filter: 'bandpass', f0: 350, f1: 2600, q: 2.5 });
    },
    horn(at = ac.currentTime) {
      for (const f of [392, 494]) play({ at, dur: 0.32, gain: 0.22, type: 'square', from: f });
    },
    boost(at = ac.currentTime) {
      play({ at, dur: 0.5, gain: 0.35, type: 'sawtooth', from: 180, to: 900 });
    },
    crash(at = ac.currentTime) {
      play({ at, dur: 0.7, gain: 1, filter: 'lowpass', f0: 3200, f1: 120 });
      play({ at, dur: 0.5, gain: 0.9, type: 'sine', from: 110, to: 32 });
    },
  };
}

export const EVENT_SOUND = { coin: 'coin', duck: 'pop', land: 'pop', nearmiss: 'whoosh', crash: 'crash', horn: 'horn', boost: 'boost', bump: 'pop' };
