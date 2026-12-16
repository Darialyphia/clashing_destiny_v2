import type { Game } from '../game/game';
import type { ArtifactCard } from '../card/entities/artifact.entity';
import type { AnyCard } from '../card/entities/card.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import { singleAllyMinionTargetRules } from '../card/card-utils';
import { EquippedModifier } from '../modifier/modifiers/equip.modifier';
import { evaluateCardValueInHand } from './evaluation';
import type { ArtifactPersona } from './hint-personas';
import { evaluateBestTarget, type CardTargeting } from './targeting';

/**
 * an artifact is worth what it will do once on the board, scaled by how efficiently it uses the player's mana
 * an artifact worth nothing or less is never played: it scores at or below passing
 */
export const artifactPersona = (
  evaluateArtifact: (game: Game, card: ArtifactCard) => number
): ArtifactPersona => ({
  shouldPlay: (game, card) =>
    evaluateCardValueInHand(game, card, evaluateArtifact(game, card))
});

/**
 * for artifacts whose value comes from a targeted ability: worth using it on its best target
 * pair it with targetedAbilityHints and pickTarget on the ability
 */
export const abilityArtifactPersona = <T extends AnyCard>(
  targeting: CardTargeting<ArtifactCard, T>
): ArtifactPersona =>
  artifactPersona((game, card) => evaluateBestTarget(game, card, targeting));

const getEquippedMinion = (card: ArtifactCard) =>
  card.modifiers.list.find(
    (modifier): modifier is EquippedModifier => modifier instanceof EquippedModifier
  )?.attachedTo;

/**
 * the targeting of an Equip ability: any ally minion
 * equipment buffs one minion at a time, so equipping another one is only worth the difference
 */
export const equipTargeting = (
  evaluateEquip: (game: Game, card: ArtifactCard, target: MinionCard) => number
): CardTargeting<ArtifactCard, MinionCard> => ({
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const equipped = getEquippedMinion(card);
    if (!equipped) return evaluateEquip(game, card, target);
    if (equipped.equals(target)) return 0;
    return evaluateEquip(game, card, target) - evaluateEquip(game, card, equipped);
  }
});
