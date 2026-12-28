import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 3 }
};

const isDamaged = (minion: MinionCard) => minion.remainingHp < minion.maxHp;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isDamaged),
  evaluate: (game, card, target) =>
    evaluateStatBuff(game, card.player, target, CONFIG.BUFF)
};

export const amplification: SpellBlueprint<MinionCard> = {
  id: 'amplification',
  name: 'Amplification',
  description: dedent /*html*/ `
  Give a damaged ally minion ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/amplification'),
  sounds: {
    play: 'sfx_spell_amplification'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f5_amplification', animation: 'default', offset: { x: 0, y: 90 } },
        { sprite: 'fx_heal', animation: 'default', flipX: true }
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
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card, isDamaged),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select a damaged ally minion',
      predicate: isDamaged,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isDamaged
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(
      new SimpleStatsBuffModifier('amplification', game, card, {
        ...CONFIG.BUFF,
        name: 'Amplification',
        mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
