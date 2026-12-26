import dedent from 'dedent';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { stats } from '../../../../ai/ai-score';
import { fromPerspectiveOf } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  INFLUENCE_GAINED: 1
};

export const huldra: MinionBlueprint = {
  id: 'huldra',
  name: 'Huldra',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When an enemy is <rt-keyword>Stunned</rt-keyword> here, gain ${CONFIG.INFLUENCE_GAINED} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/huldra'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_waterelemental_attack_swing',
    dealDamage: 'sfx_f6_waterelemental_attack_impact',
    takeDamage: 'sfx_f6_icedryad_hit',
    death: 'sfx_f6_waterelemental_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('huldra', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            // stunning again a minion that already is does not apply another one
            eventName: GAME_EVENTS.MODIFIER_AFTER_APPLIED,
            filter: event =>
              event.data instanceof StunnedModifier &&
              event.data.target.isEnemy(card) &&
              card.isOnSameBattlefieldAs(event.data.target),
            async handler() {
              const { battlefield } = card;
              if (!battlefield) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Huldra gains ${CONFIG.INFLUENCE_GAINED} influence.`
                })
              );
              await battlefield.gainScore(CONFIG.INFLUENCE_GAINED);
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'stun',
            interceptor: (value, { player, target }) =>
              target.isEnemy(card) && card.isOnSameBattlefieldAs(target)
                ? // a flat estimate: projecting the battlefield would read the owner's hidden hand
                  value +
                  fromPerspectiveOf(card.player, player, stats(CONFIG.INFLUENCE_GAINED))
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
