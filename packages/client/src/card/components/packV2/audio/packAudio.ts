import type { Values } from '@game/shared';
import type { RevealRarity } from '../revealLadder';

/** Every sound the v2 opener makes. */
export const PACK_SOUND_CUES = {
  DRAG_PICKUP: 'drag-pickup',
  HOVER_OVER_ALTAR: 'hover-over-altar',
  DROP: 'drop',
  /** rises while the pack builds up, and loops until stopped */
  CHARGE_LOOP: 'charge-loop',
  TEAR: 'tear',
  CARD_DEAL: 'card-deal',
  CARD_HOVER: 'card-hover',
  STINGER_COMMON: 'stinger-common',
  STINGER_RARE: 'stinger-rare',
  STINGER_EPIC: 'stinger-epic',
  STINGER_LEGENDARY: 'stinger-legendary',
  FOIL_SHIMMER: 'foil-shimmer',
  REROLL_DISSOLVE: 'reroll-dissolve',
  RARITY_UPGRADE: 'rarity-upgrade',
  REVEAL_ALL: 'reveal-all'
} as const;
export type PackSoundCue = Values<typeof PACK_SOUND_CUES>;

/** The cues that loop until stopped. */
export const LOOPING_PACK_SOUND_CUES: ReadonlySet<PackSoundCue> = new Set([
  PACK_SOUND_CUES.CHARGE_LOOP
]);

export const STINGERS: Record<RevealRarity, PackSoundCue> = {
  common: PACK_SOUND_CUES.STINGER_COMMON,
  rare: PACK_SOUND_CUES.STINGER_RARE,
  epic: PACK_SOUND_CUES.STINGER_EPIC,
  legendary: PACK_SOUND_CUES.STINGER_LEGENDARY
};

/** Where the opener's sounds come from: it never calls WebAudio directly. */
export interface PackAudio {
  /** Plays a cue. A looping cue plays until `stop`. */
  play(cue: PackSoundCue): void;
  /** Stops a looping cue. */
  stop(cue: PackSoundCue): void;
  dispose(): void;
}

/** A sound file, as `useSoundEffect` plays it. */
export type PackSoundFile = { play(): void; stop(): void };

/**
 * Plays the cues mapped to a file from that file, and every other cue from `fallback`,
 * so the synthesized sounds can be replaced one cue at a time.
 */
export const createFileBackedPackAudio = ({
  files,
  fallback,
  loadFile
}: {
  /** the sound id (`assets/sfx/<id>.mp3`) to play for each cue */
  files: Partial<Record<PackSoundCue, string>>;
  fallback: PackAudio;
  loadFile: (file: string, options: { loop: boolean }) => PackSoundFile;
}): PackAudio => {
  const loaded = new Map<PackSoundCue, PackSoundFile>();
  (Object.entries(files) as [PackSoundCue, string][]).forEach(([cue, file]) => {
    loaded.set(cue, loadFile(file, { loop: LOOPING_PACK_SOUND_CUES.has(cue) }));
  });

  return {
    play(cue) {
      const file = loaded.get(cue);
      if (file) file.play();
      else fallback.play(cue);
    },
    stop(cue) {
      const file = loaded.get(cue);
      if (file) file.stop();
      else fallback.stop(cue);
    },
    dispose() {
      fallback.dispose();
    }
  };
};
