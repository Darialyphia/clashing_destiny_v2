import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { wraithling } from '../minions/wraithling';

const CONFIG = {
  WRAITHLINGS: 3
};

const getSummonSpaces = (card: AnyCard) =>
  card.player.boardSide.base.filter(space => space.isEmpty).slice(0, CONFIG.WRAITHLINGS);

export const wraithlingSwarm: SpellBlueprint = {
  id: 'wraithling-swarm',
  name: 'Wraithling Swarm',
  description: dedent /*html*/ `
  Summon ${CONFIG.WRAITHLINGS} <rt-card>Wraithling</rt-card> in your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/wraithling-swarm'),
  sounds: {
    play: 'sfx_neutral_makantorwarbeast_attack_impact'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => card.player.boardSide.hasEmptySpaceInBase,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(_game, card) {
    for (const space of getSummonSpaces(card)) {
      const token = await card.player.generateCard<MinionCard>(
        wraithling.id,
        card.isFoil,
        card.foilEffectId
      );
      await token.playImmediatelyAt(space, { shouldExhaust: false });
    }
  },
  aiHints: spellPersona(
    (_game, card) =>
      getSummonSpaces(card).length *
      evaluateMinionSummoned(card.player, card.player, wraithling)
  )
};
