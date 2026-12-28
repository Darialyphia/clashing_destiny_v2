import dedent from 'dedent';
import { evaluateDamage } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { type MinionTargeting } from '../../../../ai/minion-traits';
import { pickTarget } from '../../../../ai/targeting';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import {
  CARD_LOCATIONS,
  CARD_KINDS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  DAMAGE: 2
};

const isAtBattlefield = (minion: MinionCard) => minion.isOnBattlefield;

const strike: MinionTargeting = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isAtBattlefield),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE))
};

export const whiteWidow: MinionBlueprint = {
  id: 'white-widow',
  name: 'White Widow',
  description: dedent /*html*/ `
  When your opponent <rt-keyword>Reserves</rt-keyword> a card, deal ${CONFIG.DAMAGE} damage to a minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/white-widow'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_whitewidow_attack_swing',
    dealDamage: 'sfx_neutral_whitewidow_attack_impact',
    takeDamage: 'sfx_neutral_wingsofparadise_hit',
    death: 'sfx_neutral_whitewidow_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('white-widow-strike', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION,
            filter: event =>
              event.data.to === CARD_LOCATIONS.RESERVE &&
              event.data.card.player.equals(card.player.opponent),
            async handler() {
              if (!singleMinionTargetRules.canPlay(game, card, isAtBattlefield)) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'White Widow triggered its effect.'
                })
              );
              const targetResult = await singleMinionTargetRules.getTargets({
                game,
                card,
                label: `Select a minion at a battlefield to deal ${CONFIG.DAMAGE} damage to`,
                predicate: isAtBattlefield,
                canCancel: false,
                timeoutFallback: [],
                aiHints: { shouldPick: pickTarget(strike) }
              });
              if (targetResult.cancelled) return;
              const [target] = targetResult.result.cards;
              await target?.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // how likely the opponent is to reserve cards is not evaluated
  aiHints: defaultAIMinion
};
