/**
 * Procedural Web Audio API soundscape untuk suasana gubuk apokalips.
 * Tidak membutuhkan file audio eksternal: menghasilkan angin malam, dengungan generator,
 * erangan zombi jauh, dan bunyi klik mekanis ringan.
 */
export interface AmbienceAudio {
  toggle: () => boolean;
  isEnabled: () => boolean;
  playClick: () => void;
  dispose: () => void;
}

export function createAmbienceAudio(): AmbienceAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let enabled = false;
  let groanTimer: number | null = null;

  const initContext = () => {
    if (ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // 1. Eerie Wasteland Wind (Filtered Noise + Slow LFO)
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = output[i];
      output[i] *= 2.8;
    }

    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 2.4;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.14;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 140;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windGain = ctx.createGain();
    windGain.gain.value = 0.24;

    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);

    windSource.start();
    windLfo.start();

    // 2. Subtle Indoor Generator Hum (55Hz + 110Hz soft lowpass)
    const genOsc1 = ctx.createOscillator();
    genOsc1.type = 'sawtooth';
    genOsc1.frequency.value = 54;

    const genFilter = ctx.createBiquadFilter();
    genFilter.type = 'lowpass';
    genFilter.frequency.value = 135;

    const genGain = ctx.createGain();
    genGain.gain.value = 0.055;

    genOsc1.connect(genFilter);
    genFilter.connect(genGain);
    genGain.connect(masterGain);
    genOsc1.start();

    // 3. Occasional distant zombie groan outside the shack
    const scheduleGroan = () => {
      const delay = 6000 + Math.random() * 8500;
      groanTimer = window.setTimeout(() => {
        if (enabled && ctx && masterGain) {
          triggerDistantGroan(ctx, masterGain);
        }
        scheduleGroan();
      }, delay);
    };
    scheduleGroan();
  };

  const triggerDistantGroan = (audioCtx: AudioContext, dest: AudioNode) => {
    const now = audioCtx.currentTime;
    const dur = 1.6 + Math.random() * 1.3;

    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    const baseFreq = 66 + Math.random() * 28;
    osc.frequency.setValueAtTime(baseFreq * 1.15, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + dur);

    const formant = audioCtx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(340 + Math.random() * 160, now);
    formant.frequency.linearRampToValueAtTime(210, now + dur);
    formant.Q.value = 4.5;

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.065, now + dur * 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(formant);
    formant.connect(env);
    env.connect(dest);

    osc.start(now);
    osc.stop(now + dur + 0.05);
  };

  const playClick = () => {
    if (!enabled || !ctx || !masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  };

  const toggle = (): boolean => {
    initContext();
    if (!ctx || !masterGain) return false;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    enabled = !enabled;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(enabled ? 0.65 : 0.0, now, 0.25);

    if (enabled) {
      playClick();
    }
    return enabled;
  };

  return {
    toggle,
    isEnabled: () => enabled,
    playClick,
    dispose: () => {
      if (groanTimer !== null) clearTimeout(groanTimer);
      if (ctx) void ctx.close();
    },
  };
}
