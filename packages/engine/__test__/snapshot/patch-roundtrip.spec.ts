import { describe, expect, it } from 'vitest';
import { DeepDiffer } from '../../src/utils/deep-differ';
import { PatchApplier } from '../../src/client/patch-applier';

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
