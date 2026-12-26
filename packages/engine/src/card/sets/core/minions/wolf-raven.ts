import dedent from 'dedent';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onMoveTrait } from '../../../../ai/minion-traits';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { aloneBonusEvaluation, getAloneChange, isAloneAt } from '../../../alone-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 1 }
};

export const wolfRaven: MinionBlueprint = {
  id: 'wolf-raven',
  name: 'Wolf Raven',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> While I have no allies here, I have ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/wolf-raven'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_neutral_dragonlark_attack_swing',
    dealDamage: 'sfx_neutral_dragonlark_attack_impact',
    takeDamage: 'sfx_neutral_dragonlark_hit',
    death: 'sfx_neutral_dragonlark_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('wolf-raven', game, card, {
        mixins: [
          // an aura on itself: it comes back when it is played again after leaving the board
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              candidate.equals(card) && isAloneAt(card, card.location),
            getModifiers: () => [
              new SimpleStatsBuffModifier('wolf-raven-buff', game, card, {
                ...CONFIG.BUFF,
                name: 'Wolf Raven'
              })
            ]
          }),
          aloneBonusEvaluation(game, card, player =>
            evaluateStatBuff(game, player, card, CONFIG.BUFF)
          )
        ]
      })
    );

    // from anywhere: the influence it would score with there, instead of the one it has where it is
    await card.modifiers.add(
      new Modifier<MinionCard>('wolf-raven-ai', game, card, {
        mixins: [
          new AIEvaluationInterceptorMixin(game, {
            key: 'commandment',
            interceptor: (value, { minion, zone }) => {
              if (!minion.equals(card)) return value;
              return value + getAloneChange(card, zone) * CONFIG.BUFF.cmd;
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the influence is already counted
    onMoveTrait(
      (game, card, space) =>
        getAloneChange(card, space.position.zone) *
        evaluateStatBuff(game, card.player, card, { ...CONFIG.BUFF, cmd: 0 })
    )
  )
};
