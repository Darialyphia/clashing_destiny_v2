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
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { askMandatoryYesNoQuestion } from '../../../card-actions-utils';
import { FACTION_IDS } from '../../../factions/factions';

export const swornDefender: MinionBlueprint = {
  id: 'sworn-defender',
  name: 'Sworn Defender',
  description: dedent /*html*/ `
  <rt-keyword>Protector</rt-keyword><br/>
  <rt-timing>Once per turn</rt-timing> When an ally minion moves to a battlefield, you may move me here and ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sworn-defender'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_sunseer_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_neutral_sunseer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('sword-defender-move', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter(event) {
              if (event.data.card.equals(card)) return false;
              if (event.data.card.isEnemy(card)) return false;
              if (event.data.to.position.zone === CARD_LOCATIONS.BASE) return false;
              if (event.data.to.zone === card.position?.zone) return false;

              return !!event.data.to.battlefield?.spaces.some(space => space.isEmpty);
            },
            frequencyPerGameTurn: 1,
            async handler(event) {
              const spaceToMove = event.data.to.battlefield?.spaces.find(
                space => space.isEmpty
              );
              if (!spaceToMove) return;

              const shouldMove = await askMandatoryYesNoQuestion({
                game,
                card,
                questionId: 'sworn-defender-move',
                label: 'Move Sworn Defender to this battlefield?',
                aiChoice: 'yes',
                timeoutFallback: 'yes'
              });

              if (shouldMove) {
                await card.moveToSpace(spaceToMove);
                await card.wakeUp();
              }
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
