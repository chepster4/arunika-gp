// Synthesised sound, no audio files: a WebAudio engine hum that follows
// speed, a filtered-noise skid, countdown beeps and a lap chime. Everything
// is created lazily on the first user gesture (browsers block audio before
// one), and the screenshot staging never touches it.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1200;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(context.destination);
      skidSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, when) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.22, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds + 0.02);
  }

  return {
    /** Call from a user gesture; resumes the context if it was suspended. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Continuous engine + skid levels, called every frame while racing. */
    update(speed, drifting, racing) {
      if (!context || muted) return;
      const norm = Math.min(1, Math.abs(speed) / 540);
      engineOsc.frequency.value = 55 + norm * 165;
      engineGain.gain.value = racing ? 0.03 + norm * 0.05 : 0;
      skidGain.gain.value = drifting && racing ? 0.05 : 0;
    },
    countBeep(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, final ? 0.45 : 0.16, 0);
    },
    lapChime() {
      if (!ensure()) return;
      beep(660, 0.14, 0);
      beep(880, 0.2, 0.12);
    },
    finishFanfare() {
      if (!ensure()) return;
      beep(523, 0.16, 0);
      beep(659, 0.16, 0.15);
      beep(784, 0.3, 0.3);
    },
  };
}
