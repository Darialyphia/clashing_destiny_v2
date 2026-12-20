import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { PLAY_TIMING } from '../../../../ai/play-plan';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBaseModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 0 }
};

export const portalGuardian: MinionBlueprint = {
  id: 'portal-guardian',
  name: 'Portal Guardian',
  description: dedent /*html*/ `
  <rt-location locations="base"></rt-location> When you summon a minion, I gain ${formatStatsBuff(CONFIG.BUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/portal-guardian'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f1_oserix_attack_swing',
    dealDamage: 'sfx_f1_oserix_attack_impact',
    takeDamage: 'sfx_f1_oserix_hit',
    death: 'sfx_f1_oserix_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 6,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBaseModifier<MinionCard>('portal-guardian-in-base-buff', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.MINION_SUMMONED,
            filter(event) {
              return event.data.card.isAlly(card);
            },
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Portal Guardian triggered its effect.'
                })
              );
              await card.modifiers.add(
                new SimpleStatsBuffModifier('portal-guardian-buff', game, card, {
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
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // it grows with every minion summoned after it this turn
    getPlayTiming: (_game, _card, base) => Math.max(base, PLAY_TIMING.EARLY)
  })
};
