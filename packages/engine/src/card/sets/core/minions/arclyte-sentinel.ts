import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';

const CONFIG = {
  BUFF: { cmd: 1, atk: 0, hp: 0 }
};

export const arclyteSentinel: MinionBlueprint = {
  id: 'arclyte-sentinel',
  name: 'Arclyte Sentinel',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When an enemy scores here, I gain ${formatStatsBuff(CONFIG.BUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/arclyte-sentinel'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f2_stormkage_attack_swing',
    dealDamage: 'sfx_f2_mage4winds_impact',
    takeDamage: 'sfx_f2_stormkage_hit',
    death: 'sfx_f2_stormkage_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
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
      new WhileOnBattlefieldModifier<MinionCard>('arclyte-sentinel', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_SCORE,
            filter(event) {
              return (
                card.location === event.data.card.location &&
                event.data.card.isEnemy(card)
              );
            },
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Arclyte Sentinel triggered'
                })
              );
              await card.modifiers.add(
                new SimpleStatsBuffModifier('arclyte-sentinel-buff', game, card, {
                  ...CONFIG.BUFF,
                  mixins: [new UntilEndOfTurnModifierMixin(game)]
                })
              );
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
