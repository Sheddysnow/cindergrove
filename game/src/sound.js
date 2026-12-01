// Sound, made from nothing: every effect is a few oscillators shaped by the
// Web Audio API, so the game ships no audio files and makes no network request.
// The context is created on the first gesture (browsers demand that) and M mutes.

export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume();
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    /** Call from any user gesture so the browser lets audio start. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    play(name) {
      if (muted) return;
      switch (name) {
        case 'chop':
          tone(170, 0.09, 'square', 0.12, 90);
          break;
        case 'pickup':
          tone(620, 0.1, 'sine', 0.14, 920);
          break;
        case 'hurt':
          tone(130, 0.22, 'sawtooth', 0.16, 70);
          break;
        case 'wolf':
          tone(82, 0.5, 'sawtooth', 0.1, 58);
          tone(123, 0.4, 'triangle', 0.07, 90);
          break;
        case 'build':
          tone(320, 0.09, 'triangle', 0.14);
          setTimeout(() => tone(480, 0.12, 'triangle', 0.14), 90);
          break;
        case 'eat':
          tone(500, 0.07, 'sine', 0.12, 700);
          break;
        case 'win':
          [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sine', 0.14), i * 130));
          break;
        case 'over':
          [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.12), i * 170));
          break;
        case 'click':
          tone(700, 0.05, 'sine', 0.08);
          break;
        default:
          break;
      }
    },
  };
}
