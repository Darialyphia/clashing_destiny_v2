import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { GAME_EVENTS } from '../../../../game/game.events';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { MinionCard } from '../../../entities/minion.entity';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  INFLUENCE_LEAD: 3,
  EMPOWERED_BUFF: { cmd: 2, atk: 2, hp: 3 }
};

export const solarius: MinionBlueprint = {
  id: 'solarius',
  name: 'Solarius',
  description: dedent /*html*/ `
  When you win at a battlefield with at least ${CONFIG.INFLUENCE_LEAD} more points than your opponent, <rt-keyword>Empower</rt-keyword> me.
  While I am <rt-keyword>Empowered</rt-keyword>, I have ${formatStatsBuff(CONFIG.EMPOWERED_BUFF)}.`,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/solarius'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_rook_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_spell_sunbloom'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('solarius-empower', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.BATTLEFIELD_SCORED,
            filter(event) {
              if (card.modifiers.has(EmpoweredModifier)) return false;
              return (
                event.data.winner.player.equals(card.player) &&
                event.data.winner.score - event.data.loser.score >= CONFIG.INFLUENCE_LEAD
              );
            },
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Solarius becomes empowered'
                })
              );
              await card.modifiers.add(new EmpoweredModifier(game, card));
            }
          })
        ]
      })
    );

    await card.modifiers.add(
      new SimpleStatsBuffModifier('solarius-stats-buff', game, card, {
        ...CONFIG.EMPOWERED_BUFF,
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
