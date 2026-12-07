import {
  useSfxVolume,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import { createFileBackedPackAudio, type PackSoundCue } from './packAudio';
import { createSynthPackAudio } from './packAudioSynth';

/**
 * The cues played from a sound file (`assets/sfx/<id>.mp3`) instead of being synthesized.
 * Add a cue here to replace its synthesized sound: the other cues keep theirs.
 */
export const PACK_SOUND_FILES: Partial<Record<PackSoundCue, string>> = {};

/** The v2 opener's sounds, at the volume of the user's sound effects settings. */
export const usePackAudio = (files = PACK_SOUND_FILES) => {
  const synth = createSynthPackAudio();
  const volume = useSfxVolume();
  watch(volume, value => synth.setVolume(value), { immediate: true });

  const audio = createFileBackedPackAudio({
    files,
    fallback: synth,
    loadFile: (file, { loop }) => {
      const sound = useSoundEffect(file, { loop });
      return {
        play: () => sound.value?.play(),
        stop: () => sound.value?.stop()
      };
    }
  });

  onScopeDispose(() => audio.dispose());
  return audio;
};
