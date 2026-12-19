import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { InstantModifier } from '../../../../modifier/modifiers/instant.modifier';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const nightsorrowAssassin: MinionBlueprint = {
  id: 'nightsorrow-assassin',
  name: 'Nightsorrow Assassin',
  description: dedent /*html*/ `
  <rt-keyword>Instant</rt-keyword>, <rt-keyword>Airdrop</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/nightsorrow-assassin'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f2melee_attack_swing_2',
    dealDamage: 'sfx_f2melee_attack_impact_1',
    takeDamage: 'sfx_neutral_gambitgirl_hit',
    death: 'sfx_f1_elyxstormblade_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new InstantModifier(game, card));
    await card.modifiers.add(new AirdropModifier(game, card));
  },
  async onPlay() {},
  // the AI reads Instant and Airdrop from the minion to value it and place it
  aiHints: defaultAIMinion
};
