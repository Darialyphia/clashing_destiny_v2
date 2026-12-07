import { describe, expect, it, vi } from 'vitest';
import {
  createFileBackedPackAudio,
  PACK_SOUND_CUES,
  type PackAudio,
  type PackSoundCue
} from './packAudio';

const fakeSynth = (): PackAudio => ({
  play: vi.fn(),
  stop: vi.fn(),
  dispose: vi.fn()
});

const setup = (files: Partial<Record<PackSoundCue, string>>) => {
  const synth = fakeSynth();
  const played: string[] = [];
  const stopped: string[] = [];
  const audio = createFileBackedPackAudio({
    files,
    fallback: synth,
    loadFile: file => ({
      play: () => played.push(file),
      stop: () => stopped.push(file)
    })
  });
  return { audio, synth, played, stopped };
};

describe('file-backed pack audio', () => {
  it('plays the synthesized sound of every cue when no file is mapped', () => {
    const { audio, synth, played } = setup({});

    Object.values(PACK_SOUND_CUES).forEach(cue => audio.play(cue));

    expect(played).toEqual([]);
    expect(synth.play).toHaveBeenCalledTimes(
      Object.values(PACK_SOUND_CUES).length
    );
  });

  it('plays the file of a mapped cue instead of its synthesized sound', () => {
    const { audio, synth, played } = setup({
      [PACK_SOUND_CUES.TEAR]: 'pack-tear'
    });

    audio.play(PACK_SOUND_CUES.TEAR);

    expect(played).toEqual(['pack-tear']);
    expect(synth.play).not.toHaveBeenCalled();
  });

  it('mapping one cue leaves every other cue synthesized', () => {
    const { audio, synth, played } = setup({
      [PACK_SOUND_CUES.TEAR]: 'pack-tear'
    });

    audio.play(PACK_SOUND_CUES.CARD_DEAL);
    audio.play(PACK_SOUND_CUES.STINGER_LEGENDARY);

    expect(played).toEqual([]);
    expect(synth.play).toHaveBeenCalledWith(PACK_SOUND_CUES.CARD_DEAL);
    expect(synth.play).toHaveBeenCalledWith(PACK_SOUND_CUES.STINGER_LEGENDARY);
  });

  it('stops the charge loop wherever it plays from', () => {
    const mapped = setup({ [PACK_SOUND_CUES.CHARGE_LOOP]: 'charge' });
    mapped.audio.stop(PACK_SOUND_CUES.CHARGE_LOOP);
    expect(mapped.stopped).toEqual(['charge']);
    expect(mapped.synth.stop).not.toHaveBeenCalled();

    const synthesized = setup({});
    synthesized.audio.stop(PACK_SOUND_CUES.CHARGE_LOOP);
    expect(synthesized.synth.stop).toHaveBeenCalledWith(
      PACK_SOUND_CUES.CHARGE_LOOP
    );
  });

  it('disposes of the synthesizer with it', () => {
    const { audio, synth } = setup({});

    audio.dispose();

    expect(synth.dispose).toHaveBeenCalled();
  });
});
