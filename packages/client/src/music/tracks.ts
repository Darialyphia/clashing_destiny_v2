import { assets } from '@/assets';

type Track = {
  src: string;
  /** whether it goes on from where it was left, rather than from its start, when it comes back */
  isResumed: boolean;
  /** whether it starts at full volume in place of the previous track, rather than crossing with it */
  isSudden: boolean;
};

/**
 * Made from the masters, brought to -16 LUFS so that they are all as loud as each other:
 * `ffmpeg -i <name>.wav -map 0:a -map_metadata -1 -af volume=<gain>dB -c:a aac -b:a 160k -movflags +faststart <name>.m4a`
 */
export const TRACKS = {
  menu: { src: assets['bgm/main_menu'].path, isResumed: true, isSudden: false },
  battle: { src: assets['bgm/battle'].path, isResumed: false, isSudden: true }
} satisfies Record<string, Track>;

export type TrackId = keyof typeof TRACKS;
