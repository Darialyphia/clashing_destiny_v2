import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { EphemeralModifier } from '../../../../modifier/modifiers/ephemeral.modifier';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import {
  onDestroyedEvaluation,
  getOwnerBestValue,
  type MinionTargeting
} from '../../../../ai/minion-traits';
import { evaluateDestroy } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

// Ephemeral banishes the minion at the end of the turn: about as good as destroying it
const curse: MinionTargeting = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => evaluateDestroy(game, card.player, target)
};

export const cursedDervish: MinionBlueprint = {
  id: 'cursed-dervish',
  name: 'Cursed Dervish',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Give <rt-keyword>Ephemeral</rt-keyword> to an enemy minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/cursed-dervish'),
  sounds: {
    play: 'sfx_spell_icepillar_melt',
    attack: 'sfx_f6_seismicelemental_attack_impact',
    dealDamage: 'sfx_f2_lanternfox_death',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 1,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          onDestroyedEvaluation(game, card, player =>
            getOwnerBestValue(
              card,
              player,
              curse
                .getCandidates(game, card)
                .map(enemy => evaluateDestroy(game, player, enemy))
            )
          )
        ],
        async handler() {
          if (!singleEnemyMinionTargetRules.canPlay(game, card)) return;

          const result = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an enemy minion to inflict Ephemeral',
            aiHints: {
              shouldPick: pickTarget(curse)
            },
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              () => true
            )
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;
          await target.modifiers.add(new EphemeralModifier(game, card));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
