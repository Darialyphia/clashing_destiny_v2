import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

export const dreamgazer: MinionBlueprint = {
  id: 'dreamgazer',
  name: 'Dreamgazer',
  description: dedent /*html*/ `
  When your opponent scores at a battlefield where you have no minion, summon me there from your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dreamgazer'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_neutral_monsterdreamoracle_attack_swing',
    dealDamage: 'sfx_neutral_monsterdreamoracle_attack_impact',
    takeDamage: 'sfx_neutral_monsterdreamoracle_hit',
    death: 'sfx_neutral_monsterdreamoracle_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('dreamgazer-ambush', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_SCORE,
            filter: event =>
              card.location === CARD_LOCATIONS.HAND && event.data.card.isEnemy(card),
            async handler(event) {
              const { spaces } = event.data.battlefield.opponentBattlefield;
              if (spaces.some(space => !space.isEmpty)) return;

              await card.playImmediatelyAt(spaces[0], { shouldExhaust: false });
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Dreamgazer answers the call.'
                })
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
