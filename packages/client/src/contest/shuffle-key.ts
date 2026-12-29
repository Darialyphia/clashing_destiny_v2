/** A number that looks random, but is always the same for the same text (FNV-1a): sorting by it shuffles. */
export const shuffleKey = (text: string) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
};
