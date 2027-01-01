import dedent from 'dedent';
import { evaluateDamage, evaluatePredict } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { predict } from '../../../card-actions-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  DAMAGE: 2
};

const strike: MinionTargeting = {
  getCandidates: (game, card) => singleMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE))
};

export const theScientist: MinionBlueprint = {
  id: 'the-scientist',
  name: 'The Scientist',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location>When you <rt-keyword>Predict</rt-keyword>, deal ${CONFIG.DAMAGE} damage to a minion.
  <rt-trigger>On Enter</rt-trigger> <rt-keyword>Predict</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/thescientist'),
  sounds: {
    play: 'sfx_spell_fractalreplication',
    attack: 'sfx_neutral_prophetofthewhite_attack_swing',
    dealDamage: 'sfx_neutral_alcuinloremaster_attack_impact',
    takeDamage: 'sfx_neutral_alcuinloremaster_hit',
    death: 'sfx_neutral_alcuinloremaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('the-scientist-strike', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.PLAYER_AFTER_PREDICT,
            filter: event => event.data.player.equals(card.player),
            async handler() {
              if (!singleMinionTargetRules.canPlay(game, card)) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'The Scientist triggered its effect.'
                })
              );
              const targetResult = await singleMinionTargetRules.getTargets({
                game,
                card,
                label: `Select a minion to deal ${CONFIG.DAMAGE} damage to`,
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

    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await predict(game, card);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // entering sets its own effect off; what later predictions bring is not evaluated
    onEnterTrait((game, card) => {
      const value = evaluatePredict(card.player, card.player);
      if (!value) return 0;
      // on an empty board it has no one to hit but itself, which it survives
      return strike.getCandidates(game, card).length
        ? value + evaluateBestTarget(game, card, strike)
        : value;
    })
  )
};
