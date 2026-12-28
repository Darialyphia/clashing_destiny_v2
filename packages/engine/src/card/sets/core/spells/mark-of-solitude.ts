import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { aloneBonusEvaluation, getAloneChange, isAloneAt } from '../../../alone-utils';
import type { Game } from '../../../../game/game';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { Modifier } from '../../../../modifier/modifier.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { isWall } from '../../../../modifier/modifiers/wall.modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import {
  BATTLEFIELD_ZONES,
  evaluateStatBuff,
  isEphemeral
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 2, atk: 2, hp: 2 }
};

const makeMark = (game: Game, card: AnyCard, target: MinionCard) =>
  new Modifier<MinionCard>('mark-of-solitude', game, card, {
    name: 'Mark of Solitude',
    description: `While I have no allies at my battlefield, I have ${formatStatsBuff(CONFIG.BUFF)}.`,
    // several marks add up
    isUnique: false,
    mixins: [
      new RemoveOnLeaveBoardModifierMixin(game),
      new CardAuraModifierMixin<MinionCard>(game, card, {
        isElligible: candidate =>
          candidate.equals(target) && isAloneAt(target, target.location),
        getModifiers: () => [
          new SimpleStatsBuffModifier('mark-of-solitude-buff', game, card, {
            ...CONFIG.BUFF,
            name: 'Mark of Solitude',
            isUnique: false
          })
        ]
      }),
      aloneBonusEvaluation(game, target, player =>
        evaluateStatBuff(game, player, target, CONFIG.BUFF)
      ),
      // the influence it would score with there, instead of the one it has where it is
      new AIEvaluationInterceptorMixin<'commandment', MinionCard>(game, {
        key: 'commandment',
        interceptor: (value, { minion, zone }) =>
          minion.equals(target)
            ? value + getAloneChange(target, zone) * CONFIG.BUFF.cmd
            : value
      }),
      new AIEvaluationInterceptorMixin<'move', MinionCard>(game, {
        key: 'move',
        interceptor: (value, { player, minion, space }) =>
          minion.equals(target)
            ? value +
              getAloneChange(target, space.position.zone) *
                // the influence is already counted
                evaluateStatBuff(game, player, target, { ...CONFIG.BUFF, cmd: 0 })
            : value
      })
    ]
  });

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    // from the base, it can still go where it would be alone
    const canBeAlone = target.isOnBattlefield
      ? isAloneAt(target, target.location)
      : BATTLEFIELD_ZONES.some(zone => isAloneAt(target, zone));
    if (!canBeAlone) return 0;

    return evaluateStatBuff(game, card.player, target, CONFIG.BUFF, {
      thisTurnOnly: isEphemeral(target) || isWall(target)
    });
  }
};

export const markOfSolitude: SpellBlueprint<MinionCard> = {
  id: 'mark-of-solitude',
  name: 'Mark of Solitude',
  description: dedent /*html*/ `
  Give a minion \n"<rt-location locations="battlefield"></rt-location> While I have no allies here, I have ${formatStatsBuff(CONFIG.BUFF)}."
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/mark-of-solitude'),
  sounds: {
    play: 'sfx_f6_voiceofthewind_attack_impact'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f6_markofsolitude', animation: 'default', offset: { x: 0, y: 45 } },
        { sprite: 'fx_swirl', animation: 'swirlloop', offset: { x: 0, y: -11.25 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    // it can leave the board in response to the spell
    if (!target?.isOnBoard) return;

    await target.modifiers.add(makeMark(game, card, target));
  },
  aiHints: targetedSpellPersona(targeting)
};
