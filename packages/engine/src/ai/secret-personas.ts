import type { Game } from '../game/game';
import type { SecretCard } from '../card/entities/secret.entity';
import {
  BATTLEFIELD_ZONES,
  evaluateCardValueInHand,
  getBattlefield,
  type BattlefieldZone
} from './evaluation';
import { AI_SCORE } from './ai-score';
import type { SecretPersona } from './hint-personas';

// a secret only pays off if the opponent walks into it
const SECRET_TRIGGER_LIKELIHOOD = 0.5;

const getFreeZones = (card: SecretCard) =>
  BATTLEFIELD_ZONES.filter(zone => !getBattlefield(card.player, zone).secretCard);

/**
 * a secret is worth what it would do if it triggered at a battlefield right now, discounted by the chance it triggers
 * it is played at the battlefield where it is worth the most, scaled by how efficiently it uses the player's mana
 * evaluateTrigger looks at the board as it is: the minions that would trigger it or be affected by it
 */
export const secretPersona = (
  evaluateTrigger: (game: Game, card: SecretCard, zone: BattlefieldZone) => number
): SecretPersona => ({
  shouldPlaceAt: (game, card, zone) =>
    evaluateTrigger(game, card, zone) * SECRET_TRIGGER_LIKELIHOOD,
  shouldPlay: (game, card) => {
    // the blueprint's own hints, so traits adjusting shouldPlaceAt are taken into account
    const values = getFreeZones(card).map(zone =>
      card.blueprint.aiHints.shouldPlaceAt(game, card, zone)
    );
    const best = values.length ? Math.max(...values) : AI_SCORE.PASS;
    return evaluateCardValueInHand(game, card, best);
  }
});
