import type { PremiumPack } from '../stripe';

type PackPrice = Pick<PremiumPack, 'premiumAmount' | 'unitAmount' | 'currency'>;

// The pack that sets the real money value of premium currency: the one where it costs the most.
// EU consumer rules want that value "without applying quantity discounts or other promotional
// offers" (Digital Fairness Act proposal, recital 61), whatever the player actually paid.
export const premiumReferencePack = <T extends PackPrice>(packs: T[]): T | null =>
  packs.reduce<T | null>((reference, pack) => {
    if (!reference) return pack;
    const rate = pack.unitAmount / pack.premiumAmount;
    return rate > reference.unitAmount / reference.premiumAmount ? pack : reference;
  }, null);

// Rounded up, so it never understates the price. Give it the total amount of premium currency
// rather than multiplying its result, which would add up the rounding.
export const premiumMonetaryValue = (
  premiumAmount: number,
  referencePack: PackPrice
): { unitAmount: number; currency: string } => ({
  unitAmount: Math.ceil(
    (premiumAmount * referencePack.unitAmount) / referencePack.premiumAmount
  ),
  currency: referencePack.currency
});
