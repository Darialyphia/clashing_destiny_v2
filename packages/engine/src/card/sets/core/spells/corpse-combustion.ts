import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  singleEnemyMinionTargetRules,
  singleEnemyTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BURN: 1
};

export const corpseCombustion: SpellBlueprint<MinionCard> = {
  id: 'corpseCombustion',
  name: 'Corpse Combustion',
  description: dedent /*html*/ `
  Destroy a minion with <rt-keyword>Burn</rt-keyword>. Inflict <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword> to adjacent enemies.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/corpse-combustion'),
  sounds: {
    play: 'sfx_spell_voidpulse'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, minion =>
      minion.modifiers.has(BurnModifier)
    ),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      predicate: minion => minion.modifiers.has(BurnModifier),
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const adjacent = target.position?.adjacentCards?.filter(isMinion) ?? [];
    await target.destroy(card);

    for (const adj of adjacent) {
      await adj.modifiers.add(
        new BurnModifier(game, card, {
          stacks: CONFIG.BURN
        })
      );
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
