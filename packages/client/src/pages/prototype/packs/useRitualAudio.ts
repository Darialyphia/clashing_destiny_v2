import { useSfxVolume } from '@/shared/composables/useSoundEffect';
import type { PackSoundCue } from '@/card/components/packV2/audio/packAudio';
import { usePackAudio } from '@/card/components/packV2/audio/usePackAudio';
import { usePrototype } from '../usePrototype';

type Sound = { ctx: AudioContext; out: AudioNode; t: number };
type Envelope = { at?: number; attack?: number; decay: number; gain: number };

const envelope = (
  { ctx, out, t }: Sound,
  { at = 0, attack = 0.005, decay, gain }: Envelope
) => {
  const node = ctx.createGain();
  const start = t + at;
  const end = start + attack + decay;
  node.gain.setValueAtTime(0.0001, start);
  node.gain.exponentialRampToValueAtTime(gain, start + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, end);
  node.connect(out);
  return { node, start, end };
};

const tone = (
  sound: Sound,
  options: Envelope & {
    type?: OscillatorType;
    from: number;
    to?: number;
    detune?: number;
  }
) => {
  const { node, start, end } = envelope(sound, options);
  const osc = sound.ctx.createOscillator();
  osc.type = options.type ?? 'sine';
  osc.detune.value = options.detune ?? 0;
  osc.frequency.setValueAtTime(options.from, start);
  if (options.to) osc.frequency.exponentialRampToValueAtTime(options.to, end);
  osc.connect(node);
  osc.start(start);
  osc.stop(end + 0.05);
};

let noise: AudioBuffer | null = null;
const hiss = (
  sound: Sound,
  options: Envelope & {
    filter: BiquadFilterType;
    from: number;
    to?: number;
    q?: number;
  }
) => {
  const { ctx } = sound;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const { node, start, end } = envelope(sound, options);
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = options.filter;
  filter.Q.value = options.q ?? 1;
  filter.frequency.setValueAtTime(options.from, start);
  if (options.to) {
    filter.frequency.exponentialRampToValueAtTime(options.to, end);
  }
  source.connect(filter).connect(node);
  source.start(start, Math.random());
  source.stop(end + 0.05);
};

/** the storm, the blade and the blast. The rest comes from the opener of the game */
const SOUNDS = {
  slam: (s: Sound) => {
    tone(s, { from: 120, to: 32, decay: 0.6, gain: 0.9 });
    hiss(s, { filter: 'lowpass', from: 1200, to: 90, decay: 0.4, gain: 0.5 });
  },
  thunder: (s: Sound, power: number) => {
    // a crack, then a roll that is longer the harder it strikes
    for (let i = 0; i < 4; i++) {
      hiss(s, {
        at: i * 0.028 + Math.random() * 0.02,
        filter: 'bandpass',
        from: 1800 + Math.random() * 3200,
        q: 1.5,
        decay: 0.05,
        gain: 0.4 + power * 0.25
      });
    }
    hiss(s, {
      at: 0.05,
      filter: 'lowpass',
      from: 1500 + power * 1800,
      to: 60,
      decay: 0.7 + power * 1.3,
      gain: 0.7
    });
    tone(s, {
      at: 0.03,
      from: 95 + power * 25,
      to: 26,
      decay: 0.7 + power,
      gain: 0.9
    });
    // each strike rings a step higher than the last
    const note = 220 * 2 ** ((power * 9) / 12);
    [1, 1.5, 2].forEach((ratio, i) =>
      tone(s, {
        type: 'triangle',
        from: note * ratio,
        detune: i % 2 ? 7 : -7,
        attack: 0.02,
        decay: 0.9 + power,
        gain: 0.05 + power * 0.05
      })
    );
  },
  heartbeat: (s: Sound, power: number) => {
    for (const at of [0, 0.17]) {
      tone(s, { at, from: 72, to: 38, decay: 0.2, gain: 0.6 + power * 0.5 });
    }
  },
  swell: (s: Sound, seconds: number) => {
    hiss(s, {
      filter: 'bandpass',
      from: 200,
      to: 5200,
      q: 1.4,
      attack: seconds * 0.95,
      decay: 0.06,
      gain: 0.45
    });
    [110, 165, 220].forEach(from =>
      tone(s, {
        type: 'sawtooth',
        from,
        to: from * 3,
        attack: seconds * 0.95,
        decay: 0.06,
        gain: 0.05
      })
    );
  },
  slash: (s: Sound) => {
    hiss(s, {
      filter: 'bandpass',
      from: 7500,
      to: 1200,
      q: 2.5,
      attack: 0.015,
      decay: 0.2,
      gain: 0.8
    });
    [2093, 2794, 4186].forEach((from, i) =>
      tone(s, { from, detune: i * 9, decay: 0.9 - i * 0.2, gain: 0.07 })
    );
  },
  boom: (s: Sound, power: number) => {
    hiss(s, {
      filter: 'lowpass',
      from: 6500,
      to: 70,
      attack: 0.01,
      decay: 1.4 + power * 0.8,
      gain: 1
    });
    tone(s, { from: 105, to: 22, decay: 1.6 + power, gain: 1 });
    tone(s, { type: 'square', from: 58, to: 24, decay: 0.5, gain: 0.25 });
    // splinters
    for (let i = 0; i < 12; i++) {
      tone(s, {
        at: 0.05 + Math.random() * 0.5,
        from: 1800 + Math.random() * 4200,
        decay: 0.2,
        gain: 0.03
      });
    }
  },
  fanfare: (s: Sound) => {
    // a choir on an open chord, that turns major once it has your attention
    const voices = (at: number, notes: number[], decay: number, gain: number) =>
      notes.forEach((from, i) => {
        for (const detune of [-9, 8]) {
          tone(s, {
            type: i % 2 ? 'triangle' : 'sawtooth',
            at,
            from,
            detune,
            attack: 0.05,
            decay,
            gain: i % 2 ? gain * 1.6 : gain
          });
        }
      });
    voices(0, [98, 147, 196, 294], 0.9, 0.05);
    voices(0.42, [130.8, 196, 261.6, 329.6, 392, 523.2], 3.2, 0.045);
    [1046.5, 1318.5, 1568, 2093].forEach((from, i) =>
      tone(s, { at: 0.42 + i * 0.07, from, decay: 1.6, gain: 0.06 })
    );
  }
};
type SoundName = keyof typeof SOUNDS;

export const useRitualAudio = () => {
  const { playSound } = usePrototype();
  const packAudio = usePackAudio();
  const volume = useSfxVolume(1.15);
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  watch(volume, value => {
    if (master) master.gain.value = value;
  });
  // a sound asked for after that would start another context, that nothing closes
  let isGone = false;
  onScopeDispose(() => {
    isGone = true;
    void ctx?.close();
    noise = null;
  });

  return {
    /** the sounds of the opener of the game */
    cues: {
      play(cue: PackSoundCue) {
        if (!isGone) packAudio.play(cue);
      },
      stop: (cue: PackSoundCue) => packAudio.stop(cue)
    },
    /** a sound file */
    file(id: string) {
      if (!isGone) playSound(id);
    },
    play(name: SoundName, power = 0) {
      if (isGone || volume.value <= 0) return;
      if (!ctx) {
        ctx = new AudioContext();
        master = ctx.createGain();
        master.gain.value = volume.value;
        // several of them land at once
        master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume();
      SOUNDS[name]({ ctx, out: master!, t: ctx.currentTime + 0.01 }, power);
    }
  };
};
export type RitualAudio = ReturnType<typeof useRitualAudio>;
