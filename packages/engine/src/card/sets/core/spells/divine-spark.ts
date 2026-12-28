import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { evaluateStatBuff, isEphemeral } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const getBuff = (card: AnyCard) => {
  const { size } = card.player.cardManager.reserve;
  return { cmd: size, atk: size, hp: size };
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateStatBuff(game, card.player, target, getBuff(card), {
      thisTurnOnly: isEphemeral(target)
    })
};

export const divineSpark: SpellBlueprint<MinionCard> = {
  id: 'divine-spark',
  name: 'Divine Spark',
  description: dedent /*html*/ `
  Give an ally +X/+X/+X, where X is the number of cards in your <rt-keyword>Reserve</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/divine-spark'),
  sounds: {
    play: 'sfx_spell_scionsfirstwish'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f5_earthsphere_orange', animation: 'default', reverse: true },
        {
          type: 'distortion',
          shape: 'vortex',
          radius: 75,
          duration: 1500,
          color: '#ff9600'
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    card.player.cardManager.reserve.size > 0 &&
    singleAllyMinionTargetRules.canPlay(game, card),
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
    // it can leave the board in response to the spell
    if (!target?.isOnBoard) return;

    await target.modifiers.add(
      new SimpleStatsBuffModifier<MinionCard>('divine-spark', game, card, {
        ...getBuff(card),
        name: 'Divine Spark',
        // each one keeps the X it was played with
        isUnique: false
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
