import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  noTargets,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import {
  evaluateCommandmentGain,
  evaluateMinionThreatForAttack,
  predictCombat
} from '../../../../ai/evaluation';

const CONFIG = {
  INFLUENCE_GAINED: 1
};

// ready, and able to attack it like on its owner's turn to act: not Stunned, not a Structure, past Stealth...
const isAmbusher = (card: AnyCard, prey: MinionCard) => (minion: MinionCard) =>
  minion.location === card.location && minion.canAttack(prey);

export const predation = defineSecretBlueprint({
  id: 'predation',
  name: 'Predation',
  description: dedent /*html*/ `
  When an enemy minion moves to this battlefield, choose a ready ally minion here to attack it. If it dies from this attack, gain ${CONFIG.INFLUENCE_GAINED} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/predation'),
  sounds: {
    play: 'sfx_neutral_makantorwarbeast_attack_impact'
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.CARD_AFTER_MOVE,
    filter(game, card, event) {
      const { card: prey } = event.data;
      return (
        isMinion(prey) &&
        prey.isEnemy(card) &&
        // another effect of the move may already have destroyed it or sent it away
        prey.isAlive &&
        prey.location === card.location &&
        singleAllyMinionTargetRules.canPlay(game, card, isAmbusher(card, prey))
      );
    }
  },
  async onTrigger(game, card, event) {
    const prey = event.data.card as MinionCard;
    const predicate = isAmbusher(card, prey);
    const result = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: `Select the minion that will attack ${prey.blueprint.name}`,
      predicate,
      canCancel: false,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        predicate
      ),
      aiHints: {
        shouldPick: ally => evaluateMinionThreatForAttack(game, ally as MinionCard, prey)
      }
    });
    if (result.cancelled) return;
    const [attacker] = result.result.cards;
    if (!attacker) return;

    let hasKilled = false;
    const unsubscribe = game.on(GAME_EVENTS.CARD_AFTER_DESTROY, ({ data }) => {
      hasKilled ||= data.card.equals(prey) && data.source.equals(attacker);
    });
    await game.combatSystem.attackFromEffect(attacker, prey);
    unsubscribe();

    // where the secret is, even if the attacker died too
    if (hasKilled) await card.battlefield?.gainScore(CONFIG.INFLUENCE_GAINED);
  },
  // a ready ally there attacks the best enemy that could move there
  aiHints: secretPersona((game, card, zone) => {
    const alliesHere = card.player.minions.filter(ally => ally.location === zone);
    return Math.max(
      0,
      ...card.player.enemyMinions
        .filter(enemy => enemy.location !== zone)
        .flatMap(prey =>
          alliesHere
            .filter(ally => ally.canAttack(prey))
            .map(
              ally =>
                evaluateMinionThreatForAttack(game, ally, prey) +
                (predictCombat(ally, prey).targetDies
                  ? evaluateCommandmentGain(
                      game,
                      card.player,
                      zone,
                      CONFIG.INFLUENCE_GAINED
                    )
                  : 0)
            )
        )
    );
  })
});
