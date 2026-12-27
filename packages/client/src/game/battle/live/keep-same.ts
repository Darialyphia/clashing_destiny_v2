const isPlain = (value: unknown): value is Record<string, unknown> =>
  !!value &&
  typeof value === 'object' &&
  [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(value));

/**
 * The same as `now`, made of the parts of `before` that haven't changed.
 * The battle is made again from the game each time something happens: only what is really different is drawn again.
 */
export const keepSame = <T>(before: unknown, now: T): T => {
  if (Object.is(before, now)) return now;
  if (!isPlain(before) || !isPlain(now)) return now;
  if (Array.isArray(before) !== Array.isArray(now)) return now;
  const keys = Object.keys(now);
  let isSame = Object.keys(before).length === keys.length;
  const made = (Array.isArray(now) ? [] : {}) as Record<string, unknown>;
  for (const key of keys) {
    made[key] = keepSame(before[key], (now as Record<string, unknown>)[key]);
    if (!(key in before) || !Object.is(made[key], before[key])) isSame = false;
  }
  return (isSame ? before : made) as T;
};
