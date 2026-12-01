import { describe, expect, it } from 'vitest';
import { DeepDiffer } from '../../src/utils/deep-differ';
import { PatchApplier } from '../../src/client/patch-applier';
import { hashValue } from '../../src/utils/state-hash';

const replay = <T extends Record<string, any>>(snapshots: T[]) => {
  const differ = new DeepDiffer();
  const applier = new PatchApplier();
  let client = snapshots[0];
  for (let i = 1; i < snapshots.length; i++) {
    client = applier.applyPatches(
      client,
      differ.generatePatches(snapshots[i], snapshots[i - 1])
    );
    expect(client).toEqual(snapshots[i]);
  }
};

describe('snapshot patch round-trip', () => {
  it('keeps id arrays in sync when an item is inserted before existing ones', () => {
    // A board space frees up before other empty spaces, then gets occupied again.
    replay([
      { potentialMoveTargets: ['L1', 'R0'] },
      { potentialMoveTargets: ['L0', 'L1', 'R0'] },
      { potentialMoveTargets: ['L1', 'R0'] }
    ]);
  });

  it('propagates reordering of the same ids', () => {
    replay([{ hand: ['a', 'b', 'c'] }, { hand: ['c', 'a', 'b'] }]);
  });
});

describe('state hash', () => {
  it('ignores key order', () => {
    expect(hashValue({ a: 1, b: { c: [1, 2], d: 'x' } })).toBe(
      hashValue({ b: { d: 'x', c: [1, 2] }, a: 1 })
    );
  });

  it('distinguishes array order', () => {
    expect(hashValue({ a: [1, 2] })).not.toBe(hashValue({ a: [2, 1] }));
  });

  it('can hash undefined', () => {
    expect(hashValue(undefined)).not.toBe(hashValue({}));
  });
});
