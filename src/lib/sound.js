// Zero-dependency Web Audio synthesizer for crisp, subtle arcade SFX.
let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq, duration = 0.08, type = 'sine', gainVal = 0.06, slideTo = null) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export const sfx = {
  flap: () => tone(310, 0.07, 'triangle', 0.055, 520),
  point: () => tone(580, 0.11, 'sine', 0.06, 860),
  paddle: (isBot = false) => tone(isBot ? 420 : 320, 0.055, 'square', 0.035),
  wall: () => tone(190, 0.04, 'triangle', 0.03),
  crash: () => tone(170, 0.24, 'sawtooth', 0.06, 52),
  tap: (isBot = false) => tone(isBot ? 360 : 520, 0.05, 'sine', 0.045),
  win: () => {
    tone(440, 0.09, 'triangle', 0.055);
    setTimeout(() => tone(554, 0.09, 'triangle', 0.055), 80);
    setTimeout(() => tone(660, 0.16, 'triangle', 0.055), 160);
  },
  draw: () => {
    tone(380, 0.08, 'sine', 0.05);
    setTimeout(() => tone(380, 0.12, 'sine', 0.04), 100);
  },
};
