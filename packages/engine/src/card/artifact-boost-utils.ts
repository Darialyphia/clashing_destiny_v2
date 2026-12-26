import { AIEvaluationInterceptorMixin } from '../ai/ai-evaluation-interceptor.mixin';
import {
  boostAbilityHints,
  boostTargeting,
  type MinionBoost
} from '../ai/artifact-personas';
import { pickTarget } from '../ai/targeting';
import type { Game } from '../game/game';
import { CardAuraModifierMixin } from '../modifier/mixins/aura.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../modifier/modifier.entity';
import type { AbilityBlueprint } from './card-blueprint';
import { singleAllyMinionTargetRules } from './card-utils';
import type { ArtifactCard } from './entities/artifact.entity';
import type { MinionCard } from './entities/minion.entity';

/**
 * the ability of an artifact boosting an ally minion this turn: it is Instant, exhausts the artifact, and costs it durability
 * kept out of the card files: everything they export is registered as a card
 */
export const boostAbility = ({
  id,
  label,
  manaCost,
  description,
  durabilityLoss = 1,
  boost,
  getModifiers
}: {
  id: string;
  label: string;
  manaCost: number;
  // what the minion gets: that the ability is Instant and costs durability is added to it
  description: string;
  durabilityLoss?: number;
  // what the AI knows of it
  boost: MinionBoost;
  // called before the durability is lost. They are removed at the end of the turn
  getModifiers: (
    game: Game,
    card: ArtifactCard,
    target: MinionCard
  ) => Modifier<MinionCard>[];
}): AbilityBlueprint<ArtifactCard, MinionCard> => {
  const targeting = boostTargeting(boost);
  const { evaluateAttackEffect } = boost;

  return {
    id,
    label,
    description: [
      '<rt-keyword>Instant</rt-keyword>.',
      description,
      durabilityLoss > 0
        ? `This loses ${durabilityLoss} durability.`
        : 'This does not lose durability.'
    ].join(' '),
    manaCost,
    isInstant: true,
    shouldExhaust: true,
    canUse: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
    getTargets: (game, card) =>
      singleAllyMinionTargetRules.getTargets({
        game,
        card,
        canCancel: true,
        timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
        aiHints: { shouldPick: pickTarget(targeting) }
      }),
    async onResolve(game, card, targets) {
      const [target] = targets.cards;
      if (!target) return;

      const modifiers = getModifiers(game, card, target);
      // it is on the minion rather than on the artifact, which can break: the minion keeps it until the end of the turn
      // the modifiers are given through an aura so that they all end with it, even those disabled at that time
      await target.modifiers.add(
        new Modifier<MinionCard>(`${id}-boost`, game, card, {
          mixins: [
            new UntilEndOfTurnModifierMixin(game),
            new RemoveOnLeaveBoardModifierMixin(game),
            new CardAuraModifierMixin<MinionCard>(game, card, {
              isElligible: candidate => candidate.equals(target),
              getModifiers: () => modifiers
            }),
            new AIEvaluationInterceptorMixin<'attack', MinionCard>(game, {
              key: 'attack',
              interceptor(value, { player, attacker, target: defender }) {
                if (!evaluateAttackEffect || !attacker.equals(target)) return value;
                const effect = evaluateAttackEffect(game, card, attacker, defender, {});
                return attacker.player.equals(player) ? value + effect : value - effect;
              }
            })
          ]
        })
      );

      if (durabilityLoss > 0) await card.loseDurability(durabilityLoss);
    },
    aiHints: boostAbilityHints(boost)
  };
};
