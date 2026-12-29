import { toSafeCardText, type CardDesign } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { defaultCardArt } from '@game/engine/src/card/card-utils';
import {
  CARD_KINDS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '@game/engine/src/card/card.enums';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { sortBy } from 'lodash-es';
import { sprites } from '@/assets';

const SPRITE_FOLDER = 'cards/';
const usedSpriteIds = new Set(
  Object.values(CARDS_DICTIONARY).map(({ art }) => art.default.sprite)
);
/** Every minion there is a sprite of, the ones that no card has first. */
export const DESIGN_SPRITE_IDS = sortBy(
  Object.keys(sprites)
    .filter(id => id.startsWith(`${SPRITE_FOLDER}minions/`))
    .map(id => id.slice(SPRITE_FOLDER.length)),
  [id => usedSpriteIds.has(id), id => id]
);

export const spriteName = (spriteId: string) =>
  spriteId.replace('minions/', '').replaceAll(/[-_]/g, ' ');

export const EMPTY_DESIGN: CardDesign = {
  name: '',
  description: '',
  factionId: FACTION_IDS.NEUTRAL,
  rarity: RARITIES.COMMON,
  spriteId: DESIGN_SPRITE_IDS[0],
  manaCost: 3,
  manaSupply: 2,
  commandment: 1,
  atk: 2,
  maxHp: 3
};

/** The text comes from a player: this is the only way it may be rendered. */
const designText = (description: string) =>
  toSafeCardText(description)
    // a space between two tags is dropped when the text is rendered, unless there is something next to it
    .replaceAll(/>(\s+)</g, '>\u200B$1<');

/** What a card needs to be shown. It has no effect: it can't be played. */
export const designBlueprint = (
  id: string,
  { spriteId, description, ...design }: CardDesign
) =>
  ({
    ...design,
    id,
    description: designText(description),
    kind: CARD_KINDS.MINION,
    setId: CARD_SETS.CORE,
    // the sprite may have been renamed since
    art: defaultCardArt(
      sprites[`${SPRITE_FOLDER}${spriteId}`] ? spriteId : DESIGN_SPRITE_IDS[0]
    ),
    collectable: false,
    speed: CARD_SPEED.SLOW,
    level: 1,
    exp: 1,
    tags: [],
    abilities: []
  }) as unknown as CardBlueprint;
