import dedent from 'dedent';
import type { Game } from '../../../../game/game';
import type { SpellBlueprint } from '../../../card-blueprint';
import type { MinionCard } from '../../../entities/minion.entity';
import { anywhereTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  MAX_INFLUENCE: 3
};

const getMinionsOnBattlefields = (game: Game) =>
  game.cardSystem.cards.filter(isMinion).filter(minion => minion.isOnBattlefield);

const isDoomed = (minion: MinionCard) =>
  minion.battlefield!.commandmentScore <= CONFIG.MAX_INFLUENCE;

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
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f1_decimate', animation: 'default' },
        { type: 'light', color: '#ffa03c', duration: 1520 }
      ],
      applied: [
        { sprite: 'fx_heavenlystrike', animation: 'default', offset: { x: 0, y: 85 } },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -32.5 } },
        { sprite: 'fx_f1_decimate', animation: 'default' }
      ],
      applyTo: game => getMinionsOnBattlefields(game).filter(isDoomed)
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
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
    for (const target of getMinionsOnBattlefields(game)) {
      if (!isDoomed(target)) continue;
      await target.destroy(card);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
