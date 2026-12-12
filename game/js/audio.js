// Tiny synthesized sound: footsteps, fireflies, shades and the portal.
// No audio files — every tone is an oscillator with a short envelope.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, { type = 'sine', seconds = 0.15, gain = 0.08, slideTo = null, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sfx = {
  step() { tone(140 + Math.random() * 40, { type: 'triangle', seconds: 0.05, gain: 0.018 }); },
  bump() { tone(82, { type: 'triangle', seconds: 0.09, gain: 0.05 }); },
  firefly(combo = 0) {
    const base = 880 * Math.pow(1.059, Math.min(combo, 8));
    tone(base, { seconds: 0.22, gain: 0.07 });
    tone(base * 1.5, { seconds: 0.3, gain: 0.05, delay: 0.07 });
  },
  shadeNear() { tone(196, { type: 'sawtooth', seconds: 0.35, gain: 0.016, slideTo: 147 }); },
  caught() {
    tone(220, { type: 'sawtooth', seconds: 0.4, gain: 0.07, slideTo: 73 });
    tone(110, { type: 'triangle', seconds: 0.5, gain: 0.08, delay: 0.05 });
  },
  hint() { tone(659, { seconds: 0.3, gain: 0.05 }); tone(988, { seconds: 0.4, gain: 0.04, delay: 0.12 }); },
  portal() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, { seconds: 0.5, gain: 0.06, delay: i * 0.11 }));
    tone(1568, { seconds: 0.9, gain: 0.045, delay: 0.48 });
  },
  descend() { tone(392, { type: 'triangle', seconds: 0.6, gain: 0.06, slideTo: 196 }); },
};
