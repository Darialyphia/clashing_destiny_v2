import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { isWall, WallModifier } from '../../../../modifier/modifiers/wall.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';

const EFFECT = /*html*/ `<rt-location locations="battlefield"></rt-location> When an enemy moves in front of me, I attack it.`;

export const frigidSpines: MinionBlueprint = {
  id: 'frigid-spines',
  name: 'Frigid Spines',
  description: dedent /*html*/ `
  <rt-keyword>Wall</rt-keyword>.
  ${EFFECT}
  `,
  // it can stop being a Wall
  dynamicDescription(_game, card) {
    return isWall(card as MinionCard) ? (this.description as string) : EFFECT;
  },
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frigid-spines'),
  sounds: {
    play: 'sfx_f6_ancientgrove_attack_impact',
    attack: 'sfx_f6_draugarlord_attack_swing_',
    dealDamage: 'sfx_f6_draugarlord_attack_impact_',
    takeDamage: 'sfx_f6_draugarlord_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 0,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new WallModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('frigid-spines', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter({ data: { card: enemy } }) {
              return (
                isMinion(enemy) &&
                enemy.isEnemy(card) &&
                // another effect of the move may already have destroyed it or sent it away
                enemy.isAlive &&
                !!card.position?.inFront?.card?.equals(enemy) &&
                card.canAttack(enemy)
              );
            },
            async handler({ data: { card: enemy } }) {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Frigid Spines attacks the enemy moving in front of it.'
                })
              );
              await game.combatSystem.attackFromEffect(card, enemy as MinionCard);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // the AI does not take the attack into account when it moves in front of it
  aiHints: defaultAIMinion
};
