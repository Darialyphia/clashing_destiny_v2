import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import {
  canStillAct,
  evaluateExhaust,
  evaluateReady,
  predictCombat
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const EFFECT = 'The next time I take damage this turn, ready me';

// the opponent may just not attack it
const EXPECTED_ATTACK_CHANCE = 0.5;

const makeBloodrage = (game: Game, card: AnyCard) => {
  let isWaitingForCombat = false;

  const trigger = async (modifier: Modifier<MinionCard>) => {
    const minion = modifier.target;
    await modifier.remove();
    if (!minion.isAlive || !minion.isExhausted) return;
    await game.emit(
      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: minion,
        message: `${minion.blueprint.name} readies itself with Bloodrage.`
      })
    );
    await minion.wakeUp();
  };

  const modifier: Modifier<MinionCard> = new Modifier<MinionCard>(
    'bloodrage',
    game,
    card,
    {
      name: 'Bloodrage',
      description: `${EFFECT}.`,
      icon: 'icons/keyword-rage',
      isUnique: true,
      mixins: [
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE,
          // damage that was entirely prevented (Shield, Tough...) is not damage taken
          filter: event =>
            event.data.card.equals(modifier.target) && event.data.amount > 0,
          async handler() {
            // the attacker is only exhausted once the damage is dealt: readying it before would be lost
            if (game.combatSystem.isCombatOngoing) {
              isWaitingForCombat = true;
              return;
            }
            await trigger(modifier);
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.COMBAT_ENDED,
          filter: () => isWaitingForCombat,
          handler: () => trigger(modifier)
        }),
        new AIEvaluationInterceptorMixin(game, {
          key: 'attack',
          interceptor(value, { player, attacker, target }) {
            if (!attacker.equals(modifier.target)) return value;
            return value + evaluateReadiedByAttack(game, player, attacker, target);
          }
        }),
        new UntilEndOfTurnModifierMixin(game),
        new RemoveOnLeaveBoardModifierMixin(game)
      ]
    }
  );

  return modifier;
};

// attacking a minion that retaliates does not exhaust it in the end, as long as it survives
const evaluateReadiedByAttack = (
  game: Game,
  player: AnyCard['player'],
  attacker: MinionCard,
  target: MinionCard
) => {
  const { damageToAttacker, attackerDies } = predictCombat(attacker, target);
  if (damageToAttacker <= 0 || attackerDies) return 0;
  return -evaluateExhaust(game, player, attacker);
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const enemies = card.player.enemyMinions.filter(
      enemy => target.isOnBattlefield && enemy.location === target.location
    );

    if (target.isExhausted) {
      const canBeReadied = enemies.some(enemy => {
        if (!canStillAct(enemy) || !target.canBeAttacked(enemy)) return false;
        const { damageToTarget, targetDies } = predictCombat(enemy, target);
        return damageToTarget > 0 && !targetDies;
      });
      return canBeReadied
        ? evaluateReady(game, card.player, target) * EXPECTED_ATTACK_CHANCE
        : 0;
    }

    if (!canStillAct(target)) return 0;
    return Math.max(
      0,
      ...enemies
        .filter(enemy => enemy.canBeAttacked(target))
        .map(enemy => evaluateReadiedByAttack(game, card.player, target, enemy))
    );
  }
};

export const bloodrage: SpellBlueprint<MinionCard> = {
  id: 'bloodrage',
  name: 'Bloodrage',
  description: dedent /*html*/ `
  Give an ally minion "${EFFECT}".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/bloodrage'),
  sounds: {
    play: 'sfx_neutral_chaoselemental_attack_swing'
  },
  fx: {
    play: spriteFx({
      applied: [
        {
          sprite: 'fx_f5_flashreincarnation',
          animation: 'default',
          offset: { x: 0, y: 35 },
          reverse: true
        },
        {
          sprite: 'fx_f5_naturalselection',
          animation: 'default',
          offset: { x: 0, y: 35 },
          tint: '#ff4b19',
          reverse: true
        },
        { type: 'light', color: '#ff7d32', duration: 1840 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 1,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(makeBloodrage(game, card));
  },
  aiHints: targetedSpellPersona(targeting)
};
