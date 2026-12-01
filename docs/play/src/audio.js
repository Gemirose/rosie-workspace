// Emberwild: all sound is synthesized with WebAudio oscillators, so the game ships no
// audio files and plays offline. The context starts on the first user gesture.
let ctx = null;
let muted = false;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, durMs, type, vol, slideTo) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  try {
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + durMs / 1000);
    gain.gain.setValueAtTime(vol || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + durMs / 1000 + 0.02);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

function noiseBurst(durMs, vol, lowpassHz) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  try {
    const t0 = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * durMs / 1000));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpassHz || 1200;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.15, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t0);
  } catch {
    // ignore
  }
}

export const sfx = {
  chop() { noiseBurst(90, 0.2, 900); tone(140, 70, 'triangle', 0.1, 70); },
  mine() { noiseBurst(70, 0.18, 1600); tone(220, 60, 'square', 0.06, 120); },
  pickup() { tone(660, 90, 'sine', 0.12, 990); },
  eat() { tone(300, 90, 'sine', 0.12, 520); tone(420, 90, 'sine', 0.1, 640); },
  craft() { tone(440, 110, 'triangle', 0.12); setTimeout(() => tone(660, 130, 'triangle', 0.12), 90); },
  build() { noiseBurst(140, 0.2, 700); tone(180, 120, 'triangle', 0.12, 90); },
  hurt() { tone(180, 160, 'sawtooth', 0.14, 70); },
  wolfHit() { noiseBurst(110, 0.2, 500); tone(120, 120, 'sawtooth', 0.1, 60); },
  wolfDie() { tone(320, 320, 'sawtooth', 0.12, 60); },
  growl() { tone(85, 420, 'sawtooth', 0.1, 55); },
  fire() { noiseBurst(200, 0.06, 500); },
  dawn() { tone(523, 200, 'sine', 0.1); setTimeout(() => tone(784, 260, 'sine', 0.1), 160); },
  night() { tone(196, 300, 'sine', 0.1, 130); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 240, 'triangle', 0.12), i * 150)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 300, 'triangle', 0.11), i * 170)); },
  click() { tone(520, 50, 'sine', 0.08); },
  denied() { tone(160, 140, 'square', 0.08, 110); },
};
