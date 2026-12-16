import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { askMandatoryYesNoQuestion } from '../../../card-actions-utils';
import { StealthModifier } from '../../../../modifier/modifiers/stealth.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  MANA_COST: 1
};

export const crimsonStalker: MinionBlueprint = {
  id: 'crimson-stalker',
  name: 'Crimson Stalker',
  description: dedent /*html*/ `
  <rt-keyword>Stealth</rt-keyword>.
  <rt-timing>Once per turn</rt-timing> When an enemy minion moves to a battlefield, you may pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to move me in front of it and ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/crimson-stalker'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_dragonlark_attack_swing',
    dealDamage: 'sfx_neutral_dragonlark_attack_impact',
    takeDamage: 'sfx_neutral_dragonlark_hit',
    death: 'sfx_neutral_dragonlark_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new StealthModifier(game, card));
    // only count towards "once per turn" when the player accepts to move
    let lastMovedAtTurn: number | null = null;
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('crimson-stalker', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter(event) {
              return (
                lastMovedAtTurn !== game.turnSystem.elapsedTurns &&
                isMinion(event.data.card) &&
                event.data.card.isEnemy(card) &&
                !!event.data.card.position?.inFront?.isEmpty &&
                card.player.canSpendMana(CONFIG.MANA_COST)
              );
            },
            async handler(event) {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Crimson Stalker effect triggered.'
                })
              );

              const shouldMove = await askMandatoryYesNoQuestion({
                game,
                card,
                questionId: 'crimson-stalker-move',
                aiChoice: 'yes',
                label: `Pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to move Crimson Stalker ?`
              });

              if (!shouldMove) return;
              lastMovedAtTurn = game.turnSystem.elapsedTurns;
              await card.player.spendMana(CONFIG.MANA_COST);
              await card.moveToSpace(event.data.card.position!.inFront!);
              await card.wakeUp();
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
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
