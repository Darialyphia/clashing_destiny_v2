const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * JSON serialization with object keys sorted, so two structurally equal values
 * produce the same string regardless of key insertion order.
 * Follows JSON semantics (undefined fields dropped, etc.) since that is what
 * survives the trip over the network.
 */
const stableStringify = (value: unknown) =>
  JSON.stringify(value, (_key, val) => {
    if (!isPlainObject(val)) return val;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(val).sort()) {
      sorted[key] = val[key];
    }
    return sorted;
  });

// cyrb53: fast, well-distributed 53-bit string hash. Not cryptographic, only used to detect drift.
const hashString = (str: string) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

// JSON.stringify returns undefined for undefined, which still needs a hash (e.g. an entity missing on one side)
export const hashValue = (value: unknown) =>
  hashString(stableStringify(value) ?? 'undefined');

/**
 * Hash of a snapshot's serialized entities, used by clients to check that the state
 * they rebuilt from patches matches the server's.
 * Only entities are hashed: every other part of a snapshot is sent whole each time.
 */
export const hashEntities = (entities: Record<string, unknown>) => hashValue(entities);
