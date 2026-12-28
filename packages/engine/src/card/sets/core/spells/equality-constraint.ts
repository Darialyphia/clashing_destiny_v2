import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import type { Player } from '../../../../player/player.entity';
import {
  BATTLEFIELD_ZONES,
  evaluateCommandmentGain,
  evaluateCommandmentLoss,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

/**
 * what a player has to move from their strongest battlefield to the other one to even them out
 * an odd total cannot be split: the extra influence stays where they had the most
 */
const getTransfer = (player: Player) => {
  const [weakest, strongest] = BATTLEFIELD_ZONES.map(zone =>
    getBattlefield(player, zone)
  ).sort((a, b) => a.commandmentScore - b.commandmentScore);

  return {
    from: strongest,
    to: weakest,
    amount: Math.floor((strongest.commandmentScore - weakest.commandmentScore) / 2)
  };
};

// negative for a loss
const getInfluenceChange = (player: Player, zone: BattlefieldZone) => {
  const { from, amount } = getTransfer(player);
  return from.zone === zone ? -amount : amount;
};

const evaluateSplit = (game: Game, card: AnyCard) =>
  BATTLEFIELD_ZONES.reduce((total, zone) => {
    const { player } = card;
    // what the opponent loses closes the gap as much as what the player gains
    const swing =
      getInfluenceChange(player, zone) - getInfluenceChange(player.opponent, zone);
    return (
      total +
      evaluateCommandmentGain(game, player, zone, swing) +
      evaluateCommandmentLoss(game, player, zone, -swing)
    );
  }, 0);

export const equalityConstraint: SpellBlueprint = {
  id: 'equality-constraint',
  name: 'Equality Constraint',
  description: dedent /*html*/ `
  Each player splits their influence equally between both battlefields.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/equality-constraint'),
  sounds: {
    play: 'sfx_spell_divineblood'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_multislash_outro',
          animation: 'default',
          offset: { x: 15, y: -15 },
          tint: '#ff7d32',
          flipX: true,
          flipY: true
        },
        {
          sprite: 'fx_multislash_outro',
          animation: 'default',
          offset: { x: -15, y: 15 },
          tint: '#327dff'
        },
        {
          sprite: 'fx_impactblue',
          animation: 'impactbluebig',
          offset: { x: 17.5, y: -17.5 },
          rotation: -90
        },
        {
          sprite: 'fx_impact',
          animation: 'impactorangebig',
          offset: { x: -17.5, y: 7.5 },
          rotation: 90
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game =>
    game.playerSystem.players.some(player => getTransfer(player).amount > 0),
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game) {
    for (const player of game.playerSystem.players) {
      const { from, to, amount } = getTransfer(player);
      if (amount === 0) continue;
      await from.loseScore(amount);
      await to.gainScore(amount);
    }
  },
  aiHints: spellPersona(evaluateSplit)
};
