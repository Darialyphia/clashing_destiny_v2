import dedent from 'dedent';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import { isAloneAt } from '../../../alone-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const snowChaser: MinionBlueprint = {
  id: 'snow-chaser',
  name: 'Snow Chaser',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> <rt-trigger>On Destroyed</rt-trigger> If I have no allies here, <rt-keyword>Reserve</rt-keyword> me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/snow-chaser'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_neutral_artifacthunter_attack_swing',
    dealDamage: 'sfx_neutral_artifacthunter_attack_impact',
    takeDamage: 'sfx_neutral_artifacthunter_hit',
    death: 'sfx_neutral_artifacthunter_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    // the minion has already left the board when On Destroyed triggers
    let wasAlone = false;

    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          onDestroyedEvaluation(game, card, player =>
            isAloneAt(card, card.location) ? evaluateCardsGained(card.player, player) : 0
          ),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => event.data.card.equals(card),
            handler: () => {
              wasAlone = isAloneAt(card, card.location);
            }
          })
        ],
        async handler() {
          if (!wasAlone) return;
          wasAlone = false;

          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card,
              message: 'Snow Chaser goes to the Reserve.'
            })
          );
          await card.addToReserve();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
