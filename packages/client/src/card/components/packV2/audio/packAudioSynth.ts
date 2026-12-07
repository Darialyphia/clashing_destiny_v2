import {
  PACK_SOUND_CUES,
  type PackAudio,
  type PackSoundCue
} from './packAudio';

/**
 * Synthesizes every cue of the v2 opener with WebAudio: no sound file needed.
 * The AudioContext is created on the first cue played, which follows a user gesture.
 */
export type SynthPackAudio = PackAudio & {
  /** The master volume, from 0 to 1. */
  setVolume(volume: number): void;
};

type Voice = {
  ctx: AudioContext;
  out: AudioNode;
  /** when the cue starts, in the context's time */
  t: number;
};

type ToneOptions = {
  type?: OscillatorType;
  freq: number;
  /** glides to this frequency over the tone's duration */
  freqEnd?: number;
  /** seconds after the cue starts */
  at?: number;
  attack?: number;
  decay: number;
  gain: number;
  detune?: number;
};

const tone = (
  { ctx, out, t }: Voice,
  {
    type = 'sine',
    freq,
    freqEnd,
    at = 0,
    attack = 0.005,
    decay,
    gain,
    detune = 0
  }: ToneOptions
) => {
  const start = t + at;
  const end = start + attack + decay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, end);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(env).connect(out);
  osc.start(start);
  osc.stop(end + 0.05);
};

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();
const noiseBuffer = (ctx: AudioContext) => {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
};

type NoiseOptions = {
  at?: number;
  attack?: number;
  decay: number;
  gain: number;
  filter: BiquadFilterType;
  freq: number;
  /** the filter sweeps to this frequency over the noise's duration */
  freqEnd?: number;
  q?: number;
};

const noise = (
  { ctx, out, t }: Voice,
  {
    at = 0,
    attack = 0.005,
    decay,
    gain,
    filter,
    freq,
    freqEnd,
    q = 1
  }: NoiseOptions
) => {
  const start = t + at;
  const end = start + attack + decay;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.Q.value = q;
  biquad.frequency.setValueAtTime(freq, start);
  if (freqEnd) biquad.frequency.exponentialRampToValueAtTime(freqEnd, end);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(gain, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(biquad).connect(env).connect(out);
  source.start(start, Math.random());
  source.stop(end + 0.05);
};

/** A struck chord: each note rings a little detuned, the louder the lower. */
const chord = (
  voice: Voice,
  freqs: number[],
  options: Omit<ToneOptions, 'freq'>
) => {
  freqs.forEach((freq, i) => {
    tone(voice, { ...options, freq, detune: (i % 2 ? 1 : -1) * 6 });
  });
};

/** Varies a one-shot a little, so repeated cues (dealing eight cards) don't sound mechanical. */
const vary = (value: number, amount = 0.08) =>
  value * (1 + (Math.random() * 2 - 1) * amount);

const ONE_SHOTS: Record<
  Exclude<PackSoundCue, typeof PACK_SOUND_CUES.CHARGE_LOOP>,
  (voice: Voice) => void
> = {
  [PACK_SOUND_CUES.DRAG_PICKUP]: voice => {
    noise(voice, {
      filter: 'bandpass',
      freq: 500,
      freqEnd: 2400,
      q: 2,
      attack: 0.03,
      decay: 0.16,
      gain: 0.35
    });
    tone(voice, { freq: 520, freqEnd: 780, decay: 0.08, gain: 0.15 });
  },
  [PACK_SOUND_CUES.HOVER_OVER_ALTAR]: voice => {
    chord(voice, [440, 660, 990], {
      attack: 0.06,
      decay: 0.7,
      gain: 0.07
    });
    noise(voice, {
      filter: 'highpass',
      freq: 5000,
      attack: 0.1,
      decay: 0.5,
      gain: 0.05
    });
  },
  [PACK_SOUND_CUES.DROP]: voice => {
    tone(voice, { freq: 150, freqEnd: 45, decay: 0.35, gain: 0.7 });
    noise(voice, {
      filter: 'lowpass',
      freq: 900,
      freqEnd: 200,
      decay: 0.2,
      gain: 0.4
    });
  },
  [PACK_SOUND_CUES.TEAR]: voice => {
    // the foil rips: a crackle that brightens, then a burst of air and a low boom
    for (let i = 0; i < 6; i++) {
      noise(voice, {
        at: i * 0.025,
        filter: 'bandpass',
        freq: vary(2500 + i * 400, 0.2),
        q: 4,
        decay: 0.03,
        gain: 0.35
      });
    }
    noise(voice, {
      at: 0.12,
      filter: 'bandpass',
      freq: 4000,
      freqEnd: 800,
      attack: 0.01,
      decay: 0.45,
      gain: 0.5
    });
    tone(voice, { at: 0.12, freq: 90, freqEnd: 35, decay: 0.6, gain: 0.6 });
  },
  [PACK_SOUND_CUES.CARD_DEAL]: voice => {
    noise(voice, {
      filter: 'bandpass',
      freq: vary(3200),
      freqEnd: vary(1200),
      q: 1.5,
      attack: 0.02,
      decay: 0.11,
      gain: 0.25
    });
  },
  [PACK_SOUND_CUES.CARD_HOVER]: voice => {
    tone(voice, { freq: vary(1700, 0.04), decay: 0.05, gain: 0.05 });
  },
  // the stingers: the rarer the card, the higher its bright chord rings (root 523, 587, 659
  // then 784 Hz) and the heavier the low layers under it land
  [PACK_SOUND_CUES.STINGER_COMMON]: voice => {
    noise(voice, { filter: 'highpass', freq: 3000, decay: 0.04, gain: 0.3 });
    chord(voice, [660, 990], { type: 'triangle', decay: 0.35, gain: 0.18 });
  },
  [PACK_SOUND_CUES.STINGER_RARE]: voice => {
    noise(voice, { filter: 'highpass', freq: 2500, decay: 0.06, gain: 0.3 });
    tone(voice, { freq: 130, freqEnd: 65, decay: 0.3, gain: 0.35 });
    chord(voice, [587, 880, 1175], {
      type: 'triangle',
      decay: 0.8,
      gain: 0.12
    });
    tone(voice, { at: 0.08, freq: 1760, decay: 0.6, gain: 0.06 });
  },
  [PACK_SOUND_CUES.STINGER_EPIC]: voice => {
    noise(voice, {
      filter: 'lowpass',
      freq: 2500,
      freqEnd: 300,
      decay: 0.3,
      gain: 0.4
    });
    tone(voice, { freq: 110, freqEnd: 45, decay: 0.7, gain: 0.55 });
    chord(voice, [196, 294, 392], {
      type: 'sawtooth',
      attack: 0.01,
      decay: 1.3,
      gain: 0.05
    });
    chord(voice, [659, 988, 1319], {
      type: 'triangle',
      decay: 1.2,
      gain: 0.1
    });
    tone(voice, { at: 0.1, freq: 1976, decay: 1, gain: 0.06 });
  },
  [PACK_SOUND_CUES.STINGER_LEGENDARY]: voice => {
    // an impact, a deep boom that rolls, a brass-like chord and a ringing bell on top
    noise(voice, {
      filter: 'lowpass',
      freq: 4000,
      freqEnd: 150,
      attack: 0.01,
      decay: 0.9,
      gain: 0.6
    });
    tone(voice, { freq: 80, freqEnd: 28, decay: 1.8, gain: 0.8 });
    chord(voice, [131, 196, 262, 330, 392], {
      type: 'sawtooth',
      attack: 0.04,
      decay: 2.6,
      gain: 0.045
    });
    chord(voice, [784, 1175, 1568], {
      type: 'triangle',
      attack: 0.02,
      decay: 2.2,
      gain: 0.1
    });
    tone(voice, { at: 0.15, freq: 2349, decay: 2, gain: 0.06 });
  },
  [PACK_SOUND_CUES.FOIL_SHIMMER]: voice => {
    for (let i = 0; i < 10; i++) {
      tone(voice, {
        at: i * 0.045 + Math.random() * 0.02,
        freq: 2000 + Math.random() * 2500,
        decay: 0.25,
        gain: 0.035
      });
    }
    noise(voice, {
      filter: 'highpass',
      freq: 7000,
      attack: 0.1,
      decay: 0.5,
      gain: 0.06
    });
  },
  [PACK_SOUND_CUES.REROLL_DISSOLVE]: voice => {
    noise(voice, {
      filter: 'bandpass',
      freq: 3500,
      freqEnd: 250,
      q: 3,
      attack: 0.08,
      decay: 0.6,
      gain: 0.35
    });
    tone(voice, {
      type: 'triangle',
      freq: 880,
      freqEnd: 220,
      decay: 0.6,
      gain: 0.05
    });
  },
  [PACK_SOUND_CUES.RARITY_UPGRADE]: voice => {
    [523, 659, 784, 1046, 1318].forEach((freq, i) => {
      tone(voice, {
        type: 'triangle',
        at: i * 0.07,
        freq,
        decay: 0.5,
        gain: 0.12
      });
    });
    noise(voice, {
      at: 0.28,
      filter: 'highpass',
      freq: 6000,
      decay: 0.4,
      gain: 0.08
    });
  },
  [PACK_SOUND_CUES.REVEAL_ALL]: voice => {
    noise(voice, {
      filter: 'bandpass',
      freq: 400,
      freqEnd: 3500,
      q: 2,
      attack: 0.2,
      decay: 0.25,
      gain: 0.25
    });
    chord(voice, [392, 523, 659], {
      type: 'triangle',
      at: 0.2,
      decay: 0.6,
      gain: 0.08
    });
  }
};

/** How long the charge takes to rise to its peak: about the longest build-up. */
const CHARGE_RISE = 4;
const LOOP_FADE_OUT = 0.15;

/** A hum that rises in pitch, brightness and throb until stopped. Returns its stop. */
const chargeLoop = ({ ctx, out, t }: Voice) => {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, t);
  master.gain.exponentialRampToValueAtTime(0.35, t + 0.4);
  master.gain.linearRampToValueAtTime(0.5, t + CHARGE_RISE);

  // the throb quickens as the charge rises
  const tremolo = ctx.createGain();
  tremolo.gain.value = 0.7;
  const lfo = ctx.createOscillator();
  lfo.frequency.setValueAtTime(3, t);
  lfo.frequency.linearRampToValueAtTime(16, t + CHARGE_RISE);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.3;
  lfo.connect(lfoDepth).connect(tremolo.gain);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 6;
  filter.frequency.setValueAtTime(250, t);
  filter.frequency.exponentialRampToValueAtTime(3500, t + CHARGE_RISE);

  const oscillators = [
    { type: 'sawtooth', ratio: 1, detune: -8 },
    { type: 'sawtooth', ratio: 1, detune: 8 },
    { type: 'sine', ratio: 0.5, detune: 0 },
    { type: 'triangle', ratio: 2, detune: 3 }
  ].map(({ type, ratio, detune }) => {
    const osc = ctx.createOscillator();
    osc.type = type as OscillatorType;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(55 * ratio, t);
    osc.frequency.exponentialRampToValueAtTime(165 * ratio, t + CHARGE_RISE);
    osc.connect(filter);
    osc.start(t);
    return osc;
  });
  filter.connect(tremolo).connect(master).connect(out);
  lfo.start(t);

  return () => {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + LOOP_FADE_OUT);
    [...oscillators, lfo].forEach(osc => osc.stop(now + LOOP_FADE_OUT + 0.05));
  };
};

export const createSynthPackAudio = (): SynthPackAudio => {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let volume = 1;
  const stopLoops = new Map<PackSoundCue, () => void>();

  const voice = (): Voice | null => {
    if (typeof AudioContext === 'undefined') return null;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return { ctx, out: master!, t: ctx.currentTime + 0.01 };
  };

  const stop = (cue: PackSoundCue) => {
    stopLoops.get(cue)?.();
    stopLoops.delete(cue);
  };

  return {
    play(cue) {
      if (volume <= 0) return;
      const v = voice();
      if (!v) return;
      if (cue === PACK_SOUND_CUES.CHARGE_LOOP) {
        stop(cue);
        stopLoops.set(cue, chargeLoop(v));
        return;
      }
      ONE_SHOTS[cue](v);
    },
    stop,
    setVolume(next) {
      volume = next;
      if (ctx && master)
        master.gain.setTargetAtTime(next, ctx.currentTime, 0.05);
    },
    dispose() {
      [...stopLoops.keys()].forEach(stop);
      void ctx?.close();
      ctx = null;
      master = null;
    }
  };
};
