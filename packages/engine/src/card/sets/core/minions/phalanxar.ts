import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { ToughModifier } from '../../../../modifier/modifiers/tough.modifier';
import { defaultAIMinion } from '../../../../ai/hint-personas';

const CONFIG = {
  TOUGH: 1
};

export const phalanxar: MinionBlueprint = {
  id: 'phalanxar',
  name: 'Phalanxar',
  description: dedent /*html*/ `
  <rt-keyword>Tough ${CONFIG.TOUGH}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/phalanxar'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_hailstonehowler_attack_swing',
    dealDamage: 'sfx_neutral_hailstonehowler_impact',
    takeDamage: 'sfx_neutral_hailstonehowler_hit',
    death: 'sfx_neutral_hailstonehowler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ToughModifier<MinionCard>(game, card, { amount: CONFIG.TOUGH })
    );
  },
  async onPlay() {},
  // combat predictions read the damage it takes through Tough
  aiHints: defaultAIMinion
};
