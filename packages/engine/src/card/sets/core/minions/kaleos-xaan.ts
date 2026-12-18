import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  CARD_LOCATIONS,
  RARITIES,
  CARD_SPEED
} from '../../../card.enums';
import { StealthModifier } from '../../../../modifier/modifiers/stealth.modifier';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';
import type { MinionTargeting } from '../../../../ai/minion-traits';
import {
  evaluateDestroy,
  evaluateMinionMovementReward,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';
import type { Game } from '../../../../game/game';
import type { BoardSpace } from '../../../../board/board-space.entity';

const CONFIG = {
  BACKSTAB: 2
};

const isSwapTarget = (card: MinionCard) => (minion: MinionCard) =>
  card.canSwapPositionWith(minion) && card.location !== minion.location;

/**
 * what is at risk when a minion stands somewhere: itself, if an enemy there could destroy it this turn
 */
const evaluateExposure = (game: Game, minion: MinionCard, { position }: BoardSpace) => {
  if (position.zone === CARD_LOCATIONS.BASE) return 0;
  if (!isThreatenedOnBattlefield(minion, position.zone)) return 0;
  return -evaluateDestroy(game, minion.player, minion);
};

const swap: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isSwapTarget(card)),
  evaluate(game, card, target) {
    const from = card.position;
    const to = target.position;
    if (!from || !to || from.position.zone === to.position.zone) return 0;

    const evaluateSafety = (minion: MinionCard, before: BoardSpace, after: BoardSpace) =>
      evaluateExposure(game, minion, before) - evaluateExposure(game, minion, after);

    // I just attacked: all I can gain is to get out of danger. A ready ally can still act where I was
    return (
      evaluateSafety(card, from, to) +
      (target.isExhausted
        ? evaluateSafety(target, to, from)
        : evaluateMinionMovementReward(game, target, from))
    );
  }
};

export const kaleosXaan: MinionBlueprint = {
  id: 'kaleos-xaan',
  name: 'Kaleos Xaan',
  description: dedent /*html*/ `
  <rt-keyword>Stealth</rt-keyword>, <rt-keyword>Backstab ${CONFIG.BACKSTAB}</rt-keyword>.
  After I attack, you may swap my position with another allied minion at a different location.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/kaleos-xaan'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_f2general_attack_swing',
    dealDamage: 'sfx_f2general_attack_impact_3',
    takeDamage: 'sfx_f2general_hit_2',
    death: 'sfx_f2general_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new StealthModifier(game, card));
    await card.modifiers.add(
      new BackstabModifier(game, card, { amount: CONFIG.BACKSTAB })
    );

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('kaleos-xaan-swap', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
            filter: event =>
              event.data.attacker.equals(card) &&
              card.isAlive &&
              singleAllyMinionTargetRules.canPlay(game, card, isSwapTarget(card)),
            async handler() {
              const result = await singleAllyMinionTargetRules.getTargets({
                game,
                card,
                label: 'You may select an ally minion to swap position with',
                predicate: isSwapTarget(card),
                canCancel: true,
                aiHints: {
                  shouldPick: pickTarget(swap)
                },
                timeoutFallback: []
              });
              if (result.cancelled) return;

              const target = result.result.cards[0];
              if (!target) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Kaleos Xaan swaps position with ${target.blueprint.name}.`
                })
              );
              await card.player.boardSide.swapMinionPositions(card, target);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
