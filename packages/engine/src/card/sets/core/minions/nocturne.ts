import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { wraithling } from './wraithling';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 },
  DAMAGE: 1
};

export const nocturne: MinionBlueprint = {
  id: 'nocturne',
  name: 'Nocturne',
  description: dedent /*html*/ `
  Your <rt-card>Wraithling</rt-card> have ${formatStatsBuff(CONFIG.BUFF)}.
  When one dies at a battlefield, deal ${CONFIG.DAMAGE} damage to the enemy that was in front of it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/nocturne'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_neutral_darkharbinger_attack_swing',
    dealDamage: 'sfx_neutral_darkharbinger_impact',
    takeDamage: 'sfx_neutral_darkharbinger_hit',
    death: 'sfx_neutral_darkharbinger_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isMyWraithling = (other: AnyCard): other is MinionCard =>
      isMinion(other) && other.isAlly(card) && other.blueprintId === wraithling.id;

    // a Wraithling has already left the battlefield once it is destroyed
    const enemiesInFront = new Map<string, MinionCard>();

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('nocturne', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible: candidate => isMyWraithling(candidate) && candidate.isOnBoard,
            getModifiers: () => [
              new SimpleStatsBuffModifier('nocturne-buff', game, card, CONFIG.BUFF)
            ]
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => isMyWraithling(event.data.card),
            handler(event) {
              const inFront = event.data.card.position?.inFront?.card;
              if (inFront && isMinion(inFront)) {
                enemiesInFront.set(event.data.card.id, inFront);
              }
            }
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
            filter: event => enemiesInFront.has(event.data.card.id),
            async handler(event) {
              const enemy = enemiesInFront.get(event.data.card.id);
              enemiesInFront.delete(event.data.card.id);
              if (!enemy?.isAlive) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Nocturne deals ${CONFIG.DAMAGE} damage.`
                })
              );
              await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
