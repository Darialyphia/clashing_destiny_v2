import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  EMPOWERED_BUFF: { cmd: 1, atk: 1, hp: 2 },
  CARDS_RESERVED: 1
};

export const zephyr: MinionBlueprint = {
  id: 'zephyr',
  name: 'Zephyr',
  description: dedent /*html*/ `
  When a minion with <rt-keyword>Burn</rt-keyword> scores, <rt-keyword>Empower</rt-keyword> me.
  While <rt-keyword>Empowered</rt-keyword>, I have ${formatStatsBuff(CONFIG.EMPOWERED_BUFF)} and <rt-timing>End of turn</rt-timing>: <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/zephyr'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_f3_orbweaver_attack_swing',
    dealDamage: 'sfx_f3_orbweaver_impact',
    takeDamage: 'sfx_f3_orbweaver_hit',
    death: 'sfx_f3_orbweaver_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isEmpowered = () => card.modifiers.has(EmpoweredModifier);

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('zephyr-empower', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_SCORE,
            filter: event =>
              !isEmpowered() && event.data.card.modifiers.has(BurnModifier),
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Zephyr is empowered.'
                })
              );
              await card.modifiers.add(new EmpoweredModifier(game, card));
            }
          })
        ]
      })
    );

    await card.modifiers.add(
      new SimpleStatsBuffModifier('zephyr-empowered-buff', game, card, {
        ...CONFIG.EMPOWERED_BUFF,
        mixins: [new TogglableModifierMixin(game, isEmpowered)]
      })
    );

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('zephyr-empowered-reserve', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            filter: isEmpowered,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Zephyr reserves a card.'
                })
              );
              await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
