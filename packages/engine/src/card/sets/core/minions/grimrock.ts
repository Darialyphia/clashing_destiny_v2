import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { ToughModifier } from '../../../../modifier/modifiers/tough.modifier';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';

const CONFIG = {
  TOUGH: 1
};

export const grimrock: MinionBlueprint = {
  id: 'grimrock',
  name: 'Grimrock',
  description: dedent /*html*/ `
  <rt-keyword>Tough ${CONFIG.TOUGH}</rt-keyword>, <rt-keyword>Protector</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/grimrock'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_neutral_grimrock_attack_impact',
    takeDamage: 'sfx_neutral_grimrock_hit',
    death: 'sfx_neutral_grimrock_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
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
    await card.modifiers.add(new ProtectorModifier<MinionCard>(game, card));
  },
  async onPlay() {},
  // combat predictions read Tough and Vigilant
  aiHints: defaultAIMinion
};
