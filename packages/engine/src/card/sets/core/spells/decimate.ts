import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  MAX_INFLUENCE: 3
};

export const decimate: SpellBlueprint = {
  id: 'decimate',
  name: 'Decimate',
  description: dedent /*html*/ `
  Destroy all minions at a battlefield where its owner has ${CONFIG.MAX_INFLUENCE} influence or less.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/decimate'),
  sounds: {
    play: 'sfx_spell_heavenstrike'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    const targets = game.cardSystem.cards
      .filter(isMinion)
      .filter(minion => minion.isOnBattlefield);

    for (const target of targets) {
      if (target.battlefield!.commandmentScore > CONFIG.MAX_INFLUENCE) continue;
      await target.destroy(card);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
