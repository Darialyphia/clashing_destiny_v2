import type { BoardSkinId } from '@game/engine/src/board/board-skins';
import type { CardSkinId } from '@game/engine/src/card/card-skins';
import type { FoilEffectId } from '@game/engine/src/card/foil-effects';
import type { Values } from '@game/shared';
import type { EmoteId } from './emotes';

/** What a player either owns or doesn't. Cards, booster packs and currencies have quantities, and their own tables. */
export const COSMETIC_KINDS = {
  FOIL_EFFECT: 'foil_effect',
  CARD_SKIN: 'card_skin',
  BOARD_SKIN: 'board_skin',
  EMOTE: 'emote'
} as const;

export type CosmeticKind = Values<typeof COSMETIC_KINDS>;

/** One member per kind, so that each has its own type of item id. */
export type Cosmetic =
  | {
      kind: typeof COSMETIC_KINDS.FOIL_EFFECT;
      itemId: FoilEffectId;
    }
  | {
      kind: typeof COSMETIC_KINDS.CARD_SKIN;
      itemId: CardSkinId;
    }
  | {
      kind: typeof COSMETIC_KINDS.BOARD_SKIN;
      itemId: BoardSkinId;
    }
  | {
      kind: typeof COSMETIC_KINDS.EMOTE;
      itemId: EmoteId;
    };

/** As stored: the item may have been withdrawn since the player got it. */
export type OwnedCosmetic = { kind: CosmeticKind; itemId: string };
