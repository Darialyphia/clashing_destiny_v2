import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { IntimidateModifier } from '../../../../modifier/modifiers/intimidate.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  SPELLS_TO_EMPOWER: 2,
  EMPOWERED_BUFF: { cmd: 2, atk: 2, hp: 1 }
};

export const chakriAvatar: MinionBlueprint = {
  id: 'chakri-avatar',
  name: 'Chakri Avatar',
  description: dedent /*html*/ `
  When I see you play ${CONFIG.SPELLS_TO_EMPOWER} spells in a turn, <rt-keyword>Empower</rt-keyword> me.
  While <rt-keyword>Empowered</rt-keyword>, I have ${formatStatsBuff(CONFIG.EMPOWERED_BUFF)}, and <rt-keyword>Intimidate</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/chakri_avatar'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_chakriavatar_attack_swing',
    dealDamage: 'sfx_f2_chakriavatar_attack_impact',
    takeDamage: 'sfx_f2_chakriavatar_hit',
    death: 'sfx_f2_chakriavatar_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('chakri_avatar', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            frequencyPerGameTurn: 1,
            filter(event) {
              return (
                isSpell(event.data.card) &&
                event.data.card.isAlly(card) &&
                card.player.cardTracker.getCardsPlayedThisTurnOfKind(CARD_KINDS.SPELL)
                  .length === CONFIG.SPELLS_TO_EMPOWER
              );
            },
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Chakri Avatar effect triggered.'
                })
              );

              await card.modifiers.add(new EmpoweredModifier(game, card));
            }
          })
        ]
      })
    );

    await card.modifiers.add(
      new SimpleStatsBuffModifier('chakri-avatar-empowered-buff', game, card, {
        ...CONFIG.EMPOWERED_BUFF,
        mixins: [
          new TogglableModifierMixin(game, () => card.modifiers.has(EmpoweredModifier))
        ]
      })
    );

    await card.modifiers.add(
      new IntimidateModifier(game, card, {
        mixins: [
          new TogglableModifierMixin(game, () => card.modifiers.has(EmpoweredModifier))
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
