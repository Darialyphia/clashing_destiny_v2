import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { RegenerationModifier } from '../../../../modifier/modifiers/regeneration.modifier';
import { evaluateRecurringEffect, evaluateStatBuff } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  REGENERATION: 3
};

// an undamaged minion will likely be hit later: worth some of the healing already
const EXPECTED_HEAL_RATIO = 0.5;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const healed = Math.min(
      CONFIG.REGENERATION,
      Math.max(
        target.maxHp - target.remainingHp,
        CONFIG.REGENERATION * EXPECTED_HEAL_RATIO
      )
    );
    const perTurn = evaluateStatBuff(game, card.player, target, { hp: healed });
    // it only starts healing next turn: worth nothing on the last one
    return evaluateRecurringEffect(game, perTurn) - perTurn;
  }
};

export const earthSphere: SpellBlueprint<MinionCard> = {
  id: 'earth-sphere',
  name: 'Earth Sphere',
  description: dedent /*html*/ `
  Give an ally minion <rt-keyword>Regeneration ${CONFIG.REGENERATION}</rt-keyword>. Draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/earth-sphere'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f5_earthsphere', animation: 'default', reverse: true },
        { type: 'light', color: '#00ff7d', duration: 2480 },
        { type: 'distortion', shape: 'vortex', radius: 75, duration: 2000 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(
      new RegenerationModifier(game, card, {
        amount: CONFIG.REGENERATION,
        mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
      })
    );

    await card.player.cardManager.draw(1);
  },
  aiHints: targetedSpellPersona(targeting)
};
