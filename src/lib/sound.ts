let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, durationMs: number, volume = 0.05, type: OscillatorType = 'sine', delayMs = 0) {
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationMs / 1000 + 0.02);
}

export function playInputTick() {
  playTone(520, 45, 0.035, 'triangle');
}

export function playEraseTick() {
  playTone(260, 40, 0.028, 'sine');
}

export function playConflictTone() {
  playTone(170, 120, 0.045, 'sawtooth');
}

export function playStepTick() {
  playTone(620, 50, 0.025, 'sine');
}

export function playSolveChime() {
  playTone(523.25, 180, 0.045, 'sine', 0);
  playTone(659.25, 220, 0.045, 'sine', 65);
  playTone(783.99, 280, 0.05, 'sine', 130);
}
