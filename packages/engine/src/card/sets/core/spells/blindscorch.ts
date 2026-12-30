import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleEnemyMinionTargetRules,
  singleEnemyTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { Modifier } from '../../../../modifier/modifier.entity';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import {
  RemoveOnDestroyedMixin,
  RemoveOnLeaveBoardModifierMixin
} from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { evaluateBurn, evaluateStatBuff } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BURN: 1
};

const scorch: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const burn = evaluateBurn(card.player, target, CONFIG.BURN);
    // an exhausted minion could not attack anyway
    if (target.isExhausted) return burn;
    return (
      burn +
      evaluateStatBuff(
        game,
        card.player,
        target,
        { atk: -target.atk },
        { thisTurnOnly: true }
      )
    );
  }
};

export const blindscorch: SpellBlueprint<MinionCard> = {
  id: 'blindscorch',
  name: 'Blindscorch',
  description: dedent /*html*/ `
  Give an enemy minion <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword> and "I cannot attack this turn".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/blindscorch'),
  sounds: {
    play: 'sfx_spell_blindscorch'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f3_blindscorch', animation: 'default', offset: { x: 0, y: 15 } },
        { sprite: 'fx_cleanse', animation: 'ripples', flipX: true, behind: true }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: pickTarget(scorch)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(new BurnModifier(game, card, { stacks: CONFIG.BURN }));
    await target.modifiers.add(
      new Modifier<MinionCard>('blindscorch-blinded', game, card, {
        name: 'Blinded',
        description: 'Cannot attack this turn.',
        isUnique: true,
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'canAttack',
            interceptor: () => false
          }),
          new UntilEndOfTurnModifierMixin(game),
          new RemoveOnLeaveBoardModifierMixin(game)
        ]
      })
    );
  },
  aiHints: targetedSpellPersona(scorch)
};
