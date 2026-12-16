import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { Modifier } from '../../../../modifier/modifier.entity';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { AbilityDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateMoveIntoDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 2,
  INFLUENCE_GAINED: 1
};

export const starfireScarab: MinionBlueprint = {
  id: 'starfire-scarab',
  name: 'Starfire Scarab',
  description: dedent /*html*/ `
  I cannot score or attack.
  <rt-location locations="battlefield"></rt-location> When an enemy moves here, deal ${CONFIG.DAMAGE} damage to it. If it dies, gain ${CONFIG.INFLUENCE_GAINED} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/starfire-scarab'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_spell_blaststarfire',
    dealDamage: 'sfx_neutral_hailstonehowler_impact',
    takeDamage: 'sfx_neutral_hailstonehowler_hit',
    death: 'sfx_neutral_hailstonehowler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 6,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 6,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('starfire-scarab-restrictions', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'canScore',
            interceptor: () => false
          }),
          new MinionInterceptorModifierMixin(game, {
            key: 'canAttack',
            interceptor: () => false
          })
        ]
      })
    );

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('starfire-scarab-trap', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter(event) {
              const moved = event.data.card;
              return (
                isMinion(moved) &&
                moved.isEnemy(card) &&
                // battlefield zones share the same name on both sides of the board
                event.data.to.position.zone === card.location &&
                // repositioning within this battlefield is not "moving here"
                event.data.from.position.zone !== card.location
              );
            },
            async handler(event) {
              const enemy = event.data.card as MinionCard;
              const battlefield = card.battlefield;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Starfire Scarab effect triggered'
                })
              );
              await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));

              if (battlefield && !enemy.isOnBoard) {
                await battlefield.gainScore(CONFIG.INFLUENCE_GAINED);
              }
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'move',
            interceptor(value, { player, minion, space }) {
              const isMovingHere =
                space.position.zone === card.location &&
                minion.location !== card.location;
              if (!minion.isEnemy(card) || !isMovingHere) return value;
              return evaluateMoveIntoDamage(
                game,
                player,
                minion,
                new AbilityDamage(CONFIG.DAMAGE),
                value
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
