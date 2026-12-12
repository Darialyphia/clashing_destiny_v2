import type { OwnedCosmetic } from '../../cosmetic/cosmetic.constants';
import type { ShopReward } from '../catalog';

/** Buying it would give nothing: it only has cosmetics, and the player owns them all. */
export const isAlreadyOwned = (contents: ShopReward[], owned: OwnedCosmetic[]) =>
  contents.every(
    item =>
      item.type === 'cosmetic' &&
      owned.some(({ kind, itemId }) => kind === item.kind && itemId === item.itemId)
  );
