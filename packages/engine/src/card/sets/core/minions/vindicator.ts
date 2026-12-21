import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { DoubleAttackModifier } from '../../../../modifier/modifiers/double-attack.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEngageTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff, willReadyAfterAttack } from '../../../../ai/evaluation';
import { pickTarget, type CardTargeting } from '../../../../ai/targeting';

const isOtherAllyHere = (card: MinionCard) => (candidate: MinionCard) =>
  !candidate.equals(card) && candidate.location === card.location;

/**
 * a second attack this turn: worth about as much as doubling its attack for the turn
 * nothing for a minion that cannot attack anymore, or whose next attack already readies it
 */
const evaluateDoubleAttack = (game: Game, card: MinionCard, target: MinionCard) => {
  if (target.isExhausted || willReadyAfterAttack(target)) return 0;
  return evaluateStatBuff(
    game,
    card.player,
    target,
    { atk: target.atk },
    { thisTurnOnly: true }
  );
};

const doubleAttack: CardTargeting<MinionCard, MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isOtherAllyHere(card)),
  evaluate: evaluateDoubleAttack
};

export const vindicator: MinionBlueprint = {
  id: 'vindicator',
  name: 'Vindicator',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> Give another ally minion here <rt-keyword>Double Attack</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/vindicator'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f5_vindicator_attack_swing',
    dealDamage: 'sfx_f5_vindicator_attack_impact',
    takeDamage: 'sfx_f5_vindicator_hit',
    death: 'sfx_f5_vindicator_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'base',
        location: 'battlefield',
        async handler() {
          const predicate = isOtherAllyHere(card);
          if (!singleAllyMinionTargetRules.canPlay(game, card, predicate)) return;

          const result = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            predicate,
            canCancel: false,
            label: 'Select an ally minion to give Double Attack',
            timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              predicate
            ),
            aiHints: { shouldPick: pickTarget(doubleAttack) }
          });
          if (result.cancelled) return;

          const [target] = result.result.cards;
          if (!target) return;
          await target.modifiers.add(
            new DoubleAttackModifier(game, card, {
              mixins: [new UntilEndOfTurnModifierMixin(game)]
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the effect picks among the allies at the battlefield it engages at
    onEngageTrait((game, card, space) =>
      Math.max(
        0,
        ...card.player.minions
          .filter(ally => !ally.equals(card) && ally.location === space.position.zone)
          .map(ally => evaluateDoubleAttack(game, card, ally))
      )
    )
  )
};
