import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  anywhereTargetRules,
  defaultCardArt,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import {
  isWall,
  LoseWallModifierMixin
} from '../../../../modifier/modifiers/wall.modifier';
import {
  evaluateMinionThreatOnBoard,
  evaluateStatBuff,
  isLastTurn
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 1 }
};

const getWalls = (card: AnyCard) => card.player.minions.filter(isWall);

const evaluateAwakening = (game: Game, card: AnyCard, wall: MinionCard) =>
  evaluateStatBuff(game, card.player, wall, CONFIG.BUFF) +
  // it would have been destroyed at the start of the next turn
  (isLastTurn(game) ? 0 : evaluateMinionThreatOnBoard(game, wall));

export const wintersWake: SpellBlueprint = {
  id: 'winters-wake',
  name: "Winter's Wake",
  description: dedent /*html*/ `
  Give all ally <rt-keyword>Wall</rt-keyword>s ${formatStatsBuff(CONFIG.BUFF)}. They are no longer <rt-keyword>Wall</rt-keyword>s.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/winters-wake'),
  sounds: {
    play: 'sfx_spell_kineticequilibrium'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'f6_fx_winterswake', animation: 'default', offset: { x: 0, y: 75 } },
        { type: 'light', color: '#ffffff', duration: 2320 }
      ],
      applied: [{ sprite: 'fx_teleportblueorb', animation: 'default' }],
      applyTo: (_game, card) => getWalls(card)
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => getWalls(card).length > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    for (const wall of getWalls(card)) {
      await wall.modifiers.add(
        // it ends when the minion leaves the board: it is a Wall again if it comes back
        new SimpleStatsBuffModifier<MinionCard>('winters-wake', game, card, {
          ...CONFIG.BUFF,
          name: "Winter's Wake",
          mixins: [new LoseWallModifierMixin(game)]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    getWalls(card).reduce((total, wall) => total + evaluateAwakening(game, card, wall), 0)
  )
};
