import { assets } from '@/assets';

const AVATARS = ['argeon', 'erina', 'kaleos', 'zirix'] as const;

/** Players can't choose their portrait yet: each name always gets the same one. */
export const avatarNameOf = (username: string) => {
  // FNV-1a: its high bits are the ones that are mixed well enough for so few choices
  let hash = 2166136261;
  for (const character of username.toLowerCase()) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  }
  return AVATARS[(hash >>> 16) % AVATARS.length];
};
export const avatarOf = (username: string) =>
  assets[`avatars/${avatarNameOf(username)}`].path;
