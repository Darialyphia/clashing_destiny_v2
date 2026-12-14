import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { statsBuff } from '../../../card-actions-utils';
import { KEYWORDS } from '../../../card-keywords';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

export const arakiHeadhunter: MinionBlueprint = {
  id: 'araki-headhunter',
  name: 'Araki Headhunter',
  description: dedent /*html*/ `
  When you play another minion with <rt-keyword>On Enter</rt-keyword>, I gain +0/+1/+0.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/araki-headhunter'),
  sounds: {
    play: 'sfx_neutral_fog_attack_swing',
    attack: 'sfx_neutral_arakiheadhunter_attack_swing',
    dealDamage: 'sfx_neutral_arakiheadhunter_impact',
    takeDamage: 'sfx_neutral_arakiheadhunter_hit',
    death: 'sfx_neutral_arakiheadhunter_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('araki-headhunter-trophies', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            filter: event => {
              const played = event.data.card;
              return (
                isMinion(played) &&
                !played.equals(card) &&
                played.isAlly(card) &&
                played.keywords.some(keyword => keyword.id === KEYWORDS.ON_ENTER.id)
              );
            },
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Araki Headhunter gains +1 Attack.'
                })
              );
              await statsBuff(game, card, card, {
                modifierType: 'araki-headhunter-trophy',
                atk: 1
              });
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
