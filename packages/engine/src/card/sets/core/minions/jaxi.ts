import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { miniJax } from './mini-jax';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

export const jaxi: MinionBlueprint = {
  id: 'jaxi',
  name: 'Jaxi',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Summon a <rt-card>Mini-Jax</rt-card> in your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/jaxi'),
  sounds: {
    play: 'sfx_neutral_sai_hit',
    attack: 'sfx_neutral_jaxi_attack_swing',
    dealDamage: 'sfx_neutral_jaxi_impact',
    takeDamage: 'sfx_neutral_jaxi_hit',
    death: 'sfx_neutral_jaxi_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          onDestroyedEvaluation(game, card, player =>
            evaluateMinionSummoned(card.player, player, miniJax)
          )
        ],
        async handler() {
          const space = card.player.boardSide.base.find(space => space.isEmpty);
          if (!space) return;

          const token = await card.player.generateCard<MinionCard>(
            miniJax.id,
            card.isFoil,
            card.foilEffectId
          );
          await token.playImmediatelyAt(space, { shouldExhaust: false });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
