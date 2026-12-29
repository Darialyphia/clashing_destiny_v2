import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { GAME_PHASES } from '../../../../game/game.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { DoubleAttackModifier } from '../../../../modifier/modifiers/double-attack.modifier';
import { FleetingModifier } from '../../../../modifier/modifiers/fleeting.modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const astralCrusader: MinionBlueprint = {
  id: 'astral-crusader',
  name: 'Astral Crusader',
  description: dedent /*html*/ `
  <rt-keyword>Double Attack</rt-keyword>.
  When you <rt-keyword>predict</rt-keyword>, add a <rt-keyword>Fleeting</rt-keyword> copy of the cards you didn't pick to your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/astral-crusader'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_sai_attack_swing',
    dealDamage: 'sfx_neutral_sai_attack_impact',
    takeDamage: 'sfx_neutral_gro_hit',
    death: 'sfx_neutral_yun_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 6,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new DoubleAttackModifier(game, card));
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('astral-crusader-copies', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.PLAYER_AFTER_PREDICT,
            filter: event =>
              event.data.player.equals(card.player) &&
              // a Fleeting card added during the end of the turn is already gone,
              // but would miss the event that removes it
              game.gamePhaseSystem.getContext().state !== GAME_PHASES.END,
            async handler(event) {
              const { seenCards, pickedCards } = event.data;
              const { cardManager } = card.player;
              const cardsToCopy = seenCards.filter(
                seen => !pickedCards.some(picked => picked.equals(seen))
              );
              if (!cardsToCopy.length || cardManager.isHandFull) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Astral Crusader copies the cards not picked.'
                })
              );
              for (const cardToCopy of cardsToCopy) {
                if (cardManager.isHandFull) return;
                const copy = await cardToCopy.copy();
                await copy.modifiers.add(new FleetingModifier(game, card));
                await copy.addToHand();
              }
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // the copies gained by predicting while it is on the board are not evaluated
  aiHints: defaultAIMinion
};
