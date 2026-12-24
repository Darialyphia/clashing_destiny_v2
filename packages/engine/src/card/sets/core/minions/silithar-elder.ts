import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { OnScoreModifier } from '../../../../modifier/modifiers/on-score.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import {
  evaluateEggLaid,
  layEgg,
  layEggWhereDestroyedModifier
} from '../../../egg-utils';
import { youngSilithar } from './young-silithar';

export const silitharElder: MinionBlueprint = {
  id: 'silithar-elder',
  name: 'Silithar Elder',
  description: dedent /*html*/ `
  <rt-trigger>On Score</rt-trigger> Summon an <rt-card>Egg</rt-card> of <rt-card>Young Silithar</rt-card> in your base.
  <rt-trigger>On Destroyed</rt-trigger> Summon an <rt-card>Egg</rt-card> of <rt-card>Silithar Elder</rt-card> where I died.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/silithar-elder'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f5_silitharelder_attack_swing',
    dealDamage: 'sfx_f5_silitharelder_attack_impact',
    takeDamage: 'sfx_f5_silitharelder_hit',
    death: 'sfx_f5_silitharelder_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 6,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(layEggWhereDestroyedModifier(game, card, silitharElder));
    await card.modifiers.add(
      new OnScoreModifier(game, card, {
        async handler() {
          await layEgg(game, card, youngSilithar);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    shouldScore: (_game, card, base) =>
      base + evaluateEggLaid(card.player, card.player, youngSilithar)
  })
};
