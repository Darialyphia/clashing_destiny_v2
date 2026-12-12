import type { Values } from '@game/shared';
import type { CardArt } from './card-blueprint';

/**
 * What a foil card looks like. Players get the crystal one with every foil card and buy the others in the shop,
 * then choose which one their foil cards use in each deck.
 *
 * The small card, seen on the board, only draws the `crystal*` options:
 * an effect that differs by its other options would look like the crystal one during a game.
 */
export const FOIL_EFFECTS = {
  crystal: {
    id: 'crystal',
    name: 'Crystal',
    description: 'A crystal carved around the card, under a sky full of stars.',
    options: {
      crystal: true,
      starField: true
    }
  },
  storm: {
    id: 'storm',
    name: 'Storm',
    description: 'Rainbow lightning circles the card and strikes its frame.',
    options: {
      crystal: true,
      starField: true,
      crystalLightning: true,
      crystalLightningSpeed: 0.15,
      crystalLightningDistance: 15
    }
  },
  blaze: {
    id: 'blaze',
    name: 'Blaze',
    description: 'The card burns with flames of its own colors.',
    options: {
      crystal: true,
      starField: true,
      crystalFlames: true
    }
  },
  diamond: {
    id: 'diamond',
    name: 'Diamond',
    description: 'A wall of cut diamonds sparkles behind the card.',
    options: {
      crystal: true,
      starField: true,
      crystalDiamonds: true
    }
  }
} as const satisfies Record<
  string,
  { id: string; name: string; description: string; options: CardArt['foil'] }
>;

export type FoilEffect = Values<typeof FOIL_EFFECTS>;
export type FoilEffectId = FoilEffect['id'];

export const DEFAULT_FOIL_EFFECT = FOIL_EFFECTS.crystal;

/** Decks and replays can refer to an effect that no longer exists: it falls back to the default one. */
export const getFoilEffect = (id?: string | null): FoilEffect =>
  Object.values(FOIL_EFFECTS).find(effect => effect.id === id) ?? DEFAULT_FOIL_EFFECT;

/** The effect a foil card uses in a deck: its own one if it has any, or the one of the whole deck. */
export const getDeckCardFoilEffectId = (
  deck: { foilEffectId?: string | null },
  card: { foilEffectId?: string | null }
) => card.foilEffectId ?? deck.foilEffectId ?? null;
