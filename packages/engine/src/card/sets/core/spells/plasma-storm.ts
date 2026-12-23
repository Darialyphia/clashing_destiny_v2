import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateDestroy } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';

const CONFIG = {
  MAX_ATTACK: 3
};

const getVictims = (card: AnyCard) =>
  [...card.player.minions, ...card.player.opponent.minions].filter(
    minion => minion.atk <= CONFIG.MAX_ATTACK
  );

export const plasmaStorm: SpellBlueprint = {
  id: 'plasma-storm',
  name: 'Plasma Storm',
  description: dedent /*html*/ `
  Destroy all minions with ${CONFIG.MAX_ATTACK} Attack or less.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/plasma-storm'),
  sounds: {
    play: 'sfx_spell_immolation_a'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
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
  async onPlay(_game, card) {
    for (const minion of getVictims(card)) {
      // the destruction of another one may have removed it already
      if (!minion.isOnBoard) continue;
      await minion.destroy(card);
    }
  },
  // destroys allies too: those count against it
  aiHints: spellPersona((game, card) =>
    getVictims(card).reduce(
      (total, minion) => total + evaluateDestroy(game, card.player, minion),
      0
    )
  )
};
