// Singleton Web Audio siren controller — guarantees zero overlapping/leaked oscillators.
let audioCtx = null;
let osc = null;
let gainNode = null;
let sweepTimer = null;
let high = false;

export function startSirenAudio() {
  if (osc) return;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    osc = audioCtx.createOscillator();
    gainNode = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, audioCtx.currentTime);
    gainNode.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.09, audioCtx.currentTime + 0.08);

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    osc.start();

    high = false;
    sweepTimer = setInterval(() => {
      if (!osc || !audioCtx) return;
      high = !high;
      osc.frequency.setTargetAtTime(high ? 960 : 620, audioCtx.currentTime, 0.06);
    }, 420);
  } catch {
    stopSirenAudio();
  }
}

export function stopSirenAudio() {
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
  if (gainNode && audioCtx) {
    try {
      gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    } catch {}
  }
  if (osc) {
    const oldOsc = osc;
    osc = null;
    try {
      oldOsc.stop();
      oldOsc.disconnect();
    } catch {}
  }
  if (gainNode) {
    const oldGain = gainNode;
    gainNode = null;
    try {
      oldGain.disconnect();
    } catch {}
  }
}
