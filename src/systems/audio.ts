/**
 * Procedural Web Audio API soundscape untuk suasana gubuk badai apokalips:
 * hujan badai menghantam atap seng, angin kencang, petir & guntur bergemuruh,
 * dengungan generator, erangan zombi jauh, dan bunyi klik mekanis.
 */
export interface AmbienceAudio {
  toggle: () => boolean;
  enable: () => boolean;
  isEnabled: () => boolean;
  setRainEnabled: (raining: boolean) => void;
  playThunder: (intensity?: number) => void;
  playClick: () => void;
  dispose: () => void;
}

export function createAmbienceAudio(): AmbienceAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let rainGain: GainNode | null = null;
  let roofRainGain: GainNode | null = null;
  let enabled = false;
  let userMuted = false;
  let rainActive = true;
  let groanTimer: number | null = null;
  let dripTimer: number | null = null;
  const thunderTimers = new Set<number>();

  const syncWeatherMix = (rampSec = 0.65) => {
    if (!ctx || !rainGain || !roofRainGain || !windGain) return;
    const now = ctx.currentTime;
    rainGain.gain.cancelScheduledValues(now);
    roofRainGain.gain.cancelScheduledValues(now);
    windGain.gain.cancelScheduledValues(now);

    rainGain.gain.setTargetAtTime(rainActive ? 0.34 : 0.0001, now, rampSec);
    roofRainGain.gain.setTargetAtTime(rainActive ? 0.24 : 0.0001, now, rampSec);
    windGain.gain.setTargetAtTime(rainActive ? 0.32 : 0.18, now, rampSec);
  };

  const initContext = () => {
    if (ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // Shared 4-second brown-ish noise buffer (wind + distant thunder base)
    const brownLen = ctx.sampleRate * 4;
    const brownBuf = ctx.createBuffer(1, brownLen, ctx.sampleRate);
    const brownData = brownBuf.getChannelData(0);
    let lastBrown = 0;
    for (let i = 0; i < brownLen; i++) {
      const w = Math.random() * 2 - 1;
      lastBrown = (lastBrown + 0.03 * w) / 1.03;
      brownData[i] = lastBrown * 3.0;
    }

    // Shared 3-second stereo pink/white noise buffer for dense natural rain & tin-roof patter
    const rainLen = ctx.sampleRate * 3;
    const rainBuf = ctx.createBuffer(2, rainLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = rainBuf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < rainLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        d[i] = (b0 + b1 + b2 + white * 0.18) * 1.1;
      }
    }

    // 1. Storm Wind howling around barricaded windows (Bandpass + Slow LFO)
    const windSource = ctx.createBufferSource();
    windSource.buffer = brownBuf;
    windSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 2.1;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.13;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 155;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    windGain = ctx.createGain();
    windGain.gain.value = rainActive ? 0.32 : 0.18;

    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSource.start();
    windLfo.start();

    // 2. Heavy Exterior Downpour Sheet (wide rain hiss with gentle storm swell)
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = rainBuf;
    rainSource.loop = true;

    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 420;

    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 4200;

    const rainLfo = ctx.createOscillator();
    rainLfo.frequency.value = 0.09;
    const rainLfoGain = ctx.createGain();
    rainLfoGain.gain.value = 650;
    rainLfo.connect(rainLfoGain);
    rainLfoGain.connect(rainLp.frequency);

    rainGain = ctx.createGain();
    rainGain.gain.value = rainActive ? 0.34 : 0.0001;

    rainSource.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(masterGain);
    rainSource.start();
    rainLfo.start();

    // 3. Corrugated Metal Roof Rain Patter (resonant mid-high sizzle of rain hammering the bunker tin roof)
    const roofSource = ctx.createBufferSource();
    roofSource.buffer = rainBuf;
    roofSource.loop = true;
    roofSource.playbackRate.value = 1.12;

    const roofBp = ctx.createBiquadFilter();
    roofBp.type = 'bandpass';
    roofBp.frequency.value = 1750;
    roofBp.Q.value = 0.85;

    roofRainGain = ctx.createGain();
    roofRainGain.gain.value = rainActive ? 0.24 : 0.0001;

    roofSource.connect(roofBp);
    roofBp.connect(roofRainGain);
    roofRainGain.connect(masterGain);
    roofSource.start();

    // 4. Subtle Indoor Generator Hum (54Hz muffled mechanical drone)
    const genOsc1 = ctx.createOscillator();
    genOsc1.type = 'sawtooth';
    genOsc1.frequency.value = 54;

    const genFilter = ctx.createBiquadFilter();
    genFilter.type = 'lowpass';
    genFilter.frequency.value = 130;

    const genGain = ctx.createGain();
    genGain.gain.value = 0.048;

    genOsc1.connect(genFilter);
    genFilter.connect(genGain);
    genGain.connect(masterGain);
    genOsc1.start();

    // 5. Random metallic roof/eave raindrop pings when raining
    const scheduleTinDrip = () => {
      const delay = 140 + Math.random() * 480;
      dripTimer = window.setTimeout(() => {
        if (enabled && rainActive && ctx && masterGain) {
          triggerRoofDrop(ctx, masterGain);
        }
        scheduleTinDrip();
      }, delay);
    };
    scheduleTinDrip();

    // 6. Occasional distant zombie groan outside the shack
    const scheduleGroan = () => {
      const delay = 7000 + Math.random() * 9000;
      groanTimer = window.setTimeout(() => {
        if (enabled && ctx && masterGain) {
          triggerDistantGroan(ctx, masterGain);
        }
        scheduleGroan();
      }, delay);
    };
    scheduleGroan();
  };

  const triggerRoofDrop = (audioCtx: AudioContext, dest: AudioNode) => {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    const f = 920 + Math.random() * 1450;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.58, now + 0.032);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.016, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.045);
  };

  const triggerThunderSound = (audioCtx: AudioContext, dest: AudioNode, intensity: number) => {
    const now = audioCtx.currentTime;
    const dur = 3.6 + Math.random() * 1.8;
    const len = Math.floor(audioCtx.sampleRate * dur);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);

    // Modulated bursty brown noise creating sharp crack -> deep rolling thunder waves
    let acc = 0;
    for (let i = 0; i < len; i++) {
      const t = i / audioCtx.sampleRate;
      const white = Math.random() * 2 - 1;
      acc = (acc + 0.06 * white) / 1.06;
      const crack = t < 0.28 ? Math.exp(-t * 9) * white * 0.9 : 0;
      const rollWave =
        0.65 +
        0.35 * Math.sin(t * 4.2 + 0.6) * Math.cos(t * 7.8) +
        0.22 * Math.sin(t * 11.3);
      const env = Math.exp(-t * 0.78) * Math.min(1, t / 0.06);
      data[i] = (acc * 5.2 * rollWave + crack) * env;
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buf;

    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(540, now);
    lp.frequency.exponentialRampToValueAtTime(92, now + dur * 0.72);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(Math.min(0.85, 0.48 * intensity), now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(lp);
    lp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + dur + 0.05);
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
    env.gain.linearRampToValueAtTime(0.055, now + dur * 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(formant);
    formant.connect(env);
    env.connect(dest);

    osc.start(now);
    osc.stop(now + dur + 0.05);
  };

  const playThunder = (intensity = 1.0) => {
    if (!enabled || !ctx || !masterGain) return;
    // Realistic flash-to-thunder speed-of-sound delay (0.3s .. 0.9s)
    const delayMs = 300 + Math.random() * 600;
    const id = window.setTimeout(() => {
      thunderTimers.delete(id);
      if (enabled && ctx && masterGain) {
        triggerThunderSound(ctx, masterGain, intensity);
      }
    }, delayMs);
    thunderTimers.add(id);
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

  const setEnabledState = (next: boolean) => {
    initContext();
    if (!ctx || !masterGain) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    enabled = next;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(enabled ? 0.72 : 0.0, now, 0.25);
    syncWeatherMix(0.35);
    return enabled;
  };

  const enable = (): boolean => {
    if (userMuted || enabled) return enabled;
    return setEnabledState(true);
  };

  const toggle = (): boolean => {
    const next = !enabled;
    userMuted = !next;
    const active = setEnabledState(next);
    if (active) playClick();
    return active;
  };

  const setRainEnabled = (raining: boolean) => {
    rainActive = raining;
    syncWeatherMix(0.65);
  };

  return {
    toggle,
    enable,
    isEnabled: () => enabled,
    setRainEnabled,
    playThunder,
    playClick,
    dispose: () => {
      if (groanTimer !== null) clearTimeout(groanTimer);
      if (dripTimer !== null) clearTimeout(dripTimer);
      thunderTimers.forEach((id) => clearTimeout(id));
      thunderTimers.clear();
      if (ctx) void ctx.close();
    },
  };
}
